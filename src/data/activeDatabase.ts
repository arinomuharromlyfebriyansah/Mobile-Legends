import type {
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
import { calcRoleOvr, generatePlayerAttrs, generatePlayerBio } from '../engine/ovr';
import { initPlayerDyn } from '../engine/team';
import { S18_CLUBS } from './clubs';
import { canonicalPlayer, ROLES } from './rosters';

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
  { id: 'MDL_SHW', name: 'Shadow Esports', short: 'SHW', color: '#64748b', parentOrgId: null }
];

const DEFAULT_HEROES: Record<Role, string[]> = {
  EXP: ['Yu Zhong', 'Arlott', 'Freya', 'Phoveus', 'Terizla'],
  JGL: ['Nolan', 'Ling', 'Hayabusa', 'Suyou', 'Joy'],
  MID: ['Zhuxin', 'Valentina', 'Lylia', 'Novaria', 'Pharsa'],
  GOLD: ['Claude', 'Harith', 'Granger', 'Moskov', 'Beatrix'],
  ROAM: ['Chou', 'Tigreal', 'Gatotkaca', 'Belerick', 'Mathilda']
};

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
    signatureHeroes: seed.sigHeroes || DEFAULT_HEROES[seed.role].slice(0, 3),
    statsS18: seed.statsS18 || { games: seed.tier === 'MPL' ? 32 : 18, wins: seed.tier === 'MPL' ? 18 : 10, mvps: 1, uniqueHeroes: 8 }
  };
  p.attrs = generatePlayerAttrs(p);
  p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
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

  // 2. Natus Vincere (NAVI) — S18 Runner-Up
  mpl('NAVI', 'Karss', 'EXP', 'ID', 21, 80, 86, 'OBJ', 'S18 Finalist EXP', { sigHeroes: ['Phoveus', 'Yu Zhong', 'Hylos'] }),
  mpl('NAVI', 'Joshua', 'JGL', 'ID', 19, 86, 94, 'AGGRO', 'S18 Rookie of Season', {
    sigHeroes: ['Hirara', 'Paquito', 'Suyou'],
    statsS18: { games: 53, wins: 34, mvps: 6, uniqueHeroes: 12 }
  }),
  mpl('NAVI', 'Jiizee', 'MID', 'ID', 20, 81, 88, 'OBJ', 'Playmaker Mid', {
    sigHeroes: ['Zhuxin', 'Valentina', 'Lylia'],
    statsS18: { games: 53, wins: 34, mvps: 2, uniqueHeroes: 11 }
  }),
  mpl('NAVI', 'Zeonn', 'GOLD', 'ID', 20, 80, 87, 'SCALE', 'Sharp Marksman', { sigHeroes: ['Granger', 'Claude', 'Harith'] }),
  mpl('NAVI', 'Aprho', 'ROAM', 'ID', 21, 84, 89, 'AGGRO', 'Clutch Roamer', {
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
  mpl('TLID', 'Drichel', 'MID', 'ID', 19, 81, 89, 'OBJ', 'Rising Star Mid', {
    sigHeroes: ['Zhuxin', 'Zetian', 'Selena'],
    statsS18: { games: 53, wins: 34, mvps: 2, uniqueHeroes: 12 }
  }),
  mpl('TLID', 'Keven', 'GOLD', 'ID', 19, 79, 87, 'SCALE', 'Rising Gold', { sigHeroes: ['Moskov', 'Claude', 'Bruno'] }),
  mpl('TLID', 'Lyoni', 'ROAM', 'ID', 20, 81, 88, 'OBJ', 'Team of the Week', { sigHeroes: ['Tigreal', 'Mathilda', 'Chou'] }),

  // 4. Alter Ego (AE) — S18 4th Place
  mpl('AE', 'Nino', 'EXP', 'ID', 22, 84, 88, 'AGGRO', 'Captain EXP', { secRoles: ['GOLD'], sigHeroes: ['Cici', 'Benedetta', 'Arlott'] }),
  mpl('AE', 'Yazukee', 'JGL', 'ID', 20, 81, 88, 'AGGRO', 'Tempo Jungler', { sigHeroes: ['Joy', 'Fanny', 'Suyou'] }),
  mpl('AE', 'Hijumee', 'MID', 'ID', 22, 81, 85, 'SCALE', 'High Ground Mid', { sigHeroes: ['Pharsa', 'Yve', 'Valentina'] }),
  mpl('AE', 'Arfy', 'GOLD', 'ID', 20, 80, 87, 'SCALE', 'Late Carry', { sigHeroes: ['Beatrix', 'Claude', 'Natan'] }),
  mpl('AE', 'alekk', 'ROAM', 'ID', 20, 81, 87, 'OBJ', 'Engage Roam', { sigHeroes: ['Khufra', 'Gatotkaca', 'Atlas'] }),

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
  mpl('ONIC', 'SamueL', 'ROAM', 'ID', 19, 76, 86, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('ONIC', 'Skylar', 'GOLD', 'ID', 23, 87, 90, 'AGGRO', 'Transfer-Listed Star', {
    squadRole: 'TRANSFER_LISTED',
    transferListed: true,
    sigHeroes: ['Claude', 'Beatrix', 'Brody']
  }),

  // 6. EVOS (EVOS) — S18 5th–6th Place
  mpl('EVOS', 'Rendyy', 'EXP', 'ID', 20, 80, 87, 'OBJ', 'Team of the Week', { sigHeroes: ['Arlott', 'Phoveus', 'Lapu-Lapu'] }),
  mpl('EVOS', 'Alberttt', 'JGL', 'ID', 22, 85, 89, 'AGGRO', 'Superstar Jungler', { secRoles: ['GOLD'], sigHeroes: ['Ling', 'Lancelot', 'Hayabusa'] }),
  mpl('EVOS', 'Ryzaa', 'MID', 'ID', 19, 77, 86, 'SCALE', 'Rising Mid', { sigHeroes: ['Lylia', 'Novaria', 'Vexana'] }),
  mpl('EVOS', 'Erlan', 'GOLD', 'ID', 20, 80, 87, 'SCALE', 'Gold Anchor', { sigHeroes: ['Moskov', 'Karrie', 'Claude'] }),
  mpl('EVOS', 'Muezzaa', 'ROAM', 'ID', 21, 78, 84, 'OBJ', 'Roam Enabler', { sigHeroes: ['Tigreal', 'Minotaur', 'Edith'] }),

  // 7. Dewa United Esports (DEWA) — S18 7th Place
  mpl('DEWA', 'QINN', 'EXP', 'PH', 21, 81, 86, 'AGGRO', 'PH Import EXP', { sigHeroes: ['Paquito', 'Benedetta', 'Yu Zhong'] }),
  mpl('DEWA', 'Hazle', 'JGL', 'ID', 19, 79, 88, 'AGGRO', 'Fast Jungler', { sigHeroes: ['Joy', 'Nolan', 'Fanny'] }),
  mpl('DEWA', 'Octa', 'MID', 'ID', 21, 78, 83, 'SCALE', 'Mid Anchor', { sigHeroes: ['Pharsa', 'Xavier', 'Zhuxin'] }),
  mpl('DEWA', 'Maybeee', 'GOLD', 'ID', 20, 80, 86, 'SCALE', 'Gold Carry', { sigHeroes: ['Granger', 'Brody', 'Claude'] }),
  mpl('DEWA', 'Itoshi Kesu', 'ROAM', 'ID', 19, 75, 84, 'OBJ', 'Young Support', { sigHeroes: ['Floryn', 'Mathilda', 'Tigreal'] }),

  // 8. RRQ Hoshi (RRQ) — S18 8th Place
  mpl('RRQ', 'Lynchh', 'EXP', 'ID', 18, 75, 86, 'OBJ', 'New Gen EXP', { sigHeroes: ['Terizla', 'Gloo', 'Ruby'] }),
  mpl('RRQ', 'Faviannn', 'JGL', 'ID', 19, 85, 93, 'AGGRO', 'Former MVP Core', { sigHeroes: ['Suyou', 'Ling', 'Joy'] }),
  mpl('RRQ', 'Rinz', 'MID', 'ID', 20, 80, 86, 'SCALE', 'Mage Anchor', { sigHeroes: ['Valentina', 'Yve', 'Zhuxin'] }),
  mpl('RRQ', 'Sutsujin', 'GOLD', 'ID', 21, 79, 85, 'SCALE', 'Role Swap Gold', { secRoles: ['JGL'], sigHeroes: ['Harith', 'Claude', 'Natan'] }),
  mpl('RRQ', 'Idok', 'ROAM', 'ID', 21, 80, 86, 'OBJ', 'Playmaker Roam', { sigHeroes: ['Chou', 'Hylos', 'Tigreal'] }),

  // 9. Geek Fam ID (GEEK) — S18 9th Place
  mpl('GEEK', 'MarceL', 'EXP', 'ID', 19, 74, 84, 'OBJ', 'Young EXP', { sigHeroes: ['Yu Zhong', 'Terizla', 'Edith'] }),
  mpl('GEEK', 'Maykids', 'JGL', 'ID', 19, 77, 86, 'AGGRO', 'Playmaker Core', { sigHeroes: ['Nolan', 'Alpha', 'Suyou'] }),
  mpl('GEEK', 'A B O Y', 'MID', 'ID', 22, 79, 83, 'SCALE', 'Veteran Mid', { sigHeroes: ['Lylia', 'Pharsa', 'Valentina'] }),
  mpl('GEEK', 'KennzyySkie', 'GOLD', 'ID', 19, 76, 85, 'SCALE', 'Gold Carry', { sigHeroes: ['Claude', 'Moskov', 'Brody'] }),
  mpl('GEEK', 'Frenzyy', 'ROAM', 'ID', 19, 73, 83, 'OBJ', 'Young Roamer', { sigHeroes: ['Gatotkaca', 'Belerick', 'Atlas'] }),
  mpl('GEEK', 'Febriii', 'EXP', 'ID', 18, 72, 82, 'OBJ', 'S18 Active Sub', { squadRole: 'SUB' }),
  mpl('GEEK', 'Nazara', 'JGL', 'ID', 19, 73, 83, 'AGGRO', 'S18 Active Sub', { squadRole: 'SUB' })
];

// 2. VERIFIED MDL S14 ACADEMY & INDEPENDENT ROSTERS
function buildMdlPlayers(): Player[] {
  const out: Player[] = [];

  // Documented real MDL players first (Rule 01 Section 2)
  const documentedMdl: Record<string, [string, Role, number, number, string][]> = {
    MDL_TLID: [
      ['Kyoux', 'EXP', 73, 85, 'Academy EXP'],
      ['Zeyra', 'JGL', 74, 86, 'Academy Jungler'],
      ['Vexx', 'MID', 73, 84, 'Academy Mid'],
      ['Kyou', 'GOLD', 75, 88, 'MDL Star Gold'],
      ['Widy', 'ROAM', 81, 90, 'MDL S14 First Team Roam']
    ],
    MDL_AE: [
      ['Radoo', 'EXP', 74, 86, 'Alter Ego X EXP'],
      ['Fawndeer', 'EXP', 72, 85, 'Alter Ego X Sub EXP'],
      ['Kyzenn', 'JGL', 75, 88, 'Alter Ego X Jungler'],
      ['Fadlyy', 'MID', 73, 85, 'Alter Ego X Mid'],
      ['Tgarzyy', 'GOLD', 74, 87, 'Alter Ego X Gold'],
      ['Alvinn', 'ROAM', 73, 85, 'Alter Ego X Roam']
    ]
  };

  const genIgnPool: Record<Role, string[]> = {
    EXP: ['Natco', 'Valkyy', 'Rexo', 'Danzz', 'Kuroi', 'Bramz', 'Zetoo', 'Kallz', 'Noxx', 'Soraa', 'Azzam', 'Yoruu'],
    JGL: ['Aether', 'Xynn', 'Kanzz', 'Vinz', 'Lyrxx', 'Raze', 'Shiro', 'Jexx', 'Kyro', 'Mavii', 'Neroo', 'Zaki'],
    MID: ['Cyruz', 'Lumi', 'Nielz', 'Arka', 'Senn', 'Raffi', 'Kael', 'Fayy', 'Orin', 'Trixx', 'Zeen', 'Ryo'],
    GOLD: ['Kenz', 'Miko', 'Raka', 'Vann', 'Yuki', 'Davy', 'Zoro', 'Flinn', 'Ariz', 'Niko', 'Kiro', 'Juno'],
    ROAM: ['Mizu', 'Haro', 'Bimo', 'Rico', 'Saka', 'Dito', 'Tobi', 'Vero', 'Luki', 'Nando', 'Faro', 'Kiko']
  };
  const roleIdx: Record<Role, number> = { EXP: 0, JGL: 0, MID: 0, GOLD: 0, ROAM: 0 };

  for (const mc of MDL_CLUBS) {
    const doc = documentedMdl[mc.id];
    if (doc) {
      doc.forEach(([ign, role, ovr, pa, trait], idx) => {
        out.push(
          mkPlayer({
            ign,
            nat: 'ID',
            age: ign === 'Widy' ? 20 : 17 + (idx % 3),
            role,
            clubId: mc.id,
            clubName: mc.name,
            clubShort: mc.short,
            clubColor: mc.color,
            tier: 'MDL',
            ovr,
            pa,
            style: role === 'JGL' ? 'AGGRO' : role === 'GOLD' ? 'SCALE' : 'OBJ',
            trait,
            squadRole: 'ACADEMY',
            isWonderkid: pa >= 90
          })
        );
      });
    } else {
      const rng = hashSeed(`MDL_TEAM_${mc.id}`);
      ROLES.forEach((role) => {
        const ign = genIgnPool[role][roleIdx[role]++ % genIgnPool[role].length];
        const ovr = 68 + Math.floor(rng() * 8); // 68..75
        const pa = Math.min(93, ovr + 10 + Math.floor(rng() * 11)); // 78..93
        out.push(
          mkPlayer({
            ign,
            nat: 'ID',
            age: 17 + Math.floor(rng() * 3),
            role,
            clubId: mc.id,
            clubName: mc.name,
            clubShort: mc.short,
            clubColor: mc.color,
            tier: 'MDL',
            ovr,
            pa,
            style: role === 'JGL' ? 'AGGRO' : role === 'GOLD' ? 'SCALE' : 'OBJ',
            trait: pa >= 90 ? 'MDL Wonderkid' : 'MDL S14 Prospect',
            squadRole: 'ACADEMY',
            isWonderkid: pa >= 90
          })
        );
      });
    }
  }
  return out;
}

// 3. ACTIVE 2026 FREE AGENTS / LFT POOL (18 real active players from Rule 01 Section 3)
const LFT_2026_SEEDS: [string, Role, Nationality, number, number, number, TacticalStyle, string][] = [
  ['Caderaa', 'GOLD', 'ID', 21, 80, 85, 'SCALE', 'M5 Veteran LFT'],
  ['Gobs', 'EXP', 'ID', 20, 76, 84, 'OBJ', 'Active 2026 LFT'],
  ['Zeltron', 'ROAM', 'ID', 20, 76, 84, 'OBJ', 'Active 2026 LFT'],
  ['Vincentt', 'JGL', 'ID', 21, 78, 84, 'AGGRO', 'Active 2026 LFT'],
  ['Mas4Ko', 'GOLD', 'ID', 21, 77, 83, 'SCALE', 'Active 2026 LFT'],
  ['Kyy', 'ROAM', 'ID', 23, 83, 86, 'OBJ', 'Veteran Captain LFT'],
  ['Luke', 'EXP', 'ID', 22, 81, 85, 'OBJ', 'Teamfight EXP LFT'],
  ['Branz', 'GOLD', 'ID', 24, 80, 83, 'SCALE', 'Veteran Gold LFT'],
  ['Swaylow', 'MID', 'ID', 22, 79, 83, 'SCALE', 'Control Mage LFT'],
  ['Reyy', 'JGL', 'ID', 20, 79, 86, 'AGGRO', 'Tempo Jungler LFT'],
  ['Xorizo', 'EXP', 'ID', 21, 77, 83, 'OBJ', 'Fighter EXP LFT'],
  ['Toyy', 'GOLD', 'ID', 20, 81, 88, 'SCALE', 'S15 Finalist LFT'],
  ['Dyrennn', 'EXP', 'ID', 21, 83, 88, 'OBJ', 'S14 First Team LFT'],
  ['Savero', 'GOLD', 'ID', 19, 82, 90, 'SCALE', 'Best Rookie LFT'],
  ['Fluffy', 'EXP', 'ID', 22, 82, 85, 'OBJ', 'Clutch EXP LFT'],
  ['Anavel', 'JGL', 'ID', 20, 82, 89, 'AGGRO', 'S13 Finalist JGL LFT'],
  ['Baloyskie', 'ROAM', 'PH', 25, 84, 86, 'OBJ', 'PH Shotcaller LFT'],
  ['Pheww', 'MID', 'PH', 25, 84, 86, 'OBJ', 'World Champ Mid LFT']
];

// 4. ACTIVE FOREIGN IMPORT POOL (MPL PH S18 & MPL MY S18 — Rule 01 Section 3)
const IMPORT_2026_SEEDS: [string, Role, Nationality, number, number, number, string, string, TacticalStyle, string][] = [
  ['Domeng', 'GOLD', 'PH', 20, 91, 95, 'Aurora PH', 'RORA', 'AGGRO', 'MPL PH S18 FMVP'],
  ['Jaypee', 'ROAM', 'PH', 23, 89, 92, 'Team Liquid PH', 'TLPH', 'OBJ', 'MPL PH S18 MVP'],
  ['Bennyqt', 'GOLD', 'PH', 24, 87, 89, 'Team Liquid PH', 'TLPH', 'SCALE', 'M4 Finals MVP'],
  ['Kayn', 'JGL', 'PH', 20, 85, 91, 'ONIC PH', 'ONPH', 'AGGRO', 'PH Elite Jungler'],
  ['Lansu', 'EXP', 'PH', 20, 84, 90, 'Aurora PH', 'RORA', 'OBJ', 'PH Top EXP'],
  ['Sionnn', 'MID', 'PH', 21, 84, 89, 'Falcons PH', 'FLCN', 'SCALE', 'PH Mage Carry'],
  ['Tracy', 'ROAM', 'PH', 20, 83, 89, 'ONIC PH', 'ONPH', 'AGGRO', 'PH Playmaker Roam'],
  ['Kramm', 'EXP', 'MY', 21, 88, 92, 'Selangor Red Giants', 'SRG', 'OBJ', 'MPL MY S18 FMVP'],
  ['Error 404', 'JGL', 'MY', 20, 87, 92, 'Team Vamos', 'VMS', 'AGGRO', 'MPL MY S18 MVP'],
  ['Sekys', 'JGL', 'MY', 20, 86, 91, 'Selangor Red Giants', 'SRG', 'AGGRO', 'MSC Champ Jungler'],
  ['Stormie', 'MID', 'MY', 21, 85, 89, 'Selangor Red Giants', 'SRG', 'SCALE', 'MY Control Mid'],
  ['Innocent', 'GOLD', 'PH', 21, 86, 90, 'Selangor Red Giants', 'SRG', 'SCALE', 'MY Import Gold']
];

export function buildActiveWorldPlayers(): Player[] {
  const mplPlayers = MPL_S18_SEEDS.map(mkPlayer);
  const mdlPlayers = buildMdlPlayers();
  const lftPlayers = LFT_2026_SEEDS.map(([ign, role, nat, age, ovr, pa, style, trait]) =>
    mkPlayer({
      ign,
      nat,
      age,
      role,
      clubId: 'LFT',
      clubName: 'Free Agent (LFT)',
      clubShort: 'LFT',
      clubColor: '#64748b',
      tier: 'LFT',
      ovr,
      pa,
      style,
      trait,
      squadRole: 'SUB'
    })
  );
  const importPlayers = IMPORT_2026_SEEDS.map(([ign, role, nat, age, ovr, pa, clubName, clubShort, style, trait]) =>
    mkPlayer({
      ign,
      nat,
      age,
      role,
      clubId: `IMP_${clubShort}`,
      clubName: `${clubName} (${nat})`,
      clubShort,
      clubColor: nat === 'PH' ? '#3b82f6' : '#10b981',
      tier: 'IMPORT',
      ovr,
      pa,
      style,
      trait,
      squadRole: 'STARTER'
    })
  );

  return [...mplPlayers, ...mdlPlayers, ...lftPlayers, ...importPlayers];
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
  fill((p, role) => p.role === role && !p.transferListed);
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
