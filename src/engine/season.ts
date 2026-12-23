import type { ManagerProfile } from '../types';
import type {
  CalendarRound,
  IntlSpec,
  IntlState,
  MatchFinishTarget,
  MatchModalResult,
  Player,
  PlayoffSpec,
  PlayoffsState,
  SeriesResult,
  Team,
  UserMatchInfo
} from '../types';
import { getLang, L, t } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { clamp, hashSeed } from '../core/rng';
import {
  getTransferCandidates,
  requestRender,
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
  getWeekOfDay,
  overnightRecovery
} from './calendar';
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
import { initOffSeasonWindow, returnLoanPlayer } from './transferEngine';
import { startSeasonStaff } from './staff';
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

export function startCareerS18(orgId?: string, profile?: ManagerProfile): void {
  const chosenOrg = orgId || STATE.config.franchiseId || 'EVOS';
  const club = getS18ClubProfile(chosenOrg);
  const world = buildActiveWorldPlayers();
  const roster = getClubRosterFromWorld(world, club.orgId);
  const mgr: ManagerProfile = profile ? { ...profile, attrs: { ...profile.attrs } } : createDefaultManagerProfile();
  mgr.createdSeason = 18;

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
  STATE.chatSelectedId = null;
  STATE.roster = roster.map((p) => initPlayerDyn(p));
  // Real S18 coach assignments, then the user replaces this club's coach -> domino chain.
  resetCoachCarousel();
  syncUserCoach();
  appointUserToClub(club.orgId, null);
  STATE.stance = 'BALANCED';
  STATE.focusRole = 'GOLD';
  STATE.board = null;
  initClubFinances(club.orgId, 18);
  launchSeason();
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
  STATE.jobMarket = null;

  initClubFinances(club.orgId, STATE.seasonNum);
  initBoardForClub(club.orgId, false);
  initOffSeasonWindow(Math.max(18, STATE.seasonNum - 1), STATE.seasonNum);

  pushInboxMessage({
    category: 'BOARD',
    titleId: `🤝 Resmi Melatih ${club.name} (Season ${STATE.seasonNum})!`,
    titleEn: `🤝 Appointed Head Manager of ${club.name} (Season ${STATE.seasonNum})!`,
    bodyId: `Selamat datang di ${club.name}! Manajemen memberimu Transfer Budget penuh untuk membangun skuad di Bursa Transfer Off-Season (6 Hari). Target: ${club.expectationId}.`,
    bodyEn: `Welcome to ${club.name}! The Board handed you full Transfer Budget control for the 6-Day Off-Season Window. Target: ${club.expectationEn}.`
  });

  STATE.screen = 'OFFSEASON';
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
  STATE.screen = 'OFFSEASON';
  void autoSaveCareer();
  requestRender();
  showOffSeasonReportModal(report);
}

export function finishOffSeasonAndStartSeason(): void {
  const os = STATE.offSeason;
  if (os) {
    // Auto-return any unresolved loan players at window close
    os.loanReviews
      .filter((r) => !r.resolved)
      .forEach((r) => returnLoanPlayer(r.playerId));
  }
  STATE.offSeason = null;
  if (STATE.config.gameType === 'CAREER_S18') {
    startNewSeasonFinances(STATE.seasonNum || 19);
  }
  launchSeason();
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
  launchSeason();
  showOffSeasonReportModal(report);
}

export function launchSeason(): void {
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
  STATE.schedule = buildSchedule(STATE.teams);
  STATE.week = 1;
  STATE.transferUsed = false;
  STATE.calDay = 0;
  // AI clubs get the same club dynamics & power formula as the user (engine/aiClubs.ts)
  initAiClubsForSeason(STATE.teams);
  STATE.calView = 0;
  STATE.hubTab = 'OVERVIEW';
  STATE.training = {};
  STATE.dayLog = {};
  STATE.scout = 0;
  STATE.fam = { early: 45, mid: 45, late: 45, obj: 45 };
  STATE.match = null;
  STATE.prepDone = null;
  STATE.playoffs = null;
  STATE.intl = null;
  const patch = generateSeasonalPatch(STATE.seasonNum || 18, STATE.seed || `S${STATE.seasonNum || 18}`);
  STATE.currentPatch = patch;
  STATE.teamChemistry = calcInitialChemistry(STATE.roster);
  STATE.inbox = [];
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
  initPreSeasonCup(STATE.seasonNum || 18);
  initMdlLeague(STATE.seasonNum || 18);
  pushInboxMessage({
    category: 'PATCH',
    titleId: `🧪 ${patch.version} Resmi Rilis: ${patch.titleId}`,
    titleEn: `🧪 ${patch.version} Patch Notes: ${patch.titleEn}`,
    bodyId: `${patch.summaryId} Hero Buff: ${patch.buffedIds.map((id) => getHeroById(id)?.name || id).join(', ')}. Hero Nerf: ${patch.nerfedIds.map((id) => getHeroById(id)?.name || id).join(', ')}.`,
    bodyEn: `${patch.summaryEn} Buffed: ${patch.buffedIds.map((id) => getHeroById(id)?.name || id).join(', ')}. Nerfed: ${patch.nerfedIds.map((id) => getHeroById(id)?.name || id).join(', ')}.`
  });
  pushInboxMessage({
    category: 'COMPETITION',
    titleId: `🏆 Pre-Season Invitational Cup & MDL S${(STATE.seasonNum || 18) - 4} Dimulai!`,
    titleEn: `🏆 Pre-Season Invitational Cup & Parallel MDL Begin!`,
    bodyId: `Gunakan Week 0 Pra-Musim untuk memainkan Pre-Season Cup (Live atau Quick Sim) demi membangun Team Chemistry sebelum MPL ID Week 1. Liga MDL Indonesia (16 tim) juga akan berjalan paralel setiap minggu untuk scouting wonderkid!`,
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
        `🏕️ Pra-musim Season ${STATE.seasonNum} dimulai (${fmtDay(0, true)}). 1 minggu latihan sebelum Week 1 — atur kalender latihanmu!`,
        `🏕️ Season ${STATE.seasonNum} pre-season begins (${fmtDay(0, true)}). One training week before Week 1 — plan your calendar!`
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
  const isRegSeasonLocked = STATE.config.gameType === 'CAREER_S18' && STATE.screen === 'SEASON' && STATE.calDay >= 7;
  const fin = STATE.config.gameType === 'CAREER_S18' ? ensureClubFinances() : null;
  if (isRegSeasonLocked && fin && fin.academyCallUpsUsed >= 2) {
    if (typeof alert !== 'undefined') {
      alert(L('Batas promosi MDL Academy saat Regular Season tercapai (maks 2 call-up/musim)!', 'MDL Academy call-up limit reached during Regular Season (max 2 call-ups/season)!'));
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
  if (p.contract) p.contract.squadRole = 'SUB';
  initPlayerDyn(p);
  STATE.roster.push(p);
  adjustChemistry(-2);
  STATE.logs.unshift({
    type: 'info',
    text: L(`⬆️ Promosi Academy: ${p.baseName} (${p.role}, OVR ${p.rating}) naik ke tim utama!`, `⬆️ Academy Promotion: ${p.baseName} (${p.role}, OVR ${p.rating}) promoted to First Team!`)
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
  if (STATE.config.gameType === 'CAREER_S18' && STATE.screen === 'SEASON' && STATE.calDay >= 7) {
    const isEmergency = STATE.roster.length < 5 && p.tier === 'LFT';
    if (!isEmergency) {
      if (typeof alert !== 'undefined') {
        alert(
          L(
            '🔒 Bursa Transfer DIKUNCI selama Regular Season! Gunakan Promosi MDL Academy (maks 2/musim) atau tunggu Bursa Transfer Off-Season (6 Hari).',
            '🔒 Transfer Window is LOCKED during Regular Season! Use MDL Academy call-ups (max 2/season) or wait for the 6-Day Off-Season Transfer Window.'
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
    text: L(`✍️ Transfer Resmi: ${p.baseName} (${p.role}, OVR ${p.rating}, ${p.nationality}) bergabung ke ${STATE.config.teamName}!`, `✍️ Official Signing: ${p.baseName} (${p.role}, OVR ${p.rating}, ${p.nationality}) joins ${STATE.config.teamName}!`)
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
        text: `W${r.w}${r.ri ? 'B' : 'A'}: ${won ? 'WIN' : 'LOSS'} ${uScore}-${oScore} vs ${opp.name} (${games.map((g) => `${g.killsA}-${g.killsB}`).join(', ')})`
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
      text: `W${r.w}${r.ri ? 'B' : 'A'}: BYE — ${L('tim kamu libur di ronde ini (latihan tetap berjalan).', 'your team has a bye this round (training continues).')}`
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

export function advanceDay(silent = false): boolean {
  if (STATE.screen !== 'SEASON' || STATE.calDay >= 70) return false;
  const um = getUserMatchOnDay(STATE.calDay);
  if (um) {
    if (!silent) openPreMatchForRegular(um);
    return false;
  }
  const r = getRoundForDay(STATE.calDay);
  const [am, pm] = executeDayTraining(STATE.calDay, false);
  if (r) {
    simRoundMatches(r, null);
    STATE.dayLog[STATE.calDay] = { kind: 'bye', txt: `BYE (${TRAIN_SESSIONS[am].icon}+${TRAIN_SESSIONS[pm].icon})` };
  } else if (!silent) {
    STATE.logs.unshift({
      type: 'info',
      text: `📅 ${fmtDay(STATE.calDay)}: ${TRAIN_SESSIONS[am].icon} ${L(TRAIN_SESSIONS[am].idName, TRAIN_SESSIONS[am].enName)} + ${TRAIN_SESSIONS[pm].icon} ${L(TRAIN_SESSIONS[pm].idName, TRAIN_SESSIONS[pm].enName)}`
    });
  }
  STATE.calDay++;
  if (STATE.calDay === 7 && STATE.preSeasonCup && STATE.preSeasonCup.status !== 'COMPLETED') {
    simPreSeasonCup(true);
  }
  const newW = getWeekOfDay(STATE.calDay);
  if (newW >= 1 && newW <= 8 && STATE.calDay % 7 === 0) {
    simMdlWeek(newW);
  }
  STATE.week = Math.max(1, Math.min(9, newW));
  STATE.calView = Math.min(9, newW);
  if (STATE.calDay >= 70) initPlayoffs();
  if (!silent) requestRender();
  return true;
}

export function continueToMatchday(): void {
  if (STATE.screen !== 'SEASON') return;
  let guard = 0;
  while (STATE.calDay < 70 && guard++ < 14) {
    if (getUserMatchOnDay(STATE.calDay)) break;
    advanceDay(true);
  }
  STATE.calView = Math.min(9, getWeekOfDay(STATE.calDay));
  if (STATE.calDay >= 70) {
    requestRender();
    return;
  }
  const um = getUserMatchOnDay(STATE.calDay);
  if (um) {
    STATE.logs.unshift({
      type: 'coach',
      text: L(`🏟️ Tiba di Matchday ${fmtDay(STATE.calDay)}! Lawan: ${um.opp.name}`, `🏟️ Arrived at Matchday ${fmtDay(STATE.calDay)}! Opponent: ${um.opp.name}`)
    });
  }
  requestRender();
}

export function quickSimMatchToday(silent = false): void {
  const um = getUserMatchOnDay(STATE.calDay);
  if (!um) return;
  executeDayTraining(STATE.calDay, true);
  refreshAiTeamPowers(STATE.teams);
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  const a = teamMap[um.pair[0]];
  const b = teamMap[um.pair[1]];
  const res = simulateSeries(a, b, 3, 'REGULAR');
  const userWon = res.winner.isUser;
  const gCount = res.games.length;
  STATE.roster.forEach((p, i) => {
    if (!p) return;
    initPlayerDyn(p);
    if (i < 5) {
      p.stamina = clamp((p.stamina ?? 92) - gCount * 7, 25, 100);
      p.sharpness = addSharpness(p.sharpness ?? 62, gCount * 3);
      p.morale = addMorale(p.morale ?? 74, userWon ? MORALE_WIN : MORALE_LOSS);
      p.gamesPlayed = (p.gamesPlayed ?? 0) + gCount;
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
  simRoundMatches(um.roundObj, res);
  overnightRecovery();
  STATE.calDay++;
  const qW = getWeekOfDay(STATE.calDay);
  if (qW >= 1 && qW <= 8 && STATE.calDay % 7 === 0) simMdlWeek(qW);
  STATE.week = Math.max(1, Math.min(9, qW));
  STATE.calView = Math.min(9, qW);
  if (STATE.calDay >= 70) initPlayoffs();
  if (!silent) {
    void autoSaveCareer();
    requestRender();
    const uScore = um.isA ? res.scoreA : res.scoreB;
    const oScore = um.isA ? res.scoreB : res.scoreA;
    showMatchModal(um.label, [{ opp: um.opp, won: userWon, uScore, oScore, games: res.games }]);
  }
}

export function quickSimRegular(): void {
  const targetDay = STATE.calDay < 35 ? 35 : 70;
  let guard = 0;
  while (STATE.calDay < targetDay && STATE.calDay < 70 && guard++ < 80) {
    if (getUserMatchOnDay(STATE.calDay)) quickSimMatchToday(true);
    else advanceDay(true);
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
  // Ensure MDL finished all 8 weeks by end of Regular Season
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
  STATE.prepDone = {};
  STATE.roster.forEach((p) => {
    if (p) {
      initPlayerDyn(p);
      p.stamina = clamp((p.stamina ?? 92) + 18, 20, 100);
    }
  });
  STATE.screen = 'PLAYOFFS';
}

export function getPlayoffSpecs(po: PlayoffsState): PlayoffSpec[] {
  const s = po.seeds;
  if (po.round === 1) return [{ key: 'p1', a: s[2], b: s[5], bo: 5, label: 'Play-In 1' }, { key: 'p2', a: s[3], b: s[4], bo: 5, label: 'Play-In 2' }];
  if (po.round === 2 && po.p1 && po.p2) return [{ key: 'ub1', a: s[0], b: po.p2.winner, bo: 5, label: 'Upper Semi 1' }, { key: 'ub2', a: s[1], b: po.p1.winner, bo: 5, label: 'Upper Semi 2' }];
  if (po.round === 3 && po.ub1 && po.ub2) return [{ key: 'ubf', a: po.ub1.winner, b: po.ub2.winner, bo: 5, label: 'Upper Bracket Final' }, { key: 'lbs', a: po.ub1.loser, b: po.ub2.loser, bo: 5, label: 'Lower Bracket Semi' }];
  if (po.round === 4 && po.ubf && po.lbs) return [{ key: 'lbf', a: po.ubf.loser, b: po.lbs.winner, bo: 5, label: 'Lower Bracket Final' }];
  if (po.round === 5 && po.ubf && po.lbf) return [{ key: 'gf', a: po.ubf.winner, b: po.lbf.winner, bo: 7, label: 'MPL ID GRAND FINAL' }];
  return [];
}

export function advancePlayoffs(quickSim = false): void {
  const po = STATE.playoffs;
  if (!po) return;
  if (po.round >= 6) {
    if (po.champion?.isUser || po.runnerUp?.isUser) initInternational();
    else finalizeSeason(false);
    requestRender();
    return;
  }
  const specs = getPlayoffSpecs(po);
  const userSpec = specs.find((sp) => sp.a.isUser || sp.b.isUser);

  if (!quickSim && userSpec) {
    specs.forEach((sp) => {
      if (sp.key !== userSpec.key && !po[sp.key]) {
        po[sp.key] = { a: sp.a, b: sp.b, ...simulateSeries(sp.a, sp.b, sp.bo, 'PLAYOFF') };
      }
    });
    const isA = userSpec.a.isUser;
    startMatchExperience({
      context: 'PLAYOFF',
      label: `${userSpec.label} (Bo${userSpec.bo})`,
      bestOf: userSpec.bo,
      uTeam: isA ? userSpec.a : userSpec.b,
      opp: isA ? userSpec.b : userSpec.a,
      isA,
      onFinish: { type: 'PLAYOFF', key: userSpec.key, a: userSpec.a, b: userSpec.b, round: po.round }
    });
    return;
  }

  const userHighlights: MatchModalResult[] = [];
  specs.forEach((sp) => {
    if (po[sp.key]) return;
    const res = simulateSeries(sp.a, sp.b, sp.bo, 'PLAYOFF');
    po[sp.key] = { a: sp.a, b: sp.b, ...res };
    recordClubMatchTracking(sp.a, sp.b, res.scoreA, res.scoreB, res.winner.id);
    if (sp.a.isUser || sp.b.isUser) {
      const opp = sp.a.isUser ? sp.b : sp.a;
      recordBoardMatchReaction(opp.id, opp.name, res.winner.isUser, 'PLAYOFF', 1, 1);
      userHighlights.push({
        opp,
        won: res.winner.isUser,
        uScore: sp.a.isUser ? res.scoreA : res.scoreB,
        oScore: sp.a.isUser ? res.scoreB : res.scoreA,
        games: res.games,
        label: sp.label
      });
    }
  });
  if (po.round === 5 && po.gf) {
    po.champion = po.gf.winner;
    po.runnerUp = po.gf.loser;
  }
  po.round++;
  STATE.roster.forEach((p) => {
    if (p) {
      initPlayerDyn(p);
      p.stamina = clamp((p.stamina ?? 92) + 10, 20, 100);
    }
  });
  requestRender();
  if (userHighlights.length) showMatchModal('MPL ID Playoffs', userHighlights);
}

export function commitPlayoffUserMatch(
  fin: Extract<MatchFinishTarget, { type: 'PLAYOFF' }>,
  seriesRes: SeriesResult
): void {
  const po = STATE.playoffs;
  if (!po) return;
  po[fin.key] = { a: fin.a, b: fin.b, ...seriesRes };
  recordClubMatchTracking(fin.a, fin.b, seriesRes.scoreA, seriesRes.scoreB, seriesRes.winner.id);
  const oppPo = fin.a.isUser ? fin.b : fin.a;
  recordBoardMatchReaction(oppPo.id, oppPo.name, seriesRes.winner.isUser, 'PLAYOFF', 1, 1);
  onUserSeriesResult(oppPo, seriesRes.winner.isUser, fin.a.isUser ? seriesRes.scoreA : seriesRes.scoreB, fin.a.isUser ? seriesRes.scoreB : seriesRes.scoreA, 'PLAYOFF');
  if (fin.round === 5 && po.gf) {
    po.champion = po.gf.winner;
    po.runnerUp = po.gf.loser;
  }
  po.round = fin.round + 1;
  STATE.roster.forEach((p) => {
    if (p) p.stamina = clamp((p.stamina ?? 92) + 14, 20, 100);
  });
  STATE.screen = 'PLAYOFFS';
  requestRender();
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
  pushInboxMessage({
    category: 'COMPETITION',
    titleId: `🌍 Lolos ke ${evInfo.eventName}!`,
    titleEn: `🌍 Qualified for ${evInfo.eventName}!`,
    bodyId: `${po.champion.name} & ${po.runnerUp.name} resmi mewakili Indonesia di panggung ${evInfo.eventName} melawan juara PH, MY, EECA, dan MENA!`,
    bodyEn: `${po.champion.name} & ${po.runnerUp.name} officially represent Indonesia at ${evInfo.eventName} against top PH, MY, EECA, and MENA champions!`
  });
  STATE.prepDone = {};
  STATE.roster.forEach((p) => {
    if (p) {
      initPlayerDyn(p);
      p.stamina = clamp((p.stamina ?? 92) + 20, 20, 100);
    }
  });
  STATE.screen = 'INTL';
}

export function getIntlSpecs(it: IntlState): IntlSpec[] {
  const f = it.field;
  if (it.round === 1) {
    return [
      { arr: 'qf', idx: 0, a: f[0], b: f[1], bo: 5, label: 'World QF 1' },
      { arr: 'qf', idx: 1, a: f[2], b: f[3], bo: 5, label: 'World QF 2' },
      { arr: 'qf', idx: 2, a: f[4], b: f[5], bo: 5, label: 'World QF 3' },
      { arr: 'qf', idx: 3, a: f[6], b: f[7], bo: 5, label: 'World QF 4' }
    ];
  }
  if (it.round === 2 && it.qf.length >= 4) {
    return [
      { arr: 'sf', idx: 0, a: it.qf[0].winner, b: it.qf[1].winner, bo: 5, label: 'World SF 1' },
      { arr: 'sf', idx: 1, a: it.qf[2].winner, b: it.qf[3].winner, bo: 5, label: 'World SF 2' }
    ];
  }
  if (it.round === 3 && it.sf.length >= 2) {
    return [{ arr: 'gf', idx: 0, a: it.sf[0].winner, b: it.sf[1].winner, bo: 7, label: 'WORLD GRAND FINAL' }];
  }
  return [];
}

export function advanceIntl(quickSim = false): void {
  const it = STATE.intl;
  if (!it) return;
  if (it.round >= 4) {
    finalizeSeason(true);
    requestRender();
    return;
  }
  const specs = getIntlSpecs(it);
  const userSpec = specs.find((sp) => sp.a.isUser || sp.b.isUser);

  if (!quickSim && userSpec) {
    specs.forEach((sp) => {
      if (sp !== userSpec) {
        const res = { a: sp.a, b: sp.b, ...simulateSeries(sp.a, sp.b, sp.bo, 'INTL') };
        if (sp.arr === 'gf') it.gf = res;
        else it[sp.arr][sp.idx] = res;
      }
    });
    const isA = userSpec.a.isUser;
    startMatchExperience({
      context: 'INTL',
      label: `${userSpec.label} (Bo${userSpec.bo})`,
      bestOf: userSpec.bo,
      uTeam: isA ? userSpec.a : userSpec.b,
      opp: isA ? userSpec.b : userSpec.a,
      isA,
      onFinish: { type: 'INTL', arr: userSpec.arr, idx: userSpec.idx, a: userSpec.a, b: userSpec.b, round: it.round }
    });
    return;
  }

  const userHighlights: MatchModalResult[] = [];
  specs.forEach((sp) => {
    const res = simulateSeries(sp.a, sp.b, sp.bo, 'INTL');
    const entry = { a: sp.a, b: sp.b, ...res };
    recordClubMatchTracking(sp.a, sp.b, res.scoreA, res.scoreB, res.winner.id);
    if (sp.arr === 'gf') it.gf = entry;
    else it[sp.arr][sp.idx] = entry;
    if (sp.a.isUser || sp.b.isUser) {
      const opp = sp.a.isUser ? sp.b : sp.a;
      recordBoardMatchReaction(opp.id, opp.name, res.winner.isUser, 'INTL', 1, 1);
      userHighlights.push({
        opp,
        won: res.winner.isUser,
        uScore: sp.a.isUser ? res.scoreA : res.scoreB,
        oScore: sp.a.isUser ? res.scoreB : res.scoreA,
        games: res.games,
        label: sp.label
      });
    }
  });
  if (it.round === 3 && it.gf) it.champion = it.gf.winner;
  it.round++;
  STATE.roster.forEach((p) => {
    if (p) {
      initPlayerDyn(p);
      p.stamina = clamp((p.stamina ?? 92) + 10, 20, 100);
    }
  });
  requestRender();
  if (userHighlights.length) showMatchModal('Global Championship', userHighlights);
}

export function commitIntlUserMatch(
  fin: Extract<MatchFinishTarget, { type: 'INTL' }>,
  seriesRes: SeriesResult
): void {
  const it = STATE.intl;
  if (!it) return;
  const entry = { a: fin.a, b: fin.b, ...seriesRes };
  recordClubMatchTracking(fin.a, fin.b, seriesRes.scoreA, seriesRes.scoreB, seriesRes.winner.id);
  onUserSeriesResult(fin.a.isUser ? fin.b : fin.a, seriesRes.winner.isUser, fin.a.isUser ? seriesRes.scoreA : seriesRes.scoreB, fin.a.isUser ? seriesRes.scoreB : seriesRes.scoreA, 'INTL');
  if (fin.arr === 'gf') {
    it.gf = entry;
    it.champion = entry.winner;
  } else {
    it[fin.arr][fin.idx] = entry;
  }
  const oppIntl = fin.a.isUser ? fin.b : fin.a;
  recordBoardMatchReaction(oppIntl.id, oppIntl.name, seriesRes.winner.isUser, 'INTL', 1, 1);
  it.round = fin.round + 1;
  STATE.roster.forEach((p) => {
    if (p) p.stamina = clamp((p.stamina ?? 92) + 14, 20, 100);
  });
  STATE.screen = 'INTL';
  requestRender();
}

export function finalizeSeason(playedIntl: boolean): void {
  settleMediaSeason();
  const standings = getSortedStandings();
  const userRank = standings.findIndex((x) => x.isUser) + 1;
  const userTeam = standings[userRank - 1];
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
  pushInboxMessage({
    category: 'COMPETITION',
    titleId: `🏅 Penghargaan Akhir Musim MPL ID S${STATE.seasonNum}`,
    titleEn: `🏅 MPL ID S${STATE.seasonNum} End-of-Season Awards`,
    bodyId: `MVP Reguler: ${awards.regSeasonMvp.name} (${awards.regSeasonMvp.club}) | Finals MVP: ${awards.finalsMvp.name} | Rookie: ${awards.rookieOfSeason.name} | Best Coach: ${awards.bestCoach.name}.`,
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
  } else if (fin.type === 'REGULAR') {
    simRoundMatches(fin.roundObj, seriesRes);
    overnightRecovery();
    STATE.calDay++;
    const rw = getWeekOfDay(STATE.calDay);
    if (rw >= 1 && rw <= 8 && STATE.calDay % 7 === 0) simMdlWeek(rw);
    STATE.week = Math.max(1, Math.min(9, rw));
    STATE.calView = Math.min(9, rw);
    STATE.screen = 'SEASON';
    if (STATE.calDay >= 70) initPlayoffs();
    void autoSaveCareer();
    requestRender();
  } else if (fin.type === 'PLAYOFF') {
    commitPlayoffUserMatch(fin, seriesRes);
    void autoSaveCareer();
  } else if (fin.type === 'INTL') {
    commitIntlUserMatch(fin, seriesRes);
    void autoSaveCareer();
  }
});
