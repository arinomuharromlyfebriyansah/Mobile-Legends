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
import { addLog } from '../core/activityLog';
import { answerComplaints } from './complaints';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { HARSH_WORDS, MANAGER_LINES_EN, RESPONSE_LINES_EN, TOPIC_GROUP, TOPIC_INFO } from '../data/chatLines';
import { COACH_LINES, PLAYER_REPLIES, SHARED_REPLIES } from '../data/text/chat';
import { getDerbyInfo } from './boardEngine';
import { fmtDay, getNextUserMatch } from './calendar';
import { fillSlots, forget, lines, markSeen, missingSlots, peekText, pickText, recall, remember, type Choice, type Facts, type Slots } from './narrative';
import { currentRuns } from './pressRoom';
import { managerShortName } from './coachCarousel';
import { adjustChemistry } from './lockerRoom';
import { relax, wantsOut as wantsToLeave } from './playerFuture';
import { contentOnBench } from './squadRole';
import { preparedBonus } from './staffNotes';
import { addMorale, addSharpness } from './team';

export const TRAITS: PersonalityTrait[] = [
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

/** The topic and tone that would lift a player of this character, by the same rules as the talk itself. */
export function bestApproach(p: Player, trait: PersonalityTrait): { topic: ChatTopic; tone: ChatTone } {
  const form = recentForm(p);
  const starter = STATE.roster.slice(0, 5).some((x) => x?.id === p.id);
  const topics: ChatTopic[] = [...(starter && !p.unhappy ? [] : (['REASSURE'] as ChatTopic[])), 'MOTIVATE', ...(form !== null && form < 6.4 ? [] : (['PRAISE'] as ChatTopic[]))];
  const tones: ChatTone[] = ['CALM', 'FIRM'];
  const all = topics.flatMap((topic) => tones.map((tone) => ({ topic, tone, score: TOPIC_BASE[topic] + (TOPIC_MOD[trait][topic] ?? 0) + TONE_MOD[trait][TONE_IDX[tone]] })));
  const { topic, tone } = all.sort((a, b) => b.score - a.score)[0];
  return { topic, tone };
}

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

function fill(text: string, p: Player): string {
  return text.replace(/\{name\}/g, p.baseName).replace(/\{coach\}/g, managerShortName(STATE.managerProfile));
}

export function getDefaultManagerLine(p: Player, topic: ChatTopic, tone: ChatTone): string {
  const line = coachLine(p, topic, tone);
  return L(line ? fillSlots(line.item, chatSlots(p)) : '', fill(MANAGER_LINES_EN[topic][tone], p));
}

/** A reminder that minutes were promised only makes sense once some matches have passed. */
const PROMISE_DUE_DAYS = 6;

function chatSlots(p: Player): Slots {
  const next = getNextUserMatch(STATE.calDay);
  return { nama: p.baseName, lawan: next && next.daysAway <= 7 ? next.opp.short : '' };
}

/** Everything a line may react to: form, role, results, and what was said to this player before. */
function chatFacts(p: Player, topic: ChatTopic, tone: ChatTone): Facts {
  const starter = STATE.roster.indexOf(p) < 5;
  const form = recentForm(p);
  const runs = currentRuns();
  const next = getNextUserMatch(STATE.calDay);
  const soon = next !== null && next.daysAway <= 7;
  const past = getPlayerChat(p.id);
  const said = past.filter((m) => m.from === 'MANAGER');
  const answered = past.filter((m) => m.from === 'PLAYER');
  const lastOutcome = answered[answered.length - 1]?.outcome;
  const promise = recall('chatSoon', p.id);
  const morale = p.morale ?? 70;
  return {
    topic,
    tone,
    group: TOPIC_GROUP[topic],
    trait: ensurePersonality(p),
    starter,
    bench: !starter,
    unhappy: Boolean(p.unhappy),
    formHigh: form !== null && form >= 7.4,
    formLow: form !== null && form < 6.4,
    moraleLow: morale < 45,
    tired: (p.stamina ?? 92) < 50 || (p.burnoutDays ?? 0) > 0,
    young: (p.age ?? 20) <= 18,
    senior: (p.age ?? 20) >= 25,
    winStreak: runs.wins,
    lossStreak: runs.losses,
    lastWon: runs.wins > 0,
    lastLost: runs.losses > 0,
    hasNext: soon,
    bigNext: soon && Boolean(getDerbyInfo(STATE.config.franchiseId, next.opp.id)),
    again: said[said.length - 1]?.topic === topic,
    lastBad: lastOutcome === 'NEGATIVE',
    warm: getRapport(p) >= 65,
    cold: getRapport(p) <= 35,
    promised: Boolean(promise) && !starter && STATE.calDay - promise!.day >= PROMISE_DUE_DAYS,
    kept: Boolean(promise) && starter,
    backed: Boolean(recall('backed', p.id, 28)),
    blamed: Boolean(recall('blame', undefined, 14))
  };
}

/** What he answers: a reserve by agreement does not talk about his minutes. */
function replyFacts(p: Player, topic: ChatTopic, tone: ChatTone): Facts {
  const f = chatFacts(p, topic, tone);
  return contentOnBench(p) ? { ...f, bench: false, promised: false } : f;
}

function coachLine(p: Player, topic: ChatTopic, tone: ChatTone): Choice<string> | null {
  return peekText(lines(`co.${topic}.${tone}`, COACH_LINES[topic][tone]), chatFacts(p, topic, tone), 'coach');
}

function replyLine(p: Player, facts: Facts, outcome: ChatOutcome): string {
  const trait = ensurePersonality(p);
  const group = TOPIC_GROUP[facts.topic as ChatTopic];
  const slots = chatSlots(p);
  const pool = [...lines(`rp.${trait}.${group}.${outcome}`, PLAYER_REPLIES[trait][group][outcome]), ...lines(`rp.ALL.${outcome}`, SHARED_REPLIES[outcome])];
  const line = pickText(pool.filter((c) => !missingSlots(c.item, slots).length), facts, 'chat');
  return line ? fillSlots(line.item, slots) : '';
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
  list.push({ id: `CHAT_${STATE.seasonNum}_${STATE.calDay}_${chatSeq++}`, dayLabel: fmtDay(STATE.calDay), ...msg });
  STATE.playerChats[playerId] = list.slice(-40);
}

/** Talks about a player's future appear in the same conversation. */
export function logFutureTalk(playerId: string, coach: string, reply: string, ok: boolean, effectTxt: string): void {
  pushChat(playerId, { from: 'MANAGER', text: coach });
  pushChat(playerId, { from: 'PLAYER', text: reply, outcome: ok ? 'POSITIVE' : 'NEGATIVE', effectTxt });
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
  answerComplaints(p.id);
  const mgr = STATE.managerProfile;
  const attrs = mgr?.attrs ?? { tactical: 10, motivation: 10, manManagement: 10, youth: 10, discipline: 10 };

  const typed = rawText.trim().slice(0, 280);
  let tone = toneIn;
  const harshTyped = typed ? detectHarshText(typed) : false;
  if (harshTyped) tone = 'HARSH';
  // Facts are read before the talk changes morale or adds to the history
  const facts = replyFacts(p, topic, tone);
  const managerText = typed || getDefaultManagerLine(p, topic, tone);
  if (!typed) {
    const used = coachLine(p, topic, tone);
    if (used) markSeen(used.id, 'coach');
  }

  // ---- score ----
  let score = TOPIC_BASE[topic] + (TOPIC_MOD[trait][topic] ?? 0) + TONE_MOD[trait][TONE_IDX[tone]];
  score += (getRapport(p) - 50) / 8;
  score += (attrs.manManagement - 10) * 0.45;
  score += preparedBonus(p.id, topic, tone);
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
    if (outcome === 'POSITIVE') { dMorale = 6; dRapport = 3; resolved = Boolean(p.unhappy) && !wantsToLeave(p); }
    else if (outcome === 'NEUTRAL') { dMorale = 1; }
    else { dMorale = -4; dRapport = -3; wantsOut = trait === 'AMBITIOUS' || trait === 'TEMPERAMENTAL' || trait === 'ARROGANT'; }
  }
  if (harshTyped) dRapport -= 2;

  p.morale = addMorale(p.morale ?? 70, dMorale);
  p.sharpness = addSharpness(p.sharpness ?? 62, dSharp);
  p.rapport = clamp(getRapport(p) + dRapport, 0, 100);
  if (dChem) adjustChemistry(dChem);
  // A good talk eases the wish to leave a little; settling it takes a talk about his future
  if (group === 'REASSURE' && outcome === 'POSITIVE') relax(p, 6);
  if (resolved) {
    p.unhappy = false;
    p.unhappyReason = undefined;
    p.benchedStreak = 0;
  }
  // A heavily negative chat with a volatile personality can trigger a transfer request.
  if (wantsOut && score < -6 && !p.unhappy && STATE.rng() < 0.6) {
    p.unhappy = true;
    p.unhappyReason = L('Percakapan terakhir dengan pelatih berakhir buruk. Dia meminta dijual.', 'Upset after a talk with the manager — wants to leave!');
    sendLetter('chat_clash', {
      category: 'MORALE',
      urgent: true,
      key: p.id,
      slots: { pemain: p.baseName },
      futurePlayerId: p.id,
      complaint: 'CLASH',
      chips: ['Meminta dijual', `Hubungan ${p.rapport ?? 50}`],
      titleEn: `Locker Room Clash: ${p.baseName} Requests a Transfer`,
      bodyEn: `Your last talk with ${p.baseName} went badly. He asks to be sold; the decision is yours. Try to repair it with a calm talk about his role & minutes.`
    });
  }
  p.lastChatKey = chatKey();

  const replyText = L(replyLine(p, facts, outcome), fill(RESPONSE_LINES_EN[trait][group][outcome][0], p));
  // Minutes promised to a substitute are remembered; he brings them up when nothing happens
  if (facts.kept) forget('chatSoon', p.id);
  if (topic === 'REASSURE' && tone !== 'HARSH' && !typed && facts.bench && outcome !== 'NEGATIVE' && !recall('chatSoon', p.id)) remember('chatSoon', p.id);

  const wantsSale = Boolean(p.unhappy && wantsOut && score < -6);
  const describe = (): string => {
    const parts: string[] = [];
    const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
    if (dMorale) parts.push(`Morale ${fmt(dMorale)}`);
    if (dSharp) parts.push(`${L('Ketajaman', 'Sharpness')} ${fmt(dSharp)}`);
    if (dChem) parts.push(`${L('Chemistry', 'Chemistry')} ${fmt(dChem)}`);
    if (dRapport) parts.push(`${L('Hubungan', 'Rapport')} ${fmt(dRapport)}`);
    if (resolved) parts.push(L('Keluhan selesai', 'Complaint resolved'));
    if (wantsSale) parts.push(L('Meminta dijual', 'Transfer request'));
    return parts.join(' · ') || L('Tidak ada perubahan', 'No change');
  };
  const effectTxt = describe();

  pushChat(p.id, { from: 'MANAGER', text: managerText, topic, tone });
  if (harshTyped && tone !== toneIn) {
    pushChat(p.id, {
      from: 'SYSTEM',
      text: L('Pilihan kata itu terdengar menghina, sehingga pesannya diterima dengan nada keras.', 'Your wording sounded insulting, so this message reads as Harsh.')
    });
  }
  pushChat(p.id, { from: 'PLAYER', text: replyText, outcome, effectTxt });

  addLog(outcome === 'NEGATIVE' ? 'loss' : outcome === 'POSITIVE' ? 'win' : 'info', () => L(
      `Bicara berdua dengan ${p.baseName} (${TOPIC_INFO[topic].id}): ${describe()}`,
      `1-on-1 chat with ${p.baseName} (${TOPIC_INFO[topic].en}): ${describe()}`
    ));
  requestRender();
  return { outcome, reply: replyText, effectTxt };
}

export function selectChatPlayer(playerId: string | null): void {
  STATE.chatSelectedId = playerId;
  requestRender();
}
