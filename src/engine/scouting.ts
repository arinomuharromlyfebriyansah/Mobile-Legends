import { isInvented, traitText } from './playerAbout';
import type { AttrKey, Player, PlayerAttributes, ScoutAssignment, ScoutPool, Team } from '../types';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { pushInboxMessage } from './lockerRoom';
import { calcRoleOvr } from './ovr';
import { getProfessionalism, professionalismHint } from './development';
import { staffScoutSlots, staffScoutingRate } from './staff';

/**
 * Scouting & fog of war.
 *
 * The user only knows players partially: every player has a knowledge level (0–100).
 * Own players are always 100. Others start from fame (MPL stars are well known, MDL kids
 * and newgens barely) and grow by watching the league, playing against them, and scout
 * assignments. Below 95 the UI shows ranges instead of numbers: the range always contains
 * the true value, but its centre is biased per player, so shortlists can mislead.
 * AI clubs are part of the world and see everything.
 */

const KEYS: AttrKey[] = ['mechanics', 'macro', 'teamfight', 'heroPool', 'clutch', 'consistency'];
const EXACT_AT = 95;
const WIDTH = { ovr: 14, pa: 20, attr: 18 };
const PLAYER_RATE = 6; // knowledge per day on a focused player assignment
const POOL_RATE = 2.5; // per day, spread over a few players of the pool
const POOL_PICKS = 4;

function store(): Record<string, number> {
  if (!STATE.scoutKnowledge || typeof STATE.scoutKnowledge !== 'object') STATE.scoutKnowledge = {};
  return STATE.scoutKnowledge;
}

function assignments(): ScoutAssignment[] {
  if (!Array.isArray(STATE.scoutAssignments)) STATE.scoutAssignments = [];
  return STATE.scoutAssignments;
}

/** Own first-team and own academy players are fully known. */
export function isOwnPlayer(p: Player): boolean {
  if (STATE.roster.some((x) => x && x.id === p.id)) return true;
  const academy = MDL_CLUBS.find((m) => m.parentOrgId === STATE.config.franchiseId)?.id;
  return Boolean(academy && p.clubId === academy && p.tier === 'MDL');
}

function trueOvr(p: Player): number {
  return p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
}

/** What the scene "knows" about a player without any scouting. */
function fameKnowledge(p: Player): number {
  if (p.isNewgen) return 5;
  if (p.tier === 'MPL') return clamp(50 + (p.rating - 78) * 2, 45, 80);
  if (p.tier === 'IMPORT') return clamp(30 + (p.rating - 80) * 2, 20, 60);
  // Amateurs nobody has heard of
  if (p.tier === 'LFT') return isInvented(p) ? 12 : 35;
  return 15; // MDL & academies
}

export function scoutKnowledge(p: Player): number {
  if (STATE.config.gameType !== 'CAREER_S18' || isOwnPlayer(p)) return 100;
  return Math.max(fameKnowledge(p), store()[p.id] ?? 0);
}

export function addKnowledge(playerId: string, amount: number): void {
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  const cur = scoutKnowledge(p);
  store()[playerId] = +clamp(cur + amount, 0, 100).toFixed(1);
}

function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export interface ScoutRange {
  est: number;
  lo: number;
  hi: number;
  exact: boolean;
}

function range(trueVal: number, k: number, width: number, seed: string): ScoutRange {
  if (k >= EXACT_AT) return { est: trueVal, lo: Math.round(trueVal), hi: Math.round(trueVal), exact: true };
  const band = ((100 - k) / 100) * width;
  const bias = (hash01(seed) - 0.5) * 0.9 * band; // |bias| < band/2 → range always contains truth
  const est = trueVal + bias;
  const lo = Math.max(40, Math.floor(est - band / 2));
  const hi = Math.min(99, Math.ceil(est + band / 2));
  return { est: +est.toFixed(1), lo, hi, exact: lo === hi };
}

export interface ScoutView {
  knowledge: number;
  known: boolean;
  ovr: ScoutRange;
  pa: ScoutRange;
  attrs: Record<AttrKey, ScoutRange>;
  /** Estimated attributes (centre of each range) for charts. */
  estAttrs: PlayerAttributes;
  /** Personality, ambition & professionalism hints are revealed from 60% knowledge. */
  showsPersonality: boolean;
}

export function scoutView(p: Player): ScoutView {
  const k = scoutKnowledge(p);
  const ovrTrue = trueOvr(p);
  const paTrue = Math.max(ovrTrue, p.potential ?? ovrTrue);
  const attrs = {} as Record<AttrKey, ScoutRange>;
  const estAttrs = {} as PlayerAttributes;
  KEYS.forEach((key) => {
    const r = range(p.attrs?.[key] ?? ovrTrue, k, WIDTH.attr, `${p.id}:${key}`);
    attrs[key] = r;
    estAttrs[key] = r.est;
  });
  return {
    knowledge: Math.round(k),
    known: k >= EXACT_AT,
    ovr: range(ovrTrue, k, WIDTH.ovr, `${p.id}:ovr`),
    pa: range(paTrue, k, WIDTH.pa, `${p.id}:pa`),
    attrs,
    estAttrs,
    showsPersonality: k >= 60
  };
}

/** A player's descriptive trait as our staff would phrase it (no leaked "wonderkid" labels). */
export function visibleTrait(p: Player): string {
  if (isInvented(p) && scoutKnowledge(p) < 40) return L('Pemain amatir', 'Amateur');
  const t = traitText(p) || '';
  if (scoutView(p).known || !/wonderkid|generational/i.test(t)) return t;
  return L('Prospek muda', 'Young prospect');
}

/** Text for a range: "84" when exact, "81–87" otherwise. */
export function fmtScoutRange(r: ScoutRange): string {
  return r.exact ? `${Math.round(r.est)}` : `${r.lo}–${r.hi}`;
}

/** Estimated OVR / PA for sorting & filtering (never the hidden truth). */
export function estOvr(p: Player): number {
  return scoutView(p).ovr.est;
}
export function estPa(p: Player): number {
  return scoutView(p).pa.est;
}

/** Looks like a wonderkid to our staff (young + estimated PA ≥ 88), or is a known one. */
export function looksLikeWonderkid(p: Player): boolean {
  const v = scoutView(p);
  if (v.known) return Boolean(p.isWonderkid);
  return (p.age ?? 20) <= 19 && v.pa.est >= 88;
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export function getScoutAssignments(): ScoutAssignment[] {
  return assignments();
}

export function freeScoutSlots(): number {
  return staffScoutSlots() - assignments().length;
}

export function isPlayerScouted(playerId: string): boolean {
  return assignments().some((a) => a.kind === 'PLAYER' && a.playerId === playerId);
}

export function assignScoutToPlayer(playerId: string): boolean {
  if (freeScoutSlots() <= 0 || isPlayerScouted(playerId)) return false;
  assignments().push({ id: `SA_${Date.now()}_${assignments().length}`, kind: 'PLAYER', playerId, startedDay: STATE.calDay });
  requestRender();
  return true;
}

export function assignScoutToPool(pool: ScoutPool): boolean {
  if (freeScoutSlots() <= 0 || assignments().some((a) => a.kind === 'POOL' && a.pool === pool)) return false;
  assignments().push({ id: `SA_${Date.now()}_${assignments().length}`, kind: 'POOL', pool, startedDay: STATE.calDay });
  requestRender();
  return true;
}

export function cancelScoutAssignment(id: string): void {
  STATE.scoutAssignments = assignments().filter((a) => a.id !== id);
  requestRender();
}

function poolPlayers(pool: ScoutPool): Player[] {
  return STATE.worldPlayers.filter((p) => {
    if (isOwnPlayer(p)) return false;
    if (pool === 'MDL') return p.tier === 'MDL';
    if (pool === 'LFT') return p.tier === 'LFT' || p.transferListed;
    return p.tier === 'IMPORT' || (p.nationality ?? 'ID') !== 'ID';
  });
}

function postScoutReport(p: Player): void {
  const v = scoutView(p);
  const verdictEn =
    v.pa.est >= 90
      ? 'Future star — strong recommendation!'
      : v.ovr.est >= 85
        ? 'Ready for MPL right now.'
        : v.pa.est >= 84
          ? 'Interesting development prospect.'
          : 'Not first-team standard yet.';
  sendLetter('scout_report', {
    category: 'SCOUT',
    key: p.id,
    facts: { verdict: v.pa.est >= 90 ? 'STAR' : v.ovr.est >= 85 ? 'READY' : v.pa.est >= 84 ? 'PROSPECT' : 'NO' },
    slots: { pemain: p.baseName },
    chips: [
      `${p.role}, ${p.orgName}`,
      `Usia ${p.age ?? 20}`,
      `OVR ${fmtScoutRange(v.ovr)}`,
      `Potensi ${fmtScoutRange(v.pa)}`,
      `Sikap: ${professionalismHint(p)}`
    ],
    titleEn: `Scout Report: ${p.baseName} (${p.role}, ${p.orgName})`,
    bodyEn: `Estimated OVR ${fmtScoutRange(v.ovr)}, potential ${fmtScoutRange(v.pa)}, age ${p.age ?? 20}. Attitude: ${professionalismHint(p)}. ${verdictEn}`
  });
}

/** Advance scouting by `days` (daily in season, a week per off-season transfer day). */
export function scoutTick(days = 1): void {
  if (STATE.config.gameType !== 'CAREER_S18' || !STATE.worldPlayers.length) return;
  // Own players are fully known — and stay known after they leave
  STATE.roster.forEach((p) => {
    if (p) store()[p.id] = 100;
  });
  // Watching the league: MPL players become a bit better known every day
  STATE.worldPlayers.forEach((p) => {
    if (p.tier === 'MPL' && !isOwnPlayer(p)) {
      const cur = scoutKnowledge(p);
      if (cur < 85) store()[p.id] = +Math.min(85, cur + 0.15 * days).toFixed(1);
    }
  });
  const rng = STATE.rng;
  const done: string[] = [];
  assignments().forEach((a) => {
    if (a.kind === 'PLAYER' && a.playerId) {
      const p = STATE.worldPlayers.find((x) => x.id === a.playerId);
      if (!p || isOwnPlayer(p)) {
        done.push(a.id);
        return;
      }
      getProfessionalism(p);
      addKnowledge(p.id, PLAYER_RATE * days * staffScoutingRate('PLAYER'));
      if (scoutKnowledge(p) >= 90) {
        postScoutReport(p);
        done.push(a.id);
      }
    } else if (a.kind === 'POOL' && a.pool) {
      const pool = poolPlayers(a.pool).filter((p) => scoutKnowledge(p) < 90);
      for (let d = 0; d < days; d++) {
        for (let i = 0; i < POOL_PICKS && pool.length; i++) {
          // Scouts look at promising-looking players more often
          const pick = pool.sort((x, y) => estPa(y) - estPa(x))[Math.floor(rng() * Math.min(pool.length, 12))];
          addKnowledge(pick.id, ((POOL_RATE * 3) / POOL_PICKS + rng() * 2) * staffScoutingRate('POOL'));
        }
      }
    }
  });
  if (done.length) STATE.scoutAssignments = assignments().filter((a) => !done.includes(a.id));
}

/** Facing a team reveals a lot about its starters. */
export function scoutMatchExposure(opp: Team): void {
  if (STATE.config.gameType !== 'CAREER_S18' || opp.isUser) return;
  getClubRosterFromWorld(STATE.worldPlayers, opp.id)
    .slice(0, 5)
    .forEach((p) => {
      const cur = scoutKnowledge(p);
      if (cur < 90) store()[p.id] = +Math.min(90, cur + 12).toFixed(1);
    });
}

export function scoutStatusText(): string {
  const slots = staffScoutSlots();
  return L(`${assignments().length}/${slots} scout bertugas`, `${assignments().length}/${slots} scouts assigned`);
}
