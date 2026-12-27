import type {
  InboxCategory,
  InboxMessage,
  Player,
  SeasonalPatch,
  TrainSessionId
} from '../types';
import { addLog } from '../core/activityLog';
import { getLang, L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroByName, HEROES } from '../data/heroes';
import { wantsOut } from './playerFuture';
import { formatDate } from './seasonCalendar';
import { applyAttrGrowth } from './ovr';
import { addMorale } from './team';
import { burnoutChance, DURABILITY, durabilityLevel } from './fitness';
import { staffBurnoutRiskMult } from './staff';
import { sendLetter } from './inboxVoice';
import { numberWord } from './narrative';
import { answerComplaints } from './complaints';
import { ensurePersonality } from './playerChat';
import { benchPatience } from './squadRole';

let msgSeq = 1;

function fmtInboxDay(d: number): string {
  return formatDate(STATE.seasonNum || 18, d);
}

export function pushInboxMessage(
  msg: Omit<InboxMessage, 'id' | 'day' | 'dayLabel' | 'read'>
): InboxMessage {
  // The counter starts again when the page reloads, so skip numbers this save already used today
  const nextId = (): string => `MSG_${STATE.seasonNum}_${STATE.calDay}_${msgSeq++}`;
  let id = nextId();
  while (STATE.inbox?.some((m) => m.id === id)) id = nextId();
  const item: InboxMessage = {
    id,
    day: STATE.calDay,
    dayLabel: fmtInboxDay(STATE.calDay),
    read: false,
    ...msg
  };
  if (!STATE.inbox) STATE.inbox = [];
  STATE.inbox.unshift(item);
  if (STATE.inbox.length > 60) STATE.inbox.pop();
  return item;
}

export function getUnreadInboxCount(): number {
  return (STATE.inbox || []).filter((m) => !m.read).length;
}

export function markInboxRead(id: string): void {
  const m = (STATE.inbox || []).find((x) => x.id === id);
  if (m && !m.read) {
    m.read = true;
    requestRender();
  }
}

export function markAllInboxRead(): void {
  (STATE.inbox || []).forEach((m) => {
    m.read = true;
  });
  requestRender();
}

export function setInboxFilter(cat: InboxCategory): void {
  STATE.inboxFilter = cat;
  requestRender();
}

export function calcInitialChemistry(roster: (Player | null)[]): number {
  const starters = roster.slice(0, 5).filter((p): p is Player => p !== null);
  if (!starters.length) return 55;
  const counts: Record<string, number> = {};
  starters.forEach((p) => {
    counts[p.orgId] = (counts[p.orgId] || 0) + 1;
  });
  const maxSame = Math.max(...Object.values(counts));
  if (maxSame >= 5) return 76;
  if (maxSame === 4) return 66;
  if (maxSame === 3) return 56;
  if (maxSame === 2) return 48;
  return 42;
}

/**
 * Chemistry gains have diminishing returns as a squad gets closer to 100, so daily
 * scrims/bonding no longer max it out within a week. Losses apply in full.
 * Shared by the user's squad and AI clubs.
 */
export function applyChemDelta(cur: number, delta: number): number {
  const eff = delta > 0 ? delta * clamp((100 - cur) / 35, 0.15, 1) : delta;
  return clamp(Math.round(cur + eff), 15, 100);
}

/** Chemistry change from one training session (same table for user & AI). */
export function trainingChemDelta(sessId: TrainSessionId): number {
  if (sessId === 'TEAMBOND') return 3;
  if (sessId === 'SCRIM') return 2;
  if (sessId === 'OBJECTIVE' || sessId === 'MIDLATE' || sessId === 'EARLY') return 1;
  return 0;
}

export function adjustChemistry(delta: number): void {
  const cur = typeof STATE.teamChemistry === 'number' ? STATE.teamChemistry : 70;
  STATE.teamChemistry = applyChemDelta(cur, delta);
}

/**
 * Rule 03 Sec 3: Burnout / Wrist Strain check when entering/finishing match at a stamina his body cannot take (engine/fitness.ts).
 */
export function checkBurnoutAfterMatch(starters: (Player | null)[]): void {
  checkBurnout(starters, 1);
}

/** A training day strains a body far less than a series, but an exhausted squad cannot train on for ever. */
const TRAINING_STRAIN = 0.08;

export function checkBurnoutAfterTraining(squad: (Player | null)[]): void {
  checkBurnout(squad, TRAINING_STRAIN);
}

function checkBurnout(starters: (Player | null)[], strain: number): void {
  const training = strain < 1;
  starters.forEach((p) => {
    if (!p || (p.burnoutDays ?? 0) > 0) return;
    const stam = p.stamina ?? 92;
    const fatigue = 100 - stam;
    const chance = burnoutChance(p, stam);
    if (chance > 0) {
      const risk = chance * strain * staffBurnoutRiskMult();
      const { days } = DURABILITY[durabilityLevel(p)];
      if (STATE.rng() < risk) {
        p.burnoutDays = days;
        p.morale = addMorale(p.morale ?? 74, -8);
        addLog('loss', () => L(
            `🏥 BURNOUT ALERT: ${p.baseName} mengalami Wrist Strain / kelelahan berat (${days} hari, -6.5 OVR)! Beri sesi Rest atau rotasi cadangan.`,
            `🏥 BURNOUT ALERT: ${p.baseName} suffered Wrist Strain / Burnout (${days} days, -6.5 OVR)! Schedule Rest or rotate a sub.`
          ));
        sendLetter('burnout', {
          category: 'BURNOUT',
          urgent: true,
          key: p.id,
          complaint: 'BODY',
          facts: {
            othersTired: starters.filter((x) => x && x !== p && (x.stamina ?? 92) < 40).length,
            mainstay: p.rating >= 84,
            fragile: durabilityLevel(p) === 'FRAGILE',
            training
          },
          slots: { pemain: p.baseName },
          chips: [`${p.role}`, `Stamina ${stam}%`, `Performa turun ${days} hari`, 'Bantu dengan Rest & Recovery'],
          titleEn: `Medical: ${p.baseName} Suffered Burnout / Wrist Strain`,
          bodyEn: `${p.baseName} (${p.role}) ${training ? 'trained' : 'played'} under extreme fatigue (Stamina ${stam}% / Fatigue ${fatigue}%). Performance drops for the next ${days} days. Schedule Rest & Recovery or rotate in a bench player!`
        });
      }
    }
  });
}

export function tickDailyBurnoutRecovery(extraHeal = 0): void {
  STATE.roster.forEach((p) => {
    if (!p || !p.burnoutDays || p.burnoutDays <= 0) return;
    p.burnoutDays = Math.max(0, p.burnoutDays - (1 + extraHeal));
    if (p.burnoutDays === 0) {
      sendLetter('burnout_clear', {
        category: 'BURNOUT',
        key: p.id,
        slots: { pemain: p.baseName },
        chips: ['Performa kembali normal'],
        titleEn: `Medical: ${p.baseName} Cleared from Burnout`,
        bodyEn: `${p.baseName} has fully recovered from burnout/wrist strain and is 100% match-ready.`
      });
    }
  });
}

/**
 * Playing time against the promised role (engine/squadRole.ts). Whoever plays has nothing to complain about; on the bench
 * only those promised a place or a rotation do, and only after their patience has run out.
 */
export function evaluatePlayingTimePromises(): void {
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    if (idx < 5) {
      p.benchedStreak = 0;
      if (p.unhappy && !wantsOut(p)) {
        p.unhappy = false;
        p.unhappyReason = undefined;
        p.morale = addMorale(p.morale ?? 74, 6);
      }
    } else {
      const patience = benchPatience(p);
      if (patience === Infinity) {
        // Left over from before he got this role, or from an older save
        if (p.unhappy && (p.benchedStreak ?? 0) >= 3 && !wantsOut(p)) {
          p.unhappy = false;
          p.unhappyReason = undefined;
        }
        p.benchedStreak = 0;
        return;
      }
      p.benchedStreak = (p.benchedStreak ?? 0) + 1;
      if (p.benchedStreak >= patience && !p.unhappy) {
        p.unhappy = true;
        p.morale = addMorale(p.morale ?? 74, -14);
        p.unhappyReason = L(
          `Sudah ${p.benchedStreak} seri beruntun di bangku cadangan. Dia meminta tempat di susunan utama atau dijual.`,
          `Benched for ${p.benchedStreak} straight series — unhappy & demands Starting spot or Transfer!`
        );
        addLog('loss', () => L(
            `😠 LOCKER ROOM: ${p.baseName} protes karena dicadangkan ${p.benchedStreak} seri beruntun!`,
            `😠 LOCKER ROOM: ${p.baseName} is unhappy after ${p.benchedStreak} straight series on the bench!`
          ));
        sendLetter('bench_complaint', {
          category: 'MORALE',
          urgent: true,
          key: p.id,
          futurePlayerId: p.id,
          complaint: 'BENCH',
          facts: { trait: ensurePersonality(p) },
          slots: { pemain: p.baseName, beruntun: numberWord(p.benchedStreak) },
          chips: [`${p.role}, OVR ${p.rating}`, `Dicadangkan ${p.benchedStreak} seri`, 'Morale −14', 'Minta dimainkan atau dijual'],
          titleEn: `Locker Room Complaint: ${p.baseName} Demands Playing Time`,
          bodyEn: `${p.baseName} (${p.role}, OVR ${p.rating}) has been benched for ${p.benchedStreak} consecutive series despite star/starter expectations. Morale dropped sharply. He asks to play or to be sold; the decision is yours.`
        });
      }
    }
  });
}

export function resolvePlayerComplaint(rosterIdx: number): void {
  const p = STATE.roster[rosterIdx];
  if (!p || !p.unhappy || wantsOut(p)) return;
  answerComplaints(p.id);
  p.unhappy = false;
  p.unhappyReason = undefined;
  p.benchedStreak = 0;
  p.morale = addMorale(p.morale ?? 74, 9);
  adjustChemistry(2);
  sendLetter('complaint_settled', {
    category: 'MORALE',
    key: p.id,
    facts: { trait: ensurePersonality(p) },
    slots: { pemain: p.baseName },
    chips: ['Morale +9', 'Permintaan transfer ditarik', 'Mainkan dalam 3 seri ke depan'],
    titleEn: `1-on-1 Talk Successful: ${p.baseName}`,
    bodyEn: `${p.baseName} accepted your rotation plan and withdrew his transfer request for now. Make sure he gets playing time within the next 3 series!`
  });
  requestRender();
}

/**
 * Rule 03 Sec 3: Hero Pool Expansion training can add a new S/A Meta Hero to a player's signatureHeroes!
 */
export function tryHeroPoolExpansion(p: Player, patch: SeasonalPatch | null): void {
  applyAttrGrowth(p, { heroPool: 0.22 });
  if (!p.signatureHeroes) p.signatureHeroes = [];
  if (p.signatureHeroes.length >= 6) return;
  if (STATE.rng() > 0.20) return;

  const ownedIds = new Set(
    p.signatureHeroes.map((nm) => getHeroByName(nm)?.id).filter((x): x is string => Boolean(x))
  );
  const candidates = HEROES.filter(
    (h) =>
      h.roles.includes(p.role) &&
      !ownedIds.has(h.id) &&
      ['S', 'A'].includes(getEffectiveMetaTier(h, patch))
  );
  if (!candidates.length) return;
  const learned = candidates[Math.floor(STATE.rng() * candidates.length)];
  p.signatureHeroes.push(learned.name);
  if (p.statsS18) p.statsS18.uniqueHeroes = (p.statsS18.uniqueHeroes || 8) + 1;

  addLog('coach', () => L(
      `🎭 HERO POOL UP! ${p.baseName} (${p.role}) kini menguasai ${learned.name} sebagai Signature Hero baru!`,
      `🎭 HERO POOL UP! ${p.baseName} (${p.role}) mastered ${learned.name} as a new Signature Hero!`
    ));
  sendLetter('new_hero', {
    category: 'SCOUT',
    key: p.id,
    facts: { metaHero: getEffectiveMetaTier(learned, patch) === 'S' },
    slots: { pemain: p.baseName, hero: learned.name },
    chips: [`Signature: ${p.signatureHeroes.join(', ')}`, 'Bonus kemahiran saat draft'],
    titleEn: `New Signature Hero: ${p.baseName} Mastered ${learned.name}!`,
    bodyEn: `Hero Pool Expansion breakthrough: ${p.baseName} (${p.role}) officially added ${learned.name} to their Signature Heroes (${p.signatureHeroes.join(', ')}). Proficiency bonus is now active in 10-Ban Hero Draft!`
  });
}
