import type { Nationality, Role } from '../../types';

/**
 * Real players outside the nine MPL ID first teams, as they stood when Season 18 opened (August 2026).
 * Club, role and nationality come from team announcements, id-mdl.com, MPL rosters and Liquipedia.
 * Ratings, potential and most ages are OUR estimates for the game, not published facts. Rules (AGENTS.md 35):
 * one person is one record, other names go into ALIASES; no women's teams; coaches and staff are not players.
 */

/** ign, role, age, OVR, potential */
export type RealRow = [string, Role, number, number, number];

/** MDL ID Season 14. Roles of Cosmic Frogs and Vesakha marked (est) were never published. */
export const MDL_ROSTERS: Record<string, RealRow[]> = {
  MDL_BTR: [
    ['Alliandzo', 'EXP', 19, 74, 86],
    ['Glenn', 'EXP', 18, 74, 91],
    ['Sanera', 'JGL', 19, 77, 91],
    ['Vanz', 'JGL', 19, 70, 82],
    ['Ebioway', 'MID', 18, 76, 90],
    ['Digimon Digi', 'GOLD', 19, 76, 90],
    ['Andy', 'ROAM', 20, 74, 84]
  ],
  MDL_NAVI: [
    ['Daviannn', 'EXP', 19, 73, 84],
    ['Renn', 'JGL', 19, 75, 87],
    ['SuperPinzz', 'MID', 20, 73, 83],
    ['Rizz', 'MID', 18, 69, 82],
    ['Kell', 'GOLD', 19, 73, 86],
    ['KAZEEmen', 'ROAM', 20, 72, 82]
  ],
  MDL_TLID: [
    ['Valderaa', 'EXP', 19, 72, 84],
    ['Woshipaul', 'JGL', 19, 73, 85],
    ['Yagaqtt', 'MID', 18, 72, 85],
    ['Kryos', 'GOLD', 18, 70, 85],
    ['Kinsevaa', 'GOLD', 19, 72, 84],
    ['Widy', 'ROAM', 20, 80, 87],
    ['Firza', 'ROAM', 19, 70, 80]
  ],
  MDL_AE: [
    ['Radoo', 'EXP', 19, 74, 86],
    ['Fawndeer', 'EXP', 20, 71, 82],
    ['Gebe', 'JGL', 21, 74, 81],
    ['Jubrettt', 'MID', 18, 74, 88],
    ['Garrtzy', 'GOLD', 19, 73, 85],
    ['Tgarzyy', 'GOLD', 19, 71, 84],
    ['Alvinn', 'ROAM', 19, 73, 84],
    ['Fatzyy', 'ROAM', 19, 68, 78]
  ],
  MDL_ONIC: [
    ['R1CKJ', 'EXP', 20, 72, 82],
    ['Frans', 'JGL', 19, 75, 87],
    ['xMagic', 'MID', 21, 75, 81],
    ['Kizuki', 'MID', 20, 72, 82],
    ['Fenzu', 'GOLD', 19, 73, 85],
    ['B E N Z', 'GOLD', 20, 72, 80],
    ['Virgi', 'ROAM', 19, 72, 83],
    ['Bociliboy', 'ROAM', 21, 70, 77]
  ],
  MDL_EVOS: [
    ['Fluffy', 'EXP', 23, 78, 80],
    ['Reyna', 'JGL', 20, 75, 83],
    ['Sense', 'JGL', 19, 72, 83],
    ['Daniel', 'MID', 19, 73, 84],
    ['Xzorr', 'GOLD', 21, 76, 83],
    ['Alevaa', 'ROAM', 21, 75, 81]
  ],
  MDL_DEWA: [
    ['Gwinskie', 'EXP', 19, 71, 83],
    ['Vlosee', 'JGL', 19, 72, 84],
    ['Reitsuu', 'MID', 19, 71, 82],
    ['Restlessss', 'GOLD', 19, 71, 83],
    ['Kymo', 'GOLD', 18, 68, 82],
    ['Shanee', 'ROAM', 19, 72, 82],
    ['Davil', 'ROAM', 18, 68, 80]
  ],
  MDL_RRQ: [
    ['Gentz', 'EXP', 20, 73, 82],
    ['Hanzzyd', 'EXP', 22, 70, 76],
    ['Zuneskie', 'JGL', 21, 74, 82],
    ['CHENN', 'JGL', 24, 73, 76],
    ['REXLONA', 'MID', 25, 76, 77],
    ['ToYy', 'GOLD', 20, 79, 86],
    ['Danielsa', 'ROAM', 21, 71, 79]
  ],
  MDL_GEEK: [
    ['Bryann', 'EXP', 19, 70, 82],
    ['KingBryan', 'EXP', 23, 74, 77],
    ['Lionel', 'JGL', 19, 71, 83],
    ['Zyles', 'MID', 19, 71, 83],
    ['Shevv', 'GOLD', 19, 71, 82],
    ['Frenzyy', 'ROAM', 19, 73, 83],
    ['Yanboy', 'ROAM', 19, 69, 80]
  ],
  MDL_KGD: [
    ['Ghizaoo', 'EXP', 21, 74, 81],
    ['AS', 'EXP', 19, 69, 79],
    ['Nanjet', 'JGL', 21, 75, 82],
    ['Gangrimm', 'MID', 20, 74, 83],
    ['MingFei', 'GOLD', 19, 73, 84],
    ['Bosskiddzy', 'ROAM', 20, 72, 81]
  ],
  MDL_IXN: [
    ['Ikooo', 'EXP', 20, 70, 80],
    ['Hansviana', 'JGL', 19, 70, 81],
    ['Jenkminaire', 'MID', 21, 70, 78],
    ['Nitsugaaa', 'MID', 19, 68, 80],
    ['Zwhywhy', 'GOLD', 19, 70, 82],
    ['Uzivert', 'ROAM', 20, 69, 79]
  ],
  MDL_VLT: [
    ['Zixe', 'EXP', 21, 75, 81],
    ['Heist', 'EXP', 19, 70, 80],
    ['Pierre', 'JGL', 19, 75, 86],
    ['Vinsy', 'JGL', 19, 70, 81],
    ['Nicolenicole', 'MID', 20, 74, 83],
    ['Inaya', 'GOLD', 21, 75, 82],
    ['ParhanZ', 'ROAM', 20, 74, 82]
  ],
  MDL_SHW: [
    ['Yummy', 'EXP', 24, 73, 75],
    ['Ryeel', 'EXP', 19, 68, 78],
    ['Ciell', 'JGL', 19, 70, 81],
    ['Soleh', 'MID', 19, 69, 79],
    ['Norea', 'GOLD', 19, 70, 81],
    ['Nil', 'ROAM', 19, 68, 78]
  ],
  MDL_CFG: [
    ['Adoyzz', 'EXP', 21, 73, 80],
    ['NinjaBIB', 'EXP', 20, 68, 76], // est
    ['LevKun', 'JGL', 20, 75, 86],
    ['ARkan', 'JGL', 19, 69, 80], // est
    ['Lamelo', 'MID', 19, 72, 82], // est
    ['Nocturn', 'GOLD', 19, 71, 82], // est
    ['MauL', 'GOLD', 20, 69, 78], // est
    ['DrianLex', 'ROAM', 20, 71, 80] // est
  ],
  MDL_VSK: [
    ['Hornet', 'EXP', 20, 70, 79], // est
    ['Hirai', 'JGL', 21, 73, 80], // est
    ['Ditzz', 'MID', 19, 70, 81], // est
    ['Soraaqt', 'GOLD', 19, 70, 82], // est
    ['Enyx', 'GOLD', 19, 68, 79], // est
    ['Nelsennn', 'ROAM', 19, 69, 79] // est
  ]
};

/**
 * Former MPL and MDL players who are on no Season 18 roster we could find. For the game they are free agents;
 * that does not mean they are officially without a team.
 */
export const REAL_FREE_AGENTS: RealRow[] = [
  // EXP
  ['Dyrennn', 'EXP', 21, 79, 84],
  ['Luke', 'EXP', 23, 80, 82],
  ['Gobs', 'EXP', 22, 75, 79],
  ['Xorizo', 'EXP', 24, 76, 78],
  ['Superdann', 'EXP', 20, 76, 83],
  ['Aredlavv', 'EXP', 20, 73, 81],
  ['Kimura', 'EXP', 22, 72, 76],
  ['Saykots', 'EXP', 25, 71, 71],
  ['Renbo', 'EXP', 26, 73, 73],
  // JGL
  ['Vincentt', 'JGL', 22, 77, 81],
  ['Anavel', 'JGL', 21, 79, 84],
  ['Gugun', 'JGL', 22, 78, 81],
  ['Aether', 'JGL', 21, 78, 84],
  ['Ryotaa', 'JGL', 22, 74, 78],
  ['Tazz', 'JGL', 22, 78, 81],
  ['High', 'JGL', 24, 73, 74],
  ['Ferxiic', 'JGL', 24, 76, 76],
  // MID
  ['Hizkia', 'MID', 20, 74, 82],
  ['Ritchi', 'MID', 21, 73, 78],
  ['uK1r', 'MID', 21, 74, 80],
  ['Cr1te', 'MID', 23, 75, 77],
  ['Depezett', 'MID', 21, 72, 77],
  ['RoundeL', 'MID', 22, 73, 77],
  ['Celiboy', 'MID', 25, 77, 77],
  ['Udil', 'MID', 26, 76, 76],
  // GOLD
  ['Skylar', 'GOLD', 23, 83, 85],
  ['Caderaa', 'GOLD', 23, 78, 80],
  ['Mas4Ko', 'GOLD', 22, 75, 79],
  ['Branz', 'GOLD', 25, 78, 78],
  ['Xyve', 'GOLD', 21, 74, 81],
  ['Kabuki', 'GOLD', 21, 76, 80],
  ['AeronnShikii', 'GOLD', 22, 79, 82],
  ['Matt', 'GOLD', 22, 74, 78],
  ['Watt', 'GOLD', 26, 74, 74],
  ['Azuraa', 'GOLD', 21, 71, 77],
  ['Douma', 'GOLD', 21, 72, 78],
  ['Haiz', 'GOLD', 22, 74, 78],
  ['Saken', 'GOLD', 24, 73, 73],
  // ROAM
  ['Kyy', 'ROAM', 25, 79, 80],
  ['Asune', 'ROAM', 20, 73, 80],
  ['Audycs', 'ROAM', 23, 73, 75],
  ['Panser', 'ROAM', 24, 73, 74],
  ['DreamS', 'ROAM', 22, 75, 78],
  ['Owennn', 'ROAM', 21, 73, 78],
  ['Magma', 'ROAM', 21, 71, 77]
];

/** The same for players from the Philippines. */
export const FOREIGN_FREE_AGENTS: [Nationality, ...RealRow][] = [
  ['PH', 'Pheww', 'MID', 25, 82, 83],
  ['PH', 'Edward', 'EXP', 23, 80, 81],
  ['PH', 'Kielvj', 'JGL', 23, 80, 81],
  ['PH', 'MPtheKing', 'JGL', 24, 78, 78],
  ['PH', 'Sensui', 'JGL', 22, 79, 81],
  ['PH', 'Owl', 'ROAM', 24, 78, 79],
  ['PH', 'Ch4knu', 'ROAM', 25, 78, 78]
];

/** Clubs abroad. Indonesians who play there keep their nationality. */
export const ABROAD: { name: string; short: string; nat: 'PH' | 'MY'; players: [...RealRow, Nationality?][] }[] = [
  {
    name: 'Team Liquid PH',
    short: 'TLPH',
    nat: 'PH',
    players: [
      ['Sanford', 'EXP', 21, 89, 91],
      ['KarlTzy', 'JGL', 22, 90, 91],
      ['Sanji', 'MID', 23, 87, 88],
      ['Teddyqt', 'GOLD', 21, 85, 88],
      ['Jaypee', 'ROAM', 23, 89, 91],
      ['Daiki', 'GOLD', 20, 76, 84]
    ]
  },
  {
    name: 'Team Falcons PH',
    short: 'FLCN',
    nat: 'PH',
    players: [
      ['Flap', 'EXP', 24, 86, 87],
      ['Kyle', 'JGL', 20, 87, 91],
      ['Hadji', 'MID', 25, 85, 85],
      ['Super Marco', 'GOLD', 22, 88, 89],
      ['Owgwen', 'ROAM', 22, 87, 88],
      ['Ferdz', 'EXP', 21, 78, 83]
    ]
  },
  {
    name: 'ONIC Philippines',
    short: 'ONPH',
    nat: 'PH',
    players: [
      ['Kirk', 'EXP', 21, 85, 88],
      ['K1NGKONG', 'JGL', 21, 86, 89],
      ['Super Frince', 'MID', 21, 87, 89],
      ['Savero', 'GOLD', 20, 82, 89, 'ID'],
      ['Super Yoshi', 'ROAM', 21, 83, 86],
      ['Dann', 'EXP', 19, 75, 84],
      ['Brusko', 'ROAM', 22, 80, 82]
    ]
  },
  {
    name: 'Omega Esports',
    short: 'OMG',
    nat: 'PH',
    players: [
      ['Louis', 'EXP', 20, 81, 86],
      ['Raizen', 'JGL', 20, 81, 87],
      ['Minguin', 'MID', 21, 80, 84],
      ['Cull', 'GOLD', 20, 80, 86],
      ['Perkziva', 'ROAM', 21, 82, 85],
      ['Peuder', 'EXP', 20, 76, 82]
    ]
  },
  {
    name: 'Aurora Gaming PH',
    short: 'RORA',
    nat: 'PH',
    players: [
      ['Nathzz', 'EXP', 21, 86, 89],
      ['Koyl', 'JGL', 20, 85, 90],
      ['Yue', 'MID', 21, 87, 90],
      ['Domeng', 'GOLD', 20, 91, 95],
      ['Light', 'ROAM', 22, 88, 90],
      ['Yecs', 'EXP', 20, 79, 85]
    ]
  },
  {
    name: 'Twisted Minds PH',
    short: 'TWPH',
    nat: 'PH',
    players: [
      ['Lansu', 'EXP', 20, 81, 87],
      ['Sensu1', 'JGL', 20, 80, 86],
      ['Sionnn', 'MID', 21, 81, 85],
      ['Kurtt', 'MID', 20, 75, 82],
      ['Bennyqt', 'GOLD', 24, 86, 87],
      ['Tracy', 'ROAM', 20, 80, 86]
    ]
  },
  {
    name: 'AP.Bren',
    short: 'APBR',
    nat: 'PH',
    players: [
      ['JMPINKMAN', 'EXP', 20, 79, 84],
      ['Jamespangks', 'JGL', 20, 80, 86],
      ['LanceCy', 'MID', 21, 80, 84],
      ['Shizou', 'GOLD', 21, 81, 84],
      ['Escalera', 'ROAM', 23, 80, 82],
      ['Allen', 'EXP', 19, 74, 82]
    ]
  },
  {
    name: 'TNC Pro Team',
    short: 'TNC',
    nat: 'PH',
    players: [
      ['Ryota', 'EXP', 20, 81, 86],
      ['Zaida', 'JGL', 22, 82, 84],
      ['Vin', 'MID', 20, 80, 85],
      ['Jowm', 'GOLD', 21, 82, 86],
      ['Zehn', 'ROAM', 20, 80, 85],
      ['Yeyeniya', 'MID', 20, 75, 81]
    ]
  },
  {
    name: 'Selangor Red Giants',
    short: 'SRG',
    nat: 'MY',
    players: [
      ['Kramm', 'EXP', 22, 88, 90, 'PH'],
      ['Sekys', 'JGL', 20, 86, 91],
      ['Unii', 'JGL', 20, 76, 82],
      ['Stormie', 'MID', 21, 85, 89],
      ['Innocent', 'GOLD', 21, 86, 90, 'PH'],
      ['Yums', 'ROAM', 23, 85, 86]
    ]
  },
  {
    name: 'Team Vamos',
    short: 'VMS',
    nat: 'MY',
    players: [
      ['Sepat', 'EXP', 22, 78, 81],
      ['Zeno', 'EXP', 20, 75, 81],
      ['Error 404', 'JGL', 20, 85, 90],
      ['EyyMal', 'JGL', 20, 76, 82],
      ['Claw Kun', 'MID', 22, 78, 81, 'ID'],
      ['Natco', 'GOLD', 21, 78, 83, 'ID'],
      ['Zqeef', 'ROAM', 22, 78, 81]
    ]
  },
  {
    name: 'RRQ Tora',
    short: 'TORA',
    nat: 'MY',
    players: [
      ['LehTzy', 'EXP', 21, 78, 82],
      ['Super Kenn', 'JGL', 22, 81, 84, 'ID'],
      ['Yehezkiel', 'MID', 20, 80, 86, 'ID'],
      ['AJ', 'MID', 21, 76, 80],
      ['Izzshiki', 'GOLD', 20, 77, 82],
      ['Loleal', 'GOLD', 20, 75, 80],
      ['Addboy', 'ROAM', 22, 78, 81]
    ]
  },
  {
    name: 'Bigetron MY by Vitality',
    short: 'BTRM',
    nat: 'MY',
    players: [
      ['Jeymz', 'EXP', 23, 80, 81, 'PH'],
      ['Chibii', 'JGL', 21, 78, 82],
      ['Zieyy', 'MID', 20, 77, 82],
      ['CikuGais', 'GOLD', 24, 77, 78],
      ['Amzziq', 'GOLD', 20, 75, 81],
      ['GRboy', 'ROAM', 21, 77, 81]
    ]
  },
  {
    name: 'Team Flash MY',
    short: 'FLMY',
    nat: 'MY',
    players: [
      ['3Mar', 'EXP', 21, 80, 83, 'PH'],
      ['Garyy', 'JGL', 22, 78, 80],
      ['Vanix', 'GOLD', 22, 78, 80],
      ['Xorn', 'ROAM', 22, 77, 79],
      ['Osker', 'ROAM', 21, 74, 78]
    ]
  },
  {
    name: 'Invictus Gaming MY',
    short: 'IGMY',
    nat: 'MY',
    players: [
      ['Ye3', 'EXP', 21, 77, 81],
      ['Rezza', 'EXP', 21, 75, 79],
      ['Lunnn', 'JGL', 20, 77, 83],
      ['Treacky', 'MID', 22, 77, 80, 'ID'],
      ['Swaylow', 'MID', 22, 77, 81, 'ID'],
      ['Rokji', 'GOLD', 20, 76, 81],
      ['Atannn', 'ROAM', 20, 75, 80]
    ]
  },
  {
    name: 'Team Rey MY',
    short: 'REY',
    nat: 'MY',
    players: [
      ['Smooth', 'EXP', 23, 78, 80],
      ['JWen', 'EXP', 20, 74, 80],
      ['Dolynn', 'JGL', 20, 75, 83, 'ID'],
      ['Kyym', 'MID', 21, 77, 81],
      ['Cliveee', 'GOLD', 20, 76, 82, 'ID'],
      ['NovaXcobar', 'ROAM', 21, 76, 80]
    ]
  }
];

/**
 * Other names of the same person: a real name used as nickname in Season 18, an older ID or another spelling.
 * Nobody may get a second record under one of these (scripts/database-check.mts).
 */
export const ALIASES: Record<string, string[]> = {
  Yazukee: ['Affan'],
  Hijumee: ['Dalvin', 'Hijume'],
  Arfy: ['Dingarai'],
  alekk: ['Alexander'],
  Cyruz: ['Halim'],
  Ivann: ['VaanStrong'],
  Rinz: ['Hajirin'],
  Sutsujin: ['Arthur'],
  Idok: ['Said'],
  Lynchh: ['RRQ Joshua', 'Lynch'],
  Kuroky: ['Habil'],
  Vell: ['Veldora'],
  Gentz: ['Genzyy'],
  Zuneskie: ['Zunesh'],
  Yehezkiel: ['Syn', 'Syndrome'],
  Morenoo: ['Moreno'],
  Joshua: ['Joshuaa'],
  Muezzaa: ['Muezza'],
  Kevin: ['Kevinn'],
  SamueL: ['SsamueL'],
  Kizuki: ['Kzuki'],
  Luke: ['Super Luke'],
  Superdann: ['Dan'],
  'Claw Kun': ['Clawkun'],
  Ryotaa: ['Ryyo'],
  'Super Kenn': ['Kenn'],
  Sekys: ['Sekysss'],
  Tracy: ['Tracyy'],
  Teddyqt: ['Teddy'],
  SuperPinzz: ['Pinzz'],
  Valderaa: ['Valdera'],
  Firza: ['Firzaaa'],
  Yagaqtt: ['Yagaqt'],
  Gebe: ['Gebee'],
  Virgi: ['Virgiii'],
  Xzorr: ['Xzor'],
  Tazz: ['Tazz DD'],
  Gugun: ['King Gugun'],
  Haiz: ['Haizz'],
  Ghizaoo: ['Ghizao'],
  Clayyy: ['Clay'],
  KennzyySkie: ['Kennzyy'],
  NinjaBIB: ['Raidbib'],
  DrianLex: ['Driannqt']
};

/** Look alike, but are different people: the first five checked by the owner of the game, the others play in different countries. */
export const NOT_THE_SAME: [string, string][] = [
  ['Garrtzy', 'Tgarzyy'],
  ['KingBryan', 'Bryann'],
  ['Anaver', 'Anavel'],
  ['Hizkia', 'Yehezkiel'],
  ['Kevin', 'Keven'],
  ['Superdann', 'Dann'],
  ['Ryotaa', 'Ryota']
];

/** Players of women's teams, coaches and staff who appear in roster lists. They must never get a player record. */
export const NOT_PLAYERS = [
  // Women's teams: ONIC Pertiwi, Falcons Vega, Team Nemesis
  'Akame', 'Navillera', 'Muthh', 'Carista', 'Shine', 'Cipikyut', 'Y1PPY', 'Yrvee', 'Namira', 'Livi', 'Pou', 'Xev', 'Lipii', 'Remundo', 'Luckyboi', 'Fantasea', 'Gicel', 'Laura', 'Ellatzy', 'Yoru', 'Amoree', 'Meylane', 'Funi', 'Vanilla', 'Luci',
  // Coaches and staff
  'DevKoch', 'Vanss', 'Bulat', 'Rave', 'Dom', 'Rubenhood', 'Theonael', 'Paddington', 'Baloyskie', 'Rekt', 'Barbosa', 'Naitomea', 'SamoHt', 'K Dot', 'Xepher', 'Styx', 'Honjaw', 'Facehugger', 'YnoT', 'Jacklee'
];
