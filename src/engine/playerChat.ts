/**
 * 1-on-1 Player Chat. Each player has a hidden personality trait; the reply and its
 * effect (morale, sharpness, chemistry, rapport) depend on topic, tone, personality,
 * current form, rapport with the manager and the manager's own attributes.
 *
 * Engine only: no HTML, no CSS.
 */
import type {
  ChatMessage,
  ChatOutcome,
  ChatTone,
  ChatTopic,
  PersonalityTrait,
  Player
} from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { HARSH_WORDS, MANAGER_LINES, RESPONSE_LINES, TOPIC_GROUP, TOPIC_INFO } from '../data/chatLines';
import { fmtDay } from './calendar';
import { managerShortName } from './coachCarousel';
import { adjustChemistry, pushInboxMessage } from './lockerRoom';
import { addMorale, addSharpness } from './team';

const TRAITS: PersonalityTrait[] = [
  'PROFESSIONAL',
  'TEMPERAMENTAL',
  'AMBITIOUS',
  'SENSITIVE',
  'ARROGANT',
  'LEADER',
  'EASYGOING',
  'LOYAL'
];

function strHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic per player (same IGN = same personality in every career). */
export function ensurePersonality(p: Player): PersonalityTrait {
  if (p.personality) return p.personality;
  const key = p.canon || p.baseName || p.id;
  const h = strHash(key);
  const roll = (h % 1000) / 1000;
  const traitTxt = (p.trait || '').toLowerCase();
  let trait: PersonalityTrait;
  if (/captain|kapten|shotcall|veteran/.test(traitTxt) && roll < 0.55) trait = 'LEADER';
  else if ((p.ambition ?? 60) >= 86 && roll < 0.45) trait = 'AMBITIOUS';
  else if ((p.loyalty ?? 60) >= 85 && roll < 0.45) trait = 'LOYAL';
  else trait = TRAITS[(h >>> 7) % TRAITS.length];
  p.personality = trait;
  if (p.rapport === undefined) p.rapport = trait === 'LOYAL' ? 60 : 50;
  return trait;
}

export function getRapport(p: Player): number {
  ensurePersonality(p);
  return p.rapport ?? 50;
}

const TOPIC_BASE: Record<ChatTopic, number> = {
  PRAISE: 6,
  CRIT_PERF: 1,
  CRIT_ATTITUDE: 0,
  TRAINING: 2.5,
  MOTIVATE: 4,
  REASSURE: 4
};

/** [CALM, FIRM, HARSH] tone modifiers per personality. */
const TONE_MOD: Record<PersonalityTrait, [number, number, number]> = {
  PROFESSIONAL: [1, 2, -2],
  TEMPERAMENTAL: [2, -1, -7],
  AMBITIOUS: [0, 2, -2],
  SENSITIVE: [3, -1, -8],
  ARROGANT: [-1, 1, -4],
  LEADER: [1, 2, -1],
  EASYGOING: [0, 2, -2],
  LOYAL: [2, 1, -3]
};

/** Topic receptiveness per personality. */
const TOPIC_MOD: Record<PersonalityTrait, Partial<Record<ChatTopic, number>>> = {
  PROFESSIONAL: { CRIT_PERF: 3, CRIT_ATTITUDE: 2, TRAINING: 3, PRAISE: -1 },
  TEMPERAMENTAL: { CRIT_PERF: -3, CRIT_ATTITUDE: -4, PRAISE: 2, MOTIVATE: 1 },
  AMBITIOUS: { CRIT_PERF: 2, CRIT_ATTITUDE: -1, MOTIVATE: 3, REASSURE: -2 },
  SENSITIVE: { CRIT_PERF: -4, CRIT_ATTITUDE: -4, TRAINING: -1, PRAISE: 3, REASSURE: 2 },
  ARROGANT: { CRIT_PERF: -3, CRIT_ATTITUDE: -4, PRAISE: -2, TRAINING: -2 },
  LEADER: { CRIT_PERF: 3, CRIT_ATTITUDE: 2, MOTIVATE: 3 },
  EASYGOING: { TRAINING: -1, PRAISE: 1 },
  LOYAL: { PRAISE: 2, CRIT_PERF: 1, MOTIVATE: 2, REASSURE: 2 }
};

const TONE_IDX: Record<ChatTone, 0 | 1 | 2> = { CALM: 0, FIRM: 1, HARSH: 2 };

function recentForm(p: Player): number | null {
  const f = p.formHistory || [];
  if (!f.length) return null;
  const last = f.slice(-3);
  return last.reduce((a, b) => a + b, 0) / last.length;
}

function chatKey(): string {
  return `S${STATE.seasonNum}_D${STATE.calDay}`;
}

export function canChatToday(p: Player): boolean {
  return p.lastChatKey !== chatKey();
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(STATE.rng() * arr.length)] || arr[0];
}

function fill(text: string, p: Player): string {
  return text.replace(/\{name\}/g, p.baseName).replace(/\{coach\}/g, managerShortName(STATE.managerProfile));
}

export function getDefaultManagerLine(p: Player, topic: ChatTopic, tone: ChatTone): string {
  const ln = MANAGER_LINES[topic][tone];
  return fill(L(ln.id, ln.en), p);
}

export function detectHarshText(text: string): boolean {
  const low = text.toLowerCase();
  return HARSH_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(low));
}

export function getPlayerChat(playerId: string): ChatMessage[] {
  if (!STATE.playerChats) STATE.playerChats = {};
  return STATE.playerChats[playerId] || [];
}

let chatSeq = 1;

function pushChat(playerId: string, msg: Omit<ChatMessage, 'id' | 'dayLabel'>): void {
  if (!STATE.playerChats) STATE.playerChats = {};
  const list = STATE.playerChats[playerId] || [];
  list.push({ id: `CHAT_${STATE.seasonNum}_${STATE.calDay}_${chatSeq++}`, dayLabel: `S${STATE.seasonNum} ${fmtDay(STATE.calDay)}`, ...msg });
  STATE.playerChats[playerId] = list.slice(-40);
}

export interface ChatResult {
  outcome: ChatOutcome;
  reply: string;
  effectTxt: string;
}

/**
 * Sends a message to a roster player and resolves the reaction.
 * Returns null when the player can't be chatted to today.
 */
export function sendPlayerChat(rosterIdx: number, topic: ChatTopic, toneIn: ChatTone, rawText: string): ChatResult | null {
  const p = STATE.roster[rosterIdx];
  if (!p || !canChatToday(p)) return null;
  const trait = ensurePersonality(p);
  const mgr = STATE.managerProfile;
  const attrs = mgr?.attrs ?? { tactical: 10, motivation: 10, manManagement: 10, youth: 10, discipline: 10 };

  const typed = rawText.trim().slice(0, 280);
  let tone = toneIn;
  const harshTyped = typed ? detectHarshText(typed) : false;
  if (harshTyped) tone = 'HARSH';
  const managerText = typed || getDefaultManagerLine(p, topic, tone);

  // ---- score ----
  let score = TOPIC_BASE[topic] + (TOPIC_MOD[trait][topic] ?? 0) + TONE_MOD[trait][TONE_IDX[tone]];
  score += (getRapport(p) - 50) / 8;
  score += (attrs.manManagement - 10) * 0.45;
  if (topic === 'MOTIVATE') score += (attrs.motivation - 10) * 0.45;
  if (topic === 'CRIT_ATTITUDE' || topic === 'TRAINING') score += (attrs.discipline - 10) * 0.35;
  score += ((p.morale ?? 70) - 62) / 14;

  const form = recentForm(p);
  if (form !== null) {
    if (topic === 'PRAISE' && form < 6.4 && (trait === 'PROFESSIONAL' || trait === 'LEADER' || trait === 'SENSITIVE')) score -= 3;
    if (topic === 'CRIT_PERF' && form >= 7.4) score -= 4; // unfair criticism of an in-form player
    if (topic === 'CRIT_PERF' && form < 6.4) score += 1.5; // criticism lands when it is deserved
  }
  if (topic === 'REASSURE') {
    if (p.unhappy) score += 1;
    else if (rosterIdx < 5) score -= 2; // starter: "I already play, coach"
  }
  const history = getPlayerChat(p.id).filter((m) => m.from === 'MANAGER');
  const last = history[history.length - 1];
  if (last && last.topic === topic) score -= 2;
  score += (STATE.rng() - 0.5) * 6;

  const outcome: ChatOutcome = score >= 5.5 ? 'POSITIVE' : score >= -1.5 ? 'NEUTRAL' : 'NEGATIVE';

  // ---- effects ----
  const group = TOPIC_GROUP[topic];
  let dMorale = 0;
  let dSharp = 0;
  let dChem = 0;
  let dRapport = 0;
  let resolved = false;
  let wantsOut = false;

  if (group === 'PRAISE') {
    if (outcome === 'POSITIVE') { dMorale = 6; dRapport = 4; }
    else if (outcome === 'NEUTRAL') { dMorale = 2; dRapport = 1; }
    else { dMorale = 1; dSharp = trait === 'ARROGANT' || trait === 'EASYGOING' ? -4 : 0; dRapport = -1; }
  } else if (topic === 'TRAINING') {
    if (outcome === 'POSITIVE') { dSharp = 5; dRapport = 1; }
    else if (outcome === 'NEUTRAL') { dSharp = 2; dMorale = -1; }
    else { dMorale = -5; dRapport = -4; }
  } else if (group === 'CRIT') {
    if (outcome === 'POSITIVE') { dSharp = 4; dMorale = -1; dRapport = 2; dChem = topic === 'CRIT_ATTITUDE' ? 1 : 0; }
    else if (outcome === 'NEUTRAL') { dMorale = -3; dSharp = 1; }
    else { dMorale = -9; dRapport = -6; dChem = topic === 'CRIT_ATTITUDE' ? -3 : -2; wantsOut = trait === 'TEMPERAMENTAL' || trait === 'ARROGANT' || trait === 'AMBITIOUS'; }
  } else if (group === 'MOTIVATE') {
    if (outcome === 'POSITIVE') { dMorale = 5; dSharp = 2; dRapport = 2; dChem = trait === 'LEADER' ? 2 : 0; }
    else if (outcome === 'NEUTRAL') { dMorale = 2; }
    else { dMorale = -3; dRapport = -2; }
  } else {
    if (outcome === 'POSITIVE') { dMorale = 6; dRapport = 3; resolved = Boolean(p.unhappy); }
    else if (outcome === 'NEUTRAL') { dMorale = 1; }
    else { dMorale = -4; dRapport = -3; wantsOut = trait === 'AMBITIOUS' || trait === 'TEMPERAMENTAL' || trait === 'ARROGANT'; }
  }
  if (harshTyped) dRapport -= 2;

  p.morale = addMorale(p.morale ?? 70, dMorale);
  p.sharpness = addSharpness(p.sharpness ?? 62, dSharp);
  p.rapport = clamp(getRapport(p) + dRapport, 0, 100);
  if (dChem) adjustChemistry(dChem);
  if (resolved) {
    p.unhappy = false;
    p.unhappyReason = undefined;
    p.benchedStreak = 0;
    p.transferListed = false;
  }
  // A heavily negative chat with a volatile personality can trigger a transfer request.
  if (wantsOut && score < -6 && !p.unhappy && STATE.rng() < 0.6) {
    p.unhappy = true;
    p.transferListed = true;
    p.unhappyReason = L('Sakit hati setelah obrolan dengan pelatih — minta dijual!', 'Upset after a talk with the manager — wants to leave!');
    pushInboxMessage({
      category: 'MORALE',
      urgent: true,
      titleId: `Konflik Ruang Ganti: ${p.baseName} Minta Dijual`,
      titleEn: `Locker Room Clash: ${p.baseName} Requests a Transfer`,
      bodyId: `Obrolan terakhirmu dengan ${p.baseName} berakhir buruk. Ia kini masuk daftar transfer atas permintaannya sendiri. Coba perbaiki hubungan lewat obrolan tenang soal peran & jam main.`,
      bodyEn: `Your last talk with ${p.baseName} went badly. He is now transfer-listed at his own request. Try to repair it with a calm talk about his role & minutes.`
    });
  }
  p.lastChatKey = chatKey();

  const line = pick(RESPONSE_LINES[trait][group][outcome]);
  const replyText = fill(L(line.id, line.en), p);

  const parts: string[] = [];
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  if (dMorale) parts.push(`Morale ${fmt(dMorale)}`);
  if (dSharp) parts.push(`${L('Ketajaman', 'Sharpness')} ${fmt(dSharp)}`);
  if (dChem) parts.push(`${L('Chemistry', 'Chemistry')} ${fmt(dChem)}`);
  if (dRapport) parts.push(`${L('Hubungan', 'Rapport')} ${fmt(dRapport)}`);
  if (resolved) parts.push(L('Keluhan selesai', 'Complaint resolved'));
  if (p.unhappy && wantsOut && score < -6) parts.push(L('Minta transfer!', 'Transfer request!'));
  const effectTxt = parts.join(' · ') || L('Tidak ada perubahan', 'No change');

  pushChat(p.id, { from: 'MANAGER', text: managerText, topic, tone });
  if (harshTyped && tone !== toneIn) {
    pushChat(p.id, {
      from: 'SYSTEM',
      text: L('Kata-katamu terdengar kasar, jadi pesan ini dibaca sebagai nada Keras.', 'Your wording sounded insulting, so this message reads as Harsh.')
    });
  }
  pushChat(p.id, { from: 'PLAYER', text: replyText, outcome, effectTxt });

  STATE.logs.unshift({
    type: outcome === 'NEGATIVE' ? 'loss' : outcome === 'POSITIVE' ? 'win' : 'info',
    text: L(
      `Obrolan 4 mata dengan ${p.baseName} (${TOPIC_INFO[topic].id}): ${effectTxt}`,
      `1-on-1 chat with ${p.baseName} (${TOPIC_INFO[topic].en}): ${effectTxt}`
    )
  });
  requestRender();
  return { outcome, reply: replyText, effectTxt };
}

export function selectChatPlayer(playerId: string | null): void {
  STATE.chatSelectedId = playerId;
  requestRender();
}
