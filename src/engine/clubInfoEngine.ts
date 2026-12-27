import { getClubHeadCoach } from './coachCarousel';
import { knownSignatures } from './oppScout';
import { estOvr } from './scouting';
import { pendingScreen } from './seasonFlow';
import type {
  ClubH2HRecord,
  ClubInfoSubTab,
  ClubProfile,
  ClubSeasonRecord,
  Coach,
  HeroPowerCurve,
  HubTab,
  NavHistoryEntry,
  Player,
  Role,
  SeasonAwards,
  TacticalStyle,
  Team
} from '../types';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { getEffectiveMetaTier, getHeroByName, getHeroMetaScore, HEROES } from '../data/heroes';
import { COACHES, ROLES } from '../data/rosters';
import { ensureBoardState } from './boardEngine';
import { ensureClubFinances } from './financeEngine';
import { ensureSeasonalPatch } from './heroDraft';
import { checkImportQuota } from './ovr';
import { calcUserTeamStats } from './team';

export interface ClubLoreMeta {
  city: string;
  arena: string;
  founded: number;
  philosophyId: string;
  philosophyEn: string;
  rivals: string[];
  youthRating: number; // 1..5
  facilitiesRating: number; // 1..5
  transferPolicyId: string;
  transferPolicyEn: string;
  historicalTitles: { label: string; years: string }[];
  allTimeMvps: string[];
  recordTransfer: string;
  preferredStyle: TacticalStyle;
}

const CLUB_LORE: Record<string, ClubLoreMeta> = {
  ONIC: {
    city: 'Jakarta, Indonesia',
    arena: 'MPL Arena XO Hall (Jakarta Barat)',
    founded: 2018,
    philosophyId: 'Dominasi makro presisi, disiplin objektif, dan permainan cepat bertempo tinggi.',
    philosophyEn: 'Precision macro dominance, objective discipline, and high-tempo execution.',
    rivals: ['RRQ', 'BTR', 'TLID'],
    youthRating: 5,
    facilitiesRating: 5,
    transferPolicyId: 'Rekrut superstar jadi & talenta elit Filipina/Indonesia',
    transferPolicyEn: 'Sign proven superstars & elite PH/ID talent',
    historicalTitles: [
      { label: 'MPL Indonesia Champion (6x)', years: 'S3, S8, S10, S11, S12, S13' },
      { label: 'MSC Southeast Asia Champion (2x)', years: '2019, 2023' }
    ],
    allTimeMvps: ['Kairi (S10–S13)', 'Sanz (S11–S13)', 'CW (S12)'],
    recordTransfer: 'Kairi (PH Import — Rp 2,40M est.)',
    preferredStyle: 'OBJ'
  },
  BTR: {
    city: 'Jakarta, Indonesia',
    arena: 'Bigetron Gaming House & MPL Arena',
    founded: 2017,
    philosophyId: 'Agresi early-game agresif, mekanik lane tajam, dan kontes Turtle/Lord tanpa ragu.',
    philosophyEn: 'Aggressive early-game tempo, razor-sharp laning, and fearless objective contests.',
    rivals: ['ONIC', 'RRQ', 'AE'],
    youthRating: 5,
    facilitiesRating: 5,
    transferPolicyId: 'Kembangkan akademi BTR Beta & datangkan carry top-tier',
    transferPolicyEn: 'Promote BTR Academy prodigies & sign top-tier carries',
    historicalTitles: [
      { label: 'MPL Indonesia Champion', years: 'S17 (Defending S18)' },
      { label: 'MDL Indonesia Champion', years: 'S9' }
    ],
    allTimeMvps: ['Super Kenn (S14)', 'Emann (S15–S17)', 'Moreno (S16)'],
    recordTransfer: 'Emann (PH Import — Rp 2,10M est.)',
    preferredStyle: 'AGGRO'
  },
  RRQ: {
    city: 'Jakarta, Indonesia',
    arena: 'RRQ Kingdom HQ & MPL Arena',
    founded: 2017,
    philosophyId: 'Gaya bermain eksplosif, teamfight 5v5 terorganisir, dan mentalitas panggung besar.',
    philosophyEn: 'Explosive skirmishing, structured 5v5 teamfights, and big-stage mentality.',
    rivals: ['EVOS', 'ONIC', 'AE'],
    youthRating: 5,
    facilitiesRating: 5,
    transferPolicyId: 'Orbitkan wonderkid RRQ Sena & perburuan bintang nasional',
    transferPolicyEn: 'Promote RRQ Sena prodigies & pursue marquee domestic stars',
    historicalTitles: [
      { label: 'MPL Indonesia Champion (4x)', years: 'S2, S5, S6, S9' },
      { label: 'M-Series Runner-Up / Top 3', years: 'M1, M2, M4' }
    ],
    allTimeMvps: ['Alberttt (S6–S9)', 'Skylar (S13–S14)', 'Sutsujin (S14)'],
    recordTransfer: 'Skylar / Sutsujin Domestic Core (Rp 1,85M est.)',
    preferredStyle: 'AGGRO'
  },
  EVOS: {
    city: 'Jakarta, Indonesia',
    arena: 'EVOS ITF & MPL Arena Jakarta',
    founded: 2017,
    philosophyId: 'Eksekusi macro split-push & teamfight terukur dengan warisan juara dunia M1.',
    philosophyEn: 'Disciplined macro split-push & calculated teamfights built on M1 championship heritage.',
    rivals: ['RRQ', 'AE', 'BTR'],
    youthRating: 4,
    facilitiesRating: 5,
    transferPolicyId: 'Sinergi lulusan EVOS Icon & akuisisi pemain berpengalaman',
    transferPolicyEn: 'Blend EVOS Icon graduates with seasoned signings',
    historicalTitles: [
      { label: 'M1 World Championship Winner', years: '2019' },
      { label: 'MPL Indonesia Champion (2x)', years: 'S4, S7' },
      { label: 'WCG / IESF Gold Medal', years: '2022' }
    ],
    allTimeMvps: ['Branz (S11)', 'Anavel (S13)', 'Alberttt (S15)'],
    recordTransfer: 'Alberttt Blockbuster Signing (Rp 2,20M est.)',
    preferredStyle: 'BALANCED'
  },
  TLID: {
    city: 'Jakarta, Indonesia',
    arena: 'Liquid ID Facility & MPL Arena',
    founded: 2020,
    philosophyId: 'Draft fleksibel, mekanik muda cepat, dan adaptasi patch paling agresif di liga.',
    philosophyEn: 'Flexible drafts, rapid young mechanics, and aggressive patch adaptation.',
    rivals: ['ONIC', 'BTR', 'RRQ'],
    youthRating: 5,
    facilitiesRating: 5,
    transferPolicyId: 'Akademi terbaik di Indonesia (promosi wonderkid usia 17–19)',
    transferPolicyEn: 'Best-in-class Indonesian youth pipeline (ages 17–19)',
    historicalTitles: [
      { label: 'MPL Indonesia Champion', years: 'S14' },
      { label: 'M6 World Championship Runner-Up', years: '2024' }
    ],
    allTimeMvps: ['Faviannn (S14)', 'AeronnShikii (S14)', 'Widy (MDL S14)'],
    recordTransfer: 'TLID Academy Core Promotion (Internal)',
    preferredStyle: 'AGGRO'
  },
  NAVI: {
    city: 'Jakarta, Indonesia (Global HQ Kyiv)',
    arena: 'NAVI SEA Performance Center',
    founded: 2024,
    philosophyId: 'Disiplin Eropa dipadukan agresi Asia Tenggara — terstruktur di objektif & draft.',
    philosophyEn: 'European discipline fused with SEA aggression — structured drafts & objective play.',
    rivals: ['TLID', 'ONIC', 'EVOS'],
    youthRating: 4,
    facilitiesRating: 5,
    transferPolicyId: 'Rekrutmen berbasis data analitik & scouting lintas SEA',
    transferPolicyEn: 'Analytics-driven recruitment & cross-SEA scouting',
    historicalTitles: [{ label: 'MPL ID Contender Era', years: 'S15–S18' }],
    allTimeMvps: ['Karss (S16)', 'Woshipaul (S17)'],
    recordTransfer: 'NAVI SEA Franchise Entry Roster (Rp 1,90M est.)',
    preferredStyle: 'OBJ'
  },
  AE: {
    city: 'Jakarta, Indonesia',
    arena: 'Alter Ego HQ & MPL Arena',
    founded: 2018,
    philosophyId: 'Gaya bermain penuh kejutan, pickoff agresif, dan draft pocket-pick kreatif.',
    philosophyEn: 'Unpredictable skirmishes, aggressive pickoffs, and creative pocket-pick drafts.',
    rivals: ['EVOS', 'RRQ', 'DEWA'],
    youthRating: 4,
    facilitiesRating: 4,
    transferPolicyId: 'Fokus bakat lokal Indonesia & pemain undervalued dari MDL',
    transferPolicyEn: 'Focus on Indonesian talent & undervalued MDL breakouts',
    historicalTitles: [
      { label: 'MPLI One Esports Champion', years: '2020' },
      { label: 'MPL Indonesia Runner-Up', years: 'S6' }
    ],
    allTimeMvps: ['Nino (S12–S15)', 'Rinee (S16)'],
    recordTransfer: 'Nino Long-Term Extension (Rp 1,10M est.)',
    preferredStyle: 'AGGRO'
  },
  DEWA: {
    city: 'Tangerang, Indonesia',
    arena: 'Dewa United Esports Basecamp',
    founded: 2021,
    philosophyId: 'Struktur defensif solid, scaling late-game sabar, dan eksekusi Lord disiplin.',
    philosophyEn: 'Solid defensive structure, patient late-game scaling, and disciplined Lord setups.',
    rivals: ['AE', 'GEEK', 'EVOS'],
    youthRating: 3,
    facilitiesRating: 4,
    transferPolicyId: 'Pemain veteran stabil dipadu bintang muda MDL Heka',
    transferPolicyEn: 'Steady veterans paired with Dewa United Heka prospects',
    historicalTitles: [{ label: 'MDL Indonesia Contender', years: 'S7–S13' }],
    allTimeMvps: ['Watt (S12)', 'Reyy (S14)'],
    recordTransfer: 'Reyy Franchise Signing (Rp 950 Jt est.)',
    preferredStyle: 'SCALE'
  },
  GEEK: {
    city: 'Jakarta, Indonesia',
    arena: 'Geek Fam Gaming House',
    founded: 2019,
    philosophyId: 'Mentalitas underdog pantang menyerah — spesialis counter-draft dan late-game comeback.',
    philosophyEn: 'Relentless underdog mentality — counter-draft specialists & late-game comebacks.',
    rivals: ['DEWA', 'AE', 'RRQ'],
    youthRating: 4,
    facilitiesRating: 3,
    transferPolicyId: 'Scouting hemat biaya, bebas transfer (LFT), & pinjaman talenta muda',
    transferPolicyEn: 'Moneyball scouting, free agents (LFT), & loan deals',
    historicalTitles: [
      { label: 'MPL Indonesia Runner-Up', years: 'S12' },
      { label: 'M5 World Championship Top 6', years: '2023' }
    ],
    allTimeMvps: ['Baloyskie (S12–S14)', 'Caderaa (S13)'],
    recordTransfer: 'Baloyskie Value Signing (Rp 780 Jt est.)',
    preferredStyle: 'SCALE'
  }
};

export interface ClubLaneStrength {
  role: Role;
  playerName: string;
  playerId: string | null;
  ovr: number;
  tag: 'CARRY' | 'WEAK' | 'NORMAL';
}

export interface ClubMustBanHero {
  heroId: string;
  heroName: string;
  ownerName: string;
  role: Role;
  tier: string;
}

export interface ClubDossier {
  id: string;
  name: string;
  short: string;
  color: string;
  kind: 'USER' | 'MPL_AI' | 'MDL' | 'INTL';
  isUser: boolean;
  leagueLabel: string;
  tier: 1 | 2 | 3;
  prestige: number;
  fanbase: number;
  city: string;
  arena: string;
  founded: number;
  philosophyId: string;
  philosophyEn: string;
  rivals: { id: string; name: string; short: string }[];
  coach: Coach | null;
  coachName: string;
  coachPerkDesc: string;
  historicalTitles: { label: string; years: string }[];
  allTimeMvps: string[];
  recordTransfer: string;
  // Standings & Form
  rank: number | null;
  wins: number;
  losses: number;
  gameW: number;
  gameL: number;
  form: ('W' | 'L')[];
  h2h: ClubH2HRecord;
  // Squad & Depth
  starters: Player[];
  subs: Player[];
  academyName: string | null;
  academyId: string | null;
  academyPlayers: Player[];
  parentOrgId: string | null;
  parentOrgName: string | null;
  avgOvr: number;
  avgAge: number;
  chemistry: number;
  importStarterCount: number;
  importClubCount: number;
  // Tactical Dossier
  preferredStyle: TacticalStyle;
  powerCurve: HeroPowerCurve;
  laneStrengths: ClubLaneStrength[];
  strongestLane: ClubLaneStrength | null;
  weakestLane: ClubLaneStrength | null;
  mustBanHeroes: ClubMustBanHero[];
  // Finances & Facilities
  youthRating: number;
  facilitiesRating: number;
  transferPolicyId: string;
  transferPolicyEn: string;
  financialStatusId: string;
  financialStatusEn: string;
  estBudgetRange: string;
  expiringPlayers: Player[];
  // History
  seasonHistory: ClubSeasonRecord[];
}

/** Static facilities rating (1–5) from club lore; 3 when unknown. */
export function getLoreFacilitiesRating(orgId: string): number {
  return CLUB_LORE[orgId]?.facilitiesRating ?? 3;
}

/** Training facilities (1–5): the user's club uses its upgradable facility (staff.ts). */
export function getClubFacilitiesRating(orgId: string): number {
  if (orgId === STATE.config.franchiseId && STATE.clubStaff?.orgId === orgId) return STATE.clubStaff.facilities.TRAINING;
  return getLoreFacilitiesRating(orgId);
}

export function ensureClubTracking(): void {
  if (!STATE.clubH2H) STATE.clubH2H = {};
  if (!STATE.clubHistory) STATE.clubHistory = {};
  if (!STATE.clubForm) STATE.clubForm = {};
  if (!STATE.navHistory) STATE.navHistory = [];
  if (typeof STATE.navIndex !== 'number') STATE.navIndex = -1;
  if (!STATE.clubInfoTab) STATE.clubInfoTab = 'OVERVIEW';
}

export function resolveClubOrgId(rawId: string | null | undefined): string {
  if (!rawId || rawId === 'USER') return STATE.config.franchiseId || 'EVOS';
  return rawId;
}

export function recordClubMatchTracking(
  teamA: Team,
  teamB: Team,
  scoreA: number,
  scoreB: number,
  winnerId: string
): void {
  ensureClubTracking();
  const idA = resolveClubOrgId(teamA.id);
  const idB = resolveClubOrgId(teamB.id);
  const aWon = winnerId === teamA.id;

  const pushForm = (cid: string, res: 'W' | 'L') => {
    const arr = STATE.clubForm![cid] || [];
    arr.push(res);
    if (arr.length > 5) arr.shift();
    STATE.clubForm![cid] = arr;
  };
  pushForm(idA, aWon ? 'W' : 'L');
  pushForm(idB, aWon ? 'L' : 'W');

  if (teamA.isUser || teamB.isUser) {
    const oppId = teamA.isUser ? idB : idA;
    const uWon = teamA.isUser ? aWon : !aWon;
    const uGames = teamA.isUser ? scoreA : scoreB;
    const oGames = teamA.isUser ? scoreB : scoreA;
    const rec = STATE.clubH2H![oppId] || { wins: 0, losses: 0, gameW: 0, gameL: 0 };
    if (uWon) rec.wins++;
    else rec.losses++;
    rec.gameW += uGames;
    rec.gameL += oGames;
    rec.lastResult = `${uWon ? 'W' : 'L'} ${uGames}–${oGames}`;
    rec.lastSeason = STATE.seasonNum || 18;
    STATE.clubH2H![oppId] = rec;
  }
}

export function recordAllClubsSeasonHistory(
  standings: Team[],
  championId: string | null,
  runnerUpId: string | null,
  awards?: SeasonAwards
): void {
  ensureClubTracking();
  const sNum = STATE.seasonNum || 18;
  standings.forEach((tm, idx) => {
    const cid = resolveClubOrgId(tm.id);
    const list = STATE.clubHistory![cid] || [];
    if (list.some((x) => x.season === sNum)) return;
    const finish =
      tm.id === championId
        ? 'Champion'
        : tm.id === runnerUpId
          ? 'Runner-Up'
          : idx < 6
            ? 'Playoffs'
            : `Rank #${idx + 1}`;
    const clubMvp = awards?.regSeasonMvp?.club === tm.name ? awards.regSeasonMvp.name : undefined;
    list.unshift({
      season: sNum,
      rank: idx + 1,
      wins: tm.wins,
      losses: tm.losses,
      playoffFinish: finish,
      mvpName: clubMvp
    });
    STATE.clubHistory![cid] = list.slice(0, 12);
  });
}

// ===== FM BACK (<-) / FORWARD (->) NAVIGATION HISTORY =====
function currentNavSnapshot(): NavHistoryEntry {
  return {
    screen: STATE.screen,
    hubTab: STATE.hubTab,
    clubId: STATE.selectedClubId ?? null,
    clubSubTab: STATE.clubInfoTab ?? 'OVERVIEW'
  };
}

function sameNav(a: NavHistoryEntry | undefined, b: NavHistoryEntry): boolean {
  if (!a) return false;
  return a.screen === b.screen && a.hubTab === b.hubTab && (a.clubId || null) === (b.clubId || null);
}

export function pushNavHistory(next: NavHistoryEntry): void {
  ensureClubTracking();
  const hist = STATE.navHistory!;
  if (hist.length === 0) {
    hist.push(currentNavSnapshot());
    STATE.navIndex = 0;
  }
  const cur = hist[STATE.navIndex!];
  if (sameNav(cur, next)) return;
  // Drop forward stack if user branches from middle
  hist.splice(STATE.navIndex! + 1);
  hist.push(next);
  if (hist.length > 35) {
    hist.shift();
  }
  STATE.navIndex = hist.length - 1;
}

export function navigateToHubTab(tab: HubTab): void {
  const next: NavHistoryEntry = {
    screen: 'SEASON',
    hubTab: tab,
    clubId: tab === 'CLUB_INFO' ? resolveClubOrgId('USER') : null,
    clubSubTab: tab === 'CLUB_INFO' ? STATE.clubInfoTab || 'OVERVIEW' : undefined
  };
  pushNavHistory(next);
  STATE.screen = 'SEASON';
  STATE.hubTab = tab;
  if (tab === 'CLUB_INFO' && !STATE.selectedClubId) {
    STATE.selectedClubId = resolveClubOrgId('USER');
  }
  requestRender();
}

export function openClubInfo(clubId: string, subTab?: ClubInfoSubTab): void {
  const resolved = resolveClubOrgId(clubId);
  const nextTab = subTab || 'OVERVIEW';
  pushNavHistory({
    screen: 'SEASON',
    hubTab: 'CLUB_INFO',
    clubId: resolved,
    clubSubTab: nextTab
  });
  STATE.screen = 'SEASON';
  STATE.hubTab = 'CLUB_INFO';
  STATE.selectedClubId = resolved;
  STATE.clubInfoTab = nextTab;
  // Close any open modal or drawer cleanly
  if (typeof document !== 'undefined') {
    document.getElementById('modalBackdrop')?.classList.remove('open');
    document.getElementById('playerDrawer')?.classList.remove('open');
    document.getElementById('drawerBackdrop')?.classList.remove('open');
  }
  requestRender();
}

export function setClubInfoTab(subTab: ClubInfoSubTab): void {
  STATE.clubInfoTab = subTab;
  ensureClubTracking();
  const cur = STATE.navHistory![STATE.navIndex!];
  if (cur && cur.hubTab === 'CLUB_INFO') {
    cur.clubSubTab = subTab;
  }
  requestRender();
}

export function canNavBack(): boolean {
  ensureClubTracking();
  return (STATE.navIndex ?? 0) > 0;
}

export function canNavForward(): boolean {
  ensureClubTracking();
  return (STATE.navIndex ?? -1) >= 0 && (STATE.navIndex ?? 0) < (STATE.navHistory?.length ?? 0) - 1;
}

export function navBack(): void {
  if (!canNavBack()) return;
  STATE.navIndex = (STATE.navIndex ?? 1) - 1;
  const entry = STATE.navHistory![STATE.navIndex];
  if (!entry) return;
  // A full screen that has been left behind (an old transfer window) opens the club pages instead
  STATE.screen = entry.screen === pendingScreen() ? entry.screen : 'SEASON';
  STATE.hubTab = entry.hubTab;
  if (entry.clubId !== undefined) STATE.selectedClubId = entry.clubId;
  if (entry.clubSubTab) STATE.clubInfoTab = entry.clubSubTab;
  requestRender();
}

export function navForward(): void {
  if (!canNavForward()) return;
  STATE.navIndex = (STATE.navIndex ?? 0) + 1;
  const entry = STATE.navHistory![STATE.navIndex];
  if (!entry) return;
  // A full screen that has been left behind (an old transfer window) opens the club pages instead
  STATE.screen = entry.screen === pendingScreen() ? entry.screen : 'SEASON';
  STATE.hubTab = entry.hubTab;
  if (entry.clubId !== undefined) STATE.selectedClubId = entry.clubId;
  if (entry.clubSubTab) STATE.clubInfoTab = entry.clubSubTab;
  requestRender();
}

// ===== TACTICAL DOSSIER COMPUTATION =====
function computePowerCurveFromRoster(starters: Player[], preferredStyle: TacticalStyle): HeroPowerCurve {
  let sumE = 0;
  let sumM = 0;
  let sumL = 0;
  let count = 0;
  starters.forEach((p) => {
    (p.signatureHeroes || []).forEach((hName) => {
      const h = getHeroByName(hName);
      if (!h) return;
      sumE += h.powerCurve.early;
      sumM += h.powerCurve.mid;
      sumL += h.powerCurve.late;
      count++;
    });
  });
  if (count > 0) {
    return {
      early: Math.round(sumE / count),
      mid: Math.round(sumM / count),
      late: Math.round(sumL / count)
    };
  }
  if (preferredStyle === 'AGGRO') return { early: 89, mid: 85, late: 74 };
  if (preferredStyle === 'SCALE') return { early: 71, mid: 82, late: 92 };
  if (preferredStyle === 'OBJ') return { early: 80, mid: 90, late: 84 };
  return { early: 81, mid: 84, late: 82 };
}

function computeMustBans(starters: Player[]): ClubMustBanHero[] {
  const patch = ensureSeasonalPatch();
  const candidates: (ClubMustBanHero & { score: number })[] = [];
  const seen = new Set<string>();

  starters.forEach((p) => {
    knownSignatures(p).heroes.forEach((hName, idx) => {
      const h = getHeroByName(hName);
      if (!h || seen.has(h.id)) return;
      seen.add(h.id);
      const tier = getEffectiveMetaTier(h, patch);
      const score = estOvr(p) * 0.8 + getHeroMetaScore(tier) * 5 + (idx === 0 ? 4 : 0);
      candidates.push({
        heroId: h.id,
        heroName: h.name,
        ownerName: p.baseName,
        role: p.role,
        tier,
        score
      });
    });
  });

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, 4).map(({ score: _s, ...rest }) => rest);
}

function buildLaneStrengths(starters: Player[], fallbackRoleRatings?: Record<Role, number>, fallbackShort = 'CLB'): ClubLaneStrength[] {
  const rows: ClubLaneStrength[] = ROLES.map((role, idx) => {
    const p = starters[idx] || starters.find((x) => x.role === role);
    return {
      role,
      playerName: p ? p.baseName : `${fallbackShort} ${role}`,
      playerId: p ? p.id : null,
      ovr: p ? estOvr(p) : Math.round(fallbackRoleRatings?.[role] ?? 78),
      tag: 'NORMAL'
    };
  });
  if (rows.length) {
    const sorted = [...rows].sort((a, b) => b.ovr - a.ovr);
    sorted[0].tag = 'CARRY';
    sorted[sorted.length - 1].tag = 'WEAK';
  }
  return rows;
}

function estimateFinancesForAI(club: ClubProfile): {
  statusId: string;
  statusEn: string;
  range: string;
} {
  if (club.tier === 1) {
    return {
      statusId: 'Kaya (Rich) — Anggaran Transfer Besar',
      statusEn: 'Rich — High Transfer & Wage Power',
      range: `Rp ${(club.budgetJt / 1000 - 0.5).toFixed(1)}M – Rp ${(club.budgetJt / 1000 + 0.6).toFixed(1)}M`
    };
  }
  if (club.tier === 2) {
    return {
      statusId: 'Aman (Secure) — Finansial Sehat',
      statusEn: 'Secure — Healthy Club Finances',
      range: `Rp ${(club.budgetJt / 1000 - 0.4).toFixed(1)}M – Rp ${(club.budgetJt / 1000 + 0.4).toFixed(1)}M`
    };
  }
  return {
    statusId: 'Ketat (Tight) — Fokus Value Scouting',
    statusEn: 'Tight — Value Scouting & Loans',
    range: `Rp ${(Math.max(0.6, club.budgetJt / 1000 - 0.3)).toFixed(1)}M – Rp ${(club.budgetJt / 1000 + 0.3).toFixed(1)}M`
  };
}

export function buildClubDossier(rawId: string): ClubDossier {
  ensureClubTracking();
  const id = resolveClubOrgId(rawId);
  const userOrgId = STATE.config.franchiseId || 'EVOS';
  const isUser = id === userOrgId;

  // 1. Check MPL ID S18 Clubs (User or AI Rival)
  const s18 = S18_CLUBS.find((c) => c.orgId === id);
  if (s18) {
    const lore = CLUB_LORE[s18.orgId] || CLUB_LORE.EVOS;
    const sortedStandings = [...STATE.teams].sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL));
    const teamIdx = sortedStandings.findIndex((t) => (isUser ? t.isUser : t.id === s18.orgId));
    const teamObj = teamIdx >= 0 ? sortedStandings[teamIdx] : null;

    let starters: Player[] = [];
    let subs: Player[] = [];
    if (isUser) {
      starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
      subs = STATE.roster.slice(5).filter((p): p is Player => p !== null);
    } else if (STATE.worldPlayers.length > 0) {
      const full = getClubRosterFromWorld(STATE.worldPlayers, s18.orgId);
      starters = full.slice(0, 5);
      subs = full.slice(5);
    }

    const academyPlayers = STATE.worldPlayers.filter((p) => p.tier === 'MDL' && p.clubId === s18.academyId);
    const allMain = [...starters, ...subs];
    const avgOvr = starters.length
      ? +(starters.reduce((a, p) => a + p.rating, 0) / starters.length).toFixed(1)
      : +(teamObj?.power ?? 82).toFixed(1);
    const avgAge = allMain.length
      ? +(allMain.reduce((a, p) => a + (p.age ?? 20), 0) / allMain.length).toFixed(1)
      : 20.4;

    const quota = checkImportQuota(allMain);
    const coach = isUser
      ? STATE.coach
      : getClubHeadCoach(s18.orgId) || COACHES[0];

    const preferredStyle = isUser ? STATE.stance : teamObj?.style || lore.preferredStyle;
    const powerCurve = computePowerCurveFromRoster(starters, preferredStyle);
    const laneStrengths = buildLaneStrengths(starters, teamObj?.roleRatings ?? undefined, s18.short);
    const strongestLane = laneStrengths.find((l) => l.tag === 'CARRY') || null;
    const weakestLane = laneStrengths.find((l) => l.tag === 'WEAK') || null;
    const mustBanHeroes = computeMustBans(starters);
    const expiringPlayers = allMain.filter((p) => (p.contract?.seasonsLeft ?? 2) <= 1);
    const estFin = estimateFinancesForAI(s18);

    const userFin = isUser && STATE.config.gameType === 'CAREER_S18' ? ensureClubFinances() : null;
    if (isUser && STATE.config.gameType === 'CAREER_S18') ensureBoardState();

    const chem = isUser ? STATE.teamChemistry ?? 72 : Math.round(clamp(74 + (s18.prestige - 78) * 0.45, 62, 90));

    return {
      id: s18.orgId,
      name: isUser ? STATE.config.teamName : s18.name,
      short: s18.short,
      color: s18.color,
      kind: isUser ? 'USER' : 'MPL_AI',
      isUser,
      leagueLabel: `MPL Indonesia · Season ${STATE.seasonNum || 18}`,
      tier: s18.tier,
      prestige: userFin?.prestige ?? s18.prestige,
      fanbase: userFin?.fanbase ?? s18.fanbase,
      city: lore.city,
      arena: lore.arena,
      founded: lore.founded,
      philosophyId: lore.philosophyId,
      philosophyEn: lore.philosophyEn,
      rivals: lore.rivals
        .map((rid) => S18_CLUBS.find((c) => c.orgId === rid))
        .filter((c): c is ClubProfile => Boolean(c))
        .map((c) => ({ id: c.orgId, name: c.name, short: c.short })),
      coach: coach || null,
      coachName: coach?.name || `${s18.short} Head Coach`,
      coachPerkDesc: coach ? L(coach.desc_id, coach.desc_en) : '-',
      historicalTitles: lore.historicalTitles,
      allTimeMvps: lore.allTimeMvps,
      recordTransfer: lore.recordTransfer,
      rank: teamIdx >= 0 ? teamIdx + 1 : null,
      wins: teamObj?.wins ?? 0,
      losses: teamObj?.losses ?? 0,
      gameW: teamObj?.gameW ?? 0,
      gameL: teamObj?.gameL ?? 0,
      form: STATE.clubForm![s18.orgId] || [],
      h2h: STATE.clubH2H![s18.orgId] || { wins: 0, losses: 0, gameW: 0, gameL: 0 },
      starters,
      subs,
      academyName: s18.academyName,
      academyId: s18.academyId,
      academyPlayers,
      parentOrgId: null,
      parentOrgName: null,
      avgOvr: isUser ? calcUserTeamStats().total : avgOvr,
      avgAge,
      chemistry: chem,
      importStarterCount: quota.starterForeign,
      importClubCount: quota.totalForeign,
      preferredStyle,
      powerCurve,
      laneStrengths,
      strongestLane,
      weakestLane,
      mustBanHeroes,
      youthRating: lore.youthRating,
      facilitiesRating: lore.facilitiesRating,
      transferPolicyId: lore.transferPolicyId,
      transferPolicyEn: lore.transferPolicyEn,
      financialStatusId: estFin.statusId,
      financialStatusEn: estFin.statusEn,
      estBudgetRange: estFin.range,
      expiringPlayers,
      seasonHistory: STATE.clubHistory![s18.orgId] || []
    };
  }

  // 2. Check MDL Indonesia Club
  const mdlStanding = STATE.mdlLeague?.teams.find((t) => t.id === id);
  const mdlDef = MDL_CLUBS.find((m) => m.id === id);
  if (mdlStanding || mdlDef) {
    const mName = mdlStanding?.name || mdlDef?.name || id;
    const mShort = mdlStanding?.short || mdlDef?.short || id.slice(0, 4);
    const mColor = mdlStanding?.color || mdlDef?.color || '#38bdf8';
    const parentOrgId = mdlStanding?.parentOrgId ?? mdlDef?.parentOrgId ?? null;
    const parentClub = parentOrgId ? S18_CLUBS.find((c) => c.orgId === parentOrgId) : null;
    const mdlRoster = STATE.worldPlayers.filter((p) => p.clubId === id);
    const starters = mdlRoster.slice(0, 5);
    const subs = mdlRoster.slice(5);
    const avgOvr = starters.length
      ? +(starters.reduce((a, p) => a + p.rating, 0) / starters.length).toFixed(1)
      : +(mdlStanding?.power ?? 73).toFixed(1);
    const avgAge = mdlRoster.length
      ? +(mdlRoster.reduce((a, p) => a + (p.age ?? 18), 0) / mdlRoster.length).toFixed(1)
      : 18.5;
    const quota = checkImportQuota(mdlRoster);
    const powerCurve = computePowerCurveFromRoster(starters, 'AGGRO');
    const laneStrengths = buildLaneStrengths(starters, undefined, mShort);

    return {
      id,
      name: mName,
      short: mShort,
      color: mColor,
      kind: 'MDL',
      isUser: false,
      leagueLabel: `MDL Indonesia · Season ${(STATE.seasonNum || 18) - 4}`,
      tier: 3,
      prestige: parentClub ? Math.max(55, parentClub.prestige - 22) : 56,
      fanbase: parentClub ? Math.max(50, parentClub.fanbase - 25) : 48,
      city: 'Jakarta, Indonesia',
      arena: 'MDL Indonesia Studio',
      founded: 2020,
      philosophyId: 'Pengembangan pemain muda berbakat dan promosi menuju panggung MPL ID.',
      philosophyEn: 'Youth development & fast-tracking prospects to the MPL ID stage.',
      rivals: parentClub ? [{ id: parentClub.orgId, name: parentClub.name, short: parentClub.short }] : [],
      coach: null,
      coachName: `${mShort} Development Coach`,
      coachPerkDesc: L('Fokus pertumbuhan talenta muda MDL', 'Youth prospect development focus'),
      historicalTitles: [{ label: 'MDL Indonesia Development League', years: 'S1–S14' }],
      allTimeMvps: starters[0] ? [`${starters[0].baseName} (MDL Prospect)`] : [],
      recordTransfer: L('Promosi Akademi Internal', 'Internal Academy Call-Ups'),
      rank: STATE.mdlLeague
        ? [...STATE.mdlLeague.teams]
            .sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL))
            .findIndex((t) => t.id === id) + 1
        : null,
      wins: mdlStanding?.wins ?? 0,
      losses: mdlStanding?.losses ?? 0,
      gameW: mdlStanding?.gameW ?? 0,
      gameL: mdlStanding?.gameL ?? 0,
      form: [],
      h2h: STATE.clubH2H![id] || { wins: 0, losses: 0, gameW: 0, gameL: 0 },
      starters,
      subs,
      academyName: null,
      academyId: null,
      academyPlayers: [],
      parentOrgId,
      parentOrgName: parentClub?.name ?? null,
      avgOvr,
      avgAge,
      chemistry: 76,
      importStarterCount: quota.starterForeign,
      importClubCount: quota.totalForeign,
      preferredStyle: 'AGGRO',
      powerCurve,
      laneStrengths,
      strongestLane: laneStrengths.find((l) => l.tag === 'CARRY') || null,
      weakestLane: laneStrengths.find((l) => l.tag === 'WEAK') || null,
      mustBanHeroes: computeMustBans(starters),
      youthRating: parentClub ? 4 : 3,
      facilitiesRating: parentClub ? 4 : 3,
      transferPolicyId: 'Pembinaan pemain usia 16–20 tahun & scouting open qualifier',
      transferPolicyEn: 'Developing ages 16–20 prospects & open qualifier scouting',
      financialStatusId: 'Akademi / Development Tier',
      financialStatusEn: 'Academy / Development Tier',
      estBudgetRange: 'Rp 300 Jt – Rp 650 Jt',
      expiringPlayers: mdlRoster.filter((p) => (p.contract?.seasonsLeft ?? 2) <= 1),
      seasonHistory: []
    };
  }

  // 3. Check International Club (from STATE.intl or fallback)
  const intlTeam = STATE.intl?.field.find((t) => t.id === id || t.short === id || t.name === id);
  const iName = intlTeam?.name || id;
  const iShort = intlTeam?.short || id.slice(0, 4).toUpperCase();
  const iStyle = intlTeam?.style || 'OBJ';
  const rng = hashSeed(`INTL_DOSSIER_${iName}`);
  const laneStrengths = ROLES.map((role, idx) => {
    const rawName = intlTeam?.rosterNames?.[idx];
    const pName = rawName ? rawName.split(':')[1] || rawName : `${iShort} ${role}`;
    return {
      role,
      playerName: pName,
      playerId: null,
      ovr: Math.round(intlTeam?.roleRatings?.[role] ?? (intlTeam?.power ?? 88) + (rng() - 0.5) * 4),
      tag: 'NORMAL' as 'CARRY' | 'WEAK' | 'NORMAL'
    };
  });
  const sortedL = [...laneStrengths].sort((a, b) => b.ovr - a.ovr);
  if (sortedL[0]) sortedL[0].tag = 'CARRY';
  if (sortedL[sortedL.length - 1]) sortedL[sortedL.length - 1].tag = 'WEAK';

  const mustBanHeroes: ClubMustBanHero[] = ROLES.slice(0, 3).map((role, idx) => {
    const roleH = HEROES.filter((h) => h.primaryRoles.includes(role) && h.baseMetaTier === 'S');
    const pick = roleH[Math.floor(rng() * roleH.length)] || HEROES[idx];
    return {
      heroId: pick.id,
      heroName: pick.name,
      ownerName: laneStrengths[idx]?.playerName || role,
      role,
      tier: pick.baseMetaTier
    };
  });

  return {
    id,
    name: iName,
    short: iShort,
    color: intlTeam?.color || '#38bdf8',
    kind: 'INTL',
    isUser: false,
    leagueLabel: STATE.intl?.eventName || 'International Championship',
    tier: 1,
    prestige: 90,
    fanbase: 88,
    city: L('Panggung Global (SEA / Global)', 'Global Stage (PH / MY / EECA / MENA)'),
    arena: 'International Championship Main Stage',
    founded: 2019,
    philosophyId: 'Tim elit internasional dengan disiplin makro dan mekanik tingkat dunia.',
    philosophyEn: 'Elite international powerhouse with world-class macro and mechanical discipline.',
    rivals: [],
    coach: null,
    coachName: `${iShort} International Head Coach`,
    coachPerkDesc: L('Adaptasi draft panggung internasional', 'International stage draft adaptation'),
    historicalTitles: [{ label: 'Regional Champion & Global Finalist', years: '2023–2026' }],
    allTimeMvps: [sortedL[0]?.playerName || `${iShort} Carry`],
    recordTransfer: 'International Franchise Core',
    rank: null,
    wins: intlTeam?.wins ?? 0,
    losses: intlTeam?.losses ?? 0,
    gameW: intlTeam?.gameW ?? 0,
    gameL: intlTeam?.gameL ?? 0,
    form: STATE.clubForm![id] || [],
    h2h: STATE.clubH2H![id] || { wins: 0, losses: 0, gameW: 0, gameL: 0 },
    starters: [],
    subs: [],
    academyName: null,
    academyId: null,
    academyPlayers: [],
    parentOrgId: null,
    parentOrgName: null,
    avgOvr: +(intlTeam?.power ?? 88).toFixed(1),
    avgAge: 21.0,
    chemistry: 88,
    importStarterCount: 0,
    importClubCount: 0,
    preferredStyle: iStyle,
    powerCurve: computePowerCurveFromRoster([], iStyle),
    laneStrengths,
    strongestLane: sortedL[0] || null,
    weakestLane: sortedL[sortedL.length - 1] || null,
    mustBanHeroes,
    youthRating: 5,
    facilitiesRating: 5,
    transferPolicyId: 'Rekrutmen juara regional terbaik',
    transferPolicyEn: 'Top regional championship recruitment',
    financialStatusId: 'Global Powerhouse (Rich)',
    financialStatusEn: 'Global Powerhouse (Rich)',
    estBudgetRange: 'Rp 5,0M+',
    expiringPlayers: [],
    seasonHistory: []
  };
}

export function getAllSearchableClubs(): { id: string; name: string; short: string; league: string; color: string }[] {
  const out: { id: string; name: string; short: string; league: string; color: string }[] = [];
  S18_CLUBS.forEach((c) =>
    out.push({ id: c.orgId, name: c.orgId === STATE.config.franchiseId ? STATE.config.teamName : c.name, short: c.short, league: 'MPL ID', color: c.color })
  );
  const mdlList = STATE.mdlLeague?.teams || MDL_CLUBS;
  mdlList.forEach((m) => out.push({ id: m.id, name: m.name, short: m.short, league: 'MDL ID', color: m.color }));
  (STATE.intl?.field || []).forEach((it) => {
    if (!it.isUser && !out.some((x) => x.id === it.id)) {
      out.push({ id: it.id, name: it.name, short: it.short, league: 'INTL', color: it.color || '#38bdf8' });
    }
  });
  return out;
}
