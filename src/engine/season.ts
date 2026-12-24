import type { ManagerProfile } from '../types';
import type {
  CalendarRound,
  Player,
  SeriesResult,
  Team,
  UserMatchInfo
} from '../types';
import { getLang, L, t } from '../core/i18n';
import { autoSaveCareer, newCareerId } from '../core/persistence';
import { clamp, hashSeed } from '../core/rng';
import {
  getTransferCandidates,
  requestRender,
  resetState,
  setTransferCandidates,
  STATE
} from '../core/state';
import { getCareer, saveCareer } from '../core/storage';
import {
  buildActiveWorldPlayers,
  buildCareerRivalsFromWorld,
  getClubRosterFromWorld
} from '../data/activeDatabase';
import { getS18ClubProfile } from '../data/clubs';
import { generateSeasonalPatch, getHeroById } from '../data/heroes';
import { buildRealS18Rivals, COACHES, INTL_TEAMS, ROLES, TEAM_SEASON_POOL } from '../data/rosters';
import { TRAIN_SESSIONS } from '../data/tactics';
import { closeModal, openModal, showMatchModal, showOffSeasonReportModal } from '../ui/modals';
import {
  executeDayTraining,
  fmtDay,
  getRoundForDay,
  getUserMatchOnDay,
  playedToday,
  getWeekOfDay,
  overnightRecovery
} from './calendar';
import { knockoutOn, type KnockoutToday } from './knockout';
import { formatDate, getSeasonCalendar, leagueWeek } from './seasonCalendar';
import { knockoutLabel, nextEvent, pendingScreen, registrationOpen, seasonOver } from './seasonFlow';
import {
  buildJobMarket,
  createDefaultManagerCareer,
  evaluateEndOfSeasonBoard,
  initBoardForClub,
  recordBoardMatchReaction
} from './boardEngine';
import {
  recordAllClubsSeasonHistory,
  recordClubMatchTracking
} from './clubInfoEngine';
import {
  appointUserToClub,
  BACKGROUND_INFO,
  getClubHeadCoach,
  postPendingCarouselNews,
  resetCoachCarousel,
  runEndOfSeasonCoachSackings,
  syncUserCoach
} from './coachCarousel';
import { getAiReadinessOffset, initAiClubsForSeason, recordAiSeriesResult, refreshAiTeamPowers } from './aiClubs';
import { ensureAiSquads, recordUserStance, resetAiSeasonState } from './aiWorld';
import { snapshotDevelopment } from './development';
import { addKnowledge, scoutMatchExposure } from './scouting';
import { runOffSeasonEvolution } from './evolution';
import {
  calcFinalMplRank,
  ensureClubFinances,
  initClubFinances,
  settleEndOfSeasonFinances,
  startNewSeasonFinances
} from './financeEngine';
import { registerSeriesFinishHandler, startMatchExperience } from './liveMatch';
import {
  adjustChemistry,
  calcInitialChemistry,
  checkBurnoutAfterMatch,
  evaluatePlayingTimePromises,
  pushInboxMessage
} from './lockerRoom';
import {
  commitPreSeasonUserMatch,
  generateSeasonAwards,
  getInternationalEventInfo,
  initMdlLeague,
  initPreSeasonCup,
  simMdlWeek,
  simPreSeasonCup
} from './mdlLeague';
import { validateRosterAddImportQuota, validateSwapImportQuota } from './ovr';
import {
  addMorale,
  addSharpness,
  buildSchedule,
  calcUserTeamStats,
  initPlayerDyn,
  MORALE_LOSS,
  MORALE_WIN,
  simulateSeries
} from './team';
import { onSeasonEnd, resetFutures, tickFutures } from './playerFuture';
import { tickSquadQuestions } from './squadQuestions';
import { settleDelegated } from './assistantDesk';
import { fillSquad, squadShort, todayTasks } from './todayTasks';
import { GAME_DAYS, settleEverybody, speedUpSettling } from './settling';
import { clearTransferList } from './transferList';
import { settleAddOns, processPayments } from './payments';
import { advanceOffSeasonDay, closeWindow, initOffSeasonWindow, openFirstWindow } from './transferEngine';
import { startSeasonStaff } from './staff';
import { sendLetter } from './inboxVoice';
import { nerfedSignature } from './pressRoom';
import { resetNarrative } from './narrative';
import { leagueHeadlines, onUserSeriesResult, settleMediaSeason } from './media';

export function createDefaultManagerProfile(): ManagerProfile {
  return {
    firstName: 'Manajer',
    lastName: 'Baru',
    nickname: '',
    age: 32,
    nationality: 'ID',
    background: 'ANALYST',
    philosophy: 'CHEM',
    avatar: 0,
    attrs: { ...BACKGROUND_INFO.ANALYST.base },
    createdSeason: 18
  };
}

const FIRST_WINDOW_DAYS = 5;

export function startCareerS18(orgId?: string, profile?: ManagerProfile): void {
  const chosenOrg = orgId || STATE.config.franchiseId || 'EVOS';
  const club = getS18ClubProfile(chosenOrg);
  const world = buildActiveWorldPlayers();
  const roster = getClubRosterFromWorld(world, club.orgId);
  const mgr: ManagerProfile = profile ? { ...profile, attrs: { ...profile.attrs } } : createDefaultManagerProfile();
  mgr.createdSeason = 18;

  // Nothing of a career played before may reach this one
  resetState();
  STATE.careerId = newCareerId();
  STATE.config.gameType = 'CAREER_S18';
  STATE.config.franchiseId = club.orgId;
  STATE.config.teamName = club.name;
  STATE.config.mode = 'OPEN';
  STATE.config.era = 'MODERN';
  STATE.seasonNum = 18;
  STATE.seed = `S18-${club.short}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  STATE.rng = hashSeed(STATE.seed);
  STATE.worldPlayers = world;
  STATE.lastOffSeasonReport = null;
  STATE.offSeason = null;
  STATE.jobMarket = null;
  STATE.managerCareer = createDefaultManagerCareer();
  STATE.managerCareer.reputation = BACKGROUND_INFO[mgr.background].rep;
  STATE.managerProfile = mgr;
  STATE.playerChats = {};
  STATE.inbox = [];
  STATE.promises = [];
  STATE.delegated = [];
  STATE.managerTrust = null;
  STATE.squadQuestions = [];
  STATE.rumourRecord = {};
  STATE.media = null;
  STATE.matchLog = [];
  resetNarrative();
  STATE.chatSelectedId = null;
  STATE.roster = roster.map((p) => initPlayerDyn(p));
  settleEverybody();
  // Real S18 coach assignments, then the user replaces this club's coach -> domino chain.
  resetCoachCarousel();
  syncUserCoach();
  appointUserToClub(club.orgId, null);
  STATE.stance = 'BALANCED';
  STATE.focusRole = 'GOLD';
  STATE.board = null;
  initClubFinances(club.orgId, 18);
  // The career starts in the last days of the transfer window
  launchSeason(getSeasonCalendar(18).rosterLock - (FIRST_WINDOW_DAYS - 1));
  clearTransferList();
  openFirstWindow();
  void autoSaveCareer();
  requestRender();
}

export function openManagerJobMarket(reason: 'SACKED' | 'RESIGNED' = 'SACKED'): void {
  if (STATE.config.gameType !== 'CAREER_S18') {
    STATE.screen = 'SETUP';
    requestRender();
    return;
  }
  const report = runOffSeasonEvolution();
  buildJobMarket(reason, report.toSeason);
  STATE.offSeason = null;
  STATE.screen = 'JOB_MARKET';
  void autoSaveCareer();
  requestRender();
}

export function acceptManagerJob(clubOrgId: string): void {
  const club = getS18ClubProfile(clubOrgId);
  // Retirements may have left the new club short: it fills its gaps before the manager arrives
  ensureAiSquads(club.orgId);
  const newRoster = getClubRosterFromWorld(STATE.worldPlayers, club.orgId);
  const formerOrgId = STATE.config.franchiseId;

  if (STATE.managerProfile) {
    syncUserCoach();
    appointUserToClub(club.orgId, formerOrgId);
  } else {
    STATE.coach = getClubHeadCoach(club.orgId) || COACHES[0];
  }

  STATE.config.franchiseId = club.orgId;
  STATE.config.teamName = club.name;
  STATE.roster = newRoster.map((p) => initPlayerDyn(p));
  clearTransferList();
  STATE.jobMarket = null;

  resetFutures();
  initClubFinances(club.orgId, STATE.seasonNum);
  initBoardForClub(club.orgId, false);
  initOffSeasonWindow(Math.max(18, STATE.seasonNum - 1), STATE.seasonNum);

  sendLetter('board_welcome', {
category: 'BOARD',
slots: { tim: club.name, target: club.expectationId.charAt(0).toLowerCase() + club.expectationId.slice(1) }, chips: [`Bursa ditutup ${formatDate(STATE.seasonNum, STATE.calDay + STATE.offSeason!.maxDays - 1, true)}`],
 titleEn: `Appointed Head Manager of ${club.name} (Season ${STATE.seasonNum})!`,
 bodyEn: `Welcome to ${club.name}! The Board handed you full Transfer Budget control until the window closes. Target: ${club.expectationEn}.`
});

  STATE.screen = 'SEASON';
  STATE.hubTab = 'OVERVIEW';
  void autoSaveCareer();
  requestRender();
}

export function enterOffSeasonWindow(): void {
  if (STATE.config.gameType !== 'CAREER_S18') {
    STATE.screen = 'SETUP';
    requestRender();
    return;
  }
  settleEndOfSeasonFinances(STATE.summary?.userRank ?? 5);
  const report = runOffSeasonEvolution();
  // Scouts flag the new wonderkids: they become noticeably better known (still estimates)
  report.wonderkids.forEach((w) => {
    const wp = STATE.worldPlayers.find((x) => x.baseName === w.name && x.orgName === w.clubName) ?? STATE.worldPlayers.find((x) => x.baseName === w.name);
    if (wp) addKnowledge(wp.id, 25);
  });
  initOffSeasonWindow(report.fromSeason, report.toSeason);
  STATE.screen = 'SEASON';
  STATE.hubTab = 'OVERVIEW';
  void autoSaveCareer();
  requestRender();
  showOffSeasonReportModal(report);
}

export function finishOffSeasonAndStartSeason(): void {
  closeWindow();
  if (STATE.config.gameType === 'CAREER_S18') {
    startNewSeasonFinances(STATE.seasonNum || 19);
  }
  launchSeason(STATE.calDay + 1);
}

export function continueToNextSeason(): void {
  if (STATE.config.gameType !== 'CAREER_S18') {
    STATE.screen = 'SETUP';
    requestRender();
    return;
  }
  settleEndOfSeasonFinances(STATE.summary?.userRank ?? 5);
  const report = runOffSeasonEvolution();
  startNewSeasonFinances(report.toSeason);
  STATE.offSeason = null;
  launchSeason(getSeasonCalendar(report.toSeason).rosterLock + 1);
  showOffSeasonReportModal(report);
}

/**
 * Set up a season and put the club on `startDay` (0 = pre-season Monday). A new career starts on
 * the roster deadline, later seasons the day after their transfer window.
 */
export function launchSeason(startDay = STATE.config.gameType === 'CAREER_S18' ? getSeasonCalendar(STATE.seasonNum || 18).rosterLock : 0): void {
  STATE.calDay = Math.min(0, startDay);
  STATE.playedDay = null;
  if (STATE.config.gameType === 'CAREER_S18') {
    // Living AI world: refill AI squads after retirements/expiries & reset per-season state
    ensureAiSquads();
    resetAiSeasonState();
  }
  snapshotDevelopment();
  startSeasonStaff();
  const rivals =
    STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0
      ? buildCareerRivalsFromWorld(STATE.worldPlayers, STATE.config.franchiseId, STATE.seasonNum || 18)
      : buildRealS18Rivals(STATE.config.franchiseId);
  if (STATE.config.gameType === 'CAREER_S18') {
    syncUserCoach();
    // Rival power (incl. coach bonus) is set by initAiClubsForSeason below.
  }
  STATE.roster.forEach((p) => initPlayerDyn(p));
  const uStats = calcUserTeamStats();
  const userTeam: Team = {
    id: 'USER',
    name: STATE.config.teamName || 'My MPL ID Squad',
    short: (STATE.config.franchiseId || 'YOU').slice(0, 4).toUpperCase(),
    color: '#00e5ff',
    isUser: true,
    power: uStats.total,
    style: STATE.stance,
    wins: 0,
    losses: 0,
    gameW: 0,
    gameL: 0,
    streak: 0
  };
  STATE.teams = [userTeam, ...rivals];
  STATE.schedule = buildSchedule(STATE.teams, STATE.seasonNum || 18);
  STATE.week = 1;
  STATE.transferUsed = false;
  // AI clubs get the same club dynamics & power formula as the user (engine/aiClubs.ts)
  initAiClubsForSeason(STATE.teams);
  STATE.calView = getWeekOfDay(STATE.calDay);
  STATE.hubTab = 'OVERVIEW';
  STATE.training = {};
  STATE.dayLog = {};
  STATE.scout = 0;
  STATE.fam = { early: 45, mid: 45, late: 45, obj: 45 };
  STATE.match = null;
  STATE.summary = null;
  STATE.playoffs = null;
  STATE.intl = null;
  const patch = generateSeasonalPatch(STATE.seasonNum || 18, STATE.seed || `S${STATE.seasonNum || 18}`);
  STATE.currentPatch = patch;
  STATE.teamChemistry = calcInitialChemistry(STATE.roster);
  // Letters from the window that just closed still matter
  STATE.inbox = (STATE.inbox || []).filter((m) => m.day < 0 && m.id.startsWith(`MSG_${STATE.seasonNum}_`));
  STATE.inboxFilter = 'ALL';
  STATE.leagueSubTab = 'MPL';
  if (STATE.config.gameType === 'CAREER_S18') {
    const curOrg = STATE.config.franchiseId || 'EVOS';
    const isContinuingClub = Boolean(STATE.board && STATE.board.clubOrgId === curOrg && STATE.managerCareer.seasonsManaged > 0);
    initBoardForClub(curOrg, isContinuingClub);
  }
  if (STATE.config.gameType === 'CAREER_S18') postPendingCarouselNews();
  const buffNames = patch.buffedIds.slice(0, 4).map((id) => getHeroById(id)?.name || id).join(', ');
  const nerfNames = patch.nerfedIds.slice(0, 4).map((id) => getHeroById(id)?.name || id).join(', ');
  const nerfHit = nerfedSignature();
  initPreSeasonCup(STATE.seasonNum || 18);
  initMdlLeague(STATE.seasonNum || 18);
  sendLetter('patch', {
category: 'PATCH',
facts: { nerfed: Boolean(nerfHit) }, slots: { versi: patch.version, namaPatch: patch.titleId, ringkas: patch.summaryId, heroNerf: nerfHit?.hero ?? '', pemilikHero: nerfHit?.owner ?? '' }, details: [`Diperkuat: ${patch.buffedIds.map((id) => getHeroById(id)?.name || id).join(', ')}`, `Dilemahkan: ${patch.nerfedIds.map((id) => getHeroById(id)?.name || id).join(', ')}`],
 titleEn: `${patch.version} Patch Notes: ${patch.titleEn}`,
 bodyEn: `${patch.summaryEn} Buffed: ${patch.buffedIds.map((id) => getHeroById(id)?.name || id).join(', ')}. Nerfed: ${patch.nerfedIds.map((id) => getHeroById(id)?.name || id).join(', ')}.`
});
  sendLetter('cup_start', {
category: 'COMPETITION',
chips: ['Chemistry dan morale bertambah'],
 titleEn: `Pre-Season Invitational Cup & Parallel MDL Begin!`,
 bodyEn: `Use Week 0 Pre-Season to play the Pre-Season Cup (Live or Quick Sim) to build Team Chemistry before MPL ID Week 1. Parallel MDL Indonesia (16 teams) will also run every week for wonderkid scouting!`
});
  STATE.logs = [
    {
      type: 'coach',
      text: L(
        `🧪 ${patch.version} — ${patch.titleId}: Buff (${buffNames}) | Nerf (${nerfNames})`,
        `🧪 ${patch.version} — ${patch.titleEn}: Buffed (${buffNames}) | Nerfed (${nerfNames})`
      )
    },
    {
      type: 'info',
      text: L(
        `Pramusim Season ${STATE.seasonNum} dimulai ${fmtDay(0, true)}. Musim reguler dibuka ${fmtDay(getSeasonCalendar(STATE.seasonNum || 18).regularStart, true)}.`,
        `Season ${STATE.seasonNum} pre-season starts ${fmtDay(0, true)}. The regular season opens ${fmtDay(getSeasonCalendar(STATE.seasonNum || 18).regularStart, true)}.`
      )
    },
    {
      type: 'info',
      text:
        getLang() === 'id'
          ? `MPL ID Season ${STATE.seasonNum} dimulai! ${STATE.config.gameType === 'CAREER_S18' ? 'Mode Career Real Roster' : `Seed: ${STATE.seed}`} | Lawan: 8 Franchise MPL ID!`
          : `MPL ID Season ${STATE.seasonNum} live! ${STATE.config.gameType === 'CAREER_S18' ? 'Real Roster Career Mode' : `Seed: ${STATE.seed}`} | Facing 8 MPL ID Franchises!`
    }
  ];
  STATE.screen = 'SEASON';
  void autoSaveCareer();
  requestRender();
}

export function getSortedStandings(): Team[] {
  return [...STATE.teams].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const diffB = b.gameW - b.gameL;
    const diffA = a.gameW - a.gameL;
    if (diffB !== diffA) return diffB - diffA;
    return b.gameW - a.gameW;
  });
}

export function swapStarterWithSub(starterIdx: number, subIdx = 5): void {
  if (!STATE.roster[subIdx]) return;
  if (STATE.config.gameType === 'CAREER_S18') {
    const check = validateSwapImportQuota(STATE.roster, starterIdx, subIdx);
    if (!check.ok) {
      if (typeof alert !== 'undefined') alert(check.reason);
      return;
    }
  }
  const temp = STATE.roster[starterIdx];
  STATE.roster[starterIdx] = STATE.roster[subIdx];
  STATE.roster[subIdx] = temp;
  requestRender();
}

export function promoteFromAcademy(playerId: string): void {
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  const isRegSeasonLocked = STATE.screen === 'SEASON' && !registrationOpen();
  const fin = STATE.config.gameType === 'CAREER_S18' ? ensureClubFinances() : null;
  if (isRegSeasonLocked && fin && fin.academyCallUpsUsed >= 2) {
    if (typeof alert !== 'undefined') {
      alert(L('Jatah promosi akademi musim ini sudah habis (maksimal dua).', 'MDL Academy call-up limit reached during Regular Season (max 2 call-ups/season)!'));
    }
    return;
  }
  if (STATE.roster.length >= 8) {
    if (typeof alert !== 'undefined') {
      alert(L('Roster tim utama penuh (maks 8 pemain). Turunkan 1 pemain cadangan ke Academy dulu.', 'First team roster full (max 8 players). Send a sub to Academy first.'));
    }
    return;
  }
  const check = validateRosterAddImportQuota(STATE.roster, p, null);
  if (!check.ok) {
    if (typeof alert !== 'undefined') alert(check.reason);
    return;
  }
  if (isRegSeasonLocked && fin) fin.academyCallUpsUsed++;
  p.clubId = STATE.config.franchiseId;
  p.orgId = STATE.config.franchiseId;
  p.orgName = STATE.config.teamName;
  p.orgShort = STATE.config.franchiseId;
  p.tier = 'MPL';
  if (p.contract) {
    p.contract.squadRole = 'SUB';
    p.contract.seasonsLeft = Math.max(1, p.contract.seasonsLeft);
  }
  initPlayerDyn(p);
  STATE.roster.push(p);
  adjustChemistry(-2);
  STATE.logs.unshift({
    type: 'info',
    text: L(`${p.baseName} (${p.role}, OVR ${p.rating}) naik dari akademi ke tim utama.`, `⬆️ Academy Promotion: ${p.baseName} (${p.role}, OVR ${p.rating}) promoted to First Team!`)
  });
  void autoSaveCareer();
  requestRender();
}

export function demoteToAcademy(rosterIdx: number): void {
  if (rosterIdx < 5 || STATE.roster.length <= 5) {
    if (typeof alert !== 'undefined') {
      alert(L('Minimal 5 starter harus tetap ada di tim utama.', 'At least 5 starters must remain on the first team.'));
    }
    return;
  }
  const p = STATE.roster[rosterIdx];
  if (!p) return;
  const club = getS18ClubProfile(STATE.config.franchiseId);
  STATE.roster.splice(rosterIdx, 1);
  p.clubId = club.academyId;
  p.orgId = club.academyId;
  p.orgName = club.academyName;
  p.tier = 'MDL';
  if (p.contract) p.contract.squadRole = 'ACADEMY';
  STATE.logs.unshift({
    type: 'info',
    text: L(`⬇️ ${p.baseName} diturunkan ke ${club.academyName} untuk jam terbang MDL.`, `⬇️ ${p.baseName} assigned to ${club.academyName} for MDL playing time.`)
  });
  void autoSaveCareer();
  requestRender();
}

export function signWorldPlayer(playerId: string): void {
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  if (STATE.roster.some((r) => r && r.id === p.id)) return;
  // Rule 02 Sec 2: Strictly Off-Season Only during Regular Season (except emergency FA if roster < 5!)
  if (STATE.screen === 'SEASON' && !registrationOpen()) {
    const isEmergency = STATE.roster.length < 5 && p.tier === 'LFT';
    if (!isEmergency) {
      if (typeof alert !== 'undefined') {
        alert(
          L(
            'Bursa transfer sudah ditutup. Promosikan pemain akademi (maksimal 2 per musim) atau tunggu bursa berikutnya setelah musim berakhir.',
            'The transfer window is closed. Call up academy players (max 2 per season) or wait for the next window after the season.'
          )
        );
      }
      return;
    }
  }
  if (p.tier !== 'LFT' && !p.transferListed) {
    if (typeof alert !== 'undefined') {
      alert(L('Pemain ini masih terikat kontrak aktif dengan klub lain. Kamu bisa merekrut pemain Free Agent (LFT) atau Transfer-Listed.', 'This player is under active contract elsewhere. You can sign Free Agents (LFT) or Transfer-Listed players.'));
    }
    return;
  }
  if (p.tier === 'LFT' && !STATE.offSeason && p.movedFor === STATE.seasonNum) {
    if (typeof alert !== 'undefined') alert(L(`${p.baseName} baru saja meninggalkan klub ini dan tidak mau kembali musim ini.`, `${p.baseName} has just left this club and will not return this season.`));
    return;
  }
  if (STATE.roster.length >= 8) {
    if (typeof alert !== 'undefined') {
      alert(L('Slot roster utama penuh (maks 8 pemain). Turunkan 1 cadangan ke Academy dulu.', 'First team roster full (max 8 players). Demote a sub to Academy first.'));
    }
    return;
  }
  const check = validateRosterAddImportQuota(STATE.roster, p, null);
  if (!check.ok) {
    if (typeof alert !== 'undefined') alert(check.reason);
    return;
  }
  p.clubId = STATE.config.franchiseId;
  p.orgId = STATE.config.franchiseId;
  p.orgName = STATE.config.teamName;
  p.orgShort = STATE.config.franchiseId;
  p.tier = 'MPL';
  p.transferListed = false;
  if (p.contract) {
    p.contract.squadRole = 'SUB';
    p.contract.seasonsLeft = 2;
  }
  initPlayerDyn(p);
  STATE.roster.push(p);
  adjustChemistry(-6);
  STATE.logs.unshift({
    type: 'coach',
    text: L(`${p.baseName} (${p.role}, OVR ${p.rating}, ${p.nationality}) resmi bergabung dengan ${STATE.config.teamName}.`, `✍️ Official Signing: ${p.baseName} (${p.role}, OVR ${p.rating}, ${p.nationality}) joins ${STATE.config.teamName}!`)
  });
  closeModal();
  void autoSaveCareer();
  requestRender();
}

export function simRoundMatches(r: CalendarRound, userRes: SeriesResult | null): void {
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  const userTeam = teamMap['USER'];
  userTeam.power = calcUserTeamStats().total;
  userTeam.style = STATE.stance;
  refreshAiTeamPowers(STATE.teams);
  let userInRound = false;

  r.matches.forEach(([idA, idB]) => {
    const a = teamMap[idA];
    const b = teamMap[idB];
    const isU = a.isUser || b.isUser;
    const res = isU ? userRes : simulateSeries(a, b, 3, 'REGULAR');
    if (!res) return;
    a.gameW += res.scoreA;
    a.gameL += res.scoreB;
    b.gameW += res.scoreB;
    b.gameL += res.scoreA;
    if (res.winner.id === a.id) {
      a.wins++;
      a.streak++;
      b.losses++;
      b.streak = 0;
    } else {
      b.wins++;
      b.streak++;
      a.losses++;
      a.streak = 0;
    }
    recordClubMatchTracking(a, b, res.scoreA, res.scoreB, res.winner.id);
    const gamesPlayed = res.scoreA + res.scoreB;
    recordAiSeriesResult(a, res.winner.id === a.id, gamesPlayed);
    recordAiSeriesResult(b, res.winner.id === b.id, gamesPlayed);
    if (isU) {
      userInRound = true;
      recordUserStance();
      scoutMatchExposure(a.isUser ? b : a);
      // Media: fans, board drift, headlines and the post-match press conference
      onUserSeriesResult(a.isUser ? b : a, res.winner.isUser, a.isUser ? res.scoreA : res.scoreB, a.isUser ? res.scoreB : res.scoreA, 'REGULAR');
      const opp = a.isUser ? b : a;
      const won = res.winner.isUser;
      const uScore = a.isUser ? res.scoreA : res.scoreB;
      const oScore = a.isUser ? res.scoreB : res.scoreA;
      const games = res.games;
      STATE.dayLog[STATE.calDay] = { kind: 'match', won, txt: `${won ? 'W' : 'L'} ${uScore}-${oScore}` };
      STATE.logs.unshift({
        type: won ? 'win' : 'loss',
        text: `W${r.w}, ${fmtDay(STATE.calDay)}: ${won ? 'WIN' : 'LOSS'} ${uScore}-${oScore} vs ${opp.name} (${games.map((g) => `${g.killsA}-${g.killsB}`).join(', ')})`
      });
      games.forEach((g) => {
        if (g.triggers.length) {
          STATE.logs.unshift({ type: 'coach', text: `⚡ ${t('coachTrigger')} (G${g.g}): ${g.triggers.join(' | ')}` });
        }
      });
      const curRank = getSortedStandings().findIndex((x) => x.isUser) + 1;
      recordBoardMatchReaction(opp.id, opp.name, won, 'REGULAR', curRank, userTeam.streak);
    }
  });
  leagueHeadlines();
  if (!userInRound) {
    STATE.logs.unshift({
      type: 'info',
      text: `W${r.w}, ${fmtDay(STATE.calDay)}: ${L('tim kamu tidak bertanding, latihan tetap berjalan.', 'no match for your team, training continues.')}`
    });
  }
}

export function openPreMatchForRegular(um: UserMatchInfo | null): void {
  if (!um) return;
  executeDayTraining(STATE.calDay, true);
  refreshAiTeamPowers(STATE.teams);
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  startMatchExperience({
    context: 'REGULAR',
    label: um.label,
    bestOf: 3,
    uTeam: teamMap['USER'],
    opp: um.opp,
    isA: um.isA,
    onFinish: { type: 'REGULAR', roundObj: um.roundObj }
  });
}

/** Move to the next date and start whatever it brings. */
function nextDay(): void {
  settleDelegated();
  STATE.playedDay = null;
  STATE.calDay++;
  processPayments();
  tickFutures();
  tickSquadQuestions();
  const season = STATE.seasonNum || 18;
  const cal = getSeasonCalendar(season);
  if (STATE.calDay === 7 && STATE.preSeasonCup && STATE.preSeasonCup.status !== 'COMPLETED') simPreSeasonCup(true);
  const calWeek = getWeekOfDay(STATE.calDay);
  if (calWeek >= 1 && calWeek <= 8 && STATE.calDay % 7 === 0) simMdlWeek(calWeek);
  STATE.week = clamp(leagueWeek(season, STATE.calDay), 1, 9);
  STATE.calView = calWeek;
  if (!STATE.playoffs && STATE.calDay > cal.regularEnd) initPlayoffs();
  const po = STATE.playoffs;
  if (po && po.round >= 6 && !STATE.intl && (po.champion?.isUser || po.runnerUp?.isUser)) initInternational();
}

/** One day of the transfer window. The day after its last one starts the season. */
function advanceWindow(silent: boolean): boolean {
  settleDelegated();
  const os = STATE.offSeason!;
  if (os.day < os.maxDays) advanceOffSeasonDay(true);
  else if (os.seasonReady) {
    closeWindow();
    refreshRivals();
    nextDay();
  } else {
    finishOffSeasonAndStartSeason();
    processPayments();
    return true;
  }
  STATE.calView = getWeekOfDay(STATE.calDay);
  if (!silent) {
    void autoSaveCareer();
    requestRender();
  }
  return true;
}

/** Players changed clubs after the league was set up: give every rival its current squad. */
function refreshRivals(): void {
  ensureAiSquads();
  const fresh = new Map(buildCareerRivalsFromWorld(STATE.worldPlayers, STATE.config.franchiseId, STATE.seasonNum || 18).map((x) => [x.id, x]));
  STATE.teams.forEach((x) => Object.assign(x, fresh.get(x.id)));
  initAiClubsForSeason(STATE.teams);
}

/**
 * One day on the calendar. Stops (returns false) when the date needs the manager: his own match,
 * or a season that is over.
 */
export function advanceDay(silent = false): boolean {
  if (STATE.screen !== 'SEASON' || pendingScreen() || seasonOver()) return false;
  if (STATE.offSeason) return advanceWindow(silent);
  if (playedToday()) {
    endMatchDay();
    if (!silent) {
      void autoSaveCareer();
      requestRender();
    }
    return true;
  }
  const um = getUserMatchOnDay(STATE.calDay);
  const ko = knockoutOn(STATE.calDay);
  if (um || ko?.user) {
    if (!silent) openTodayMatch();
    return false;
  }
  if (STATE.calDay < 0) {
    // Between the roster lock and pre-season the team is on holiday
    overnightRecovery();
  } else {
    const r = getRoundForDay(STATE.calDay);
    const [am, pm] = executeDayTraining(STATE.calDay, false);
    if (r) simRoundMatches(r, null);
    if (ko) settleKnockoutRound(ko, null);
    if (r || ko) STATE.dayLog[STATE.calDay] = { ...STATE.dayLog[STATE.calDay], kind: 'bye', txt: '' };
    else if (!silent) {
      STATE.logs.unshift({
        type: 'info',
        text: `${fmtDay(STATE.calDay)}: ${L(TRAIN_SESSIONS[am].idName, TRAIN_SESSIONS[am].enName)}, ${L(TRAIN_SESSIONS[pm].idName, TRAIN_SESSIONS[pm].enName)}`
      });
    }
  }
  nextDay();
  if (!silent) {
    void autoSaveCareer();
    requestRender();
  }
  return true;
}

/** The evening after our series: recovery, then the next date. */
function endMatchDay(): void {
  overnightRecovery();
  nextDay();
}

/** Open the pre-match of today's league or knockout series. */
export function openTodayMatch(): void {
  if (playedToday()) return;
  // Safety net: the screens ask first (ui/continueFlow.ts)
  if (squadShort()) fillSquad();
  const um = getUserMatchOnDay(STATE.calDay);
  if (um) {
    openPreMatchForRegular(um);
    return;
  }
  const ko = knockoutOn(STATE.calDay);
  if (!ko?.user) return;
  const sp = ko.user;
  const isA = sp.a.isUser;
  refreshAiTeamPowers(STATE.teams);
  startMatchExperience({
    context: ko.stage === 'intl' ? 'INTL' : 'PLAYOFF',
    label: `${knockoutLabel(sp, ko.stage)} (Bo${sp.bo})`,
    bestOf: sp.bo,
    uTeam: isA ? sp.a : sp.b,
    opp: isA ? sp.b : sp.a,
    isA,
    onFinish:
      'key' in sp
        ? { type: 'PLAYOFF', key: sp.key, a: sp.a, b: sp.b, round: STATE.playoffs!.round }
        : { type: 'INTL', arr: sp.arr, idx: sp.idx, a: sp.a, b: sp.b, round: STATE.intl!.round }
  });
}

/** Play the days up to the next date that matters (match, knockout round, new phase, urgent letter). */
export function skipToNextEvent(): void {
  const target = nextEvent();
  if (STATE.screen !== 'SEASON' || !target) return;
  const seen = new Set((STATE.inbox || []).map((m) => m.id));
  while (STATE.calDay < target.day && !todayTasks().length && advanceDay(true)) {
    if ((STATE.inbox || []).some((m) => m.urgent && !m.read && !seen.has(m.id))) break;
  }
  void autoSaveCareer();
  requestRender();
}

/** What a simulated series does to the squad, as the live match would. */
function applyQuickSimLoad(gCount: number, userWon: boolean): void {
  STATE.roster.forEach((p, i) => {
    if (!p) return;
    initPlayerDyn(p);
    if (i < 5) {
      p.stamina = clamp((p.stamina ?? 92) - gCount * 7, 25, 100);
      p.sharpness = addSharpness(p.sharpness ?? 62, gCount * 3);
      p.morale = addMorale(p.morale ?? 74, userWon ? MORALE_WIN : MORALE_LOSS);
      p.gamesPlayed = (p.gamesPlayed ?? 0) + gCount;
      speedUpSettling(p, gCount * GAME_DAYS);
      p.fatigue = 100 - p.stamina;
    } else {
      p.stamina = clamp((p.stamina ?? 92) + 8, 25, 100);
      p.fatigue = 100 - p.stamina;
    }
  });
  checkBurnoutAfterMatch(STATE.roster.slice(0, 5));
  adjustChemistry(userWon ? 2 : 1);
  evaluatePlayingTimePromises();
  STATE.scout = Math.max(0, Math.round(STATE.scout * 0.25));
}

/** Simulate today's series. The day goes on afterwards, except in a silent run of many days. */
export function quickSimMatchToday(silent = false): void {
  if (playedToday()) return;
  if (squadShort()) fillSquad();
  const um = getUserMatchOnDay(STATE.calDay);
  if (!um) {
    quickSimKnockoutToday(silent);
    return;
  }
  executeDayTraining(STATE.calDay, true);
  refreshAiTeamPowers(STATE.teams);
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  const a = teamMap[um.pair[0]];
  const b = teamMap[um.pair[1]];
  const res = simulateSeries(a, b, 3, 'REGULAR');
  const userWon = res.winner.isUser;
  const gCount = res.games.length;
  applyQuickSimLoad(gCount, userWon);
  simRoundMatches(um.roundObj, res);
  STATE.playedDay = STATE.calDay;
  if (silent) endMatchDay();
  else {
    void autoSaveCareer();
    requestRender();
    const uScore = um.isA ? res.scoreA : res.scoreB;
    const oScore = um.isA ? res.scoreB : res.scoreA;
    showMatchModal(um.label, [{ opp: um.opp, won: userWon, uScore, oScore, games: res.games }]);
  }
}

function quickSimKnockoutToday(silent: boolean): void {
  const ko = knockoutOn(STATE.calDay);
  const sp = ko?.user;
  if (!ko || !sp) return;
  refreshAiTeamPowers(STATE.teams);
  const res = simulateSeries(sp.a, sp.b, sp.bo, ko.stage === 'intl' ? 'INTL' : 'PLAYOFF');
  applyQuickSimLoad(res.games.length, res.winner.isUser);
  const label = knockoutLabel(sp, ko.stage);
  settleKnockoutRound(ko, res);
  STATE.playedDay = STATE.calDay;
  if (silent) {
    endMatchDay();
    return;
  }
  STATE.hubTab = 'KNOCKOUT';
  void autoSaveCareer();
  requestRender();
  const isA = sp.a.isUser;
  showMatchModal(label, [
    { opp: isA ? sp.b : sp.a, won: res.winner.isUser, uScore: isA ? res.scoreA : res.scoreB, oScore: isA ? res.scoreB : res.scoreA, games: res.games }
  ]);
}

/** Simulate to the middle of the regular season, then to its end. */
export function quickSimRegular(): void {
  const { matchDays, regularEnd } = getSeasonCalendar(STATE.seasonNum || 18);
  const half = matchDays[4][0] - 4;
  const targetDay = STATE.calDay < half ? half : regularEnd + 1;
  let guard = 0;
  // Nobody watches these days: the assistant meets the press
  while (STATE.calDay < targetDay && !todayTasks().some((x) => x.kind !== 'PRESS') && guard++ < 120) {
    if (getUserMatchOnDay(STATE.calDay) && !playedToday()) quickSimMatchToday(true);
    else if (!advanceDay(true)) break;
  }
  void autoSaveCareer();
  requestRender();
}

export function openTransferMarket(): void {
  if (STATE.transferUsed) return;
  const ownedCanons = new Set(STATE.roster.filter((p): p is Player => p !== null).map((x) => x.canon));
  const candidates: Player[] = [];
  const allPlayers =
    STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0
      ? STATE.worldPlayers.filter(
          (p) => !ownedCanons.has(p.canon) && (p.tier === 'LFT' || p.transferListed || (p.tier === 'MDL' && p.rating >= 74))
        )
      : TEAM_SEASON_POOL
          .filter((ts) => STATE.config.era === 'ALL' || ts.season >= 6)
          .flatMap((ts) => ts.players)
          .filter((p) => !ownedCanons.has(p.canon) && p.rating >= 85);

  for (let i = 0; i < 3 && allPlayers.length > 0; i++) {
    const idx = Math.floor(STATE.rng() * allPlayers.length);
    const chosen = allPlayers.splice(idx, 1)[0];
    candidates.push(chosen);
    for (let j = allPlayers.length - 1; j >= 0; j--) {
      if (allPlayers[j].canon === chosen.canon) allPlayers.splice(j, 1);
    }
  }

  const html = `
    <h2 style="color:var(--gold);margin-bottom:6px">🔄 ${t('transferTitle')}</h2>
    <p class="muted mb-10">${t('transferDesc')}</p>
    <div class="mb-10">
      <label class="muted">${t('replaceSlot')}</label>
      <select id="transferSlotSelect" style="margin-left:8px">
        ${STATE.roster.map((p, i) => `<option value="${i}">${i < 5 ? ROLES[i] : 'SUB'} — ${p?.name ?? ''} (OVR ${p?.rating ?? 0})</option>`).join('')}
      </select>
    </div>
    <div class="grid-3">
      ${candidates.map((p, idx) => `
        <div class="player-card" onclick="confirmTransfer(${idx})">
          <span class="role-tag">${p.role}</span>
          <div class="p-name">${p.name}</div>
          <div class="p-meta">${p.orgName} • OVR <b style="color:var(--cyan)">${p.rating}</b></div>
          <div class="p-badges">
            <span class="tag purple">${p.trait}</span>
            <span class="tag green">${p.style}</span>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="mt-12 flex-between">
      <button class="btn-sm" onclick="closeModal()">${t('skipTransfer')}</button>
    </div>
  `;
  setTransferCandidates(candidates);
  openModal(html);
}

export function confirmTransfer(idx: number): void {
  const sel = document.getElementById('transferSlotSelect') as HTMLSelectElement | null;
  const slot = sel ? parseInt(sel.value, 10) : 0;
  const list = getTransferCandidates();
  const chosen = list[idx];
  if (!chosen) return;
  if (STATE.config.gameType === 'CAREER_S18') {
    const check = validateRosterAddImportQuota(STATE.roster, chosen, slot);
    if (!check.ok) {
      if (typeof alert !== 'undefined') alert(check.reason);
      return;
    }
  }
  const newP = initPlayerDyn({ ...chosen, paidCost: 0 })!;
  newP.clubId = STATE.config.franchiseId;
  newP.orgId = STATE.config.franchiseId;
  newP.tier = 'MPL';
  newP.transferListed = false;
  const oldP = STATE.roster[slot];
  if (oldP && STATE.config.gameType === 'CAREER_S18') {
    oldP.clubId = 'LFT';
    oldP.tier = 'LFT';
    oldP.orgName = 'Free Agent (LFT)';
  }
  STATE.roster[slot] = newP;
  STATE.transferUsed = true;
  adjustChemistry(-7);
  STATE.logs.unshift({
    type: 'info',
    text: `🔄 Transfer: ${newP.name} (${newP.orgShort}, OVR ${newP.rating}) IN ↔ ${oldP?.name ?? ''} OUT`
  });
  closeModal();
  void autoSaveCareer();
  requestRender();
}

export function initPlayoffs(): void {
  // The academy league is complete by the end of the regular season
  for (let mw = 1; mw <= 8; mw++) simMdlWeek(mw);
  refreshAiTeamPowers(STATE.teams);
  const top6 = getSortedStandings().slice(0, 6);
  STATE.playoffs = {
    seeds: top6,
    round: 1,
    p1: null,
    p2: null,
    ub1: null,
    ub2: null,
    ubf: null,
    lbs: null,
    lbf: null,
    gf: null,
    champion: null,
    runnerUp: null
  };
}

/**
 * Play every series of a knockout round. `userRes` is the user's own series when he is in it;
 * the bracket moves on once the whole round is known.
 */
function settleKnockoutRound(ko: KnockoutToday, userRes: SeriesResult | null): void {
  const context = ko.stage === 'intl' ? 'INTL' : 'PLAYOFF';
  refreshAiTeamPowers(STATE.teams);
  ko.specs.forEach((sp) => {
    const res = sp === ko.user && userRes ? userRes : simulateSeries(sp.a, sp.b, sp.bo, context);
    const entry = { a: sp.a, b: sp.b, ...res };
    if ('key' in sp) STATE.playoffs![sp.key] = entry;
    else if (sp.arr === 'gf') STATE.intl!.gf = entry;
    else STATE.intl![sp.arr][sp.idx] = entry;
    recordClubMatchTracking(sp.a, sp.b, res.scoreA, res.scoreB, res.winner.id);
    if (sp === ko.user) {
      const isA = sp.a.isUser;
      const opp = isA ? sp.b : sp.a;
      const won = res.winner.isUser;
      const uScore = isA ? res.scoreA : res.scoreB;
      const oScore = isA ? res.scoreB : res.scoreA;
      recordBoardMatchReaction(opp.id, opp.name, won, context, 1, 1);
      onUserSeriesResult(opp, won, uScore, oScore, context);
      STATE.dayLog[STATE.calDay] = { kind: 'match', won, txt: `${won ? 'W' : 'L'} ${uScore}-${oScore}` };
    }
    STATE.logs.unshift({
      type: sp === ko.user ? (res.winner.isUser ? 'win' : 'loss') : 'info',
      text: `${knockoutLabel(sp, ko.stage)}, ${fmtDay(STATE.calDay)}: ${sp.a.name} ${res.scoreA}-${res.scoreB} ${sp.b.name}`
    });
  });
  if (ko.stage === 'intl') {
    const it = STATE.intl!;
    if (it.gf) it.champion = it.gf.winner;
    it.round++;
  } else {
    const po = STATE.playoffs!;
    if (po.gf) {
      po.champion = po.gf.winner;
      po.runnerUp = po.gf.loser;
    }
    po.round++;
  }
  // Knockout rounds are played on consecutive days: the staff keeps the squad fresh in between
  STATE.roster.forEach((p) => {
    if (p) {
      initPlayerDyn(p);
      p.stamina = clamp((p.stamina ?? 92) + 18, 20, 100);
    }
  });
}

export function initInternational(): void {
  const po = STATE.playoffs;
  if (!po || !po.champion || !po.runnerUp) return;
  refreshAiTeamPowers(STATE.teams);
  // Seeds are on the raw-OVR scale: add the same readiness MPL AI clubs carry (see aiClubs.ts)
  const scaleOffset = STATE.config.gameType === 'CAREER_S18' ? -5.0 + getAiReadinessOffset() : 0;
  const intlClones: Team[] = INTL_TEAMS.map((x) => ({
    ...x,
    power: +(x.power + scaleOffset).toFixed(1),
    isUser: false,
    roleRatings: null,
    wins: 0,
    losses: 0,
    gameW: 0,
    gameL: 0,
    streak: 0
  }));
  const field: Team[] = [po.champion, intlClones[3], intlClones[0], intlClones[4], po.runnerUp, intlClones[5], intlClones[1], intlClones[2]];
  const evInfo = getInternationalEventInfo(STATE.seasonNum || 18);
  STATE.intl = {
    round: 1,
    eventName: evInfo.eventName,
    eventShort: evInfo.eventShort,
    isMSeries: evInfo.isMSeries,
    field,
    qf: [],
    sf: [],
    gf: null,
    champion: null
  };
  sendLetter('intl_qualified', {
category: 'COMPETITION',
facts: { userIn: po.champion.isUser || po.runnerUp.isUser }, slots: { tim: STATE.config.teamName, ajang: evInfo.eventName, juara: po.champion.name, runner: po.runnerUp.name },
 titleEn: `Qualified for ${evInfo.eventName}!`,
 bodyEn: `${po.champion.name} & ${po.runnerUp.name} officially represent Indonesia at ${evInfo.eventName} against top PH, MY, EECA, and MENA champions!`
});
}

/** Close a season whose last event has been played and open its report. */
export function concludeSeason(): void {
  if (!seasonOver() || pendingScreen()) return;
  if (playedToday()) endMatchDay();
  finalizeSeason(Boolean(STATE.intl));
  void autoSaveCareer();
  requestRender();
}

export function finalizeSeason(playedIntl: boolean): void {
  settleMediaSeason();
  settleAddOns();
  const standings = getSortedStandings();
  const userRank = standings.findIndex((x) => x.isUser) + 1;
  const userTeam = standings[userRank - 1];
  if (STATE.config.gameType === 'CAREER_S18') onSeasonEnd(userRank);
  const isPerfect = userTeam.wins === 16 && userTeam.losses === 0;
  const isDomChamp = Boolean(STATE.playoffs?.champion?.isUser);
  const isWorldChamp = Boolean(playedIntl && STATE.intl?.champion?.isUser);

  let eloDelta = (userTeam.wins - userTeam.losses) * 3;
  if (isPerfect) eloDelta += 50;
  if (isDomChamp) eloDelta += 35;
  if (isWorldChamp) eloDelta += 60;
  if (STATE.config.mode === 'HARD' && userTeam.wins >= 10) eloDelta += 20;

  const career = getCareer();
  career.elo = Math.max(800, career.elo + eloDelta);
  career.seasons++;
  if (isPerfect) career.perfects++;
  if (isDomChamp) career.domesticTitles++;
  if (isWorldChamp) career.worldTitles++;

  const badges: string[] = [];
  if (isPerfect) badges.push('🌟 16-0 PERFECT SEASON');
  if (isWorldChamp) badges.push('🌍 WORLD CHAMPION');
  if (isDomChamp) badges.push('🏆 MPL ID CHAMPION');
  if (STATE.config.mode === 'HARD' && (isDomChamp || userTeam.wins >= 12)) badges.push('💰 MONEYBALL MASTER');
  if (userRank <= 6 && !isDomChamp) badges.push('⚔️ PLAYOFF TEAM');

  career.records.unshift({
    date: new Date().toLocaleDateString(),
    team: userTeam.name,
    seed: STATE.seed,
    mode: STATE.config.mode,
    rec: `${userTeam.wins}-${userTeam.losses}`,
    rank: userRank,
    domChamp: isDomChamp,
    worldChamp: isWorldChamp,
    perfect: isPerfect
  });
  career.records = career.records.slice(0, 20);
  saveCareer(career);

  const awards = generateSeasonAwards(standings);
  if (STATE.config.gameType === 'CAREER_S18') runEndOfSeasonCoachSackings(standings);
  recordAllClubsSeasonHistory(
    standings,
    STATE.playoffs?.champion?.id ?? null,
    STATE.playoffs?.runnerUp?.id ?? null,
    awards
  );
  const evInfo = getInternationalEventInfo(STATE.seasonNum || 18);
  const finalMplRank = calcFinalMplRank(userRank);
  const boardReview = evaluateEndOfSeasonBoard({
    regularRank: userRank,
    finalMplRank,
    wins: userTeam.wins,
    losses: userTeam.losses,
    isDomChamp,
    isWorldChamp,
    isPerfect,
    intlEventName: evInfo.eventName,
    mvpName: awards.regSeasonMvp.name
  });
  sendLetter('awards', {
category: 'COMPETITION',
details: [`MVP musim reguler: ${awards.regSeasonMvp.name} (${awards.regSeasonMvp.club})`, `MVP final: ${awards.finalsMvp.name}`, `Pendatang baru terbaik: ${awards.rookieOfSeason.name}`, `Pelatih terbaik: ${awards.bestCoach.name}`],
 titleEn: `MPL ID S${STATE.seasonNum} End-of-Season Awards`,
 bodyEn: `Regular MVP: ${awards.regSeasonMvp.name} (${awards.regSeasonMvp.club}) | Finals MVP: ${awards.finalsMvp.name} | Rookie: ${awards.rookieOfSeason.name} | Best Coach: ${awards.bestCoach.name}.`
});

  STATE.summary = {
    userTeam,
    userRank,
    isPerfect,
    isDomChamp,
    isWorldChamp,
    intlEventName: evInfo.eventName,
    eloDelta,
    badges,
    awards,
    wasSacked: boardReview.wasSacked,
    boardVerdictId: boardReview.verdictId,
    boardVerdictEn: boardReview.verdictEn
  };
  STATE.screen = 'SUMMARY';
}

// Wire series-completion handler so liveMatch has zero circular dependency on season
registerSeriesFinishHandler((fin, seriesRes) => {
  if (fin.type === 'PRESEASON') {
    commitPreSeasonUserMatch(fin.stage, fin.opp, seriesRes.scoreA, seriesRes.scoreB);
    void autoSaveCareer();
  } else {
    STATE.screen = 'SEASON';
    if (fin.type === 'REGULAR') simRoundMatches(fin.roundObj, seriesRes);
    else {
      const ko = knockoutOn(STATE.calDay);
      if (ko) settleKnockoutRound(ko, seriesRes);
      STATE.hubTab = 'KNOCKOUT';
    }
    // The day is not over: the press waits. "Lanjut" ends it (advanceDay)
    STATE.playedDay = STATE.calDay;
    void autoSaveCareer();
    requestRender();
  }
});
