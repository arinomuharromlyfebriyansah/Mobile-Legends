import type {
  InboxCategory,
  InboxMessage,
  Player,
  SeasonalPatch,
  TrainSessionId
} from '../types';
import { getLang, L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroByName, HEROES } from '../data/heroes';
import { DAY_SHORT_EN, DAY_SHORT_ID } from '../data/tactics';
import { applyAttrGrowth } from './ovr';
import { addMorale } from './team';
import { staffBurnoutRiskMult } from './staff';

let msgSeq = 1;

function fmtInboxDay(d: number): string {
  const w = Math.floor(d / 7);
  const dow = d % 7;
  const wLbl = w === 0 ? L('Pra-Musim', 'Pre-Season') : `W${w}`;
  const dLbl = getLang() === 'id' ? DAY_SHORT_ID[dow] : DAY_SHORT_EN[dow];
  return `S${STATE.seasonNum} ${wLbl}•${dLbl}`;
}

export function pushInboxMessage(
  msg: Omit<InboxMessage, 'id' | 'day' | 'dayLabel' | 'read'>
): InboxMessage {
  const item: InboxMessage = {
    id: `MSG_${STATE.seasonNum}_${STATE.calDay}_${msgSeq++}`,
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
 * Rule 03 Sec 3: Burnout / Wrist Strain check when entering/finishing match with fatigue >= 75 (stamina <= 25).
 */
export function checkBurnoutAfterMatch(starters: (Player | null)[]): void {
  starters.forEach((p) => {
    if (!p || (p.burnoutDays ?? 0) > 0) return;
    const stam = p.stamina ?? 92;
    const fatigue = 100 - stam;
    if (fatigue >= 75) {
      const risk = (stam <= 20 ? 0.65 : 0.38) * staffBurnoutRiskMult();
      if (STATE.rng() < risk) {
        p.burnoutDays = 7;
        p.morale = addMorale(p.morale ?? 74, -8);
        STATE.logs.unshift({
          type: 'loss',
          text: L(
            `🏥 BURNOUT ALERT: ${p.baseName} mengalami Wrist Strain / kelelahan berat (7 hari, -6.5 OVR)! Beri sesi Rest atau rotasi cadangan.`,
            `🏥 BURNOUT ALERT: ${p.baseName} suffered Wrist Strain / Burnout (7 days, -6.5 OVR)! Schedule Rest or rotate a sub.`
          )
        });
        pushInboxMessage({
          category: 'BURNOUT',
          urgent: true,
          titleId: `🏥 Medis: ${p.baseName} Mengalami Burnout / Wrist Strain`,
          titleEn: `🏥 Medical: ${p.baseName} Suffered Burnout / Wrist Strain`,
          bodyId: `${p.baseName} (${p.role}) dipaksa bermain dalam kondisi kelelahan ekstrem (Stamina ${stam}% / Fatigue ${fatigue}%). Performa turun selama 7 hari ke depan. Segera beri sesi Rest & Recovery atau rotasi dengan pemain cadangan!`,
          bodyEn: `${p.baseName} (${p.role}) played under extreme fatigue (Stamina ${stam}% / Fatigue ${fatigue}%). Performance drops for the next 7 days. Schedule Rest & Recovery or rotate in a bench player!`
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
      pushInboxMessage({
        category: 'BURNOUT',
        titleId: `💚 Medis: ${p.baseName} Pulih dari Burnout`,
        titleEn: `💚 Medical: ${p.baseName} Cleared from Burnout`,
        bodyId: `${p.baseName} telah pulih sepenuhnya dari kelelahan/cedera pergelangan tangan dan siap bertanding 100%.`,
        bodyEn: `${p.baseName} has fully recovered from burnout/wrist strain and is 100% match-ready.`
      });
    }
  });
}

/**
 * Rule 02 Sec 5: Playing Time Promise Tracker.
 * Starters reset bench streak; benched Star/Starter players complain after >= 3 straight series on bench.
 */
export function evaluatePlayingTimePromises(): void {
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    if (idx < 5) {
      p.benchedStreak = 0;
      if (p.unhappy) {
        p.unhappy = false;
        p.unhappyReason = undefined;
        p.morale = addMorale(p.morale ?? 74, 6);
      }
    } else {
      const expectsStart =
        p.contract?.squadRole === 'STARTER' ||
        p.rating >= 82 ||
        (p.ambition ?? 65) >= 85;
      if (!expectsStart) return;
      p.benchedStreak = (p.benchedStreak ?? 0) + 1;
      if (p.benchedStreak >= 3 && !p.unhappy) {
        p.unhappy = true;
        p.transferListed = true;
        p.morale = addMorale(p.morale ?? 74, -14);
        p.unhappyReason = L(
          `Dicadangkan ${p.benchedStreak} seri beruntun — tidak puas & minta masuk Starter atau Transfer!`,
          `Benched for ${p.benchedStreak} straight series — unhappy & demands Starting spot or Transfer!`
        );
        STATE.logs.unshift({
          type: 'loss',
          text: L(
            `😠 LOCKER ROOM: ${p.baseName} protes karena dicadangkan ${p.benchedStreak} seri beruntun!`,
            `😠 LOCKER ROOM: ${p.baseName} is unhappy after ${p.benchedStreak} straight series on the bench!`
          )
        });
        pushInboxMessage({
          category: 'MORALE',
          urgent: true,
          titleId: `😠 Keluhan Ruang Ganti: ${p.baseName} Menuntut Jam Terbang`,
          titleEn: `😠 Locker Room Complaint: ${p.baseName} Demands Playing Time`,
          bodyId: `${p.baseName} (${p.role}, OVR ${p.rating}) sudah dicadangkan ${p.benchedStreak} seri beruntun meski berstatus pemain inti/bintang. Morale turun drastis dan ia meminta masuk daftar transfer kecuali segera diberi kesempatan bermain atau diajak bicara di tab Skuad.`,
          bodyEn: `${p.baseName} (${p.role}, OVR ${p.rating}) has been benched for ${p.benchedStreak} consecutive series despite star/starter expectations. Morale dropped sharply and he requested a transfer listing unless played or reassured in the Squad tab.`
        });
      }
    }
  });
}

export function resolvePlayerComplaint(rosterIdx: number): void {
  const p = STATE.roster[rosterIdx];
  if (!p || !p.unhappy) return;
  p.unhappy = false;
  p.unhappyReason = undefined;
  p.benchedStreak = 0;
  p.transferListed = false;
  p.morale = addMorale(p.morale ?? 74, 9);
  adjustChemistry(2);
  pushInboxMessage({
    category: 'MORALE',
    titleId: `🤝 Pembicaraan 4 Mata Berhasil: ${p.baseName}`,
    titleEn: `🤝 1-on-1 Talk Successful: ${p.baseName}`,
    bodyId: `${p.baseName} menerima penjelasanmu mengenai rotasi tim dan menarik permintaan transfer sementara. Pastikan ia mendapat jam main dalam 3 seri ke depan!`,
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

  STATE.logs.unshift({
    type: 'coach',
    text: L(
      `🎭 HERO POOL UP! ${p.baseName} (${p.role}) kini menguasai ${learned.name} sebagai Signature Hero baru!`,
      `🎭 HERO POOL UP! ${p.baseName} (${p.role}) mastered ${learned.name} as a new Signature Hero!`
    )
  });
  pushInboxMessage({
    category: 'SCOUT',
    titleId: `🎭 Hero Pool Baru: ${p.baseName} Kuasai ${learned.name}!`,
    titleEn: `🎭 New Signature Hero: ${p.baseName} Mastered ${learned.name}!`,
    bodyId: `Hasil sesi Hero Pool Expansion: ${p.baseName} (${p.role}) kini resmi menambahkan ${learned.name} ke daftar Signature Heroes (${p.signatureHeroes.join(', ')}). Bonus proficiency aktif di fase 10-Ban Hero Draft!`,
    bodyEn: `Hero Pool Expansion breakthrough: ${p.baseName} (${p.role}) officially added ${learned.name} to their Signature Heroes (${p.signatureHeroes.join(', ')}). Proficiency bonus is now active in 10-Ban Hero Draft!`
  });
}
