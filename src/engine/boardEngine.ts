import type { BoardObjective, BoardState, JobMarketOffer, JobMarketState, ManagerCareerState, MatchContext } from '../types';
import { formatDate } from './seasonCalendar';
import { sendLetter } from './inboxVoice';
import { numberWord } from './narrative';
import { currentRuns } from './pressRoom';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { ensureClubFinances } from './financeEngine';
import { pushInboxMessage } from './lockerRoom';

export interface DerbyInfo {
  nameId: string;
  nameEn: string;
  icon: string;
}

const RIVALRY_PAIRS: { a: string; b: string; info: DerbyInfo }[] = [
  { a: 'EVOS', b: 'RRQ', info: { icon: '🔥', nameId: 'EL CLASICO (EVOS vs RRQ)', nameEn: 'EL CLASICO (EVOS vs RRQ)' } },
  { a: 'ONIC', b: 'RRQ', info: { icon: '👑', nameId: 'ROYAL DERBY (ONIC vs RRQ)', nameEn: 'ROYAL DERBY (ONIC vs RRQ)' } },
  { a: 'BTR', b: 'ONIC', info: { icon: '⚡', nameId: 'DERBY ROBOT vs LANDAK', nameEn: 'TITANS DERBY (BTR vs ONIC)' } },
  { a: 'AE', b: 'EVOS', info: { icon: '🔥', nameId: 'DERBY KLASIK (AE vs EVOS)', nameEn: 'CLASSIC DERBY (AE vs EVOS)' } },
  { a: 'TLID', b: 'ONIC', info: { icon: '⚔️', nameId: 'DERBY ELITE (TLID vs ONIC)', nameEn: 'ELITE DERBY (TLID vs ONIC)' } }
];

export function getDerbyInfo(orgA: string, orgB: string): DerbyInfo | null {
  const found = RIVALRY_PAIRS.find((p) => (p.a === orgA && p.b === orgB) || (p.a === orgB && p.b === orgA));
  return found ? found.info : null;
}

export function createDefaultManagerCareer(): ManagerCareerState {
  return {
    reputation: 55,
    seasonsManaged: 0,
    totalWins: 0,
    totalLosses: 0,
    mplTitles: 0,
    intlTitles: 0,
    preSeasonTitles: 0,
    recordFeeJt: 0,
    recordTransferTxt: '-',
    history: []
  };
}

export function ensureManagerCareer(): ManagerCareerState {
  if (!STATE.managerCareer) STATE.managerCareer = createDefaultManagerCareer();
  return STATE.managerCareer;
}

/** The board's demand of a club. Labels, live status and the season review all read it here. */
export interface ClubTarget {
  /** Worst regular season rank that meets it */
  rank: number;
  /** Worst playoff finish that meets it too, if the board accepts that way */
  playoffRank: number | null;
  textId: string;
  textEn: string;
}

const TITLE_CONTENDERS = ['ONIC', 'BTR', 'TLID'];

export function clubTarget(orgId: string): ClubTarget {
  const { tier } = getS18ClubProfile(orgId);
  if (TITLE_CONTENDERS.includes(orgId)) return { rank: 2, playoffRank: 2, textId: 'Top 2 musim reguler atau top 2 playoff', textEn: 'Top 2 in the regular season or the playoffs' };
  if (tier === 1) return { rank: 4, playoffRank: 4, textId: 'Top 4 musim reguler atau top 4 playoff', textEn: 'Top 4 in the regular season or the playoffs' };
  if (tier === 2) return { rank: 6, playoffRank: null, textId: 'Lolos playoff (top 6 musim reguler)', textEn: 'Reach the playoffs (top 6 in the regular season)' };
  return { rank: 8, playoffRank: null, textId: 'Tidak finis di peringkat 9', textEn: 'Do not finish 9th' };
}

const hasDerbies = (orgId: string): boolean => RIVALRY_PAIRS.some((p) => p.a === orgId || p.b === orgId);

/** Youth goal: someone aged 20 or younger with at least this many games this season */
const YOUTH_AGE = 20;
const YOUTH_GAMES = 2;
const youthPlayed = (): boolean => STATE.roster.some((p) => p && (p.age ?? 21) <= YOUTH_AGE && (p.gamesPlayed ?? 0) >= YOUTH_GAMES);

/** When the season review ends in a dismissal */
const SACK_CONFIDENCE = 10;
/** Missing the mandatory goal this often in a row ends it when confidence is low too ... */
const FAILS_WHEN_LOW = 2;
export const LOW_CONFIDENCE = 35;
/** ... and this often in any case */
export const MAX_FAILS = 3;

/** A league defeat costs little while the goal is still met, and most far below it. */
const defeatPenalty = (rank: number, target: number): number => (rank <= target ? -1 : rank >= target + 3 || rank === 9 ? -3 : -2);

/** What a secondary goal adds to or takes from board confidence in the season review */
const SECONDARY_WEIGHT = 4;

function buildClubObjectives(orgId: string): BoardObjective[] {
  const club = getS18ClubProfile(orgId);
  const target = clubTarget(orgId);
  const mandatory: BoardObjective = {
    id: 'MANDATORY_RANK',
    mandatory: true,
    labelId: `Wajib: ${target.textId}`,
    labelEn: `Mandatory: ${target.textEn}`,
    status: 'PENDING'
  };

  const secondaryFin: BoardObjective = {
    id: 'FINANCE_HEALTH',
    mandatory: false,
    labelId: 'Sekunder: Jaga Saldo Kas Klub Tetap Positif (≥ Rp 0)',
    labelEn: 'Secondary: Maintain Positive Club Cash Balance (≥ Rp 0)',
    status: 'ON_TRACK'
  };

  const secondaryExtra: BoardObjective =
    club.tier === 1 && hasDerbies(orgId)
      ? {
          id: 'RIVALRY_PRIDE',
          mandatory: false,
          labelId: 'Sekunder: Menang derby minimal sebanyak kalah',
          labelEn: 'Secondary: Win at least as many derbies as you lose',
          status: 'PENDING'
        }
      : {
          id: 'YOUTH_DEV',
          mandatory: false,
          labelId: `Sekunder: Mainkan pemain berusia ${YOUTH_AGE} tahun atau lebih muda, minimal ${YOUTH_GAMES} game`,
          labelEn: `Secondary: Play someone aged ${YOUTH_AGE} or younger in at least ${YOUTH_GAMES} games`,
          status: 'PENDING'
        };

  return [mandatory, secondaryFin, secondaryExtra];
}

export function initBoardForClub(orgId: string, keepClubContinuity = false): BoardState {
  const prev = STATE.board;
  const sameClub = keepClubContinuity && prev && prev.clubOrgId === orgId && !prev.sacked;
  const startConfidence = sameClub ? clamp(Math.round(prev.confidence * 0.45 + 34), 45, 85) : 60;
  const prevFails = sameClub ? prev.consecutiveMandatoryFails : 0;

  const board: BoardState = {
    clubOrgId: orgId,
    confidence: startConfidence,
    consecutiveMandatoryFails: prevFails,
    sacked: false,
    objectives: buildClubObjectives(orgId),
    derbyWins: 0,
    derbyLosses: 0,
    logs: [
      {
        dayLabel: `S${STATE.seasonNum} Start`,
        delta: 0,
        noteId: `Manajemen ${getS18ClubProfile(orgId).name} menetapkan target resmi Season ${STATE.seasonNum}.`,
        noteEn: `${getS18ClubProfile(orgId).name} Board set official Season ${STATE.seasonNum} objectives.`
      }
    ]
  };
  STATE.board = board;
  return board;
}

export function ensureBoardState(): BoardState {
  if (STATE.board) return STATE.board;
  return initBoardForClub(STATE.config.franchiseId || 'EVOS', false);
}

export function adjustBoardConfidence(delta: number, noteId: string, noteEn: string): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const b = ensureBoardState();
  const prev = b.confidence;
  b.confidence = clamp(Math.round(b.confidence + delta), 0, 100);
  b.logs.unshift({
    dayLabel: `S${STATE.seasonNum}, ${formatDate(STATE.seasonNum || 18, STATE.calDay)}`,
    delta,
    noteId,
    noteEn
  });
  if (b.logs.length > 35) b.logs.pop();

  if (b.confidence <= 25 && prev > 25) {
    const runs = currentRuns();
    sendLetter('board_warning', {
      category: 'BOARD',
      urgent: true,
      stop: true,
      facts: { lossStreak: runs.losses },
      slots: { kalahBeruntun: numberWord(runs.losses) },
      chips: [`Kepercayaan ${b.confidence}/100`, 'Kontrak diputus bila 10 atau kurang di akhir musim'],
      titleEn: `Board Warning: Your Job Is On The Line (${b.confidence}/100)!`,
      bodyEn: `${STATE.config.teamName} Board confidence fell to ${b.confidence}/100! If confidence hits ≤ 10 at end-of-season review, you will be SACKED. Turn results around immediately!`
    });
  }
}

export function refreshLiveBoardObjectives(userRank: number): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const b = ensureBoardState();
  const fin = ensureClubFinances();
  const orgId = b.clubOrgId;
  const targetRank = clubTarget(orgId).rank;

  const mand = b.objectives.find((o) => o.id === 'MANDATORY_RANK');
  if (mand && mand.status !== 'MET' && mand.status !== 'FAILED') {
    mand.status = userRank <= targetRank ? 'ON_TRACK' : 'AT_RISK';
  }
  const fObj = b.objectives.find((o) => o.id === 'FINANCE_HEALTH');
  if (fObj) {
    fObj.status = fin.balanceJt >= 0 ? 'ON_TRACK' : 'AT_RISK';
  }
  const rObj = b.objectives.find((o) => o.id === 'RIVALRY_PRIDE');
  if (rObj && (b.derbyWins > 0 || b.derbyLosses > 0)) {
    rObj.status = b.derbyWins >= b.derbyLosses ? 'ON_TRACK' : 'AT_RISK';
  }
  const yObj = b.objectives.find((o) => o.id === 'YOUTH_DEV');
  if (yObj) yObj.status = youthPlayed() ? 'ON_TRACK' : 'PENDING';
}

export function recordBoardMatchReaction(oppId: string, oppName: string, won: boolean, context: MatchContext, userRank: number, userStreak: number): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const b = ensureBoardState();
  const derby = context === 'REGULAR' || context === 'PLAYOFF' ? getDerbyInfo(STATE.config.franchiseId, oppId) : null;

  if (derby) {
    if (won) {
      b.derbyWins++;
      adjustBoardConfidence(
        10,
        `${derby.icon} MENANG ${derby.nameId}! Fans dan manajemen gembira (+10).`,
        `${derby.icon} WON ${derby.nameEn}! Fans & Board ecstatic (+10).`
      );
      sendLetter('board_derby_win', {
        category: 'BOARD',
        key: oppId,
        facts: { boardLow: b.confidence < 45 },
        slots: { lawan: oppName },
        chips: [`Kepercayaan ${b.confidence}/100`, '+10'],
        titleEn: `Board Delighted: Huge ${derby.nameEn} Victory!`,
        bodyEn: `Beating fierce rivals ${oppName} boosted club pride and lifted Board Confidence to ${b.confidence}/100!`
      });
    } else {
      b.derbyLosses++;
      adjustBoardConfidence(
        -9,
        `${derby.icon} KALAH ${derby.nameId} vs ${oppName} — tekanan publik meningkat (-9).`,
        `${derby.icon} LOST ${derby.nameEn} vs ${oppName} — fan backlash (-9).`
      );
      sendLetter('board_derby_loss', {
        category: 'BOARD',
        urgent: b.confidence <= 35,
        key: oppId,
        slots: { lawan: oppName },
        chips: [`Kepercayaan ${b.confidence}/100`, '−9'],
        titleEn: `Board Disappointed: ${derby.nameEn} Defeat`,
        bodyEn: `Losing to rivals ${oppName} drew heavy fan criticism. Board Confidence is now ${b.confidence}/100.`
      });
    }
    refreshLiveBoardObjectives(userRank);
    return;
  }

  if (context === 'REGULAR') {
    if (won) {
      const bonus = userStreak >= 4 ? 3 : 2;
      adjustBoardConfidence(bonus, `Kemenangan MPL vs ${oppName} (Peringkat #${userRank}).`, `MPL victory vs ${oppName} (Rank #${userRank}).`);
    } else {
      const pen = defeatPenalty(userRank, clubTarget(b.clubOrgId).rank);
      adjustBoardConfidence(pen, `Kekalahan MPL vs ${oppName} (Peringkat #${userRank}).`, `MPL defeat vs ${oppName} (Rank #${userRank}).`);
    }
  } else if (context === 'PLAYOFF') {
    adjustBoardConfidence(
      won ? 6 : -4,
      won ? `Menang seri Playoff vs ${oppName}!` : `Kalah seri Playoff vs ${oppName}.`,
      won ? `Won Playoff series vs ${oppName}!` : `Lost Playoff series vs ${oppName}.`
    );
  } else if (context === 'INTL') {
    adjustBoardConfidence(
      won ? 8 : -2,
      won ? `Kemenangan panggung Internasional vs ${oppName}!` : `Tumbang di panggung Internasional vs ${oppName}.`,
      won ? `International stage victory vs ${oppName}!` : `Defeated on International stage vs ${oppName}.`
    );
  }
  refreshLiveBoardObjectives(userRank);
}

export function recordTransferFeeInCareer(feeJt: number, summaryTxt: string): void {
  const mc = ensureManagerCareer();
  if (feeJt > mc.recordFeeJt) {
    mc.recordFeeJt = feeJt;
    mc.recordTransferTxt = summaryTxt;
  }
}

export function evaluateEndOfSeasonBoard(params: {
  regularRank: number;
  finalMplRank: number;
  wins: number;
  losses: number;
  isDomChamp: boolean;
  isWorldChamp: boolean;
  isPerfect: boolean;
  intlEventName: string;
  mvpName: string;
}): {
  mandatoryMet: boolean;
  wasSacked: boolean;
  verdictId: string;
  verdictEn: string;
} {
  const mc = ensureManagerCareer();
  const club = getS18ClubProfile(STATE.config.franchiseId);

  if (STATE.config.gameType !== 'CAREER_S18') {
    return {
      mandatoryMet: true,
      wasSacked: false,
      verdictId: 'Musim selesai!',
      verdictEn: 'Season completed!'
    };
  }

  const b = ensureBoardState();
  const fin = ensureClubFinances();
  const orgId = b.clubOrgId;
  const target = clubTarget(orgId);
  const mandatoryMet = params.regularRank <= target.rank || (target.playoffRank !== null && params.finalMplRank <= target.playoffRank);

  const mandObj = b.objectives.find((o) => o.id === 'MANDATORY_RANK');
  if (mandObj) mandObj.status = mandatoryMet ? 'MET' : 'FAILED';
  const finObj = b.objectives.find((o) => o.id === 'FINANCE_HEALTH');
  if (finObj) finObj.status = fin.balanceJt >= 0 ? 'MET' : 'FAILED';
  const rivObj = b.objectives.find((o) => o.id === 'RIVALRY_PRIDE');
  if (rivObj) rivObj.status = b.derbyWins >= b.derbyLosses ? 'MET' : 'FAILED';
  const youthObj = b.objectives.find((o) => o.id === 'YOUTH_DEV');
  if (youthObj) youthObj.status = youthPlayed() ? 'MET' : 'FAILED';

  // Trophy & financial bonuses
  if (params.isWorldChamp) {
    adjustBoardConfidence(22, `🌍 JUARA ${params.intlEventName}! Manajemen sangat bangga (+22)!`, `🌍 ${params.intlEventName} CHAMPION! Board thrilled (+22)!`);
  } else if (params.isDomChamp) {
    adjustBoardConfidence(16, `🏆 JUARA MPL ID S${STATE.seasonNum}! (+16)`, `🏆 MPL ID S${STATE.seasonNum} CHAMPION! (+16)`);
  }
  if (fin.balanceJt < 0) {
    adjustBoardConfidence(-8, `💸 Saldo kas klub defisit di akhir musim (-8).`, `💸 Club balance ended in deficit (-8).`);
  } else {
    adjustBoardConfidence(4, `💰 Keuangan klub sehat & surplus (+4).`, `💰 Healthy positive club finances (+4).`);
  }

  // No derby played (careers from before clubs without rivals got another goal): neither reward nor blame
  if (rivObj && b.derbyWins + b.derbyLosses > 0) {
    if (rivObj.status === 'MET') adjustBoardConfidence(SECONDARY_WEIGHT, `Target derby tercapai (+${SECONDARY_WEIGHT}).`, `Derby goal met (+${SECONDARY_WEIGHT}).`);
    else adjustBoardConfidence(-SECONDARY_WEIGHT, `Target derby gagal (-${SECONDARY_WEIGHT}).`, `Derby goal missed (-${SECONDARY_WEIGHT}).`);
  }
  if (youthObj) {
    if (youthObj.status === 'MET') adjustBoardConfidence(SECONDARY_WEIGHT, `Target pemain muda tercapai (+${SECONDARY_WEIGHT}).`, `Youth goal met (+${SECONDARY_WEIGHT}).`);
    else adjustBoardConfidence(-SECONDARY_WEIGHT, `Target pemain muda gagal (-${SECONDARY_WEIGHT}).`, `Youth goal missed (-${SECONDARY_WEIGHT}).`);
  }

  if (mandatoryMet) {
    b.consecutiveMandatoryFails = 0;
    adjustBoardConfidence(8, `✅ Target wajib musim tercapai (+8).`, `✅ Mandatory season objective met (+8).`);
  } else {
    b.consecutiveMandatoryFails++;
    adjustBoardConfidence(
      -18,
      `❌ Target wajib musim GAGAL (#${params.finalMplRank}, gagal beruntun: ${b.consecutiveMandatoryFails}x) (-18).`,
      `❌ Mandatory season goal FAILED (#${params.finalMplRank}, consecutive fails: ${b.consecutiveMandatoryFails}x) (-18).`
    );
  }

  const fails = b.consecutiveMandatoryFails;
  const sackedForFails = fails >= MAX_FAILS || (fails >= FAILS_WHEN_LOW && b.confidence < LOW_CONFIDENCE);
  const wasSacked = b.confidence <= SACK_CONFIDENCE || sackedForFails;
  if (wasSacked) {
    b.sacked = true;
    b.sackReasonId =
      sackedForFails
        ? `Gagal memenuhi target wajib manajemen ${fails} musim berturut-turut di ${club.name}.`
        : `Kepercayaan Board anjlok ke ${b.confidence}/100 setelah performa mengecewakan di Season ${STATE.seasonNum}.`;
    b.sackReasonEn =
      sackedForFails
        ? `Failed mandatory Board objectives for ${fails} consecutive seasons at ${club.name}.`
        : `Board confidence plummeted to ${b.confidence}/100 after a disappointing Season ${STATE.seasonNum}.`;

    sendLetter('board_sacked', {
      category: 'BOARD',
      urgent: true,
      slots: { tim: club.name },
      chips: [b.sackReasonId ?? '', 'Bursa lowongan pelatih terbuka'],
      titleEn: `SACKED: ${club.name} Terminated Your Contract!`,
      bodyEn: `${b.sackReasonEn} Your career is NOT over — enter the Manager Job Market to interview with another MPL ID franchise and rebuild your legacy!`
    });
  } else {
    sendLetter(mandatoryMet ? 'board_review_good' : 'board_review_bad', {
      category: 'BOARD',
      chips: [`Kepercayaan ${b.confidence}/100`, mandatoryMet ? 'Target wajib tercapai' : 'Target wajib gagal'],
      titleEn: `${club.short} End-of-Season Board Review: ${mandatoryMet ? 'Target Met!' : 'Warning!'}`,
      bodyEn: `Board Confidence: ${b.confidence}/100. ${mandatoryMet ? 'The Board backs your plans heading into the Off-Season Transfer Window!' : 'Mandatory objective failed this season — another failure risks sacking!'}`
    });
  }

  // Update Persistent Manager Career & Reputation
  mc.seasonsManaged++;
  mc.totalWins += params.wins;
  mc.totalLosses += params.losses;
  if (params.isDomChamp) mc.mplTitles++;
  if (params.isWorldChamp) mc.intlTitles++;
  if (STATE.preSeasonCup?.userOutcome === 'CHAMPION') mc.preSeasonTitles++;

  let repDelta = (params.wins - params.losses) * 0.8;
  if (params.isWorldChamp) repDelta += 14;
  else if (params.isDomChamp) repDelta += 10;
  else if (mandatoryMet) repDelta += 4;
  if (params.isPerfect) repDelta += 8;
  if (wasSacked) repDelta -= 12;
  mc.reputation = clamp(Math.round(mc.reputation + repDelta), 25, 100);

  mc.history.unshift({
    seasonNum: STATE.seasonNum || 18,
    clubName: club.name,
    clubShort: club.short,
    regularRecord: `${params.wins}-${params.losses}`,
    finalRank: params.finalMplRank,
    mplChampion: params.isDomChamp,
    intlChampion: params.isWorldChamp,
    intlEvent: params.intlEventName,
    mvpName: params.mvpName,
    wasSacked
  });

  const verdictId = wasSacked
    ? `🚨 DIPECAT (${b.confidence}/100): ${b.sackReasonId}`
    : mandatoryMet
      ? `✅ Board Puas (${b.confidence}/100) — Target Wajib Tercapai!`
      : `⚠️ Board Memberi Peringatan (${b.confidence}/100) — Gagal Target Wajib (${b.consecutiveMandatoryFails}/${MAX_FAILS})`;
  const verdictEn = wasSacked
    ? `🚨 SACKED (${b.confidence}/100): ${b.sackReasonEn}`
    : mandatoryMet
      ? `✅ Board Pleased (${b.confidence}/100) — Mandatory Target Met!`
      : `⚠️ Board Warning (${b.confidence}/100) — Mandatory Target Missed (${b.consecutiveMandatoryFails}/${MAX_FAILS})`;

  return { mandatoryMet, wasSacked, verdictId, verdictEn };
}

export function buildJobMarket(reason: 'SACKED' | 'RESIGNED', toSeason: number): JobMarketState {
  const mc = ensureManagerCareer();
  const formerOrgId = STATE.config.franchiseId;
  const formerClubName = STATE.config.teamName;
  const rep = mc.reputation;

  // Filter clubs willing to interview manager based on Reputation!
  const candidates = S18_CLUBS.filter((c) => c.orgId !== formerOrgId).filter((c) => {
    if (rep >= 75) return true; // Elite reputation: any club will interview you!
    if (rep >= 55) return c.tier >= 2 || c.prestige <= 89;
    return c.tier >= 2 || c.orgId === 'NAVI' || c.orgId === 'EVOS';
  });

  // Sort to offer a compelling spread (at least 3, up to 5 clubs)
  const sorted = [...candidates].sort((a, b) => Math.abs(a.prestige - rep) - Math.abs(b.prestige - rep));
  const selected = sorted.slice(0, Math.min(5, Math.max(3, sorted.length)));

  const offers: JobMarketOffer[] = selected.map((c) => {
    const roster = getClubRosterFromWorld(STATE.worldPlayers, c.orgId).slice(0, 5);
    const avgOvr = roster.length ? +(roster.reduce((s, p) => s + p.rating, 0) / roster.length).toFixed(1) : 77;
    return {
      clubOrgId: c.orgId,
      clubName: c.name,
      clubShort: c.short,
      color: c.color,
      tier: c.tier,
      prestige: c.prestige,
      budgetJt: c.budgetJt,
      avgRosterOvr: avgOvr,
      startersPreview: roster.map((p) => `${p.role}:${p.baseName}(${p.rating})`),
      expectationId: clubTarget(c.orgId).textId,
      expectationEn: clubTarget(c.orgId).textEn,
      pitchId:
        c.tier === 1
          ? `Manajemen ${c.short} mencari pelatih bermental juara untuk mengembalikan trofi MPL ID.`
          : c.tier === 2
            ? `${c.short} menawarkan proyek ambisius dengan ruang kreativitas taktik & target Playoff.`
            : `${c.short} mencari arsitek Moneyball untuk membangun skuad muda tanpa tekanan berlebihan.`,
      pitchEn:
        c.tier === 1
          ? `${c.short} Board seeks a championship-caliber coach to bring back the MPL ID crown.`
          : c.tier === 2
            ? `${c.short} offers an ambitious project with tactical freedom and Playoff ambitions.`
            : `${c.short} wants a Moneyball architect to develop youth with manageable pressure.`
    };
  });

  const jm: JobMarketState = {
    toSeason,
    reason,
    formerClubName,
    offers
  };
  STATE.jobMarket = jm;
  return jm;
}
