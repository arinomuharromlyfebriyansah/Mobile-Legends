import type { DealContract, DealLoan, DealTerms, Player, RivalBidOffer, SquadRoleType, TransferDeal } from '../types';
import { noticeMove } from './settling';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { coverDeparture, clubAppeal, clubLastRank, MAX_SQUAD } from './aiWorld';
import { canSign, rivalFor, rivalRaises, rivalSigns } from './biddingWar';
import { recordTransferFeeInCareer } from './boardEngine';
import {
  addOnTotalJt,
  AGENT_FEE_SHARE,
  cashTerms,
  cleanTerms,
  dealValueJt,
  feeForValueJt,
  laterPayments,
  MAX_ADDON_SHARE,
  round10,
  upfrontJt
} from './dealTerms';
import { calcExpectedWageJt, calcMarketValueJt, ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { sendLetter, type LetterInput } from './inboxVoice';
import { adjustChemistry } from './lockerRoom';
import { validateRosterAddImportQuota } from './ovr';
import { bookTransfer, collectSellOn, owedJt, sellOnShareJt } from './payments';
import { ensurePersonality, getRapport } from './playerChat';
import {
  bidMeetsPromise,
  bidTurnedDown,
  exitAsPromised,
  forgetFuture,
  futureLevel,
  GRUDGE_SEASONS,
  isCalmed,
  onOfferMade,
  onSigned,
  promiseOf,
  sellPromiseBroken,
  wantsOut
} from './playerFuture';
import { askingPriceJt } from './transferList';
import { brokeDenial } from './rumours';
import { isMainstay, teammateSold } from './squadQuestions';
import { fmtDay } from './calendar';
import { initPlayerDyn } from './team';
import { addToSquad, departureChip, removeFromSquad, squadCount } from './lineup';
import { aiBudgetJt, aiCanPay, aiFreeJt, aiTransferFee } from './aiBudget';
import { addTransferNews, calcClubAskingPriceJt, clubMoves, getClubNameById, getPlayerReleaseClauseJt, justMoved, movePlayerToAiClub, moveLimits, windowDaysLeft } from './transferEngine';

/** The user's own transfer talks: signing players and answering bids. */

/** Days an open question waits for an answer before the talks lapse. */
const ANSWER_DAYS = 7;
const BID_DAYS = 5;
const COOLDOWN_DAYS = 7;
/** A race with another club does not wait a week. */
const RACE_DAYS = 3;
const OPEN_STAGES = new Set(['CLUB_WAIT', 'CLUB_REPLY', 'PLAYER_TERMS', 'PLAYER_WAIT']);

export interface DealResult {
  ok: boolean;
  msg: string;
}
const fail = (id: string, en: string): DealResult => ({ ok: false, msg: L(id, en) });
const done = (id = '', en = ''): DealResult => ({ ok: true, msg: L(id, en) });

let seq = 1;
const userClub = (): string => STATE.config.franchiseId;

export function activeDeals(): TransferDeal[] {
  return (STATE.offSeason?.deals ?? []).filter((d) => OPEN_STAGES.has(d.stage));
}

export function isOpen(d: TransferDeal): boolean {
  return OPEN_STAGES.has(d.stage);
}

export function getDeal(id: string | undefined): TransferDeal | null {
  return (id && STATE.offSeason?.deals.find((d) => d.id === id)) || null;
}

export function dealFor(playerId: string): TransferDeal | null {
  return activeDeals().find((d) => d.playerId === playerId) ?? null;
}

/** Talks that wait for the manager, not for the other side. */
export function needsAnswer(d: TransferDeal): boolean {
  return d.stage === 'CLUB_REPLY' || d.stage === 'PLAYER_TERMS';
}

export function findPlayer(id: string): Player | null {
  return STATE.roster.find((x) => x?.id === id) ?? STATE.worldPlayers.find((x) => x.id === id) ?? null;
}

// ===== MONEY =====

export function agentFeeJt(d: TransferDeal): number {
  return Math.round(d.terms.feeJt * AGENT_FEE_SHARE);
}

/** Cash that leaves the club on the day the transfer goes through. */
export function cashNeededJt(d: TransferDeal): number {
  if (d.mode === 'LOAN') return d.loan?.feeJt ?? 0;
  return upfrontJt(d.terms) + agentFeeJt(d) + (d.contract?.bonusJt ?? 0);
}

/** Transfer budget that is not already promised in other talks. */
export function freeBudgetJt(exceptId?: string): number {
  const promised = activeDeals()
    .filter((d) => d.dir === 'IN' && d.id !== exceptId)
    .reduce((a, d) => a + cashNeededJt(d), 0);
  return Math.max(0, ensureClubFinances().transferBudgetJt - promised);
}

/** What the board lets the club owe to other clubs in total. */
export function debtLimitJt(): number {
  return Math.max(800, round10(ensureClubFinances().balanceJt * 0.5));
}

export function debtJt(exceptId?: string): number {
  return (
    owedJt('PAY') +
    activeDeals()
      .filter((d) => d.dir === 'IN' && d.id !== exceptId)
      .reduce((a, d) => a + laterPayments(d.terms).reduce((x, y) => x + y, 0), 0)
  );
}

// ===== TIMING =====

/** Date of the next answer. Everyone answers faster when the window is about to close. */
function answerDay(min: number, max: number): number {
  const os = STATE.offSeason!;
  const left = windowDaysLeft();
  if (left <= 0) return STATE.calDay;
  if (os.maxDays <= 7 || left <= 5) return STATE.calDay + 1;
  return STATE.calDay + Math.min(left, min + Math.floor(STATE.rng() * (max - min + 1)));
}

function waitDay(days: number): number {
  return STATE.calDay + Math.min(windowDaysLeft(), days);
}

/** On deadline day answers come at once. */
function settleIfDue(d: TransferDeal): void {
  if (d.dueDay <= STATE.calDay && (d.stage === 'CLUB_WAIT' || d.stage === 'PLAYER_WAIT')) resolve(d);
}

function resolve(d: TransferDeal): void {
  if (d.stage === 'PLAYER_WAIT') resolvePlayer(d);
  else if (d.stage === 'CLUB_WAIT') {
    if (d.dir === 'OUT') (d.auction && d.rivalClub ? resolveAuction : resolveBuyer)(d);
    else if (d.mode === 'LOAN') resolveLoan(d);
    else resolveSeller(d);
  }
}

/** Answers that arrive today, and questions nobody answered in time. */
export function tickDeals(): void {
  activeDeals().forEach((d) => {
    if (d.stage === 'CLUB_WAIT' || d.stage === 'PLAYER_WAIT') {
      if (d.dueDay <= STATE.calDay) resolve(d);
    } else if (d.dueDay < STATE.calDay) {
      const out = d.dir === 'OUT';
      const seller = out ? STATE.roster.find((x) => x?.id === d.playerId) : null;
      const promised = seller ? promisedExit(d, seller) : false;
      close(d, L('Tidak ada jawaban sampai batas waktunya.', 'No answer before the deadline.'));
      if (seller) refused(d, seller, 'IGNORED', promised);
      const target = d.rivalClub && !out ? findPlayer(d.playerId) : null;
      if (target) return loseRace(d, target);
      letter(d, out ? 'bid_expired' : 'talks_lapsed', { titleEn: `Talks Lapsed: ${d.playerName}`, bodyEn: `Nobody answered in time, so the talks with ${d.clubName} about ${d.playerName} are over.` });
    }
  });
}

export function closeAllDeals(): void {
  const open = activeDeals();
  if (!open.length) return;
  open.forEach((d) => {
    const p = d.dir === 'IN' && d.rivalClub ? findPlayer(d.playerId) : null;
    if (p) rivalSigns(d, p);
    close(d, L('Bursa ditutup.', 'The window closed.'));
  });
  sendLetter('window_talks_lost', {
    category: 'TRANSFER',
    facts: { many: open.length > 1 },
    slots: { pemain: open[0].playerName },
    details: open.map((d) => `${d.playerName} (${d.clubName})`),
    titleEn: 'Talks Ended With the Window',
    bodyEn: `Not finished in time: ${open.map((d) => d.playerName).join(', ')}.`
  });
}

function letter(d: TransferDeal, topic: string, input: Omit<LetterInput, 'category' | 'dealId'>): void {
  sendLetter(topic, { category: 'TRANSFER', key: d.playerId, dealId: d.id, ...input, slots: { pemain: d.playerName, klub: d.clubName, ...input.slots } });
}

function note(d: TransferDeal, id: string, en: string): void {
  d.noteId = id;
  d.noteEn = en;
}

function close(d: TransferDeal, reason: string): void {
  d.stage = 'FAILED';
  note(d, reason, reason);
}

/** The other side hangs up for a while. */
function breakOff(d: TransferDeal, id: string, en: string): void {
  d.stage = 'FAILED';
  note(d, id, en);
  STATE.offSeason!.cooldowns[d.playerId] = STATE.calDay + COOLDOWN_DAYS;
}

// ===== BUYING =====

/** Why talks about this player cannot start now, or null. */
export function blockedReason(p: Player, mode: 'PERMANENT' | 'LOAN' = 'PERMANENT'): string | null {
  const os = STATE.offSeason;
  if (!os) return L('Bursa transfer sudah ditutup dan dibuka lagi setelah musim berakhir.', 'The transfer window is closed until the season is over.');
  if (ensureClubFinances().banSeason === os.toSeason) return L('Klub dilarang merekrut pemain pada bursa ini karena cicilan yang belum dibayar.', 'The club may not sign players in this window because of unpaid instalments.');
  if (STATE.roster.some((r) => r?.id === p.id)) return L('Pemain ini sudah ada di skuadmu.', 'He already plays for you.');
  if (p.grudge?.clubId === userClub() && os.toSeason < p.grudge.untilSeason) return L(`${p.baseName} masih kecewa karena pernah dijual olehmu dan menolak bicara.`, `${p.baseName} has not forgiven being sold and refuses to talk.`);
  if (justMoved(p)) return L(`${p.baseName} baru saja pindah klub dan tidak akan pindah lagi pada bursa ini.`, `${p.baseName} has only just moved and will not move again in this window.`);
  const until = os.cooldowns[p.id];
  if (until !== undefined && until > STATE.calDay) return L(`Pembicaraan terakhir gagal. Coba lagi mulai ${fmtDay(until)}.`, `The last talks broke down. Try again from ${fmtDay(until)}.`);
  if (mode === 'LOAN' && !canLoan(p)) return L(`${p.orgName} tidak mau meminjamkan ${p.baseName}.`, `${p.orgName} will not loan out ${p.baseName}.`);
  return null;
}

export function canLoan(p: Player): boolean {
  return p.tier !== 'LFT' && (p.tier === 'MDL' || Boolean(p.transferListed) || p.contract?.squadRole !== 'STARTER' || p.rating <= 83);
}

/** Price range the agents talk about, before the club has named one. */
export function askingRangeJt(p: Player): [number, number] {
  const ask = calcClubAskingPriceJt(p, userClub());
  return [round10(ask * 0.9), round10(ask * 1.1)];
}

function openDeal(p: Player, dir: 'IN' | 'OUT', mode: 'PERMANENT' | 'LOAN', clubId: string, clubName: string, terms: DealTerms): TransferDeal {
  const d: TransferDeal = {
    id: `DEAL_${STATE.seasonNum}_${STATE.calDay}_${seq++}_${p.id}`,
    dir,
    mode,
    playerId: p.id,
    playerName: p.baseName,
    role: p.role,
    ovr: p.rating,
    clubId,
    clubName,
    stage: 'CLUB_WAIT',
    terms,
    counter: null,
    limitJt: 0,
    patience: 3,
    contract: null,
    expectedWageJt: calcExpectedWageJt(p),
    loan: null,
    rivalBid: null,
    dueDay: STATE.calDay,
    openedDay: STATE.calDay,
    noteId: '',
    noteEn: ''
  };
  STATE.offSeason!.deals.unshift(d);
  return d;
}

export function defaultContract(p: Player): DealContract {
  const wage = calcExpectedWageJt(p);
  return { wageJt: Math.round(wage * 1.05), seasons: 2, bonusJt: wage, role: p.rating >= 82 ? 'STARTER' : 'ROTATION' };
}

/** Problems with an offer that our own side sees before it is sent. */
export function checkTerms(terms: DealTerms, p: Player, exceptId?: string): DealResult {
  if (addOnTotalJt(terms) > terms.feeJt * MAX_ADDON_SHARE) {
    return fail(`Add-on paling banyak ${MAX_ADDON_SHARE * 100}% dari biaya transfer.`, `Add-ons may be at most ${MAX_ADDON_SHARE * 100}% of the fee.`);
  }
  const now = upfrontJt(terms) + Math.round(terms.feeJt * AGENT_FEE_SHARE);
  const free = freeBudgetJt(exceptId);
  if (now > free) return fail(`Pembayaran hari pertama ${fmtJt(now)} melebihi anggaran yang tersisa (${fmtJt(free)}).`, `The first payment of ${fmtJt(now)} exceeds the budget left (${fmtJt(free)}).`);
  const later = laterPayments(terms).reduce((a, x) => a + x, 0);
  const debt = debtJt(exceptId) + later;
  if (later > 0 && debt > debtLimitJt()) return fail(`Manajemen membatasi total cicilan klub di ${fmtJt(debtLimitJt())}. Dengan tawaran ini jumlahnya ${fmtJt(debt)}.`, `The board limits what the club owes to ${fmtJt(debtLimitJt())}. This offer brings it to ${fmtJt(debt)}.`);
  if (terms.swapPlayerId) {
    const sp = STATE.roster.find((x) => x?.id === terms.swapPlayerId);
    if (!sp || sp.contract?.isLoan) return fail('Pemain tukar tidak tersedia.', 'The player offered in exchange is not available.');
    if (dealFor(sp.id)) return fail(`${sp.baseName} sedang dibicarakan dengan klub lain.`, `Another club is already in talks about ${sp.baseName}.`);
  }
  void p;
  return done();
}

/** Send a first offer, or a better one after a counter-offer. */
export function sendOffer(playerId: string, raw: DealTerms): DealResult {
  const p = findPlayer(playerId);
  if (!p) return fail('Pemain tidak ditemukan.', 'Player not found.');
  let d = dealFor(playerId);
  if (d && !(d.dir === 'IN' && d.stage === 'CLUB_REPLY')) return fail('Pembicaraan soal pemain ini masih berjalan.', 'Talks about this player are still running.');
  const blocked = d ? null : blockedReason(p);
  if (blocked) return { ok: false, msg: blocked };
  const terms = cleanTerms(raw);
  if (terms.feeJt <= 0 && !terms.swapPlayerId) return fail('Isi biaya transfer lebih dulu.', 'Enter a transfer fee first.');
  const check = checkTerms(terms, p, d?.id);
  if (!check.ok) return check;
  if (!d) {
    d = openDeal(p, 'IN', 'PERMANENT', p.clubId || p.orgId, p.orgName, terms);
    d.limitJt = calcClubAskingPriceJt(p, userClub());
    if (dealValueJt(terms, p, d.clubId, userClub()) >= d.limitJt * 0.55) onOfferMade(p);
  }
  d.terms = terms;
  d.counter = null;
  d.stage = 'CLUB_WAIT';
  d.dueDay = answerDay(1, 3);
  note(d, '', '');
  settleIfDue(d);
  requestRender();
  return done();
}

function resolveSeller(d: TransferDeal): void {
  const p = findPlayer(d.playerId);
  if (!p || (p.clubId || p.orgId) !== d.clubId) {
    close(d, L('Pemain ini sudah pindah klub.', 'He has already moved.'));
    letter(d, 'talks_lapsed', { titleEn: `Too Late for ${d.playerName}`, bodyEn: `${d.playerName} is no longer at ${d.clubName}.` });
    return;
  }
  const value = dealValueJt(d.terms, p, d.clubId, userClub());
  const ratio = value / Math.max(1, d.limitJt);
  if (d.rivalClub) {
    const beaten = value > d.rivalClub.valueJt;
    if (beaten && !rivalRaises(d.rivalClub, value)) {
      const loser = d.rivalClub.clubName;
      d.rivalClub = null;
      addTransferNews('BIDDING_WAR', `${loser} mundur dari perebutan ${p.baseName}.`, `${loser} drop out of the race for ${p.baseName}.`);
      openContractTalks(d, p, 'war_won', loser);
    } else if (beaten) askToBeatRival(d, p, true);
    else loseRace(d, p);
    return;
  }
  const rival = ratio >= 0.85 ? rivalFor(d, p, value) : null;
  if (rival) {
    d.rivalClub = rival;
    askToBeatRival(d, p, false);
    return;
  }
  if (ratio >= 0.97) {
    openContractTalks(d, p, 'club_accept');
    return;
  }

  const lowball = ratio < 0.55;
  d.patience -= lowball ? 2 : 1;
  if (d.patience <= 0) {
    breakOff(d, lowball ? 'Tawarannya terlalu jauh dari harga mereka.' : 'Mereka tidak mau menawar lebih lama.', lowball ? 'The offer was too far from their price.' : 'They are done haggling.');
    letter(d, 'club_reject', {
      facts: { lowball },
      chips: [`Tawaran terakhir ${fmtJt(d.terms.feeJt)}`, `Bicara lagi mulai ${fmtDay(STATE.offSeason!.cooldowns[d.playerId])}`],
      titleEn: `${d.clubName} End the Talks About ${d.playerName}`,
      bodyEn: `${d.noteEn} They will not pick up the phone for ${COOLDOWN_DAYS} days.`
    });
    return;
  }
  // They come down a little when the offer is serious, and dig in when it is not
  d.limitJt = round10(d.limitJt * (lowball ? 1.05 : 0.95));
  const allCash = dealValueJt({ ...d.terms, upfrontPct: 100, instalments: 0 }, p, d.clubId, userClub());
  const heavyAddOns = addOnTotalJt(d.terms) > d.terms.feeJt * 0.3;
  const why = lowball ? 'LOW' : allCash >= d.limitJt * 0.97 ? 'UPFRONT' : heavyAddOns ? 'ADDONS' : 'FEE';
  const ask: DealTerms = { ...d.terms, addOns: d.terms.addOns.map((a) => ({ ...a })) };
  if (why === 'UPFRONT') {
    ask.upfrontPct = Math.min(80, Math.max(50, ask.upfrontPct + 20));
    ask.instalments = Math.min(2, ask.instalments);
  }
  if (why === 'ADDONS') ask.addOns = ask.addOns.map((a) => ({ ...a, amountJt: round10(a.amountJt * 0.5) }));
  ask.feeJt = Math.max(d.terms.feeJt, feeForValueJt(d.limitJt, ask, p, d.clubId, userClub()));
  d.counter = ask;
  d.stage = 'CLUB_REPLY';
  d.dueDay = waitDay(ANSWER_DAYS);
  const reasons: Record<typeof why, [string, string]> = {
    LOW: ['Tawaranmu jauh di bawah harga mereka.', 'Your offer is far below their price.'],
    UPFRONT: ['Nilainya cukup, tetapi mereka ingin lebih banyak uang di muka.', 'The value is right, but they want more of it up front.'],
    ADDONS: ['Terlalu banyak bagian yang bergantung pada add-on.', 'Too much of the offer depends on add-ons.'],
    FEE: ['Nilai paketnya belum sampai.', 'The package is not worth enough yet.']
  };
  note(d, ...reasons[why]);
  letter(d, 'club_counter', {
    urgent: true,
    facts: { low: why === 'LOW', upfront: why === 'UPFRONT', addons: why === 'ADDONS', last: d.patience === 1 },
    chips: [`Minta ${fmtJt(ask.feeJt)}`, ask.instalments > 0 ? `Uang muka ${ask.upfrontPct}%` : 'Dibayar penuh di muka', d.patience === 1 && 'Kesempatan terakhir'],
    titleEn: `${d.clubName} Want More for ${d.playerName}`,
    bodyEn: `${d.noteEn} Their counter-offer: ${fmtJt(ask.feeJt)}.${d.patience === 1 ? ' This is their last word.' : ''}`
  });
}

/** Another club offers more. The seller lets us answer. */
function askToBeatRival(d: TransferDeal, p: Player, again: boolean): void {
  const r = d.rivalClub!;
  const ask: DealTerms = { ...d.terms, addOns: d.terms.addOns.map((a) => ({ ...a })) };
  ask.feeJt = Math.max(d.terms.feeJt + 10, feeForValueJt(r.valueJt * 1.02, ask, p, d.clubId, userClub()) + 10);
  d.counter = ask;
  d.stage = 'CLUB_REPLY';
  d.dueDay = waitDay(RACE_DAYS);
  d.raceDay = STATE.calDay;
  note(d, `${r.clubName} menawar paket senilai ${fmtJt(r.valueJt)}. Tawaranmu harus lebih tinggi, atau dia pindah ke sana.`, `${r.clubName} bid a package worth ${fmtJt(r.valueJt)}. Beat it, or he goes there.`);
  letter(d, 'club_war', {
    urgent: true,
    facts: { more: again },
    slots: { saingan: r.clubName },
    chips: [`Tawaran ${r.clubName} ${fmtJt(r.valueJt)}`, `Untuk unggul ${fmtJt(ask.feeJt)}`, `Jawab sebelum ${fmtDay(d.dueDay)}`],
    titleEn: `${r.clubName} Bid Against You for ${d.playerName}`,
    bodyEn: d.noteEn
  });
}

/** We gave up or were outbid. */
function loseRace(d: TransferDeal, p: Player): void {
  const r = d.rivalClub!;
  const gone = rivalSigns(d, p);
  close(d, gone ? L(`Dia pindah ke ${r.clubName}.`, `He joined ${r.clubName}.`) : L('Kamu mundur dari perebutan.', 'You left the race.'));
  if (gone) letter(d, 'war_lost', { slots: { saingan: r.clubName }, chips: [`Nilai akhir ${fmtJt(r.valueJt)}`], titleEn: `${r.clubName} Win the Race for ${d.playerName}`, bodyEn: `${d.playerName} joins ${r.clubName} for a package worth ${fmtJt(r.valueJt)}.` });
}

/** Take the other club's counter-offer as it is. */
export function acceptCounter(dealId: string): DealResult {
  const d = getDeal(dealId);
  const p = d && findPlayer(d.playerId);
  if (!d || !p || d.dir !== 'IN' || d.stage !== 'CLUB_REPLY' || !d.counter) return fail('Tawaran ini sudah tidak berlaku.', 'This offer is no longer open.');
  const check = checkTerms(d.counter, p, d.id);
  if (!check.ok) return check;
  // In a race the price is only our next bid: the other club may still answer
  if (d.rivalClub) return sendOffer(d.playerId, d.counter);
  d.terms = d.counter;
  openContractTalks(d, p, null);
  requestRender();
  return done();
}

/** Paying the clause in one go leaves the club no say. */
export function payReleaseClause(playerId: string): DealResult {
  const p = findPlayer(playerId);
  if (!p) return fail('Pemain tidak ditemukan.', 'Player not found.');
  const old = dealFor(playerId);
  if (old && !(old.dir === 'IN' && old.stage === 'CLUB_REPLY')) return fail('Pembicaraan soal pemain ini masih berjalan.', 'Talks about this player are still running.');
  const blocked = old ? null : blockedReason(p);
  if (blocked) return { ok: false, msg: blocked };
  const terms = cashTerms(getPlayerReleaseClauseJt(p));
  const check = checkTerms(terms, p, old?.id);
  if (!check.ok) return check;
  const d = old ?? openDeal(p, 'IN', 'PERMANENT', p.clubId || p.orgId, p.orgName, terms);
  d.terms = terms;
  d.rivalClub = null;
  openContractTalks(d, p, null);
  requestRender();
  return done();
}

/** Free agents have no club to ask. */
export function approachFreeAgent(playerId: string): DealResult {
  const p = findPlayer(playerId);
  if (!p || p.tier !== 'LFT') return fail('Pemain tidak ditemukan.', 'Player not found.');
  if (dealFor(playerId)) return done();
  const blocked = blockedReason(p);
  if (blocked) return { ok: false, msg: blocked };
  openContractTalks(openDeal(p, 'IN', 'PERMANENT', 'LFT', 'Free Agent', cashTerms(0)), p, null);
  requestRender();
  return done();
}

function rollRival(p: Player, feeJt: number): RivalBidOffer | null {
  if (STATE.offSeason?.seasonReady) return null;
  const demand = p.rating >= 85 ? 0.45 : p.rating >= 80 || p.isWonderkid ? 0.28 : 0.1;
  if (STATE.rng() > demand) return null;
  const rivals = S18_CLUBS.filter((c) => c.tier <= 2 && canSign(c.orgId, p) && aiCanPay(c.orgId, feeJt));
  if (!rivals.length) return null;
  const rival = rivals[Math.floor(STATE.rng() * rivals.length)];
  const wageJt = Math.round(calcExpectedWageJt(p) * (0.98 + STATE.rng() * 0.22));
  addTransferNews('BIDDING_WAR', `${rival.name} ikut mendekati ${p.baseName}, incaran ${STATE.config.teamName}.`, `${rival.name} join ${STATE.config.teamName} in the race for ${p.baseName}.`);
  return { clubId: rival.orgId, clubName: rival.name, prestige: rival.prestige, wageJt, rolePromise: p.rating >= 81 ? 'STARTER' : 'ROTATION' };
}

function openContractTalks(d: TransferDeal, p: Player, topic: string | null, beaten = ''): void {
  d.stage = 'PLAYER_TERMS';
  d.counter = null;
  d.patience = 3;
  d.contract = null;
  d.expectedWageJt = calcExpectedWageJt(p);
  d.rivalBid = beaten ? null : rollRival(p, d.terms.feeJt);
  d.dueDay = waitDay(ANSWER_DAYS);
  note(d, 'Klubnya sudah setuju. Sekarang giliran pemainnya.', 'The club has agreed. Now it is up to the player.');
  if (d.clubId === 'LFT') note(d, 'Dia bebas transfer, jadi hanya kontraknya yang perlu disepakati.', 'He is a free agent, so only the contract has to be agreed.');
  if (!topic) return;
  letter(d, topic, {
    urgent: true,
    facts: { rival: Boolean(d.rivalBid) },
    slots: { saingan: d.rivalBid?.clubName ?? beaten },
    chips: [`Biaya ${fmtJt(d.terms.feeJt)}`, `Gaji yang diharapkan sekitar ${fmtJt(d.expectedWageJt)}`, d.rivalBid && `Saingan: ${d.rivalBid.clubName}, gaji ${fmtJt(d.rivalBid.wageJt)}`],
    titleEn: `${d.clubName} Accept Your Offer for ${d.playerName}`,
    bodyEn: `You can now agree a contract with him.${d.rivalBid ? ` ${d.rivalBid.clubName} are also talking to him.` : ''}`
  });
}

/** Why he could not be registered if he signed today, or null. */
function registrationProblem(d: TransferDeal, p: Player): string | null {
  const swapIdx = d.terms.swapPlayerId ? STATE.roster.findIndex((r) => r?.id === d.terms.swapPlayerId) : -1;
  if (d.terms.swapPlayerId && swapIdx < 0) return L('Pemain tukar sudah tidak ada di skuad.', 'The player offered in exchange has left the squad.');
  const quota = validateRosterAddImportQuota(STATE.roster, p, swapIdx >= 0 ? swapIdx : null);
  return quota.ok ? null : quota.reason ?? L('Kuota pemain asing penuh.', 'The import quota is full.');
}

export function offerContract(dealId: string, raw: DealContract): DealResult {
  const d = getDeal(dealId);
  const p = d && findPlayer(d.playerId);
  if (!d || !p || d.stage !== 'PLAYER_TERMS') return fail('Pembicaraan ini sudah berakhir.', 'These talks are over.');
  const contract: DealContract = {
    wageJt: clamp(Math.round(raw.wageJt) || 0, 10, 300),
    seasons: clamp(Math.round(raw.seasons) || 1, 1, 4),
    bonusJt: Math.max(0, Math.round(raw.bonusJt) || 0),
    role: raw.role
  };
  const problem = registrationProblem(d, p);
  if (problem) return { ok: false, msg: problem };
  const cash = upfrontJt(d.terms) + agentFeeJt(d) + contract.bonusJt;
  if (cash > freeBudgetJt(d.id)) return fail(`Dana yang dibutuhkan ${fmtJt(cash)}, sedangkan anggaran tersisa ${fmtJt(freeBudgetJt(d.id))}.`, `This needs ${fmtJt(cash)}, and ${fmtJt(freeBudgetJt(d.id))} is left in the budget.`);
  d.contract = contract;
  d.stage = 'PLAYER_WAIT';
  note(d, '', '');
  d.dueDay = answerDay(1, 2);
  settleIfDue(d);
  requestRender();
  return done();
}

function roleScore(role: SquadRoleType, p: Player): number {
  if (role === 'STARTER') return 0.14;
  if (role === 'ROTATION') return p.rating >= 84 ? -0.14 : 0.04;
  return p.rating >= 81 ? -0.26 : -0.04;
}

function resolvePlayer(d: TransferDeal): void {
  const p = findPlayer(d.playerId);
  const c = d.contract;
  if (!p || !c) return close(d, L('Pemain tidak tersedia.', 'The player is not available.'));
  const fin = ensureClubFinances();
  const expected = Math.max(12, d.expectedWageJt);
  const ambitionReq = (p.ambition ?? 6) * 8 + 20;
  const monthlyBonus = c.bonusJt / (c.seasons * 6);
  const rest = (fin.prestige - ambitionReq) * 0.008 + (STATE.summary?.isDomChamp || STATE.intl ? 0.08 : 0) + roleScore(c.role, p);
  const utility = (c.wageJt + monthlyBonus) / expected + rest;

  if (d.rivalBid) {
    const rv = d.rivalBid;
    if (utility < rv.wageJt / expected + (rv.prestige - ambitionReq) * 0.008 + roleScore(rv.rolePromise, p)) {
      close(d, L(`Dia memilih ${rv.clubName}.`, `He chose ${rv.clubName}.`));
      collectSellOn(p, d.terms.feeJt);
      aiTransferFee(rv.clubId, d.clubId, d.terms.feeJt);
      movePlayerToAiClub(p, rv.clubId, rv.wageJt, rv.rolePromise);
      coverDeparture(d.clubId, p);
      clubMoves(rv.clubId).in++;
      addTransferNews('OFFICIAL', `${p.baseName} memilih ${rv.clubName} setelah juga berbicara dengan ${STATE.config.teamName}.`, `${p.baseName} chooses ${rv.clubName} after also talking to ${STATE.config.teamName}.`);
      letter(d, 'rival_won', { slots: { saingan: rv.clubName }, chips: [`Gaji di sana ${fmtJt(rv.wageJt)}`], titleEn: `${d.playerName} Joins ${rv.clubName}`, bodyEn: `${d.playerName} turned down your contract and signed for ${rv.clubName}.` });
      return;
    }
  }

  if (utility < 0.96) {
    d.patience--;
    if (d.patience <= 0) {
      breakOff(d, 'Dia tidak tertarik lagi.', 'He is no longer interested.');
      letter(d, 'player_no', { titleEn: `${d.playerName} Ends the Talks`, bodyEn: `${d.playerName} did not like any of your offers and stays where he is.` });
      return;
    }
    d.stage = 'PLAYER_TERMS';
    d.dueDay = waitDay(ANSWER_DAYS);
    const wants = Math.max(c.wageJt + 1, Math.ceil((0.97 - rest) * expected - monthlyBonus));
    const roleIssue = c.role !== 'STARTER' && p.rating >= 81;
    note(
      d,
      `Dia meminta gaji sekitar ${fmtJt(wants)} per bulan${roleIssue ? ', atau jaminan bermain sebagai starter' : ''}.`,
      `He wants about ${fmtJt(wants)} a month${roleIssue ? ', or a guaranteed starting place' : ''}.`
    );
    letter(d, 'player_counter', {
      urgent: true,
      facts: { role: roleIssue, last: d.patience === 1 },
      chips: [`Minta sekitar ${fmtJt(wants)} per bulan`, roleIssue && 'Ingin jadi starter', d.patience === 1 && 'Kesempatan terakhir'],
      titleEn: `${d.playerName} Wants Better Terms`,
      bodyEn: d.noteEn
    });
    return;
  }

  const problem = registrationProblem(d, p) ?? (cashNeededJt(d) > freeBudgetJt(d.id) ? L('Anggaran transfer tidak lagi cukup.', 'The transfer budget no longer covers it.') : null);
  if (problem) {
    d.stage = 'PLAYER_TERMS';
    d.dueDay = waitDay(ANSWER_DAYS);
    note(d, problem, problem);
    letter(d, 'signing_blocked', { urgent: true, chips: [problem], titleEn: `${d.playerName} Cannot Be Registered Yet`, bodyEn: `He said yes, but: ${problem}` });
    return;
  }
  completeSigning(d, p, c);
}

function joinClub(p: Player): void {
  const club = getS18ClubProfile(userClub());
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.transferListed = false;
  p.askJt = undefined;
  p.unhappy = false;
  p.benchedStreak = 0;
  p.grudge = undefined;
  p.movedFor = STATE.offSeason?.toSeason;
  noticeMove(p);
  forgetFuture(p);
}

function completeSigning(d: TransferDeal, p: Player, c: DealContract): void {
  const os = STATE.offSeason!;
  const fromClub = p.orgName;
  const fee = d.terms.feeJt;
  const free = d.clubId === 'LFT';
  if (p.clubId && S18_CLUBS.some((x) => x.orgId === p.clubId)) clubMoves(p.clubId).out++;

  const swapIdx = d.terms.swapPlayerId ? STATE.roster.findIndex((r) => r?.id === d.terms.swapPlayerId) : -1;
  const swapped = swapIdx >= 0 ? STATE.roster[swapIdx] : null;
  if (swapped) {
    removeFromSquad(swapped.id);
    if (S18_CLUBS.some((x) => x.orgId === d.clubId)) {
      movePlayerToAiClub(swapped, d.clubId, calcExpectedWageJt(swapped), 'STARTER');
      clubMoves(d.clubId).in++;
    } else {
      swapped.clubId = d.clubId;
      swapped.orgId = d.clubId;
      swapped.orgName = d.clubName;
      swapped.orgShort = p.orgShort;
      swapped.tier = p.tier;
    }
  }

  if (!free) bookTransfer('PAY', p, d.clubName, d.terms, userClub(), os.toSeason);
  if (!free) aiTransferFee(null, d.clubId, fee);
  recordFinanceEntry('EXPENSE', agentFeeJt(d), `Biaya agen ${p.baseName}`, `Agent fee: ${p.baseName}`, true);
  recordFinanceEntry('EXPENSE', c.bonusJt, `Bonus tanda tangan ${p.baseName}`, `Signing bonus: ${p.baseName}`, true);

  joinClub(p);
  p.contract = {
    wageMonthlyIDR: c.wageJt * 1_000_000,
    seasonsLeft: c.seasons,
    releaseClauseIDR: Math.round(Math.max(calcMarketValueJt(p), fee) * 1.85) * 1_000_000,
    squadRole: c.role,
    isLoan: false,
    parentClubId: null,
    optionToBuyIDR: null
  };
  p.salary = c.wageJt;
  p.contractEnd = os.toSeason + c.seasons;
  p.sellOn = d.terms.sellOnPct > 0 && !free ? { clubId: d.clubId, clubName: d.clubName, pct: d.terms.sellOnPct, baseJt: fee } : undefined;
  initPlayerDyn(p);
  addToSquad(p);
  coverDeparture(d.clubId, p);
  adjustChemistry(-6);
  onSigned(p);
  const fin = ensureClubFinances();
  if (p.rating >= 86) fin.fanbase = clamp(fin.fanbase + 2, 40, 100);

  d.stage = 'DONE';
  note(d, 'Resmi bergabung.', 'Signed.');
  const with_ = swapped ? L(` ditambah ${swapped.baseName}`, ` plus ${swapped.baseName}`) : '';
  addTransferNews(
    'OFFICIAL',
    `${STATE.config.teamName} merekrut ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${fromClub}, ${free ? 'tanpa biaya transfer' : fmtJt(fee)}${with_}.`,
    `${STATE.config.teamName} sign ${p.baseName} (${p.role}, OVR ${p.rating}) from ${fromClub}, ${free ? 'on a free transfer' : fmtJt(fee)}${with_}.`
  );
  if (fee > 0) recordTransferFeeInCareer(fee, `${p.baseName} (${fromClub} → ${userClub()}, ${fmtJt(fee)})`);
  const later = laterPayments(d.terms);
  letter(d, 'signing', {
    slots: { klub: fromClub },
    facts: { free },
    chips: [`${p.role}, OVR ${p.rating}`, free ? 'Tanpa biaya transfer' : `Biaya ${fmtJt(fee)}`, later.length > 0 && `${later.length} cicilan`, `Gaji ${fmtJt(c.wageJt)} per bulan`, `${c.seasons} musim`],
    titleEn: `Official Signing: ${p.baseName}`,
    bodyEn: `${p.baseName} joins from ${fromClub} (fee ${fmtJt(fee)}${later.length ? `, ${later.length} instalments` : ''}, wage ${fmtJt(c.wageJt)} a month, ${c.seasons} seasons).`
  });
}

// ===== LOANS =====

export function defaultLoan(p: Player): DealLoan {
  const mv = calcMarketValueJt(p);
  return { feeJt: Math.max(50, round10(mv * 0.16)), wageSplitPct: 75, optionToBuyJt: round10(mv * 1.1) };
}

export function sendLoanOffer(playerId: string, raw: DealLoan): DealResult {
  const p = findPlayer(playerId);
  if (!p) return fail('Pemain tidak ditemukan.', 'Player not found.');
  let d = dealFor(playerId);
  if (d && !(d.dir === 'IN' && d.mode === 'LOAN' && d.stage === 'CLUB_REPLY')) return fail('Pembicaraan soal pemain ini masih berjalan.', 'Talks about this player are still running.');
  const blocked = d ? null : blockedReason(p, 'LOAN');
  if (blocked) return { ok: false, msg: blocked };
  const loan: DealLoan = { feeJt: Math.max(0, Math.round(raw.feeJt) || 0), wageSplitPct: clamp(Math.round(raw.wageSplitPct) || 75, 50, 100), optionToBuyJt: Math.max(0, Math.round(raw.optionToBuyJt) || 0) };
  if (loan.feeJt > freeBudgetJt(d?.id)) return fail(`Biaya pinjaman melebihi anggaran yang tersisa (${fmtJt(freeBudgetJt(d?.id))}).`, `The loan fee exceeds the budget left (${fmtJt(freeBudgetJt(d?.id))}).`);
  const probe = d ?? openDeal(p, 'IN', 'LOAN', p.clubId || p.orgId, p.orgName, cashTerms(0));
  const problem = registrationProblem(probe, p);
  if (problem) {
    if (!d) STATE.offSeason!.deals = STATE.offSeason!.deals.filter((x) => x !== probe);
    return { ok: false, msg: problem };
  }
  d = probe;
  d.loan = loan;
  d.stage = 'CLUB_WAIT';
  d.dueDay = answerDay(1, 2);
  note(d, '', '');
  settleIfDue(d);
  requestRender();
  return done();
}

function resolveLoan(d: TransferDeal): void {
  const p = findPlayer(d.playerId);
  const loan = d.loan;
  if (!p || !loan || (p.clubId || p.orgId) !== d.clubId) return close(d, L('Pemain ini sudah pindah klub.', 'He has already moved.'));
  const mv = calcMarketValueJt(p);
  const needed = Math.max(60, Math.round(mv * 0.14));
  const score = loan.feeJt + (loan.wageSplitPct - 50) * 1.4 + (loan.optionToBuyJt >= mv ? 25 : 0);
  if (score < needed) {
    d.patience--;
    if (d.patience <= 0) {
      breakOff(d, 'Mereka memilih mempertahankannya.', 'They prefer to keep him.');
      letter(d, 'club_reject', { facts: { lowball: false }, titleEn: `No Loan for ${d.playerName}`, bodyEn: `${d.clubName} prefer to keep ${d.playerName}.` });
      return;
    }
    d.stage = 'CLUB_REPLY';
    d.dueDay = waitDay(ANSWER_DAYS);
    const fee = round10(loan.feeJt + (needed - score) + 5);
    note(d, `Mereka ingin biaya pinjaman sekitar ${fmtJt(fee)}, atau porsi gaji yang lebih besar.`, `They want a loan fee of about ${fmtJt(fee)}, or a larger share of his wage.`);
    letter(d, 'loan_counter', { urgent: true, chips: [`Minta sekitar ${fmtJt(fee)}`, `Porsi gaji sekarang ${loan.wageSplitPct}%`], titleEn: `${d.clubName} Want More for the Loan of ${d.playerName}`, bodyEn: d.noteEn });
    return;
  }
  const problem = registrationProblem(d, p) ?? (loan.feeJt > freeBudgetJt(d.id) ? L('Anggaran transfer tidak lagi cukup.', 'The transfer budget no longer covers it.') : null);
  if (problem) {
    d.stage = 'CLUB_REPLY';
    d.dueDay = waitDay(ANSWER_DAYS);
    note(d, problem, problem);
    letter(d, 'signing_blocked', { urgent: true, chips: [problem], titleEn: `${d.playerName} Cannot Be Registered Yet`, bodyEn: `The clubs agree, but: ${problem}` });
    return;
  }

  const parentId = p.clubId || p.orgId;
  recordFinanceEntry('EXPENSE', loan.feeJt, `Biaya pinjaman ${p.baseName} dari ${d.clubName}`, `Loan fee: ${p.baseName} from ${d.clubName}`, true);
  const old = p.contract;
  if (S18_CLUBS.some((x) => x.orgId === parentId)) clubMoves(parentId).out++;
  joinClub(p);
  p.contract = {
    wageMonthlyIDR: old?.wageMonthlyIDR ?? d.expectedWageJt * 1_000_000,
    seasonsLeft: 1,
    releaseClauseIDR: old?.releaseClauseIDR ?? Math.round(mv * 1.8) * 1_000_000,
    squadRole: 'ROTATION',
    isLoan: true,
    parentClubId: parentId,
    parentClubName: d.clubName,
    wageSplitPct: loan.wageSplitPct,
    optionToBuyIDR: loan.optionToBuyJt > 0 ? loan.optionToBuyJt * 1_000_000 : null
  };
  initPlayerDyn(p);
  addToSquad(p);
  coverDeparture(parentId, p);
  adjustChemistry(-3);
  onSigned(p);
  d.stage = 'DONE';
  note(d, 'Resmi dipinjam satu musim.', 'On loan for one season.');
  addTransferNews('LOAN', `${STATE.config.teamName} meminjam ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${d.clubName} selama satu musim.`, `${STATE.config.teamName} loan ${p.baseName} (${p.role}, OVR ${p.rating}) from ${d.clubName} for one season.`);
  letter(d, 'loan_done', {
    facts: { option: loan.optionToBuyJt > 0 },
    chips: [`Biaya ${fmtJt(loan.feeJt)}`, `Porsi gaji ${loan.wageSplitPct}%`, loan.optionToBuyJt > 0 && `Opsi beli ${fmtJt(loan.optionToBuyJt)}`],
    titleEn: `Loan Agreed: ${p.baseName}`,
    bodyEn: `${p.baseName} joins on loan from ${d.clubName} for one season.`
  });
}

/** Walk away from talks we started, or turn down a bid. */
export function endTalks(dealId: string): void {
  const d = getDeal(dealId);
  if (!d || !isOpen(d)) return;
  if (d.dir === 'OUT') {
    rejectBid(d);
    return;
  }
  const p = d.rivalClub ? findPlayer(d.playerId) : null;
  if (p) loseRace(d, p);
  else close(d, L('Kamu mengakhiri pembicaraan.', 'You ended the talks.'));
  requestRender();
}

// ===== SELLING =====

export type MoveView = 'WANTS' | 'OPEN' | 'STAY' | 'REFUSES';

/** How one of our players feels about joining a club. */
export function playerMoveView(p: Player, buyerId: string): MoveView {
  const appeal = clubAppeal(buyerId) - clubAppeal(userClub());
  const score =
    appeal * 0.6 +
    ((p.ambition ?? 6) - 6) * (appeal > 0 ? 1.2 : -0.4) -
    ((p.loyalty ?? 6) - 6) * 1.4 -
    ((p.morale ?? 74) - 70) / 8 -
    (getRapport(p) - 50) / 12 +
    (wantsOut(p) ? 12 : p.unhappy ? 8 : futureLevel(p) === 'UPSET' ? 5 : 0) -
    (isCalmed(p) ? 6 : 0) +
    (p.transferListed ? 4 : 0) +
    (STATE.roster.findIndex((x) => x?.id === p.id) >= 5 ? 3 : 0);
  if (score >= 4) return 'WANTS';
  if (score <= -11) return 'REFUSES';
  return score <= -4 ? 'STAY' : 'OPEN';
}

export function askPlayer(dealId: string): void {
  const d = getDeal(dealId);
  const p = d && findPlayer(d.playerId);
  if (!d || !p || d.dir !== 'OUT') return;
  d.playerView = playerMoveView(p, d.clubId);
  requestRender();
}

/** Clubs that would play him, best project first. */
export function interestedClub(p: Player): string | null {
  const tried = new Set(STATE.offSeason!.deals.filter((d) => d.dir === 'OUT' && d.playerId === p.id).map((d) => d.clubId));
  const foreign = (p.nationality ?? 'ID') !== 'ID';
  const options = S18_CLUBS.filter((c) => {
    if (c.orgId === userClub() || tried.has(c.orgId) || clubMoves(c.orgId).in >= moveLimits(c.orgId).in) return false;
    const squad = getClubRosterFromWorld(STATE.worldPlayers, c.orgId);
    if (squad.length >= MAX_SQUAD) return false;
    if (foreign && squad.filter((x) => (x.nationality ?? 'ID') !== 'ID').length >= 3) return false;
    const best = Math.max(60, ...squad.filter((x) => x.role === p.role).map((x) => x.rating));
    // A club that is building pays for a future, not only for a starter
    const future = (p.age ?? 22) <= 21 && (p.potential ?? p.rating) >= Math.max(84, best + 1) && p.rating >= best - 12 && squad.filter((x) => (x.age ?? 22) <= 20).length < 4 && aiCanPay(c.orgId, calcMarketValueJt(p) * 0.95);
    if (future && (clubLastRank(c.orgId) >= 4 || p.transferListed)) return true;
    return p.rating >= best + (p.transferListed ? (askingPriceJt(p) <= calcMarketValueJt(p) * 0.85 ? -3 : -1) : 1) && aiCanPay(c.orgId, calcMarketValueJt(p) * (p.transferListed ? 0.9 : 1.05));
  });
  if (!options.length) return null;
  return options.map((c) => ({ id: c.orgId, w: STATE.rng() * (c.prestige + (9 - clubLastRank(c.orgId)) * 2) })).sort((a, b) => b.w - a.w)[0].id;
}

/** Now and then an AI club bids for one of our players; listed players draw more interest. */
export function maybeReceiveBid(): void {
  const os = STATE.offSeason;
  if (!os || windowDaysLeft() < 1 || squadCount() <= 5) return;
  const players = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && !dealFor(p.id) && !justMoved(p)));
  const forSale = players.filter((p) => p.transferListed || p.unhappy || futureLevel(p) === 'UPSET' || promiseOf(p.id)?.kind === 'SELL_IF');
  const cap = clamp(2 + Math.floor(os.maxDays / 35), 2, 4) + forSale.length * 2;
  if (os.bidsReceived >= cap) return;
  const chance = Math.min(0.5, (cap / os.maxDays) * 1.5) + (forSale.length ? 0.12 : 0);
  if (STATE.rng() > chance) return;

  // A club that was turned down may come back once with more
  const again = os.deals.find((d) => d.dir === 'OUT' && d.stage === 'FAILED' && d.noteEn === REJECTED_EN && STATE.calDay - d.openedDay >= 3 && os.deals.filter((x) => x.dir === 'OUT' && x.playerId === d.playerId && x.clubId === d.clubId).length === 1);
  if (again && STATE.rng() < 0.4) {
    const p = players.find((x) => x.id === again.playerId);
    if (p && aiCanPay(again.clubId, again.limitJt * 1.08)) {
      receiveBid(p, again.clubId, { ...again.terms, feeJt: round10(again.terms.feeJt * (1.1 + STATE.rng() * 0.1)) }, again.limitJt * 1.08, true);
      return;
    }
  }
  const pool = (forSale.length && STATE.rng() < 0.7 ? forSale : players).sort((a, b) => b.rating - a.rating);
  const p = pool[Math.floor(STATE.rng() * Math.min(4, pool.length))];
  const buyer = p && interestedClub(p);
  if (!p || !buyer) return;
  const mv = calcMarketValueJt(p);
  const limit = Math.min(aiFreeJt(buyer), mv * (p.transferListed ? 0.9 + STATE.rng() * 0.25 : 1.05 + STATE.rng() * 0.35));
  let opening = limit * (0.78 + STATE.rng() * 0.12);
  if (p.transferListed && p.askJt) {
    // Nobody calls about a price far above what he is worth to them
    if (p.askJt > limit * 1.15) return;
    opening = Math.min(limit, Math.max(limit * 0.7, p.askJt * (0.92 + STATE.rng() * 0.1)));
  }
  receiveBid(p, buyer, shapeBid(p, buyer, opening), limit, false);
}

/** Spread a bid the way the buying club can afford it. */
function shapeBid(p: Player, buyer: string, valueJt: number): DealTerms {
  const roll = STATE.rng();
  const t = cashTerms(0);
  if (roll > 0.35) {
    t.upfrontPct = roll > 0.7 ? 40 : 60;
    t.instalments = roll > 0.7 ? 3 : 2;
  }
  if (STATE.rng() < 0.4) t.addOns = [{ kind: STATE.rng() < 0.5 ? 'PLAYOFF' : 'APPS', amountJt: round10(valueJt * 0.1) }];
  if ((p.age ?? 21) <= 20 && STATE.rng() < 0.3) t.sellOnPct = 10;
  t.feeJt = feeForValueJt(valueJt, t, p, userClub(), buyer);
  return t;
}

/** A bid from a club the press or the deadline brought in. */
export function bidFrom(p: Player, clubId: string, fixed?: { terms: DealTerms; limitJt: number; topic: string }): boolean {
  if (!STATE.offSeason || dealFor(p.id) || squadCount() <= 5 || !canSign(clubId, { ...p, clubId: userClub() })) return false;
  if (!aiCanPay(clubId, fixed?.limitJt ?? calcMarketValueJt(p) * 1.05)) return false;
  const limit = fixed?.limitJt ?? Math.min(aiFreeJt(clubId), calcMarketValueJt(p) * (1.05 + STATE.rng() * 0.35));
  receiveBid(p, clubId, fixed?.terms ?? shapeBid(p, clubId, limit * (0.78 + STATE.rng() * 0.12)), limit, false, fixed?.topic);
  return true;
}

function receiveBid(p: Player, buyer: string, terms: DealTerms, limitJt: number, again: boolean, topic = 'bid_in'): void {
  const os = STATE.offSeason!;
  const d = openDeal(p, 'OUT', 'PERMANENT', buyer, getClubNameById(buyer), terms);
  os.bidsReceived++;
  d.stage = 'CLUB_REPLY';
  d.limitJt = Math.round(limitJt);
  d.patience = 2;
  d.dueDay = waitDay(BID_DAYS);
  // Sometimes a second club is ready to compete
  const second = !STATE.offSeason!.seasonReady && topic === 'bid_in' && STATE.rng() < (p.rating >= 84 || p.transferListed ? 0.35 : 0.18) ? interestedClub(p) : null;
  if (second) d.rivalClub = { clubId: second, clubName: getClubNameById(second), valueJt: 0, limitJt: Math.round(Math.min(aiFreeJt(second), calcMarketValueJt(p) * (p.transferListed ? 0.9 + STATE.rng() * 0.25 : 1 + STATE.rng() * 0.4))), raises: 0 };
  letter(d, topic, {
    urgent: true,
    slots: { saingan: d.rivalClub?.clubName ?? '' },
    facts: { second: Boolean(second), mainstay: STATE.roster.findIndex((x) => x?.id === p.id) < 5 && p.rating >= 82, listed: Boolean(p.transferListed), back: again },
    chips: [...bidChips(d), second && `Peminat lain: ${d.rivalClub!.clubName}`],
    titleEn: `${d.clubName} Bid ${fmtJt(terms.feeJt)} for ${p.baseName}`,
    bodyEn: `The offer stands until ${fmtDay(d.dueDay)}. You can accept, ask for more, refuse, or ask the player first.`
  });
}

/** A cash bid from a save made before talks had stages. */
export function restoreBid(playerId: string, buyer: string, feeJt: number): void {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (p) receiveBid(p, buyer, cashTerms(feeJt), feeJt * 1.2, false);
}

function bidChips(d: TransferDeal): (string | false)[] {
  return [`Tawaran ${fmtJt(d.terms.feeJt)}`, d.terms.instalments > 0 && `Uang muka ${d.terms.upfrontPct}%`, `Berlaku sampai ${fmtDay(d.dueDay)}`];
}

/** Ask the buying club for a better package. */
export function counterBid(dealId: string, raw: DealTerms): DealResult {
  const d = getDeal(dealId);
  if (!d || d.dir !== 'OUT' || d.stage !== 'CLUB_REPLY') return fail('Tawaran ini sudah tidak berlaku.', 'This offer is no longer open.');
  if (d.patience <= 0) return fail('Mereka sudah memberi tawaran terakhir.', 'They have made their final offer.');
  const terms = cleanTerms({ ...raw, swapPlayerId: null });
  if (terms.feeJt <= 0) return fail('Isi biaya transfer lebih dulu.', 'Enter a transfer fee first.');
  if (addOnTotalJt(terms) > terms.feeJt * MAX_ADDON_SHARE) return fail(`Add-on paling banyak ${MAX_ADDON_SHARE * 100}% dari biaya transfer.`, `Add-ons may be at most ${MAX_ADDON_SHARE * 100}% of the fee.`);
  d.counter = terms;
  d.stage = 'CLUB_WAIT';
  d.dueDay = answerDay(1, 2);
  note(d, '', '');
  settleIfDue(d);
  requestRender();
  return done();
}

/** Ask both interested clubs for their best offer. */
export function startAuction(dealId: string): void {
  const d = getDeal(dealId);
  if (!d || d.dir !== 'OUT' || d.stage !== 'CLUB_REPLY' || !d.rivalClub || d.auction) return;
  d.auction = true;
  d.stage = 'CLUB_WAIT';
  d.dueDay = answerDay(1, 1);
  note(d, '', '');
  settleIfDue(d);
  requestRender();
}

function resolveAuction(d: TransferDeal): void {
  const p = findPlayer(d.playerId);
  const r = d.rivalClub;
  if (!p || !r) return close(d, L('Pemain tidak tersedia.', 'The player is not available.'));
  const first = { id: d.clubId, name: d.clubName, max: Math.min(aiBudgetJt(d.clubId), d.limitJt * (0.9 + STATE.rng() * 0.14)) };
  const other = { id: r.clubId, name: r.clubName, max: Math.min(aiFreeJt(r.clubId), r.limitJt * (0.9 + STATE.rng() * 0.14)) };
  const now = dealValueJt(d.terms, p, userClub(), d.clubId);
  d.rivalClub = null;
  d.patience = 0;
  d.stage = 'CLUB_REPLY';
  d.dueDay = waitDay(BID_DAYS);
  // Now and then nobody likes being played off against another club
  const scared = STATE.rng() < 0.12;
  const [win, lose] = other.max > first.max && canSign(other.id, { ...p, clubId: userClub() }) ? [other, first] : [first, other];
  const value = scared ? now : Math.max(now, Math.min(win.max, lose.max * 1.04));
  const buyer = scared ? first : win;
  d.clubId = buyer.id;
  d.clubName = buyer.name;
  d.playerView = undefined;
  if (!scared) {
    d.terms = { ...d.terms, addOns: d.terms.addOns.map((a) => ({ ...a })) };
    d.terms.feeJt = Math.max(d.terms.feeJt, feeForValueJt(value, d.terms, p, userClub(), buyer.id));
    d.limitJt = Math.max(d.limitJt, value);
  }
  note(d, scared ? `${other.name} tidak mau beradu harga dan mundur. Tawaran awal masih berlaku.` : `${lose.name} kalah tawaran. Ini penawaran terakhir ${win.name}.`, scared ? `${other.name} refused to compete and left. The first offer stands.` : `${lose.name} were outbid. This is ${win.name}'s final offer.`);
  letter(d, 'auction_result', { urgent: true, facts: { scared }, slots: { saingan: scared ? other.name : lose.name }, chips: bidChips(d), titleEn: `Best Offers for ${d.playerName} Are In`, bodyEn: d.noteEn });
}

function resolveBuyer(d: TransferDeal): void {
  const p = findPlayer(d.playerId);
  const asked = d.counter;
  if (!p || !asked) return close(d, L('Pemain tidak tersedia.', 'The player is not available.'));
  const cost = dealValueJt(asked, p, userClub(), d.clubId);
  d.counter = null;
  d.patience--;
  if (cost <= d.limitJt) {
    d.terms = asked;
    d.patience = 0;
    d.stage = 'CLUB_REPLY';
    d.dueDay = waitDay(BID_DAYS);
    note(d, 'Mereka setuju dengan permintaanmu.', 'They agree to your terms.');
    letter(d, 'bid_agreed', { urgent: true, chips: bidChips(d), titleEn: `${d.clubName} Agree to Your Terms for ${d.playerName}`, bodyEn: `Accept the offer to complete the sale (${fmtJt(d.terms.feeJt)}).` });
    return;
  }
  if (cost > d.limitJt * 1.35) {
    const promised = promisedExit(d, p);
    close(d, L('Mereka mundur karena harganya terlalu tinggi.', 'They pulled out: the price was too high.'));
    letter(d, 'bid_withdrawn', { chips: [`Permintaan kita ${fmtJt(asked.feeJt)}`], titleEn: `${d.clubName} Pull Out of the Race for ${d.playerName}`, bodyEn: `Your price of ${fmtJt(asked.feeJt)} was more than they are willing to pay.` });
    refused(d, p, 'PRICED_OUT', promised);
    return;
  }
  // They keep our structure and go as far as they can
  const last = d.patience <= 0;
  const target = last ? d.limitJt : Math.min(d.limitJt, (dealValueJt(d.terms, p, userClub(), d.clubId) + d.limitJt) / 2);
  const better = { ...asked, addOns: asked.addOns.map((a) => ({ ...a })) };
  better.feeJt = Math.max(10, feeForValueJt(target, better, p, userClub(), d.clubId) - 10);
  d.terms = better;
  d.stage = 'CLUB_REPLY';
  d.dueDay = waitDay(BID_DAYS);
  note(d, last ? 'Ini tawaran terakhir mereka.' : 'Mereka menaikkan tawaran, tetapi belum sampai permintaanmu.', last ? 'This is their final offer.' : 'They raised their bid, but not to your price.');
  letter(d, 'bid_raised', { urgent: true, facts: { last }, chips: [...bidChips(d), last && 'Tawaran terakhir'], titleEn: `${d.clubName} Raise Their Bid for ${d.playerName}`, bodyEn: `${d.noteEn} New offer: ${fmtJt(better.feeJt)}.` });
}

const REJECTED_EN = 'You turned the bid down.';

/** Is this the bid for which he was told he may leave? */
export function promisedExit(d: TransferDeal, p: Player): boolean {
  return bidMeetsPromise(p.id, dealValueJt(d.terms, p, userClub(), d.clubId), d.clubId);
}

/** A bid did not become a transfer: tell his feelings about it. */
function refused(d: TransferDeal, p: Player, how: 'REJECTED' | 'IGNORED' | 'PRICED_OUT', promised: boolean): void {
  if (promised) sellPromiseBroken(p.id);
  else bidTurnedDown(p, d.clubId, d.clubName, how, (d.playerView as MoveView | undefined) ?? playerMoveView(p, d.clubId), Boolean(d.playerView));
}

function rejectBid(d: TransferDeal): void {
  const p = STATE.roster.find((r) => r?.id === d.playerId);
  const promised = p ? promisedExit(d, p) : false;
  close(d, '');
  const view = p ? (d.playerView ?? playerMoveView(p, d.clubId)) : null;
  const after: Record<string, string> = { WANTS: ` ${d.playerName} ingin pindah, jadi dia kecewa.`, OPEN: ` ${d.playerName} menerima keputusanmu.`, STAY: ` ${d.playerName} senang kamu mempertahankannya.`, REFUSES: ` ${d.playerName} senang kamu mempertahankannya.` };
  note(d, `Kamu menolak tawaran ini.${promised ? ' Janjimu kepadanya dilanggar.' : view ? after[view] : ''}`, REJECTED_EN);
  if (p) refused(d, p, 'REJECTED', promised);
  requestRender();
}

export function acceptBid(dealId: string): DealResult {
  const d = getDeal(dealId);
  if (!d || d.dir !== 'OUT' || d.stage !== 'CLUB_REPLY') return fail('Tawaran ini sudah tidak berlaku.', 'This offer is no longer open.');
  const idx = STATE.roster.findIndex((x) => x?.id === d.playerId);
  const p = idx >= 0 ? STATE.roster[idx] : null;
  if (!p) return fail('Pemain ini sudah tidak ada di skuadmu.', 'He is no longer in your squad.');
  if (squadCount() <= 5) return fail('Tim harus punya lima pemain. Rekrut pengganti lebih dulu.', 'The team needs five players. Sign a replacement first.');
  const view = playerMoveView(p, d.clubId);
  const thanks = view === 'WANTS' || wantsOut(p) || promisedExit(d, p);
  if (view === 'REFUSES' && !thanks) {
    close(d, L('Pemainnya menolak pindah.', 'The player refused to move.'));
    letter(d, 'player_refuses_move', { titleEn: `${p.baseName} Refuses to Join ${d.clubName}`, bodyEn: `${p.baseName} wants to stay, so the sale is off.` });
    requestRender();
    return done();
  }

  const fee = d.terms.feeJt;
  const owed = p.sellOn && p.sellOn.clubId !== userClub() ? { ...p.sellOn, amount: sellOnShareJt(p, fee) } : null;
  if (promisedExit(d, p)) exitAsPromised(p.id);
  const missed = isMainstay(p);
  const gap = removeFromSquad(p.id);
  movePlayerToAiClub(p, d.clubId, calcExpectedWageJt(p), 'STARTER');
  clubMoves(d.clubId).in++;
  aiTransferFee(d.clubId, null, fee);
  bookTransfer('RECEIVE', p, d.clubName, d.terms, d.clubId, STATE.offSeason!.toSeason);
  if (owed && owed.amount > 0) recordFinanceEntry('EXPENSE', owed.amount, `Bagian ${owed.clubName} dari penjualan ${p.baseName} (${owed.pct}%)`, `${owed.clubName}'s share of ${p.baseName}'s sale (${owed.pct}%)`, true);
  p.sellOn = d.terms.sellOnPct > 0 ? { clubId: userClub(), clubName: STATE.config.teamName, pct: d.terms.sellOnPct, baseJt: fee } : undefined;
  p.unhappy = false;
  adjustChemistry(-3);
  d.stage = 'DONE';
  note(d, 'Resmi dijual.', 'Sold.');
  addTransferNews('OFFICIAL', `${STATE.config.teamName} melepas ${p.baseName} (${p.role}, OVR ${p.rating}) ke ${d.clubName}, ${fmtJt(fee)}.`, `${STATE.config.teamName} sell ${p.baseName} (${p.role}, OVR ${p.rating}) to ${d.clubName}, ${fmtJt(fee)}.`);
  recordTransferFeeInCareer(fee, `${p.baseName} (${userClub()} → ${d.clubName}, ${fmtJt(fee)})`);
  const later = laterPayments(d.terms);
  letter(d, 'sale_done', {
    chips: [departureChip(gap), `Biaya ${fmtJt(fee)}`, `Diterima hari ini ${fmtJt(upfrontJt(d.terms))}`, later.length > 0 && `${later.length} cicilan`, owed && owed.amount > 0 && `Bagian ${owed.clubName} ${fmtJt(owed.amount)}`],
    titleEn: `Sold: ${p.baseName} to ${d.clubName}`,
    bodyEn: `${p.baseName} leaves for ${fmtJt(fee)}${later.length ? `, paid in ${later.length + 1} parts` : ''}.`
  });
  if (missed) teammateSold(p, d.clubName, thanks);
  if (brokeDenial(p.id)) addTransferNews('RUMOR', `Pendukung ${STATE.config.teamName} mengingat bahwa klub pernah membantah kepergian ${p.baseName}.`, `${STATE.config.teamName} fans recall that the club denied ${p.baseName} would leave.`);
  // Pushed out against his will: he will not forget it for a while
  const hurt = !thanks && view === 'STAY';
  if (hurt) p.grudge = { clubId: userClub(), untilSeason: STATE.offSeason!.toSeason + GRUDGE_SEASONS };
  if (thanks || hurt) {
    sendLetter(thanks ? 'sale_thanks' : 'sale_hurt', {
      category: 'MORALE',
      key: p.id,
      facts: { trait: ensurePersonality(p), asked: Boolean(d.playerView) },
      slots: { pemain: p.baseName, klub: d.clubName },
      chips: hurt ? [`Menolak kembali sampai Season ${p.grudge!.untilSeason}`] : [],
      titleEn: thanks ? `${p.baseName} Says Thank You` : `${p.baseName} Leaves Hurt`,
      bodyEn: thanks ? `${p.baseName} is grateful that you let him go.` : `${p.baseName} wanted to stay. He will not talk to you before Season ${p.grudge!.untilSeason}.`
    });
  }
  requestRender();
  return done();
}
