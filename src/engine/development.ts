import type { AttrKey, Player, TrainSessionId } from '../types';
import { developmentShare } from './seasonCalendar';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { getClubFacilitiesRating } from './clubInfoEngine';
import { coachRep, getClubHeadCoach, mdlCoachingShare } from './coachCarousel';
import { pushInboxMessage } from './lockerRoom';
import { ensurePersonality } from './playerChat';
import { calcRoleOvr } from './ovr';
import { rivalCoachingShare, staffCoachingShare } from './staff';

/**
 * Player development (FM-style, shared by the user's squad and AI clubs).
 *
 * Every player has a yearly development budget (OVR points) that depends on:
 *   age · gap to potential · professionalism (hidden) · environment (facilities, coaching,
 *   mentor) · playing time · form.
 * Training does not add attributes by itself any more: each session spends a slice of that
 * budget (more for intense sessions, almost nothing for rest) and decides WHICH attributes
 * grow. 60% of the budget is earned through in-season training for MPL squads, the rest in
 * the off-season; players outside MPL squads get their whole budget in the off-season.
 * Growth stops at potential. Age decline stays in evolution.ts.
 */

const KEYS: AttrKey[] = ['mechanics', 'macro', 'teamfight', 'heroPool', 'clutch', 'consistency'];
export const IN_SEASON_SHARE = 0.6;

/** Yearly growth (OVR) for a player with a 10-point gap and neutral factors. */
export function ageBase(age: number): number {
  if (age <= 18) return 4.0;
  if (age <= 20) return 3.0;
  if (age <= 22) return 1.8;
  if (age <= 24) return 0.9;
  if (age <= 26) return 0.3;
  return 0;
}

/** Development load of one training session (rest ≈ none, scrims & drills = full). */
export const SESSION_INTENSITY: Record<TrainSessionId, number> = {
  SCRIM: 1,
  MECH: 1,
  EARLY: 1,
  MIDLATE: 1,
  OBJECTIVE: 1,
  HEROPOOL: 1,
  VOD: 0.5,
  TEAMBOND: 0.3,
  REST: 0.1
};
/** Total intensity of a regular season on the default BALANCED plan (normaliser). */
const SEASON_INTENSITY_UNITS = 74;

/** Which attributes a session develops (weights). */
const SESSION_DIRECTION: Record<TrainSessionId, Partial<Record<AttrKey, number>>> = {
  MECH: { mechanics: 1 },
  EARLY: { macro: 0.55, mechanics: 0.45 },
  MIDLATE: { macro: 0.45, teamfight: 0.55 },
  OBJECTIVE: { macro: 0.65, heroPool: 0.35 },
  SCRIM: { teamfight: 0.34, consistency: 0.33, heroPool: 0.33 },
  HEROPOOL: { heroPool: 1 },
  VOD: { macro: 0.5, consistency: 0.5 },
  TEAMBOND: { clutch: 0.45, consistency: 0.55 },
  REST: {}
};

const FOCUS_DIRECTION: Record<string, Partial<Record<AttrKey, number>>> = {
  MECH: { mechanics: 1 },
  OBJ: { macro: 0.6, heroPool: 0.4 },
  MENTAL: { clutch: 0.5, consistency: 0.5 },
  MACRO: { macro: 1 },
  TEAMFIGHT: { teamfight: 1 }
};

function strHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PROF_RANGE: Record<string, [number, number]> = {
  PROFESSIONAL: [16, 20],
  LEADER: [14, 18],
  AMBITIOUS: [13, 17],
  LOYAL: [11, 15],
  SENSITIVE: [9, 13],
  EASYGOING: [7, 12],
  TEMPERAMENTAL: [6, 11],
  ARROGANT: [5, 10]
};

/** Hidden professionalism (1–20), derived once from personality + identity. */
export function getProfessionalism(p: Player): number {
  if (typeof p.professionalism === 'number') return p.professionalism;
  const [lo, hi] = PROF_RANGE[ensurePersonality(p)] ?? [8, 15];
  const h = strHash(`PROF_${p.canon || p.baseName || p.id}`);
  p.professionalism = lo + (h % (hi - lo + 1));
  return p.professionalism;
}

/** Staff-style description of professionalism (the number itself stays hidden). */
export function professionalismHint(p: Player): string {
  const v = getProfessionalism(p);
  if (v >= 17) return L('sangat profesional', 'model professional');
  if (v >= 13) return L('pekerja keras', 'hard-working');
  if (v >= 9) return L('cukup disiplin', 'fairly disciplined');
  return L('perlu dorongan ekstra', 'needs extra pushing');
}

function currentOvr(p: Player): number {
  return p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
}

function clubOf(p: Player): string | null {
  if (STATE.roster.some((x) => x && x.id === p.id)) return STATE.config.franchiseId;
  return p.tier === 'MPL' ? (p.clubId ?? null) : null;
}

/** Mentor for a young player: an experienced, professional teammate (same role preferred). */
export function findMentor(p: Player, squad: Player[]): Player | null {
  if ((p.age ?? 20) > 20) return null;
  const cands = squad.filter((x) => x.id !== p.id && (x.age ?? 20) >= 24 && getProfessionalism(x) >= 14);
  return cands.find((x) => x.role === p.role) ?? cands[0] ?? null;
}

/** What the club adds to his growth: facilities, coaching, mentor (shares, 0.05 = +5%). */
export function environmentParts(p: Player, squad: Player[]): { facilities: number; coaching: number; mentor: number } {
  const org = clubOf(p);
  if (!org) return { facilities: 0, coaching: p.tier === 'MDL' && p.clubId ? mdlCoachingShare(p.clubId) : 0, mentor: 0 };
  const youth = STATE.managerProfile?.attrs?.youth ?? 10;
  const mentor = findMentor(p, squad);
  return {
    facilities: (getClubFacilitiesRating(org) - 3) * 0.05,
    coaching:
      org === STATE.config.franchiseId
        ? (youth - 10) * 0.02 + staffCoachingShare(p.age ?? 20) // "Pembinaan Muda" 5..20 → −10%..+20%, assistant coach (staff.ts)
        : (coachRep(getClubHeadCoach(org)) - 75) * 0.005 + rivalCoachingShare(org, p.age ?? 20),
    mentor: mentor ? (mentor.role === p.role ? 0.12 : 0.08) : 0
  };
}

/** Environment multiplier: facilities, coaching quality, mentor. */
export function environmentFactor(p: Player, squad: Player[]): number {
  const e = environmentParts(p, squad);
  return clamp(1 + e.facilities + e.coaching + e.mentor, 0.75, 1.4);
}

export function formFactor(p: Player): number {
  const r = p.seasonRatings ?? [];
  if (r.length < 3) return 1;
  const avg = r.reduce((a, b) => a + b, 0) / r.length;
  return avg >= 7.3 ? 1.15 : avg <= 6.4 ? 0.9 : 1;
}

/** The closer to his ceiling, the slower he grows. */
export const gapFactor = (gap: number): number => clamp(gap / 8, 0, 1.25);
/** Share of his budget a player earns in training: regulars learn faster. */
export const trainingShare = (starter: boolean): number => (starter ? 1 : 0.75);

/** Yearly development budget in OVR points (before training intensity). */
export function annualGrowth(p: Player, squad: Player[], playingTime: number): number {
  const age = p.age ?? 20;
  const gap = (p.potential ?? currentOvr(p) + 2) - currentOvr(p);
  const gapF = gapFactor(gap);
  const prof = 0.7 + (getProfessionalism(p) / 20) * 0.6;
  return ageBase(age) * gapF * prof * environmentFactor(p, squad) * playingTime * formFactor(p);
}

/**
 * Spend `ovrGain` OVR points on attributes following `weights`, never exceeding potential.
 * Attribute points are scaled so a balanced spread moves OVR by ≈ ovrGain.
 */
export function applyGrowth(p: Player, ovrGain: number, weights: Partial<Record<AttrKey, number>>): void {
  if (!p.attrs || ovrGain <= 0) return;
  const pa = p.potential ?? 99;
  const before = calcRoleOvr(p.attrs, p.role);
  if (before >= pa) return;
  const w: Record<AttrKey, number> = { mechanics: 0.3, macro: 0.3, teamfight: 0.3, heroPool: 0.3, clutch: 0.3, consistency: 0.3 };
  (Object.entries(weights) as [AttrKey, number][]).forEach(([k, v]) => (w[k] += v * 2));
  const sum = KEYS.reduce((a, k) => a + w[k], 0);
  const total = ovrGain * KEYS.length;
  KEYS.forEach((k) => {
    p.attrs![k] = +clamp(p.attrs![k] + (total * w[k]) / sum, 45, Math.min(99, pa + 4)).toFixed(2);
  });
  // Never overshoot potential: pull back proportionally if needed
  const after = calcRoleOvr(p.attrs, p.role);
  if (after > pa) {
    const ratio = (pa - before) / Math.max(0.01, after - before);
    KEYS.forEach((k) => {
      const added = (total * w[k]) / sum;
      p.attrs![k] = +(p.attrs![k] - added * (1 - ratio)).toFixed(2);
    });
  }
  p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
}

/**
 * One training session for a squad (user roster or AI club): each player spends his slice of
 * the yearly budget in the session's direction (plus his individual focus).
 */
export function developSquadSession(squad: Player[], sessId: TrainSessionId, only?: (p: Player) => boolean, day = STATE.calDay): void {
  const share = developmentShare(STATE.seasonNum || 18, day);
  if (share <= 0) return;
  const intensity = SESSION_INTENSITY[sessId] ?? 0.5;
  const dir = SESSION_DIRECTION[sessId] ?? {};
  const starters = new Set(squad.slice(0, 5).map((p) => p.id));
  squad.forEach((p) => {
    if (!p.attrs || (only && !only(p))) return;
    const pt = trainingShare(starters.has(p.id));
    const slice = (annualGrowth(p, squad, pt) * IN_SEASON_SHARE * intensity * share) / SEASON_INTENSITY_UNITS;
    const focus = FOCUS_DIRECTION[p.indivFocus ?? 'NONE'] ?? {};
    const weights: Partial<Record<AttrKey, number>> = { ...dir };
    (Object.entries(focus) as [AttrKey, number][]).forEach(([k, v]) => (weights[k] = (weights[k] ?? 0) + v));
    applyGrowth(p, slice * (p.indivFocus === 'RECOVERY' ? 0.85 : 1), weights);
    p.devInSeason = true;
  });
}

/** Off-season share of the yearly budget (called from evolution before ageing). */
export function offSeasonDevelopment(p: Player): number {
  if (!p.attrs) return 0;
  const before = calcRoleOvr(p.attrs, p.role);
  const org = clubOf(p);
  const squad = org ? getClubRosterFromWorld(STATE.worldPlayers, org) : [];
  const games = p.gamesPlayed ?? 0;
  const tracked = p.devInSeason || p.tier === 'MPL';
  const pt = tracked ? 0.6 + 0.4 * Math.min(1, games / 20) : 0.85;
  const share = p.devInSeason ? 1 - IN_SEASON_SHARE : 1;
  const ageW: Partial<Record<AttrKey, number>> = (p.age ?? 20) <= 20 ? { mechanics: 0.6, heroPool: 0.3 } : { macro: 0.6, consistency: 0.5 };
  applyGrowth(p, annualGrowth(p, squad, pt) * share, ageW);
  p.devInSeason = false;
  return calcRoleOvr(p.attrs, p.role) - before;
}

/** Monthly staff report on the user's squad development (inbox). */
export function postDevelopmentReport(): void {
  const squad = STATE.roster.filter((p): p is Player => p !== null);
  if (!squad.length) return;
  const lines = squad.map((p) => {
    const now = currentOvr(p);
    const prev = p.devSnapshotOvr ?? now;
    p.devSnapshotOvr = +now.toFixed(2);
    const d = now - prev;
    const mentor = findMentor(p, squad);
    const potGap = (p.potential ?? now) - now;
    const ceiling =
      potGap <= 0.5 ? L('sudah di puncak potensinya', 'at his ceiling') : potGap >= 8 ? L('masih punya ruang berkembang besar', 'lots of room to grow') : '';
    return {
      d,
      name: p.baseName,
      txtId: `${p.baseName} (${p.role}, ${p.age} th): ${d >= 0 ? '+' : ''}${d.toFixed(1)} OVR, ${professionalismHint(p)}${mentor ? `, dibimbing ${mentor.baseName}` : ''}${ceiling ? `, ${ceiling}` : ''}`,
      txtEn: `${p.baseName} (${p.role}, age ${p.age}): ${d >= 0 ? '+' : ''}${d.toFixed(1)} OVR, ${professionalismHint(p)}${mentor ? `, mentored by ${mentor.baseName}` : ''}${ceiling ? `, ${ceiling}` : ''}`
    };
  });
  lines.sort((a, b) => b.d - a.d);
  sendLetter('dev_report', {
    category: 'SCOUT',
    facts: { declining: lines[lines.length - 1].d < 0.05 && lines[0].d >= 0.3, flat: lines[0].d < 0.3 },
    slots: { atas: lines[0].name, bawah: lines[lines.length - 1].name },
    details: lines.map((x) => x.txtId),
    titleEn: '📈 Player Development Report (Coaching Staff)',
    bodyEn: lines.map((x) => x.txtEn).join(' • ')
  });
}

/** Start-of-season snapshot so the first monthly report shows real progress. */
export function snapshotDevelopment(): void {
  STATE.roster.forEach((p) => {
    if (p) p.devSnapshotOvr = +currentOvr(p).toFixed(2);
  });
}
