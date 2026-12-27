import type { GameState, Player, SaveSlotMeta } from '../types';
import { hashSeed } from './rng';

/** Everything a career can hold, as it is before one starts. New fields go here. */
const blankState = (): GameState => ({
  careerId: null,
  screen: 'SETUP',
  seasonNum: 18,
  config: {
    gameType: 'CAREER_S18',
    franchiseId: 'EVOS',
    teamName: 'EVOS',
    mode: 'NORMAL',
    era: 'ALL',
    seedMode: 'RANDOM',
    customSeed: '',
    bannedOrg: ''
  },
  seed: '',
  rng: hashSeed('DEFAULT'),
  draftStep: 0,
  rerolls: 3,
  budget: 40,
  roster: [null, null, null, null, null, null],
  coach: null,
  wheelSlices: [],
  wheelAngle: 0,
  spinning: false,
  currentSpinResult: null,
  selectedCandidate: null,
  coachCandidates: [],
  teams: [],
  schedule: [],
  week: 1,
  stance: 'BALANCED',
  focusRole: 'GOLD',
  transferUsed: false,
  logs: [],
  playoffs: null,
  intl: null,
  summary: null,
  plan: { early: 'GANK', mid: 'GROUP', late: 'PICK', turtle: 'CONTEST', lord: 'DANCE' },
  fam: { early: 45, mid: 45, late: 45, obj: 45 },
  calDay: 0,
  calView: 0,
  hubTab: 'OVERVIEW',
  training: {},
  trainTemplate: 'BALANCED',
  dayLog: {},
  scout: 0,
  match: null,
  liveSpeed: 2,
  livePaused: false,
  autoPause: true,
  calendarVersion: 2,
  worldPlayers: [],
  coachesPool: [],
  lastOffSeasonReport: null,
  currentPatch: null,
  teamChemistry: 72,
  aiClubs: {},
  userStanceLog: {},
  scoutKnowledge: {},
  scoutAssignments: [],
  clubStaff: null,
  staffCareer: null,
  playerInstructions: {},
  oppTarget: null,
  matchLog: [],
  seasonStats: null,
  statsArchive: {},
  listSeason: null,
  media: null,
  narrative: null,
  promises: [],
  managerTrust: null,
  manualList: true,
  playedDay: null,
  settlingReady: false,
  delegated: [],
  passedTasks: null,
  squadQuestions: [],
  rumourRecord: {},
  inbox: [],
  inboxFilter: 'ALL',
  mdlLeague: null,
  preSeasonCup: null,
  leagueSubTab: 'MPL',
  finances: null,
  offSeason: null,
  board: null,
  managerCareer: {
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
  },
  jobMarket: null,
  selectedClubId: null,
  clubInfoTab: 'OVERVIEW',
  navHistory: [],
  navIndex: -1,
  clubH2H: {},
  clubHistory: {},
  clubForm: {},
  managerProfile: null,
  coachCarousel: null,
  playerChats: {},
  chatSelectedId: null,
  scoutFilter: {
    tier: 'ALL',
    role: 'ALL',
    nat: 'ALL',
    query: ''
  }
});

export const STATE: GameState = blankState();

/** Forgets the career in memory, so nothing of it reaches the next one. Match speed and auto-pause are habits of the user and stay. */
export function resetState(): void {
  const { liveSpeed, autoPause } = STATE;
  stopLiveTimer();
  Object.keys(STATE).forEach((k) => delete (STATE as unknown as Record<string, unknown>)[k]);
  Object.assign(STATE, blankState(), { liveSpeed, autoPause });
}

let rendererFn: () => void = () => {};
let liveTimerId: ReturnType<typeof setTimeout> | null = null;
let transferCandidates: Player[] = [];
let cachedSaveSlots: SaveSlotMeta[] = [];

export function getSaveSlotsCache(): SaveSlotMeta[] {
  return cachedSaveSlots;
}

export function setSaveSlotsCache(list: SaveSlotMeta[]): void {
  cachedSaveSlots = list;
}

export function setRenderer(fn: () => void): void {
  rendererFn = fn;
}

export function requestRender(): void {
  rendererFn();
}

/** How far the running 15 seconds of a live game are, so that the clock can show every second and a pause loses nothing. */
const beat = { from: 0, at: null as number | null, ms: 1 };

/** Part of the running 15 seconds that has passed, 0 to 1. */
export function liveFraction(): number {
  return beat.at === null ? beat.from : Math.min(1, beat.from + (performance.now() - beat.at) / beat.ms);
}

export function resetLiveBeat(): void {
  beat.from = 0;
  if (beat.at !== null) beat.at = performance.now();
}

/** Runs `step` when the rest of the running 15 seconds is over. */
export function scheduleLiveBeat(ms: number, step: () => void): void {
  beat.ms = ms;
  beat.at = performance.now();
  liveTimerId = setTimeout(step, (1 - beat.from) * ms);
}

export function stopLiveTimer(): void {
  if (liveTimerId !== null) {
    clearTimeout(liveTimerId);
    liveTimerId = null;
  }
  beat.from = liveFraction();
  beat.at = null;
}

export function getTransferCandidates(): Player[] {
  return transferCandidates;
}

export function setTransferCandidates(list: Player[]): void {
  transferCandidates = list;
}
