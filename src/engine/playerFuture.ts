import { answerComplaints } from './complaints';
import type { ConvinceOption, Player, PlayerPromise, PromiseKind, UnrestCause } from '../types';
import { CONVINCE_LINES } from '../data/text/future';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { clubAppeal, clubLastRank } from './aiWorld';
import { round10 } from './dealTerms';
import { calcExpectedWageJt, calcFinalMplRank, calcMarketValueJt, fmtJt, getPlayerMonthlyWageJt } from './financeEngine';
import { sendLetter } from './inboxVoice';
import { adjustChemistry } from './lockerRoom';
import { fillSlots, lines, pickText } from './narrative';
import { paymentDate, today } from './payments';
import { ensurePersonality, getRapport, logFutureTalk } from './playerChat';
import { addMorale } from './team';
import { contentOnBench } from './squadRole';
import { windowDaysLeft } from './transferEngine';

/**
 * How our players feel about staying: unrest that lasts for weeks, talks to win them back, and
 * promises that are remembered. Works on top of morale, rapport and personality; it does not
 * replace them. Unrest is always tied to a cause, fades by itself and never locks a player.
 */

export type FutureLevel = 'CALM' | 'RESTLESS' | 'UPSET' | 'WANTS_OUT';

const RESTLESS = 20;
const UPSET = 45;
const WANTS_OUT = 75;
const TALK_GAP_DAYS = 7;
const CALM_DAYS = 45;
const CONTRACT_DAYS = 21;
const GRACE_DAYS = 14;
/** Serious attempts that excuse a promise to strengthen the squad. */
const TRIES_EXCUSE = 3;
export const GRUDGE_SEASONS = 2;

export const promises = (): PlayerPromise[] => (STATE.promises ??= []);
export const promiseOf = (playerId: string): PlayerPromise | null => promises().find((x) => x.playerId === playerId) ?? null;

/** The monthly wage we promised him in a new contract, or null. */
export function promisedWageJt(p: Player): number | null {
  const x = promiseOf(p.id);
  return x?.kind === 'CONTRACT' ? x.need : null;
}

export function futureLevel(p: Player): FutureLevel {
  const s = p.unrest?.score ?? 0;
  return s >= WANTS_OUT ? 'WANTS_OUT' : s >= UPSET ? 'UPSET' : s >= RESTLESS ? 'RESTLESS' : 'CALM';
}

export function wantsOut(p: Player): boolean {
  return futureLevel(p) === 'WANTS_OUT';
}

/** How far unrest pulls the normal level of a player's morale down. */
export function unrestMoraleShift(p: Player): number {
  return { CALM: 0, RESTLESS: -4, UPSET: -12, WANTS_OUT: -20 }[futureLevel(p)];
}

const CAUSES: Record<UnrestCause, [string, string]> = {
  BID_REJECTED: ['Tawaran {klub} ditolak', 'The {klub} bid was turned down'],
  BID_IGNORED: ['Tawaran {klub} dibiarkan tanpa jawaban', 'The {klub} bid was never answered'],
  LISTED: ['Dimasukkan ke daftar jual tanpa memintanya', 'Put up for sale without asking for it'],
  BIGGER_CLUB: ['Ingin bermain di tim yang lebih kuat', 'Wants to play for a stronger team'],
  PROMISE_BROKEN: ['Janji kepadanya tidak ditepati', 'A promise to him was broken'],
  SENT_DOWN: ['Terlalu lama bermain di tim MDL', 'Spent too long in the MDL team']
};

export function causeText(p: Player): string {
  const u = p.unrest;
  return u ? L(CAUSES[u.cause][0], CAUSES[u.cause][1]).replace('{klub}', u.clubName ?? '') : '';
}

const ours = (p: Player): boolean => STATE.roster.some((x) => x?.id === p.id);

/** Keep the general "unhappy" flag, which other systems read, in line with unrest. */
function sync(p: Player): void {
  if (wantsOut(p)) {
    p.unhappy = true;
    p.unhappyReason = L(`Meminta pindah. ${causeText(p)}.`, `Has asked to leave. ${causeText(p)}.`);
  } else if (p.unrest?.flagged && futureLevel(p) !== 'UPSET') {
    p.unhappy = false;
    p.unhappyReason = undefined;
    p.unrest.flagged = false;
  }
  if (wantsOut(p) && p.unrest) p.unrest.flagged = true;
  if (p.unrest && p.unrest.score < 5 && today() >= Math.max(p.unrest.calmUntil ?? 0, p.unrest.nextTalk ?? 0)) p.unrest = undefined;
}

export function isCalmed(p: Player): boolean {
  return (p.unrest?.calmUntil ?? 0) > today();
}

/** Something happened that makes a player think about leaving. */
export function upset(p: Player, amount: number, cause: Exclude<UnrestCause, 'SENT_DOWN'>, about: { clubName?: string; pull?: number; asked?: boolean } = {}): void {
  if (!ours(p) || p.contract?.isLoan) return;
  // Won over in a talk: only a broken promise or a sale listing still gets through in full
  const softened = isCalmed(p) && (cause === 'BID_REJECTED' || cause === 'BID_IGNORED' || cause === 'BIGGER_CLUB');
  const add = Math.round(amount * (softened ? 0.15 : 1));
  if (add < 5) return;
  const before = futureLevel(p);
  const old = p.unrest;
  p.unrest = { ...old, score: clamp((old?.score ?? 0) + add, 0, 100), cause, clubName: about.clubName, pull: about.pull ?? old?.pull ?? 0, since: today(), fails: old?.fails ?? 0 };
  const hit = -Math.max(3, Math.round(add / 4));
  p.morale = addMorale(p.morale ?? 74, hit);
  sync(p);
  const after = futureLevel(p);
  // A little grumbling is not worth a letter
  if (after === 'CALM') return;
  const topic = after === 'WANTS_OUT' && before !== 'WANTS_OUT' ? 'transfer_request' : { BID_REJECTED: 'bid_rejected', BID_IGNORED: 'bid_ignored', LISTED: 'listed_reaction', BIGGER_CLUB: 'wants_bigger', PROMISE_BROKEN: 'promise_broken' }[cause];
  sendLetter(topic, {
    category: 'MORALE',
    urgent: after !== 'RESTLESS',
    key: p.id,
    futurePlayerId: p.id,
    complaint: 'FUTURE',
    facts: { trait: ensurePersonality(p), broken: cause === 'PROMISE_BROKEN', listed: cause === 'LISTED', bigger: cause === 'BIGGER_CLUB', bid: Boolean(about.clubName), asked: Boolean(about.asked), silent: !about.asked },
    slots: { pemain: p.baseName, klub: about.clubName ?? '' },
    chips: [levelLabelId(after), `Morale ${hit}`.replace('-', '−')],
    titleEn: after === 'WANTS_OUT' ? `${p.baseName} Asks to Leave` : `${p.baseName} Is Unsettled`,
    bodyEn: `${causeEn(p)}. Talk to him about his future, or let him go.`
  });
}

function causeEn(p: Player): string {
  return p.unrest ? CAUSES[p.unrest.cause][1].replace('{klub}', p.unrest.clubName ?? '') : '';
}

export function levelLabelId(l: FutureLevel): string {
  return { CALM: 'Tenang', RESTLESS: 'Gelisah', UPSET: 'Kecewa', WANTS_OUT: 'Meminta pindah' }[l];
}

export function levelLabel(l: FutureLevel): string {
  return L(levelLabelId(l), { CALM: 'Settled', RESTLESS: 'Restless', UPSET: 'Upset', WANTS_OUT: 'Wants out' }[l]);
}

export function relax(p: Player, amount: number): void {
  if (!p.unrest) return;
  p.unrest.score = Math.max(0, p.unrest.score - amount);
  sync(p);
}

/** Leaving the club ends his unrest and any promise made to him. */
export function forgetFuture(p: Player): void {
  p.unrest = undefined;
  STATE.promises = promises().filter((x) => x.playerId !== p.id);
}

/** A new club: old players and old promises are someone else's business. */
export function resetFutures(): void {
  STATE.promises = [];
  STATE.squadQuestions = [];
  STATE.worldPlayers.forEach((p) => (p.unrest = undefined));
}

// ===== TRIGGERS =====

/** A bid was refused or left to lapse. */
export function bidTurnedDown(p: Player, buyerId: string, buyerName: string, how: 'REJECTED' | 'IGNORED' | 'PRICED_OUT', view: 'WANTS' | 'OPEN' | 'STAY' | 'REFUSES', asked: boolean): void {
  // Only somebody who wants the move is hurt. Players who are fine here said so, and meant it
  if (view !== 'WANTS') {
    if (view !== 'OPEN' && how === 'REJECTED') p.rapport = clamp(getRapport(p) + 2, 0, 100);
    return;
  }
  const gap = clubAppeal(buyerId) - clubAppeal(STATE.config.franchiseId);
  const base = (20 + Math.max(0, gap) * 1.5) * (0.5 + (p.ambition ?? 6) / 12) * (1.5 - (p.loyalty ?? 6) / 12);
  upset(p, base * (how === 'IGNORED' ? 1.2 : how === 'PRICED_OUT' ? 0.6 : 1), how === 'IGNORED' ? 'BID_IGNORED' : 'BID_REJECTED', { clubName: buyerName, pull: Math.max(0, gap), asked });
}

/** Would he be hurt to find himself for sale? Not when he has asked to leave. */
export function minds(p: Player): boolean {
  return !p.unhappy && (futureLevel(p) === 'CALM' || p.unrest?.cause === 'LISTED');
}

export function listedForSale(p: Player, on: boolean): void {
  if (on && !minds(p)) {
    // He wanted this: the way is open
    relax(p, 25);
    p.rapport = clamp(getRapport(p) + 4, 0, 100);
    p.morale = addMorale(p.morale ?? 74, 4);
  } else if (on) upset(p, 22 + (p.loyalty ?? 6) * 1.5, 'LISTED');
  else if (p.unrest?.cause === 'LISTED') relax(p, 18);
}

/** At the start of a window ambitious players of a club that fell short look around. */
export function windowAmbitions(): void {
  const rank = clubLastRank(STATE.config.franchiseId);
  if (rank <= 3) return;
  STATE.roster
    .filter((p): p is Player => Boolean(p && !p.contract?.isLoan && p.rating >= 80 && (p.ambition ?? 6) >= 7 && (p.loyalty ?? 6) <= 7 && !contentOnBench(p)))
    .sort((a, b) => b.rating - a.rating)
    .filter(() => STATE.rng() < 0.15 + (rank - 3) * 0.06)
    .slice(0, 2)
    .forEach((p) => upset(p, 24 + (p.ambition ?? 6) * 2 + (rank - 3) * 2, 'BIGGER_CLUB', { pull: (rank - 3) * 2 }));
}

// ===== EVERY DAY =====

export function tickFutures(): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const now = today();
  let loud = 0;
  STATE.roster.forEach((p) => {
    if (!p?.unrest) return;
    const out = wantsOut(p);
    if (out) loud++;
    p.unrest.score = Math.max(0, p.unrest.score - (out ? 0.25 : 0.4) - (p.loyalty ?? 6) * 0.03);
    sync(p);
  });
  if (loud && now % 7 === 0) adjustChemistry(-loud);

  [...promises()].forEach((x) => {
    const p = STATE.roster.find((r) => r?.id === x.playerId);
    if (!p) {
      STATE.promises = promises().filter((y) => y !== x);
      return;
    }
    if (x.dueOn === null) return;
    const left = x.dueOn - now;
    if (left === 7 && !x.grace) promiseLetter(p, x, 'promise_reminder', true);
    if (left >= 0) return;
    if (x.kind === 'CONTRACT') {
      if (!x.grace) {
        x.grace = true;
        x.dueOn = now + GRACE_DAYS;
        promiseLetter(p, x, 'promise_late', true);
      } else breakPromise(x);
    }
  });
}

// ===== PROMISES =====

export function promiseTitle(x: PlayerPromise): string {
  switch (x.kind) {
    case 'STRENGTHEN':
      return L(`Merekrut pemain dengan OVR ${x.need} atau lebih`, `Sign a player rated ${x.need} or better`);
    case 'RESULT':
      return x.need <= 2 ? L('Mencapai grand final MPL ID', 'Reach the MPL ID grand final') : L('Lolos ke playoff', 'Reach the playoffs');
    case 'CONTRACT':
      return L(`Kontrak baru dengan gaji minimal ${fmtJt(x.need)}`, `A new contract worth at least ${fmtJt(x.need)} a month`);
    default:
      return L(`Boleh pindah bila tawarannya bernilai ${fmtJt(x.need)} atau lebih`, `May leave for a bid worth ${fmtJt(x.need)} or more`);
  }
}

export function promiseDeadline(x: PlayerPromise): string {
  if (x.dueOn !== null) return L(`sebelum ${paymentDate(x.dueOn, true)}`, `by ${paymentDate(x.dueOn, true)}`);
  return x.kind === 'RESULT' ? L(`di Season ${x.season}`, `in Season ${x.season}`) : L(`sampai bursa Season ${x.season} ditutup`, `until the Season ${x.season} window closes`);
}

function promiseLetter(p: Player, x: PlayerPromise, topic: string, urgent: boolean): void {
  sendLetter(topic, {
    category: 'MORALE',
    urgent,
    key: p.id,
    futurePlayerId: p.id,
    complaint: topic === 'promise_late' ? 'PROMISE' : undefined,
    facts: { trait: ensurePersonality(p), contract: x.kind === 'CONTRACT', squad: x.kind === 'STRENGTHEN' },
    slots: { pemain: p.baseName },
    chips: [promiseTitle(x), promiseDeadline(x).replace(/^./, (c) => c.toUpperCase())],
    titleEn: { promise_reminder: `Your Promise to ${p.baseName}`, promise_late: `${p.baseName} Is Still Waiting`, promise_kept: `Promise Kept: ${p.baseName}`, promise_excused: `${p.baseName} Saw You Try` }[topic] ?? p.baseName,
    bodyEn: promiseTitle(x)
  });
}

const drop = (x: PlayerPromise): void => {
  STATE.promises = promises().filter((y) => y !== x);
};

function trust(): { kept: number; broken: number } {
  return (STATE.managerTrust ??= { kept: 0, broken: 0 });
}

function keepPromise(x: PlayerPromise): void {
  drop(x);
  trust().kept++;
  const p = STATE.roster.find((r) => r?.id === x.playerId);
  if (!p) return;
  relax(p, 35);
  p.morale = addMorale(p.morale ?? 74, 8);
  p.rapport = clamp(getRapport(p) + 6, 0, 100);
  promiseLetter(p, x, 'promise_kept', false);
}

function breakPromise(x: PlayerPromise): void {
  drop(x);
  trust().broken++;
  const p = STATE.roster.find((r) => r?.id === x.playerId);
  if (!p) return;
  p.rapport = clamp(getRapport(p) - 12, 0, 100);
  if (p.unrest) p.unrest.calmUntil = undefined;
  upset(p, 45, 'PROMISE_BROKEN');
}

function excusePromise(x: PlayerPromise): void {
  drop(x);
  const p = STATE.roster.find((r) => r?.id === x.playerId);
  if (p) promiseLetter(p, x, 'promise_excused', false);
}

/** Promise a player a signing of this level before the window closes. */
export function promiseSigning(p: Player, need: number): void {
  if (promiseOf(p.id)) return;
  promises().push({ id: `PROM_${STATE.seasonNum}_${today()}_${p.id}`, kind: 'STRENGTHEN', playerId: p.id, playerName: p.baseName, madeOn: today(), dueOn: null, season: STATE.seasonNum || 18, need, tried: 0, grace: false });
}

/** A signing may be the reinforcement somebody was promised. */
export function onSigned(signed: Player): void {
  promises().filter((x) => x.kind === 'STRENGTHEN' && x.playerId !== signed.id && signed.rating >= x.need).forEach(keepPromise);
}

/** Serious offers count as trying, even when the other club says no. */
export function onOfferMade(target: Player): void {
  promises().filter((x) => x.kind === 'STRENGTHEN' && target.rating >= x.need).forEach((x) => x.tried++);
}

export function onRenewed(p: Player, wageJt: number): void {
  const x = promiseOf(p.id);
  if (x?.kind === 'CONTRACT' && wageJt >= x.need) keepPromise(x);
  else relax(p, 30);
}

/** Does a bid open the door we promised? */
export function bidMeetsPromise(playerId: string, valueJt: number, buyerId: string): boolean {
  const x = promiseOf(playerId);
  return Boolean(x && x.kind === 'SELL_IF' && valueJt >= x.need && clubAppeal(buyerId) >= clubAppeal(STATE.config.franchiseId) - 4);
}

export function sellPromiseBroken(playerId: string): void {
  const x = promiseOf(playerId);
  if (x?.kind === 'SELL_IF') breakPromise(x);
}

/** He left before the promised contract came. The others notice. */
export function promiseLostOnExit(p: Player): void {
  if (promiseOf(p.id)?.kind === 'CONTRACT') trust().broken++;
  forgetFuture(p);
}

/** Let go as agreed. Call before he leaves, while the promise still exists. */
export function exitAsPromised(playerId: string): void {
  if (promiseOf(playerId)?.kind === 'SELL_IF') trust().kept++;
}

export function onWindowClosed(season: number): void {
  [...promises()].forEach((x) => {
    if (x.season !== season) return;
    if (x.kind === 'STRENGTHEN') (x.tried >= TRIES_EXCUSE ? excusePromise : breakPromise)(x);
    // Nobody paid the price: he had his chance and stays without a grudge
    if (x.kind === 'SELL_IF') excusePromise(x);
  });
}

/** Results are known: promised targets, and the mood a good season brings. */
export function onSeasonEnd(regularRank: number): void {
  const rank = calcFinalMplRank(regularRank);
  const inPlayoffs = Boolean(STATE.playoffs?.seeds.some((x) => x.isUser));
  promises().filter((x) => x.kind === 'RESULT' && x.season <= (STATE.seasonNum || 18)).forEach((x) => ((x.need <= 2 ? rank <= 2 : inPlayoffs) ? keepPromise(x) : breakPromise(x)));
  STATE.roster.forEach((p) => {
    if (p?.unrest && p.unrest.cause !== 'PROMISE_BROKEN') relax(p, rank === 1 ? 40 : rank <= 3 ? 20 : 0);
  });
}

// ===== CONVINCING =====

export interface ConvinceChance {
  option: ConvinceOption;
  chance: number;
  /** What his answer is worth to him, only for this argument. */
  bonus: number;
  blocked: string | null;
  promise: Omit<PlayerPromise, 'id'> | null;
}

export interface Factor {
  label: string;
  value: number;
}

/** What helps or hurts every argument with this player. */
export function convinceFactors(p: Player): Factor[] {
  const t = trust();
  const u = p.unrest;
  const mm = STATE.managerProfile?.attrs.manManagement ?? 10;
  return [
    { label: L('Loyalitas', 'Loyalty'), value: Math.round(((p.loyalty ?? 6) - 6) * 4) },
    { label: L('Ambisi', 'Ambition'), value: -Math.round(((p.ambition ?? 6) - 6) * 3) },
    { label: L('Hubungan denganmu', 'Rapport with you'), value: Math.round((getRapport(p) - 50) * 0.4) },
    { label: L('Kemampuanmu mengelola pemain', 'Your man-management'), value: Math.round((mm - 10) * 2) },
    { label: L('Janjimu di masa lalu', 'Your past promises'), value: clamp(t.kept * 4 - t.broken * 10, -30, 15) },
    { label: L('Tarikan klub lain', 'Pull of the other club'), value: -Math.round(clamp((u?.pull ?? 0) * 1.5, 0, 25)) },
    { label: L('Kekecewaannya', 'How upset he is'), value: -Math.round(Math.max(0, (u?.score ?? 0) - 40) * 0.35) }
  ].filter((x) => x.value !== 0);
}

export const CONVINCE_OPTIONS: ConvinceOption[] = ['PROJECT', 'STRENGTHEN', 'RESULT', 'CONTRACT', 'SELL_IF', 'LOYALTY', 'FIRM'];

export function convinceChances(p: Player): ConvinceChance[] {
  const base = 45 + convinceFactors(p).reduce((a, x) => a + x.value, 0);
  const trait = ensurePersonality(p);
  const starter = STATE.roster.findIndex((x) => x?.id === p.id) < 5;
  const season = STATE.seasonNum || 18;
  const now = today();
  const taken = promiseOf(p.id) ? L('Masih ada janji lain kepadanya.', 'Another promise to him is still open.') : null;
  const mk = (kind: PromiseKind, need: number, dueOn: number | null, inSeason: number): ConvinceChance['promise'] => ({ kind, playerId: p.id, playerName: p.baseName, madeOn: now, dueOn, season: inSeason, need, tried: 0, grace: false });
  const over = !STATE.offSeason && Boolean(STATE.playoffs);
  const target = clubLastRank(STATE.config.franchiseId) <= 4 ? 2 : 6;
  const rows: Record<ConvinceOption, Omit<ConvinceChance, 'option' | 'chance'>> = {
    PROJECT: { bonus: starter ? 10 : -12, blocked: null, promise: null },
    STRENGTHEN: {
      bonus: 16,
      blocked: taken ?? (!STATE.offSeason || windowDaysLeft() < 2 ? L('Hanya saat bursa masih cukup lama.', 'Only while the window has some days left.') : null),
      promise: mk('STRENGTHEN', Math.max(75, p.rating - 3), null, season)
    },
    RESULT: { bonus: target === 2 ? 16 : 12, blocked: taken ?? (over ? L('Musim ini sudah hampir selesai.', 'This season is nearly over.') : null), promise: mk('RESULT', target, null, season) },
    CONTRACT: {
      bonus: getPlayerMonthlyWageJt(p) < calcExpectedWageJt(p) ? 20 : 14,
      blocked: taken,
      promise: mk('CONTRACT', Math.max(Math.round(getPlayerMonthlyWageJt(p) * 1.15), Math.round(calcExpectedWageJt(p) * 0.95)), now + CONTRACT_DAYS, season)
    },
    SELL_IF: { bonus: 32, blocked: taken, promise: mk('SELL_IF', round10(calcMarketValueJt(p) * 1.05), null, STATE.offSeason ? season : season + 1) },
    LOYALTY: { bonus: Math.round(((p.loyalty ?? 6) - 6) * 4) - (trait === 'AMBITIOUS' || trait === 'ARROGANT' ? 10 : 0) + (trait === 'LOYAL' ? 10 : 0), blocked: null, promise: null },
    FIRM: { bonus: trait === 'PROFESSIONAL' ? 5 : trait === 'TEMPERAMENTAL' || trait === 'SENSITIVE' ? -25 : -14, blocked: null, promise: null }
  };
  return CONVINCE_OPTIONS.map((option) => ({ option, ...rows[option], chance: clamp(base + rows[option].bonus, 5, 95) }));
}

/** Why he will not talk about it now, or null. */
export function talkBlocked(p: Player): string | null {
  if (!ours(p)) return L('Pemain ini tidak ada di skuadmu.', 'He is not in your squad.');
  if (p.contract?.isLoan) return L('Masa depannya ditentukan klub asalnya.', 'His future is up to his parent club.');
  const next = p.unrest?.nextTalk ?? 0;
  if (next > today()) return L(`Dia baru saja membahasnya. Coba lagi mulai ${paymentDate(next)}.`, `You have just discussed it. Try again from ${paymentDate(next)}.`);
  return null;
}

/** Is there anything to talk about? */
export function hasFutureTopic(p: Player): boolean {
  return futureLevel(p) !== 'CALM' || Boolean(STATE.offSeason?.deals.some((d) => d.dir === 'OUT' && d.playerId === p.id && d.stage === 'CLUB_REPLY' && d.playerView === 'WANTS'));
}

export interface ConvinceResult {
  ok: boolean;
  coach: string;
  reply: string;
  effects: string[];
}

export function convince(playerId: string, option: ConvinceOption): ConvinceResult | null {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (!p || talkBlocked(p)) return null;
  const row = convinceChances(p).find((x) => x.option === option)!;
  if (row.blocked) return null;
  answerComplaints(playerId);
  const ok = STATE.rng() * 100 < row.chance;
  const bid = STATE.offSeason?.deals.find((d) => d.dir === 'OUT' && d.playerId === p.id && d.stage === 'CLUB_REPLY');
  const u = (p.unrest ??= { score: 0, cause: 'BIGGER_CLUB', clubName: bid?.clubName, pull: bid ? Math.max(0, clubAppeal(bid.clubId) - clubAppeal(STATE.config.franchiseId)) : 0, since: today(), fails: 0 });
  const now = today();
  u.nextTalk = now + TALK_GAP_DAYS;
  const effects: string[] = [];
  const fmt = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const change = (morale: number, rapport: number): void => {
    p.morale = addMorale(p.morale ?? 74, morale);
    p.rapport = clamp(getRapport(p) + rapport, 0, 100);
    effects.push(`Morale ${fmt(morale)}`, `${L('Hubungan', 'Rapport')} ${fmt(rapport)}`);
  };
  if (ok) {
    u.fails = 0;
    u.score = Math.min(u.score * 0.35, RESTLESS - 1);
    u.calmUntil = now + (option === 'FIRM' ? CALM_DAYS / 3 : CALM_DAYS);
    if (option === 'FIRM') change(-3, -2);
    else change(5, 4);
    if (p.transferListed && option !== 'SELL_IF') {
      p.transferListed = false;
      p.askJt = undefined;
      effects.push(L('Ditarik dari daftar jual', 'Taken off the market'));
    }
    if (row.promise) {
      promises().push({ ...row.promise, id: `PROM_${STATE.seasonNum}_${now}_${p.id}` });
      effects.push(L('Janji dicatat', 'Promise recorded'));
    }
    if (bid) bid.playerView = 'STAY';
  } else {
    u.fails++;
    u.score = clamp(u.score + (u.fails >= 2 ? 14 : 6) + (option === 'FIRM' ? 8 : 0), 0, 100);
    change(option === 'FIRM' ? -6 : -3, option === 'FIRM' ? -6 : -1);
  }
  sync(p);
  const facts = { trait: ensurePersonality(p), bench: STATE.roster.findIndex((x) => x?.id === p.id) >= 5 && !contentOnBench(p) };
  const say = (who: 'coach' | 'yes' | 'no'): string => fillSlots(pickText(lines(`future.${option}.${who}`, CONVINCE_LINES[option][who]), facts, 'future')?.item ?? '', { nama: p.baseName });
  const coach = say('coach');
  const reply = say(ok ? 'yes' : 'no');
  logFutureTalk(p.id, coach, reply, ok, effects.join(', '));
  requestRender();
  return { ok, coach, reply, effects };
}
