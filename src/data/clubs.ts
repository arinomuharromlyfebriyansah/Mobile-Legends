import type { ClubProfile, Coach, Player, TeamSeason } from '../types';
import { canonicalPlayer, COACHES, TEAM_SEASON_POOL } from './rosters';

/**
 * 9 Real Active MPL Indonesia Season 18 (2026) Franchises for FM Career Mode.
 * Includes active S18 bench/sub players, real S18 head coaches, prestige, budgets, and board goals.
 */
export const S18_CLUBS: ClubProfile[] = [
  {
    orgId: 'BTR',
    name: 'Bigetron by Vitality',
    short: 'BTR',
    color: '#dc2626',
    academyId: 'MDL_BTR',
    academyName: 'Bigetron Academy',
    tier: 1,
    prestige: 91,
    fanbase: 88,
    budgetJt: 4800,
    wageBudgetJt: 330,
    expectationId: 'Pertahankan Gelar Juara MPL ID & Lolos M-Series',
    expectationEn: 'Defend MPL ID Title & Qualify for M-Series',
    coachId: 'c_kdot',
    sub: ['Anavel', 'JGL', 82, 'AGGRO', 'S18 Active Sub']
  },
  {
    orgId: 'NAVI',
    name: 'Natus Vincere',
    short: 'NAVI',
    color: '#eab308',
    academyId: 'MDL_NAVI',
    academyName: 'NAVI Junior',
    tier: 1,
    prestige: 85,
    fanbase: 82,
    budgetJt: 3800,
    wageBudgetJt: 275,
    expectationId: 'Minimal Grand Final MPL ID & Lolos Turnamen Global',
    expectationEn: 'Reach MPL ID Grand Final & Global Stage',
    coachId: 'c_ynot',
    sub: ['Febbb', 'EXP', 75, 'OBJ', 'S18 Active Sub']
  },
  {
    orgId: 'TLID',
    name: 'Team Liquid ID',
    short: 'TLID',
    color: '#2563eb',
    academyId: 'MDL_TLID',
    academyName: 'Team Liquid Academy ID',
    tier: 1,
    prestige: 88,
    fanbase: 85,
    budgetJt: 4300,
    wageBudgetJt: 300,
    expectationId: 'Top 2 Regular Season & Juara MPL ID',
    expectationEn: 'Top 2 Regular Season & Win MPL ID',
    coachId: 'c_honjaw',
    sub: ['Widy', 'ROAM', 81, 'AGGRO', 'MDL S14 First Team']
  },
  {
    orgId: 'AE',
    name: 'Alter Ego',
    short: 'AE',
    color: '#9333ea',
    academyId: 'MDL_AE',
    academyName: 'Alter Ego X',
    tier: 2,
    prestige: 78,
    fanbase: 80,
    budgetJt: 2600,
    wageBudgetJt: 210,
    expectationId: 'Lolos Upper Bracket Playoff (Top 4)',
    expectationEn: 'Reach Upper Bracket Playoffs (Top 4)',
    coachId: 'c_xepher',
    sub: ['Kyzenn', 'JGL', 75, 'AGGRO', 'Alter Ego X']
  },
  {
    orgId: 'ONIC',
    name: 'ONIC',
    short: 'ONIC',
    color: '#eab308',
    academyId: 'MDL_ONIC',
    academyName: 'ONIC Prime',
    tier: 1,
    prestige: 92,
    fanbase: 94,
    budgetJt: 5000,
    wageBudgetJt: 350,
    expectationId: 'Rebut Kembali Takhta Juara MPL ID',
    expectationEn: 'Reclaim the MPL ID Championship Crown',
    coachId: 'c_cw',
    sub: ['Killuaa', 'MID', 75, 'SCALE', 'S18 Active Sub']
  },
  {
    orgId: 'EVOS',
    name: 'EVOS',
    short: 'EVOS',
    color: '#0284c7',
    academyId: 'MDL_EVOS',
    academyName: 'EVOS Icon',
    tier: 1,
    prestige: 86,
    fanbase: 93,
    budgetJt: 4000,
    wageBudgetJt: 290,
    expectationId: 'Lolos Playoff & Kembali ke Papan Atas (Top 4)',
    expectationEn: 'Qualify for Playoffs & Return to Top 4',
    coachId: 'c_aldo',
    sub: ['Natco', 'EXP', 74, 'OBJ', 'EVOS Icon Call-Up']
  },
  {
    orgId: 'DEWA',
    name: 'Dewa United Esports',
    short: 'DEWA',
    color: '#ca8a04',
    academyId: 'MDL_DEWA',
    academyName: 'Dewa United Heka',
    tier: 2,
    prestige: 74,
    fanbase: 70,
    budgetJt: 2200,
    wageBudgetJt: 180,
    expectationId: 'Tembus Babak Playoff (Top 6)',
    expectationEn: 'Break Into Playoffs (Top 6)',
    coachId: 'c_right',
    sub: ['Valkyy', 'EXP', 73, 'OBJ', 'Dewa United Heka']
  },
  {
    orgId: 'RRQ',
    name: 'RRQ Hoshi',
    short: 'RRQ',
    color: '#f59e0b',
    academyId: 'MDL_RRQ',
    academyName: 'RRQ Sena',
    tier: 1,
    prestige: 90,
    fanbase: 96,
    budgetJt: 4600,
    wageBudgetJt: 330,
    expectationId: 'Bangkit ke Playoff & Kembalikan Kejayaan Kerajaan',
    expectationEn: 'Bounce Back to Playoffs & Restore the Kingdom',
    coachId: 'c_adi',
    sub: ['Rexo', 'EXP', 73, 'OBJ', 'RRQ Sena']
  },
  {
    orgId: 'GEEK',
    name: 'Geek Fam ID',
    short: 'GEEK',
    color: '#16a34a',
    academyId: 'MDL_GEEK',
    academyName: 'Geek Fam ID Jr',
    tier: 3,
    prestige: 66,
    fanbase: 68,
    budgetJt: 1200,
    wageBudgetJt: 120,
    expectationId: 'Keluar dari Zona Bawah & Kejutkan Playoff (Top 6)',
    expectationEn: 'Escape Bottom Zone & Upset Into Playoffs',
    coachId: 'c_erpang',
    sub: ['Febriii', 'EXP', 72, 'OBJ', 'S18 Active Sub']
  }
];

export function getS18ClubProfile(orgId: string): ClubProfile {
  return S18_CLUBS.find((c) => c.orgId === orgId) || S18_CLUBS[0];
}

export function getS18TeamSeason(orgId: string): TeamSeason | undefined {
  return TEAM_SEASON_POOL.find((ts) => ts.season === 18 && ts.orgId === orgId);
}

export function buildRealS18Squad(orgId: string): { roster: Player[]; coach: Coach; club: ClubProfile } {
  const club = getS18ClubProfile(orgId);
  const ts = getS18TeamSeason(orgId)!;
  const starters = ts.players.map((p) => ({ ...p }));
  const [subIgn, subRole, subRating, subStyle, subTrait] = club.sub;
  const subPlayer: Player = {
    id: `${club.orgId}_S18_${canonicalPlayer(subIgn)}_${subRole}_SUB`,
    canon: canonicalPlayer(subIgn),
    name: `${subIgn} (S18)`,
    baseName: subIgn,
    role: subRole,
    orgId: club.orgId,
    orgName: club.name,
    orgShort: club.short,
    orgColor: club.color,
    season: 18,
    era: 'MODERN',
    rating: subRating,
    cost: Math.max(3, Math.min(10, Math.round((subRating - 68) / 2.9))),
    style: subStyle,
    trait: subTrait
  };
  const coach = COACHES.find((c) => c.id === club.coachId) || COACHES[0];
  return { roster: [...starters, subPlayer], coach, club };
}
