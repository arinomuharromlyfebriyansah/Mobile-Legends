export type Lang = 'id' | 'en';
export type Role = 'EXP' | 'JGL' | 'MID' | 'GOLD' | 'ROAM';
export type TacticalStyle = 'AGGRO' | 'OBJ' | 'SCALE' | 'BALANCED';
export type DifficultyMode = 'NORMAL' | 'HARD' | 'OPEN';
export type EraPool = 'ALL' | 'MODERN';
export type SeedMode = 'RANDOM' | 'DAILY' | 'CUSTOM';
export type Screen = 'SETUP' | 'DRAFT' | 'SEASON' | 'MATCH' | 'SUMMARY' | 'JOB_MARKET';
export type HubTab =
  | 'OVERVIEW'
  | 'CLUB_INFO'
  | 'STAFF'
  | 'ANALYSIS'
  | 'MEDIA'
  | 'INBOX'
  | 'CALENDAR'
  | 'TACTICS'
  | 'REGISTER'
  | 'SQUAD'
  | 'SCOUTING'
  | 'FINANCES'
  | 'BOARD'
  | 'LEAGUE'
  | 'KNOCKOUT'
  | 'COACHES'
  | 'CHAT'
  | 'SAVES';
export type ClubInfoSubTab = 'OVERVIEW' | 'SQUAD' | 'TACTICS' | 'FINANCES' | 'HISTORY';
export type CareerModeType = 'CAREER_S18' | 'WHEEL_DRAFT';
export type Nationality = 'ID' | 'PH' | 'MY';
export type PlayerTier = 'MPL' | 'MDL' | 'LFT' | 'IMPORT';
export type SquadRoleType = 'STARTER' | 'ROTATION' | 'SUB' | 'ACADEMY' | 'TRANSFER_LISTED';
export type AttrKey = 'mechanics' | 'macro' | 'teamfight' | 'heroPool' | 'clutch' | 'consistency';

export interface PlayerAttributes {
  mechanics: number;
  macro: number;
  teamfight: number;
  heroPool: number;
  clutch: number;
  consistency: number;
}

export interface PlayerContract {
  wageMonthlyIDR: number;
  seasonsLeft: number;
  releaseClauseIDR: number;
  squadRole: SquadRoleType;
  isLoan: boolean;
  parentClubId: string | null;
  parentClubName?: string | null;
  wageSplitPct?: number;
  optionToBuyIDR: number | null;
}

export interface PlayerSeasonStats {
  games: number;
  wins: number;
  mvps: number;
  uniqueHeroes: number;
}

/** Totals of one player over the regular season (engine/seasonStats.ts). */
export interface SeasonPlayerStat {
  name: string;
  role: Role;
  /** Club of his last game */
  teamId: string;
  g: number;
  k: number;
  d: number;
  a: number;
  mvp: number;
  /** Sum of his game ratings */
  rating: number;
  heroes: string[];
}

export interface SeasonTeamStat {
  g: number;
  k: number;
  d: number;
  a: number;
  turtles: number;
  lords: number;
  towers: number;
}

/** One finished season of a player, kept for his profile. */
export interface PlayerSeasonLine {
  season: number;
  clubId: string;
  g: number;
  k: number;
  d: number;
  a: number;
  mvp: number;
  /** Average rating */
  rating: number;
  heroes: number;
}

export interface SeasonStats {
  season: number;
  /** The club behind team id USER in this season */
  userClubId?: string;
  players: Record<string, SeasonPlayerStat>;
  teams: Record<string, SeasonTeamStat>;
}

export interface ClubProfile {
  orgId: string;
  name: string;
  short: string;
  color: string;
  academyId: string;
  academyName: string;
  tier: 1 | 2 | 3;
  prestige: number;
  fanbase: number;
  budgetJt: number;
  wageBudgetJt: number;
  coachId: string;
  sub: RawPlayerTuple;
}

export interface OffSeasonReport {
  fromSeason: number;
  toSeason: number;
  userGrowth: { name: string; role: Role; oldOvr: number; newOvr: number; age: number; note: string }[];
  retired: { name: string; age: number; oldOvr: number; club: string; becameCoach: boolean }[];
  newCoaches: Coach[];
  newgensCount: number;
  wonderkids: { name: string; role: Role; age: number; ovr: number; potential: number; clubName: string; nationality: Nationality }[];
}

export interface SaveSlotMeta {
  id: string;
  label: string;
  teamName: string;
  gameType: CareerModeType;
  seasonNum: number;
  dayLabel: string;
  record: string;
  savedAt: string;
  /** Milliseconds, for sorting. Missing in older saves. */
  savedAtMs?: number;
}
export type MatchContext = 'PRESEASON' | 'REGULAR' | 'PLAYOFF' | 'INTL';
export type MatchPhase = 'PREMATCH' | 'HERO_DRAFT' | 'LIVE' | 'INTERMISSION' | 'SERIES_END';
export type GamePhase = 'early' | 'mid' | 'late';
export type HeroMetaTier = 'S' | 'A' | 'B' | 'C';
export type HeroArchetype = 'AGGRO' | 'OBJ' | 'SCALE' | 'PICKOFF' | 'SUSTAIN';
export type HeroDamageType = 'PHYSICAL' | 'MAGIC' | 'TRUE' | 'HYBRID';
export type CompGrade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
export type AnnualMapMechanicId = 'REVEALING_WISPS' | 'HEALING_TURTLE' | 'GOLDEN_TURRET' | 'FLYING_CLOUD';

export interface HeroPowerCurve {
  early: number;
  mid: number;
  late: number;
}

export interface HeroDef {
  id: string;
  name: string;
  roles: Role[];
  primaryRoles: Role[];
  flexRoles: Role[];
  damageType: HeroDamageType;
  isFrontline: boolean;
  ccScore: number;
  waveClear: number;
  pushPower: number;
  powerCurve: HeroPowerCurve;
  archetype: HeroArchetype;
  archetypes: HeroArchetype[];
  tags: string[];
  hardCounters: string[];
  strongAgainstTags: string[];
  baseMetaTier: HeroMetaTier;
  counters: string[];
  synergizesWith: string[];
  color: string;
}

export interface SeasonalPatch {
  version: string;
  seasonNum: number;
  titleId: string;
  titleEn: string;
  summaryId: string;
  summaryEn: string;
  buffedIds: string[];
  nerfedIds: string[];
  tierOverrides: Record<string, HeroMetaTier>;
}

export interface AnnualMapMechanic {
  id: AnnualMapMechanicId;
  icon: string;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
}

export interface DraftStepDef {
  step: number;
  phase: 1 | 2;
  action: 'BAN' | 'PICK';
  side: 'U' | 'O';
}

export interface DraftPickSlot {
  heroId: string;
  role: Role;
  playerName: string;
  isSig: boolean;
}

export interface CompWarning {
  severity: 'CRITICAL' | 'WARN';
  code: string;
  penalty: number;
  textId: string;
  textEn: string;
}

export interface TeamCompAnalysis {
  grade: CompGrade;
  compScore: number;
  physicalCount: number;
  magicCount: number;
  trueHybridCount: number;
  frontlineCount: number;
  totalCC: number;
  avgWaveClear: number;
  avgPushPower: number;
  powerCurve: HeroPowerCurve;
  dominantArchetype: HeroArchetype;
  structuralPenalty: number;
  strategyAlignmentDelta: number;
  strategyAlignmentLabelId: string;
  strategyAlignmentLabelEn: string;
  warnings: CompWarning[];
  strengths: string[];
  outOfRoleCount: number;
  unfamiliarCount: number;
}

export interface HeroDraftEvaluation {
  userScore: number;
  oppScore: number;
  advantage: number;
  userArchetype: HeroArchetype;
  oppArchetype: HeroArchetype;
  userMetaScore: number;
  oppMetaScore: number;
  userProfScore: number;
  oppProfScore: number;
  counterScore: number;
  synergyScore: number;
  userSignatureHits: string[];
  counterAlerts: string[];
  synergyNotes: string[];
  summaryId: string;
  summaryEn: string;
  userComp: TeamCompAnalysis;
  oppComp: TeamCompAnalysis;
  phaseEdge: HeroPowerCurve;
}

/** Text memory: what has been said and what later lines may refer back to (engine/narrative.ts) */
export interface NarrativeEvent {
  type: string;
  key: string;
  value: number;
  season: number;
  day: number;
}
export interface NarrativeState {
  tick: number;
  /** Separate counters for frequent kinds of text (talks, training, chat). */
  ticks?: Record<string, number>;
  /** Line id -> tick when it was last shown. */
  seen: Record<string, number>;
  events: NarrativeEvent[];
}

/** Narrative & media (engine/media.ts) */
export interface PressAnswer {
  id: string;
  textId: string;
  textEn: string;
  /** Stored when chosen, so later questions can bring it up again. */
  remember?: { type: string; key?: string; value?: number };
  eff: { squad?: number; player?: number; fans?: number; media?: number; board?: number; mindGames?: boolean };
}
export interface PressQuestion {
  id: string;
  textId: string;
  textEn: string;
  /** Fictional reporter who asks it, e.g. "Dita, Arena Siar". */
  reporter?: string;
  /** Player the question is about (for per-player effects). */
  playerId?: string;
  answers: PressAnswer[];
}
export interface PressConference {
  kind: 'PRE' | 'POST';
  oppId: string;
  oppShort: string;
  day: number;
  questions: PressQuestion[];
  answered: Record<string, string>;
  done: boolean;
}
export interface MediaHeadline {
  season: number;
  day: number;
  textId: string;
  textEn: string;
  tone: 'good' | 'bad' | 'info';
  aboutUser: boolean;
  /** One sentence under the title, and who published it. Indonesian only. */
  deckId?: string;
  outlet?: string;
}
export interface FanVoice {
  name: string;
  text: string;
}
export interface MediaState {
  /** 0–100 */
  fanMood: number;
  /** 0–100 */
  mediaRel: number;
  press: PressConference | null;
  headlines: MediaHeadline[];
  mindGames: { oppId: string; success: boolean } | null;
  /** Keys of one-off stories already told (dedupe). */
  told?: string[];
  /** What supporters say about the latest result or the coach's words. Indonesian only. */
  voices?: { about: string; day: number; season: number; items: FanVoice[] };
  /** League leader and the user's rank at the previous round, to notice changes. */
  leaderId?: string;
  userRank?: number;
}

/** Post-match analysis (engine/matchAnalysis.ts) */
export type MatchFactorKey = 'SQUAD' | 'TACTICS' | 'COACH' | 'DRAFT' | 'INSTRUCTIONS' | 'FORM' | 'FLOW';
export interface MatchLogEntry {
  season: number;
  day: number;
  context: string;
  oppId: string;
  oppShort: string;
  mode: 'LIVE' | 'QUICK';
  won: boolean;
  /** Edge points from the user's perspective. */
  factors: Partial<Record<MatchFactorKey, number>>;
  expectedWin?: number;
  phaseWinners?: { early: 'U' | 'O' | 'EVEN'; mid: 'U' | 'O' | 'EVEN'; late: 'U' | 'O' | 'EVEN' };
  /** [turtles us, turtles them, lords us, lords them] */
  objectives?: [number, number, number, number];
  mins: number;
  players: { id: string; name: string; role: Role; rating: number }[];
}

export interface TacticalBreakdownItem {
  category: string;
  impact: number;
  labelId: string;
  labelEn: string;
  detailId: string;
  detailEn: string;
}

export interface ClubH2HRecord {
  wins: number;
  losses: number;
  gameW: number;
  gameL: number;
  lastResult?: string;
  lastSeason?: number;
}

export interface ClubSeasonRecord {
  season: number;
  rank: number;
  wins: number;
  losses: number;
  playoffFinish: string;
  mvpName?: string;
  recordTransfer?: string;
}

export interface NavHistoryEntry {
  screen: Screen;
  hubTab: HubTab;
  clubId?: string | null;
  clubSubTab?: ClubInfoSubTab;
}

export interface HeroDraftState {
  active: boolean;
  completed: boolean;
  stepIdx: number;
  firstPickSide: 'U' | 'O';
  userBans: string[];
  oppBans: string[];
  userPicks: DraftPickSlot[];
  oppPicks: DraftPickSlot[];
  roleFilter: 'ALL' | Role;
  searchQuery: string;
  delegated: boolean;
  evaluation: HeroDraftEvaluation | null;
  enemyCarryTargetBan: string | null;
}
export type PlanCategory = 'early' | 'mid' | 'late' | 'turtle' | 'lord';
export type IndivFocusId = 'NONE' | 'MECH' | 'MACRO' | 'TEAMFIGHT' | 'OBJ' | 'RECOVERY' | 'MENTAL';
export type TrainSessionId = 'SCRIM' | 'MECH' | 'EARLY' | 'MIDLATE' | 'OBJECTIVE' | 'HEROPOOL' | 'VOD' | 'TEAMBOND' | 'REST';
export type InboxCategory = 'ALL' | 'PATCH' | 'TRANSFER' | 'BOARD' | 'MORALE' | 'SCOUT' | 'COMPETITION' | 'BURNOUT' | 'MEDIA';

export interface BoardObjective {
  id: string;
  mandatory: boolean;
  labelId: string;
  labelEn: string;
  status: 'PENDING' | 'ON_TRACK' | 'AT_RISK' | 'MET' | 'FAILED';
}

export interface BoardEventLog {
  dayLabel: string;
  delta: number;
  noteId: string;
  noteEn: string;
}

export interface BoardState {
  clubOrgId: string;
  confidence: number;
  consecutiveMandatoryFails: number;
  sacked: boolean;
  sackReasonId?: string;
  sackReasonEn?: string;
  objectives: BoardObjective[];
  derbyWins: number;
  derbyLosses: number;
  logs: BoardEventLog[];
}

export interface ManagerSeasonHistory {
  seasonNum: number;
  clubName: string;
  clubShort: string;
  regularRecord: string;
  finalRank: number;
  mplChampion: boolean;
  intlChampion: boolean;
  intlEvent: string;
  mvpName: string;
  wasSacked: boolean;
}

export interface ManagerCareerState {
  reputation: number;
  seasonsManaged: number;
  totalWins: number;
  totalLosses: number;
  mplTitles: number;
  intlTitles: number;
  preSeasonTitles: number;
  recordFeeJt: number;
  recordTransferTxt: string;
  history: ManagerSeasonHistory[];
}

export interface JobMarketOffer {
  clubOrgId: string;
  clubName: string;
  clubShort: string;
  color: string;
  tier: 1 | 2 | 3;
  prestige: number;
  budgetJt: number;
  avgRosterOvr: number;
  startersPreview: string[];
  expectationId: string;
  expectationEn: string;
  pitchId: string;
  pitchEn: string;
}

export interface JobMarketState {
  toSeason: number;
  reason: 'SACKED' | 'RESIGNED';
  formerClubName: string;
  offers: JobMarketOffer[];
}

export interface FinanceLedgerEntry {
  id: string;
  season: number;
  dayLabel: string;
  labelId: string;
  labelEn: string;
  amountJt: number;
  type: 'INCOME' | 'EXPENSE';
}

export interface ClubFinanceState {
  transferBudgetJt: number;
  wageBudgetMonthlyJt: number;
  balanceJt: number;
  prestige: number;
  fanbase: number;
  seasonIncomeJt: number;
  seasonExpenseJt: number;
  academyCallUpsUsed: number;
  ledger: FinanceLedgerEntry[];
  payments?: TransferPayment[];
  addOns?: PendingAddOn[];
  /** No new players in the window before this season: the price of unpaid instalments. */
  banSeason?: number;
}

export interface RivalBidOffer {
  clubId: string;
  clubName: string;
  prestige: number;
  wageJt: number;
  rolePromise: SquadRoleType;
}

export type AddOnKind = 'APPS' | 'PLAYOFF' | 'TITLE';

export interface DealAddOn {
  kind: AddOnKind;
  amountJt: number;
}

/** What one club pays another for a player. */
export interface DealTerms {
  feeJt: number;
  /** Share of the fee paid on the day of the transfer (30-100). */
  upfrontPct: number;
  /** Monthly payments for the rest; 0 when everything is paid up front. */
  instalments: number;
  addOns: DealAddOn[];
  /** Share of the profit the selling club gets when the player is sold again. */
  sellOnPct: number;
  swapPlayerId: string | null;
}

export interface DealContract {
  wageJt: number;
  seasons: number;
  bonusJt: number;
  role: SquadRoleType;
}

export interface DealLoan {
  feeJt: number;
  wageSplitPct: number;
  optionToBuyJt: number;
}

/**
 * CLUB_WAIT: the other club is thinking. CLUB_REPLY: it answered with a counter-offer (or a bid
 * for our player is waiting for us). PLAYER_TERMS: contract talks are open. PLAYER_WAIT: the
 * player is thinking.
 */
export type DealStage = 'CLUB_WAIT' | 'CLUB_REPLY' | 'PLAYER_TERMS' | 'PLAYER_WAIT' | 'DONE' | 'FAILED';

/** Talks about one player: IN = we are buying, OUT = another club wants ours. */
export interface TransferDeal {
  id: string;
  dir: 'IN' | 'OUT';
  mode: 'PERMANENT' | 'LOAN';
  playerId: string;
  playerName: string;
  role: Role;
  ovr: number;
  clubId: string;
  clubName: string;
  stage: DealStage;
  /** Last offer of the buying club. */
  terms: DealTerms;
  /** Counter-offer of the other club. */
  counter: DealTerms | null;
  /** IN: what the seller wants, as money up front. OUT: the most the buyer will pay. */
  limitJt: number;
  /** Rounds of talks the other side still accepts. */
  patience: number;
  contract: DealContract | null;
  expectedWageJt: number;
  loan: DealLoan | null;
  rivalBid: RivalBidOffer | null;
  /** STATE.calDay an answer arrives (WAIT stages) or the offer lapses (CLUB_REPLY, OUT). */
  dueDay: number;
  openedDay: number;
  /** Why the last answer was not a yes. */
  noteId: string;
  noteEn: string;
  /** Another club that bids for the same player. */
  rivalClub?: RivalClub | null;
  /** Day on which the rival's latest bid came in. */
  raceDay?: number;
  /** Whether a rival joins is decided only once. */
  raced?: boolean;
  /** Both clubs have been asked for their best offer. */
  auction?: boolean;
  /** The player's opinion about the move, once asked. */
  playerView?: string;
}

export interface RivalClub {
  clubId: string;
  clubName: string;
  /** What their bid is worth today. */
  valueJt: number;
  limitJt: number;
  raises: number;
}

export interface TransferRumour {
  id: string;
  /** Day of the window. */
  day: number;
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  outlet: string;
  /** About one of our own players. */
  ours: boolean;
  /** Hidden from the user until it is settled. */
  real: boolean;
  dueDay: number;
  status: 'OPEN' | 'TRUE' | 'FALSE' | 'DROPPED';
  denied: boolean;
  effect?: 'TEMPTED' | 'PLEASED';
  textId: string;
  textEn: string;
}

/** Matters that can be handed to the assistant (engine/assistantDesk.ts). */
export type TaskArea = 'BIDS' | 'TALKS' | 'CONTRACTS' | 'LOANS' | 'SQUAD' | 'PRESS' | 'COMPLAINTS' | 'CUP' | 'SHORT_SQUAD';

export type SquadAnswer = 'REINVEST' | 'HIS_WISH' | 'REPLACEMENT' | 'OWN_IT' | 'END_TALK';

/** A teammate asks why a good player was sold. */
export interface SquadQuestion {
  id: string;
  askerId: string;
  askerName: string;
  soldId: string;
  soldName: string;
  soldRole: Role;
  soldOvr: number;
  clubName: string;
  /** The sold player wanted to go. */
  willing: boolean;
  /** Absolute day. */
  dueOn: number;
  answer?: SquadAnswer;
  good?: boolean;
  coachText?: string;
  replyText?: string;
  effects?: string[];
  ignored?: boolean;
}

export type UnrestCause = 'BID_REJECTED' | 'BID_IGNORED' | 'LISTED' | 'BIGGER_CLUB' | 'PROMISE_BROKEN' | 'SENT_DOWN';

/** Why and how strongly one of our players thinks about leaving. Dates are absolute days. */
export interface PlayerUnrest {
  score: number;
  cause: UnrestCause;
  clubName?: string;
  /** How much stronger the club is that drew his attention. */
  pull: number;
  since: number;
  /** Won over in a talk: bids bother him little until then. */
  calmUntil?: number;
  nextTalk?: number;
  /** Failed talks in a row. */
  fails: number;
  /** Unrest, not the bench, set the general unhappy flag. */
  flagged?: boolean;
}

export type PromiseKind = 'STRENGTHEN' | 'RESULT' | 'CONTRACT' | 'SELL_IF';
export type ConvinceOption = PromiseKind | 'PROJECT' | 'LOYALTY' | 'FIRM';

export interface PlayerPromise {
  id: string;
  kind: PromiseKind;
  playerId: string;
  playerName: string;
  madeOn: number;
  /** Absolute day, or null when the season or window decides. */
  dueOn: number | null;
  season: number;
  /** Rating, rank, monthly wage or package value, depending on the kind. */
  need: number;
  tried: number;
  grace: boolean;
}

/** Money owed between clubs, on an absolute date so that it survives the change of season. */
export interface TransferPayment {
  id: string;
  dir: 'PAY' | 'RECEIVE';
  /** Days since 1970 (seasonCalendar.absDay). */
  date: number;
  amountJt: number;
  playerName: string;
  clubName: string;
  labelId: string;
  labelEn: string;
  /** Consequences of paying late that already happened: 0 none, 1 late, 2 fined, 3 banned. */
  late: 0 | 1 | 2 | 3;
}

/** A bonus that is still open: settled at the end of `season`. */
export interface PendingAddOn {
  id: string;
  dir: 'PAY' | 'RECEIVE';
  kind: AddOnKind;
  amountJt: number;
  season: number;
  playerId: string;
  playerName: string;
  /** The club that bought the player: its results decide. */
  buyerClubId: string;
  otherClubName: string;
}

export interface TransferNewsItem {
  id: string;
  day: number;
  kind: 'OFFICIAL' | 'LOAN' | 'RUMOR' | 'BIDDING_WAR' | 'BOSMAN';
  textId: string;
  textEn: string;
}

/** The open transfer window. Everything in it happens on the club pages. */
export interface OffSeasonState {
  fromSeason: number;
  toSeason: number;
  /** Day of the window, 1-based. The date itself is STATE.calDay, which is negative here. */
  day: number;
  maxDays: number;
  /** The first window of a career: the season is already set up when it closes. */
  seasonReady: boolean;
  deals: TransferDeal[];
  newsFeed: TransferNewsItem[];
  loanReviews: {
    playerId: string;
    playerName: string;
    role: Role;
    ovr: number;
    parentClubName: string;
    optionToBuyJt: number;
    resolved: boolean;
  }[];
  /** Players whose club or agent broke off talks, and the day they pick up the phone again. */
  cooldowns: Record<string, number>;
  /** Signings and departures per AI club, to keep squads recognisable. */
  clubMoves: Record<string, { in: number; out: number }>;
  /** Transfer money left per AI club (engine/aiBudget.ts). A club that is missing has not spent anything yet. */
  aiBudget?: Record<string, number>;
  bidsReceived: number;
  rumours?: TransferRumour[];
  /** Mainstays we sold in this window. */
  starsSold?: number;
  /** Players other clubs offered cheaply on deadline day. */
  bargains?: string[];
  /** Players other clubs won in a race against us. */
  racesLost?: number;
  /** Our players whose contracts ran out. */
  leftFree?: { name: string; clubName: string }[];
}

/** Backroom staff & facilities (engine/staff.ts) */
export type StaffRole = 'ASSISTANT' | 'ANALYST' | 'SCOUT' | 'PHYSIO' | 'PSYCH';
export type FacilityType = 'TRAINING' | 'RECOVERY' | 'ANALYTICS';
export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  /** 1–20 */
  ability: number;
  /** Monthly wage in Jt */
  wageJt: number;
  joinedSeason: number;
  /** The two skills of the post (data/staff/staffDatabase.ts). Missing on staff from older saves. */
  skills?: [number, number];
  /** On the market: days until he takes a job elsewhere. */
  daysLeft?: number;
  /** Answered one of our job adverts. */
  applied?: boolean;
  /** Has no club but is not looking for one either: he can be asked, for more money. */
  idle?: boolean;
  /** Last season of the contract. */
  until?: number;
  /** Season in which the contract was last signed; it is not reopened in the same one. */
  signedIn?: number;
  /** The other club he works for, while he is not one of ours. */
  clubId?: string;
  /** Contract talks: offers turned down, and how far (0 to 1) the demand has already come down. */
  talk?: { tries: number; eased: number };
  /** Days during which there is nothing to talk about after talks broke down. */
  coldDays?: number;
  /** Days he still works below his level because we did not let him go to another club. */
  upsetDays?: number;
  /** We kept him against his will during this contract: a new one costs more, and without one he leaves. */
  heldBack?: boolean;
}

/** What a career added to the staff database (engine/staffCareer.ts). */
export interface StaffCareerState {
  /** Points gained per attribute since the start. */
  grown: Record<string, Partial<StaffAttrs>>;
  /** The part of it gained when the last season ended. */
  last: Record<string, Partial<StaffAttrs>>;
  /** Last season of those who announced that they will stop. */
  leaving: Record<string, number>;
  retired: string[];
  newcomers: StaffNewcomer[];
  /** About our own staff, waiting for the next day's letter. */
  news?: { gone: string[]; last: string[]; better: { id: string; name: string; from: number; to: number }[] };
}
export interface StaffNewcomer {
  id: string;
  name: string;
  role: StaffPost;
  posts: StaffPost[];
  nat: string;
  age: number | null;
  years?: number;
  attrs: StaffAttrs;
  trait: [string, string];
  story: [string, string];
  real: boolean;
}

/** One finished regular season game. Every pair is [first club, second club]; heroes stand in lane order. */
export interface GameLogEntry {
  day: number;
  g: number;
  teams: [string, string];
  winner: 0 | 1;
  mins: number;
  kills: [number, number];
  turtles: [number, number];
  lords: [number, number];
  players: [string[], string[]];
  picks: [string[], string[]];
  /** Kills, deaths, assists and rating of every player; missing in games logged before this was added. */
  lines?: [number[][], number[][]];
  bans: [string[], string[]];
  stance: [TacticalStyle, TacticalStyle];
  /** Early, mid, late and lord. */
  plans: [string[], string[]];
}
export interface GameLog {
  season: number;
  games: GameLogEntry[];
  /** The last games of every club in the season before, for the first weeks. */
  before: GameLogEntry[];
}

/** One proposal from the weekly staff meeting (engine/staffNotes.ts). */
export interface StaffNote {
  kind: 'PROMOTE' | 'REST' | 'FIT' | 'TALK';
  /** Name of the adviser. */
  by: string;
  playerId: string;
  name: string;
  outId?: string;
  outName?: string;
  rivalName?: string;
  /** Average rating in the MDL. */
  form?: number;
  frail?: boolean;
  topic?: ChatTopic;
  tone?: ChatTone;
  done?: boolean;
}
export interface StaffNotes {
  id: string;
  day: number;
  items: StaffNote[];
}

/** Another club wants one of our staff (engine/staffBids.ts). */
export interface StaffBid {
  id: string;
  staffId: string;
  staffName: string;
  /** MPL or MDL club. */
  orgId: string;
  /** The same post, or the chair of the head coach. */
  post: StaffRole | 'HEAD';
  wageJt: number;
  /** 0 on the last day for an answer. */
  daysLeft: number;
}
export type StaffAttr =
  | 'tactical' | 'drafting' | 'mechanics' | 'youth'
  | 'analysis' | 'data' | 'judging' | 'talent'
  | 'motivation' | 'people' | 'discipline' | 'composure'
  | 'mood' | 'lifting' | 'recovery' | 'prevention';
export type StaffAttrs = Record<StaffAttr, number>;
/** Everything somebody can work as, the head coach included. */
export type StaffPost = StaffRole | 'HEAD';
export interface StaffOffer {
  wageJt: number;
  /** Seasons, 1 to 3 */
  years: number;
}
/** What a job advert asks for: the best we can get, or somebody cheap. */
export type AdvertFocus = 'BEST' | 'VALUE';
export interface StaffAdvert {
  role: StaffRole;
  focus: AdvertFocus;
  daysLeft: number;
}
export interface ClubStaffState {
  orgId: string;
  members: StaffMember[];
  candidates: StaffMember[];
  candidatesSeason: number;
  facilities: Record<FacilityType, number>;
  upgrade: { facility: FacilityType; daysLeft: number } | null;
  adverts?: StaffAdvert[];
  /** Counts draws from the staff market, so that every draw differs and a save repeats none. */
  draws?: number;
  /** What happened to contracts nobody renewed, told on the next day. */
  ended?: { stayed: string[]; gone: string[] };
  /** The staff of the other clubs. */
  league?: Record<string, StaffMember[]>;
  /** How many people we took from each club, and in which season. */
  poached?: { season: number; count: Record<string, number> };
  /** Clubs that want our people, who was wanted this season, and what we answered lately. */
  bids?: StaffBid[];
  bidLog?: { season: number; ids: string[] };
  bidsDone?: { id: string; answer: 'RAISE' | 'HOLD' | 'RELEASE' }[];
}

/** Scouting (engine/scouting.ts) */
export type ScoutPool = 'MDL' | 'LFT' | 'IMPORT';
/** What a scout is asked to look for. */
export interface ScoutBrief {
  pool: ScoutPool | 'MPL';
  role: Role | 'ALL';
  age: 'ALL' | 'U19' | '20_23' | '24P';
  /** Ready to play, or a future. */
  want: 'NOW' | 'FUTURE';
  days: number;
}
export interface ScoutAssignment {
  id: string;
  /** Watch one player, or search for players. */
  kind: 'PLAYER' | 'POOL';
  playerId?: string;
  pool?: ScoutPool;
  startedDay: number;
  /** Who does it; null is the manager himself. Missing in older saves until the next day. */
  by?: string | null;
  /** 0 to 100 towards the report on one player. */
  progress?: number;
  brief?: ScoutBrief;
  /** Days left of a search, and whom he has watched how often. */
  left?: number;
  seen?: Record<string, number>;
}
/** The best report we have on a player; its errors depend on who wrote it. */
export interface ScoutReport {
  by: string;
  /** "Menilai pemain" and "Mencari bakat" of the writer, 1 to 20. */
  skills: [number, number];
  /** Date (engine/payments.ts today) and season of the report. */
  day: number;
  season: number;
  /** What was known without scouting. */
  base: number;
  /** Watched to the end, not only seen during a search. */
  full: boolean;
}
export interface ShortlistEntry {
  id: string;
  day: number;
  /** As it was when we last looked, to notice changes. */
  club: string;
  listed: boolean;
  seasonsLeft: number;
}

export interface InboxMessage {
  id: string;
  day: number;
  dayLabel: string;
  category: Exclude<InboxCategory, 'ALL'>;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  read: boolean;
  urgent?: boolean;
  /** Who wrote it (Indonesian label). */
  from?: string;
  /** Numbers and gameplay effects, shown apart from the message itself. */
  chips?: string[];
  /** Transfer talks this letter belongs to: they can be answered from the letter. */
  dealId?: string;
  /** Loaned player whose future is decided from the letter. */
  loanPlayerId?: string;
  /** Player whose future can be discussed from the letter. */
  futurePlayerId?: string;
  squadQuestionId?: string;
  rumourId?: string;
  /** Post whose applicants can be seen from the letter. */
  staffRole?: StaffRole;
  /** Staff contracts to deal with. */
  staffContracts?: boolean;
  /** Bid of another club for one of our staff. */
  staffBidId?: string;
  staffNotesId?: string;
  /** Next opponent whose report stands under the letter. */
  reportOppId?: string;
  /** The letter opens the Data Hub. */
  dataHub?: boolean;
  /** Players a scout writes about: each can be opened, shortlisted or approached. */
  scoutIds?: string[];
  /** Leads to our staff. */
  staffPage?: boolean;
  /** Player of another club on offer. */
  offerPlayerId?: string;
  /** Players whose contracts can be renewed from the letter. */
  contractIds?: string[];
  /** A rare warning that holds the day until it is read (engine/todayTasks.ts). */
  stop?: boolean;
  /** A complaint that waits for the coach (engine/complaints.ts). */
  complaint?: { playerId: string; kind: ComplaintKind; on: number; done?: boolean };
}

/** About his future, his minutes, a row with the coach, a promise, or his body. */
export type ComplaintKind = 'FUTURE' | 'BENCH' | 'CLASH' | 'PROMISE' | 'BODY' | 'SQUAD';

export interface MdlTeamStanding {
  id: string;
  name: string;
  short: string;
  color: string;
  parentOrgId: string | null;
  power: number;
  wins: number;
  losses: number;
  gameW: number;
  gameL: number;
  eliminated: boolean;
  qualified: boolean;
}

export interface MdlPlayerStat {
  playerId: string;
  name: string;
  role: Role;
  clubId: string;
  clubShort: string;
  age: number;
  ovr: number;
  potential: number;
  games: number;
  wins: number;
  mvps: number;
  avgRating: number;
  isWonderkid: boolean;
}

export interface MdlBracketMatch {
  label: string;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  winner: string;
}

export interface MdlLeagueState {
  seasonNum: number;
  phase: 'SWISS' | 'PLAYOFFS' | 'COMPLETED';
  swissRound: number;
  teams: MdlTeamStanding[];
  playerStats: MdlPlayerStat[];
  playoffMatches: MdlBracketMatch[];
  championName: string | null;
  mvpPlayer: MdlPlayerStat | null;
  lastWeekSimulated: number;
}

export interface PreSeasonCupMatch {
  aId: string;
  aName: string;
  bId: string;
  bName: string;
  scoreA: number;
  scoreB: number;
  winnerId: string;
  winnerName: string;
}

export interface PreSeasonCupState {
  seasonNum: number;
  status: 'PENDING' | 'SEMI_DONE' | 'COMPLETED';
  participants: { id: string; name: string; short: string; power: number; style: TacticalStyle }[];
  semi1: PreSeasonCupMatch | null;
  semi2: PreSeasonCupMatch | null;
  final: PreSeasonCupMatch | null;
  championName: string | null;
  userOutcome: 'CHAMPION' | 'RUNNER_UP' | 'SEMI' | null;
}

export interface SeasonAwardWinner {
  name: string;
  club: string;
  role: Role | 'COACH';
  statLine: string;
}

export interface SeasonAwards {
  seasonNum: number;
  regSeasonMvp: SeasonAwardWinner;
  finalsMvp: SeasonAwardWinner;
  rookieOfSeason: SeasonAwardWinner;
  bestCoach: SeasonAwardWinner;
  firstTeam: SeasonAwardWinner[];
}
export type TrainTemplateId = 'BALANCED' | 'HARDCORE' | 'OBJ_MACRO' | 'RECOVERY';
export type TalkCategory = 'LEADING' | 'TRAILING' | 'TIED';

export interface FranchiseOrg {
  id: string;
  name: string;
  short: string;
  color: string;
}

export type RawPlayerTuple = [
  ign: string,
  role: Role,
  rating: number,
  style: TacticalStyle,
  trait: string
];

export interface RawTeamSeason {
  orgId: string;
  teamName: string;
  short: string;
  color: string;
  season: number;
  badge: string;
  style: TacticalStyle;
  roster: RawPlayerTuple[];
}

export interface Player {
  id: string;
  canon: string;
  name: string;
  baseName: string;
  role: Role;
  orgId: string;
  orgName: string;
  orgShort: string;
  orgColor: string;
  season: number;
  era: 'LEGACY' | 'MODERN';
  rating: number;
  cost: number;
  style: TacticalStyle;
  trait: string;
  paidCost?: number;
  // Dynamic FM condition fields
  stamina?: number;
  morale?: number;
  sharpness?: number;
  trainBonus?: number;
  indivFocus?: IndivFocusId;
  formHistory?: number[];
  seasonRatings?: number[];
  gamesPlayed?: number;
  attrs?: PlayerAttributes;
  age?: number;
  salary?: number;
  contractEnd?: number;
  // Rule 01 full active player fields
  ign?: string;
  fullName?: string;
  nationality?: Nationality;
  secondaryRoles?: Role[];
  clubId?: string;
  tier?: PlayerTier;
  contract?: PlayerContract;
  potential?: number;
  fatigue?: number;
  ambition?: number;
  loyalty?: number;
  signatureHeroes?: string[];
  statsS18?: PlayerSeasonStats;
  /** Offered to other clubs. For our own players only the manager sets this (engine/transferList.ts). */
  transferListed?: boolean;
  /** Price in Rp million we ask for him. */
  askJt?: number;
  unrest?: PlayerUnrest;
  /** Club that talks to him because his contract is over. */
  wantedBy?: string;
  /** Season for which we last made him a contract offer. */
  renewalTalk?: number;
  /** Season for which he last changed clubs in a window: one move per window. */
  movedFor?: number;
  /** Sold against his will: he does not come back to that club before the season given. */
  grudge?: { clubId: string; untilSeason: number };
  /** Share of the next sale's profit owed to a former club. */
  sellOn?: { clubId: string; clubName: string; pct: number; baseJt: number };
  isNewgen?: boolean;
  isWonderkid?: boolean;
  /** Club whose first-team contract he has while he plays in its MDL team (engine/mplList.ts). */
  sentDown?: string;
  /** Absolute day he was sent down. */
  sentDownOn?: number;
  /** Moved up from the MDL team: he returns there without a first-team contract. */
  fromAcademy?: boolean;
  // Stage B Locker Room: Burnout & Playing Time Promise
  burnoutDays?: number;
  benchedStreak?: number;
  /** Date his role was last changed by the coach (engine/squadRole.ts). */
  roleSince?: number;
  unhappy?: boolean;
  // Player chat: hidden personality, relationship with manager, last chat day
  personality?: PersonalityTrait;
  rapport?: number;
  lastChatKey?: string;
  unhappyReason?: string;
  /** AI coach benched this player for poor form (cleared each season). */
  aiBenched?: boolean;
  /** Fielded out of position by the assistant because his lane was empty. Makes way for a natural player. */
  standIn?: boolean;
  /** Hidden: how well his body copes with a full schedule, 1 to 20 (engine/fitness.ts). */
  durability?: number;
  /** New at his club and not at full level yet (engine/settling.ts). */
  settling?: { clubId: string; left: number; total: number; points: number };
  /** Club where he feels at home. */
  settledAt?: string;
  /** MPL clubs he has settled at before. */
  knownClubs?: string[];
  /** Hidden development trait (1–20), derived from personality (engine/development.ts). */
  professionalism?: number;
  /** Received in-season development ticks this season. */
  devInSeason?: boolean;
  /** OVR at the last staff development report. */
  devSnapshotOvr?: number;
}

export interface TeamSeason {
  id: string;
  orgId: string;
  orgName: string;
  orgShort: string;
  color: string;
  season: number;
  era: 'LEGACY' | 'MODERN';
  badge: string;
  style: TacticalStyle;
  players: Player[];
}

export interface Coach {
  id: string;
  name: string;
  team: string;
  tag: string;
  perkId:
    | 'PLAYOFF'
    | 'FLEX'
    | 'CHEM'
    | 'GAME3'
    | 'AGGRO_BOOST'
    | 'SCALE_BOOST'
    | 'OBJ_BOOST'
    | 'LANE_FOCUS'
    | 'MONEYBALL'
    | 'STREAK';
  desc_id: string;
  desc_en: string;
  /** Coaching reputation 1–100 (drives the domino carousel and AI team power). */
  rep?: number;
  nationality?: Nationality;
  /** Real-life assistant coach at the club this coach was attached to (display only). */
  assistant?: string;
  /** True for the user's own created manager character. */
  isUser?: boolean;
  /** True for a real-life MPL ID coach (as opposed to a generated retired-player coach). */
  isReal?: boolean;
}

// ===== Manager Character Creation (FM-style) =====
export type ManagerBackground = 'EX_PRO' | 'ANALYST' | 'CASTER' | 'ACADEMY' | 'AMATEUR';
export type ManagerAttrKey = 'tactical' | 'motivation' | 'manManagement' | 'youth' | 'discipline';

export interface ManagerProfile {
  firstName: string;
  lastName: string;
  nickname: string;
  age: number;
  nationality: Nationality;
  background: ManagerBackground;
  philosophy: Coach['perkId'];
  avatar: number;
  attrs: Record<ManagerAttrKey, number>;
  createdSeason: number;
}

// ===== Coach Carousel / Domino Effect =====
export type CoachMoveKind =
  | 'USER_APPOINTED'
  | 'DISPLACED_BY_USER'
  | 'POACHED'
  | 'HIRED_VACANCY'
  | 'HIRED_FREE_AGENT'
  | 'PROMOTED_ASSISTANT'
  | 'SACKED'
  | 'FREE_AGENT'
  | 'USER_LEFT'
  /** An assistant or analyst becomes a head coach somewhere else. */
  | 'STEPPED_UP'
  /** An MDL head coach gets an MPL job. */
  | 'FROM_MDL'
  | 'MDL_HIRED'
  | 'MDL_SACKED'
  | 'RETIRED';

export interface CoachMoveEvent {
  id: string;
  season: number;
  chainId: string;
  step: number;
  kind: CoachMoveKind;
  coachId: string;
  coachName: string;
  fromOrgId: string | null;
  toOrgId: string | null;
  textId: string;
  textEn: string;
  posted?: boolean;
}

export interface CoachCarouselState {
  /** orgId -> coachId ('USER' when the user's manager holds the job, null when vacant). */
  assignments: Record<string, string | null>;
  /** Season each club's current coach was appointed. */
  since: Record<string, number>;
  /** Head coaches of the MDL clubs, by MDL club id. */
  mdl?: Record<string, string | null>;
  history: CoachMoveEvent[];
  lastChainId: string | null;
}

// ===== Player Chat (personality-driven) =====
export type PersonalityTrait =
  | 'PROFESSIONAL'
  | 'TEMPERAMENTAL'
  | 'AMBITIOUS'
  | 'SENSITIVE'
  | 'ARROGANT'
  | 'LEADER'
  | 'EASYGOING'
  | 'LOYAL';
export type ChatTopic = 'PRAISE' | 'CRIT_PERF' | 'CRIT_ATTITUDE' | 'MOTIVATE' | 'REASSURE' | 'TRAINING';
export type ChatTone = 'CALM' | 'FIRM' | 'HARSH';
export type ChatOutcome = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';

export interface ChatMessage {
  id: string;
  from: 'MANAGER' | 'PLAYER' | 'SYSTEM';
  text: string;
  dayLabel: string;
  topic?: ChatTopic;
  tone?: ChatTone;
  outcome?: ChatOutcome;
  effectTxt?: string;
}

/** Club-level dynamics for AI-managed MPL clubs (balance layer, see engine/aiClubs.ts). */
export interface AiClubDyn {
  orgId: string;
  chemistry: number;
  morale: number;
  sharpness: number;
  trainBonus: number;
  /** Starter ids at season start, used to carry chemistry over between seasons. */
  lineup: string[];
  /** Last calendar day whose training has been applied. */
  lastTickDay: number;
  /** Consecutive series lost (drives mid-season tactical changes). */
  lossStreak?: number;
  /** Academy call-ups used this regular season (max 2, same rule as the user). */
  callUps?: number;
}

export interface Team {
  id: string;
  name: string;
  short: string;
  color?: string;
  isUser: boolean;
  power: number;
  style: TacticalStyle;
  roleRatings?: Record<Role, number> | null;
  rosterNames?: string[];
  wins: number;
  losses: number;
  gameW: number;
  gameL: number;
  streak: number;
}

export interface IntlTeamSeed {
  id: string;
  name: string;
  short: string;
  power: number;
  style: TacticalStyle;
}

export interface CareerRecord {
  date: string;
  team: string;
  seed: string;
  mode: DifficultyMode;
  rec: string;
  rank: number;
  domChamp: boolean;
  worldChamp: boolean;
  perfect: boolean;
}

export interface CareerData {
  elo: number;
  seasons: number;
  perfects: number;
  domesticTitles: number;
  worldTitles: number;
  records: CareerRecord[];
}

export interface GameConfig {
  gameType: CareerModeType;
  franchiseId: string;
  teamName: string;
  mode: DifficultyMode;
  era: EraPool;
  seedMode: SeedMode;
  customSeed: string;
  bannedOrg: string;
}

export interface GamePlan {
  early: string;
  mid: string;
  late: string;
  turtle: string;
  lord: string;
}

export interface EnemyPlan extends GamePlan {
  stance: TacticalStyle;
  focusRole: Role;
  gameNum: number;
}

export interface Familiarity {
  early: number;
  mid: number;
  late: number;
  obj: number;
}

export interface WheelSlice {
  label: string;
  color: string;
  data: TeamSeason | Coach;
}

export interface LogEntry {
  type: 'info' | 'win' | 'loss' | 'coach';
  text: string;
  /** Missing in entries of older saves. */
  textEn?: string;
}

export interface DayLogEntry {
  kind: 'train' | 'match' | 'bye';
  txt: string;
  /** Training done that day and the assistant's note about it. */
  sess?: TrainSessionId[];
  note?: string;
  won?: boolean;
}

export interface TeamStats {
  base: number;
  chem: number;
  penalty: number;
  styleBonus: number;
  total: number;
  roleRatings: Partial<Record<Role, number>>;
}

export interface TacticalMatchup {
  bonus: number;
  note: string;
}

export type MatchPair = [string, string];
/** The matchdays of one league week, in date order. */
export type WeekRounds = MatchPair[][];

export interface CalendarRound {
  w: number;
  ri: number;
  matches: MatchPair[];
}

export interface UserMatchInfo {
  w: number;
  ri: number;
  opp: Team;
  isA: boolean;
  pair: MatchPair;
  roundObj: CalendarRound;
  label: string;
}

export interface UpcomingUserMatch extends UserMatchInfo {
  day: number;
  daysAway: number;
}

export interface GameplanOption {
  id: string;
  icon: string;
  idName: string;
  enName: string;
  idDesc: string;
  enDesc: string;
  beats?: string;
}

export interface ShoutEffect {
  obj?: number;
  power?: number;
  def?: number;
  morale?: number;
  aggro?: number;
  stamCost?: number;
  leadOnly?: boolean;
  behindOnly?: boolean;
}

export interface ShoutDef {
  id: string;
  icon: string;
  idName: string;
  enName: string;
  idDesc: string;
  enDesc: string;
  dur: number;
  eff: ShoutEffect;
}

export interface TalkBuff {
  power: number;
  early: number;
  mid: number;
  late: number;
  obj: number;
  clutch?: number;
}

export interface TalkDef {
  id: string;
  icon: string;
  idName: string;
  enName: string;
  idQuote: string;
  enQuote: string;
  buff: Partial<TalkBuff>;
  mBase: number;
  riskyLowMorale?: boolean;
  bestUnderdog?: boolean;
  bestFavorite?: boolean;
}

export interface IndivTalkDef {
  id: 'ENC' | 'CHAL' | 'RELAX';
  idName: string;
  enName: string;
  delta: number;
  risky?: boolean;
  stam?: number;
  noteEn: string;
}

export interface TalkReaction {
  slot: string;
  name: string;
  delta: number;
  moodTxt: string;
  cls: string;
  /** Extra effect besides morale, e.g. stamina. */
  extra?: string;
}

export interface TrainSessionDef {
  id: TrainSessionId;
  icon: string;
  idName: string;
  enName: string;
  idDesc: string;
  enDesc: string;
  stam: number;
  sharp: number;
  mor: number;
  fam: Partial<Familiarity>;
  ovr: number;
  scout: number;
}

export interface TrainTemplateDef {
  idName: string;
  enName: string;
  days: [TrainSessionId, TrainSessionId][];
}

export interface IndivFocusDef {
  id: IndivFocusId;
  idName: string;
  enName: string;
}

/** Player performance (engine/playerPerformance.ts). Compact, save-friendly snapshot of a starter for one game. */
export interface PerfSlot {
  role: Role;
  ovr: number;
  attrs: PlayerAttributes;
  /** Form for this game, in OVR points (+ = playing above level). */
  form: number;
  /** Decides how he plays under pressure (engine/pressure.ts). */
  trait?: PersonalityTrait;
}

/** Team-level numbers the engines use each tick (precomputed per game). */
export interface TeamPerfProfile {
  slots: PerfSlot[];
  /** Average form of the five (OVR points). */
  form: number;
  /** Phase strength relative to the squad's own average OVR (shape, not level). */
  phase: Record<GamePhase, number>;
  /** Average clutch above/below 75, scaled to power points. */
  clutch: number;
  /** Average macro of JGL/MID/ROAM (objective control). */
  objMacro: number;
  /** Average of what the OVR of the five does not say (engine/playerValue.ts). */
  impact: number;
}

export interface LivePlayerStat {
  name: string;
  fullName: string;
  role: Role;
  heroId?: string;
  heroName?: string;
  isSig?: boolean;
  k: number;
  d: number;
  a: number;
  rating: number;
  eff: number;
}

export interface MinimapHeroPos {
  x: number;
  y: number;
  role: Role;
  heroName: string;
  playerName: string;
  alive: boolean;
}

export interface MinimapFlash {
  x: number;
  y: number;
  color: string;
  label: string;
  sec: number;
}

export interface GoldPoint {
  sec: number;
  diff: number;
}

export interface LiveFeedEvent {
  sec: number;
  team: 'U' | 'O' | 'N';
  text: string;
  big: boolean;
  /** Numbers that belong to the sentence: kills, turrets, base. */
  chips?: string[];
}

export interface LiveMarker {
  sec: number;
  icon: string;
  team: 'U' | 'O';
}

export interface PitState {
  type: 'TURTLE' | 'LORD';
  status: 'UPCOMING' | 'ACTIVE' | 'DANCE1' | 'DANCE2';
  spawnSec: number;
  lordTier?: 1 | 2 | 3;
}

export interface LordMarchState {
  team: 'U' | 'O';
  ticksLeft: number;
  tier: 1 | 2 | 3;
}

export interface ActiveShoutState {
  id: string;
  name: string;
  icon: string;
  untilSec: number;
  eff: ShoutEffect;
}

export interface LiveGameState {
  /** Per-game attribute/form profiles (engine/playerPerformance.ts). Optional for old saves. */
  perfU?: TeamPerfProfile;
  perfO?: TeamPerfProfile;
  /** Hidden per-phase game-flow swing (user perspective, edge points). Optional for old saves. */
  flow?: Record<GamePhase, number>;
  /** Player-instruction edge per phase (user perspective) and per-slot kill/death multipliers. */
  instrEdge?: Record<GamePhase, number>;
  instrU?: string[];
  instrO?: string[];
  /** Commentary has named the player who shows the pressure, per side. */
  pressureTold?: { U?: boolean; O?: boolean };
  /** Sum of the pressure edge over the game and the number of ticks, for the analysis. */
  pressureSum?: number;
  pressureTicks?: number;
  /** Sum of individual-moment shifts (user perspective) — liveMoments.ts. */
  momentsNet?: number;
  sec: number;
  killsU: number;
  killsO: number;
  goldU: number;
  goldO: number;
  goldAt5: number | null;
  turretsU: number;
  turretsO: number;
  turtlesU: number;
  turtlesO: number;
  lordsU: number;
  lordsO: number;
  baseHpU: number;
  baseHpO: number;
  momentum: number;
  nextTurtleIdx: number;
  nextLordSec: number;
  pitState: PitState | null;
  lordMarch: LordMarchState | null;
  shoutCd: number;
  shoutsLeft: number;
  activeShout: ActiveShoutState | null;
  pauseNotice: string | null;
  markers: LiveMarker[];
  feed: LiveFeedEvent[];
  pStats: LivePlayerStat[];
  oppPStats: LivePlayerStat[];
  goldHistory: GoldPoint[];
  heroPosU: MinimapHeroPos[];
  heroPosO: MinimapHeroPos[];
  turretStatesU: boolean[];
  turretStatesO: boolean[];
  lastFlash: MinimapFlash | null;
  /** Where the next 15 seconds bring a fight, if they do. The players walk there first. Optional for old saves. */
  brawl?: { x: number; y: number; role: Role } | null;
  draftAdvantage: number;
  draftSummary: string;
  mapMechanic: AnnualMapMechanic;
  triggers: string[];
  done: boolean;
  winner: 'U' | 'O' | null;
}

export interface CoachTip {
  cls: 'good' | 'bad';
  txt: string;
}

export interface GameResultRecord {
  /** Factor breakdown from the user's perspective (matchAnalysis.ts). */
  factors?: Partial<Record<MatchFactorKey, number>>;
  expectedWin?: number;
  /** Quick-sim ratings of the user's starters (slot order), when the user played. */
  userRatings?: number[];
  g: number;
  winner: string;
  winnerName: string;
  killsA: number;
  killsB: number;
  killsU?: number;
  killsO?: number;
  goldDiff?: number;
  uTurrets?: number;
  oTurrets?: number;
  uTurtles?: number;
  oTurtles?: number;
  uLords?: number;
  oLords?: number;
  mins: number;
  moment: string;
  mvp: string;
  triggers: string[];
  tips?: CoachTip[];
  pStats?: LivePlayerStat[];
  oppPStats?: LivePlayerStat[];
  mapMechanic?: string;
  draftAdvantage?: number;
  userHeroes?: string[];
  oppHeroes?: string[];
  enemyMvpHero?: string;
  tacticalBreakdown?: TacticalBreakdownItem[];
  userCompGrade?: CompGrade;
  oppCompGrade?: CompGrade;
  phaseWinners?: { early: 'U' | 'O' | 'EVEN'; mid: 'U' | 'O' | 'EVEN'; late: 'U' | 'O' | 'EVEN' };
  /** Gold of both sides and how the difference went. Only live games, missing in old saves. */
  goldU?: number;
  goldO?: number;
  goldFlow?: GoldPoint[];
  goldMarks?: LiveMarker[];
}

export interface SeriesResult {
  winner: Team;
  loser: Team;
  scoreA: number;
  scoreB: number;
  games: GameResultRecord[];
}

export interface BracketMatch extends SeriesResult {
  a: Team;
  b: Team;
}

export interface MatchModalResult {
  opp: Team;
  won: boolean;
  uScore: number;
  oScore: number;
  games: GameResultRecord[];
  label?: string;
}

export type PlayoffSlotKey = 'p1' | 'p2' | 'ub1' | 'ub2' | 'ubf' | 'lbs' | 'lbf' | 'gf';

export interface PlayoffSpec {
  key: PlayoffSlotKey;
  a: Team;
  b: Team;
  bo: number;
  label: string;
}

export interface PlayoffsState {
  seeds: Team[];
  round: number;
  p1: BracketMatch | null;
  p2: BracketMatch | null;
  ub1: BracketMatch | null;
  ub2: BracketMatch | null;
  ubf: BracketMatch | null;
  lbs: BracketMatch | null;
  lbf: BracketMatch | null;
  gf: BracketMatch | null;
  champion: Team | null;
  runnerUp: Team | null;
}

export interface IntlSpec {
  arr: 'qf' | 'sf' | 'gf';
  idx: number;
  a: Team;
  b: Team;
  bo: number;
  label: string;
}

export interface IntlState {
  round: number;
  eventName: string;
  eventShort: string;
  isMSeries: boolean;
  field: Team[];
  qf: BracketMatch[];
  sf: BracketMatch[];
  gf: BracketMatch | null;
  champion: Team | null;
}

export type MatchFinishTarget =
  | { type: 'PRESEASON'; stage: 'SEMI' | 'FINAL'; opp: Team }
  | { type: 'REGULAR'; roundObj: CalendarRound }
  | { type: 'PLAYOFF'; key: PlayoffSlotKey; a: Team; b: Team; round: number }
  | { type: 'INTL'; arr: 'qf' | 'sf' | 'gf'; idx: number; a: Team; b: Team; round: number };

export interface ActiveMatchState {
  context: MatchContext;
  label: string;
  bestOf: number;
  winsNeeded: number;
  uTeam: Team;
  opp: Team;
  isA: boolean;
  onFinish: MatchFinishTarget;
  phase: MatchPhase;
  gameNum: number;
  uScore: number;
  oScore: number;
  games: GameResultRecord[];
  preTalkDone: boolean;
  preTalkId: string | null;
  /** Wording of the talk options for this break (engine/teamTalk.ts). */
  talkLines?: Record<string, string>;
  preTalkReactions: TalkReaction[];
  indivTalkUsed: boolean;
  interTalkDone: boolean;
  interTalkId: string | null;
  interTalkReactions: TalkReaction[];
  interIndivUsed: boolean;
  talkBuff: TalkBuff;
  enemyPlan: EnemyPlan;
  scoutLevel: number;
  live: LiveGameState | null;
  lastGame: GameResultRecord | null;
  subChangedThisBreak: boolean;
  heroDraft: HeroDraftState | null;
  mapMechanic: AnnualMapMechanic;
  timeoutUsed: boolean;
  timeoutActiveForGame: boolean;
  /** Opponent style-bonus change from adapting its stance to counter the user (edge points, AI side). */
  oppStanceDelta?: number;
}

export interface SeasonSummary {
  userTeam: Team;
  userRank: number;
  isPerfect: boolean;
  isDomChamp: boolean;
  isWorldChamp: boolean;
  intlEventName?: string;
  eloDelta: number;
  badges: string[];
  awards?: SeasonAwards;
  wasSacked?: boolean;
  boardVerdictId?: string;
  boardVerdictEn?: string;
}

export interface GameState {
  /** Names the autosave of this career. Null in careers from before each had its own. */
  careerId: string | null;
  screen: Screen;
  seasonNum: number;
  config: GameConfig;
  seed: string;
  rng: () => number;
  draftStep: number;
  rerolls: number;
  budget: number;
  roster: (Player | null)[];
  coach: Coach | null;
  wheelSlices: WheelSlice[];
  wheelAngle: number;
  spinning: boolean;
  currentSpinResult: TeamSeason | null;
  selectedCandidate: Player | null;
  coachCandidates: Coach[];
  teams: Team[];
  schedule: WeekRounds[];
  week: number;
  stance: TacticalStyle;
  focusRole: Role;
  transferUsed: boolean;
  logs: LogEntry[];
  playoffs: PlayoffsState | null;
  intl: IntlState | null;
  summary: SeasonSummary | null;
  plan: GamePlan;
  fam: Familiarity;
  calDay: number;
  calView: number;
  hubTab: HubTab;
  training: Record<number, [TrainSessionId, TrainSessionId]>;
  trainTemplate: TrainTemplateId;
  dayLog: Record<number, DayLogEntry>;
  scout: number;
  match: ActiveMatchState | null;
  liveSpeed: 1 | 2 | 4 | 8;
  livePaused: boolean;
  autoPause: boolean;
  /** Save format of the day counter: 2 = real dates (engine/seasonCalendar.ts). */
  calendarVersion: number;
  // Rule 01 multi-season active world database & scouting UI state
  worldPlayers: Player[];
  coachesPool: Coach[];
  lastOffSeasonReport: OffSeasonReport | null;
  currentPatch: SeasonalPatch | null;
  // Stage B: Locker Room, Inbox, Parallel MDL, Pre-Season Cup & Dynamic Chemistry
  teamChemistry: number;
  aiClubs: Record<string, AiClubDyn>;
  /** How often the user picked each stance in league matches (AI coaches scout this). */
  userStanceLog: Partial<Record<TacticalStyle, number>>;
  /** Fog of war: how well the user's staff knows each non-owned player (0–100). */
  scoutKnowledge: Record<string, number>;
  scoutAssignments: ScoutAssignment[];
  scoutReports?: Record<string, ScoutReport>;
  shortlist?: ShortlistEntry[];
  /** Free agents training with us, and what came out of it (engine/trials.ts). */
  trials?: { id: string; left: number }[];
  trialData?: Record<string, { rating: number; g: number; day: number }>;
  /** Free scouts watch the shortlist by themselves. */
  scoutAuto?: boolean;
  clubStaff: ClubStaffState | null;
  staffNotes?: StaffNotes[];
  /** Every regular season game: draft, plans and objectives (engine/gameLog.ts). */
  gameLog?: GameLog;
  /** Video work on opponents after the next one, 0-100 per series. The next opponent's is `scout`. */
  oppPrep?: Record<string, number>;
  /** Days of analyst work put into each coming series (engine/oppScout.ts). */
  oppWork?: Record<string, number>;
  /** The series the analyst puts first; null for the next one. */
  oppPriority?: string | null;
  /** How often our analyst read the opponent right this season (engine/oppReport.ts). */
  analystLog?: { season: number; name: string; right: number; total: number; last: string };
  staffCareer: StaffCareerState | null;
  /** Per-lane player instructions ('AUTO' or an instruction id, engine/playerInstructions.ts). */
  playerInstructions: Partial<Record<Role, string>>;
  /** Opposition instruction: lane of the opponent to press. */
  oppTarget: Role | null;
  /** Per-game log of the user's matches for post-match analysis. */
  matchLog: MatchLogEntry[];
  seasonStats: SeasonStats | null;
  /** Finished seasons by player id */
  statsArchive: Record<string, PlayerSeasonLine[]>;
  /** Season for which our MPL list has been handed in (engine/mplList.ts). */
  listSeason: number | null;
  media: MediaState | null;
  narrative: NarrativeState | null;
  promises: PlayerPromise[];
  /** Promises to players over the whole career: players talk. */
  managerTrust: { kept: number; broken: number } | null;
  /** The transfer list holds only players the manager put there (older saves are cleaned once). */
  manualList: boolean;
  /** Date of our series that has been played while the day itself still goes on. */
  playedDay: number | null;
  /** Everybody's home club is known; new faces from now on have to settle in. */
  settlingReady: boolean;
  /** Matters the assistant settles instead of holding "Lanjut". */
  delegated: TaskArea[];
  /** Tasks of one date (absolute day) that the manager chose to let pass. */
  passedTasks: { day: number; ids: string[] } | null;
  squadQuestions: SquadQuestion[];
  /** How often each outlet's transfer rumours came true. */
  rumourRecord: Record<string, { right: number; wrong: number }>;
  inbox: InboxMessage[];
  inboxFilter: InboxCategory;
  mdlLeague: MdlLeagueState | null;
  preSeasonCup: PreSeasonCupState | null;
  leagueSubTab: 'MPL' | 'MDL';
  // Stage C: Finances & Off-Season Transfer Window
  finances: ClubFinanceState | null;
  offSeason: OffSeasonState | null;
  // Stage D: Board Expectations, Sacking & Manager Job Market
  board: BoardState | null;
  managerCareer: ManagerCareerState;
  jobMarket: JobMarketState | null;
  // Rule 05: Full Team Info Dossier, H2H, Club History & Back/Forward Nav History
  selectedClubId?: string | null;
  clubInfoTab?: ClubInfoSubTab;
  navHistory?: NavHistoryEntry[];
  navIndex?: number;
  clubH2H?: Record<string, ClubH2HRecord>;
  clubHistory?: Record<string, ClubSeasonRecord[]>;
  clubForm?: Record<string, ('W' | 'L')[]>;
  // Manager character, coach carousel (domino) & player chat
  managerProfile?: ManagerProfile | null;
  coachCarousel?: CoachCarouselState | null;
  playerChats?: Record<string, ChatMessage[]>;
  chatSelectedId?: string | null;
  scoutFilter: {
    tier: 'ALL' | PlayerTier | 'WONDERKID' | 'LISTED';
    role: 'ALL' | Role;
    nat: 'ALL' | Nationality;
    query: string;
  };
}
