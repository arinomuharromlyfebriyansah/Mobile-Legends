import type { DurabilityLevel } from '../../engine/fitness';
import type { AttrKey, IndivFocusId, PersonalityTrait } from '../../types';

/** Player profile wording. Every line describes a rule the engine really applies; change both together. */

type Pair = [string, string];

/** What each attribute does, in the match and in the draft. */
export const ATTR_EFFECT: Record<AttrKey, Pair> = {
  mechanics: ['Menang duel, mendapat kill, dan tidak mudah tertangkap', 'Wins duels, lands kills and is hard to catch'],
  macro: ['Rotasi di pertengahan game serta perebutan Turtle dan Lord', 'Mid-game rotation and fights for Turtle and Lord'],
  teamfight: ['Kekuatan saat perang tim, terutama di akhir game', 'Strength in team fights, above all late on'],
  heroPool: ['Bonus saat draft dan aman memakai hero di luar andalannya', 'Draft bonus, and safe on heroes outside his favourites'],
  clutch: ['Ketenangan di akhir game dan game penentu', 'Composure late on and in deciding games'],
  consistency: ['Seberapa stabil permainannya dari game ke game', 'How steady he is from game to game']
};

export const ATTR_GOOD: Record<AttrKey, Pair> = {
  mechanics: ['Sering unggul duel dan mendapat kill', 'Often wins duels and lands kills'],
  macro: ['Rotasinya menguatkan tim di pertengahan game', 'His rotations lift the team in the mid game'],
  teamfight: ['Berbahaya saat perang tim di akhir game', 'Dangerous in late team fights'],
  heroPool: ['Pilihan heronya luas saat draft', 'Gives the draft many options'],
  clutch: ['Tenang di akhir game dan game penentu', 'Calm late on and in deciding games'],
  consistency: ['Permainannya stabil dari game ke game', 'Steady from game to game']
};

export const ATTR_BAD: Record<AttrKey, Pair> = {
  mechanics: ['Sering kalah duel dan mudah tertangkap', 'Loses duels and gets caught'],
  macro: ['Rotasinya lambat di pertengahan game', 'Slow to rotate in the mid game'],
  teamfight: ['Kurang berpengaruh saat perang tim di akhir game', 'Adds little to late team fights'],
  heroPool: ['Pilihan heronya sempit saat draft', 'Narrow hero pool in the draft'],
  clutch: ['Mudah goyah di akhir game dan game penentu', 'Shaky late on and in deciding games'],
  consistency: ['Permainannya naik turun dan rawan membuat kesalahan', 'Up and down, and prone to mistakes']
};

/** good: helps us; false: something to look out for. */
export const TRAIT_NOTES: Record<PersonalityTrait, { good: boolean; id: string; en: string }[]> = {
  PROFESSIONAL: [
    { good: true, id: 'Termasuk yang paling cepat berkembang berkat sikap latihannya', en: 'Among the fastest to develop thanks to his attitude in training' },
    { good: true, id: 'Kritik di media justru memotivasinya', en: 'Criticism in the media motivates him' },
    { good: true, id: 'Menerima kritik langsung, apalagi bila nadanya tegas', en: 'Accepts direct criticism, best in a firm tone' }
  ],
  LEADER: [
    { good: true, id: 'Obrolan motivasi yang berhasil ikut menaikkan chemistry tim', en: 'A good motivating talk with him lifts team chemistry too' },
    { good: true, id: 'Serius berlatih sehingga cepat berkembang', en: 'Trains seriously and develops quickly' },
    { good: true, id: 'Menerima kritik langsung dengan baik', en: 'Takes direct criticism well' }
  ],
  AMBITIOUS: [
    { good: true, id: 'Rajin berlatih sehingga cepat berkembang', en: 'Works hard and develops quickly' },
    { good: true, id: 'Kritik di media justru memotivasinya', en: 'Criticism in the media motivates him' },
    { good: false, id: 'Sulit dibujuk bertahan dengan alasan loyalitas', en: 'Appeals to loyalty rarely keep him' },
    { good: false, id: 'Obrolan yang berakhir buruk bisa membuatnya minta dijual', en: 'A talk that goes badly can make him ask to leave' }
  ],
  LOYAL: [
    { good: true, id: 'Hubungannya dengan pelatih sudah baik sejak awal', en: 'Starts on good terms with the coach' },
    { good: true, id: 'Lebih mudah dibujuk untuk bertahan', en: 'Easier to talk into staying' },
    { good: true, id: 'Terbuka terhadap pujian, motivasi, dan dukungan', en: 'Open to praise, motivation and reassurance' }
  ],
  SENSITIVE: [
    { good: true, id: 'Pujian dan nada tenang sangat membantunya', en: 'Praise and a calm tone help him a lot' },
    { good: false, id: 'Kritik di media menurunkan moralnya dua kali lipat', en: 'Criticism in the media hurts his morale twice as much' },
    { good: false, id: 'Nada keras hampir selalu berakhir buruk', en: 'A harsh tone nearly always goes wrong' }
  ],
  EASYGOING: [
    { good: true, id: 'Merespons baik nada yang tegas', en: 'Responds well to a firm tone' },
    { good: false, id: 'Perkembangannya lebih lambat karena kurang serius berlatih', en: 'Develops more slowly because he takes training lightly' },
    { good: false, id: 'Nasihat soal latihan kurang mempan untuknya', en: 'Advice about training rarely sinks in' }
  ],
  TEMPERAMENTAL: [
    { good: true, id: 'Merespons baik pujian dan nada yang tenang', en: 'Responds well to praise and a calm tone' },
    { good: false, id: 'Kritik di media menurunkan moralnya dua kali lipat', en: 'Criticism in the media hurts his morale twice as much' },
    { good: false, id: 'Obrolan yang berakhir buruk bisa membuatnya minta dijual', en: 'A talk that goes badly can make him ask to leave' },
    { good: false, id: 'Perkembangannya lebih lambat karena kurang disiplin', en: 'Develops more slowly for lack of discipline' }
  ],
  ARROGANT: [
    { good: true, id: 'Lebih menghargai nada tegas daripada nada tenang', en: 'Respects a firm tone more than a calm one' },
    { good: false, id: 'Perkembangannya termasuk paling lambat karena meremehkan latihan', en: 'Among the slowest to develop because he looks down on training' },
    { good: false, id: 'Kritik di media menurunkan moralnya dua kali lipat', en: 'Criticism in the media hurts his morale twice as much' },
    { good: false, id: 'Obrolan yang berakhir buruk bisa membuatnya minta dijual', en: 'A talk that goes badly can make him ask to leave' }
  ]
};

/** Personality under pressure, for the assistant's verdict (values in engine/pressure.ts). */
export const PRESSURE_TEXT = {
  behindGood: ['Bangkit saat tim tertinggal', 'Rises when the team is behind'] as Pair,
  behindBad: ['Permainannya menurun saat tim tertinggal', 'Drops when the team is behind'] as Pair,
  bigGood: ['Tampil lebih baik di playoff dan game penentu', 'Better in playoffs and deciding games'] as Pair,
  bigBad: ['Tertekan di playoff dan game penentu', 'Struggles in playoffs and deciding games'] as Pair
};

export const BODY_TEXT: Record<DurabilityLevel, Pair> = {
  FRAGILE: ['Rapuh', 'Fragile'],
  NORMAL: ['Normal', 'Normal'],
  TOUGH: ['Tangguh', 'Tough']
};

/** What each individual training focus changes. */
export const FOCUS_EFFECT: Record<IndivFocusId, Pair> = {
  NONE: ['Mengikuti arah sesi latihan tim.', 'Follows the direction of the team sessions.'],
  MECH: ['Mechanics tumbuh lebih banyak. Stamina berkurang 2 lebih banyak tiap sesi.', 'More growth in Mechanics. Costs 2 extra stamina per session.'],
  MACRO: ['Macro tumbuh lebih banyak daripada atribut lain.', 'More growth in Macro than elsewhere.'],
  TEAMFIGHT: ['Teamfight tumbuh lebih banyak daripada atribut lain.', 'More growth in Teamfight than elsewhere.'],
  OBJ: ['Macro dan Hero Pool tumbuh lebih banyak.', 'More growth in Macro and Hero Pool.'],
  RECOVERY: ['Stamina pulih 5 lebih banyak tiap sesi, tetapi perkembangan melambat 15%.', 'Recovers 5 more stamina per session but develops 15% slower.'],
  MENTAL: ['Clutch dan Consistency tumbuh lebih banyak, dan moralnya naik tiap sesi.', 'More growth in Clutch and Consistency, and morale rises each session.']
};
