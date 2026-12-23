import type {
  GameplanOption,
  IndivFocusDef,
  IndivTalkDef,
  PlanCategory,
  ShoutDef,
  TalkCategory,
  TalkDef,
  TrainSessionDef,
  TrainSessionId,
  TrainTemplateDef,
  TrainTemplateId
} from '../types';
import { L } from '../core/i18n';

export const GAMEPLAN_OPTS: Record<PlanCategory, GameplanOption[]> = {
  early: [
    { id: 'INVADE', icon: '🗡️', idName: 'Invade Jungle', enName: 'Jungle Invade', idDesc: 'Rusuh buff lawan sejak lv 1 (kuat vs Freeze, risiko tinggi)', enDesc: 'Invade enemy buffs lv 1 (beats Freeze, high risk)', beats: 'FREEZE' },
    { id: 'GANK', icon: '🎯', idName: 'Rotasi Gank Lane', enName: 'Lane Gank Rotation', idDesc: 'Camp Focus Lane bareng Roam & Mid (kuat vs Plates)', enDesc: 'Camp Focus Lane with Roam & Mid (beats Plates)', beats: 'PLATES' },
    { id: 'FREEZE', icon: '🧊', idName: 'Safe Farm & Freeze', enName: 'Safe Farm & Freeze', idDesc: 'Jaga carry & freeze minion aman (kuat vs Gank)', enDesc: 'Protect carry & freeze waves (beats Gank)', beats: 'GANK' },
    { id: 'PLATES', icon: '🏰', idName: 'Tekan Turret Plate', enName: 'Turret Plate Push', idDesc: 'Prio lane & curi gold shield turret (kuat vs Invade)', enDesc: 'Lane prio & farm turret plates (beats Invade)', beats: 'INVADE' }
  ],
  mid: [
    { id: 'GROUP', icon: '⚔️', idName: '5-Man Snowball', enName: '5-Man Teamfight', idDesc: 'Kumpul 5 orang hancurkan inner turret (kuat vs Split)', enDesc: 'Group 5-man & dive inner turrets (beats Split)', beats: 'SPLIT' },
    { id: 'PICK', icon: '🌿', idName: 'Bush Trap & Pick-off', enName: 'Bush Pick-off', idDesc: 'Culik core lawan di semak rotasi (kuat vs Group)', enDesc: 'Ambush enemy carries in rotation bushes (beats Group)', beats: 'GROUP' },
    { id: 'SPLIT', icon: '🔀', idName: '1-3-1 Split Push', enName: '1-3-1 Split Push', idDesc: 'Tekan 3 lane serentak, pecah fokus lawan (kuat vs Tempo)', enDesc: 'Pressure all 3 lanes simultaneously (beats Tempo)', beats: 'TEMPO' },
    { id: 'TEMPO', icon: '⚡', idName: 'Fast Rotate & Vision', enName: 'Vision & Tempo', idDesc: 'Kuasai vision sungai & curi jungle (kuat vs Pick-off)', enDesc: 'Dominate river vision & steal camps (beats Pick-off)', beats: 'PICK' }
  ],
  late: [
    { id: 'FRONT', icon: '🛡️', idName: 'Front-to-Back War', enName: 'Front-to-Back', idDesc: 'Lindungi Goldlaner, war 5v5 terstruktur (kuat vs Pick)', enDesc: 'Protect Goldlaner in structured 5v5 (beats Pick)', beats: 'PICK' },
    { id: 'PICK', icon: '🥷', idName: 'Late Assassin Hunt', enName: 'Late Pick-off', idDesc: 'Incar Marksman/Mage lawan sebelum war (kuat vs Highground)', enDesc: 'Delete enemy carry before fights (beats Highground)', beats: 'HIGHGROUND' },
    { id: 'SPLIT', icon: '🏃', idName: 'Split Push / Backdoor', enName: 'Split / Backdoor', idDesc: 'Paksa lawan recall, cari celah Base (kuat vs Front-to-Back)', enDesc: 'Force recalls & threaten backdoor (beats Front)', beats: 'FRONT' },
    { id: 'HIGHGROUND', icon: '🏯', idName: 'High Ground Defense', enName: 'High Ground Def', idDesc: 'Tahan base & counter-engage mematikan (kuat vs Split)', enDesc: 'Hold base & lethal counter-engage (beats Split)', beats: 'SPLIT' }
  ],
  turtle: [
    { id: 'CONTEST', icon: '💥', idName: 'Full 5-Man Contest', enName: 'Full Contest', idDesc: 'Komit penuh 5 orang berebut pit Turtle', enDesc: 'Commit all 5 players to contest Turtle pit' },
    { id: 'DANCE', icon: '💃', idName: 'Turtle Dance (Zoning & Bait)', enName: 'Turtle Dance (Bait)', idDesc: 'Roam/EXP zoning, tarik reset HP Turtle, pancing lawan blunder!', enDesc: 'Zone river, reset Turtle HP & bait enemy overcommit!' },
    { id: 'TRADE', icon: '🔄', idName: 'Cross-Map Trade', enName: 'Cross-Map Trade', idDesc: 'Lepas Turtle, tukar dengan Turret Plate & Gold lane seberang', enDesc: 'Concede Turtle for guaranteed opposite turret & gold' },
    { id: 'STEAL', icon: '🎯', idName: 'Poke & Retri Steal', enName: 'Poke & Retri Steal', idDesc: 'Minim risiko wipeout, incar steal Retribution Jungler', enDesc: 'Low wipeout risk, fish for Jungler Retri steal' }
  ],
  lord: [
    { id: 'DANCE', icon: '🐉', idName: 'Lord Dance (Reset & Bait)', enName: 'Lord Dance (Bait)', idDesc: 'Hit Lord → tarik reset saat lawan datang → ambush bush & ambil bersih!', enDesc: 'Hit Lord → reset on approach → bush ambush & clean secure!' },
    { id: 'BURST', icon: '⚡', idName: 'Fast Burst & Retri', enName: 'Fast Burst Lord', idDesc: 'Hancurkan Lord secepat kilat & adu Retribution Jungler', enDesc: 'Melt Lord fast & force Retribution duel' },
    { id: 'SPLIT', icon: '🌊', idName: 'Wave Setup + Lord', enName: '3-Lane Wave Setup', idDesc: 'Dorong 3 lane minion dulu biar lawan sibuk clear, lalu ambil Lord', enDesc: 'Push all 3 waves first to pin enemy, then secure Lord' },
    { id: 'CONTEST_TF', icon: '⚔️', idName: 'Force Teamfight Dulu', enName: 'Force Fight First', idDesc: 'Jangan hit Lord — paksa war 5v5 sungai dulu baru eksekusi Lord', enDesc: 'Skip Lord hit — force 5v5 river fight before securing' },
    { id: 'STEAL', icon: '🛡️', idName: 'High Ground & Steal', enName: 'Defend & Steal', idDesc: 'Jaga Base aman sambil kirim Jungler cari momen Retri Steal', enDesc: 'Guard Base while Jungler hunts for miracle steal' }
  ]
};

export function optLabel(cat: PlanCategory, id: string): string {
  const o = GAMEPLAN_OPTS[cat].find((x) => x.id === id);
  return o ? `${o.icon} ${L(o.idName, o.enName)}` : id;
}

export const SHOUTS: ShoutDef[] = [
  { id: 'FOCUS_OBJ', icon: '🐉', idName: 'Fokus Objektif & Pit!', enName: 'Focus Objectives!', idDesc: '+Obj & Retri selama 3 menit (bagus jelang Turtle/Lord)', enDesc: '+Obj & Retri for 3 mins (best before Turtle/Lord)', dur: 180, eff: { obj: 3.4, power: 0.6 } },
  { id: 'CALM', icon: '🧊', idName: 'Tenangkan Tempo / Reset!', enName: 'Calm Down & Reset!', idDesc: 'Redam tilt, +Defense & +Morale saat tertekan', enDesc: 'Calm tilt, +Defense & +Morale under pressure', dur: 180, eff: { def: 2.8, power: 1.0, morale: 4 } },
  { id: 'ALL_IN', icon: '🔥', idName: 'Gas Pol! All-In Fight!', enName: 'Push Forward! All-In!', idDesc: '+Power & Kill pressure besar (kuras stamina ekstra)', enDesc: 'Big +Power & kill pressure (drains extra stamina)', dur: 150, eff: { aggro: 3.2, power: 2.2, stamCost: 3 } },
  { id: 'PRAISE', icon: '👏', idName: 'Mantap! Pertahankan!', enName: 'Praise & Keep It Up!', idDesc: 'Boost konsistensi & morale jika sedang unggul', enDesc: 'Boosts consistency & morale when leading', dur: 180, eff: { leadOnly: true, power: 2.0, morale: 5 } },
  { id: 'DEMAND', icon: '💢', idName: 'Bangun! Tuntut Lebih!', enName: 'Demand More!', idDesc: 'Suntikan kebangkitan jika sedang tertinggal', enDesc: 'Wake-up surge when trailing behind', dur: 165, eff: { behindOnly: true, power: 2.8, morale: 5 } }
];

export const PRE_TALKS: TalkDef[] = [
  { id: 'CONFIDENT', icon: '🤝', idName: 'Percaya Diri & Tenang', enName: 'Calm & Confident', idQuote: '"Saya percaya penuh kualitas kalian. Jalankan gameplan kita dengan rapi."', enQuote: '"I believe in your quality. Execute our gameplan cleanly."', buff: { power: 1.0, early: 0.5, mid: 0.8, late: 0.8, obj: 0.5 }, mBase: 6 },
  { id: 'FIRE_UP', icon: '🔥', idName: 'Bakar Semangat (Agresif)', enName: 'Fire Them Up', idQuote: '"Dominasi dari menit pertama! Jangan beri mereka napas di early game!"', enQuote: '"Dominate from minute one! Give them no breathing room!"', buff: { power: 0.8, early: 2.6, mid: 0.8, late: -0.4, obj: 0.4 }, mBase: 8, riskyLowMorale: true },
  { id: 'NO_PRESSURE', icon: '🕊️', idName: 'Main Lepas Tanpa Beban', enName: 'No Pressure', idQuote: '"Tidak ada tekanan hari ini — nikmati panggung dan tunjukkan mekanik terbaik!"', enQuote: '"Zero pressure today — enjoy the stage and show your best mechanics!"', buff: { power: 0.9, early: 0.4, mid: 1.0, late: 1.4, obj: 0.6 }, mBase: 7, bestUnderdog: true },
  { id: 'DEMAND_WIN', icon: '👑', idName: 'Tuntut Kemenangan Mutlak', enName: 'Demand Victory', idQuote: '"Kita di sini untuk 16-0 dan gelar juara. Saya menuntut 2-0 bersih!"', enQuote: '"We are here for 16-0 and the trophy. I expect a clean win!"', buff: { power: 1.8, early: 1.2, mid: 1.2, late: 0.6, obj: 0.8 }, mBase: 5, bestFavorite: true },
  { id: 'OBJ_DISC', icon: '🐉', idName: 'Disiplin Makro & Lord Dance', enName: 'Objective Discipline', idQuote: '"Jangan tergiur kill egois. Menangkan Turtle & Lord Dance, base akan jatuh sendiri!"', enQuote: '"Forget ego kills. Win Turtle & Lord Dance and their base will fall!"', buff: { power: 0.7, early: 0.2, mid: 1.0, late: 1.2, obj: 3.0 }, mBase: 5 }
];

export const INTER_TALKS: Record<TalkCategory, TalkDef[]> = {
  LEADING: [
    { id: 'FINISH_IT', icon: '🎯', idName: 'Jangan Lengah! Kunci Seri', enName: "Don't Get Complacent!", idQuote: '"Game barusan bagus, tapi seri belum selesai. Jangan kasih mereka celah comeback!"', enQuote: '"Good game, but the series is not over. Give them zero comeback window!"', buff: { power: 1.3, early: 1.4, mid: 1.0, late: 0.8, obj: 1.0 }, mBase: 5 },
    { id: 'PRAISE_KEEP', icon: '🌟', idName: 'Puji & Pertahankan Ritme', enName: 'Praise Performance', idQuote: '"Chemistry dan eksekusi luar biasa! Pertahankan energi ini di game berikutnya!"', enQuote: '"Amazing chemistry and execution! Keep this exact rhythm going!"', buff: { power: 1.2, early: 0.8, mid: 1.4, late: 1.0, obj: 0.8 }, mBase: 9 },
    { id: 'STAY_CALM', icon: '🧠', idName: 'Antisipasi Adaptasi Lawan', enName: 'Prepare for Counter', idQuote: '"Mereka pasti ubah strategi sekarang. Tetap tenang, baca rotasi & jaga Lord pit."', enQuote: '"They will adapt now. Stay composed, read rotations & guard Lord pit."', buff: { power: 1.0, early: 0.4, mid: 1.2, late: 1.5, obj: 2.2 }, mBase: 6 }
  ],
  TRAILING: [
    { id: 'HAIRDRYER', icon: '🔥', idName: 'Hairdryer Treatment (Tegur Keras!)', enName: 'Hairdryer Treatment!', idQuote: '"Performa tadi jauh di bawah standar kita! Bangun sekarang dan balas di game ini!"', enQuote: '"That performance was miles below our standard! Wake up and strike back!"', buff: { power: 2.2, early: 2.4, mid: 1.2, late: 0.5, obj: 0.8 }, mBase: 7, riskyLowMorale: true },
    { id: 'BELIEVE_RS', icon: '💙', idName: 'Tenangkan & Reverse Sweep', enName: 'Believe in Reverse Sweep', idQuote: '"Lupakan game barusan. Kita tim yang lebih kuat — tarik napas, kita balikkan seri ini!"', enQuote: '"Forget that game. We are the stronger squad — breathe and turn this around!"', buff: { power: 1.4, early: 0.8, mid: 1.4, late: 1.6, obj: 1.2 }, mBase: 11 },
    { id: 'TACTICAL_RESET', icon: '📋', idName: 'Evaluasi Dingin & Counter', enName: 'Cold Tactical Reset', idQuote: '"Kita sudah melihat seluruh pola mereka. Ikuti penyesuaian strategi baru ini!"', enQuote: '"We have seen their whole hand. Follow these tactical adjustments to perfection!"', buff: { power: 1.2, early: 1.0, mid: 1.6, late: 1.4, obj: 2.5 }, mBase: 7 }
  ],
  TIED: [
    { id: 'ALL_OUT_DECIDER', icon: '⚡', idName: 'Game Penentuan — All Out!', enName: 'Decider — Leave It All!', idQuote: '"Ini panggung para juara! Kerahkan seluruh latihan kita dan menangkan game ini!"', enQuote: '"This is where champions are made! Give everything and take this series!"', buff: { power: 2.0, early: 1.6, mid: 1.4, late: 1.4, obj: 1.4, clutch: 1.5 }, mBase: 9 },
    { id: 'CALM_CLUTCH', icon: '🧊', idName: 'Ketenangan di Lord & Late Game', enName: 'Ice in Your Veins', idQuote: '"Jangan panik. Tim yang paling tenang di menit 12 dan Lord Dance yang akan menang."', enQuote: '"Stay icy. The calmest team at minute 12 and Lord Dance wins this."', buff: { power: 1.2, early: 0.4, mid: 1.2, late: 2.6, obj: 2.8, clutch: 1.2 }, mBase: 7 },
    { id: 'NO_FEAR', icon: '🦅', idName: 'Main Lepas Tanpa Ragu', enName: 'Play Fearless', idQuote: '"Lepaskan semua keraguan — main berani, buat mereka yang panik!"', enQuote: '"Drop all hesitation — play bold and make them panic!"', buff: { power: 1.5, early: 2.2, mid: 1.4, late: 0.8, obj: 0.8 }, mBase: 9 }
  ]
};

export const INDIV_TALKS: IndivTalkDef[] = [
  { id: 'ENC', idName: '💙 Semangati', enName: '💙 Encourage', delta: 9, noteId: 'Merasa didukung penuh (+9 Morale)', noteEn: 'Feels fully backed (+9 Morale)' },
  { id: 'CHAL', idName: '🔥 Tantang Buktikan', enName: '🔥 Challenge', delta: 11, risky: true, noteId: 'Terbakar ingin membuktikan diri!', noteEn: 'Fired up to prove a point!' },
  { id: 'RELAX', idName: '🧊 Tenangkan', enName: '🧊 Ease Pressure', delta: 7, stam: 4, noteId: 'Lebih rileks & fokus (+7 Morale, +4 Stamina)', noteEn: 'Relaxed & sharp (+7 Morale, +4 Stamina)' }
];

export const DAY_SHORT_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const DAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_FULL_ID = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
export const DAY_FULL_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const TRAIN_SESSIONS: Record<TrainSessionId, TrainSessionDef> = {
  SCRIM: { id: 'SCRIM', icon: '⚔️', idName: 'Scrim Ranked Tim', enName: 'Team Scrim', idDesc: 'Sharpness ++, Semua Fam +, Stamina --', enDesc: 'Sharpness ++, All Fam +, Stamina --', stam: -13, sharp: 9, mor: 1, fam: { early: 2, mid: 2, late: 2, obj: 2 }, ovr: 0.03, scout: 0 },
  MECH: { id: 'MECH', icon: '🎮', idName: 'Micro & Mechanics', enName: 'Mechanics Drill', idDesc: 'Training OVR ++, Sharpness +, Stamina -', enDesc: 'Training OVR ++, Sharpness +, Stamina -', stam: -10, sharp: 5, mor: 0, fam: {}, ovr: 0.10, scout: 0 },
  EARLY: { id: 'EARLY', icon: '⚡', idName: 'Early & Rotation', enName: 'Early Rotation', idDesc: 'Early Fam +++, Sharpness +', enDesc: 'Early Fam +++, Sharpness +', stam: -9, sharp: 4, mor: 0, fam: { early: 8 }, ovr: 0.02, scout: 0 },
  MIDLATE: { id: 'MIDLATE', icon: '🧠', idName: 'Mid & Late Macro', enName: 'Mid/Late Macro', idDesc: 'Mid & Late Fam +++', enDesc: 'Mid & Late Fam +++', stam: -9, sharp: 3, mor: 0, fam: { mid: 7, late: 7 }, ovr: 0.02, scout: 0 },
  OBJECTIVE: { id: 'OBJECTIVE', icon: '🐉', idName: 'Turtle & Lord Dance Lab', enName: 'Lord/Turtle Dance Lab', idDesc: 'Objective Fam +++, akurasi Retri & Zoning', enDesc: 'Objective Fam +++, Retri & Zoning mastery', stam: -9, sharp: 3, mor: 1, fam: { obj: 9 }, ovr: 0.02, scout: 0 },
  HEROPOOL: { id: 'HEROPOOL', icon: '🎭', idName: 'Hero Pool Expansion', enName: 'Hero Pool Expansion', idDesc: 'Latih Hero Meta baru ke Signature Pool (+Hero Pool XP)', enDesc: 'Practice new Meta Hero into Signature Pool (+Hero Pool XP)', stam: -8, sharp: 4, mor: 1, fam: { mid: 2 }, ovr: 0.04, scout: 0 },
  VOD: { id: 'VOD', icon: '🎥', idName: 'VOD & Scouting Lawan', enName: 'VOD & Scouting', idDesc: 'Scouting ++ (buka strategi lawan), sangat ringan', enDesc: 'Scouting ++ (reveals enemy plan), very light', stam: -3, sharp: 1, mor: 1, fam: { mid: 2, obj: 2 }, ovr: 0, scout: 18 },
  TEAMBOND: { id: 'TEAMBOND', icon: '🤝', idName: 'Team Bonding & Chemistry', enName: 'Team Bonding & Synergy', idDesc: 'Chemistry ++, Morale +++, Stamina +, anti-tilt', enDesc: 'Chemistry ++, Morale +++, Stamina +, anti-tilt', stam: 5, sharp: -1, mor: 11, fam: {}, ovr: 0, scout: 0 },
  REST: { id: 'REST', icon: '🛌', idName: 'Rest & Recovery', enName: 'Rest & Recovery', idDesc: 'Stamina +++, Morale +, pulihkan kelelahan', enDesc: 'Stamina +++, Morale +, clears fatigue', stam: 20, sharp: -2, mor: 4, fam: {}, ovr: 0, scout: 0 }
};

export const TRAIN_LIST: TrainSessionDef[] = Object.values(TRAIN_SESSIONS);

export const TRAIN_TEMPLATES: Record<TrainTemplateId, TrainTemplateDef> = {
  BALANCED: {
    idName: '⚖️ Balanced Pro',
    enName: '⚖️ Balanced Pro',
    days: [['EARLY', 'SCRIM'], ['MIDLATE', 'MECH'], ['OBJECTIVE', 'VOD'], ['REST', 'TEAMBOND'], ['VOD', 'REST'], ['REST', 'VOD'], ['REST', 'REST']]
  },
  HARDCORE: {
    idName: '🔥 Hardcore Scrim',
    enName: '🔥 Hardcore Scrim',
    days: [['SCRIM', 'MECH'], ['EARLY', 'SCRIM'], ['OBJECTIVE', 'MIDLATE'], ['VOD', 'SCRIM'], ['MECH', 'REST'], ['OBJECTIVE', 'REST'], ['VOD', 'REST']]
  },
  OBJ_MACRO: {
    idName: '🐉 Macro & Lord Dance',
    enName: '🐉 Macro & Lord Lab',
    days: [['OBJECTIVE', 'MIDLATE'], ['VOD', 'OBJECTIVE'], ['EARLY', 'MIDLATE'], ['REST', 'VOD'], ['VOD', 'REST'], ['REST', 'OBJECTIVE'], ['REST', 'REST']]
  },
  RECOVERY: {
    idName: '💚 Recovery & Mental',
    enName: '💚 Recovery & Mental',
    days: [['REST', 'TEAMBOND'], ['VOD', 'MECH'], ['OBJECTIVE', 'REST'], ['TEAMBOND', 'REST'], ['REST', 'REST'], ['REST', 'TEAMBOND'], ['REST', 'REST']]
  }
};

export const INDIV_FOCUSES: IndivFocusDef[] = [
  { id: 'NONE', idName: 'Standar Tim', enName: 'Team Standard' },
  { id: 'MECH', idName: '🎮 Extra Mechanics (+OVR)', enName: '🎮 Extra Mechanics (+OVR)' },
  { id: 'MACRO', idName: '🧭 Extra Macro & Rotasi', enName: '🧭 Extra Macro & Rotation' },
  { id: 'TEAMFIGHT', idName: '⚔️ Extra Teamfight', enName: '⚔️ Extra Teamfight' },
  { id: 'OBJ', idName: '🐉 Fokus Retri/Obj', enName: '🐉 Obj/Retri Focus' },
  { id: 'RECOVERY', idName: '🛌 Extra Recovery (+Stam)', enName: '🛌 Extra Recovery (+Stam)' },
  { id: 'MENTAL', idName: '🧠 Mental Coach (+Morale)', enName: '🧠 Mental Coach (+Morale)' }
];
