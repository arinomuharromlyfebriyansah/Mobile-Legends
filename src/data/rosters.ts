import type { Coach, FranchiseOrg, IntlTeamSeed, RawTeamSeason, Role, TacticalStyle, Team, TeamSeason } from '../types';

export const ROLES: Role[] = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'];
export const STYLES_ARR: TacticalStyle[] = ['AGGRO', 'OBJ', 'SCALE', 'BALANCED'];

export const FRANCHISE_ORGS: FranchiseOrg[] = [
    { id: 'EVOS', name: 'EVOS', short: 'EVOS', color: '#0284c7' },
    { id: 'RRQ', name: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b' },
    { id: 'ONIC', name: 'ONIC', short: 'ONIC', color: '#eab308' },
    { id: 'BTR', name: 'Bigetron by Vitality', short: 'BTR', color: '#dc2626' },
    { id: 'AE', name: 'Alter Ego', short: 'AE', color: '#9333ea' },
    { id: 'TLID', name: 'Team Liquid ID', short: 'TLID', color: '#2563eb' },
    { id: 'GEEK', name: 'Geek Fam ID', short: 'GEEK', color: '#16a34a' },
    { id: 'DEWA', name: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04' },
    { id: 'NAVI', name: 'Natus Vincere', short: 'NAVI', color: '#eab308' }
];

// Normalize player IGN aliases across seasons to prevent drafting two copies of the same person
export function canonicalPlayer(name: string): string {
    const s = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const map: Record<string, string> = {
        vynnn: 'vyn', vyn: 'vyn',
        butss: 'butsss', butsss: 'butsss',
        sanz: 'sanz',
        aboy: 'aboy',
        clay: 'clayyy', clayyy: 'clayyy',
        albert: 'alberttt', alberttt: 'alberttt',
        maybe: 'maybeee', maybeee: 'maybeee',
        muezza: 'muezzaa', muezzaa: 'muezzaa',
        morenoo: 'moreno', moreno: 'moreno',
        lutpii: 'lutpiii', lutpiii: 'lutpiii',
        dyrenn: 'dyrennn', dyrennn: 'dyrennn',
        kevinn: 'kevin', kevin: 'kevin',
        xinn: 'xinnn', xinnn: 'xinnn',
        rekton: 'rekt', rekt: 'rekt',
        superkenn: 'kenn', kenn: 'kenn',
        clawkun: 'clawkun'
    };
    return map[s] || s;
}

// Each entry: { orgId, teamName, short, color, season, badge, style, roster: [[IGN, ROLE, OVR, STYLE, TRAIT], ...] }
export const RAW_TEAM_SEASONS: RawTeamSeason[] = [
    // === SEASON 1 (2018) ===
    {
        orgId: 'NXL', teamName: 'Team NXL', short: 'NXL', color: '#ef4444', season: 1, badge: '🏆 S1 Champion', style: 'AGGRO',
        roster: [['Rave', 'EXP', 85, 'AGGRO', 'S1 Champion'], ['Watt', 'JGL', 91, 'AGGRO', 'S1 Finals MVP'], ['Billy', 'MID', 84, 'OBJ', 'Macro Brain'], ['G', 'GOLD', 83, 'SCALE', 'Veteran Core'], ['LJ', 'ROAM', 86, 'OBJ', 'Khufra Legend']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS Esports', short: 'EVOS', color: '#0284c7', season: 1, badge: '🥈 S1 Runner-Up', style: 'AGGRO',
        roster: [['Donkey', 'EXP', 86, 'AGGRO', 'All-Star S1'], ['JessNoLimit', 'JGL', 90, 'AGGRO', 'Iconic Carry'], ['Oura', 'MID', 89, 'AGGRO', 'Mechanic God'], ['KneEr', 'GOLD', 80, 'SCALE', 'S1 Finalist'], ['IOS', 'ROAM', 79, 'BALANCED', 'Support Core']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ.O2', short: 'RRQ', color: '#f59e0b', season: 1, badge: '🥉 S1 3rd Place', style: 'SCALE',
        roster: [['Marsha', 'EXP', 83, 'OBJ', 'Veteran Shotcaller'], ['TUTURU', 'JGL', 90, 'SCALE', 'Marksman King'], ['Lemon', 'MID', 92, 'SCALE', 'All-Star S1'], ['InstincT', 'GOLD', 80, 'BALANCED', 'Flex Core'], ['BarierJr', 'ROAM', 78, 'OBJ', 'S1 Pioneer']]
    },

    // === SEASON 2 (2018) ===
    {
        orgId: 'RRQ', teamName: 'RRQ.O2', short: 'RRQ', color: '#f59e0b', season: 2, badge: '🏆 S2 Champion', style: 'AGGRO',
        roster: [['Lemon', 'EXP', 93, 'SCALE', 'Alien Legend'], ['AyamJAGO', 'JGL', 92, 'AGGRO', 'S2 Finals MVP'], ['Instinct', 'MID', 83, 'OBJ', 'Team Enabler'], ['Tuturu', 'GOLD', 92, 'SCALE', 'S2 Top Carry'], ['Liam', 'ROAM', 87, 'OBJ', 'Tank Specialist']]
    },

    // === SEASON 3 (2019) ===
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 3, badge: '🏆 S3 Undefeated Kage', style: 'AGGRO',
        roster: [['Antimage', 'EXP', 93, 'AGGRO', 'Kage Offlaner'], ['Drian', 'JGL', 90, 'BALANCED', 'Kage Flex'], ['Udil', 'MID', 94, 'AGGRO', 'S3 Finals MVP'], ['Sasa', 'GOLD', 93, 'SCALE', 'Kage Marksman'], ['Psychoo', 'ROAM', 91, 'OBJ', 'Kage Initiator']]
    },
    {
        orgId: 'LVR', teamName: 'Louvre Esports', short: 'LVR', color: '#7c3aed', season: 3, badge: '🥈 S3 Runner-Up', style: 'OBJ',
        roster: [['JeeL', 'EXP', 84, 'OBJ', 'S3 Finalist'], ['YoR', 'JGL', 83, 'AGGRO', 'Playmaker'], ['Kido', 'MID', 89, 'SCALE', 'Mage Maestro'], ['Watt', 'GOLD', 87, 'SCALE', 'Clutch Marksman'], ['Marsha', 'ROAM', 85, 'OBJ', 'Veteran Captain']]
    },

    // === SEASON 4 (2019 — First Franchise Season & M1 Era) ===
    {
        orgId: 'EVOS', teamName: 'EVOS Legends', short: 'EVOS', color: '#0284c7', season: 4, badge: '🏆 S4 & M1 World Champ', style: 'AGGRO',
        roster: [['Oura', 'EXP', 96, 'AGGRO', 'M1 Finals MVP'], ['Wannn', 'JGL', 94, 'AGGRO', 'Hyper Carry'], ['Luminaire', 'MID', 93, 'OBJ', 'Macro Genius'], ['Rekt', 'GOLD', 95, 'SCALE', 'S4 Finals MVP'], ['Donkey', 'ROAM', 92, 'AGGRO', 'Barbaric Tank']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 4, badge: '🥈 S4 & M1 Runner-Up', style: 'SCALE',
        roster: [['R7', 'EXP', 91, 'OBJ', 'Lane Wall'], ['Xinnn', 'JGL', 92, 'AGGRO', 'Aggressive Core'], ['Lemon', 'MID', 94, 'SCALE', 'Alien Flex'], ['Tuturu', 'GOLD', 89, 'SCALE', 'Veteran MM'], ['Vyn', 'ROAM', 91, 'OBJ', 'Shotcaller']]
    },

    // === SEASON 5 (2020) ===
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 5, badge: '🏆 S5 Champion', style: 'OBJ',
        roster: [['R7', 'EXP', 93, 'OBJ', 'S5 Dream Team'], ['Xinnn', 'JGL', 93, 'AGGRO', 'Hyper Assassin'], ['Vynnn', 'MID', 94, 'OBJ', 'S5 Finals MVP'], ['Lemon', 'GOLD', 94, 'SCALE', 'S5 Dream Team'], ['LJ', 'ROAM', 92, 'OBJ', 'S5 Dream Team']]
    },

    // === SEASON 6 (2020) ===
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 6, badge: '🏆 S6 Champion', style: 'OBJ',
        roster: [['R7', 'EXP', 94, 'OBJ', 'S6 Best EXP'], ['Alberttt', 'JGL', 95, 'AGGRO', 'S6 Finals MVP'], ['Xinnn', 'MID', 91, 'AGGRO', 'Clutch Finisher'], ['Lemon', 'GOLD', 95, 'SCALE', 'S6 Reg Season MVP'], ['Vynnn', 'ROAM', 92, 'OBJ', 'Captain Core']]
    },
    {
        orgId: 'AE', teamName: 'Alter Ego', short: 'AE', color: '#9333ea', season: 6, badge: '🥈 S6 Runner-Up / MPLI 11-0', style: 'AGGRO',
        roster: [['Pai', 'EXP', 89, 'OBJ', 'Lane Bully'], ['Celiboy', 'JGL', 92, 'AGGRO', 'Miracle Boy'], ['Udil', 'MID', 92, 'AGGRO', 'Spicy Boy'], ['Ahmad', 'GOLD', 91, 'SCALE', 'MPLI Monster'], ['Leomurphy', 'ROAM', 90, 'AGGRO', 'Taunt Master']]
    },
    {
        orgId: 'TLID', teamName: 'AURA Fire', short: 'AURA', color: '#dc2626', season: 6, badge: 'S6 Franchise', style: 'BALANCED',
        roster: [['Qeira', 'EXP', 77, 'BALANCED', 'Steady Lane'], ['High', 'JGL', 79, 'AGGRO', 'Tank Jungler Pioneer'], ['VaanStrong', 'MID', 78, 'OBJ', 'Mage Flex'], ['Khael', 'GOLD', 75, 'SCALE', 'Budget Pick'], ['Phoenix', 'ROAM', 76, 'OBJ', 'Budget Pick']]
    },

    // === SEASON 7 (2021) ===
    {
        orgId: 'EVOS', teamName: 'EVOS Legends', short: 'EVOS', color: '#0284c7', season: 7, badge: '🏆 S7 Champion', style: 'OBJ',
        roster: [['Antimage', 'EXP', 94, 'AGGRO', 'S7 Best EXP'], ['Ferxiic', 'JGL', 93, 'AGGRO', 'S7 Rising Star'], ['Luminaire', 'MID', 95, 'OBJ', 'S7 Finals MVP'], ['Clover', 'GOLD', 92, 'SCALE', 'S7 Best Gold'], ['Rekt', 'ROAM', 93, 'OBJ', 'S7 Best Roamer']]
    },
    {
        orgId: 'BTR', teamName: 'Bigetron Alpha', short: 'BTR', color: '#dc2626', season: 7, badge: '🥈 S7 Runner-Up', style: 'SCALE',
        roster: [['Rippo', 'EXP', 87, 'AGGRO', 'Taunt EXP'], ['Branz', 'JGL', 91, 'SCALE', 'Marksman Jungler'], ['Renbo', 'MID', 88, 'OBJ', 'Flex Mage'], ['Matt', 'GOLD', 86, 'SCALE', 'Late Carry'], ['Kyy', 'ROAM', 89, 'OBJ', 'Playmaker Roam']]
    },
    {
        orgId: 'AWR', teamName: 'Aerowolf Pro Team', short: 'AWR', color: '#14b8a6', season: 7, badge: '🥉 S7 3rd Giant Killer', style: 'AGGRO',
        roster: [['Rinazmi', 'EXP', 84, 'OBJ', 'Giant Killer'], ['Bottle', 'JGL', 87, 'AGGRO', 'Week 6 MVP'], ['Clay', 'MID', 88, 'SCALE', 'S7 Breakout Mid'], ['Watt', 'GOLD', 87, 'SCALE', 'Veteran Carry'], ['Fredo', 'ROAM', 83, 'AGGRO', 'Aggressive Tank']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 7, badge: 'S7 Playoff', style: 'AGGRO',
        roster: [['R7', 'EXP', 91, 'OBJ', 'EXP Anchor'], ['Alberttt', 'JGL', 95, 'AGGRO', 'S7 Reg Season MVP'], ['Psychoo', 'MID', 84, 'OBJ', 'Support Mid'], ['Skylar', 'GOLD', 87, 'SCALE', 'Rising Gold'], ['Vynnn', 'ROAM', 89, 'OBJ', 'Shotcaller']]
    },
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 7, badge: 'S7 Playoff', style: 'OBJ',
        roster: [['Butss', 'EXP', 90, 'OBJ', 'Defensive Wall'], ['Sanz', 'JGL', 92, 'AGGRO', 'Fast Hands'], ['Drian', 'MID', 89, 'OBJ', 'Macro Mid'], ['CW', 'GOLD', 88, 'SCALE', 'Consistent Gold'], ['Kiboy', 'ROAM', 87, 'AGGRO', 'Initiator']]
    },
    {
        orgId: 'GEEK', teamName: 'Geek Fam ID', short: 'GEEK', color: '#16a34a', season: 7, badge: 'S7 Dark Horse', style: 'AGGRO',
        roster: [['Adam', 'EXP', 78, 'BALANCED', 'Budget EXP'], ['Babywww', 'JGL', 84, 'AGGRO', 'Week 2 MVP'], ['Frzz', 'MID', 80, 'OBJ', 'Control Mage'], ['Despair', 'GOLD', 76, 'SCALE', 'Budget Pick'], ['RenV', 'ROAM', 81, 'AGGRO', 'Captain Roam']]
    },

    // === SEASON 8 (2021) ===
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 8, badge: '🏆 S8 Champion', style: 'OBJ',
        roster: [['Butss', 'EXP', 95, 'OBJ', 'S8 Reg Season MVP'], ['Sanz', 'JGL', 93, 'AGGRO', 'Hyper Tempo'], ['Drian', 'MID', 93, 'OBJ', 'S8 Best Mid'], ['CW', 'GOLD', 94, 'SCALE', 'S8 Finals MVP'], ['Kiboy', 'ROAM', 92, 'AGGRO', 'Clutch Setups']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 8, badge: '🥈 S8 Runner-Up', style: 'AGGRO',
        roster: [['R7', 'EXP', 92, 'OBJ', 'Lane Anchor'], ['Alberttt', 'JGL', 95, 'AGGRO', 'S8 Best Jungle'], ['Clayyy', 'MID', 91, 'SCALE', 'High Ground Mage'], ['Xinnn', 'GOLD', 91, 'AGGRO', 'Aggressive Gold'], ['Vynnn', 'ROAM', 92, 'OBJ', 'S8 Best Roamer']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS Legends', short: 'EVOS', color: '#0284c7', season: 8, badge: '🥉 S8 3rd Place', style: 'BALANCED',
        roster: [['Antimage', 'EXP', 93, 'AGGRO', 'S8 Best EXP'], ['Ferxiic', 'JGL', 89, 'AGGRO', 'Assassin Core'], ['Wannn', 'MID', 86, 'BALANCED', 'Role Swap Mid'], ['Clover', 'GOLD', 88, 'SCALE', 'Consistent Lane'], ['Rekt', 'ROAM', 90, 'OBJ', 'Veteran Leader']]
    },
    {
        orgId: 'AE', teamName: 'Alter Ego', short: 'AE', color: '#9333ea', season: 8, badge: 'S8 4th Place', style: 'AGGRO',
        roster: [['Pai', 'EXP', 87, 'OBJ', 'Fighter Core'], ['Celiboy', 'JGL', 89, 'AGGRO', 'Week 1 MVP'], ['Udil', 'MID', 88, 'OBJ', 'Shotcaller'], ['Nino', 'GOLD', 90, 'AGGRO', '2x Weekly MVP'], ['Leomurphy', 'ROAM', 86, 'AGGRO', 'Roam Playmaker']]
    },
    {
        orgId: 'TLID', teamName: 'AURA Fire', short: 'AURA', color: '#dc2626', season: 8, badge: 'S8 Playoff Comeback', style: 'AGGRO',
        roster: [['Qeira', 'EXP', 82, 'OBJ', 'Solid EXP'], ['High', 'JGL', 86, 'AGGRO', 'Meta Breaker'], ['Facehugger', 'MID', 84, 'SCALE', 'Mage Anchor'], ['Kabuki', 'GOLD', 86, 'AGGRO', 'Fanny / MM'], ['God1va', 'ROAM', 89, 'AGGRO', 'S8 Most Improved']]
    },
    {
        orgId: 'BTR', teamName: 'Bigetron Alpha', short: 'BTR', color: '#dc2626', season: 8, badge: 'S8 Playoff', style: 'SCALE',
        roster: [['Rippo', 'EXP', 84, 'AGGRO', 'Lane Fighter'], ['Bottle', 'JGL', 85, 'AGGRO', 'Jungler Core'], ['Renbo', 'MID', 86, 'OBJ', 'Utility Mid'], ['Branz', 'GOLD', 88, 'SCALE', 'Gold Carry'], ['Kyy', 'ROAM', 87, 'OBJ', 'Team Captain']]
    },

    // === SEASON 9 (2022) ===
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 9, badge: '🏆 S9 Champion', style: 'OBJ',
        roster: [['R7', 'EXP', 94, 'OBJ', 'S9 First Team'], ['Alberttt', 'JGL', 96, 'AGGRO', 'S9 Reg Season MVP'], ['Clayyy', 'MID', 94, 'SCALE', 'S9 Finals MVP'], ['Skylar', 'GOLD', 94, 'AGGRO', 'S9 First Team'], ['VYN', 'ROAM', 92, 'OBJ', 'Captain Core']]
    },
    {
        orgId: 'TLID', teamName: 'AURA Fire', short: 'AURA', color: '#dc2626', season: 9, badge: '🥉 S9 3rd Place', style: 'AGGRO',
        roster: [['Fluffy', 'EXP', 88, 'OBJ', 'Teamfight EXP'], ['High', 'JGL', 88, 'AGGRO', 'Tank Jungle King'], ['Facehugger', 'MID', 86, 'SCALE', 'High Ground'], ['Kabuki', 'GOLD', 91, 'AGGRO', 'S9 Most Improved'], ['God1va', 'ROAM', 88, 'AGGRO', 'Kadita Roam']]
    },
    {
        orgId: 'NAVI', teamName: 'Rebellion Zion', short: 'RBL', color: '#3b82f6', season: 9, badge: 'S9 Challenger', style: 'BALANCED',
        roster: [['Dyrennn', 'EXP', 82, 'OBJ', 'Rising EXP'], ['JiiSaa', 'JGL', 80, 'AGGRO', 'Assassin Core'], ['SwayLow', 'MID', 81, 'SCALE', 'Control Mage'], ['B1RUL', 'GOLD', 76, 'SCALE', 'Budget Gold'], ['VALL', 'ROAM', 78, 'OBJ', 'Budget Roam']]
    },

    // === SEASON 10 (2022) ===
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 10, badge: '🏆 S10 Champion', style: 'OBJ',
        roster: [['Butsss', 'EXP', 93, 'OBJ', 'Unbreakable EXP'], ['Kairi', 'JGL', 96, 'AGGRO', 'S10 Finals MVP'], ['Sanz', 'MID', 94, 'OBJ', 'Mid Maestro'], ['CW', 'GOLD', 93, 'SCALE', 'Clutch Gold'], ['Kiboy', 'ROAM', 93, 'AGGRO', 'Engage God']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 10, badge: '🥈 S10 Runner-Up', style: 'SCALE',
        roster: [['R7', 'EXP', 92, 'OBJ', 'Veteran EXP'], ['Alberttt', 'JGL', 93, 'AGGRO', 'Week 2 MVP'], ['Clayyy', 'MID', 91, 'SCALE', 'Team of the Week'], ['Skylar', 'GOLD', 92, 'AGGRO', 'Week 1 MVP'], ['VYN', 'ROAM', 90, 'OBJ', 'Team Captain']]
    },

    // === SEASON 11 (2023) ===
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 11, badge: '🏆 S11 Champion', style: 'OBJ',
        roster: [['Butsss', 'EXP', 93, 'OBJ', 'Dynasty EXP'], ['Kairi', 'JGL', 96, 'AGGRO', 'Untouchable Jungle'], ['S A N Z', 'MID', 96, 'OBJ', 'S11 Finals MVP'], ['CW', 'GOLD', 94, 'SCALE', 'Consistent Carry'], ['Kiboy', 'ROAM', 94, 'AGGRO', 'MVP Roamer']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS Legends', short: 'EVOS', color: '#0284c7', season: 11, badge: '🥈 S11 Runner-Up', style: 'AGGRO',
        roster: [['Saykots', 'EXP', 90, 'OBJ', 'IESF Champion'], ['Tazz', 'JGL', 90, 'AGGRO', 'Tempo Jungler'], ['Hijumee', 'MID', 88, 'SCALE', 'Burst Mage'], ['Branz', 'GOLD', 89, 'SCALE', 'Gold Anchor'], ['DreamS', 'ROAM', 88, 'OBJ', 'Playmaker']]
    },

    // === SEASON 12 (2023) ===
    {
        orgId: 'ONIC', teamName: 'ONIC Esports', short: 'ONIC', color: '#eab308', season: 12, badge: '🏆 S12 Three-Peat', style: 'OBJ',
        roster: [['Butsss', 'EXP', 93, 'OBJ', 'Team of the Week'], ['Kairi', 'JGL', 96, 'AGGRO', 'Best Jungler'], ['Sanz', 'MID', 95, 'OBJ', 'Mid King'], ['CW', 'GOLD', 94, 'SCALE', 'Gold Standard'], ['Kiboy', 'ROAM', 96, 'AGGRO', 'S12 Finals MVP']]
    },
    {
        orgId: 'GEEK', teamName: 'Geek Fam ID', short: 'GEEK', color: '#16a34a', season: 12, badge: '🥈 S12 Runner-Up (M5)', style: 'AGGRO',
        roster: [['Luke', 'EXP', 89, 'OBJ', 'Teamfight EXP'], ['Nnael', 'JGL', 91, 'AGGRO', 'S12 Rookie of Season'], ['Aboy', 'MID', 89, 'SCALE', 'Clutch Mid'], ['Caderaa', 'GOLD', 90, 'SCALE', 'Week 5 MVP'], ['Baloyskie', 'ROAM', 93, 'OBJ', 'Shotcaller Master']]
    },

    // === SEASON 13 (2024) ===
    {
        orgId: 'ONIC', teamName: 'Fnatic ONIC', short: 'ONIC', color: '#eab308', season: 13, badge: '🏆 S13 Four-Peat', style: 'OBJ',
        roster: [['Lutpiii', 'EXP', 91, 'OBJ', 'Breakout EXP'], ['Kairi', 'JGL', 95, 'AGGRO', 'Superstar Jungler'], ['Sanz', 'MID', 95, 'OBJ', 'Mid Anchor'], ['CW', 'GOLD', 95, 'SCALE', 'S13 Finals MVP'], ['Kiboy', 'ROAM', 94, 'AGGRO', 'Engage Captain']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS Glory', short: 'EVOS', color: '#0284c7', season: 13, badge: '🥈 S13 Runner-Up', style: 'SCALE',
        roster: [['Fluffy', 'EXP', 90, 'OBJ', 'Clutch EXP'], ['Anavel', 'JGL', 91, 'AGGRO', 'Team of the Week'], ['Claw Kun', 'MID', 87, 'SCALE', 'Late Game Mage'], ['Branz', 'GOLD', 88, 'SCALE', 'Veteran Gold'], ['DreamS', 'ROAM', 88, 'OBJ', 'Roam Anchor']]
    },
    {
        orgId: 'DEWA', teamName: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04', season: 13, badge: 'S13 Contender', style: 'BALANCED',
        roster: [['Dyx0n', 'EXP', 78, 'OBJ', 'Budget EXP'], ['Garry', 'JGL', 79, 'AGGRO', 'Young Jungler'], ['Keyz', 'MID', 82, 'SCALE', 'Steady Mid'], ['Watt', 'GOLD', 84, 'SCALE', 'Veteran MM'], ['Drian', 'ROAM', 83, 'OBJ', 'Veteran Roam']]
    },

    // === SEASON 14 (2024) ===
    {
        orgId: 'TLID', teamName: 'Team Liquid ID', short: 'TLID', color: '#2563eb', season: 14, badge: '🏆 S14 Champion (M6)', style: 'AGGRO',
        roster: [['Aran', 'EXP', 92, 'AGGRO', 'S14 Second Team'], ['Faviannn', 'JGL', 96, 'AGGRO', 'S14 MVP & Rookie'], ['Yehezkiel', 'MID', 92, 'OBJ', 'S14 Most Improved'], ['AeronnShikii', 'GOLD', 91, 'SCALE', 'M6 Star'], ['Widy', 'ROAM', 95, 'AGGRO', 'S14 Finals MVP']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 14, badge: '🥈 S14 Runner-Up (M6)', style: 'OBJ',
        roster: [['Dyrennn', 'EXP', 93, 'OBJ', 'S14 First Team'], ['Sutsujin', 'JGL', 91, 'OBJ', 'S14 Second Team'], ['Rinz', 'MID', 92, 'SCALE', 'S14 First Team'], ['Skylar', 'GOLD', 95, 'AGGRO', 'S14 First Team'], ['Idok', 'ROAM', 93, 'OBJ', 'S14 First Team']]
    },

    // === SEASON 15 (2025) ===
    {
        orgId: 'ONIC', teamName: 'ONIC', short: 'ONIC', color: '#eab308', season: 15, badge: '🏆 S15 Champion', style: 'OBJ',
        roster: [['Lutpiii', 'EXP', 92, 'OBJ', 'Team of the Week'], ['Kairi', 'JGL', 96, 'AGGRO', 'S15 First Team'], ['Sanz', 'MID', 96, 'OBJ', 'S15 Finals MVP'], ['Savero', 'GOLD', 90, 'SCALE', 'Week 9 Best Rookie'], ['Kiboy', 'ROAM', 93, 'AGGRO', 'Veteran Roam']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 15, badge: '🥈 S15 Runner-Up', style: 'OBJ',
        roster: [['Dyrennn', 'EXP', 92, 'OBJ', 'Team of the Week'], ['Sutsujin', 'JGL', 90, 'OBJ', 'Objective Core'], ['Rinz', 'MID', 90, 'SCALE', 'Mage Carry'], ['Toyy', 'GOLD', 89, 'SCALE', 'Week 7 Star'], ['Idok', 'ROAM', 91, 'OBJ', 'Playmaker Roam']]
    },
    {
        orgId: 'BTR', teamName: 'Bigetron Esports', short: 'BTR', color: '#dc2626', season: 15, badge: 'S15 Playoff', style: 'SCALE',
        roster: [['Luke', 'EXP', 86, 'OBJ', 'Solid EXP'], ['Kenn', 'JGL', 87, 'AGGRO', 'Assassin Core'], ['Moreno', 'MID', 90, 'SCALE', 'Team of the Week'], ['EMANN', 'GOLD', 92, 'SCALE', 'PH Superstar Gold'], ['Light', 'ROAM', 89, 'OBJ', 'PH Captain Roam']]
    },
    {
        orgId: 'DEWA', teamName: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04', season: 15, badge: 'S15 Squad', style: 'BALANCED',
        roster: [['Xorizo', 'EXP', 81, 'OBJ', 'Fighter EXP'], ['Reyy', 'JGL', 82, 'AGGRO', 'Jungler Core'], ['Octa', 'MID', 81, 'SCALE', 'Control Mid'], ['Maybeee', 'GOLD', 83, 'SCALE', 'Gold Carry'], ['Muezza', 'ROAM', 79, 'OBJ', 'Budget Roam']]
    },

    // === SEASON 16 (2025) ===
    {
        orgId: 'ONIC', teamName: 'ONIC', short: 'ONIC', color: '#eab308', season: 16, badge: '🏆 S16 Champion (M7)', style: 'OBJ',
        roster: [['Lutpiii', 'EXP', 93, 'OBJ', 'Team of the Week'], ['Kairi', 'JGL', 97, 'AGGRO', 'S16 Finals MVP'], ['S A N Z', 'MID', 95, 'OBJ', 'Week 1 MVP'], ['Skylar', 'GOLD', 95, 'AGGRO', 'Blockbuster Gold'], ['Kiboy', 'ROAM', 94, 'AGGRO', 'M7 Roamer']]
    },
    {
        orgId: 'AE', teamName: 'Alter Ego', short: 'AE', color: '#9333ea', season: 16, badge: '🥈 S16 Runner-Up (M7)', style: 'AGGRO',
        roster: [['Nino', 'EXP', 92, 'AGGRO', 'Captain EXP'], ['Yazukee', 'JGL', 90, 'AGGRO', 'Breakout Jungler'], ['Hijumee', 'MID', 91, 'SCALE', 'M7 Midlaner'], ['Arfy', 'GOLD', 90, 'SCALE', 'Clutch Marksman'], ['alekk', 'ROAM', 90, 'OBJ', 'Roam Genius']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS', short: 'EVOS', color: '#0284c7', season: 16, badge: '🥉 S16 3rd Place', style: 'OBJ',
        roster: [['Rendyy', 'EXP', 88, 'OBJ', 'Rising EXP'], ['Alberttt', 'JGL', 92, 'AGGRO', 'Superstar Core'], ['Swaylow', 'MID', 87, 'SCALE', 'Control Mage'], ['Erlan', 'GOLD', 89, 'SCALE', 'Sharp Gold'], ['Kyy', 'ROAM', 90, 'OBJ', 'Veteran Shotcaller']]
    },
    {
        orgId: 'BTR', teamName: 'Bigetron by Vitality', short: 'BTR', color: '#dc2626', season: 16, badge: 'S16 4th Place', style: 'SCALE',
        roster: [['Shogun', 'EXP', 89, 'AGGRO', 'Week 8 Best Rookie'], ['Nnael', 'JGL', 89, 'AGGRO', 'Tempo Core'], ['Moreno', 'MID', 90, 'SCALE', 'Mid Anchor'], ['EMANN', 'GOLD', 93, 'SCALE', 'S16 First Team'], ['Finn', 'ROAM', 88, 'OBJ', 'Engage Roam']]
    },
    {
        orgId: 'DEWA', teamName: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04', season: 16, badge: 'S16 Playoff', style: 'BALANCED',
        roster: [['QINN', 'EXP', 86, 'AGGRO', 'PH Import EXP'], ['Reyy', 'JGL', 84, 'AGGRO', 'Active Jungler'], ['Octa', 'MID', 84, 'SCALE', 'Mid Anchor'], ['Maybeee', 'GOLD', 86, 'SCALE', 'Savage Gold'], ['Muezza', 'ROAM', 83, 'OBJ', 'Steady Roam']]
    },

    // === SEASON 17 (2026) ===
    {
        orgId: 'BTR', teamName: 'Bigetron by Vitality', short: 'BTR', color: '#dc2626', season: 17, badge: '🏆 S17 Champion (MSC 2026)', style: 'OBJ',
        roster: [['Shogun', 'EXP', 93, 'AGGRO', 'Vice Captain EXP'], ['Nnael', 'JGL', 93, 'AGGRO', 'Champion Core'], ['Moreno', 'MID', 96, 'SCALE', 'S17 Finals MVP'], ['EMANN', 'GOLD', 95, 'SCALE', 'Gold King'], ['Finn', 'ROAM', 92, 'OBJ', 'Champion Roam']]
    },
    {
        orgId: 'ONIC', teamName: 'ONIC', short: 'ONIC', color: '#eab308', season: 17, badge: '🥈 S17 Runner-Up (MSC 2026)', style: 'AGGRO',
        roster: [['Lutpiii', 'EXP', 91, 'OBJ', 'Solid EXP'], ['Kairi', 'JGL', 94, 'AGGRO', 'Star Jungler'], ['S A N Z', 'MID', 93, 'OBJ', 'Mid General'], ['Kelra', 'GOLD', 96, 'AGGRO', 'S17 Reg Season MVP'], ['Kiboy', 'ROAM', 92, 'AGGRO', 'Veteran Roam']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS', short: 'EVOS', color: '#0284c7', season: 17, badge: 'S17 Playoff', style: 'BALANCED',
        roster: [['Luke', 'EXP', 87, 'OBJ', 'Veteran EXP'], ['Alberttt', 'JGL', 90, 'AGGRO', 'Jungler Star'], ['Pheww', 'MID', 91, 'OBJ', 'PH World Champ Mid'], ['Erlan', 'GOLD', 88, 'SCALE', 'Gold Carry'], ['Muezzaa', 'ROAM', 84, 'OBJ', 'Roam Support']]
    },
    {
        orgId: 'DEWA', teamName: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04', season: 17, badge: 'S17 Playoff', style: 'AGGRO',
        roster: [['QINN', 'EXP', 87, 'AGGRO', 'Impact EXP'], ['Dolynn', 'JGL', 83, 'AGGRO', 'Young Core'], ['Octa', 'MID', 84, 'SCALE', 'Mid Anchor'], ['Maybeee', 'GOLD', 86, 'SCALE', 'Consistent Gold'], ['Muezza', 'ROAM', 83, 'OBJ', 'Team Roamer']]
    },

    // === SEASON 18 (2026 — CURRENT OFFICIAL S18 ROSTERS!) ===
    {
        orgId: 'BTR', teamName: 'Bigetron by Vitality', short: 'BTR', color: '#dc2626', season: 18, badge: '🏆 S18 Back-to-Back Champ (M8)', style: 'OBJ',
        roster: [['Shogun', 'EXP', 96, 'AGGRO', 'S18 Finals MVP'], ['Nnael', 'JGL', 94, 'AGGRO', '2x Champion Core'], ['Moreno', 'MID', 94, 'SCALE', 'Captain Mid'], ['EMANN', 'GOLD', 94, 'SCALE', 'S18 Second Team'], ['Finn', 'ROAM', 92, 'OBJ', 'Championship Roam']]
    },
    {
        orgId: 'NAVI', teamName: 'Natus Vincere', short: 'NAVI', color: '#eab308', season: 18, badge: '🥈 S18 Runner-Up (M8)', style: 'AGGRO',
        roster: [['Karss', 'EXP', 90, 'OBJ', 'Veteran EXP'], ['Joshua', 'JGL', 93, 'AGGRO', 'S18 Rookie of Season'], ['Jiizee', 'MID', 89, 'OBJ', 'Playmaker Mid'], ['Zeonn', 'GOLD', 90, 'SCALE', 'Sharp Marksman'], ['Aprho', 'ROAM', 89, 'AGGRO', 'Clutch Roamer']]
    },
    {
        orgId: 'TLID', teamName: 'Team Liquid ID', short: 'TLID', color: '#2563eb', season: 18, badge: '🥉 S18 3rd Place', style: 'AGGRO',
        roster: [['Aran', 'EXP', 94, 'AGGRO', 'S18 First Team'], ['Kevin', 'JGL', 96, 'AGGRO', 'S18 MVP & Improved'], ['Drichel', 'MID', 90, 'OBJ', 'S17 Rookie Star'], ['Keven', 'GOLD', 88, 'SCALE', 'Rising Gold'], ['Lyoni', 'ROAM', 89, 'OBJ', 'Team of the Week']]
    },
    {
        orgId: 'AE', teamName: 'Alter Ego', short: 'AE', color: '#9333ea', season: 18, badge: 'S18 4th Place', style: 'SCALE',
        roster: [['Nino', 'EXP', 90, 'AGGRO', 'Captain EXP'], ['Yazukee', 'JGL', 88, 'AGGRO', 'Jungler Core'], ['Hijumee', 'MID', 89, 'SCALE', 'High Ground Mid'], ['Arfy', 'GOLD', 89, 'SCALE', 'Late Carry'], ['alekk', 'ROAM', 88, 'OBJ', 'Engage Roam']]
    },
    {
        orgId: 'ONIC', teamName: 'ONIC', short: 'ONIC', color: '#eab308', season: 18, badge: 'S18 Playoff', style: 'OBJ',
        roster: [['Lutpiii', 'EXP', 89, 'OBJ', 'Veteran EXP'], ['Kairi', 'JGL', 93, 'AGGRO', 'Elite Jungler'], ['S A N Z', 'MID', 92, 'OBJ', 'Mid General'], ['Kelra', 'GOLD', 93, 'AGGRO', 'Gold Standard'], ['Kiboy', 'ROAM', 90, 'AGGRO', 'Team of the Week']]
    },
    {
        orgId: 'EVOS', teamName: 'EVOS', short: 'EVOS', color: '#0284c7', season: 18, badge: 'S18 Playoff', style: 'BALANCED',
        roster: [['Rendyy', 'EXP', 87, 'OBJ', 'Team of the Week'], ['Alberttt', 'JGL', 90, 'AGGRO', 'Star Jungler'], ['Ryzaa', 'MID', 84, 'SCALE', 'Rising Mid'], ['Erlan', 'GOLD', 88, 'SCALE', 'Gold Anchor'], ['Muezzaa', 'ROAM', 85, 'OBJ', 'Roam Enabler']]
    },
    {
        orgId: 'DEWA', teamName: 'Dewa United Esports', short: 'DEWA', color: '#ca8a04', season: 18, badge: 'S18 7th Place', style: 'AGGRO',
        roster: [['QINN', 'EXP', 87, 'AGGRO', 'Team of the Week'], ['Hazle', 'JGL', 84, 'AGGRO', 'Fast Jungler'], ['Octa', 'MID', 83, 'SCALE', 'Mid Anchor'], ['Maybeee', 'GOLD', 85, 'SCALE', 'Gold Carry'], ['Itoshi Kesu', 'ROAM', 80, 'OBJ', 'Support Roam']]
    },
    {
        orgId: 'RRQ', teamName: 'RRQ Hoshi', short: 'RRQ', color: '#f59e0b', season: 18, badge: 'S18 8th Place', style: 'SCALE',
        roster: [['Lynchh', 'EXP', 81, 'OBJ', 'New Gen EXP'], ['Faviannn', 'JGL', 89, 'AGGRO', 'Former MVP Core'], ['Rinz', 'MID', 85, 'SCALE', 'Mage Anchor'], ['Sutsujin', 'GOLD', 84, 'SCALE', 'Role Swap Gold'], ['Idok', 'ROAM', 85, 'OBJ', 'Playmaker Roam']]
    },
    {
        orgId: 'GEEK', teamName: 'Geek Fam ID', short: 'GEEK', color: '#16a34a', season: 18, badge: 'S18 9th Place', style: 'BALANCED',
        roster: [['MarceL', 'EXP', 79, 'OBJ', 'Young EXP'], ['Maykids', 'JGL', 83, 'AGGRO', 'Playmaker Core'], ['A B O Y', 'MID', 84, 'SCALE', 'Veteran Mid'], ['KennzyySkie', 'GOLD', 81, 'SCALE', 'Gold Carry'], ['Frenzyy', 'ROAM', 78, 'OBJ', 'Budget Roam']]
    }
];

// Expand compact Liquipedia tuples into full searchable database
export const TEAM_SEASON_POOL: TeamSeason[] = RAW_TEAM_SEASONS.map((ts): TeamSeason => ({
    id: `${ts.orgId}_S${ts.season}`,
    orgId: ts.orgId,
    orgName: ts.teamName,
    orgShort: ts.short,
    color: ts.color,
    season: ts.season,
    era: ts.season <= 5 ? 'LEGACY' : 'MODERN',
    badge: ts.badge,
    style: ts.style,
    players: ts.roster.map(([ign, role, rating, style, trait]) => ({
        id: `${ts.orgId}_S${ts.season}_${canonicalPlayer(ign)}_${role}`,
        canon: canonicalPlayer(ign),
        name: `${ign} (S${ts.season})`,
        baseName: ign,
        role,
        orgId: ts.orgId,
        orgName: ts.teamName,
        orgShort: ts.short,
        orgColor: ts.color,
        season: ts.season,
        era: ts.season <= 5 ? 'LEGACY' : 'MODERN',
        rating,
        cost: Math.max(3, Math.min(10, Math.round((rating - 68) / 2.9))),
        style,
        trait
    }))
}));

// 10 Real-Life MPL ID Coaches (Verified on Liquipedia — 100% Transparent Perks!)
/**
 * Real MPL ID Season 18 (2026) head coaches + well-known coaches who start the
 * career as free agents. Sources: official S18 roster reveals (Aug 2026).
 * The first 9 entries are the actual S18 head coaches of the 9 franchises.
 */
export const COACHES: Coach[] = [
    // ===== Actual MPL ID S18 head coaches =====
    {
        id: 'c_kdot', name: 'Coach K Dot', team: 'Bigetron by Vitality (Juara S17)', tag: 'Champion Composure', perkId: 'PLAYOFF',
        desc_id: '+4.5 Power khusus di babak Playoff & Turnamen Internasional',
        desc_en: '+4.5 Team Power in Playoffs & International Championship',
        rep: 88, assistant: 'Her', isReal: true
    },
    {
        id: 'c_ynot', name: 'Coach YnoT', team: 'Natus Vincere S18', tag: 'Role Architect', perkId: 'FLEX',
        desc_id: 'Mengurangi penalti salah role dari -10 menjadi hanya -5',
        desc_en: 'Cuts Out-of-Role penalty in half (from -10 down to -5)',
        rep: 79, assistant: 'Jacklee', isReal: true
    },
    {
        id: 'c_honjaw', name: 'Coach Honjaw', team: 'Team Liquid ID S18', tag: 'Lane Diff', perkId: 'LANE_FOCUS',
        desc_id: 'Menggandakan bonus dari Draft Priority (Target Lane) sebesar +2.5',
        desc_en: 'Amplifies Draft Priority lane-advantage bonus by +2.5',
        rep: 82, assistant: 'Facehugger', isReal: true
    },
    {
        id: 'c_xepher', name: 'Coach Xepher', team: 'Alter Ego S16–S18', tag: 'Reverse Sweep', perkId: 'GAME3',
        desc_id: '+6.0 Power di Game Penentuan (Game 3 Bo3 / Game 5 Bo5 / Game 7 Bo7)',
        desc_en: '+6.0 Power in Decider Games (Game 3 / Game 5 / Game 7)',
        rep: 81, assistant: 'Styx', isReal: true
    },
    {
        id: 'c_cw', name: 'Coach CW', team: 'ONIC S18', tag: 'Momentum King', perkId: 'STREAK',
        desc_id: '+1.0 Power per Win Streak aktif (maks +4.5 Power)',
        desc_en: '+1.0 Power per active Win Streak (up to +4.5 Power)',
        rep: 80, assistant: 'Baloyskie', isReal: true
    },
    {
        id: 'c_aldo', name: 'Coach Aldo', team: 'EVOS S18', tag: 'Chemistry Guru', perkId: 'CHEM',
        desc_id: 'Meningkatkan bonus Chemistry sebesar 1.5x + bonus dasar +1.5',
        desc_en: 'Multiplies Team Chemistry bonus by 1.5x plus +1.5 flat synergy',
        rep: 74, assistant: 'Bravo', isReal: true
    },
    {
        id: 'c_right', name: 'Coach Right', team: 'Dewa United S16–S18', tag: 'Lord Tactician', perkId: 'OBJ_BOOST',
        desc_id: '+3.5 Power ekstra saat memakai Tactical Stance: Objective Control',
        desc_en: '+3.5 extra Power when using Objective Control tactical stance',
        rep: 76, assistant: 'Link', isReal: true
    },
    {
        id: 'c_adi', name: 'Coach Adi', team: 'RRQ Hoshi S18 (kembali)', tag: 'Aggro Master', perkId: 'AGGRO_BOOST',
        desc_id: '+3.5 Power ekstra saat memakai Tactical Stance: Early Snowball',
        desc_en: '+3.5 extra Power when using Early Snowball tactical stance',
        rep: 83, assistant: 'Caleb', isReal: true
    },
    {
        id: 'c_erpang', name: 'Coach Erpang', team: 'Geek Fam ID S18', tag: 'Moneyball Mentor', perkId: 'MONEYBALL',
        desc_id: '+1.3 Power untuk setiap starter dengan rating di bawah 86 (sangat kuat di Hard Mode)',
        desc_en: '+1.3 Power for every starter rated under 86 (huge value in Hard Mode)',
        rep: 70, assistant: 'Vivy', isReal: true
    },
    // ===== Well-known coaches without an MPL ID S18 head-coach job (free agents in-game) =====
    {
        id: 'c_yeb', name: 'Coach Yeb', team: 'ex-ONIC Dynasty', tag: 'Playoff Clutch', perkId: 'PLAYOFF',
        desc_id: '+4.5 Power khusus di babak Playoff & Turnamen Internasional',
        desc_en: '+4.5 Team Power in Playoffs & International Championship',
        rep: 86, isReal: true
    },
    {
        id: 'c_zeys', name: 'Coach Zeys', team: 'ex-EVOS M1 / S4 & S7', tag: 'Role Architect', perkId: 'FLEX',
        desc_id: 'Mengurangi penalti salah role dari -10 menjadi hanya -5',
        desc_en: 'Cuts Out-of-Role penalty in half (from -10 down to -5)',
        rep: 84, isReal: true
    },
    {
        id: 'c_khezcute', name: 'Coach Khezcute', team: 'ex-BTR / RRQ', tag: 'Lane Diff', perkId: 'LANE_FOCUS',
        desc_id: 'Menggandakan bonus dari Draft Priority (Target Lane) sebesar +2.5',
        desc_en: 'Amplifies Draft Priority lane-advantage bonus by +2.5',
        rep: 78, isReal: true
    },
    {
        id: 'c_james', name: 'Coach James', team: 'ex-RRQ Hoshi S5–S6', tag: 'Late Macro', perkId: 'SCALE_BOOST',
        desc_id: '+3.5 Power ekstra saat memakai Tactical Stance: Late Scaling',
        desc_en: '+3.5 extra Power when using Late Scaling tactical stance',
        rep: 77, isReal: true
    },
    {
        id: 'c_bam', name: 'Coach Bam', team: 'ex-Bigetron', tag: 'Momentum King', perkId: 'STREAK',
        desc_id: '+1.0 Power per Win Streak aktif (maks +4.5 Power)',
        desc_en: '+1.0 Power per active Win Streak (up to +4.5 Power)',
        rep: 75, isReal: true
    },
    {
        id: 'c_saint', name: 'Coach SaintDeLucaz', team: 'ex-Team Liquid ID', tag: 'Moneyball Mentor', perkId: 'MONEYBALL',
        desc_id: '+1.3 Power untuk setiap starter dengan rating di bawah 86 (sangat kuat di Hard Mode)',
        desc_en: '+1.3 Power for every starter rated under 86 (huge value in Hard Mode)',
        rep: 73, isReal: true
    },
    {
        id: 'c_nasiuduk', name: 'Coach NasiUduk', team: 'ex-Alter Ego S6', tag: 'Chemistry Guru', perkId: 'CHEM',
        desc_id: 'Meningkatkan bonus Chemistry sebesar 1.5x + bonus dasar +1.5',
        desc_en: 'Multiplies Team Chemistry bonus by 1.5x plus +1.5 flat synergy',
        rep: 72, isReal: true
    }
];

// Build the 8 Real S18 AI Rivals (the 8 S18 franchises the user is NOT replacing!)
export function buildRealS18Rivals(userOrgId: string): Team[] {
    const s18Teams = TEAM_SEASON_POOL.filter(ts => ts.season === 18);
    const rivals = s18Teams.filter(ts => ts.orgId !== userOrgId).slice(0, 8);
    return rivals.map(ts => {
        const roleRatings = {} as Record<Role, number>;
        let sum = 0;
        ts.players.forEach(p => {
            roleRatings[p.role] = p.rating;
            sum += p.rating;
        });
        // Slight chemistry realism bonus for actual S18 cohesion
        const avg = +(sum / 5 + 1.2).toFixed(1);
        return {
            id: ts.orgId,
            name: `${ts.orgName} (S18)`,
            short: ts.orgShort,
            color: ts.color,
            isUser: false,
            power: avg,
            style: ts.style,
            roleRatings,
            rosterNames: ts.players.map(p => `${p.role}:${p.baseName}`),
            wins: 0, losses: 0, gameW: 0, gameL: 0, streak: 0
        };
    });
}

// Real-Life Global Powerhouses for International Tournament (M-Series / MSC)
export const INTL_TEAMS: IntlTeamSeed[] = [
    { id: 'INT_TLPH', name: 'Team Liquid PH (PH)', short: 'TLPH', power: 94.5, style: 'OBJ' },
    { id: 'INT_ONPH', name: 'ONIC Philippines (PH)', short: 'ONPH', power: 93.8, style: 'AGGRO' },
    { id: 'INT_SRG', name: 'Selangor Red Giants (MY)', short: 'SRG', power: 92.8, style: 'BALANCED' },
    { id: 'INT_TS', name: 'Team Spirit (EECA)', short: 'TS', power: 91.2, style: 'SCALE' },
    { id: 'INT_RORA', name: 'Aurora Gaming (PH)', short: 'RORA', power: 92.0, style: 'OBJ' },
    { id: 'INT_FLCN', name: 'Team Falcons (PH/MENA)', short: 'FLCN', power: 91.5, style: 'AGGRO' }
];
