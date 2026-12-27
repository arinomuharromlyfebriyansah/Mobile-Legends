import type {
  ActiveMatchState,
  CoachTip,
  GamePhase,
  GameResultRecord,
  LiveGameState,
  MatchContext,
  MatchFinishTarget,
  PlanCategory,
  Player,
  Role,
  SeriesResult,
  TacticalBreakdownItem,
  TacticalStyle,
  TalkCategory,
  TalkDef,
  TalkReaction,
  Team,
  TeamStats
} from '../types';
import { exPlayerEdge } from './exPlayers';
import { I18N, L, t } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, resetLiveBeat, scheduleLiveBeat, STATE, stopLiveTimer } from '../core/state';
import { fillEmptyLanes, tidyLineup } from './lineup';
import {
  getHeroById,
  rollMapMechanic
} from '../data/heroes';
import { ROLES } from '../data/rosters';
import type { TalkMood } from '../data/text/talks';
import { killDetails, say, snapshotKills } from './commentary';
import { prepareTalkLines, privateReaction, talkReaction } from './teamTalk';
import { INDIV_TALKS, INTER_TALKS, optLabel, PRE_TALKS, SHOUTS } from '../data/tactics';
import {
  delegateDraftToCoach,
  ensureSeasonalPatch,
  evaluateHeroDraft,
  getOppDraftPlayers,
  initHeroDraftForMatch
} from './heroDraft';
import {
  adjustChemistry,
  checkBurnoutAfterMatch,
  evaluatePlayingTimePromises
} from './lockerRoom';
import {
  adaptEnemyPlan,
  addMorale,
  addSharpness,
  calcUserTeamStats,
  effRating,
  evalPhaseMatchup,
  getEnemyPlan,
  getTacticalMatchup,
  initPlayerDyn
} from './team';
import { getAiSideMods } from './aiClubs';
import { aiMatchStance, recordAiPlayerGame } from './aiWorld';
import { livePressureEdge, tellPressure } from './pressure';
import { GAME_DAYS, speedUpSettling } from './settling';
import {
  attributeEdge,
  buildMatchProfile,
  deathWeight,
  killWeight,
  objectiveAttrEdge,
  gauss,
  getMatchStarters,
  pickWeighted,
  startingLiveRating
} from './playerPerformance';
import { validateSwapImportQuota } from './ovr';
import { logGame } from './gameLog';
import { dropScout } from './oppScout';
import { judgeReport } from './oppReport';
import { staffMatchPrepBonus } from './staff';
import { getInstruction, instructionEdge, instructionsFor, targetEdge, teamInstructions, userInstructions } from './playerInstructions';
import { recordMatchLog } from './matchAnalysis';
import { liveLines, pickAssists, recordSeasonGame, type BoxSide } from './seasonStats';
import { applyMomentToStats, momentText, rollFightMoment, rollObjectiveSteal } from './liveMoments';

/**
 * Live-engine calibration. The engine used to amplify small pre-game edges into near-certain
 * results (draft ×0.88 up to ±22, gold↔edge feedback, sharp per-fight logistic, no comeback gold).
 * These knobs are tuned with scripts/live-calibration.mts so that live results track the
 * quick-sim reference while draft & in-game calls still swing games.
 */
export const LIVE_CAL = {
  /** Draft term = draftCap × tanh(advantage / draftScale): big outdrafts matter, but saturate. */
  draftCap: 10,
  draftScale: 14,
  /**
   * Broken drafts (out-of-role heroes, no frontline, unplayable picks) are punished beyond the
   * cap: every structural-penalty point past the threshold costs `brokenDraftSlope` edge.
   * Rational coach/AI drafts stay above about −17 (90% above −11); random "troll" drafts sit
   * around −20 to −30.
   */
  brokenDraftThreshold: 10,
  brokenDraftSlope: 1.5,
  /** Gold lead → edge (diminishing per phase, capped). */
  goldDivisor: { early: 3000, mid: 3200, late: 4200 } as Record<GamePhase, number>,
  goldEdgeCap: 2.5,
  momentumW: 0.2,
  /** Passive farm swing per 15s tick from edge. */
  incomeEdgeMult: 8,
  incomeEdgeCap: 80,
  /** Logistic temperatures (higher = less deterministic). */
  fightTemp: 14,
  pitTemp: 9,
  /** Shutdown/bounty gold when the team behind in gold wins a fight. */
  bountyShare: 0.2,
  bountyCap: 1600,
  /**
   * Per-phase game-flow swing (SD, edge points), drawn once per phase per game. Stands in for
   * everything not modelled (a hero play, a misplayed rotation, comms). Without it ~40 fights
   * all lean the same way and the stronger side wins nearly every game.
   */
  flowSd: 6
};

/** Saturating draft impact on the live edge. */
export function draftImpact(advantage: number): number {
  return LIVE_CAL.draftCap * Math.tanh(advantage / LIVE_CAL.draftScale);
}

/** Extra edge from broken drafts (user perspective): opponent's broken draft helps, ours hurts. */
export function brokenDraftEdge(userStructural: number, oppStructural: number): number {
  const broken = (s: number) => Math.max(0, -s - LIVE_CAL.brokenDraftThreshold) * LIVE_CAL.brokenDraftSlope;
  return +(broken(oppStructural) - broken(userStructural)).toFixed(2);
}

function fightBounty(winnerGold: number, loserGold: number): number {
  const deficit = loserGold - winnerGold;
  return deficit > 0 ? Math.round(Math.min(LIVE_CAL.bountyCap, deficit * LIVE_CAL.bountyShare)) : 0;
}

export type SeriesFinishHandler = (fin: MatchFinishTarget, res: SeriesResult) => void;
let onSeriesFinish: SeriesFinishHandler = () => {};

export function registerSeriesFinishHandler(fn: SeriesFinishHandler): void {
  onSeriesFinish = fn;
}

export interface StartMatchOptions {
  context: MatchContext;
  label: string;
  bestOf: number;
  uTeam: Team;
  opp: Team;
  isA: boolean;
  onFinish: MatchFinishTarget;
}

export function startMatchExperience(opts: StartMatchOptions): void {
  stopLiveTimer();
  ensureSeasonalPatch();
  if (STATE.config.gameType === 'CAREER_S18') fillEmptyLanes();
  STATE.roster.forEach((p) => initPlayerDyn(p));
  // AI coach may counter the user's habitual stance (engine/aiWorld.ts)
  const aiRead = aiMatchStance(opts.opp);
  const ep = getEnemyPlan(aiRead.countered ? { ...opts.opp, style: aiRead.style } : opts.opp, 1, opts.context);
  STATE.match = {
    context: opts.context,
    label: opts.label,
    bestOf: opts.bestOf,
    winsNeeded: Math.ceil(opts.bestOf / 2),
    uTeam: opts.uTeam,
    opp: opts.opp,
    isA: opts.isA,
    onFinish: opts.onFinish,
    phase: 'PREMATCH',
    gameNum: 1,
    uScore: 0,
    oScore: 0,
    games: [],
    preTalkDone: false,
    preTalkId: null,
    preTalkReactions: [],
    indivTalkUsed: false,
    interTalkDone: false,
    interTalkId: null,
    interTalkReactions: [],
    interIndivUsed: false,
    talkBuff: { power: 0, early: 0, mid: 0, late: 0, obj: 0, clutch: 0 },
    enemyPlan: ep,
    scoutLevel: Math.min(100, STATE.scout + staffMatchPrepBonus()),
    live: null,
    lastGame: null,
    subChangedThisBreak: false,
    heroDraft: null,
    mapMechanic: rollMapMechanic(STATE.rng),
    timeoutUsed: false,
    timeoutActiveForGame: false,
    oppStanceDelta: aiRead.countered ? aiRead.delta : 0
  };
  judgeReport(opts.opp, ep, opts.context);
  prepareTalkLines(STATE.match);
  STATE.screen = 'MATCH';
  requestRender();
}

export function enterHeroDraft(): void {
  const m = STATE.match;
  if (!m) return;
  stopLiveTimer();
  m.phase = 'HERO_DRAFT';
  initHeroDraftForMatch(m);
  requestRender();
}

export function quickDraftAndStartLive(): void {
  const m = STATE.match;
  if (!m) return;
  stopLiveTimer();
  m.phase = 'HERO_DRAFT';
  initHeroDraftForMatch(m);
  delegateDraftToCoach();
  beginLiveGame();
}

export function callTacticalTimeout(): void {
  const m = STATE.match;
  if (!m || m.timeoutUsed) return;
  m.timeoutUsed = true;
  m.timeoutActiveForGame = true;

  STATE.roster.slice(0, 5).forEach((p) => {
    if (!p) return;
    initPlayerDyn(p);
    p.morale = addMorale(p.morale ?? 74, 6);
    p.stamina = clamp((p.stamina ?? 92) + 4, 20, 100);
  });

  if (m.phase === 'LIVE' && m.live && !m.live.done) {
    STATE.livePaused = true;
    stopLiveTimer();
    m.live.shoutCd = Math.max(0, m.live.shoutCd - 60);
    m.live.momentum = clamp(m.live.momentum + 2.0, -10, 10);
    m.live.pauseNotice = L('Waktu dihentikan. Ubah rencana bila perlu, lalu lanjutkan.', 'Timeout called. Adjust the plan if needed, then resume.');
    m.live.triggers.push(L('Timeout (fokus +2.2)', 'Tactical Timeout (+2.2 Focus)'));
    say('U', 'timeout', `⏱️ COACH CALLS TACTICAL TIMEOUT! Squad regroups to reset tempo & tactics (+2.2 Tactical Focus)!`, true, { chips: ['Morale +6', 'Stamina +4', 'Momentum +'] });
  }
  requestRender();
}

const CONFIDENT_MORALE = 85;
const NOTICED_REACTIONS = 3;

export function deliverTalk(talkObj: TalkDef, isIntermission: boolean): void {
  const m = STATE.match;
  if (!m) return;
  if (!isIntermission && m.preTalkDone) return;
  if (isIntermission && m.interTalkDone) return;

  const uStats = calcUserTeamStats();
  const isUnderdog = uStats.total < m.opp.power - 1.5;
  const isFavorite = uStats.total > m.opp.power + 2.0;
  const reactions: TalkReaction[] = [];
  const moods: { p: Player; mood: TalkMood }[] = [];

  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    initPlayerDyn(p);
    let delta = talkObj.mBase;
    let mood: TalkMood = 'FIRED';
    let cls = 'green';

    if (talkObj.bestUnderdog && isUnderdog) delta += 5;
    if (talkObj.bestFavorite && isFavorite) delta += 4;
    if (talkObj.riskyLowMorale && (p.morale ?? 74) < 52 && p.rating < 90) {
      delta = -3;
      mood = 'NERVOUS';
      cls = 'red';
    } else if (talkObj.bestFavorite && isUnderdog && p.rating < 88) {
      delta = 0;
      mood = 'UNSURE';
      cls = 'gold';
    } else if (delta >= 9) {
      mood = 'FIRED';
      cls = 'green';
    } else if (delta >= 5) {
      // Players who already believe need no speech
      mood = (p.morale ?? 74) >= CONFIDENT_MORALE ? 'LISTEN' : 'READY';
      cls = 'cyan';
    } else {
      mood = 'LISTEN';
      cls = '';
    }
    p.morale = addMorale(p.morale ?? 74, delta);
    reactions.push({ slot: idx < 5 ? ROLES[idx] : 'SUB', name: p.baseName, delta, moodTxt: '', cls });
    moods.push({ p, mood });
  });
  // Describe the few reactions a coach would notice: worried players first, then a rotating pick
  const turn = (STATE.calDay + m.gameNum) % Math.max(1, moods.length);
  moods
    .map((x, i) => ({ i, rank: x.mood === 'NERVOUS' || x.mood === 'UNSURE' ? -1 : (i - turn + moods.length) % moods.length }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, NOTICED_REACTIONS)
    .forEach(({ i }) => (reactions[i].moodTxt = talkReaction(moods[i].p, moods[i].mood)));

  m.talkBuff = { power: 0, early: 0, mid: 0, late: 0, obj: 0, clutch: 0, ...talkObj.buff };
  if (!isIntermission) {
    m.preTalkDone = true;
    m.preTalkId = talkObj.id;
    // A private word before the team talk stays on the list
    m.preTalkReactions = [...m.preTalkReactions, ...reactions];
  } else {
    m.interTalkDone = true;
    m.interTalkId = talkObj.id;
    m.interTalkReactions = reactions;
  }
  requestRender();
}

export function deliverPreTalk(id: string): void {
  const obj = PRE_TALKS.find((x) => x.id === id);
  if (obj) deliverTalk(obj, false);
}

export function deliverInterTalk(id: string): void {
  const m = STATE.match;
  if (!m) return;
  const cat: TalkCategory = m.uScore > m.oScore ? 'LEADING' : m.uScore < m.oScore ? 'TRAILING' : 'TIED';
  const obj = INTER_TALKS[cat].find((x) => x.id === id);
  if (obj) deliverTalk(obj, true);
}

export function deliverIndivTalk(slotIdx: number, talkId: string, isInter: boolean): void {
  const m = STATE.match;
  if (!m) return;
  if (!isInter && m.indivTalkUsed) return;
  if (isInter && m.interIndivUsed) return;
  const p = STATE.roster[slotIdx];
  const tk = INDIV_TALKS.find((x) => x.id === talkId);
  if (!p || !tk) return;
  initPlayerDyn(p);
  let d = tk.delta;
  const bad = Boolean(tk.risky) && (p.morale ?? 74) < 45;
  if (bad) d = -2;
  const note = privateReaction(p, tk.id, bad, bad ? 'Weighed down by the expectation' : tk.noteEn);
  p.morale = addMorale(p.morale ?? 74, d);
  if (tk.stam) p.stamina = clamp((p.stamina ?? 92) + tk.stam, 20, 100);
  const rec: TalkReaction = {
    slot: slotIdx < 5 ? ROLES[slotIdx] : 'SUB',
    name: p.baseName,
    delta: d,
    moodTxt: note,
    cls: d > 0 ? 'green' : 'red',
    extra: tk.stam ? `Stamina +${tk.stam}` : undefined
  };
  if (!isInter) {
    m.indivTalkUsed = true;
    m.preTalkReactions.push(rec);
  } else {
    m.interIndivUsed = true;
    m.interTalkReactions.push(rec);
  }
  requestRender();
}

export function swapStarterInMatch(starterIdx: number, subIdx = 5): void {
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
  tidyLineup();
  if (STATE.match && STATE.match.phase === 'INTERMISSION') {
    STATE.match.subChangedThisBreak = true;
  }
  requestRender();
}

const LANE_BASE_POS_U: Record<Role, [number, number]> = {
  EXP: [0.20, 0.24],
  JGL: [0.34, 0.56],
  MID: [0.43, 0.57],
  GOLD: [0.72, 0.85],
  ROAM: [0.50, 0.72]
};

const LANE_BASE_POS_O: Record<Role, [number, number]> = {
  EXP: [0.28, 0.16],
  JGL: [0.66, 0.44],
  MID: [0.57, 0.43],
  GOLD: [0.83, 0.75],
  ROAM: [0.58, 0.30]
};

// Order turrets fall naturally: outer Top/Mid/Bot -> inner Top/Mid/Bot -> base Top/Mid/Bot
const TURRET_FALL_ORDER = [0, 3, 6, 1, 4, 7, 2, 5, 8];

function syncTurretStates(live: LiveGameState): void {
  live.turretStatesO = Array(9).fill(true);
  for (let i = 0; i < Math.min(9, live.turretsU); i++) {
    live.turretStatesO[TURRET_FALL_ORDER[i]] = false;
  }
  live.turretStatesU = Array(9).fill(true);
  for (let i = 0; i < Math.min(9, live.turretsO); i++) {
    live.turretStatesU[TURRET_FALL_ORDER[i]] = false;
  }
}

/** Whether the next 15 seconds bring a fight, and where: in the lane one of the two sides plays for, later around the middle. */
function drawBrawl(m: ActiveMatchState, live: LiveGameState, phase: GamePhase): LiveGameState['brawl'] {
  const rng = STATE.rng;
  if (rng() >= (phase === 'early' ? 0.2 : phase === 'mid' ? 0.24 : 0.3)) return null;
  const ours = rng() < 0.5;
  const role = ours ? STATE.focusRole : m.enemyPlan.focusRole;
  const lead = clamp((live.goldU - live.goldO) / 14000, -0.14, 0.14);
  const at = live.pitState ? (live.pitState.type === 'LORD' ? [0.66, 0.64] : [0.34, 0.36]) : phase === 'late' ? [0.5 + lead, 0.5 - lead] : (ours ? LANE_BASE_POS_U : LANE_BASE_POS_O)[role];
  // With seven turrets gone the fights are about the base
  const siege = Math.max(live.turretsU, live.turretsO) >= 7 && !live.pitState ? (live.turretsU > live.turretsO ? [0.77, 0.23] : [0.23, 0.77]) : at;
  const near = (v: number): number => +clamp(v + (rng() - 0.5) * 0.12, 0.15, 0.85).toFixed(3);
  return { x: near(siege[0]), y: near(siege[1]), role };
}

/** Who walks to the coming fight: the lane it is in with jungler and roamer, then the mid laner too, in the end everybody. */
const joinsBrawl = (role: Role, lane: Role, phase: GamePhase): boolean => phase === 'late' || role === lane || role === 'JGL' || role === 'ROAM' || (role === 'MID' && phase === 'mid');

function updateMinimapPositions(m: ActiveMatchState, live: LiveGameState, phase: GamePhase): void {
  const rng = STATE.rng;
  const pitTarget: [number, number] | null = live.pitState
    ? live.pitState.type === 'TURTLE'
      ? [0.34, 0.36]
      : [0.66, 0.64]
    : null;

  const goldLeadFactor = clamp((live.goldU - live.goldO) / 14000, -0.14, 0.14);

  live.heroPosU.forEach((hp, idx) => {
    const role = ROLES[idx];
    let [tx, ty] = LANE_BASE_POS_U[role];

    if (live.lordMarch && live.lordMarch.team === 'U') {
      tx = 0.76 + (rng() - 0.5) * 0.12;
      ty = 0.24 + (rng() - 0.5) * 0.12;
    } else if (live.lordMarch && live.lordMarch.team === 'O') {
      tx = 0.22 + (rng() - 0.5) * 0.11;
      ty = 0.78 + (rng() - 0.5) * 0.11;
    } else if (pitTarget && (role !== 'GOLD' || phase !== 'early' || live.pitState?.type === 'LORD')) {
      tx = pitTarget[0] - 0.05 + (rng() - 0.5) * 0.09;
      ty = pitTarget[1] + 0.05 + (rng() - 0.5) * 0.09;
    } else if (live.brawl && joinsBrawl(role, live.brawl.role, phase)) {
      tx = live.brawl.x - 0.05 + (rng() - 0.5) * 0.08;
      ty = live.brawl.y + 0.05 + (rng() - 0.5) * 0.08;
    } else if (phase === 'mid') {
      if (role === 'MID' || role === 'ROAM' || role === 'JGL') {
        const focusAnchor = LANE_BASE_POS_U[STATE.focusRole];
        tx = focusAnchor[0] + goldLeadFactor * 0.6 + (rng() - 0.5) * 0.12;
        ty = focusAnchor[1] - goldLeadFactor * 0.6 + (rng() - 0.5) * 0.12;
      } else {
        tx = tx + goldLeadFactor + (rng() - 0.5) * 0.08;
        ty = ty - goldLeadFactor + (rng() - 0.5) * 0.08;
      }
    } else if (phase === 'late') {
      const centerX = 0.5 + goldLeadFactor * 1.4;
      const centerY = 0.5 - goldLeadFactor * 1.4;
      tx = centerX + (rng() - 0.5) * 0.16;
      ty = centerY + (rng() - 0.5) * 0.16;
    } else {
      tx += (rng() - 0.5) * 0.06 + goldLeadFactor * 0.4;
      ty += (rng() - 0.5) * 0.06 - goldLeadFactor * 0.4;
    }

    hp.x = clamp(hp.x * 0.35 + tx * 0.65, 0.08, 0.92);
    hp.y = clamp(hp.y * 0.35 + ty * 0.65, 0.08, 0.92);
    hp.alive = true;
  });

  live.heroPosO.forEach((hp, idx) => {
    const role = ROLES[idx];
    let [tx, ty] = LANE_BASE_POS_O[role];

    if (live.lordMarch && live.lordMarch.team === 'U') {
      tx = 0.80 + (rng() - 0.5) * 0.10;
      ty = 0.20 + (rng() - 0.5) * 0.10;
    } else if (live.lordMarch && live.lordMarch.team === 'O') {
      tx = 0.26 + (rng() - 0.5) * 0.12;
      ty = 0.74 + (rng() - 0.5) * 0.12;
    } else if (pitTarget && (role !== 'GOLD' || phase !== 'early' || live.pitState?.type === 'LORD')) {
      tx = pitTarget[0] + 0.05 + (rng() - 0.5) * 0.09;
      ty = pitTarget[1] - 0.05 + (rng() - 0.5) * 0.09;
    } else if (live.brawl && joinsBrawl(role, live.brawl.role, phase)) {
      tx = live.brawl.x + 0.05 + (rng() - 0.5) * 0.08;
      ty = live.brawl.y - 0.05 + (rng() - 0.5) * 0.08;
    } else if (phase === 'mid') {
      if (role === 'MID' || role === 'ROAM' || role === 'JGL') {
        const focusAnchor = LANE_BASE_POS_O[m.enemyPlan.focusRole];
        tx = focusAnchor[0] + goldLeadFactor * 0.6 + (rng() - 0.5) * 0.12;
        ty = focusAnchor[1] - goldLeadFactor * 0.6 + (rng() - 0.5) * 0.12;
      } else {
        tx = tx + goldLeadFactor + (rng() - 0.5) * 0.08;
        ty = ty - goldLeadFactor + (rng() - 0.5) * 0.08;
      }
    } else if (phase === 'late') {
      const centerX = 0.54 + goldLeadFactor * 1.25;
      const centerY = 0.46 - goldLeadFactor * 1.25;
      tx = centerX + (rng() - 0.5) * 0.16;
      ty = centerY + (rng() - 0.5) * 0.16;
    } else {
      tx += (rng() - 0.5) * 0.06 + goldLeadFactor * 0.4;
      ty += (rng() - 0.5) * 0.06 - goldLeadFactor * 0.4;
    }

    hp.x = clamp(hp.x * 0.35 + tx * 0.65, 0.08, 0.92);
    hp.y = clamp(hp.y * 0.35 + ty * 0.65, 0.08, 0.92);
    hp.alive = true;
  });
}

export function beginLiveGame(): void {
  const m = STATE.match;
  if (!m) return;
  stopLiveTimer();

  // Guarantee completed 10-Ban Hero Draft before live kickoff
  if (!m.heroDraft || !m.heroDraft.completed) {
    initHeroDraftForMatch(m);
    delegateDraftToCoach();
  }
  const draft = m.heroDraft!;
  const draftEval = draft.evaluation;
  const draftAdvantage = draftEval?.advantage ?? 0;
  const draftSummary = draftEval ? L(draftEval.summaryId, draftEval.summaryEn) : '';
  const mapMechanic = m.mapMechanic || rollMapMechanic(STATE.rng);
  m.mapMechanic = mapMechanic;

  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const oppPlayers = getOppDraftPlayers(m);
  const triggers: string[] = [];
  const isDecider = m.uScore === m.winsNeeded - 1 && m.oScore === m.winsNeeded - 1;
  const coach = STATE.coach;
  const perk = coach ? coach.perkId : null;
  if (coach) {
    if (perk === 'PLAYOFF' && m.context !== 'REGULAR') triggers.push(`${coach.name}: +4.5 Playoff Aura`);
    if (perk === 'GAME3' && isDecider) triggers.push(`${coach.name}: +6.0 Decider Clutch!`);
    if (perk === 'STREAK' && m.uTeam.streak > 0) triggers.push(`${coach.name}: +${Math.min(4.5, m.uTeam.streak).toFixed(1)} Momentum`);
  }
  if (Math.abs(draftAdvantage) >= 0.5) {
    triggers.push(`Draft: ${draftAdvantage >= 0 ? '+' : ''}${draftAdvantage.toFixed(1)} (${draftSummary})`);
  }
  if (m.timeoutActiveForGame) {
    triggers.push(L('Timeout (fokus +2.2)', 'Tactical Timeout (+2.2 Focus)'));
  }

  // Individual attributes & this game's form for both squads (engine/playerPerformance.ts)
  const perfU = buildMatchProfile(m.uTeam);
  const perfO = buildMatchProfile(m.opp);

  // Player instructions: ours vs the opponent's (auto-fit; after losing a game their coach
  // may switch some lanes to counter ours) — engine/playerInstructions.ts
  const uStartersP = getMatchStarters(m.uTeam);
  const oStartersP = getMatchStarters(m.opp);
  const instrU = userInstructions();
  const oStance = m.enemyPlan.stance;
  const instrO = teamInstructions(m.opp, oStance).map((d, i) => {
    if (m.lastGame?.winner === 'USER' && STATE.rng() < 0.4) {
      const counter = instructionsFor(d.role).find((x) => x.beats === instrU[i].id);
      return counter ?? d;
    }
    return d;
  });
  const instrEdge = {
    early: +((instructionEdge(uStartersP, instrU, STATE.stance, oStartersP, instrO, oStance, 'early') + targetEdge(oStartersP)) * 0.72).toFixed(2),
    mid: +((instructionEdge(uStartersP, instrU, STATE.stance, oStartersP, instrO, oStance, 'mid') + targetEdge(oStartersP)) * 0.72).toFixed(2),
    late: +((instructionEdge(uStartersP, instrU, STATE.stance, oStartersP, instrO, oStance, 'late') + targetEdge(oStartersP)) * 0.72).toFixed(2)
  };

  const pStats = starters.map((p, i) => {
    const role = ROLES[i];
    const pk = draft.userPicks.find((x) => x.role === role);
    const hero = pk ? getHeroById(pk.heroId) : undefined;
    return {
      name: p.baseName,
      fullName: p.name,
      role,
      heroId: hero?.id,
      heroName: hero?.name || '-',
      isSig: Boolean(pk?.isSig),
      k: 0,
      d: 0,
      a: 0,
      rating: startingLiveRating(perfU.slots[i]),
      eff: effRating(p)
    };
  });

  const oppPStats = ROLES.map((role, i) => {
    const op = oppPlayers[i];
    const pk = draft.oppPicks.find((x) => x.role === role);
    const hero = pk ? getHeroById(pk.heroId) : undefined;
    const nm = op?.name || `${m.opp.short} ${role}`;
    return {
      name: nm,
      fullName: nm,
      role,
      heroId: hero?.id,
      heroName: hero?.name || '-',
      isSig: Boolean(pk?.isSig),
      k: 0,
      d: 0,
      a: 0,
      rating: startingLiveRating(perfO.slots[i]),
      eff: m.opp.roleRatings?.[role] ?? m.opp.power
    };
  });

  m.phase = 'LIVE';
  STATE.livePaused = false;
  m.live = {
    sec: 0,
    killsU: 0,
    killsO: 0,
    goldU: 2500,
    goldO: 2500,
    goldAt5: null,
    turretsU: 0,
    turretsO: 0,
    turtlesU: 0,
    turtlesO: 0,
    lordsU: 0,
    lordsO: 0,
    baseHpU: 100,
    baseHpO: 100,
    momentum: 0,
    nextTurtleIdx: 0,
    nextLordSec: 480,
    pitState: null,
    lordMarch: null,
    shoutCd: 0,
    shoutsLeft: 4,
    activeShout: null,
    pauseNotice: null,
    markers: [],
    feed: [],
    pStats,
    oppPStats,
    perfU,
    perfO,
    instrEdge,
    instrU: instrU.map((d) => d.id),
    instrO: instrO.map((d) => d.id),
    flow: {
      early: +(gauss(STATE.rng) * LIVE_CAL.flowSd).toFixed(2),
      mid: +(gauss(STATE.rng) * LIVE_CAL.flowSd).toFixed(2),
      late: +(gauss(STATE.rng) * LIVE_CAL.flowSd).toFixed(2)
    },
    goldHistory: [{ sec: 0, diff: 0 }],
    heroPosU: pStats.map((ps) => ({
      x: LANE_BASE_POS_U[ps.role][0],
      y: LANE_BASE_POS_U[ps.role][1],
      role: ps.role,
      heroName: ps.heroName || ps.role,
      playerName: ps.name,
      alive: true
    })),
    heroPosO: oppPStats.map((ps) => ({
      x: LANE_BASE_POS_O[ps.role][0],
      y: LANE_BASE_POS_O[ps.role][1],
      role: ps.role,
      heroName: ps.heroName || ps.role,
      playerName: ps.name,
      alive: true
    })),
    turretStatesU: Array(9).fill(true),
    turretStatesO: Array(9).fill(true),
    lastFlash: null,
    draftAdvantage,
    draftSummary,
    mapMechanic,
    triggers,
    done: false,
    winner: null
  };
  const power = calcUserTeamStats().total;
  say('N', 'start', `GAME ${m.gameNum} LIVE! Map: ${mapMechanic.nameEn}`, true, {
    facts: { underdog: power < m.opp.power - 1.5, favorite: power > m.opp.power + 2 },
    chips: [`Game ${m.gameNum}`, mapMechanic.nameId, stripIcon(optLabel('early', STATE.plan.early))]
  });
  resetLiveBeat();
  requestRender();
  startLiveTimer();
}

/** Milliseconds for 15 seconds of the game: at 1x a game of a quarter of an hour takes about three minutes. */
const BEAT_MS: Record<1 | 2 | 4 | 8, number> = { 1: 3000, 2: 1500, 4: 750, 8: 375 };
/** How long a fallen base stays on screen, at every speed. */
const ENDING_MS = 2200;

export function startLiveTimer(): void {
  stopLiveTimer();
  if (!STATE.match || STATE.match.phase !== 'LIVE' || STATE.livePaused) return;
  const live = STATE.match.live;
  const over = Boolean(live && (live.baseHpU <= 0 || live.baseHpO <= 0));
  scheduleLiveBeat(over ? ENDING_MS : (BEAT_MS[STATE.liveSpeed] ?? BEAT_MS[2]), () => {
    stopLiveTimer();
    resetLiveBeat();
    tickLiveGame(true);
    startLiveTimer();
  });
}

export function toggleLivePause(): void {
  if (!STATE.match || STATE.match.phase !== 'LIVE') return;
  STATE.livePaused = !STATE.livePaused;
  if (!STATE.livePaused && STATE.match.live) STATE.match.live.pauseNotice = null;
  if (STATE.livePaused) stopLiveTimer();
  else startLiveTimer();
  requestRender();
}

export function setLiveSpeed(spd: 1 | 2 | 4 | 8): void {
  STATE.liveSpeed = spd;
  if (!STATE.livePaused) startLiveTimer();
  requestRender();
}

export function fmtClock(sec: number): string {
  const mm = Math.floor(sec / 60);
  const ss = sec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

const LORD_NAMES: Record<1 | 2 | 3, string> = { 1: 'Lord', 2: 'Enhanced Lord', 3: 'Evolved Lord' };

/** Option labels start with an icon that has no place in a sentence or chip. */
function stripIcon(label: string): string {
  return label.replace(/^[^\p{L}\p{N}]+/u, '');
}

export function liveChangeStance(st: TacticalStyle): void {
  if (STATE.stance === st) return;
  STATE.stance = st;
  if (STATE.match?.heroDraft) {
    STATE.match.heroDraft.evaluation = evaluateHeroDraft(STATE.match, STATE.match.heroDraft);
    if (STATE.match.live && STATE.match.heroDraft.evaluation) {
      STATE.match.live.draftAdvantage = STATE.match.heroDraft.evaluation.advantage;
    }
  }
  if (STATE.match && STATE.match.phase === 'LIVE') {
    say('N', 'stance', `Coach switched Tactical Stance -> ${t('styles')[st].name}!`, true, { chips: [t('styles')[st].name] });
  }
  requestRender();
}

export function liveChangeFocus(role: Role): void {
  if (STATE.focusRole === role) return;
  STATE.focusRole = role;
  if (STATE.match && STATE.match.phase === 'LIVE') {
    say('N', 'focus', `🎯 Coach redirected rotation focus to ${role} lane!`, false);
  }
  requestRender();
}

export function liveChangePlan(cat: PlanCategory, val: string): void {
  if (STATE.plan[cat] === val) return;
  STATE.plan[cat] = val;
  if (STATE.match && STATE.match.phase === 'LIVE') {
    say('N', 'plan', `🗺️ Real-Time Call [${cat.toUpperCase()}]: ${optLabel(cat, val)}`, true, { chips: [stripIcon(optLabel(cat, val))] });
  }
  requestRender();
}

export function triggerShout(shoutId: string): void {
  const m = STATE.match;
  if (!m || m.phase !== 'LIVE' || !m.live || m.live.done) return;
  const live = m.live;
  if (live.shoutCd > 0 || live.shoutsLeft <= 0) return;
  const sh = SHOUTS.find((x) => x.id === shoutId);
  if (!sh) return;
  live.shoutsLeft--;
  live.shoutCd = 150;
  const goldDiff = live.goldU - live.goldO;
  let effective = true;
  let lineKey = `shout.${sh.id}`;
  if (sh.eff.leadOnly && goldDiff < -1200) {
    effective = false;
    lineKey = 'shout.bad_lead';
  } else if (sh.eff.behindOnly && goldDiff > 1800) {
    effective = false;
    lineKey = 'shout.bad_behind';
  }
  if (effective) {
    live.activeShout = { id: sh.id, name: L(sh.idName, sh.enName), icon: sh.icon, untilSec: live.sec + sh.dur, eff: sh.eff };
    if (sh.eff.morale) {
      STATE.roster.slice(0, 5).forEach((p) => {
        if (p) p.morale = addMorale(p.morale ?? 74, sh.eff.morale!);
      });
    }
    if (sh.eff.stamCost) {
      STATE.roster.slice(0, 5).forEach((p) => {
        if (p) p.stamina = clamp((p.stamina ?? 92) - sh.eff.stamCost!, 20, 100);
      });
    }
    live.momentum = clamp(live.momentum + (sh.eff.aggro || sh.eff.behindOnly ? 1.8 : 1.1), -10, 10);
  } else {
    live.momentum = clamp(live.momentum - 0.8, -10, 10);
  }
  say(effective ? 'U' : 'N', lineKey, `Coach: "${sh.enName}"${effective ? '' : ' (no effect, wrong moment)'}`, true, { chips: [sh.idName, !effective && 'Tidak berpengaruh'] });
  requestRender();
}

export function getCurrentPhase(sec: number): GamePhase {
  return sec < 360 ? 'early' : sec < 720 ? 'mid' : 'late';
}

interface LiveEdgeInfo {
  edge: number;
  phase: GamePhase;
  uStats: TeamStats;
  uPush: number;
  oPush: number;
  uWave: number;
  oWave: number;
}

function calcLiveEdge(m: ActiveMatchState): LiveEdgeInfo {
  const live = m.live!;
  const uStats = calcUserTeamStats();
  const ep = m.enemyPlan;
  const phase = getCurrentPhase(live.sec);
  const draftEval = m.heroDraft?.evaluation ?? null;

  // Rule 05 Weighting: ~55% Player Quality/Chemistry/Form vs ~45% Draft + Strategy + Phase Curve
  let edge = (uStats.total - m.opp.power - exPlayerEdge(m.opp)) * 0.72;

  edge += getTacticalMatchup(STATE.stance, ep.stance).bonus;

  const myLane = uStats.roleRatings[STATE.focusRole] || 84;
  const enLane = m.opp.roleRatings ? m.opp.roleRatings[STATE.focusRole] : m.opp.power;
  const laneDiff = myLane > enLane + 1 ? 1.8 : myLane < enLane - 3 ? -1.2 : 0;
  edge += laneDiff;

  const coach = STATE.coach;
  const perk = coach ? coach.perkId : null;
  const isDecider = m.uScore === m.winsNeeded - 1 && m.oScore === m.winsNeeded - 1;
  if (coach) {
    if (perk === 'PLAYOFF' && m.context !== 'REGULAR') edge += 3.8;
    if (perk === 'GAME3' && isDecider) edge += 5.0;
    if (perk === 'AGGRO_BOOST' && STATE.stance === 'AGGRO') {
      edge += 3.0;
      if (!live.triggers.some((x) => x.includes('Aggro Blitz'))) live.triggers.push(`${coach.name}: +3.0 Aggro Blitz`);
    }
    if (perk === 'SCALE_BOOST' && STATE.stance === 'SCALE') {
      edge += 3.0;
      if (!live.triggers.some((x) => x.includes('Late Macro'))) live.triggers.push(`${coach.name}: +3.0 Late Macro`);
    }
    if (perk === 'OBJ_BOOST' && STATE.stance === 'OBJ') {
      edge += 3.0;
      if (!live.triggers.some((x) => x.includes('Lord Control'))) live.triggers.push(`${coach.name}: +3.0 Lord Control`);
    }
    if (perk === 'LANE_FOCUS' && laneDiff > 0) {
      edge += 2.2;
      if (!live.triggers.some((x) => x.includes('Diff'))) live.triggers.push(`${coach.name}: +2.2 ${STATE.focusRole} Diff`);
    }
    if (perk === 'STREAK' && m.uTeam.streak > 0) edge += Math.min(3.5, m.uTeam.streak * 0.8);
  }

  // Opponent's lane focus & coach perk (same rules as quick sim, on the live 0.85 scale)
  const oppMods = getAiSideMods(m.opp, uStats.roleRatings, uStats.total, m.context, isDecider, 0.85);
  edge -= oppMods.mod;
  oppMods.triggers.forEach((tr) => {
    if (!live.triggers.includes(tr)) live.triggers.push(tr);
  });

  const pm = evalPhaseMatchup(phase, STATE.plan[phase], ep[phase]);
  edge += pm.bonus;
  edge += ((STATE.fam[phase] || 50) - 50) / 30;
  edge += (m.scoutLevel || 0) / 50;

  const tb = m.talkBuff;
  edge += (tb.power || 0) + (tb[phase] || 0) + (isDecider ? tb.clutch || 0 : 0);

  if (live.activeShout && live.sec <= live.activeShout.untilSec) {
    edge += (live.activeShout.eff.power || 0) + (live.activeShout.eff.aggro || 0) * 0.5;
    if (live.activeShout.eff.def && live.goldU < live.goldO) edge += live.activeShout.eff.def;
  }

  // Gold Snowball translates meaningfully into combat power (stronger in Mid, slightly diluted at full-build Late)
  const goldDivisor = LIVE_CAL.goldDivisor[phase];
  edge += clamp((live.goldU - live.goldO) / goldDivisor, -LIVE_CAL.goldEdgeCap, LIVE_CAL.goldEdgeCap);
  edge += live.momentum * LIVE_CAL.momentumW;

  // Rule 05 Decisive Draft Physics: Structural Comp + Hard Counters + Mastery + Alignment + Phase Power Curve
  const baseDraftAdv = draftEval ? draftEval.advantage : live.draftAdvantage || 0;
  edge += draftImpact(baseDraftAdv);
  if (draftEval) edge += brokenDraftEdge(draftEval.userComp.structuralPenalty, draftEval.oppComp.structuralPenalty);

  if (draftEval?.phaseEdge) {
    const pMult = phase === 'late' ? 1.35 : phase === 'early' ? 1.15 : 1.05;
    edge += draftEval.phaseEdge[phase] * pMult;
  }

  // Frontline / CC deficit hurts even harder in Mid & Late 5v5 River/Lord fights
  if (draftEval && phase !== 'early') {
    if (draftEval.userComp.frontlineCount === 0 && draftEval.oppComp.frontlineCount >= 1) edge -= 3.2;
    if (draftEval.oppComp.frontlineCount === 0 && draftEval.userComp.frontlineCount >= 1) edge += 3.2;
  }

  // Individual attributes: form swing (consistency), phase strengths, clutch
  if (live.perfU && live.perfO) edge += attributeEdge(live.perfU, live.perfO, phase, isDecider) * 0.72;
  // Personality when behind or when much is at stake (engine/pressure.ts)
  edge += livePressureEdge(m) * 0.72;

  // Opponent's style-bonus change when it adapted its stance to counter us
  edge -= m.oppStanceDelta ?? 0;

  // Hidden game flow for this phase (see LIVE_CAL.flowSd)
  edge += live.flow?.[phase] ?? 0;
  // Player instructions (phase profile, fit, stance coherence, lane duels, pressing target)
  edge += live.instrEdge?.[phase] ?? 0;

  if (m.timeoutActiveForGame) edge += 2.2;
  if (live.mapMechanic?.id === 'REVEALING_WISPS') {
    const avgMacro =
      STATE.roster
        .slice(0, 5)
        .reduce((acc, p) => acc + (p?.attrs?.macro ?? p?.rating ?? 80), 0) / 5;
    edge += clamp((avgMacro - m.opp.power) * 0.12, -0.7, 0.7);
  }

  const uWave = draftEval?.userComp.avgWaveClear ?? 3.2;
  const oWave = draftEval?.oppComp.avgWaveClear ?? 3.2;
  const uPush = draftEval?.userComp.avgPushPower ?? 3.0;
  const oPush = draftEval?.oppComp.avgPushPower ?? 3.0;

  if (phase === 'late' && STATE.plan.late === 'HIGHGROUND' && live.turretsO >= 6) {
    edge += 2.2 + (uWave >= 3.8 ? 1.4 : uWave < 2.6 ? -1.2 : 0);
  }

  return { edge, phase, uStats, uPush, oPush, uWave, oWave };
}

function creditLiveKills(live: LiveGameState, team: 'U' | 'O', count: number, focusRole: Role): void {
  const rng = STATE.rng;
  for (let i = 0; i < count; i++) {
    if (team === 'U') {
      live.killsU++;
      // Killer: role share × mechanics × form; victims: low mechanics/consistency & bad form
      const weights = live.pStats.map((ps, j) => killWeight(live.perfU?.slots[j], ps.role, ps.role === focusRole ? 1.3 : 0) * (getInstruction(live.instrU?.[j])?.killMult ?? 1));
      const kIdx = pickWeighted(weights, rng);
      live.pStats[kIdx].k++;
      live.pStats[kIdx].rating = +clamp(live.pStats[kIdx].rating + 0.38, 4.5, 10.0).toFixed(1);
      pickAssists(live.pStats.map((_, j) => live.perfU?.slots[j]?.attrs.teamfight ?? 80), kIdx, rng).forEach((aIdx) => {
        live.pStats[aIdx].a++;
        live.pStats[aIdx].rating = +clamp(live.pStats[aIdx].rating + 0.14, 4.5, 10.0).toFixed(1);
      });
      if (live.oppPStats.length === 5) {
        const odIdx = pickWeighted(live.oppPStats.map((ps, j) => deathWeight(live.perfO?.slots[j], ps.role) * (getInstruction(live.instrO?.[j])?.deathMult ?? 1) * (STATE.oppTarget === ps.role ? 1.3 : 1)), rng);
        live.oppPStats[odIdx].d++;
        live.oppPStats[odIdx].rating = +clamp(live.oppPStats[odIdx].rating - 0.28, 4.5, 10.0).toFixed(1);
        if (live.heroPosO[odIdx]) live.heroPosO[odIdx].alive = false;
      }
    } else {
      live.killsO++;
      const dIdx = pickWeighted(live.pStats.map((ps, j) => deathWeight(live.perfU?.slots[j], ps.role) * (getInstruction(live.instrU?.[j])?.deathMult ?? 1)), rng);
      live.pStats[dIdx].d++;
      live.pStats[dIdx].rating = +clamp(live.pStats[dIdx].rating - 0.28, 4.5, 10.0).toFixed(1);
      if (live.heroPosU[dIdx]) live.heroPosU[dIdx].alive = false;
      if (live.oppPStats.length === 5) {
        const oWeights = live.oppPStats.map((ps, j) => killWeight(live.perfO?.slots[j], ps.role, 0) * (getInstruction(live.instrO?.[j])?.killMult ?? 1) * (STATE.oppTarget === ps.role ? 0.7 : 1));
        const okIdx = pickWeighted(oWeights, rng);
        live.oppPStats[okIdx].k++;
        live.oppPStats[okIdx].rating = +clamp(live.oppPStats[okIdx].rating + 0.38, 4.5, 10.0).toFixed(1);
        // Assists by the same rule for both sides; only the first moves the opponent's rating
        pickAssists(live.oppPStats.map((_, j) => live.perfO?.slots[j]?.attrs.teamfight ?? 80), okIdx, rng).forEach((oaIdx, n) => {
          live.oppPStats[oaIdx].a++;
          if (n === 0) live.oppPStats[oaIdx].rating = +clamp(live.oppPStats[oaIdx].rating + 0.14, 4.5, 10.0).toFixed(1);
        });
      }
    }
  }
}

function resolvePitTick(m: ActiveMatchState, info: LiveEdgeInfo): void {
  const live = m.live!;
  const pit = live.pitState!;
  const rng = STATE.rng;
  const uStats = info.uStats;
  const objFam = STATE.fam.obj || 50;
  const shoutObj = live.activeShout && live.sec <= live.activeShout.untilSec ? live.activeShout.eff.obj || 0 : 0;
  const talkObj = m.talkBuff.obj || 0;
  const perkObj = STATE.coach && STATE.coach.perkId === 'OBJ_BOOST' ? 2.0 : 0;
  const jglDiffBase = ((uStats.roleRatings.JGL || 85) - (m.opp.roleRatings?.JGL ?? m.opp.power)) * 0.22;
  const objAttr = live.perfU && live.perfO ? objectiveAttrEdge(live.perfU, live.perfO, live.sec >= 720) : 0;
  const jglDiff = jglDiffBase + objAttr;
  const roamMidDiff = (((uStats.roleRatings.ROAM || 85) + (uStats.roleRatings.MID || 85)) / 2 - m.opp.power) * 0.18 + objAttr;

  if (pit.type === 'TURTLE') {
    const call = STATE.plan.turtle;
    const healTurtleGold = live.mapMechanic?.id === 'HEALING_TURTLE' ? 200 : 0;
    const healTurtleMom = live.mapMechanic?.id === 'HEALING_TURTLE' ? 0.6 : 0;
    if (call === 'TRADE') {
      live.turtlesO++;
      live.goldO += 1100 + healTurtleGold;
      live.goldU += 1250 + (live.mapMechanic?.id === 'GOLDEN_TURRET' ? 250 : 0);
      if (live.turretsU < 9) live.turretsU++;
      live.markers.push({ sec: live.sec, icon: '🐢', team: 'O' });
      live.lastFlash = { x: 0.34, y: 0.36, color: '#fbbf24', label: '🐢 TRADE', sec: live.sec };
      say('N', 'turtle_trade', `🔄 Cross-Map Trade! ${m.opp.short} takes Turtle, while ${m.uTeam.short} takes a Turret & +1.25k Gold safely!`, true, { chips: [`Turret ${live.turretsU}/9`] });
      live.pitState = null;
      return;
    }
    if (call === 'STEAL') {
      const stealProb = clamp(0.24 + (objFam - 50) * 0.004 + jglDiff * 0.04 + shoutObj * 0.03 + talkObj * 0.02, 0.14, 0.55);
      if (rng() < stealProb) {
        live.turtlesU++;
        live.goldU += 1350 + healTurtleGold;
        live.momentum = clamp(live.momentum + 2.5 + healTurtleMom, -10, 10);
        creditLiveKills(live, 'U', 1, 'JGL');
        live.pStats[1].rating = +clamp(live.pStats[1].rating + 0.7, 4.5, 10).toFixed(1);
        live.markers.push({ sec: live.sec, icon: '🐢', team: 'U' });
        live.lastFlash = { x: 0.34, y: 0.36, color: '#00e5ff', label: '🐢 STEAL!', sec: live.sec };
        say('U', 'turtle_steal', `🎯 RETRIBUTION STEAL! ${live.pStats[1].name} snatches Turtle right from ${m.opp.short}!`, true);
      } else {
        live.turtlesO++;
        live.goldO += 1150 + healTurtleGold;
        if (rng() < 0.35) creditLiveKills(live, 'O', 1, 'JGL');
        live.markers.push({ sec: live.sec, icon: '🐢', team: 'O' });
        live.lastFlash = { x: 0.34, y: 0.36, color: '#f43f5e', label: '🐢 OPP', sec: live.sec };
        say('O', 'turtle_steal_fail', `🐢 Steal missed, ${m.opp.short} secures Turtle with minimal losses.`, false);
      }
      live.pitState = null;
      return;
    }
    if (call === 'DANCE' && pit.status === 'ACTIVE') {
      pit.status = 'DANCE1';
      live.lastFlash = { x: 0.34, y: 0.36, color: '#fbbf24', label: '💃 DANCE', sec: live.sec };
      say('N', 'turtle_dance', `💃 TURTLE DANCE! ${live.pStats[4].name} & ${live.pStats[0].name} zone river bushes, baiting ${m.opp.short} into a trap...`, true);
      return;
    }
    const danceBonus = call === 'DANCE' ? 1.4 + (objFam - 50) * 0.06 + roamMidDiff + (m.enemyPlan.turtle === 'CONTEST' ? 1.6 : 0) : 0;
    const objEdge = info.edge * 0.65 + danceBonus + jglDiff + shoutObj + talkObj + perkObj + (objFam - 50) * 0.04;
    const winProb = 1 / (1 + Math.exp(-objEdge / LIVE_CAL.pitTemp));
    // The side losing the fight can still Retribution-steal with a clutch jungler (liveMoments.ts)
    let uTakesTurtle = rng() < winProb;
    const turtleThief = rollObjectiveSteal(m, uTakesTurtle ? 'O' : 'U', rng);
    if (turtleThief) {
      uTakesTurtle = !uTakesTurtle;
    }
    if (uTakesTurtle) {
      live.turtlesU++;
      const kU = call === 'DANCE' ? 1 + (rng() < 0.65 ? 1 : 0) : 1;
      const kO = rng() < 0.35 ? 1 : 0;
      creditLiveKills(live, 'U', kU, 'JGL');
      creditLiveKills(live, 'O', kO, 'ROAM');
      live.goldU += 1350 + healTurtleGold + kU * 260;
      live.goldO += kO * 220;
      live.momentum = clamp(live.momentum + (call === 'DANCE' ? 2.6 : 1.9) + healTurtleMom, -10, 10);
      live.markers.push({ sec: live.sec, icon: '🐢', team: 'U' });
      live.lastFlash = { x: 0.34, y: 0.36, color: '#00e5ff', label: '🐢 TURTLE!', sec: live.sec };
      say(
        'U',
        turtleThief ? 'turtle_thief_U' : 'turtle_win',
        turtleThief ? `RETRIBUTION STEAL! ${turtleThief} snatches the Turtle at the last second!` : `${m.uTeam.short} wins the Turtle contest (${kU}-${kO} kills)!`,
        true,
        { facts: { dance: call === 'DANCE', sweepTurtle: live.turtlesU >= 2 && live.turtlesO === 0 }, slots: { pencuri: turtleThief ?? '' }, chips: [`Kill ${kU}-${kO}`, `Turtle ${live.turtlesU}-${live.turtlesO}`] }
      );
    } else {
      live.turtlesO++;
      const kO = 1 + (rng() < 0.5 ? 1 : 0);
      const kU = rng() < 0.35 ? 1 : 0;
      creditLiveKills(live, 'O', kO, 'JGL');
      creditLiveKills(live, 'U', kU, 'JGL');
      live.goldO += 1300 + healTurtleGold + kO * 250;
      live.goldU += kU * 220;
      live.momentum = clamp(live.momentum - 2.0 - healTurtleMom, -10, 10);
      live.markers.push({ sec: live.sec, icon: '🐢', team: 'O' });
      live.lastFlash = { x: 0.34, y: 0.36, color: '#f43f5e', label: '🐢 OPP', sec: live.sec };
      say(
        'O',
        turtleThief ? 'turtle_thief_O' : 'turtle_loss',
        turtleThief ? `RETRIBUTION STEAL! ${turtleThief} snatches the Turtle at the last second!` : `${m.opp.short} wins the Turtle pit (${kO}-${kU})!`,
        true,
        { facts: { dance: call === 'DANCE', sweptTurtle: live.turtlesO >= 2 && live.turtlesU === 0 }, slots: { pencuri: turtleThief ?? '' }, chips: [`Kill ${kU}-${kO}`, `Turtle ${live.turtlesU}-${live.turtlesO}`] }
      );
    }
    live.pitState = null;
    return;
  }

  // LORD & LORD DANCE SYSTEM
  const call = STATE.plan.lord;
  const tier: 1 | 2 | 3 = pit.lordTier || 1;
  const tierName = LORD_NAMES[tier];

  if (call === 'DANCE' && pit.status === 'ACTIVE') {
    pit.status = 'DANCE1';
    say('N', 'lord_dance1', `🐉 LORD DANCE PHASE 1: ${m.uTeam.short} pulls ${tierName} to 55% HP while ${live.pStats[4].name} & ${live.pStats[0].name} lock river vision!`, true, { slots: { lord: tierName } });
    return;
  }
  if (call === 'DANCE' && pit.status === 'DANCE1') {
    pit.status = 'DANCE2';
    say('N', 'lord_dance2', `🐉 LORD DANCE PHASE 2: ${m.opp.short} approaches — RESET Lord HP & spring the river bush trap!`, true, { slots: { lord: tierName } });
    return;
  }
  if (call === 'SPLIT' && pit.status === 'ACTIVE') {
    pit.status = 'DANCE2';
    say('N', 'lord_split', `🌊 WAVE SETUP: ${live.pStats[0].name} shoves sidelanes deep — forcing ${m.opp.short} to split before ${tierName}!`, true, { slots: { lord: tierName } });
    return;
  }

  if (call === 'STEAL') {
    const stealProb = clamp(0.22 + (objFam - 50) * 0.004 + jglDiff * 0.045 + shoutObj * 0.035 + talkObj * 0.025, 0.14, 0.52);
    if (rng() < stealProb) {
      live.lordsU++;
      live.goldU += 1800;
      live.momentum = clamp(live.momentum + 4.0, -10, 10);
      live.pStats[1].rating = +clamp(live.pStats[1].rating + 1.0, 4.5, 10).toFixed(1);
      live.lordMarch = { team: 'U', ticksLeft: 2, tier };
      live.markers.push({ sec: live.sec, icon: '🐉', team: 'U' });
      say('U', 'lord_steal', `🔥 MIRACLE RETRIBUTION STEAL! ${live.pStats[1].name} STEALS ${tierName.toUpperCase()}! The arena erupts!`, true, { slots: { lord: tierName } });
    } else {
      live.lordsO++;
      live.goldO += 1400;
      if (rng() < 0.45) creditLiveKills(live, 'O', 1, 'JGL');
      live.lordMarch = { team: 'O', ticksLeft: 2, tier };
      live.markers.push({ sec: live.sec, icon: '🐉', team: 'O' });
      say('O', 'lord_steal_fail', `🛡️ ${m.opp.short} secures ${tierName}, but 4 players of ${m.uTeam.short} survive for High Ground Defense!`, true, { slots: { lord: tierName } });
    }
    live.nextLordSec = live.sec + 240;
    live.pitState = null;
    return;
  }

  let callBonus = 0;
  if (call === 'DANCE') {
    callBonus = 1.6 + (objFam - 50) * 0.07 + roamMidDiff + (m.enemyPlan.lord === 'BURST' || m.enemyPlan.lord === 'CONTEST_TF' ? 2.0 : 0);
  } else if (call === 'BURST') {
    callBonus = jglDiff * 1.4 + (m.enemyPlan.lord === 'SPLIT' ? 2.2 : -0.6);
  } else if (call === 'SPLIT') {
    callBonus = 1.8 + (STATE.fam.late - 50) * 0.04 + (m.enemyPlan.lord === 'DANCE' ? 1.8 : -0.5);
  } else if (call === 'CONTEST_TF') {
    callBonus = 0.8 + (m.enemyPlan.lord === 'BURST' ? 2.2 : 0);
  }

  const lordEdge = info.edge * 0.68 + callBonus + jglDiff + shoutObj + talkObj + perkObj + (objFam - 50) * 0.04;
  const winProb = 1 / (1 + Math.exp(-lordEdge / (LIVE_CAL.pitTemp + 0.2)));
  let uTakesLord = rng() < winProb;
  const lordThief = rollObjectiveSteal(m, uTakesLord ? 'O' : 'U', rng);
  if (lordThief) {
    uTakesLord = !uTakesLord;
  }
  if (uTakesLord) {
    live.lordsU++;
    const kU = call === 'DANCE' || call === 'CONTEST_TF' ? 2 + Math.floor(rng() * 2) + (rng() < 0.25 ? 1 : 0) : 1 + Math.floor(rng() * 2);
    const kO = call === 'DANCE' ? (rng() < 0.45 ? 1 : 0) : Math.floor(rng() * 2);
    creditLiveKills(live, 'U', Math.min(5, kU), STATE.focusRole);
    creditLiveKills(live, 'O', kO, 'ROAM');
    live.goldU += 1900 + kU * 320;
    live.goldO += kO * 280;
    live.momentum = clamp(live.momentum + 3.4, -10, 10);
    live.lordMarch = { team: 'U', ticksLeft: 2, tier };
    live.markers.push({ sec: live.sec, icon: '🐉', team: 'U' });
    live.lastFlash = { x: 0.66, y: 0.64, color: '#00e5ff', label: '🐉 LORD!', sec: live.sec };
    const isWipe = kU >= 4;
    say(
      'U',
      lordThief ? 'lord_thief_U' : 'lord_win',
      lordThief ? `RETRIBUTION STEAL! ${lordThief} steals the Lord!` : `${m.uTeam.short} secures ${tierName} (${kU}-${kO} fight)! Preparing base siege!`,
      true,
      { facts: { dance: call === 'DANCE', wipe: isWipe }, slots: { lord: tierName, pencuri: lordThief ?? '' }, chips: [`Kill ${kU}-${kO}`, `Lord ${live.lordsU}-${live.lordsO}`] }
    );
  } else {
    live.lordsO++;
    const kO = 2 + Math.floor(rng() * 2);
    const kU = rng() < 0.55 ? 1 : 0;
    creditLiveKills(live, 'O', Math.min(5, kO), 'GOLD');
    creditLiveKills(live, 'U', kU, STATE.focusRole);
    live.goldO += 1850 + kO * 300;
    live.goldU += kU * 260;
    live.momentum = clamp(live.momentum - 3.2, -10, 10);
    live.lordMarch = { team: 'O', ticksLeft: 2, tier };
    live.markers.push({ sec: live.sec, icon: '🐉', team: 'O' });
    live.lastFlash = { x: 0.66, y: 0.64, color: '#f43f5e', label: '🐉 OPP LORD', sec: live.sec };
    say(
      'O',
      lordThief ? 'lord_thief_O' : 'lord_loss',
      lordThief ? `RETRIBUTION STEAL! ${lordThief} steals the Lord!` : `Danger! ${m.opp.short} wins ${tierName} (${kO}-${kU}) and marches forward!`,
      true,
      { facts: { dance: call === 'DANCE' }, slots: { lord: tierName, pencuri: lordThief ?? '' }, chips: [`Kill ${kU}-${kO}`, `Lord ${live.lordsU}-${live.lordsO}`] }
    );
  }
  live.nextLordSec = live.sec + 240;
  live.pitState = null;
}

/** One step of 15 seconds. With `watched` the fall of a base stays on screen for one more step. */
export function tickLiveGame(watched = false): void {
  const m = STATE.match;
  if (!m || m.phase !== 'LIVE' || !m.live || m.live.done) {
    stopLiveTimer();
    return;
  }
  const live = m.live;
  if (live.baseHpO <= 0 || live.baseHpU <= 0) {
    finishLiveGame(live.baseHpO <= 0 ? 'U' : 'O');
    return;
  }
  const rng = STATE.rng;
  live.sec += 15;
  if (live.shoutCd > 0) live.shoutCd = Math.max(0, live.shoutCd - 15);
  if (live.activeShout && live.sec > live.activeShout.untilSec) live.activeShout = null;
  live.momentum *= 0.92;

  const info = calcLiveEdge(m);
  const phase = info.phase;
  tellPressure(m);
  live.pressureSum = (live.pressureSum ?? 0) + livePressureEdge(m);
  live.pressureTicks = (live.pressureTicks ?? 0) + 1;

  const baseIncome = phase === 'early' ? 350 : phase === 'mid' ? 460 : 540;
  const uFarmMult = phase === 'early' && STATE.plan.early === 'FREEZE' ? 1.09 : phase === 'mid' && STATE.plan.mid === 'SPLIT' ? 1.07 : 1.0;
  const oFarmMult = phase === 'early' && m.enemyPlan.early === 'FREEZE' ? 1.08 : 1.0;
  const incomeSwing = clamp(info.edge * LIVE_CAL.incomeEdgeMult, -LIVE_CAL.incomeEdgeCap, LIVE_CAL.incomeEdgeCap);
  live.goldU += Math.round(baseIncome * uFarmMult + incomeSwing);
  live.goldO += Math.round(baseIncome * oFarmMult - incomeSwing);
  if (live.sec === 360) live.goldAt5 = live.goldU - live.goldO;

  // Turtle Spawn alerts & spawns (2:00, 4:00, 6:00)
  const turtleTimes = [120, 240, 360];
  if (live.nextTurtleIdx < 3) {
    const tt = turtleTimes[live.nextTurtleIdx];
    if (live.sec === tt - 30 && !live.pitState) {
      live.pitState = { type: 'TURTLE', status: 'UPCOMING', spawnSec: tt };
      say('N', 'turtle_soon', `⏳ Turtle #${live.nextTurtleIdx + 1} spawns in 30s! Active call: ${optLabel('turtle', STATE.plan.turtle)}`, true, { chips: [stripIcon(optLabel('turtle', STATE.plan.turtle))] });
      if (STATE.autoPause && !STATE.livePaused) {
        STATE.livePaused = true;
        live.pauseNotice = L('Turtle hampir muncul. Periksa rencananya, lalu lanjutkan.', 'Turtle is about to spawn. Check the call, then resume.');
        stopLiveTimer();
      }
    } else if (live.sec >= tt && live.pitState && live.pitState.type === 'TURTLE' && live.pitState.status === 'UPCOMING') {
      live.pitState.status = 'ACTIVE';
      live.nextTurtleIdx++;
    }
  }

  // Lord Spawn alerts & spawns (8:00, +4:00 after slain)
  if (live.sec === live.nextLordSec - 30 && !live.pitState) {
    const lordTier: 1 | 2 | 3 = live.nextLordSec >= 1080 ? 3 : live.nextLordSec >= 720 ? 2 : 1;
    live.pitState = { type: 'LORD', status: 'UPCOMING', spawnSec: live.nextLordSec, lordTier };
    say('N', 'lord_soon', `⏳ ${lordTier === 3 ? 'Evolved ' : lordTier === 2 ? 'Enhanced ' : ''}Lord spawns in 30s! Active call: ${optLabel('lord', STATE.plan.lord)}`, true, { chips: [stripIcon(optLabel('lord', STATE.plan.lord))] });
    if (STATE.autoPause && !STATE.livePaused) {
      STATE.livePaused = true;
      live.pauseNotice = L('Lord hampir muncul. Periksa rencananya, lalu lanjutkan.', 'Lord is about to spawn. Check the call, then resume.');
      stopLiveTimer();
    }
  } else if (live.sec >= live.nextLordSec && live.pitState && live.pitState.type === 'LORD' && live.pitState.status === 'UPCOMING') {
    live.pitState.status = 'ACTIVE';
  }

  // Phase transition alerts (Early 0-6m -> Mid 6-12m -> Late 12m+)
  if (live.sec === 360) {
    say('N', 'phase_mid', `ENTERING MID GAME (06:00) — Snowball & Turret Control | Plan: ${optLabel('mid', STATE.plan.mid)}`, true, { chips: [stripIcon(optLabel('mid', STATE.plan.mid))] });
  }
  if (live.sec === 720) {
    say('N', 'phase_late', `ENTERING LATE GAME (12:00) — Evolved Lord & Full-Build Fights | Plan: ${optLabel('late', STATE.plan.late)}`, true, { chips: [stripIcon(optLabel('late', STATE.plan.late))] });
    if (STATE.autoPause && !STATE.livePaused && !live.pitState) {
      STATE.livePaused = true;
      live.pauseNotice = L('Memasuki fase akhir. Periksa rencananya sebelum melanjutkan.', 'Entering the late game. Check the plan before resuming.');
      stopLiveTimer();
    }
  }

  // Surface strong game-flow swings so momentum shifts read as play, not dice
  if (live.flow && (live.sec === 15 || live.sec === 360 || live.sec === 720)) {
    const fl = live.flow[phase];
    if (Math.abs(fl) >= LIVE_CAL.flowSd * 1.3) {
      const side = fl > 0 ? m.uTeam.short : m.opp.short;
      say(fl > 0 ? 'U' : 'O', fl > 0 ? 'flow_U' : 'flow_O', `📈 The ${phase} game tempo swings toward ${side}: their comms & execution are clicking!`, true);
    }
  }

  // Priority 1: Active Pit Resolution
  if (live.pitState && live.pitState.status !== 'UPCOMING') {
    resolvePitTick(m, info);
  }
  // Priority 2: Active Lord March Siege
  else if (live.lordMarch) {
    const lm = live.lordMarch;
    lm.ticksLeft--;
    const tierDmg = lm.tier === 3 ? 46 : lm.tier === 2 ? 30 : 14;
    if (lm.team === 'U') {
      const tGain = Math.min(9 - live.turretsU, lm.tier >= 2 ? 2 : 1);
      live.turretsU += tGain;
      live.goldU += tGain * 450;
      let baseDmg = 0;
      const enemyHgMult = info.oWave >= 3.8 ? 0.82 : info.oWave < 2.6 ? 1.22 : 1.0;
      const snowballSiege = live.sec >= 540 && live.turretsU >= 6 && live.goldU - live.goldO >= 4200;
      if (live.turretsU >= 7 || (lm.tier >= 2 && live.turretsU >= 6) || snowballSiege) {
        const cloudDef = live.mapMechanic?.id === 'FLYING_CLOUD' ? 0.85 : 1.0;
        baseDmg = Math.round((tierDmg + Math.max(0, Math.round(info.edge * 1.9)) + (live.turretsU >= 9 ? 22 : 0) + (snowballSiege ? 14 : 0)) * cloudDef * enemyHgMult);
        live.baseHpO = clamp(live.baseHpO - baseDmg, 0, 100);
      }
      live.lastFlash = { x: 0.86, y: 0.14, color: '#00e5ff', label: '🏰 SIEGE', sec: live.sec };
      say('U', baseDmg > 0 ? 'march_U_base' : 'march_U', baseDmg > 0 ? `Lord crashes into ${m.opp.short}'s Base! (+${tGain} Turret, Enemy Base HP → ${live.baseHpO}%)` : `Lord pushes lane & destroys ${tGain} ${m.opp.short} Turret(s)!`, true, {
        slots: { lord: LORD_NAMES[lm.tier] },
        chips: [`Turret ${live.turretsU}/9`, baseDmg > 0 && `Base ${m.opp.short} ${live.baseHpO}%`]
      });
    } else {
      const userHgMult = info.uWave >= 3.8 ? 0.82 : info.uWave < 2.6 ? 1.22 : 1.0;
      const hgDef = (STATE.plan.late === 'HIGHGROUND' ? 0.62 : 1.0) * (live.mapMechanic?.id === 'FLYING_CLOUD' ? 0.85 : 1.0) * userHgMult;
      const tGain = Math.min(9 - live.turretsO, lm.tier >= 2 ? 2 : 1);
      live.turretsO += tGain;
      live.goldO += tGain * 420;
      let baseDmg = 0;
      const oppSnowballSiege = live.sec >= 540 && live.turretsO >= 6 && live.goldO - live.goldU >= 4200;
      if (live.turretsO >= 7 || (lm.tier >= 2 && live.turretsO >= 6) || oppSnowballSiege) {
        baseDmg = Math.round((tierDmg + Math.max(0, -info.edge * 1.9) + (live.turretsO >= 9 ? 22 : 0) + (oppSnowballSiege ? 14 : 0)) * hgDef);
        live.baseHpU = clamp(live.baseHpU - baseDmg, 0, 100);
      }
      live.lastFlash = { x: 0.14, y: 0.86, color: '#f43f5e', label: '🚨 BASE', sec: live.sec };
      say('O', baseDmg > 0 ? 'march_O_base' : 'march_O', baseDmg > 0 ? `Enemy Lord sieges our Base! (Base HP → ${live.baseHpU}%)` : `Enemy Lord takes ${tGain} of our Turret(s)!`, true, {
        facts: { highground: STATE.plan.late === 'HIGHGROUND' },
        slots: { lord: LORD_NAMES[lm.tier] },
        chips: [`Turret ${m.opp.short} ${live.turretsO}/9`, baseDmg > 0 && `Base ${m.uTeam.short} ${live.baseHpU}%`]
      });
    }
    if (lm.ticksLeft <= 0) live.lordMarch = null;
  }
  // Priority 3: Skirmishes, Ganks, Picks, Split Push & Late Base Fights
  else {
    // Drawn one step ahead, so that the players are there when it starts
    const spot = live.brawl !== undefined ? live.brawl : drawBrawl(m, live, phase);
    if (spot) {
      // Individual moments (outplay / misplay by a named player) swing single fights — liveMoments.ts
      const moment = rollFightMoment(m, rng);
      const winProb = 1 / (1 + Math.exp(-(info.edge + (moment?.shift ?? 0)) / LIVE_CAL.fightTemp));
      const uWins = rng() < winProb;
      if (moment) {
        const sideWon = (moment.side === 'U') === uWins;
        applyMomentToStats(m, moment, sideWon);
        const actor = (moment.side === 'U' ? live.pStats : live.oppPStats)[moment.idx];
        const hero = actor?.heroName && actor.heroName !== '-' ? actor.heroName : '';
        const outplay = moment.kind === 'OUTPLAY';
        say(moment.side, outplay ? (sideWon ? 'outplay_won' : 'outplay_lost') : sideWon ? 'misplay_covered' : 'misplay_lost', momentText(m, moment, sideWon), Math.abs(moment.shift) >= 7, {
          facts: { withHero: Boolean(hero) },
          slots: { siapa: actor?.name ?? '', heroSiapa: hero, timnya: moment.side === 'U' ? m.uTeam.short : m.opp.short, seberang: moment.side === 'U' ? m.opp.short : m.uTeam.short }
        });
        live.momentsNet = +((live.momentsNet ?? 0) + moment.shift).toFixed(2);
      }
      const lateScale = live.sec >= 1080 ? 1.45 : 1.0;

      if (uWins) {
        const k = phase === 'early' ? 1 : phase === 'mid' ? 1 + (rng() < 0.35 ? 1 : 0) : 1 + Math.floor(rng() * 3);
        const kBack = rng() < 0.30 ? 1 : 0;
        const before = snapshotKills(live);
        creditLiveKills(live, 'U', Math.min(5, k), STATE.focusRole);
        const detail = killDetails(live, before, 'U');
        creditLiveKills(live, 'O', kBack, 'ROAM');
        live.goldU += k * 300 + fightBounty(live.goldU, live.goldO) + (STATE.plan.early === 'PLATES' && phase === 'early' ? 350 : 0);
        live.momentum = clamp(live.momentum + 1.0, -10, 10);

        let turretFell = false;
        let baseHit = false;
        const maxEarlyTurrets = live.sec < 480 ? 5 : 9;
        const pushBonusU = (info.uPush - 3.0) * 0.08;
        const pushChance = clamp((phase === 'early' && STATE.plan.early === 'PLATES' ? 0.44 : phase === 'early' ? 0.25 : phase === 'mid' ? 0.45 : 0.62) + pushBonusU, 0.14, 0.85);
        if (rng() < pushChance && live.turretsU < maxEarlyTurrets) {
          live.turretsU++;
          live.goldU += 440 + (live.sec < 480 && live.mapMechanic?.id === 'GOLDEN_TURRET' ? 250 : 0);
          live.markers.push({ sec: live.sec, icon: '🏰', team: 'U' });
          turretFell = true;
        }
        live.lastFlash = {
          x: spot.x,
          y: spot.y,
          color: '#00e5ff',
          label: k >= 3 ? `💥 ${k}K` : '⚔️',
          sec: live.sec
        };
        const earlyCloseU = live.sec >= 630 && live.turretsU >= 6 && live.goldU - live.goldO >= 4500;
        if ((live.turretsU >= 7 && live.sec >= 720) || (live.turretsU >= 9 && live.sec >= 600) || earlyCloseU) {
          const enemyWaveMult = info.oWave >= 3.8 ? 0.84 : info.oWave < 2.6 ? 1.2 : 1.0;
          const dmg = Math.round((16 + k * 7 + (live.turretsU >= 9 ? 18 : 0) + (earlyCloseU ? 14 : 0)) * lateScale * enemyWaveMult);
          live.baseHpO = clamp(live.baseHpO - dmg, 0, 100);
          baseHit = true;
        }
        if (k >= 4) live.markers.push({ sec: live.sec, icon: '💀', team: 'U' });

        say('U', `kill.U.${phase}`, `${m.uTeam.short} wins the ${phase}-game fight (${k}-${kBack})${turretFell ? ', turret down' : ''}${baseHit ? `, ${m.opp.short} Base ${live.baseHpO}%` : ''}`, k >= 3 || live.baseHpO < 50, {
          facts: { ...detail.facts, wipe: k >= 3, turret: turretFell, base: baseHit },
          slots: detail.slots,
          chips: [`Kill ${k}-${kBack}`, turretFell && `Turret ${live.turretsU}/9`, baseHit && `Base ${m.opp.short} ${live.baseHpO}%`]
        });
      } else {
        const k = phase === 'early' ? 1 : phase === 'mid' ? 1 + (rng() < 0.35 ? 1 : 0) : 1 + Math.floor(rng() * 3);
        const kBack = rng() < 0.30 ? 1 : 0;
        const before = snapshotKills(live);
        creditLiveKills(live, 'O', Math.min(5, k), 'GOLD');
        const detail = killDetails(live, before, 'O');
        creditLiveKills(live, 'U', kBack, STATE.focusRole);
        live.goldO += k * 300 + fightBounty(live.goldO, live.goldU);
        live.momentum = clamp(live.momentum - 1.0, -10, 10);

        let turretFell = false;
        let baseHit = false;
        const maxEarlyTurrets = live.sec < 480 ? 5 : 9;
        const pushBonusO = (info.oPush - 3.0) * 0.08;
        const oppPushChance = clamp((phase === 'early' ? 0.25 : phase === 'mid' ? 0.45 : 0.62) + pushBonusO, 0.14, 0.85);
        if (rng() < oppPushChance && live.turretsO < maxEarlyTurrets) {
          live.turretsO++;
          live.goldO += 420 + (live.sec < 480 && live.mapMechanic?.id === 'GOLDEN_TURRET' ? 250 : 0);
          live.markers.push({ sec: live.sec, icon: '🏰', team: 'O' });
          turretFell = true;
        }
        live.lastFlash = {
          x: spot.x,
          y: spot.y,
          color: '#f43f5e',
          label: k >= 3 ? `💥 ${k}K` : '⚠️',
          sec: live.sec
        };
        const earlyCloseO = live.sec >= 630 && live.turretsO >= 6 && live.goldO - live.goldU >= 4500;
        if ((live.turretsO >= 7 && live.sec >= 720) || (live.turretsO >= 9 && live.sec >= 600) || earlyCloseO) {
          const userWaveMult = info.uWave >= 3.8 ? 0.84 : info.uWave < 2.6 ? 1.2 : 1.0;
          const hgDef = (STATE.plan.late === 'HIGHGROUND' ? 0.65 : 1.0) * userWaveMult;
          const dmg = Math.round((16 + k * 7 + (live.turretsO >= 9 ? 18 : 0) + (earlyCloseO ? 14 : 0)) * lateScale * hgDef);
          live.baseHpU = clamp(live.baseHpU - dmg, 0, 100);
          baseHit = true;
        }
        if (k >= 4) live.markers.push({ sec: live.sec, icon: '💀', team: 'O' });
        say('O', `kill.O.${phase}`, `${m.opp.short} wins the ${phase}-game fight (${k}-${kBack})${turretFell ? ', our turret falls' : ''}${baseHit ? `, our Base ${live.baseHpU}%` : ''}`, k >= 3 || live.baseHpU < 50, {
          facts: { ...detail.facts, wipe: k >= 3, turret: turretFell, base: baseHit },
          slots: detail.slots,
          chips: [`Kill ${kBack}-${k}`, turretFell && `Turret ${m.opp.short} ${live.turretsO}/9`, baseHit && `Base ${m.uTeam.short} ${live.baseHpU}%`]
        });
      }
    }
  }

  if (live.sec >= 1260 && live.baseHpO > 0 && live.baseHpU > 0) {
    const winProb = 1 / (1 + Math.exp(-info.edge / 3.8));
    if (rng() < winProb) live.baseHpO = clamp(live.baseHpO - 35, 0, 100);
    else live.baseHpU = clamp(live.baseHpU - 35, 0, 100);
  }

  // Update 2D minimap positions, turret states & gold graph history
  syncTurretStates(live);
  live.brawl = drawBrawl(m, live, getCurrentPhase(live.sec + 15));
  updateMinimapPositions(m, live, phase);
  live.goldHistory.push({ sec: live.sec, diff: live.goldU - live.goldO });

  if (!watched && (live.baseHpO <= 0 || live.baseHpU <= 0)) {
    finishLiveGame(live.baseHpO <= 0 ? 'U' : 'O');
    return;
  }
  requestRender();
}

export function liveSkipToEnd(): void {
  const m = STATE.match;
  if (!m || m.phase !== 'LIVE' || !m.live) return;
  stopLiveTimer();
  const prevAP = STATE.autoPause;
  STATE.autoPause = false;
  STATE.livePaused = false;
  let guard = 0;
  while (m.phase === 'LIVE' && m.live && !m.live.done && guard++ < 220) {
    tickLiveGame();
  }
  STATE.autoPause = prevAP;
  requestRender();
}

export function finishLiveGame(winnerSide: 'U' | 'O'): void {
  stopLiveTimer();
  const m = STATE.match;
  if (!m || !m.live) return;
  const live = m.live;
  live.done = true;
  live.winner = winnerSide;
  const userWon = winnerSide === 'U';
  // The closing line talks about what was at stake before this game was decided
  const need = m.winsNeeded - 1;
  const seriesBefore = {
    decider: m.winsNeeded > 1 && m.uScore === need && m.oScore === need,
    matchpoint: m.uScore === need && m.oScore < need,
    matchpointAgainst: m.oScore === need && m.uScore < need
  };
  if (userWon) m.uScore++;
  else m.oScore++;

  const mins = Math.max(9, Math.round(live.sec / 60));
  const swings = live.goldHistory.map((p) => p.diff);
  say(winnerSide, userWon ? 'victory' : 'defeat', userWon ? `VICTORY! ${m.opp.short}'s Base falls at ${fmtClock(live.sec)}!` : `DEFEAT! Our Base falls at ${fmtClock(live.sec)}.`, true, {
    facts: {
      ...seriesBefore,
      wasBehind: Math.min(...swings) <= -4000,
      wasAhead: Math.max(...swings) >= 4000,
      baseHurtU: live.baseHpU < 45,
      baseHurtO: live.baseHpO < 45,
      quickGame: live.sec <= 720,
      longGame: live.sec >= 1140
    },
    chips: [`Menit ${fmtClock(live.sec)}`, `Seri ${m.uScore}-${m.oScore}`]
  });

  let mvp = `${m.opp.short} Star`;
  const bestOpp = [...(live.oppPStats || [])].sort((a, b) => b.rating - a.rating)[0];
  const enemyMvpHero = bestOpp?.heroName && bestOpp.heroName !== '-' ? bestOpp.heroName : undefined;
  if (userWon) {
    const best = [...live.pStats].sort((a, b) => b.rating - a.rating)[0];
    mvp = best ? `${best.fullName} (${best.heroName || best.role}, ${best.k}/${best.d}/${best.a}, ⭐${best.rating})` : 'MVP';
  } else if (bestOpp) {
    mvp = `${bestOpp.name} (${bestOpp.heroName || bestOpp.role}, ${bestOpp.k}/${bestOpp.d}/${bestOpp.a}, ⭐${bestOpp.rating})`;
  } else if (m.opp.rosterNames && m.opp.rosterNames.length) {
    mvp = m.opp.rosterNames[Math.floor(STATE.rng() * m.opp.rosterNames.length)].split(':')[1] || mvp;
  }

  const tips: CoachTip[] = [];
  if (!userWon && enemyMvpHero) {
    tips.push({
      cls: 'bad',
      txt: L(
        `${bestOpp?.name ?? m.opp.short} terlalu bebas dengan ${enemyMvpHero}. Pertimbangkan ban untuk ${enemyMvpHero} di draft berikutnya.`,
        `🎯 Enemy carry (${bestOpp?.name ?? m.opp.short}) dominated on ${enemyMvpHero}! Consider Target-Banning ${enemyMvpHero} in the next draft.`
      )
    });
  }
  if (live.draftAdvantage < -1.5) {
    tips.push({
      cls: 'bad',
      txt: L(
        `Draft ${m.uTeam.short} kalah sejak awal (${live.draftAdvantage.toFixed(1)}). Amankan hero andalan pemain lebih dulu, baru mencari counter.`,
        `📋 Outdrafted (${live.draftAdvantage.toFixed(1)} edge) — prioritize Signature Heroes & Counter-Picks in the next game!`
      )
    });
  }
  if (live.turtlesO > live.turtlesU) {
    tips.push({ cls: 'bad', txt: L(`Turtle lebih banyak jatuh ke ${m.opp.short} (${live.turtlesU}-${live.turtlesO}). Coba pancing mereka dengan Turtle Dance, atau tukar dengan turret.`, `🐢 Lost Turtle control (${live.turtlesU}-${live.turtlesO}) — try Turtle Dance or Cross-Map Trade.`) });
  }
  if (live.lordsO > live.lordsU) {
    tips.push({ cls: 'bad', txt: L(`Lord lebih sering menjadi milik ${m.opp.short} (${live.lordsU}-${live.lordsO}). Rapikan wave lebih dulu, dan jadwalkan latihan Turtle dan Lord.`, `🐉 Lost Lord control (${live.lordsU}-${live.lordsO}) — consider Lord Dance or 3-Lane Wave Setup.`) });
  }
  if (live.goldAt5 !== null && live.goldAt5 < -1100) {
    tips.push({ cls: 'bad', txt: L(`Fase awal berjalan buruk, tertinggal ${Math.abs(live.goldAt5)} gold. Coba rencana awal yang lebih aman.`, `⏱️ Fell ${Math.abs(live.goldAt5)} gold behind at 5m — adjust Early Gameplan (e.g. Safe Freeze or Gank).`) });
  }
  const worstP = [...live.pStats].sort((a, b) => a.rating - b.rating)[0];
  const sub = STATE.roster[5];
  if (worstP && worstP.rating < 6.4 && sub) {
    tips.push({ cls: 'bad', txt: L(`${worstP.name} kesulitan di game ini (rating ${worstP.rating}). Ajak dia bicara, atau beri kesempatan kepada ${sub.baseName}.`, `🔄 ${worstP.name} (${worstP.role}) struggled (Rating ${worstP.rating}) — consider subbing in ${sub.baseName} or giving an Individual Talk!`) });
  }
  if (userWon && live.lordsU >= 1) {
    tips.push({ cls: 'good', txt: L(`Rencana Lord ${m.uTeam.short} berhasil. ${m.opp.short} sudah melihatnya, jadi bersiaplah kalau mereka datang dengan jawaban.`, `✅ Lord setup (${optLabel('lord', STATE.plan.lord)}) worked great! Watch out for enemy adaptation next game.`) });
  }
  if (!tips.length) {
    tips.push({
      cls: userWon ? 'good' : 'bad',
      txt: userWon
        ? L('Tidak ada yang perlu diubah banyak. Jaga stamina, lalu lanjutkan.', '✅ Very solid team execution! Watch stamina & stay sharp.')
        : L('Jaraknya tidak jauh. Coba gaya bermain atau lane fokus yang berbeda.', '📋 Close battle — adapting Stance & Focus Lane can flip the series.')
    });
  }

  const stamDrain = Math.round(7 + mins * 0.25);
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    initPlayerDyn(p);
    if (idx < 5) {
      const ps = live.pStats[idx];
      p.stamina = clamp((p.stamina ?? 92) - stamDrain, 20, 100);
      p.sharpness = addSharpness(p.sharpness ?? 62, 3);
      const morShift = (userWon ? 5 : -6) + (ps.rating >= 8.2 ? 3 : ps.rating < 6.2 ? -3 : 0);
      p.morale = addMorale(p.morale ?? 74, morShift);
      p.formHistory!.push(ps.rating);
      if (p.formHistory!.length > 5) p.formHistory!.shift();
      if (!p.seasonRatings) p.seasonRatings = [];
      p.seasonRatings.push(ps.rating);
      p.gamesPlayed = (p.gamesPlayed ?? 0) + 1;
      speedUpSettling(p, GAME_DAYS);
      p.fatigue = 100 - (p.stamina ?? 92);
    } else {
      p.stamina = clamp((p.stamina ?? 92) + 6, 20, 100);
      p.fatigue = 100 - p.stamina;
    }
  });
  checkBurnoutAfterMatch(STATE.roster.slice(0, 5));
  // AI starters' ratings & appearances (form, rotation, development)
  getMatchStarters(m.opp).forEach((op, i) => recordAiPlayerGame(op, live.oppPStats[i]?.rating));

  // Rule 05 Post-Match Tactical Analyst Breakdown
  const draftEv = m.heroDraft?.evaluation ?? null;
  const uStatsFin = calcUserTeamStats();
  const rosterDiff = +((uStatsFin.total - m.opp.power - exPlayerEdge(m.opp)) * 0.72).toFixed(1);
  const stanceDiff = +getTacticalMatchup(STATE.stance, m.enemyPlan.stance).bonus.toFixed(1);
  const goldAt6 = live.goldAt5 ?? 0;
  const goldAt12Point = live.goldHistory.find((pt) => pt.sec >= 720);
  const goldAt12 = goldAt12Point ? goldAt12Point.diff : live.goldU - live.goldO;
  const finalGold = live.goldU - live.goldO;

  const phaseWinners: { early: 'U' | 'O' | 'EVEN'; mid: 'U' | 'O' | 'EVEN'; late: 'U' | 'O' | 'EVEN' } = {
    early: goldAt6 >= 600 ? 'U' : goldAt6 <= -600 ? 'O' : 'EVEN',
    mid: goldAt12 - goldAt6 >= 900 ? 'U' : goldAt12 - goldAt6 <= -900 ? 'O' : 'EVEN',
    late: finalGold - goldAt12 >= 900 || (live.sec >= 720 && userWon) ? 'U' : finalGold - goldAt12 <= -900 || (live.sec >= 720 && !userWon) ? 'O' : 'EVEN'
  };

  const tacticalBreakdown: TacticalBreakdownItem[] = [];
  if (draftEv) {
    const structNet = +(draftEv.userComp.structuralPenalty - draftEv.oppComp.structuralPenalty).toFixed(1);
    const warnSumId = draftEv.userComp.warnings.length
      ? draftEv.userComp.warnings.map((w) => w.textId).slice(0, 2).join('; ')
      : `Tidak ada kekurangan besar. Frontline ${draftEv.userComp.frontlineCount}, crowd control ${draftEv.userComp.totalCC} dari 25`;
    const warnSumEn = draftEv.userComp.warnings.length
      ? draftEv.userComp.warnings.map((w) => w.textEn).slice(0, 2).join('; ')
      : `Grade ${draftEv.userComp.grade} vs ${draftEv.oppComp.grade} — solid structure (${draftEv.userComp.frontlineCount} Frontline, CC ${draftEv.userComp.totalCC}/25)`;
    tacticalBreakdown.push({
      category: 'STRUCTURE',
      impact: structNet,
      labelId: `Susunan draft (${m.uTeam.short} ${draftEv.userComp.grade}, ${m.opp.short} ${draftEv.oppComp.grade})`,
      labelEn: `Draft Structure (${m.uTeam.short} ${draftEv.userComp.grade}, ${m.opp.short} ${draftEv.oppComp.grade})`,
      detailId: warnSumId,
      detailEn: warnSumEn
    });

    const counterMasteryNet = +(draftEv.counterScore * 0.62 + (draftEv.userProfScore - draftEv.oppProfScore) * 0.55).toFixed(1);
    tacticalBreakdown.push({
      category: 'COUNTER',
      impact: counterMasteryNet,
      labelId: 'Counter dan hero andalan',
      labelEn: 'Counter-Picks & Signature Hero Mastery',
      detailId: `Nilai counter ${draftEv.counterScore >= 0 ? '+' : ''}${draftEv.counterScore}, ${draftEv.userSignatureHits.length} pemain memakai hero andalannya`,
      detailEn: `Counters ${draftEv.counterScore >= 0 ? '+' : ''}${draftEv.counterScore} · ${draftEv.userSignatureHits.length} Signature picks`
    });

    const alignNet = +(draftEv.userComp.strategyAlignmentDelta - draftEv.oppComp.strategyAlignmentDelta + stanceDiff).toFixed(1);
    tacticalBreakdown.push({
      category: 'ALIGNMENT',
      impact: alignNet,
      labelId: 'Kecocokan draft dengan gaya main',
      labelEn: 'Draft-to-Strategy Alignment',
      detailId: `${draftEv.userComp.strategyAlignmentLabelId}. Gaya main ${I18N.id.styles[STATE.stance].name} melawan ${I18N.id.styles[m.enemyPlan.stance].name}, kecocokan ${m.opp.short} ${draftEv.oppComp.strategyAlignmentDelta >= 0 ? '+' : ''}${draftEv.oppComp.strategyAlignmentDelta.toFixed(1)}`,
      detailEn: `${draftEv.userComp.strategyAlignmentLabelEn} · Stance ${STATE.stance} vs ${m.enemyPlan.stance}`
    });

    const curveDominant =
      live.sec < 720
        ? +(draftEv.phaseEdge.early + draftEv.phaseEdge.mid).toFixed(1)
        : +draftEv.phaseEdge.late.toFixed(1);
    tacticalBreakdown.push({
      category: 'PHASE',
      impact: curveDominant,
      labelId: `Kekuatan di setiap fase (${mins} menit)`,
      labelEn: `3-Phase Power Curve (${mins} min)`,
      detailId: `Gold di menit 6: ${goldAt6 >= 0 ? '+' : ''}${(goldAt6 / 1000).toFixed(1)}k · Turret ${live.turretsU}-${live.turretsO} · Kurva ${draftEv.userComp.powerCurve.early}/${draftEv.userComp.powerCurve.mid}/${draftEv.userComp.powerCurve.late}`,
      detailEn: `Early 6m: ${goldAt6 >= 0 ? '+' : ''}${(goldAt6 / 1000).toFixed(1)}k gold · Turrets ${live.turretsU}-${live.turretsO} · Curve ${draftEv.userComp.powerCurve.early}/${draftEv.userComp.powerCurve.mid}/${draftEv.userComp.powerCurve.late}`
    });
  }

  const objImpact = +((live.turtlesU - live.turtlesO) * 1.4 + (live.lordsU - live.lordsO) * 3.2).toFixed(1);
  tacticalBreakdown.push({
    category: 'OBJECTIVES',
    impact: objImpact,
    labelId: 'Penguasaan Turtle dan Lord',
    labelEn: 'Objective Control (Turtle & Lord)',
    detailId: `Turtle ${live.turtlesU}-${live.turtlesO} · Lord ${live.lordsU}-${live.lordsO}`,
    detailEn: `Turtles ${live.turtlesU}-${live.turtlesO} · Lords ${live.lordsU}-${live.lordsO}`
  });

  tacticalBreakdown.push({
    category: 'ROSTER',
    impact: rosterDiff,
    labelId: 'Kualitas pemain',
    labelEn: 'Roster Quality & Mechanical Execution',
    detailId: `Power ${m.uTeam.short} ${uStatsFin.total}, ${m.opp.short} ${m.opp.power} · Chemistry ${STATE.teamChemistry ?? 72}%`,
    detailEn: `Power ${m.uTeam.short} ${uStatsFin.total}, ${m.opp.short} ${m.opp.power} · Chemistry ${STATE.teamChemistry ?? 72}%`
  });

  // Sort by biggest absolute swing so the #1 decisive reason sits at the top!
  tacticalBreakdown.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const gRec: GameResultRecord = {
    g: m.gameNum,
    winner: userWon ? 'USER' : m.opp.id,
    winnerName: userWon ? m.uTeam.short : m.opp.short,
    killsA: m.isA ? live.killsU : live.killsO,
    killsB: m.isA ? live.killsO : live.killsU,
    killsU: live.killsU,
    killsO: live.killsO,
    goldDiff: live.goldU - live.goldO,
    uTurrets: live.turretsU,
    oTurrets: live.turretsO,
    uTurtles: live.turtlesU,
    oTurtles: live.turtlesO,
    uLords: live.lordsU,
    oLords: live.lordsO,
    mins,
    moment: live.feed[1] ? live.feed[1].text : userWon ? 'Victory!' : 'Defeat',
    mvp,
    triggers: [...new Set(live.triggers)],
    tips,
    pStats: live.pStats,
    oppPStats: live.oppPStats,
    mapMechanic: live.mapMechanic ? L(live.mapMechanic.nameId, live.mapMechanic.nameEn) : undefined,
    draftAdvantage: live.draftAdvantage,
    userHeroes: live.pStats.map((p) => p.heroName || '-'),
    oppHeroes: (live.oppPStats || []).map((p) => p.heroName || '-'),
    enemyMvpHero,
    tacticalBreakdown,
    userCompGrade: draftEv?.userComp.grade,
    oppCompGrade: draftEv?.oppComp.grade,
    phaseWinners,
    goldU: live.goldU,
    goldO: live.goldO,
    goldFlow: live.goldHistory,
    goldMarks: live.markers
  };
  // Post-match analysis: factor breakdown (user perspective, edge points) — matchAnalysis.ts
  const avgPh = (r?: Record<GamePhase, number>) => (r ? (r.early + r.mid + r.late) / 3 : 0);
  const planAvg = (['early', 'mid', 'late'] as GamePhase[]).reduce((a, ph) => a + evalPhaseMatchup(ph, STATE.plan[ph], m.enemyPlan[ph]).bonus, 0) / 3;
  const oppModsFin = getAiSideMods(m.opp, uStatsFin.roleRatings, uStatsFin.total, m.context, false, 0.85);
  const factors = {
    SQUAD: rosterDiff,
    TACTICS: +(stanceDiff + planAvg - (m.oppStanceDelta ?? 0)).toFixed(2),
    COACH: +(-oppModsFin.mod).toFixed(2),
    DRAFT: +(draftImpact(live.draftAdvantage || 0) + (draftEv ? brokenDraftEdge(draftEv.userComp.structuralPenalty, draftEv.oppComp.structuralPenalty) : 0)).toFixed(2),
    INSTRUCTIONS: +avgPh(live.instrEdge).toFixed(2),
    FORM: +((live.perfU && live.perfO ? attributeEdge(live.perfU, live.perfO, 'all', false) * 0.72 : 0) + (live.momentsNet ?? 0) * 0.1 + ((live.pressureSum ?? 0) / Math.max(1, live.pressureTicks ?? 0)) * 0.72).toFixed(2),
    FLOW: +avgPh(live.flow).toFixed(2)
  };
  gRec.factors = factors;
  recordMatchLog({
    context: m.context,
    oppId: m.opp.id,
    oppShort: m.opp.short,
    mode: 'LIVE',
    won: userWon,
    factors,
    phaseWinners,
    objectives: [live.turtlesU, live.turtlesO, live.lordsU, live.lordsO],
    mins,
    players: live.pStats.map((ps, i) => ({ id: STATE.roster[i]?.id ?? ps.name, name: ps.name, role: ps.role, rating: ps.rating }))
  });
  if (m.context === 'REGULAR') {
    const liveSides: [BoxSide, BoxSide] = [
      { teamId: 'USER', kills: live.killsU, deaths: live.killsO, turtles: live.turtlesU, lords: live.lordsU, towers: live.turretsU, lines: liveLines(live.pStats, STATE.roster.slice(0, 5), 'USER') },
      { teamId: m.opp.id, kills: live.killsO, deaths: live.killsU, turtles: live.turtlesO, lords: live.lordsO, towers: live.turretsO, lines: liveLines(live.oppPStats, getMatchStarters(m.opp), m.opp.id) }
    ];
    recordSeasonGame(liveSides, userWon ? 0 : 1);
    logGame(liveSides, userWon ? 0 : 1, m.gameNum, mins, [{ stance: STATE.stance, ...STATE.plan }, { ...m.enemyPlan }], [m.heroDraft?.userBans ?? [], m.heroDraft?.oppBans ?? []]);
  }
  m.games.push(gRec);
  m.lastGame = gRec;
  m.timeoutActiveForGame = false;

  if (m.uScore < m.winsNeeded && m.oScore < m.winsNeeded) {
    m.phase = 'INTERMISSION';
    STATE.roster.forEach((p, i) => {
      if (p) p.stamina = clamp((p.stamina ?? 92) + (i < 5 ? 4 : 6), 20, 100);
    });
    m.interTalkDone = false;
    m.interTalkId = null;
    m.interTalkReactions = [];
    m.interIndivUsed = false;
    m.subChangedThisBreak = false;
    m.talkBuff = { power: 0, early: 0, mid: 0, late: 0, obj: 0, clutch: 0 };
    adaptEnemyPlan(m, gRec);
    prepareTalkLines(m);
  } else {
    m.phase = 'SERIES_END';
  }
  requestRender();
}

export function proceedToNextGame(): void {
  const m = STATE.match;
  if (!m || m.phase !== 'INTERMISSION') return;
  m.gameNum++;
  m.mapMechanic = rollMapMechanic(STATE.rng);
  enterHeroDraft();
}

export function proceedToNextGameAuto(): void {
  const m = STATE.match;
  if (!m || m.phase !== 'INTERMISSION') return;
  m.gameNum++;
  m.mapMechanic = rollMapMechanic(STATE.rng);
  quickDraftAndStartLive();
}

export function finishMatchSeries(): void {
  stopLiveTimer();
  const m = STATE.match;
  if (!m) return;
  const uWon = m.uScore > m.oScore;
  const scoreA = m.isA ? m.uScore : m.oScore;
  const scoreB = m.isA ? m.oScore : m.uScore;
  const seriesRes: SeriesResult = {
    winner: uWon ? m.uTeam : m.opp,
    loser: uWon ? m.opp : m.uTeam,
    scoreA,
    scoreB,
    games: m.games
  };

  dropScout();
  adjustChemistry(uWon ? 2 : 1);
  if (m.context !== 'PRESEASON') {
    evaluatePlayingTimePromises();
  }
  const fin = m.onFinish;
  STATE.match = null;
  onSeriesFinish(fin, seriesRes);
}
