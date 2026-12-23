import type {
  IncomingTransferOffer,
  OffSeasonState,
  Player,
  RivalBidOffer,
  Role,
  SquadRoleType,
  TransferNegotiationState,
  TransferNewsItem
} from '../types';
import { formatDate, getSeasonCalendar } from './seasonCalendar';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { clubLastRank, runAiInterClubMoves } from './aiWorld';
import { scoutTick } from './scouting';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { ROLES } from '../data/rosters';
import {
  calcExpectedWageJt,
  calcMarketValueJt,
  ensureClubFinances,
  fmtJt,
  recordFinanceEntry
} from './financeEngine';
import { recordTransferFeeInCareer } from './boardEngine';
import { adjustChemistry, pushInboxMessage } from './lockerRoom';
import { validateRosterAddImportQuota } from './ovr';
import { addMorale, initPlayerDyn } from './team';
import { staffDailyTick } from './staff';

let newsSeq = 1;
let offerSeq = 1;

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

function getClubNameById(clubId: string | undefined, fallback = 'Club'): string {
  if (!clubId || clubId === 'LFT') return 'Free Agent (LFT)';
  const c = S18_CLUBS.find((x) => x.orgId === clubId);
  return c ? c.name : fallback;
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
        ? ambitiousExit ? 0.45 : age <= 26 ? 0.85 : 0.6
        : p.rating >= 83 && age <= 24 ? 0.78 : 0.4;
      if (STATE.rng() < keepProb) {
        p.contract.seasonsLeft = 2;
        p.contractEnd = (STATE.seasonNum || 19) + 2;
      } else {
        const oldClub = p.orgName;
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
          `🆓 Bosman Free Agent: ${p.baseName} (${p.role}, OVR ${p.rating}) habis kontrak dari ${oldClub} — tersedia GRATIS!`,
          `🆓 Bosman Free Agent: ${p.baseName} (${p.role}, OVR ${p.rating}) expired from ${oldClub} — available FREE!`
        );
      }
    }
  });
  return bosmanCount;
}

/** Shortest window: a finalist's season can end after the usual closing date. */
const MIN_WINDOW_DAYS = 7;
/** Days on which clubs do business, spread evenly over the window. */
const MARKET_DAYS = 6;

/** Which market day (1-6) the window has reached. */
function marketDayAt(os: OffSeasonState, day: number): number {
  return 1 + Math.floor(((day - 1) * (MARKET_DAYS - 1)) / Math.max(1, os.maxDays - 1));
}

/** The next window day with transfer business, or null after the last one. */
export function nextMarketDay(): number | null {
  const os = STATE.offSeason;
  if (!os) return null;
  for (let d = os.day + 1; d <= os.maxDays; d++) if (marketDayAt(os, d) > marketDayAt(os, d - 1)) return d;
  return null;
}

/** Opens on the current date (STATE.calDay) and closes at the roster lock of the new season. */
export function initOffSeasonWindow(fromSeason: number, toSeason: number): OffSeasonState {
  ensureClubFinances();

  // Gather active loan players for Option-to-Buy review
  const loanReviews: OffSeasonState['loanReviews'] = [];
  STATE.roster.forEach((p) => {
    if (p && p.contract?.isLoan) {
      loanReviews.push({
        playerId: p.id,
        playerName: p.baseName,
        role: p.role,
        ovr: p.rating,
        parentClubName: p.contract.parentClubName || getClubNameById(p.contract.parentClubId || undefined, 'Parent Club'),
        optionToBuyJt: p.contract.optionToBuyIDR ? Math.round(p.contract.optionToBuyIDR / 1_000_000) : 0,
        resolved: false
      });
    }
  });

  const closes = Math.min(-1, Math.max(getSeasonCalendar(toSeason).rosterLock, STATE.calDay + MIN_WINDOW_DAYS - 1));
  const os: OffSeasonState = {
    fromSeason,
    toSeason,
    day: 1,
    maxDays: Math.max(1, closes - STATE.calDay + 1),
    activeNegotiation: null,
    incomingOffers: [],
    newsFeed: [],
    loanReviews,
    marketFilter: {
      tier: 'ALL',
      role: 'ALL',
      nat: 'ALL',
      maxAge: 32,
      query: ''
    },
    collapsedPlayerIds: []
  };
  STATE.offSeason = os;

  const bosmans = processWorldContractExpiries();
  addTransferNews(
    'RUMOR',
    `Bursa transfer Season ${toSeason} dibuka sampai ${formatDate(toSeason, closes, true)}. ${bosmans > 0 ? `${bosmans} pemain habis kontrak dan bebas direkrut.` : 'Semua klub MPL ID mulai mencari pemain.'}`,
    `The Season ${toSeason} transfer window is open until ${formatDate(toSeason, closes, true)}. ${bosmans > 0 ? `${bosmans} players are out of contract and free to sign.` : 'All MPL ID clubs are looking for players.'}`
  );

  // Check expiring user players
  const expiringUser = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && (p.contract?.seasonsLeft ?? 2) <= 1));
  if (expiringUser.length > 0) {
    sendLetter('contracts_expiring', {
category: 'TRANSFER', urgent: expiringUser.some((p) => (p.contract?.seasonsLeft ?? 1) === 0),
facts: { free: expiringUser.some((p) => (p.contract?.seasonsLeft ?? 1) === 0) }, details: expiringUser.map((p) => `${p.baseName}: sisa ${p.contract?.seasonsLeft ?? 0} musim`),
 titleEn: `Squad Contracts Expiring Soon (${expiringUser.length} Players)`,
 bodyEn: `Players with ≤ 1 season remaining: ${expiringUser.map((p) => `${p.baseName} (${p.contract?.seasonsLeft ?? 0} yr)`).join(', ')}. Renew in Finances before they leave on a free Bosman!`
});
  }

  // Run Day 1 AI market moves & rumors
  runAutonomousAiMarketDay(1);
  return os;
}

function rollRivalBiddingWar(p: Player): RivalBidOffer | null {
  const highDemand = p.rating >= 85 ? 0.55 : p.rating >= 80 || p.isWonderkid ? 0.35 : 0.12;
  if (STATE.rng() > highDemand) return null;
  const rivals = S18_CLUBS.filter(
    (c) => c.orgId !== STATE.config.franchiseId && c.orgId !== p.clubId && c.tier <= 2
  );
  if (!rivals.length) return null;
  const rival = rivals[Math.floor(STATE.rng() * rivals.length)];
  const expWage = calcExpectedWageJt(p);
  const rivalWage = Math.round(expWage * (0.98 + STATE.rng() * 0.22));
  const rolePromise: SquadRoleType = p.rating >= 81 ? 'STARTER' : 'ROTATION';

  addTransferNews(
    'BIDDING_WAR',
    `🔥 BIDDING WAR! ${rival.name} ikut menawar ${p.baseName} (gaji ~${fmtJt(rivalWage)}/bln) bersaing dengan ${STATE.config.teamName}!`,
    `🔥 BIDDING WAR! ${rival.name} enters the race for ${p.baseName} (~${fmtJt(rivalWage)}/mo) against ${STATE.config.teamName}!`
  );
  return {
    clubId: rival.orgId,
    clubName: rival.name,
    prestige: rival.prestige,
    wageJt: rivalWage,
    rolePromise
  };
}

export function startTransferNegotiation(playerId: string, mode: 'PERMANENT' | 'LOAN' = 'PERMANENT'): void {
  const os = STATE.offSeason;
  if (!os) return;
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  if (STATE.roster.some((r) => r && r.id === p.id)) return;
  if (os.collapsedPlayerIds.includes(playerId)) {
    if (typeof alert !== 'undefined') {
      alert(L('Negosiasi dengan klub ini gagal hari ini. Coba lagi pada hari transfer berikutnya.', 'Talks with this club collapsed today. Try again on the next transfer day!'));
    }
    return;
  }

  const isFreeAgent = p.tier === 'LFT';
  if (mode === 'LOAN' && isFreeAgent) {
    mode = 'PERMANENT';
  }
  if (mode === 'LOAN') {
    const loanable = p.tier === 'MDL' || p.transferListed || p.contract?.squadRole !== 'STARTER' || p.rating <= 83;
    if (!loanable) {
      if (typeof alert !== 'undefined') {
        alert(L(`${p.orgName} tidak mau meminjamkan ${p.baseName}. Ajukan pembelian permanen.`, `${p.orgName} refuses to loan out their key starter (${p.baseName}). Make a permanent bid!`));
      }
      return;
    }
  }

  const mv = calcMarketValueJt(p);
  const ask = isFreeAgent ? 0 : calcClubAskingPriceJt(p, STATE.config.franchiseId);
  const clause = isFreeAgent ? 0 : getPlayerReleaseClauseJt(p);
  const expWage = calcExpectedWageJt(p);

  const neg: TransferNegotiationState = {
    playerId: p.id,
    playerName: p.baseName,
    mode,
    stage: mode === 'LOAN' ? 'LOAN_TERMS' : isFreeAgent ? 'CONTRACT' : 'CLUB',
    sellingClubId: p.clubId || 'LFT',
    sellingClubName: p.orgName,
    isFreeAgent,
    marketValueJt: mv,
    askingPriceJt: ask,
    releaseClauseJt: clause,
    expectedWageJt: expWage,
    round: 1,
    cashOfferJt: isFreeAgent ? 0 : Math.round(ask * 0.9),
    swapPlayerId: null,
    wageOfferJt: Math.round(expWage * 1.05),
    seasonsOffer: 2,
    signingBonusJt: Math.round(expWage * 1.0),
    rolePromise: p.rating >= 82 ? 'STARTER' : 'ROTATION',
    loanFeeJt: Math.max(50, Math.round(mv * 0.16)),
    wageSplitPct: 75,
    optionToBuyJt: Math.round(mv * 1.1),
    rivalBid: isFreeAgent ? rollRivalBiddingWar(p) : null,
    statusMsgId:
      mode === 'LOAN'
        ? `Ajukan syarat peminjaman 1 musim untuk ${p.baseName} ke ${p.orgName}.`
        : isFreeAgent
          ? `${p.baseName} adalah Free Agent (Rp 0 biaya transfer). Langsung negosiasi kontrak personal!`
          : `Tahap 1: Negosiasi biaya transfer dengan ${p.orgName} (Estimasi pasar: ${fmtJt(mv)}).`,
    statusMsgEn:
      mode === 'LOAN'
        ? `Propose 1-season loan terms for ${p.baseName} to ${p.orgName}.`
        : isFreeAgent
          ? `${p.baseName} is a Free Agent (Rp 0 fee). Proceed directly to contract talks!`
          : `Stage 1: Negotiate club fee with ${p.orgName} (Est. market value: ${fmtJt(mv)}).`
  };

  os.activeNegotiation = neg;
  requestRender();
}

export function cancelTransferNegotiation(): void {
  if (STATE.offSeason) STATE.offSeason.activeNegotiation = null;
  requestRender();
}

export function submitClubOffer(cashJt: number, swapPlayerId: string | null): void {
  const os = STATE.offSeason;
  const neg = os?.activeNegotiation;
  if (!os || !neg || neg.stage !== 'CLUB') return;
  const fin = ensureClubFinances();
  const cash = Math.max(0, Math.round(cashJt));

  if (cash > fin.transferBudgetJt) {
    neg.statusMsgId = `❌ Tawaran tunai (${fmtJt(cash)}) melebihi sisa Transfer Budget (${fmtJt(fin.transferBudgetJt)})!`;
    neg.statusMsgEn = `❌ Cash offer (${fmtJt(cash)}) exceeds remaining Transfer Budget (${fmtJt(fin.transferBudgetJt)})!`;
    requestRender();
    return;
  }

  let swapVal = 0;
  let swapName = '';
  if (swapPlayerId) {
    const sp = STATE.roster.find((r) => r && r.id === swapPlayerId);
    if (sp) {
      swapVal = Math.round(calcMarketValueJt(sp) * 0.85);
      swapName = sp.baseName;
    }
  }

  neg.cashOfferJt = cash;
  neg.swapPlayerId = swapPlayerId || null;
  const effectiveOffer = cash + swapVal;
  const ratio = effectiveOffer / Math.max(1, neg.askingPriceJt);

  if (ratio >= 0.97) {
    const targetP = STATE.worldPlayers.find((x) => x.id === neg.playerId);
    neg.stage = 'CONTRACT';
    neg.rivalBid = targetP ? rollRivalBiddingWar(targetP) : null;
    neg.statusMsgId = `✅ ${neg.sellingClubName} MENERIMA tawaran (${fmtJt(cash)}${swapName ? ` + ${swapName}` : ''})! Lanjut ke Tahap 2: Kontrak Pemain.`;
    neg.statusMsgEn = `✅ ${neg.sellingClubName} ACCEPTED the offer (${fmtJt(cash)}${swapName ? ` + ${swapName}` : ''})! Proceed to Stage 2: Player Contract.`;
  } else if (neg.round < 3 && ratio >= 0.68) {
    neg.round++;
    neg.askingPriceJt = Math.max(80, Math.min(neg.askingPriceJt - 10, Math.round((neg.askingPriceJt * 0.94) / 10) * 10));
    neg.statusMsgId = `💬 COUNTER-OFFER (Ronde ${neg.round}/3): ${neg.sellingClubName} meminta total nilai minimal ${fmtJt(neg.askingPriceJt)} (Tunai / + Pemain Tukar).`;
    neg.statusMsgEn = `💬 COUNTER-OFFER (Round ${neg.round}/3): ${neg.sellingClubName} demands a package worth at least ${fmtJt(neg.askingPriceJt)}.`;
  } else {
    neg.stage = 'FAILED';
    os.collapsedPlayerIds.push(neg.playerId);
    neg.statusMsgId = `❌ Negosiasi GAGAL! ${neg.sellingClubName} menutup pembicaraan karena tawaran terlalu rendah / batas 3 ronde habis.`;
    neg.statusMsgEn = `❌ TALKS COLLAPSED! ${neg.sellingClubName} walked away after low offer / 3-round limit reached.`;
  }
  requestRender();
}

export function triggerReleaseClause(): void {
  const os = STATE.offSeason;
  const neg = os?.activeNegotiation;
  if (!os || !neg || neg.stage !== 'CLUB') return;
  const fin = ensureClubFinances();

  if (neg.releaseClauseJt > fin.transferBudgetJt) {
    neg.statusMsgId = `❌ Release Clause (${fmtJt(neg.releaseClauseJt)}) melebihi Transfer Budget (${fmtJt(fin.transferBudgetJt)})!`;
    neg.statusMsgEn = `❌ Release Clause (${fmtJt(neg.releaseClauseJt)}) exceeds Transfer Budget (${fmtJt(fin.transferBudgetJt)})!`;
    requestRender();
    return;
  }

  const targetP = STATE.worldPlayers.find((x) => x.id === neg.playerId);
  neg.cashOfferJt = neg.releaseClauseJt;
  neg.swapPlayerId = null;
  neg.stage = 'CONTRACT';
  neg.rivalBid = targetP ? rollRivalBiddingWar(targetP) : null;
  neg.statusMsgId = `⚡ RELEASE CLAUSE ${fmtJt(neg.releaseClauseJt)} AKTIF! ${neg.sellingClubName} wajib melepas ${neg.playerName} — lanjut negosiasi kontrak!`;
  neg.statusMsgEn = `⚡ RELEASE CLAUSE ${fmtJt(neg.releaseClauseJt)} TRIGGERED! ${neg.sellingClubName} must accept — proceed to contract talks!`;
  requestRender();
}

export function submitContractOffer(
  wageJt: number,
  seasons: number,
  signingBonusJt: number,
  rolePromise: SquadRoleType
): void {
  const os = STATE.offSeason;
  const neg = os?.activeNegotiation;
  if (!os || !neg || neg.stage !== 'CONTRACT') return;
  const p = STATE.worldPlayers.find((x) => x.id === neg.playerId);
  if (!p) return;

  const fin = ensureClubFinances();
  const wage = Math.max(10, Math.round(wageJt));
  const len = clamp(Math.round(seasons), 1, 4);
  const bonus = Math.max(0, Math.round(signingBonusJt));
  const totalCash = neg.cashOfferJt + bonus;

  neg.wageOfferJt = wage;
  neg.seasonsOffer = len;
  neg.signingBonusJt = bonus;
  neg.rolePromise = rolePromise;

  if (totalCash > fin.transferBudgetJt) {
    neg.statusMsgId = `❌ Total dana (${fmtJt(totalCash)}: Fee + Signing Bonus) melebihi Budget (${fmtJt(fin.transferBudgetJt)})!`;
    neg.statusMsgEn = `❌ Total cash (${fmtJt(totalCash)}: Fee + Signing Bonus) exceeds Budget (${fmtJt(fin.transferBudgetJt)})!`;
    requestRender();
    return;
  }

  // Roster space check (unless swapping 1-for-1)
  const swapIdx = neg.swapPlayerId ? STATE.roster.findIndex((r) => r && r.id === neg.swapPlayerId) : -1;
  if (swapIdx < 0 && STATE.roster.length >= 8) {
    neg.statusMsgId = `❌ Skuad utama penuh (maks 8 pemain). Turunkan cadangan ke MDL atau gunakan Swap Deal!`;
    neg.statusMsgEn = `❌ First team full (max 8 players). Demote a sub to MDL or include a Swap Player!`;
    requestRender();
    return;
  }

  // Strict Import Quota Check!
  const quota = validateRosterAddImportQuota(STATE.roster, p, swapIdx >= 0 ? swapIdx : null);
  if (!quota.ok) {
    neg.statusMsgId = `❌ ${quota.reason}`;
    neg.statusMsgEn = `❌ ${quota.reason}`;
    requestRender();
    return;
  }

  // Player Acceptance Evaluation (Prestige vs Ambition, Wage + Bonus, Role Promise, Intl Qual)
  const expected = Math.max(12, neg.expectedWageJt);
  const effectiveMonthly = wage + bonus / (len * 6);
  const wageScore = effectiveMonthly / expected;
  const ambitionReq = (p.ambition ?? 6) * 8 + 20; // ~52..100
  const prestigeScore = (fin.prestige - ambitionReq) * 0.008;
  const intlBonus = STATE.summary?.isDomChamp || STATE.intl ? 0.08 : 0;
  const roleScore =
    rolePromise === 'STARTER'
      ? 0.14
      : rolePromise === 'ROTATION'
        ? p.rating >= 84
          ? -0.14
          : 0.04
        : p.rating >= 81
          ? -0.26
          : -0.04;

  const userUtility = wageScore + prestigeScore + intlBonus + roleScore;

  // Compare with AI Bidding War rival if present!
  if (neg.rivalBid) {
    const rv = neg.rivalBid;
    const rvRoleScore = rv.rolePromise === 'STARTER' ? 0.14 : 0.04;
    const rivalUtility = rv.wageJt / expected + (rv.prestige - ambitionReq) * 0.008 + rvRoleScore;
    if (userUtility < rivalUtility) {
      // Rival wins the bidding war!
      neg.stage = 'FAILED';
      os.collapsedPlayerIds.push(p.id);
      movePlayerToAiClub(p, rv.clubId, rv.wageJt, rv.rolePromise);
      addTransferNews(
        'OFFICIAL',
        `💔 KALAH BIDDING WAR! ${p.baseName} memilih bergabung dengan ${rv.clubName} (${fmtJt(rv.wageJt)}/bln) ketimbang ${STATE.config.teamName}!`,
        `💔 LOST BIDDING WAR! ${p.baseName} chose ${rv.clubName} (${fmtJt(rv.wageJt)}/mo) over ${STATE.config.teamName}!`
      );
      neg.statusMsgId = `❌ ${p.baseName} menolak tawaranmu dan resmi memilih ${rv.clubName} dalam Bidding War!`;
      neg.statusMsgEn = `❌ ${p.baseName} rejected your offer and chose ${rv.clubName} in the Bidding War!`;
      requestRender();
      return;
    }
  }

  if (userUtility < 0.96) {
    neg.statusMsgId = `💬 ${p.baseName} belum puas dengan tawaran kontrak! Naikkan gaji (ekspektasi ~${fmtJt(expected)}/bln), bonus, atau janjikan peran Starter.`;
    neg.statusMsgEn = `💬 ${p.baseName} wants better personal terms! Raise wage (~${fmtJt(expected)}/mo expected), bonus, or promise Starter role.`;
    requestRender();
    return;
  }

  // EXECUTE PERMANENT TRANSFER!
  const oldClubName = p.orgName;
  const oldClubId = p.clubId || 'LFT';
  if (totalCash > 0) {
    recordFinanceEntry(
      'EXPENSE',
      totalCash,
      `Transfer Permanen ${p.baseName} dari ${oldClubName} (Fee ${fmtJt(neg.cashOfferJt)} + Bonus ${fmtJt(bonus)})`,
      `Permanent Transfer: ${p.baseName} from ${oldClubName} (Fee ${fmtJt(neg.cashOfferJt)} + Bonus ${fmtJt(bonus)})`,
      true
    );
  }

  // Process swap player if included
  let swapNote = '';
  if (swapIdx >= 0) {
    const swapped = STATE.roster[swapIdx];
    if (swapped) {
      swapNote = ` (+ ${swapped.baseName} swap)`;
      STATE.roster.splice(swapIdx, 1);
      if (oldClubId !== 'LFT' && S18_CLUBS.some((c) => c.orgId === oldClubId)) {
        const sc = getS18ClubProfile(oldClubId);
        swapped.clubId = sc.orgId;
        swapped.orgId = sc.orgId;
        swapped.orgName = sc.name;
        swapped.orgShort = sc.short;
        swapped.tier = 'MPL';
      } else {
        swapped.clubId = 'LFT';
        swapped.orgId = 'LFT';
        swapped.orgName = 'Free Agent (LFT)';
        swapped.orgShort = 'LFT';
        swapped.tier = 'LFT';
      }
    }
  }

  const club = getS18ClubProfile(STATE.config.franchiseId);
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.transferListed = false;
  p.unhappy = false;
  p.benchedStreak = 0;
  p.contract = {
    wageMonthlyIDR: wage * 1_000_000,
    seasonsLeft: len,
    releaseClauseIDR: Math.round(Math.max(neg.marketValueJt, neg.cashOfferJt) * 1.85) * 1_000_000,
    squadRole: rolePromise,
    isLoan: false,
    parentClubId: null,
    optionToBuyIDR: null
  };
  p.salary = wage;
  p.contractEnd = os.toSeason + len;
  initPlayerDyn(p);
  STATE.roster.push(p);
  adjustChemistry(-6);

  if (p.rating >= 86) fin.fanbase = clamp(fin.fanbase + 2, 40, 100);

  neg.stage = 'DONE';
  neg.statusMsgId = `🎉 RESMI! ${p.baseName} bergabung dengan ${club.name} (${fmtJt(wage)}/bln, ${len} musim)!`;
  neg.statusMsgEn = `🎉 OFFICIAL! ${p.baseName} joins ${club.name} (${fmtJt(wage)}/mo, ${len} seasons)!`;

  addTransferNews(
    'OFFICIAL',
    `✍️ RESMI: ${club.name} merekrut ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${oldClubName} senilai ${neg.cashOfferJt > 0 ? fmtJt(neg.cashOfferJt) : 'GRATIS (Bosman)'}${swapNote}!`,
    `✍️ OFFICIAL: ${club.name} signs ${p.baseName} (${p.role}, OVR ${p.rating}) from ${oldClubName} for ${neg.cashOfferJt > 0 ? fmtJt(neg.cashOfferJt) : 'FREE (Bosman)'}${swapNote}!`
  );
  if (neg.cashOfferJt > 0) {
    recordTransferFeeInCareer(neg.cashOfferJt, `${p.baseName} (${oldClubName} → ${club.short}, ${fmtJt(neg.cashOfferJt)})`);
  }
  sendLetter('signing', {
category: 'TRANSFER',
slots: { pemain: p.baseName, klub: oldClubName }, chips: [`${p.role}, OVR ${p.rating}`, `Biaya ${fmtJt(neg.cashOfferJt)}`, `Gaji ${fmtJt(wage)}/bulan`, `${len} musim`, `Peran: ${rolePromise}`],
 titleEn: `Official Signing: ${p.baseName} (${p.role}, OVR ${p.rating})`,
 bodyEn: `${p.baseName} officially joined from ${oldClubName} (Fee: ${fmtJt(neg.cashOfferJt)}, Wage: ${fmtJt(wage)}/mo, ${len} seasons, Role: ${rolePromise}).`
});
  requestRender();
}

export function submitLoanOffer(loanFeeJt: number, wageSplitPct: number, optionToBuyJt: number): void {
  const os = STATE.offSeason;
  const neg = os?.activeNegotiation;
  if (!os || !neg || neg.stage !== 'LOAN_TERMS') return;
  const p = STATE.worldPlayers.find((x) => x.id === neg.playerId);
  if (!p) return;

  const fin = ensureClubFinances();
  const fee = Math.max(0, Math.round(loanFeeJt));
  const split = clamp(Math.round(wageSplitPct), 50, 100);
  const optBuy = Math.max(0, Math.round(optionToBuyJt));

  neg.loanFeeJt = fee;
  neg.wageSplitPct = split;
  neg.optionToBuyJt = optBuy;

  if (fee > fin.transferBudgetJt) {
    neg.statusMsgId = `❌ Biaya Loan (${fmtJt(fee)}) melebihi sisa Budget (${fmtJt(fin.transferBudgetJt)})!`;
    neg.statusMsgEn = `❌ Loan Fee (${fmtJt(fee)}) exceeds remaining Budget (${fmtJt(fin.transferBudgetJt)})!`;
    requestRender();
    return;
  }
  if (STATE.roster.length >= 8) {
    neg.statusMsgId = `❌ Skuad utama penuh (maks 8 pemain).`;
    neg.statusMsgEn = `❌ First team full (max 8 players).`;
    requestRender();
    return;
  }
  const quota = validateRosterAddImportQuota(STATE.roster, p, null);
  if (!quota.ok) {
    neg.statusMsgId = `❌ ${quota.reason}`;
    neg.statusMsgEn = `❌ ${quota.reason}`;
    requestRender();
    return;
  }

  const minLoanScore = Math.max(60, Math.round(neg.marketValueJt * 0.14));
  const offerScore = fee + (split - 50) * 1.4 + (optBuy >= neg.marketValueJt ? 25 : 0);
  if (offerScore < minLoanScore) {
    neg.statusMsgId = `💬 ${neg.sellingClubName} menolak syarat loan! Naikkan Loan Fee (saran ≥ ${fmtJt(minLoanScore)}) atau Wage Split %.`;
    neg.statusMsgEn = `💬 ${neg.sellingClubName} rejected the loan terms! Raise Loan Fee (suggest ≥ ${fmtJt(minLoanScore)}) or Wage Split %.`;
    requestRender();
    return;
  }

  // EXECUTE 1-SEASON LOAN!
  const parentId = p.clubId || p.orgId;
  const parentName = p.orgName;
  const club = getS18ClubProfile(STATE.config.franchiseId);

  if (fee > 0) {
    recordFinanceEntry(
      'EXPENSE',
      fee,
      `Biaya Pinjaman (Loan) 1 Musim: ${p.baseName} dari ${parentName}`,
      `1-Season Loan Fee: ${p.baseName} from ${parentName}`,
      true
    );
  }

  const wageMonthly = p.contract?.wageMonthlyIDR ?? calcExpectedWageJt(p) * 1_000_000;
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.contract = {
    wageMonthlyIDR: wageMonthly,
    seasonsLeft: 1,
    releaseClauseIDR: p.contract?.releaseClauseIDR ?? Math.round(neg.marketValueJt * 1.8) * 1_000_000,
    squadRole: 'ROTATION',
    isLoan: true,
    parentClubId: parentId,
    parentClubName: parentName,
    wageSplitPct: split,
    optionToBuyIDR: optBuy > 0 ? optBuy * 1_000_000 : null
  };
  initPlayerDyn(p);
  STATE.roster.push(p);
  adjustChemistry(-3);

  neg.stage = 'DONE';
  neg.statusMsgId = `✅ LOAN RESMI! ${p.baseName} dipinjam 1 musim (Wage Split ${split}%${optBuy > 0 ? `, Option-to-Buy ${fmtJt(optBuy)}` : ''})!`;
  neg.statusMsgEn = `✅ LOAN COMPLETE! ${p.baseName} joins on 1-season loan (${split}% wage split${optBuy > 0 ? `, Option-to-Buy ${fmtJt(optBuy)}` : ''})!`;

  addTransferNews(
    'LOAN',
    `🔄 LOAN RESMI: ${club.name} meminjam ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${parentName} (Fee ${fmtJt(fee)}, Split ${split}%${optBuy > 0 ? `, Opsi Beli ${fmtJt(optBuy)}` : ''}).`,
    `🔄 OFFICIAL LOAN: ${club.name} loans ${p.baseName} (${p.role}, OVR ${p.rating}) from ${parentName} (Fee ${fmtJt(fee)}, ${split}% wage${optBuy > 0 ? `, Option ${fmtJt(optBuy)}` : ''}).`
  );
  requestRender();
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
      alert(L(`Budget tidak mencukupi untuk Option-to-Buy (${fmtJt(rev.optionToBuyJt)}).`, `Insufficient budget for Option-to-Buy (${fmtJt(rev.optionToBuyJt)}).`));
    }
    return;
  }

  recordFinanceEntry(
    'EXPENSE',
    rev.optionToBuyJt,
    `Aktivasi Option-to-Buy Permanen: ${p.baseName}`,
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
    `💎 OPTION-TO-BUY AKTIF! ${STATE.config.teamName} mempermanenkan ${p.baseName} senilai ${fmtJt(rev.optionToBuyJt)}!`,
    `💎 OPTION-TO-BUY TRIGGERED! ${STATE.config.teamName} signs ${p.baseName} permanently for ${fmtJt(rev.optionToBuyJt)}!`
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
  STATE.roster.splice(idx, 1);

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
    `↩️ Masa pinjaman selesai: ${p.baseName} kembali ke ${rev.parentClubName}.`,
    `↩️ Loan expired: ${p.baseName} returns to ${rev.parentClubName}.`
  );
  requestRender();
}

function movePlayerToAiClub(p: Player, clubId: string, wageJt: number, role: SquadRoleType): void {
  const club = getS18ClubProfile(clubId);
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.transferListed = false;
  if (p.contract) {
    p.contract.wageMonthlyIDR = wageJt * 1_000_000;
    p.contract.seasonsLeft = 2;
    p.contract.squadRole = role;
    p.contract.isLoan = false;
  }
  p.salary = wageJt;
}

// ===== AUTONOMOUS AI TRANSFER ENGINE (8 AI CLUBS + INCOMING OFFERS FOR USER PLAYERS) =====
export function runAutonomousAiMarketDay(dayNum: number): void {
  const os = STATE.offSeason;
  if (!os) return;
  const rng = STATE.rng;
  const aiClubs = S18_CLUBS.filter((c) => c.orgId !== STATE.config.franchiseId);

  // Pick 2..3 AI clubs to execute real signings each day
  const shuffled = [...aiClubs].sort(() => rng() - 0.5).slice(0, 3);
  shuffled.forEach((club) => {
    const clubRoster = getClubRosterFromWorld(STATE.worldPlayers, club.orgId);
    const foreignCount = clubRoster.filter((p) => (p.nationality ?? 'ID') !== 'ID').length;
    const roleRatings: { role: Role; ovr: number }[] = ROLES.map((r) => {
      const best = clubRoster.filter((p) => p.role === r).sort((a, b) => b.rating - a.rating)[0];
      return { role: r, ovr: best?.rating ?? 65 };
    }).sort((a, b) => a.ovr - b.ovr);

    const weakRole = roleRatings[0];
    const targetOvr = club.tier === 1 ? 82 : club.tier === 2 ? 78 : 75;
    if (weakRole.ovr >= targetOvr + 3) return;

    // Look for upgrades in LFT, MDL stars, transfer-listed, or PH/MY imports (respecting 2-import limit!)
    const userIds = new Set(STATE.roster.filter((x): x is Player => x !== null).map((x) => x.id));
    const candidates = STATE.worldPlayers
      .filter((p) => {
        if (userIds.has(p.id) || p.clubId === club.orgId) return false;
        if (p.role !== weakRole.role) return false;
        if ((p.nationality ?? 'ID') !== 'ID' && foreignCount >= 2) return false;
        if (p.tier === 'LFT' || p.transferListed) return p.rating >= weakRole.ovr;
        if (p.tier === 'MDL') return p.rating >= Math.max(74, weakRole.ovr - 1) || (p.potential ?? 0) >= 89;
        if (p.tier === 'IMPORT' && club.tier === 1) return p.rating >= weakRole.ovr + 2;
        return false;
      })
      .sort((a, b) => b.rating - a.rating);

    const pick = candidates[0];
    if (!pick) return;

    const oldClub = pick.orgName;
    const fee = pick.tier === 'LFT' ? 0 : calcMarketValueJt(pick);
    const wage = calcExpectedWageJt(pick);
    movePlayerToAiClub(pick, club.orgId, wage, 'STARTER');
    addTransferNews(
      'OFFICIAL',
      `✍️ ${club.name} resmi memboyong ${pick.baseName} (${pick.role}, OVR ${pick.rating}) dari ${oldClub}${fee > 0 ? ` (${fmtJt(fee)})` : ' (Free Agent)'}!`,
      `✍️ ${club.name} signs ${pick.baseName} (${pick.role}, OVR ${pick.rating}) from ${oldClub}${fee > 0 ? ` (${fmtJt(fee)})` : ' (Free Agent)'}!`
    );
  });

  // AI clubs also buy established players from each other (engine/aiWorld.ts)
  runAiInterClubMoves(dayNum);

  // Generate an Incoming Offer from an AI Club to buy one of YOUR players!
  const shouldBidUser = dayNum === 1 || dayNum === 3 || dayNum === 5 || rng() < 0.45;
  if (shouldBidUser && STATE.roster.length > 5) {
    const pendingPlayerIds = new Set(os.incomingOffers.filter((o) => o.status === 'PENDING').map((o) => o.playerId));
    const sellable = STATE.roster.filter(
      (p): p is Player => Boolean(p && !p.contract?.isLoan && !pendingPlayerIds.has(p.id))
    );
    if (sellable.length > 0) {
      // Prioritize transfer-listed / unhappy players, else pick a strong star!
      const prioritized = [...sellable].sort((a, b) => {
        const sa = (a.transferListed ? 25 : 0) + (a.unhappy ? 20 : 0) + a.rating;
        const sb = (b.transferListed ? 25 : 0) + (b.unhappy ? 20 : 0) + b.rating;
        return sb - sa;
      });
      const target = prioritized[Math.floor(rng() * Math.min(3, prioritized.length))];
      const buyer = aiClubs[Math.floor(rng() * aiClubs.length)];
      const baseVal = calcMarketValueJt(target);
      const feeJt = Math.max(150, Math.round((baseVal * (0.95 + rng() * 0.35)) / 10) * 10);

      const offer: IncomingTransferOffer = {
        id: `IN_${os.toSeason}_${dayNum}_${offerSeq++}`,
        day: dayNum,
        buyerClubId: buyer.orgId,
        buyerClubName: buyer.name,
        buyerPrestige: buyer.prestige,
        playerId: target.id,
        playerName: target.baseName,
        playerRole: target.role,
        playerOvr: target.rating,
        isLoan: false,
        feeJt,
        countered: false,
        status: 'PENDING'
      };
      os.incomingOffers.unshift(offer);
      addTransferNews(
        'RUMOR',
        `📨 TAWARAN MASUK: ${buyer.name} menawar ${target.baseName} dari ${STATE.config.teamName} sebesar ${fmtJt(feeJt)}!`,
        `📨 INCOMING BID: ${buyer.name} bids ${fmtJt(feeJt)} for ${STATE.config.teamName}'s ${target.baseName}!`
      );
      sendLetter('bid_in', {
category: 'TRANSFER', urgent: true, key: target.id,
facts: { mainstay: target.rating >= 84 }, slots: { pemain: target.baseName, klub: buyer.name }, chips: [`Tawaran ${fmtJt(feeJt)}`, `${target.role}, OVR ${target.rating}`],
 titleEn: `Incoming Bid: ${buyer.name} Offers ${fmtJt(feeJt)} for ${target.baseName}`,
 bodyEn: `${buyer.name} submitted an official ${fmtJt(feeJt)} bid for ${target.baseName} (${target.role}, OVR ${target.rating}). Respond (Accept / Counter +20% / Reject) in the Off-Season Transfer Hub!`
});
    }
  }
}

/** One day of the window. Clubs do business on market days; other days only let offers settle. */
export function advanceOffSeasonDay(silent = false): void {
  const os = STATE.offSeason;
  if (!os || os.day >= os.maxDays) return;
  os.day++;
  STATE.calDay++;
  os.collapsedPlayerIds = [];
  os.activeNegotiation = null;
  staffDailyTick(1);
  if (marketDayAt(os, os.day) > marketDayAt(os, os.day - 1)) {
    scoutTick(7);
    runAutonomousAiMarketDay(marketDayAt(os, os.day));
  }
  if (!silent) requestRender();
}

/** Let the days pass until window day `day`. */
export function skipOffSeasonTo(day: number): void {
  const os = STATE.offSeason;
  if (!os) return;
  while (os.day < Math.min(day, os.maxDays)) advanceOffSeasonDay(true);
  requestRender();
}

export function acceptIncomingOffer(offerId: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  const offer = os.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
  if (!offer) return;
  if (STATE.roster.length <= 5) {
    if (typeof alert !== 'undefined') {
      alert(L('Tim harus tetap memiliki lima pemain inti. Rekrut pengganti lebih dulu.', 'At least 5 starters must remain before selling! Sign a replacement first.'));
    }
    return;
  }
  const idx = STATE.roster.findIndex((p) => p && p.id === offer.playerId);
  if (idx < 0) return;

  const p = STATE.roster[idx]!;
  STATE.roster.splice(idx, 1);
  movePlayerToAiClub(p, offer.buyerClubId, calcExpectedWageJt(p), 'STARTER');
  offer.status = 'ACCEPTED';

  recordFinanceEntry(
    'INCOME',
    offer.feeJt,
    `Penjualan Pemain: ${p.baseName} ke ${offer.buyerClubName}`,
    `Player Sale: ${p.baseName} to ${offer.buyerClubName}`,
    true
  );

  addTransferNews(
    'OFFICIAL',
    `💰 PENJUALAN RESMI: ${STATE.config.teamName} melepas ${p.baseName} ke ${offer.buyerClubName} senilai ${fmtJt(offer.feeJt)}!`,
    `💰 OFFICIAL SALE: ${STATE.config.teamName} sells ${p.baseName} to ${offer.buyerClubName} for ${fmtJt(offer.feeJt)}!`
  );
  recordTransferFeeInCareer(offer.feeJt, `${p.baseName} (${STATE.config.franchiseId} → ${offer.buyerClubName}, ${fmtJt(offer.feeJt)})`);
  requestRender();
}

export function counterIncomingOffer(offerId: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  const offer = os.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING' && !o.countered);
  if (!offer) return;

  offer.countered = true;
  const bumped = Math.round((offer.feeJt * 1.2) / 10) * 10;
  if (STATE.rng() < 0.6) {
    offer.feeJt = bumped;
    addTransferNews(
      'RUMOR',
      `📈 ${offer.buyerClubName} menyetujui Counter-Offer ${fmtJt(bumped)} untuk ${offer.playerName}! Klik Terima untuk finalisasi.`,
      `📈 ${offer.buyerClubName} matched your ${fmtJt(bumped)} Counter-Offer for ${offer.playerName}! Click Accept to finalize.`
    );
  } else {
    offer.status = 'WITHDRAWN';
    addTransferNews(
      'RUMOR',
      `💨 ${offer.buyerClubName} menarik diri setelah Counter-Offer ${fmtJt(bumped)} untuk ${offer.playerName} dinilai kemahalan.`,
      `💨 ${offer.buyerClubName} withdrew after finding your ${fmtJt(bumped)} Counter-Offer for ${offer.playerName} too steep.`
    );
  }
  requestRender();
}

export function rejectIncomingOffer(offerId: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  const offer = os.incomingOffers.find((o) => o.id === offerId && o.status === 'PENDING');
  if (!offer) return;
  offer.status = 'REJECTED';

  const fin = ensureClubFinances();
  const p = STATE.roster.find((r) => r && r.id === offer.playerId);
  if (p && offer.buyerPrestige > fin.prestige + 4 && (p.ambition ?? 6) >= 7) {
    p.morale = addMorale(p.morale ?? 74, -8);
    sendLetter('bid_rejected', {
category: 'MORALE', key: p.id,
slots: { pemain: p.baseName, klub: offer.buyerClubName }, chips: ['Morale −8'],
 titleEn: `${p.baseName} Unhappy After ${offer.buyerClubName} Bid Rejected`,
 bodyEn: `${p.baseName} felt ${offer.buyerClubName} was a big step up. Morale dropped -8.`
});
  }
  requestRender();
}

export function setOffSeasonFilter(key: 'tier' | 'role' | 'nat' | 'query', value: string): void {
  const os = STATE.offSeason;
  if (!os) return;
  if (key === 'tier') os.marketFilter.tier = value as OffSeasonState['marketFilter']['tier'];
  else if (key === 'role') os.marketFilter.role = value as OffSeasonState['marketFilter']['role'];
  else if (key === 'nat') os.marketFilter.nat = value as OffSeasonState['marketFilter']['nat'];
  else if (key === 'query') os.marketFilter.query = value;
  requestRender();
}
