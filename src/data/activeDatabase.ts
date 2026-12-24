import type {
  AttrKey,
  ClubProfile,
  Nationality,
  Player,
  PlayerSeasonStats,
  PlayerTier,
  Role,
  SquadRoleType,
  TacticalStyle,
  Team
} from '../types';
import { hashSeed } from '../core/rng';
import { calcRoleOvr, generatePlayerAttrs, generatePlayerBio, ROLE_WEIGHTS } from '../engine/ovr';
import { initPlayerDyn } from '../engine/team';
import { S18_CLUBS } from './clubs';
import { canonicalPlayer, ROLES } from './rosters';
import { FICTIONAL_MDL_CLUB, FICTIONAL_PLAYERS, type FictionalPlayer } from './players/fictionalPlayers';
import { formOf, playShape, realLevel, shapeAttrs, topHeroes } from './players/ratings';
import { ABROAD, FOREIGN_FREE_AGENTS, MDL_ROSTERS, REAL_FREE_AGENTS, type RealRow } from './players/realPlayers';

interface ActivePlayerSeed {
  ign: string;
  fullName?: string;
  nat: Nationality;
  age: number;
  role: Role;
  secRoles?: Role[];
  clubId: string;
  clubName: string;
  clubShort: string;
  clubColor: string;
  tier: PlayerTier;
  ovr: number;
  pa: number;
  style: TacticalStyle;
  trait: string;
  squadRole?: SquadRoleType;
  transferListed?: boolean;
  isWonderkid?: boolean;
  sigHeroes?: string[];
  statsS18?: PlayerSeasonStats;
}

export interface MdlClubInfo {
  id: string;
  name: string;
  short: string;
  color: string;
  parentOrgId: string | null;
}

export const MDL_CLUBS: MdlClubInfo[] = [
  { id: 'MDL_BTR', name: 'Bigetron Academy', short: 'BTR-A', color: '#dc2626', parentOrgId: 'BTR' },
  { id: 'MDL_NAVI', name: 'NAVI Junior', short: 'NAVI-J', color: '#eab308', parentOrgId: 'NAVI' },
  { id: 'MDL_TLID', name: 'Team Liquid Academy ID', short: 'TLA-ID', color: '#2563eb', parentOrgId: 'TLID' },
  { id: 'MDL_AE', name: 'Alter Ego X', short: 'AE-X', color: '#9333ea', parentOrgId: 'AE' },
  { id: 'MDL_ONIC', name: 'ONIC Prime', short: 'ONIC-P', color: '#eab308', parentOrgId: 'ONIC' },
  { id: 'MDL_EVOS', name: 'EVOS Icon', short: 'EVOS-I', color: '#0284c7', parentOrgId: 'EVOS' },
  { id: 'MDL_DEWA', name: 'Dewa United Heka', short: 'DEWA-H', color: '#ca8a04', parentOrgId: 'DEWA' },
  { id: 'MDL_RRQ', name: 'RRQ Sena', short: 'RRQ-S', color: '#f59e0b', parentOrgId: 'RRQ' },
  { id: 'MDL_GEEK', name: 'Geek Fam ID Jr', short: 'GEEK-J', color: '#16a34a', parentOrgId: 'GEEK' },
  // Independent MDL S14 teams
  { id: 'MDL_KGD', name: 'Kagendra', short: 'KGD', color: '#ef4444', parentOrgId: null },
  { id: 'MDL_IXN', name: 'Ixon TRB', short: 'IXN', color: '#0ea5e9', parentOrgId: null },
  { id: 'MDL_VLT', name: 'VL Team', short: 'VLT', color: '#14b8a6', parentOrgId: null },
  { id: 'MDL_SHW', name: 'Shadow Esports', short: 'SHW', color: '#64748b', parentOrgId: null },
  { id: 'MDL_CFG', name: 'Cosmic Frogs', short: 'CFG', color: '#22c55e', parentOrgId: null },
  { id: 'MDL_VSK', name: 'Vesakha Esports', short: 'VESA', color: '#a16207', parentOrgId: null },
  // The sixteenth real club is a women's team, so an invented one takes its place
  { id: FICTIONAL_MDL_CLUB, name: 'Nusantara Muda', short: 'NSM', color: '#0f766e', parentOrgId: null }
];

const DEFAULT_HEROES: Record<Role, string[]> = {
  EXP: ['Yu Zhong', 'Arlott', 'Freya', 'Phoveus', 'Terizla'],
  JGL: ['Nolan', 'Ling', 'Hayabusa', 'Suyou', 'Joy'],
  MID: ['Zhuxin', 'Valentina', 'Lylia', 'Novaria', 'Pharsa'],
  GOLD: ['Claude', 'Harith', 'Granger', 'Moskov', 'Beatrix'],
  ROAM: ['Chou', 'Tigreal', 'Gatotkaca', 'Belerick', 'Mathilda']
};

/** Habits of a lane, as far as they show in everybody: a jungler has better hands, a roamer reads more. */
const LANE_SHAPE: Record<Role, Record<AttrKey, number>> = {
  EXP: { mechanics: 0, macro: 0, teamfight: 3, heroPool: 1, clutch: 0, consistency: 0 },
  JGL: { mechanics: 4, macro: 1, teamfight: -2, heroPool: 0, clutch: 1, consistency: -1 },
  MID: { mechanics: -1, macro: 3, teamfight: 2, heroPool: 1, clutch: 0, consistency: 0 },
  GOLD: { mechanics: 4, macro: -4, teamfight: 1, heroPool: 0, clutch: 1, consistency: 1 },
  ROAM: { mechanics: -6, macro: 4, teamfight: 4, heroPool: 1, clutch: 0, consistency: 0 }
};

/** A real player with 2026 numbers: level and attributes follow from how he played (data/players/ratings.ts). */
function applyRealForm(p: Player, career: number): void {
  const shape = playShape(p.baseName);
  if (!shape) return;
  const lane = LANE_SHAPE[p.role];
  (Object.keys(shape) as AttrKey[]).forEach((k) => (shape[k] += lane[k]));
  p.attrs = shapeAttrs(realLevel(p.baseName, career), shape, ROLE_WEIGHTS[p.role]);
  p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
  // Who already plays above the estimate has shown part of his room to grow; nobody loses all of it
  const room = Math.max(1, (p.potential ?? p.rating) - career);
  p.potential = Math.min(97, Math.round(p.rating + room * (p.rating > career ? 0.8 : 0.95)));
  p.isWonderkid = p.potential >= 90 && (p.age ?? 20) <= 20;
}

function mkPlayer(seed: ActivePlayerSeed): Player {
  const canon = canonicalPlayer(seed.ign);
  const p: Player = {
    id: `ACT_${seed.clubId}_${canon}_${seed.role}`,
    canon,
    ign: seed.ign,
    fullName: seed.fullName || seed.ign,
    name: seed.ign,
    baseName: seed.ign,
    nationality: seed.nat,
    age: seed.age,
    role: seed.role,
    secondaryRoles: seed.secRoles || [],
    orgId: seed.clubId,
    clubId: seed.clubId,
    orgName: seed.clubName,
    orgShort: seed.clubShort,
    orgColor: seed.clubColor,
    season: 18,
    era: 'MODERN',
    tier: seed.tier,
    rating: seed.ovr,
    potential: seed.pa,
    cost: Math.max(3, Math.min(10, Math.round((seed.ovr - 64) / 3))),
    style: seed.style,
    trait: seed.trait,
    transferListed: Boolean(seed.transferListed),
    isWonderkid: Boolean(seed.isWonderkid),
    signatureHeroes: topHeroes(seed.ign) || seed.sigHeroes || DEFAULT_HEROES[seed.role].slice(0, 3),
    statsS18: seed.statsS18 || { games: seed.tier === 'MPL' ? 32 : 18, wins: seed.tier === 'MPL' ? 18 : 10, mvps: 1, uniqueHeroes: 8 }
  };
  const line = formOf(seed.ign)?.line;
  if (line) p.statsS18 = { games: line.games, wins: seed.statsS18?.wins ?? Math.round(line.games / 2), mvps: seed.statsS18?.mvps ?? 0, uniqueHeroes: line.heroes ?? 8 };
  p.attrs = generatePlayerAttrs(p);
  p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
  applyRealForm(p, seed.ovr);
  const bio = generatePlayerBio(p);
  p.ambition = bio.ambition;
  p.loyalty = bio.loyalty;
  p.contract = {
    ...bio.contract,
    squadRole: seed.squadRole || (seed.transferListed ? 'TRANSFER_LISTED' : seed.tier === 'MDL' ? 'ACADEMY' : 'STARTER')
  };
  p.salary = Math.round(p.contract.wageMonthlyIDR / 1_000_000);
  p.contractEnd = 18 + p.contract.seasonsLeft;
  initPlayerDyn(p);
  return p;
}

const CLUB_MAP = Object.fromEntries(S18_CLUBS.map((c) => [c.orgId, c]));

function mpl(
  clubId: string,
  ign: string,
  role: Role,
  nat: Nationality,
  age: number,
  ovr: number,
  pa: number,
  style: TacticalStyle,
  trait: string,
  opts?: Partial<ActivePlayerSeed>
): ActivePlayerSeed {
  const c = CLUB_MAP[clubId];
  return {
    ign,
    nat,
    age,
    role,
    clubId,
    clubName: c.name,
    clubShort: c.short,
    clubColor: c.color,
    tier: 'MPL',
    ovr,
    pa,
    style,
    trait,
    squadRole: 'STARTER',
    ...opts
  };
}

// 1. VERIFIED 9 MPL ID SEASON 18 FRANCHISES (Starters + Documented Subs + Transfer-Listed)
const MPL_S18_SEEDS: ActivePlayerSeed[] = [
  // 1. Bigetron by Vitality (BTR) — S18 Champion
  mpl('BTR', 'Shogun', 'EXP', 'ID', 20, 92, 96, 'AGGRO', 'S18 Finals MVP', {
    secRoles: ['ROAM'],
    sigHeroes: ['Uranus', 'Freya', 'Yu Zhong'],
    statsS18: { games: 67, wins: 36, mvps: 5, uniqueHeroes: 16 }
  }),
  mpl('BTR', 'Nnael', 'JGL', 'ID', 20, 86, 93, 'AGGRO', '2x Champion Core', {
    sigHeroes: ['Nolan', 'Hirara', 'Aulus'],
    statsS18: { games: 67, wins: 36, mvps: 4, uniqueHeroes: 13 }
  }),
  mpl('BTR', 'Morenoo', 'MID', 'ID', 21, 86, 91, 'SCALE', 'Captain Mid', {
    sigHeroes: ['Selena', 'Novaria', 'Zhuxin'],
    statsS18: { games: 67, wins: 36, mvps: 3, uniqueHeroes: 14 }
  }),
  mpl('BTR', 'EMANN', 'GOLD', 'PH', 22, 90, 93, 'SCALE', 'PH Gold Maestro', {
    secRoles: ['EXP'],
    sigHeroes: ['Cici', 'Chou', 'Claude'],
    statsS18: { games: 67, wins: 36, mvps: 4, uniqueHeroes: 18 }
  }),
  mpl('BTR', 'Finn', 'ROAM', 'ID', 21, 83, 88, 'OBJ', 'Championship Roam', {
    sigHeroes: ['Gloo', 'Marcel', 'Atlas'],
    statsS18: { games: 67, wins: 36, mvps: 2, uniqueHeroes: 13 }
  }),
  mpl('BTR', 'Miguel', 'MID', 'ID', 19, 73, 81, 'SCALE', 'Flex Sub', { secRoles: ['GOLD'], squadRole: 'SUB' }),

  // 2. Natus Vincere (NAVI) — S18 Runner-Up
  mpl('NAVI', 'Karss', 'EXP', 'ID', 21, 83, 86, 'OBJ', 'S18 Finalist EXP', { sigHeroes: ['Phoveus', 'Yu Zhong', 'Hylos'] }),
  mpl('NAVI', 'Joshua', 'JGL', 'ID', 19, 87, 94, 'AGGRO', 'S18 Rookie of Season', {
    sigHeroes: ['Hirara', 'Paquito', 'Suyou'],
    statsS18: { games: 53, wins: 34, mvps: 6, uniqueHeroes: 12 }
  }),
  mpl('NAVI', 'Jiizee', 'MID', 'ID', 20, 86, 91, 'OBJ', 'Playmaker Mid', {
    sigHeroes: ['Zhuxin', 'Valentina', 'Lylia'],
    statsS18: { games: 53, wins: 34, mvps: 2, uniqueHeroes: 11 }
  }),
  mpl('NAVI', 'Zeonn', 'GOLD', 'ID', 20, 85, 90, 'SCALE', 'Sharp Marksman', { sigHeroes: ['Granger', 'Claude', 'Harith'] }),
  mpl('NAVI', 'Aprho', 'ROAM', 'ID', 21, 86, 89, 'AGGRO', 'Clutch Roamer', {
    sigHeroes: ['Marcel', 'Belerick', 'Gatotkaca'],
    statsS18: { games: 53, wins: 34, mvps: 2, uniqueHeroes: 16 }
  }),
  mpl('NAVI', 'Febbb', 'EXP', 'ID', 19, 75, 85, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('NAVI', 'Andoryuuu', 'JGL', 'PH', 21, 77, 84, 'AGGRO', 'PH Active Sub', { squadRole: 'SUB' }),

  // 3. Team Liquid ID (TLID) — S18 3rd Place
  mpl('TLID', 'Aran', 'EXP', 'ID', 21, 89, 93, 'AGGRO', 'S18 First Team EXP', {
    secRoles: ['ROAM'],
    sigHeroes: ['Barats', 'Freya', 'Minotaur'],
    statsS18: { games: 53, wins: 34, mvps: 4, uniqueHeroes: 14 }
  }),
  mpl('TLID', 'Kevin', 'JGL', 'ID', 19, 92, 97, 'AGGRO', 'S18 Reg Season MVP', {
    sigHeroes: ['Ling', 'Hayabusa', 'Nolan'],
    statsS18: { games: 53, wins: 34, mvps: 7, uniqueHeroes: 13 }
  }),
  mpl('TLID', 'Drichel', 'MID', 'ID', 19, 84, 91, 'OBJ', 'Rising Star Mid', {
    sigHeroes: ['Zhuxin', 'Zetian', 'Selena'],
    statsS18: { games: 53, wins: 34, mvps: 2, uniqueHeroes: 12 }
  }),
  mpl('TLID', 'Keven', 'GOLD', 'ID', 19, 83, 90, 'SCALE', 'Rising Gold', { sigHeroes: ['Moskov', 'Claude', 'Bruno'] }),
  mpl('TLID', 'Lyoni', 'ROAM', 'ID', 20, 81, 88, 'OBJ', 'Team of the Week', { sigHeroes: ['Tigreal', 'Mathilda', 'Chou'] }),
  mpl('TLID', 'Anaver', 'MID', 'ID', 19, 74, 82, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('TLID', 'Kyou', 'GOLD', 'ID', 20, 77, 84, 'SCALE', 'S17 Starter', { squadRole: 'SUB' }),

  // 4. Alter Ego (AE) — S18 4th Place
  mpl('AE', 'Nino', 'EXP', 'ID', 22, 84, 88, 'AGGRO', 'Captain EXP', { secRoles: ['GOLD'], sigHeroes: ['Cici', 'Benedetta', 'Arlott'] }),
  mpl('AE', 'Yazukee', 'JGL', 'ID', 20, 81, 88, 'AGGRO', 'Tempo Jungler', { sigHeroes: ['Joy', 'Fanny', 'Suyou'] }),
  mpl('AE', 'Hijumee', 'MID', 'ID', 22, 81, 85, 'SCALE', 'High Ground Mid', { sigHeroes: ['Pharsa', 'Yve', 'Valentina'] }),
  mpl('AE', 'Arfy', 'GOLD', 'ID', 20, 80, 87, 'SCALE', 'Late Carry', { sigHeroes: ['Beatrix', 'Claude', 'Natan'] }),
  mpl('AE', 'alekk', 'ROAM', 'ID', 20, 81, 87, 'OBJ', 'Engage Roam', { sigHeroes: ['Khufra', 'Gatotkaca', 'Atlas'] }),
  mpl('AE', 'Reyy', 'JGL', 'ID', 21, 79, 84, 'AGGRO', 'Tempo Jungler', { squadRole: 'SUB' }),
  mpl('AE', 'Cyruz', 'MID', 'ID', 20, 76, 85, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('AE', 'Ivann', 'ROAM', 'ID', 23, 76, 78, 'OBJ', 'Experienced Sub', { squadRole: 'SUB' }),

  // 5. ONIC (ONIC) — S18 5th–6th Place
  mpl('ONIC', 'Lutpiii', 'EXP', 'ID', 20, 82, 88, 'OBJ', 'Steady EXP', { sigHeroes: ['Terizla', 'Yu Zhong', 'Ruby'] }),
  mpl('ONIC', 'Kairi', 'JGL', 'PH', 21, 91, 95, 'AGGRO', 'S18 Dream Team JGL', {
    sigHeroes: ['Hayabusa', 'Ling', 'Fanny'],
    statsS18: { games: 46, wins: 26, mvps: 5, uniqueHeroes: 14 }
  }),
  mpl('ONIC', 'S A N Z', 'MID', 'ID', 23, 87, 90, 'OBJ', 'Mid General', { sigHeroes: ['Valentina', 'Zhuxin', 'Kagura'] }),
  mpl('ONIC', 'Kelra', 'GOLD', 'PH', 21, 91, 95, 'AGGRO', 'S18 Dream Team Gold', {
    sigHeroes: ['Beatrix', 'Harith', 'Claude'],
    statsS18: { games: 46, wins: 26, mvps: 5, uniqueHeroes: 15 }
  }),
  mpl('ONIC', 'Kiboy', 'ROAM', 'ID', 23, 86, 89, 'AGGRO', 'Engage Captain', { sigHeroes: ['Chou', 'Khufra', 'Kaja'] }),
  mpl('ONIC', 'Killuaa', 'MID', 'ID', 19, 75, 85, 'SCALE', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('ONIC', 'SamueL', 'ROAM', 'ID', 19, 74, 86, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),

  // 6. EVOS (EVOS) — S18 5th–6th Place
  mpl('EVOS', 'Rendyy', 'EXP', 'ID', 20, 80, 87, 'OBJ', 'Team of the Week', { sigHeroes: ['Arlott', 'Phoveus', 'Lapu-Lapu'] }),
  mpl('EVOS', 'Alberttt', 'JGL', 'ID', 22, 85, 89, 'AGGRO', 'Superstar Jungler', { secRoles: ['GOLD'], sigHeroes: ['Ling', 'Lancelot', 'Hayabusa'] }),
  mpl('EVOS', 'DrianW', 'MID', 'ID', 20, 78, 84, 'SCALE', 'S18 Opening Mid', { sigHeroes: ['Zhuxin', 'Valentina', 'Novaria'] }),
  mpl('EVOS', 'Ryzaa', 'MID', 'ID', 19, 77, 86, 'SCALE', 'Rising Mid', { squadRole: 'SUB', sigHeroes: ['Lylia', 'Novaria', 'Vexana'] }),
  mpl('EVOS', 'Erlan', 'GOLD', 'ID', 20, 80, 87, 'SCALE', 'Gold Anchor', { sigHeroes: ['Moskov', 'Karrie', 'Claude'] }),
  mpl('EVOS', 'Muezzaa', 'ROAM', 'ID', 21, 78, 84, 'OBJ', 'Roam Enabler', { sigHeroes: ['Tigreal', 'Minotaur', 'Edith'] }),
  mpl('EVOS', 'Vell', 'EXP', 'ID', 20, 73, 82, 'OBJ', 'Played Abroad', { squadRole: 'SUB' }),
  mpl('EVOS', 'EgaTzy', 'ROAM', 'ID', 22, 75, 81, 'OBJ', 'S17 Starter', { squadRole: 'SUB' }),

  // 7. Dewa United Esports (DEWA) — S18 7th Place
  mpl('DEWA', 'QINN', 'EXP', 'PH', 21, 81, 86, 'AGGRO', 'PH Import EXP', { sigHeroes: ['Paquito', 'Benedetta', 'Yu Zhong'] }),
  mpl('DEWA', 'Kayn', 'JGL', 'PH', 20, 80, 87, 'AGGRO', 'PH Import Jungler', { sigHeroes: ['Suyou', 'Ling', 'Hayabusa'] }),
  mpl('DEWA', 'Hazle', 'JGL', 'ID', 21, 78, 84, 'AGGRO', 'Fast Jungler', { squadRole: 'SUB', sigHeroes: ['Joy', 'Nolan', 'Fanny'] }),
  mpl('DEWA', 'Octa', 'MID', 'ID', 21, 78, 83, 'SCALE', 'Mid Anchor', { sigHeroes: ['Pharsa', 'Xavier', 'Zhuxin'] }),
  mpl('DEWA', 'Maybeee', 'GOLD', 'ID', 20, 80, 86, 'SCALE', 'Gold Carry', { sigHeroes: ['Granger', 'Brody', 'Claude'] }),
  mpl('DEWA', 'Itoshi Kesu', 'ROAM', 'ID', 19, 75, 84, 'OBJ', 'Young Support', { sigHeroes: ['Floryn', 'Mathilda', 'Tigreal'] }),
  mpl('DEWA', 'RuL Good', 'MID', 'ID', 20, 72, 80, 'OBJ', 'S18 Active Sub', { secRoles: ['ROAM'], squadRole: 'SUB' }),

  // 8. RRQ Hoshi (RRQ) — S18 8th Place
  mpl('RRQ', 'Lynchh', 'EXP', 'ID', 24, 77, 80, 'OBJ', 'Former Jungler', { sigHeroes: ['Terizla', 'Gloo', 'Ruby'] }),
  mpl('RRQ', 'Demonkite', 'JGL', 'PH', 23, 85, 86, 'AGGRO', 'M7 World Champion', { squadRole: 'STARTER', sigHeroes: ['Fanny', 'Ling', 'Lancelot'] }),
  mpl('RRQ', 'Faviannn', 'JGL', 'ID', 21, 83, 89, 'AGGRO', 'Former MVP Core', { squadRole: 'ROTATION', sigHeroes: ['Suyou', 'Ling', 'Joy'] }),
  mpl('RRQ', 'Rinz', 'MID', 'ID', 20, 80, 86, 'SCALE', 'Mage Anchor', { sigHeroes: ['Valentina', 'Yve', 'Zhuxin'] }),
  mpl('RRQ', 'Sutsujin', 'GOLD', 'ID', 21, 79, 85, 'SCALE', 'Role Swap Gold', { secRoles: ['JGL'], sigHeroes: ['Harith', 'Claude', 'Natan'] }),
  mpl('RRQ', 'Idok', 'ROAM', 'ID', 21, 80, 86, 'OBJ', 'Playmaker Roam', { sigHeroes: ['Chou', 'Hylos', 'Tigreal'] }),
  mpl('RRQ', 'Clayyy', 'MID', 'ID', 22, 74, 77, 'OBJ', 'Returning Mid', { squadRole: 'SUB' }),
  mpl('RRQ', 'Kuroky', 'GOLD', 'ID', 20, 75, 84, 'SCALE', 'S17 Starter', { squadRole: 'SUB' }),
  mpl('RRQ', 'Excellent99', 'ROAM', 'ID', 19, 71, 79, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),

  // 9. Geek Fam ID (GEEK) — S18 9th Place
  mpl('GEEK', 'MarceL', 'EXP', 'ID', 19, 74, 84, 'OBJ', 'Young EXP', { sigHeroes: ['Yu Zhong', 'Terizla', 'Edith'] }),
  mpl('GEEK', 'Maykids', 'JGL', 'ID', 19, 77, 86, 'AGGRO', 'Playmaker Core', { sigHeroes: ['Nolan', 'Alpha', 'Suyou'] }),
  mpl('GEEK', 'A B O Y', 'MID', 'ID', 22, 79, 83, 'SCALE', 'Veteran Mid', { sigHeroes: ['Lylia', 'Pharsa', 'Valentina'] }),
  mpl('GEEK', 'KennzyySkie', 'GOLD', 'ID', 19, 76, 85, 'SCALE', 'Gold Carry', { sigHeroes: ['Claude', 'Moskov', 'Brody'] }),
  mpl('GEEK', 'AudyTzy', 'ROAM', 'ID', 20, 74, 82, 'OBJ', 'Young Roamer', { sigHeroes: ['Gatotkaca', 'Belerick', 'Atlas'] }),
  mpl('GEEK', 'Febriii', 'EXP', 'ID', 18, 72, 82, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('GEEK', 'Nazara', 'JGL', 'ID', 19, 73, 83, 'AGGRO', 'S18 Active Sub', { squadRole: 'SUB' })
];

const STYLE_OF: Record<Role, TacticalStyle> = { EXP: 'OBJ', JGL: 'AGGRO', MID: 'OBJ', GOLD: 'SCALE', ROAM: 'OBJ' };

const LFT_CLUB = { clubId: 'LFT', clubName: 'Free Agent (LFT)', clubShort: 'LFT', clubColor: '#64748b', tier: 'LFT' as const, squadRole: 'SUB' as const };

function clubFields(id: string): Pick<ActivePlayerSeed, 'clubId' | 'clubName' | 'clubShort' | 'clubColor' | 'tier' | 'squadRole'> {
  const mc = MDL_CLUBS.find((m) => m.id === id)!;
  return { clubId: mc.id, clubName: mc.name, clubShort: mc.short, clubColor: mc.color, tier: 'MDL', squadRole: 'ACADEMY' };
}

const real = ([ign, role, age, ovr, pa]: RealRow, nat: Nationality, trait: string): Pick<ActivePlayerSeed, 'ign' | 'role' | 'age' | 'ovr' | 'pa' | 'nat' | 'style' | 'trait' | 'isWonderkid'> => ({
  ign,
  role,
  age,
  ovr,
  pa,
  nat,
  style: STYLE_OF[role],
  trait,
  isWonderkid: pa >= 90
});

/** An invented player: his type shapes the attributes, so OVR follows from them. */
function mkFictional(f: FictionalPlayer): Player {
  const p = mkPlayer({
    ign: f.ign,
    fullName: f.fullName,
    nat: f.nat,
    age: f.age,
    role: f.role,
    secRoles: f.second,
    ...(f.clubId ? clubFields(f.clubId) : LFT_CLUB),
    ovr: f.ovr,
    pa: f.pa,
    style: STYLE_OF[f.role],
    trait: f.kind.trait[0],
    isWonderkid: f.pa >= 90,
    sigHeroes: f.heroes,
    statsS18: { games: 0, wins: 0, mvps: 0, uniqueHeroes: f.heroes.length }
  });
  const attrs = p.attrs!;
  (Object.entries(f.kind.tilt) as [AttrKey, number][]).forEach(([k, v]) => (attrs[k] = Math.max(45, Math.min(97, attrs[k] + v))));
  p.rating = Math.round(calcRoleOvr(attrs, p.role));
  p.potential = Math.max(p.rating + 1, f.pa);
  p.personality = f.kind.nature;
  p.ambition = f.kind.ambition;
  p.loyalty = f.kind.loyalty;
  p.professionalism = f.kind.work;
  p.durability = f.kind.body;
  return p;
}

export function buildActiveWorldPlayers(): Player[] {
  return [
    ...MPL_S18_SEEDS.map(mkPlayer),
    ...Object.entries(MDL_ROSTERS).flatMap(([id, rows]) => rows.map((r) => mkPlayer({ ...real(r, 'ID', r[4] >= 90 ? 'MDL Wonderkid' : 'MDL S14 Player'), ...clubFields(id) }))),
    ...REAL_FREE_AGENTS.map((r) => mkPlayer({ ...real(r, 'ID', r[2] >= 23 ? 'MPL Veteran' : 'Former MPL Player'), ...LFT_CLUB })),
    ...FOREIGN_FREE_AGENTS.map(([nat, ...r]) => mkPlayer({ ...real(r, nat, 'MPL PH Veteran'), ...LFT_CLUB })),
    ...ABROAD.flatMap((c) =>
      c.players.map((row) => {
        const [ign, role, age, ovr, pa, nat] = row;
        return mkPlayer({
          ...real([ign, role, age, ovr, pa], nat ?? c.nat, nat === 'ID' ? 'Indonesian Abroad' : `MPL ${c.nat} Player`),
          clubId: `IMP_${c.short}`,
          clubName: c.name,
          clubShort: c.short,
          clubColor: c.nat === 'PH' ? '#3b82f6' : '#10b981',
          tier: 'IMPORT',
          squadRole: 'STARTER'
        });
      })
    ),
    ...FICTIONAL_PLAYERS.map(mkFictional)
  ];
}

/**
 * An MPL club's squad: the starters in lane order (EXP, JGL, MID, GOLD, ROAM), then the reserves.
 * Every lane first gets its best natural player. Only a lane without one looks further: someone who knows the
 * role, then whoever is left, so covering one lane never pulls a player off his own.
 */
export function getClubRosterFromWorld(world: Player[], orgId: string): Player[] {
  const club = world.filter((p) => p.clubId === orgId && p.tier === 'MPL');
  const lanes: (Player | null)[] = ROLES.map(() => null);
  const used = new Set<string>();
  let abroad = 0;
  // AI coaches bench slumping players (engine/aiWorld.ts)
  const value = (p: Player): number => p.rating - (p.aiBenched ? 8 : 0);
  const fill = (fits: (p: Player, role: Role) => boolean): void =>
    ROLES.forEach((role, i) => {
      if (lanes[i]) return;
      const pick = club
        .filter((p) => !used.has(p.id) && fits(p, role) && ((p.nationality ?? 'ID') === 'ID' || abroad < 2))
        .sort((a, b) => value(b) - value(a))[0];
      if (!pick) return;
      used.add(pick.id);
      if ((pick.nationality ?? 'ID') !== 'ID') abroad++;
      lanes[i] = pick;
    });
  // All lanes at once: two imports may start, so the best one of an early lane must not cost a later lane its only natural
  const isAbroad = (p: Player): boolean => (p.nationality ?? 'ID') !== 'ID';
  const options = ROLES.map((role) => {
    const own = club.filter((p) => p.role === role && !p.transferListed).sort((a, b) => value(b) - value(a));
    return [own.find((p) => !isAbroad(p)), own.find(isAbroad)].filter((p): p is Player => Boolean(p)).sort((a, b) => value(b) - value(a));
  });
  let best = -Infinity;
  const search = (i: number, five: (Player | null)[], imports: number, total: number): void => {
    if (i === ROLES.length) {
      if (total > best) {
        best = total;
        five.forEach((p, k) => (lanes[k] = p));
      }
      return;
    }
    options[i].forEach((p) => {
      const n = imports + Number(isAbroad(p));
      if (n <= 2) search(i + 1, [...five, p], n, total + value(p));
    });
    search(i + 1, [...five, null], imports, total);
  };
  search(0, [], 0, 0);
  lanes.forEach((p) => {
    if (!p) return;
    used.add(p.id);
    if (isAbroad(p)) abroad++;
  });
  // Better a natural who is for sale than a stranger to the lane
  fill((p, role) => p.role === role);
  fill((p, role) => Boolean(p.secondaryRoles?.includes(role)));
  fill(() => true);
  return [...lanes.filter((p): p is Player => p !== null), ...club.filter((p) => !used.has(p.id))];
}

export function getAcademyRosterFromWorld(world: Player[], orgId: string): Player[] {
  const mc = MDL_CLUBS.find((m) => m.parentOrgId === orgId);
  if (!mc) return [];
  return world.filter((p) => p.clubId === mc.id && p.tier === 'MDL');
}

export function buildCareerRivalsFromWorld(world: Player[], userOrgId: string, seasonNum: number): Team[] {
  return S18_CLUBS.filter((c) => c.orgId !== userOrgId).map((club) => {
    const roster = getClubRosterFromWorld(world, club.orgId);
    const starters = roster.slice(0, 5);
    const roleRatings = {} as Record<Role, number>;
    let sum = 0;
    ROLES.forEach((r, idx) => {
      const p = starters[idx];
      const ovr = p ? (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating) : 75;
      roleRatings[r] = +ovr.toFixed(1);
      sum += ovr;
    });
    const avg = +(sum / 5 + 1.2).toFixed(1);
    const styleCounts: Record<string, number> = {};
    starters.forEach((p) => { styleCounts[p.style] = (styleCounts[p.style] || 0) + 1; });
    const topStyle = (Object.entries(styleCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'BALANCED') as TacticalStyle;

    return {
      id: club.orgId,
      name: `${club.name} (S${seasonNum})`,
      short: club.short,
      color: club.color,
      isUser: false,
      power: avg,
      style: topStyle,
      roleRatings,
      rosterNames: starters.map((p, i) => `${ROLES[i]}:${p.baseName}`),
      wins: 0,
      losses: 0,
      gameW: 0,
      gameL: 0,
      streak: 0
    };
  });
}
