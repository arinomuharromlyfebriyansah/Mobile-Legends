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
    { id: 'INVADE', icon: '🗡️', idName: 'Invade jungle', enName: 'Jungle Invade', idDesc: 'Masuk ke jungle lawan sejak awal. Berisiko, tetapi mengganggu tim yang bermain aman.', enDesc: 'Invade enemy buffs lv 1 (beats Freeze, high risk)', beats: 'FREEZE' },
    { id: 'GANK', icon: '🎯', idName: 'Gank bergilir', enName: 'Lane Gank Rotation', idDesc: 'Roam dan Mid berulang kali mendatangi lane fokus. Kuat melawan tim yang mengejar turret.', enDesc: 'Camp Focus Lane with Roam & Mid (beats Plates)', beats: 'PLATES' },
    { id: 'FREEZE', icon: '🧊', idName: 'Farm aman', enName: 'Safe Farm & Freeze', idDesc: 'Menahan minion dekat turret sendiri supaya carry aman. Kuat melawan gank.', enDesc: 'Protect carry & freeze waves (beats Gank)', beats: 'GANK' },
    { id: 'PLATES', icon: '🏰', idName: 'Tekan turret', enName: 'Turret Plate Push', idDesc: 'Menekan lane untuk mengambil gold dari turret. Kuat melawan invade.', enDesc: 'Lane prio & farm turret plates (beats Invade)', beats: 'INVADE' }
  ],
  mid: [
    { id: 'GROUP', icon: '⚔️', idName: 'Bergerak berlima', enName: '5-Man Teamfight', idDesc: 'Bergerak berlima dan merobohkan turret dalam. Kuat melawan split push.', enDesc: 'Group 5-man & dive inner turrets (beats Split)', beats: 'SPLIT' },
    { id: 'PICK', icon: '🌿', idName: 'Jebakan semak', enName: 'Bush Pick-off', idDesc: 'Menunggu pemain lawan yang berjalan sendirian. Kuat melawan tim yang selalu berkumpul.', enDesc: 'Ambush enemy carries in rotation bushes (beats Group)', beats: 'GROUP' },
    { id: 'SPLIT', icon: '🔀', idName: 'Split push 1-3-1', enName: '1-3-1 Split Push', idDesc: 'Menekan tiga lane sekaligus supaya lawan terpecah. Kuat melawan rotasi cepat.', enDesc: 'Pressure all 3 lanes simultaneously (beats Tempo)', beats: 'TEMPO' },
    { id: 'TEMPO', icon: '⚡', idName: 'Rotasi cepat', enName: 'Vision & Tempo', idDesc: 'Menguasai penglihatan di sungai dan bergerak lebih dulu. Kuat melawan jebakan semak.', enDesc: 'Dominate river vision & steal camps (beats Pick-off)', beats: 'PICK' }
  ],
  late: [
    { id: 'FRONT', icon: '🛡️', idName: 'Formasi front-to-back', enName: 'Front-to-Back', idDesc: 'Semua pemain melindungi Gold lane dalam perkelahian lima lawan lima. Kuat melawan perburuan assassin.', enDesc: 'Protect Goldlaner in structured 5v5 (beats Pick)', beats: 'PICK' },
    { id: 'PICK', icon: '🥷', idName: 'Berburu carry', enName: 'Late Pick-off', idDesc: 'Mengincar Marksman atau Mage lawan sebelum perkelahian besar. Kuat melawan pertahanan base.', enDesc: 'Delete enemy carry before fights (beats Highground)', beats: 'HIGHGROUND' },
    { id: 'SPLIT', icon: '🏃', idName: 'Split push dan backdoor', enName: 'Split / Backdoor', idDesc: 'Memaksa lawan pulang, lalu mencari celah ke base. Kuat melawan formasi front-to-back.', enDesc: 'Force recalls & threaten backdoor (beats Front)', beats: 'FRONT' },
    { id: 'HIGHGROUND', icon: '🏯', idName: 'Bertahan di base', enName: 'High Ground Def', idDesc: 'Bertahan di tanah tinggi dan membalas ketika lawan masuk. Kuat melawan split push.', enDesc: 'Hold base & lethal counter-engage (beats Split)', beats: 'SPLIT' }
  ],
  turtle: [
    { id: 'CONTEST', icon: '💥', idName: 'Rebut berlima', enName: 'Full Contest', idDesc: 'Lima pemain datang ke pit dan memperebutkannya secara langsung.', enDesc: 'Commit all 5 players to contest Turtle pit' },
    { id: 'DANCE', icon: '💃', idName: 'Turtle Dance', enName: 'Turtle Dance (Bait)', idDesc: 'Memukul lalu mundur supaya lawan terpancing masuk ke posisi buruk.', enDesc: 'Zone river, reset Turtle HP & bait enemy overcommit!' },
    { id: 'TRADE', icon: '🔄', idName: 'Tukar dengan turret', enName: 'Cross-Map Trade', idDesc: 'Merelakan Turtle, lalu mengambil turret dan gold di sisi seberang.', enDesc: 'Concede Turtle for guaranteed opposite turret & gold' },
    { id: 'STEAL', icon: '🎯', idName: 'Curi dengan Retribution', enName: 'Poke & Retri Steal', idDesc: 'Menghindari perkelahian dan mengandalkan Retribution jungler untuk mencuri.', enDesc: 'Low wipeout risk, fish for Jungler Retri steal' }
  ],
  lord: [
    { id: 'DANCE', icon: '🐉', idName: 'Lord Dance', enName: 'Lord Dance (Bait)', idDesc: 'Memukul Lord, mundur saat lawan datang, lalu menyergap dari semak.', enDesc: 'Hit Lord → reset on approach → bush ambush & clean secure!' },
    { id: 'BURST', icon: '⚡', idName: 'Habisi cepat', enName: 'Fast Burst Lord', idDesc: 'Menghabisi Lord secepat mungkin. Bergantung pada adu Retribution jungler.', enDesc: 'Melt Lord fast & force Retribution duel' },
    { id: 'SPLIT', icon: '🌊', idName: 'Rapikan wave dulu', enName: '3-Lane Wave Setup', idDesc: 'Mendorong tiga lane lebih dulu supaya lawan sibuk, baru mengambil Lord.', enDesc: 'Push all 3 waves first to pin enemy, then secure Lord' },
    { id: 'CONTEST_TF', icon: '⚔️', idName: 'Menangkan war dulu', enName: 'Force Fight First', idDesc: 'Memenangkan perkelahian di sungai lebih dulu. Lord diambil setelahnya.', enDesc: 'Skip Lord hit — force 5v5 river fight before securing' },
    { id: 'STEAL', icon: '🛡️', idName: 'Bertahan dan mencuri', enName: 'Defend & Steal', idDesc: 'Bertahan di base sambil mengirim jungler untuk mencuri Lord.', enDesc: 'Guard Base while Jungler hunts for miracle steal' }
  ]
};

export function optLabel(cat: PlanCategory, id: string): string {
  const o = GAMEPLAN_OPTS[cat].find((x) => x.id === id);
  return o ? `${o.icon} ${L(o.idName, o.enName)}` : id;
}

export const SHOUTS: ShoutDef[] = [
  { id: 'FOCUS_OBJ', icon: '🐉', idName: 'Kejar objektif', enName: 'Focus objectives', idDesc: 'Menguatkan perebutan objektif. Paling berguna menjelang Turtle atau Lord.', enDesc: '+Obj & Retri for 3 mins (best before Turtle/Lord)', dur: 180, eff: { obj: 3.4, power: 0.6 } },
  { id: 'CALM', icon: '🧊', idName: 'Tenangkan permainan', enName: 'Calm down and reset', idDesc: 'Menambah pertahanan dan morale ketika tim tertekan.', enDesc: 'Calm tilt, +Defense & +Morale under pressure', dur: 180, eff: { def: 2.8, power: 1.0, morale: 4 } },
  { id: 'ALL_IN', icon: '🔥', idName: 'Serang sekarang', enName: 'Push forward', idDesc: 'Menambah daya serang, tetapi menguras stamina.', enDesc: 'Big +Power & kill pressure (drains extra stamina)', dur: 150, eff: { aggro: 3.2, power: 2.2, stamCost: 3 } },
  { id: 'PRAISE', icon: '👏', idName: 'Pertahankan ini', enName: 'Keep it up', idDesc: 'Menambah morale. Hanya berhasil bila tim tidak tertinggal.', enDesc: 'Boosts consistency & morale when leading', dur: 180, eff: { leadOnly: true, power: 2.0, morale: 5 } },
  { id: 'DEMAND', icon: '💢', idName: 'Tuntut lebih', enName: 'Demand more', idDesc: 'Membangunkan tim yang tertinggal. Tidak berguna saat unggul jauh.', enDesc: 'Wake-up surge when trailing behind', dur: 165, eff: { behindOnly: true, power: 2.8, morale: 5 } }
];

export const PRE_TALKS: TalkDef[] = [
  { id: 'CONFIDENT', icon: '🤝', idName: 'Tenang dan percaya', enName: 'Calm & Confident', idQuote: 'Semua yang kita butuhkan sudah ada di latihan pekan ini. Jalankan saja.', enQuote: 'I believe in your quality. Execute our gameplan cleanly.', buff: { power: 1.0, early: 0.5, mid: 0.8, late: 0.8, obj: 0.5 }, mBase: 6 },
  { id: 'FIRE_UP', icon: '🔥', idName: 'Bakar semangat', enName: 'Fire Them Up', idQuote: 'Tekan mereka sejak menit pertama. Aku ingin {lawan} tidak sempat bernapas.', enQuote: 'Dominate from minute one! Give them no breathing room!', buff: { power: 0.8, early: 2.6, mid: 0.8, late: -0.4, obj: 0.4 }, mBase: 8, riskyLowMorale: true },
  { id: 'NO_PRESSURE', icon: '🕊️', idName: 'Lepaskan beban', enName: 'No Pressure', idQuote: 'Bermainlah seperti saat scrim terbaik kalian. Tidak ada yang perlu dibuktikan.', enQuote: 'Zero pressure today — enjoy the stage and show your best mechanics!', buff: { power: 0.9, early: 0.4, mid: 1.0, late: 1.4, obj: 0.6 }, mBase: 7, bestUnderdog: true },
  { id: 'DEMAND_WIN', icon: '👑', idName: 'Tuntut kemenangan', enName: 'Demand Victory', idQuote: 'Aku tidak menerima alasan hari ini. Kita datang untuk menang bersih.', enQuote: 'We came here to win, and I expect a clean one.', buff: { power: 1.8, early: 1.2, mid: 1.2, late: 0.6, obj: 0.8 }, mBase: 5, bestFavorite: true },
  { id: 'OBJ_DISC', icon: '🐉', idName: 'Disiplin objektif', enName: 'Objective Discipline', idQuote: 'Satu kill tidak ada artinya kalau Turtle hilang. Datang lebih awal, datang berlima.', enQuote: 'Forget ego kills. Win Turtle & Lord Dance and their base will fall!', buff: { power: 0.7, early: 0.2, mid: 1.0, late: 1.2, obj: 3.0 }, mBase: 5 }
];

export const INTER_TALKS: Record<TalkCategory, TalkDef[]> = {
  LEADING: [
    { id: 'FINISH_IT', icon: '🎯', idName: 'Jangan lengah', enName: "Don't Get Complacent!", idQuote: 'Kita unggul, belum selesai. Mereka hanya butuh satu celah untuk kembali.', enQuote: 'Good game, but the series is not over. Give them zero comeback window!', buff: { power: 1.3, early: 1.4, mid: 1.0, late: 0.8, obj: 1.0 }, mBase: 5 },
    { id: 'PRAISE_KEEP', icon: '🌟', idName: 'Puji permainannya', enName: 'Praise Performance', idQuote: 'Itu permainan yang ingin kulihat. Komunikasinya jelas, geraknya bersama. Ulangi.', enQuote: 'Amazing chemistry and execution! Keep this exact rhythm going!', buff: { power: 1.2, early: 0.8, mid: 1.4, late: 1.0, obj: 0.8 }, mBase: 9 },
    { id: 'STAY_CALM', icon: '🧠', idName: 'Waspadai perubahan', enName: 'Prepare for Counter', idQuote: 'Mereka akan mengubah sesuatu. Baca dulu, baru bergerak.', enQuote: 'They will adapt now. Stay composed, read rotations & guard Lord pit.', buff: { power: 1.0, early: 0.4, mid: 1.2, late: 1.5, obj: 2.2 }, mBase: 6 }
  ],
  TRAILING: [
    { id: 'HAIRDRYER', icon: '🔥', idName: 'Tegur keras', enName: 'Hairdryer Treatment!', idQuote: 'Yang tadi itu bukan tim yang kulatih. Bangun, sekarang juga.', enQuote: 'That performance was miles below our standard! Wake up and strike back!', buff: { power: 2.2, early: 2.4, mid: 1.2, late: 0.5, obj: 0.8 }, mBase: 7, riskyLowMorale: true },
    { id: 'BELIEVE_RS', icon: '💙', idName: 'Tenangkan dan yakinkan', enName: 'Believe in Reverse Sweep', idQuote: 'Lupakan game tadi. Tarik napas, lihat orang di sebelah kalian, lalu mulai lagi.', enQuote: 'Forget that game. We are the stronger squad — breathe and turn this around!', buff: { power: 1.4, early: 0.8, mid: 1.4, late: 1.6, obj: 1.2 }, mBase: 11 },
    { id: 'TACTICAL_RESET', icon: '📋', idName: 'Evaluasi dingin', enName: 'Cold Tactical Reset', idQuote: 'Kita sudah melihat pola mereka. Dengarkan tiga perubahan ini, lalu jalankan persis.', enQuote: 'We have seen their whole hand. Follow these tactical adjustments to perfection!', buff: { power: 1.2, early: 1.0, mid: 1.6, late: 1.4, obj: 2.5 }, mBase: 7 }
  ],
  TIED: [
    { id: 'ALL_OUT_DECIDER', icon: '⚡', idName: 'Habiskan semuanya', enName: 'Decider — Leave It All!', idQuote: 'Tidak ada lagi yang perlu disimpan. Mainkan semua yang kalian punya.', enQuote: 'This is where champions are made! Give everything and take this series!', buff: { power: 2.0, early: 1.6, mid: 1.4, late: 1.4, obj: 1.4, clutch: 1.5 }, mBase: 9 },
    { id: 'CALM_CLUTCH', icon: '🧊', idName: 'Tenang sampai akhir', enName: 'Ice in Your Veins', idQuote: 'Jangan panik. Tim yang paling tenang di sekitar Lord yang akan memenangkan ini.', enQuote: 'Stay icy. The calmest team at minute 12 and Lord Dance wins this.', buff: { power: 1.2, early: 0.4, mid: 1.2, late: 2.6, obj: 2.8, clutch: 1.2 }, mBase: 7 },
    { id: 'NO_FEAR', icon: '🦅', idName: 'Main berani', enName: 'Play Fearless', idQuote: 'Buang semua keraguan. Kalau kalian melihat kesempatan, ambil, dan aku yang menanggung risikonya.', enQuote: 'Drop all hesitation — play bold and make them panic!', buff: { power: 1.5, early: 2.2, mid: 1.4, late: 0.8, obj: 0.8 }, mBase: 9 }
  ]
};

export const INDIV_TALKS: IndivTalkDef[] = [
  { id: 'ENC', idName: 'Semangati', enName: '💙 Encourage', delta: 9, noteEn: 'Feels fully backed' },
  { id: 'CHAL', idName: 'Tantang', enName: '🔥 Challenge', delta: 11, risky: true, noteEn: 'Fired up to prove a point' },
  { id: 'RELAX', idName: 'Tenangkan', enName: '🧊 Ease Pressure', delta: 7, stam: 4, noteEn: 'Relaxed & sharp' }
];

export const DAY_SHORT_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
export const DAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_FULL_ID = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
export const DAY_FULL_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const TRAIN_SESSIONS: Record<TrainSessionId, TrainSessionDef> = {
  SCRIM: { id: 'SCRIM', icon: '⚔️', idName: 'Scrim tim', enName: 'Team Scrim', idDesc: 'Latihan tanding penuh. Paling cepat mengasah tim, dan paling menguras tenaga.', enDesc: 'Full practice games. Sharpens the team fastest and costs the most energy.', stam: -13, sharp: 9, mor: 1, fam: { early: 2, mid: 2, late: 2, obj: 2 }, ovr: 0.03, scout: 0 },
  MECH: { id: 'MECH', icon: '🎮', idName: 'Latihan mekanik', enName: 'Mechanics Drill', idDesc: 'Mengasah kemampuan perorangan. Pilihan utama untuk perkembangan pemain.', enDesc: 'Works on individual skill. The first choice for player development.', stam: -10, sharp: 5, mor: 0, fam: {}, ovr: 0.10, scout: 0 },
  EARLY: { id: 'EARLY', icon: '⚡', idName: 'Rotasi awal', enName: 'Early Rotation', idDesc: 'Membiasakan tim dengan rencana menit-menit pertama.', enDesc: 'Gets the team used to the plan for the first minutes.', stam: -9, sharp: 4, mor: 0, fam: { early: 8 }, ovr: 0.02, scout: 0 },
  MIDLATE: { id: 'MIDLATE', icon: '🧠', idName: 'Makro tengah dan akhir', enName: 'Mid/Late Macro', idDesc: 'Membahas keputusan tim setelah menara pertama jatuh.', enDesc: 'Goes through the decisions after the first turret has fallen.', stam: -9, sharp: 3, mor: 0, fam: { mid: 7, late: 7 }, ovr: 0.02, scout: 0 },
  OBJECTIVE: { id: 'OBJECTIVE', icon: '🐉', idName: 'Turtle dan Lord', enName: 'Lord/Turtle Dance Lab', idDesc: 'Latihan merebut objektif, mulai dari datang lebih awal sampai adu Retribution.', enDesc: 'Practises taking objectives, from arriving early to the Retribution duel.', stam: -9, sharp: 3, mor: 1, fam: { obj: 9 }, ovr: 0.02, scout: 0 },
  HEROPOOL: { id: 'HEROPOOL', icon: '🎭', idName: 'Perluasan hero', enName: 'Hero Pool Expansion', idDesc: 'Pemain mencoba hero yang sedang kuat supaya tidak mudah terkena ban.', enDesc: 'Players try the strong heroes of the patch, so that bans hurt less.', stam: -8, sharp: 4, mor: 1, fam: { mid: 2 }, ovr: 0.04, scout: 0 },
  VOD: { id: 'VOD', icon: '🎥', idName: 'Bedah rekaman lawan', enName: 'VOD & Scouting', idDesc: 'Menonton permainan lawan berikutnya. Ringan, dan membuka rencana mereka.', enDesc: 'Watching the next opponent. Light, and it opens up their plan.', stam: -3, sharp: 1, mor: 1, fam: { mid: 2, obj: 2 }, ovr: 0, scout: 18 },
  TEAMBOND: { id: 'TEAMBOND', icon: '🤝', idName: 'Kebersamaan tim', enName: 'Team Bonding & Synergy', idDesc: 'Kegiatan di luar game. Baik untuk suasana, terutama setelah kekalahan.', enDesc: 'Time together away from the game. Good for the mood, above all after a defeat.', stam: 5, sharp: -1, mor: 11, fam: {}, ovr: 0, scout: 0 },
  REST: { id: 'REST', icon: '🛌', idName: 'Istirahat', enName: 'Rest & Recovery', idDesc: 'Tidak ada latihan. Tenaga pulih, tetapi ketajaman sedikit turun.', enDesc: 'No training. Energy returns, but sharpness drops a little.', stam: 20, sharp: -2, mor: 4, fam: {}, ovr: 0, scout: 0 }
};

export const TRAIN_LIST: TrainSessionDef[] = Object.values(TRAIN_SESSIONS);

export const TRAIN_TEMPLATES: Record<TrainTemplateId, TrainTemplateDef> = {
  BALANCED: {
    idName: 'Seimbang',
    enName: '⚖️ Balanced Pro',
    days: [['EARLY', 'SCRIM'], ['MIDLATE', 'MECH'], ['OBJECTIVE', 'VOD'], ['REST', 'TEAMBOND'], ['VOD', 'REST'], ['REST', 'VOD'], ['REST', 'REST']]
  },
  HARDCORE: {
    idName: 'Scrim padat',
    enName: '🔥 Hardcore Scrim',
    days: [['SCRIM', 'MECH'], ['EARLY', 'SCRIM'], ['OBJECTIVE', 'MIDLATE'], ['VOD', 'SCRIM'], ['MECH', 'REST'], ['OBJECTIVE', 'REST'], ['VOD', 'REST']]
  },
  OBJ_MACRO: {
    idName: 'Makro dan objektif',
    enName: '🐉 Macro & Lord Lab',
    days: [['OBJECTIVE', 'MIDLATE'], ['VOD', 'OBJECTIVE'], ['EARLY', 'MIDLATE'], ['REST', 'VOD'], ['VOD', 'REST'], ['REST', 'OBJECTIVE'], ['REST', 'REST']]
  },
  RECOVERY: {
    idName: 'Pemulihan',
    enName: '💚 Recovery & Mental',
    days: [['REST', 'TEAMBOND'], ['VOD', 'MECH'], ['OBJECTIVE', 'REST'], ['TEAMBOND', 'REST'], ['REST', 'REST'], ['REST', 'TEAMBOND'], ['REST', 'REST']]
  }
};

export const INDIV_FOCUSES: IndivFocusDef[] = [
  { id: 'NONE', idName: 'Ikuti program tim', enName: 'Team Standard' },
  { id: 'MECH', idName: 'Mekanik tambahan', enName: '🎮 Extra Mechanics (+OVR)' },
  { id: 'MACRO', idName: 'Makro dan rotasi', enName: '🧭 Extra Macro & Rotation' },
  { id: 'TEAMFIGHT', idName: 'Teamfight', enName: '⚔️ Extra Teamfight' },
  { id: 'OBJ', idName: 'Retribution dan objektif', enName: '🐉 Obj/Retri Focus' },
  { id: 'RECOVERY', idName: 'Pemulihan tambahan', enName: '🛌 Extra Recovery (+Stam)' },
  { id: 'MENTAL', idName: 'Pendampingan mental', enName: '🧠 Mental Coach (+Morale)' }
];
