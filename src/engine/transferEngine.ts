import type { OffSeasonState, Player, Role, SquadRoleType, TransferNewsItem } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { ROLES } from '../data/rosters';
import { aiFreeJt, aiTransferFee } from './aiBudget';
import { clubLastRank, coverAiGaps, coverDeparture, MAX_SQUAD, tryInterClubMove } from './aiWorld';
import { activeDeals, closeAllDeals, maybeReceiveBid, tickDeals } from './deals';
import { calcExpectedWageJt, calcMarketValueJt, ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { removeFromSquad, squadCount } from './lineup';
import { sendLetter } from './inboxVoice';
import { collectSellOn, processPayments } from './payments';
import { forgetFuture, onWindowClosed, tickFutures, windowAmbitions } from './playerFuture';
import { runDeadlineDay, windowReport } from './deadlineDay';
import { tickRumours } from './rumours';
import { tickSquadQuestions } from './squadQuestions';
import { releaseExpired, tickContracts } from './contracts';
import { scoutTick } from './scouting';
import { tickTrials } from './trials';
import { perceivedOvr } from './playerValue';
import { formatDate, getSeasonCalendar } from './seasonCalendar';
import { staffDailyTick } from './staff';

/**
 * The transfer window: when it opens and closes, what the AI clubs do in it, and its news.
 * The user's own talks live in deals.ts, prices in dealTerms.ts, later payments in payments.ts.
 */

let newsSeq = 1;

export function addTransferNews(
  kind: TransferNewsItem['kind'],
  textId: string,
  textEn: string
): void {
  const os = STATE.offSeason;
  if (!os) return;
  os.newsFeed.unshift({
    id: `TN_${os.toSeason}_${os.day}_${newsSeq++}`,
    day: os.day,
    kind,
    textId,
    textEn
  });
  if (os.newsFeed.length > 50) os.newsFeed.pop();
}

export function calcClubAskingPriceJt(p: Player, buyingOrgId: string): number {
  if (p.tier === 'LFT') return 0;
  const mv = calcMarketValueJt(p);
  const isKeyStarter = p.contract?.squadRole === 'STARTER' && p.tier === 'MPL';
  const isRival = p.tier === 'MPL' && p.clubId !== buyingOrgId;
  const isDiscounted = Boolean(p.unhappy || p.transferListed || (p.contract?.seasonsLeft ?? 2) <= 1);

  let ask = mv;
  ask *= isKeyStarter ? 1.3 : 0.9;
  if (isRival) ask *= 1.25;
  if (isDiscounted) ask *= 0.7;
  return Math.max(100, Math.round(ask / 10) * 10);
}

export function getPlayerReleaseClauseJt(p: Player): number {
  if (p.tier === 'LFT') return 0;
  if (p.contract?.releaseClauseIDR) {
    return Math.max(150, Math.round(p.contract.releaseClauseIDR / 1_000_000));
  }
  return Math.round(calcMarketValueJt(p) * 1.85);
}

export function getClubNameById(clubId: string | undefined, fallback = 'Club'): string {
  if (!clubId || clubId === 'LFT') return 'Free Agent (LFT)';
  const c = S18_CLUBS.find((x) => x.orgId === clubId);
  return c ? c.name : fallback;
}

/** How many players an AI club may sign and lose in one window. Winning teams hold on to their squad. */
export function moveLimits(orgId: string): { in: number; out: number } {
  const rank = clubLastRank(orgId);
  if (rank <= 2) return { in: 1, out: 1 };
  return rank >= 7 ? { in: 3, out: 3 } : { in: 2, out: 2 };
}

export function clubMoves(orgId: string): { in: number; out: number } {
  const os = STATE.offSeason;
  return os ? (os.clubMoves[orgId] ??= { in: 0, out: 0 }) : { in: 0, out: 0 };
}

export function processWorldContractExpiries(): number {
  let bosmanCount = 0;
  const userIds = new Set(STATE.roster.filter((p): p is Player => p !== null).map((p) => p.id));

  STATE.worldPlayers.forEach((p) => {
    if (!p.contract) return;
    if (p.contract.seasonsLeft > 0) return;

    // User's own expired players: alert unless renewed; don't silently drop below 5 starters
    if (userIds.has(p.id)) {
      return;
    }

    if (p.tier === 'MPL' && p.clubId && p.clubId !== 'LFT') {
      // AI renews key stars (~68% chance), lets bench/aging players hit Bosman market
      // Starters still in their prime are almost always renewed; benchers & veterans often walk
      const isStarter = getClubRosterFromWorld(STATE.worldPlayers, p.clubId).slice(0, 5).some((x) => x.id === p.id);
      const age = p.age ?? 21;
      // Ambitious starters at clubs that finished in the bottom half often test the market
      const ambitiousExit = (p.ambition ?? 5) >= 8 && clubLastRank(p.clubId) >= 6;
      const keepProb = isStarter
        ? ambitiousExit ? 0.6 : age <= 26 ? 0.9 : 0.7
        : p.rating >= 83 && age <= 24 ? 0.85 : 0.6;
      const moves = clubMoves(p.clubId);
      if (moves.out >= moveLimits(p.clubId).out || STATE.rng() < keepProb) {
        p.contract.seasonsLeft = 2;
        p.contractEnd = (STATE.seasonNum || 19) + 2;
      } else {
        const oldClub = p.orgName;
        moves.out++;
        p.clubId = 'LFT';
        p.orgId = 'LFT';
        p.orgName = 'Free Agent (LFT)';
        p.orgShort = 'LFT';
        p.tier = 'LFT';
        p.transferListed = false;
        p.contract.squadRole = 'SUB';
        bosmanCount++;
        addTransferNews(
          'BOSMAN',
          `${p.baseName} (${p.role}, OVR ${p.rating}) habis kontrak di ${oldClub} dan bebas direkrut.`,
          `${p.baseName} (${p.role}, OVR ${p.rating}) is out of contract at ${oldClub} and free to sign.`
        );
      }
    }
  });
  return bosmanCount;
}

/** Shortest window: a finalist's season can end after the usual closing date. */
const MIN_WINDOW_DAYS = 7;
/** Scouts keep the workload of six weeks however long the window is. */
const SCOUT_DAYS = 6;

function scoutDayAt(os: OffSeasonState, day: number): number {
  return Math.floor(((day - 1) * (SCOUT_DAYS - 1)) / Math.max(1, os.maxDays - 1));
}

export function windowDaysLeft(): number {
  const os = STATE.offSeason;
  return os ? os.maxDays - os.day : 0;
}

/** A release clause protects the club: never cheaper than a normal deal. */
const CLAUSE_FLOOR = 1.7;

export function raiseClauses(): void {
  STATE.worldPlayers.forEach((p) => {
    if (!p.contract || p.contract.isLoan || p.tier === 'LFT') return;
    p.contract.releaseClauseIDR = Math.max(p.contract.releaseClauseIDR || 0, Math.round((calcMarketValueJt(p) * CLAUSE_FLOOR) / 10) * 10_000_000);
  });
}

function newWindow(fromSeason: number, toSeason: number, closes: number, seasonReady: boolean): OffSeasonState {
  raiseClauses();
  STATE.calView = Math.floor(STATE.calDay / 7);
  return {
    fromSeason,
    toSeason,
    day: 1,
    maxDays: Math.max(1, closes - STATE.calDay + 1),
    seasonReady,
    deals: [],
    newsFeed: [],
    loanReviews: [],
    cooldowns: {},
    clubMoves: {},
    bidsReceived: 0
  };
}

/** The last days of the window a new career starts in. Other clubs already have their squads. */
export function openFirstWindow(): void {
  const season = STATE.seasonNum || 18;
  const closes = getSeasonCalendar(season).rosterLock;
  if (STATE.config.gameType !== 'CAREER_S18' || STATE.calDay > closes) return;
  STATE.offSeason = newWindow(season - 1, season, closes, true);
  announceWindow(closes, 0);
}

function announceWindow(closes: number, bosmans: number): void {
  const season = STATE.seasonNum || 18;
  const fin = ensureClubFinances();
  const banned = fin.banSeason === season;
  sendLetter('window_open', {
    category: 'TRANSFER',
    facts: { banned, first: Boolean(STATE.offSeason?.seasonReady) },
    chips: [`Ditutup ${formatDate(season, closes, true)}`, `Anggaran transfer ${fmtJt(fin.transferBudgetJt)}`, bosmans > 0 && `${bosmans} pemain habis kontrak`, banned && 'Dilarang merekrut'],
    titleEn: `The Season ${season} Transfer Window Is Open`,
    bodyEn: `It closes on ${formatDate(season, closes, true)}. Find players in Scouting; bids for your own players arrive in this inbox.${banned ? ' The club is banned from signing players.' : ''}`
  });
}

/** Opens on the current date (STATE.calDay) and closes at the roster lock of the new season. */
export function initOffSeasonWindow(fromSeason: number, toSeason: number): OffSeasonState {
  ensureClubFinances();
  const closes = Math.min(-1, Math.max(getSeasonCalendar(toSeason).rosterLock, STATE.calDay + MIN_WINDOW_DAYS - 1));
  const os = newWindow(fromSeason, toSeason, closes, false);
  STATE.offSeason = os;

  STATE.roster.forEach((p) => {
    if (!p?.contract?.isLoan) return;
    const optionToBuyJt = p.contract.optionToBuyIDR ? Math.round(p.contract.optionToBuyIDR / 1_000_000) : 0;
    const parentClubName = p.contract.parentClubName || getClubNameById(p.contract.parentClubId || undefined, 'Parent Club');
    os.loanReviews.push({ playerId: p.id, playerName: p.baseName, role: p.role, ovr: p.rating, parentClubName, optionToBuyJt, resolved: false });
  });

  const bosmans = processWorldContractExpiries();
  announceWindow(closes, bosmans);
  os.loanReviews.forEach((r) => {
    sendLetter('loan_end', {
      category: 'TRANSFER',
      urgent: true,
      key: r.playerId,
      loanPlayerId: r.playerId,
      facts: { option: r.optionToBuyJt > 0 },
      slots: { pemain: r.playerName, klub: r.parentClubName },
      chips: [`${r.role}, OVR ${r.ovr}`, r.optionToBuyJt > 0 && `Opsi beli ${fmtJt(r.optionToBuyJt)}`],
      titleEn: `Loan Over: ${r.playerName}`,
      bodyEn: `${r.playerName} is due back at ${r.parentClubName}.${r.optionToBuyJt > 0 ? ` You can buy him for ${fmtJt(r.optionToBuyJt)}.` : ''} Without a decision he returns when the window closes.`
    });
  });

  windowAmbitions();

  const expiring = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && (p.contract?.seasonsLeft ?? 2) <= 1));
  if (expiring.length > 0) {
    const free = expiring.some((p) => (p.contract?.seasonsLeft ?? 1) === 0);
    sendLetter('contracts_expiring', {
      category: 'TRANSFER',
      urgent: free,
      facts: { free },
      contractIds: expiring.map((p) => p.id),
      chips: [free && `Pergi gratis setelah ${formatDate(STATE.seasonNum || 18, STATE.calDay + os.maxDays - os.day, true)}`],
      titleEn: `Contracts Running Out (${expiring.length} Players)`,
      bodyEn: `One season or less left: ${expiring.map((p) => `${p.baseName} (${p.contract?.seasonsLeft ?? 0})`).join(', ')}. Renew them in Finances.`
    });
  }
  return os;
}

export function triggerLoanBuyout(playerId: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  const rev = os.loanReviews.find((r) => r.playerId === playerId && !r.resolved);
  const p = STATE.roster.find((r) => r && r.id === playerId);
  if (!rev || !p || !p.contract) return;

  const fin = ensureClubFinances();
  if (rev.optionToBuyJt <= 0 || rev.optionToBuyJt > fin.transferBudgetJt) {
    if (typeof alert !== 'undefined') {
      alert(L(`Anggaran transfer tidak cukup untuk opsi beli (${fmtJt(rev.optionToBuyJt)}).`, `The transfer budget does not cover the option to buy (${fmtJt(rev.optionToBuyJt)}).`));
    }
    return;
  }

  recordFinanceEntry(
    'EXPENSE',
    rev.optionToBuyJt,
    `Opsi beli ${p.baseName}`,
    `Option-to-Buy Permanent Clause: ${p.baseName}`,
    true
  );
  p.contract.isLoan = false;
  p.contract.parentClubId = null;
  p.contract.parentClubName = null;
  p.contract.wageSplitPct = 100;
  p.contract.seasonsLeft = 2;
  p.contract.optionToBuyIDR = null;
  p.contractEnd = os.toSeason + 2;
  rev.resolved = true;

  addTransferNews(
    'OFFICIAL',
    `${STATE.config.teamName} mempermanenkan ${p.baseName} senilai ${fmtJt(rev.optionToBuyJt)}.`,
    `${STATE.config.teamName} sign ${p.baseName} permanently for ${fmtJt(rev.optionToBuyJt)}.`
  );
  requestRender();
}

export function returnLoanPlayer(playerId: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  const rev = os.loanReviews.find((r) => r.playerId === playerId && !r.resolved);
  const idx = STATE.roster.findIndex((r) => r && r.id === playerId);
  if (!rev || idx < 0) return;

  const p = STATE.roster[idx]!;
  const parentId = p.contract?.parentClubId || 'LFT';
  removeFromSquad(p.id);

  if (S18_CLUBS.some((c) => c.orgId === parentId)) {
    const pc = getS18ClubProfile(parentId);
    p.clubId = pc.orgId;
    p.orgId = pc.orgId;
    p.orgName = pc.name;
    p.orgShort = pc.short;
    p.tier = 'MPL';
  } else if (parentId.startsWith('MDL_')) {
    p.clubId = parentId;
    p.orgId = parentId;
    p.orgName = rev.parentClubName;
    p.tier = 'MDL';
  } else {
    p.clubId = 'LFT';
    p.orgId = 'LFT';
    p.orgName = 'Free Agent (LFT)';
    p.tier = 'LFT';
  }
  if (p.contract) {
    p.contract.isLoan = false;
    p.contract.parentClubId = null;
    p.contract.optionToBuyIDR = null;
    p.contract.seasonsLeft = Math.max(1, p.contract.seasonsLeft);
  }
  rev.resolved = true;
  addTransferNews(
    'LOAN',
    `Masa pinjaman selesai: ${p.baseName} kembali ke ${rev.parentClubName}.`,
    `Loan over: ${p.baseName} returns to ${rev.parentClubName}.`
  );
  requestRender();
}

/** Already changed clubs in this window. */
export function justMoved(p: Player): boolean {
  return Boolean(STATE.offSeason && p.movedFor === STATE.offSeason.toSeason);
}

export function movePlayerToAiClub(p: Player, clubId: string, wageJt: number, role: SquadRoleType): void {
  const club = getS18ClubProfile(clubId);
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.transferListed = false;
  p.wantedBy = undefined;
  p.askJt = undefined;
  p.movedFor = STATE.offSeason?.toSeason;
  forgetFuture(p);
  if (p.contract) {
    p.contract.wageMonthlyIDR = wageJt * 1_000_000;
    p.contract.seasonsLeft = 2;
    p.contract.squadRole = role;
    p.contract.isLoan = false;
  }
  p.salary = wageJt;
}

// ===== AI CLUBS =====

/** Signings all AI clubs together aim for in a window of this length. */
function leagueTarget(os: OffSeasonState): number {
  return clamp(Math.round(5 + os.maxDays * 0.05), 5, 10);
}

/** Quiet at first, busier on the last days. */
function dayWeight(os: OffSeasonState, day: number): number {
  const t = day / os.maxDays;
  return os.maxDays - day < 3 ? 2 : t < 0.12 ? 0.5 : 1;
}

function clubNeed(orgId: string): number {
  const roster = getClubRosterFromWorld(STATE.worldPlayers, orgId);
  const missing = ROLES.filter((r) => !roster.some((p) => p.role === r)).length;
  return Math.max(0.2, missing * 2 + Math.max(0, 6 - roster.length) * 0.6 + (clubLastRank(orgId) - 1) * 0.25);
}

/** A few AI transfers per window, by the clubs that need them most. */
function runAiMarketDay(os: OffSeasonState): void {
  const rng = STATE.rng;
  let total = 0;
  for (let d = 1; d <= os.maxDays; d++) total += dayWeight(os, d);
  // Moves the press announced and races we lost belong to the same total
  const announced = (os.rumours ?? []).filter((r) => r.real && !r.ours && r.status !== 'DROPPED').length + (os.racesLost ?? 0);
  let expected = (Math.max(1, leagueTarget(os) - announced) * dayWeight(os, os.day)) / total;
  while (expected > 0) {
    if (rng() < expected) {
      const clubs = S18_CLUBS.map((c) => c.orgId)
        .filter((id) => id !== STATE.config.franchiseId && clubMoves(id).in < moveLimits(id).in)
        .map((id) => ({ id, w: rng() * clubNeed(id) }))
        .sort((a, b) => b.w - a.w)
        .slice(0, 5);
      clubs.some(({ id }) => (rng() < 0.45 ? tryInterClubMove(id) || signOutsider(id) : signOutsider(id) || tryInterClubMove(id)));
    }
    expected -= 1;
  }
}

/** An AI club strengthens its weakest role from free agents, listed players, the MDL or abroad. */
function signOutsider(orgId: string): boolean {
  const club = getS18ClubProfile(orgId);
  const roster = getClubRosterFromWorld(STATE.worldPlayers, orgId);
  if (roster.length >= MAX_SQUAD) return false;
  const foreignCount = roster.filter((p) => (p.nationality ?? 'ID') !== 'ID').length;
  const weakest = ROLES.map((r: Role) => ({ role: r, ovr: Math.max(65, ...roster.filter((p) => p.role === r).map((p) => p.rating)) })).sort((a, b) => a.ovr - b.ovr)[0];
  if (weakest.ovr >= (club.tier === 1 ? 82 : club.tier === 2 ? 78 : 75) + 3) return false;

  const taken = new Set([...STATE.roster.map((x) => x?.id), ...activeDeals().map((d) => d.playerId)]);
  // Academies of other MPL clubs are not a shop
  const affiliated = new Set(MDL_CLUBS.filter((m) => m.parentOrgId && m.parentOrgId !== orgId).map((m) => m.id));
  const money = aiFreeJt(orgId);
  const pick = STATE.worldPlayers
    .filter((p) => {
      if (calcMarketValueJt(p) > money) return false;
      if (taken.has(p.id) || justMoved(p) || p.clubId === orgId || p.role !== weakest.role || affiliated.has(p.clubId ?? '')) return false;
      if ((p.nationality ?? 'ID') !== 'ID' && foreignCount >= 2) return false;
      if (p.tier === 'LFT') return p.rating >= weakest.ovr;
      if (p.tier === 'MPL') return Boolean(p.transferListed && p.rating >= weakest.ovr && p.clubId && clubMoves(p.clubId).out < moveLimits(p.clubId).out);
      if (p.tier === 'MDL') return p.rating >= Math.max(74, weakest.ovr - 1) || (p.potential ?? 0) >= 89;
      return p.tier === 'IMPORT' && club.tier === 1 && p.rating >= weakest.ovr + 2;
    })
    .sort((a, b) => b.rating - a.rating)[0];
  if (!pick) return false;

  const from = pick.orgName;
  const fee = pick.tier === 'LFT' ? 0 : calcMarketValueJt(pick);
  if (pick.tier === 'MPL' && pick.clubId) clubMoves(pick.clubId).out++;
  aiTransferFee(orgId, pick.clubId, fee);
  collectSellOn(pick, fee);
  const seller = pick.tier === 'MPL' ? pick.clubId : null;
  movePlayerToAiClub(pick, orgId, calcExpectedWageJt(pick), 'STARTER');
  coverDeparture(seller, pick);
  clubMoves(orgId).in++;
  addTransferNews(
    'OFFICIAL',
    fee > 0 ? `${club.name} merekrut ${pick.baseName} (${pick.role}, OVR ${pick.rating}) dari ${from}, ${fmtJt(fee)}.` : `${club.name} merekrut ${pick.baseName} (${pick.role}, OVR ${pick.rating}) tanpa biaya transfer.`,
    fee > 0 ? `${club.name} sign ${pick.baseName} (${pick.role}, OVR ${pick.rating}) from ${from}, ${fmtJt(fee)}.` : `${club.name} sign ${pick.baseName} (${pick.role}, OVR ${pick.rating}) on a free transfer.`
  );
  return true;
}

/** Free agents the other clubs take besides their planned signings, spread over the window. */
const FREE_SIGNINGS = 3;

/** Now and then a club picks up the free agent with the best name. What the numbers say about the others they do not see. */
function takeFreeAgent(os: OffSeasonState): void {
  if (STATE.rng() > Math.min(0.5, FREE_SIGNINGS / Math.max(6, os.maxDays * 0.8))) return;
  const talking = new Set([...activeDeals().map((d) => d.playerId), ...STATE.roster.map((x) => x?.id)]);
  const best = STATE.worldPlayers
    .filter((p) => p.tier === 'LFT' && !talking.has(p.id) && !justMoved(p) && (p.age ?? 22) <= 27)
    .map((p) => ({ p, w: perceivedOvr(p) + STATE.rng() * 3 }))
    .sort((a, b) => b.w - a.w)
    .slice(0, 6);
  for (const { p } of best) {
    const foreign = (p.nationality ?? 'ID') !== 'ID';
    const club = S18_CLUBS.filter((c) => {
      if (c.orgId === STATE.config.franchiseId) return false;
      const squad = getClubRosterFromWorld(STATE.worldPlayers, c.orgId);
      if (squad.length >= MAX_SQUAD || (foreign && squad.filter((x) => (x.nationality ?? 'ID') !== 'ID').length >= 2)) return false;
      const lane = squad.filter((x) => x.role === p.role).map((x) => x.rating).sort((a, b) => b - a);
      // Better than the starter, or clearly better than the cover
      return perceivedOvr(p) >= (lane[0] ?? 60) + 1 || (lane.length < 2 && perceivedOvr(p) >= (lane[0] ?? 60) - 5);
    })
      .map((c) => ({ c, w: STATE.rng() * clubNeed(c.orgId) }))
      .sort((a, b) => b.w - a.w)[0]?.c;
    if (!club) continue;
    movePlayerToAiClub(p, club.orgId, calcExpectedWageJt(p), 'ROTATION');
    addTransferNews('OFFICIAL', `${club.name} merekrut ${p.baseName} (${p.role}) tanpa biaya transfer.`, `${club.name} sign ${p.baseName} (${p.role}) on a free transfer.`);
    return;
  }
}

/** One day of the window. */
export function advanceOffSeasonDay(silent = false): void {
  const os = STATE.offSeason;
  if (!os || os.day >= os.maxDays) return;
  os.day++;
  STATE.calDay++;
  staffDailyTick(1);
  if (scoutDayAt(os, os.day) > scoutDayAt(os, os.day - 1)) scoutTick(7);
  tickTrials();
  processPayments();
  tickFutures();
  tickSquadQuestions();
  tickDeals();
  tickContracts();
  if (!os.seasonReady) {
    tickRumours();
    // Free agents of the first day are there for everybody, then the coaches close their gaps
    coverAiGaps();
    runAiMarketDay(os);
    takeFreeAgent(os);
    maybeReceiveBid();
  }
  if (os.day === os.maxDays && os.maxDays > 1) {
    runDeadlineDay();
    sendLetter('window_last', {
      category: 'TRANSFER',
      facts: { talks: activeDeals().length > 0 },
      chips: [activeDeals().length > 0 && `${activeDeals().length} negosiasi belum selesai`, `Skuad ${squadCount()} pemain`],
      titleEn: 'Deadline Day',
      bodyEn: `The window closes tonight. Open talks: ${activeDeals().length}.`
    });
  }
  if (!silent) requestRender();
}

/** Let the days pass until window day `day`. Used by the simulation scripts. */
export function skipOffSeasonTo(day: number): void {
  const os = STATE.offSeason;
  if (!os) return;
  while (os.day < Math.min(day, os.maxDays)) advanceOffSeasonDay(true);
  requestRender();
}

/** Deadline passed: loans end, open talks lapse. */
export function closeWindow(): void {
  const os = STATE.offSeason;
  if (!os) return;
  os.loanReviews.filter((r) => !r.resolved).forEach((r) => returnLoanPlayer(r.playerId));
  closeAllDeals();
  releaseExpired();
  windowReport();
  onWindowClosed(os.toSeason);
  STATE.offSeason = null;
}
