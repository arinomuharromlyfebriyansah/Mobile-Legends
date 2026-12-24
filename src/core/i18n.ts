import type { Lang, TacticalStyle } from '../types';

export interface StyleText {
  name: string;
  desc: string;
}

export interface TranslationPack {
  subtitle: string;
  startGame: string;
  modeTitle: string;
  modeNormal: string;
  modeNormalDesc: string;
  modeHard: string;
  modeHardDesc: string;
  modeOpen: string;
  modeOpenDesc: string;
  eraTitle: string;
  eraAll: string;
  eraAllDesc: string;
  eraModern: string;
  eraModernDesc: string;
  seedTitle: string;
  seedRandom: string;
  seedDaily: string;
  seedCustom: string;
  banLabel: string;
  noBan: string;
  franchiseLbl: string;
  teamNameLbl: string;
  spinWheel: string;
  reroll: string;
  pickPlayerHint: string;
  pickCoachHint: string;
  budget: string;
  power: string;
  chem: string;
  outOfRole: string;
  outOfRoleReduced: string;
  startSeason: string;
  week: string;
  standings: string;
  tacticalBoard: string;
  stanceLbl: string;
  focusLbl: string;
  simWeek: string;
  quickSim: string;
  swapSub: string;
  transferBtn: string;
  nextMatch: string;
  playoffsTitle: string;
  intlTitle: string;
  simRound: string;
  seasonSummary: string;
  copyShare: string;
  copied: string;
  playAgain: string;
  hofTitle: string;
  close: string;
  noRecords: string;
  transferTitle: string;
  transferDesc: string;
  replaceSlot: string;
  skipTransfer: string;
  coachTrigger: string;
  styles: Record<TacticalStyle, StyleText>;
}

const savedLang = typeof localStorage !== 'undefined' ? localStorage.getItem('mpl16_lang') : null;
let currentLang: Lang = savedLang === 'en' ? 'en' : 'id';

export const I18N: Record<Lang, TranslationPack> = {
  id: {
    subtitle: 'Draft pemain asli MPL Indonesia Season 1 – Season 18 (referensi Liquipedia), atur kalender latihan, pep talk & strategi real-time ala Football Manager, dan kejar rekor 16-0!',
    startGame: 'Mulai Draft Musim',
    modeTitle: '1. Kesulitan & Transparansi',
    modeNormal: 'Normal (Fog + Hint)',
    modeNormalDesc: 'Rating tersembunyi, tersedia Scouting Trait & Prestasi Season',
    modeHard: 'Hard (Salary Cap 40 Pt)',
    modeHardDesc: 'Rating terlihat, budget maksimal 40 poin + proteksi anti-stuck',
    modeOpen: 'Sandbox (Terbuka)',
    modeOpenDesc: 'Semua rating terlihat tanpa batas budget — cocok uji kombinasi',
    eraTitle: '2. Pool Era Pemain (Data Asli Liquipedia)',
    eraAll: 'All-Era Legacy (Season 1 – 18)',
    eraAllDesc: 'Termasuk legenda S1–S5 (NXL, EVOS M1, ONIC Kage, RRQ.O2)',
    eraModern: 'Modern Era (Season 6 – 18)',
    eraModernDesc: 'Era franchise modern dari S6 hingga S18 (2026)',
    seedTitle: '3. Fair-Play Seed, Franchise & Scouting Ban',
    seedRandom: 'Acak (Solo)',
    seedDaily: 'Tantangan Harian',
    seedCustom: 'Custom Seed',
    banLabel: 'Scouting Ban (Hapus 1 Organisasi dari Roda Draft):',
    noBan: 'Tidak Ada Ban',
    franchiseLbl: 'Franchise yang Kamu Kelola (melawan 8 Tim S18 lainnya):',
    teamNameLbl: 'Nama Tim Kamu:',
    spinWheel: 'Putar Roda Draft',
    reroll: 'Reroll',
    pickPlayerHint: 'Klik 1 pemain di bawah, lalu klik slot posisi yang diinginkan:',
    pickCoachHint: 'Putar Roda Coach untuk memunculkan 3 Coach asli MPL ID dengan skill transparan!',
    budget: 'Sisa Budget',
    power: 'Power Tim',
    chem: 'Chemistry',
    outOfRole: 'Salah Role (-10)',
    outOfRoleReduced: 'Salah Role (-5 Coach)',
    startSeason: 'Mulai Musim Reguler (16 Laga Bo3 vs Tim S18)',
    week: 'Minggu',
    standings: 'Klasemen Regular Season (Top 6 Playoff)',
    tacticalBoard: 'Papan Taktik & Rotasi',
    stanceLbl: 'Tactical Stance (Batu-Gunting-Kertas):',
    focusLbl: 'Draft Priority (Target Lane):',
    simWeek: 'Mainkan Minggu Ini (Live Bo3)',
    quickSim: 'Simulasi Cepat ke Checkpoint',
    swapSub: 'Tukar Starter ↔ Cadangan',
    transferBtn: 'Buka Transfer Market (1x)',
    nextMatch: 'Lawan Minggu Ini (Roster Asli S18)',
    playoffsTitle: 'Babak Playoff MPL ID (Hybrid Double Elimination)',
    intlTitle: 'Turnamen Internasional (M-Series / MSC Global)',
    simRound: 'Mainkan Ronde Berikutnya',
    seasonSummary: 'Laporan Akhir Musim',
    copyShare: 'Salin Hasil & Kode Seed (Tantang Teman)',
    copied: 'Tersalin ke Clipboard!',
    playAgain: 'Main Musim Baru',
    hofTitle: 'Hall of Fame & Rekor Karier',
    close: 'Tutup',
    noRecords: 'Belum ada rekor tersimpan. Selesaikan satu musim terlebih dahulu!',
    transferTitle: 'Mid-Season Scouting Market',
    transferDesc: 'Pilih 1 dari 3 Free Agent asli MPL ID untuk menggantikan pemain terlemahmu:',
    replaceSlot: 'Gantikan Slot:',
    skipTransfer: 'Pertahankan Roster Saat Ini',
    coachTrigger: 'COACH PERK AKTIF',
    styles: {
      AGGRO: { name: 'Agresif sejak awal', desc: 'Mengalahkan Kuat di akhir (+3.5), kalah dari Kejar objektif' },
      OBJ: { name: 'Kejar objektif', desc: 'Mengalahkan Agresif sejak awal (+3.5), kalah dari Kuat di akhir' },
      SCALE: { name: 'Kuat di akhir', desc: 'Mengalahkan Kejar objektif (+3.5), kalah dari Agresif sejak awal' },
      BALANCED: { name: 'Seimbang', desc: 'Stabil (+1.0), tidak punya lawan yang terlalu berat' }
    }
  },
  en: {
    subtitle: 'Draft real MPL Indonesia players from Season 1 – Season 18 (Liquipedia verified), manage a training calendar, team talks & real-time strategy like Football Manager, and chase 16-0!',
    startGame: 'Start Season Draft',
    modeTitle: '1. Difficulty & Transparency',
    modeNormal: 'Normal (Fog + Hints)',
    modeNormalDesc: 'Ratings hidden, guided by Scouting Traits & Season Accolades',
    modeHard: 'Hard (40-Pt Salary Cap)',
    modeHardDesc: 'Ratings visible with 40-point cap & anti-softlock protection',
    modeOpen: 'Open Sandbox',
    modeOpenDesc: 'All ratings visible & unlimited budget — ideal for dream squads',
    eraTitle: '2. Player Era Pool (Liquipedia Real Data)',
    eraAll: 'All-Era Legacy (Season 1 – 18)',
    eraAllDesc: 'Includes S1–S5 icons (NXL, EVOS M1, ONIC Kage, RRQ.O2)',
    eraModern: 'Modern Era (Season 6 – 18)',
    eraModernDesc: 'Modern franchise era from S6 up to S18 (2026)',
    seedTitle: '3. Fair-Play Seed, Franchise & Scouting Ban',
    seedRandom: 'Random (Solo)',
    seedDaily: 'Daily Challenge',
    seedCustom: 'Custom Seed',
    banLabel: 'Scouting Ban (Exclude 1 Organization from Draft Wheel):',
    noBan: 'No Ban',
    franchiseLbl: 'Franchise Slot You Manage (facing the other 8 real S18 teams):',
    teamNameLbl: 'Your Team Name:',
    spinWheel: 'Spin Draft Wheel',
    reroll: 'Reroll',
    pickPlayerHint: 'Click 1 player below, then click your desired roster slot:',
    pickCoachHint: 'Spin the Coach Wheel to reveal 3 real MPL ID Coaches with transparent perks!',
    budget: 'Budget Left',
    power: 'Team Power',
    chem: 'Chemistry',
    outOfRole: 'Out of Role (-10)',
    outOfRoleReduced: 'Out of Role (-5 Coach)',
    startSeason: 'Launch Regular Season (16 Bo3s vs S18 Teams)',
    week: 'Week',
    standings: 'Regular Season Standings (Top 6 Playoff)',
    tacticalBoard: 'Tactical Board & Rotation',
    stanceLbl: 'Tactical Stance (Rock-Paper-Scissors):',
    focusLbl: 'Draft Priority (Target Lane):',
    simWeek: 'Play This Week (Live Bo3)',
    quickSim: 'Quick Sim to Checkpoint',
    swapSub: 'Swap Starter ↔ Sub',
    transferBtn: 'Open Transfer Market (1x)',
    nextMatch: 'Upcoming Opponents (Real S18 Rosters)',
    playoffsTitle: 'MPL ID Playoffs (Hybrid Double Elimination)',
    intlTitle: 'International Championship (M-Series / MSC)',
    simRound: 'Play Next Round',
    seasonSummary: 'End of Season Report',
    copyShare: 'Copy Result & Seed Code (Challenge Friends)',
    copied: 'Copied to Clipboard!',
    playAgain: 'Start New Season',
    hofTitle: 'Hall of Fame & Career Records',
    close: 'Close',
    noRecords: 'No career records yet. Complete a full season first!',
    transferTitle: 'Mid-Season Scouting Market',
    transferDesc: 'Sign 1 of 3 scouted real MPL ID Free Agents to upgrade a weak slot:',
    replaceSlot: 'Replace Slot:',
    skipTransfer: 'Keep Current Roster',
    coachTrigger: 'COACH PERK TRIGGERED',
    styles: {
      AGGRO: { name: 'Early Snowball', desc: 'Beats Late Scaling (+3.5), weak vs Objective' },
      OBJ: { name: 'Objective Control', desc: 'Beats Early Snowball (+3.5), weak vs Late Scaling' },
      SCALE: { name: 'Late Scaling', desc: 'Beats Objective (+3.5), weak vs Early Snowball' },
      BALANCED: { name: 'Balanced Meta', desc: 'Consistent (+1.0), resists hard counters' }
    }
  }
};

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  currentLang = lang;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('mpl16_lang', lang);
  }
}

/** Runs a text function in the given language, whatever the user has chosen. */
export function inLang<T>(lang: Lang, fn: () => T): T {
  const chosen = currentLang;
  currentLang = lang;
  try {
    return fn();
  } finally {
    currentLang = chosen;
  }
}

export function t<K extends keyof TranslationPack>(key: K): TranslationPack[K] {
  return I18N[currentLang][key];
}

export function L(idText: string, enText: string): string {
  return currentLang === 'id' ? idText : enText;
}
