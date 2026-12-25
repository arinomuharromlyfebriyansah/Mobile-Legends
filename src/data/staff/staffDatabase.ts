import type { Nationality, StaffAttrs, StaffPost, StaffRole } from '../../types';
import { hashSeed } from '../../core/rng';
import { buildAttrs, KEY_ATTRS, postRating } from './attributes';
import { REAL_STAFF, type RealStaffRow } from './realStaff';

/**
 * Everybody who can work in the backroom.
 *
 * Assistant coaches, analysts and coaches are real people (realStaff.ts). Scouts, physios and psychologists are
 * invented, forty per post: nobody keeps a list of the real ones. For the invented ones a background decides which
 * of the two skills of the post is the strong one, how old and how good somebody usually is. The invented
 * assistants and analysts below only remain for saves from before the real list; they are never offered again.
 */

type Two = [string, string];

export interface StaffInfo {
  id: string;
  name: string;
  /** Main post */
  role: StaffPost;
  /** Every post he has worked in, the main one first. */
  posts: StaffPost[];
  nat: string;
  /** Age in Season 18. Unknown for real people: their sources do not give it. */
  age: number | null;
  /** Years on record in the trade in Season 18, for real people. */
  years?: number;
  attrs: StaffAttrs;
  trait: Two;
  story: Two;
  real: boolean;
  realName?: string;
}

interface Kind {
  trait: Two;
  /** {kota} city, {tim} invented last employer, {n} years in the trade */
  story: Two;
  /** Points moved from the second skill to the first; negative the other way. */
  tilt: number;
  ability: [number, number];
  age: [number, number];
}

const KINDS: Record<StaffRole, Kind[]> = {
  ASSISTANT: [
    { trait: ['Mantan kapten', 'Former captain'], story: ['Pernah menjadi kapten {tim} dan kini melatih dari pinggir panggung. Pemain senior cepat percaya kepadanya.', 'Once captained {tim} and now coaches from the sideline. Senior players trust this voice quickly.'], tilt: 3, ability: [10, 18], age: [27, 34] },
    { trait: ['Guru akademi', 'Academy teacher'], story: ['Menghabiskan {n} tahun di akademi {tim}, {kota}. Lebih senang mengajar pemula daripada menyusun pidato.', 'Spent {n} years at the academy of {tim} in {kota}. Would rather teach beginners than prepare speeches.'], tilt: -4, ability: [9, 17], age: [30, 46] },
    { trait: ['Disiplin latihan', 'Strict trainer'], story: ['Dikenal di {tim} karena jadwal latihan yang tidak pernah mundur satu menit pun.', 'Known at {tim} for training schedules that never slip by a minute.'], tilt: 4, ability: [8, 16], age: [32, 50] },
    { trait: ['Lulusan baru', 'Fresh graduate'], story: ['Baru lulus ilmu keolahragaan di {kota}. Seumuran dengan para pemain muda, jadi bahasanya sama.', 'Just graduated in sports science in {kota}. Close in age to the young players and speaks their language.'], tilt: -3, ability: [5, 11], age: [22, 26] },
    { trait: ['Ahli rotasi', 'Rotation expert'], story: ['Datang dari {tim} dengan catatan tebal tentang rotasi. Tim utama biasanya paling merasakan manfaatnya.', 'Arrived from {tim} with thick notes on rotations. The first team usually gains most.'], tilt: 2, ability: [9, 17], age: [28, 42] },
    { trait: ['Pelatih serba bisa', 'All-round coach'], story: ['Menangani tim utama dan tim muda sekaligus di {tim} selama {n} tahun, karena klubnya hanya mampu membayar satu pelatih.', 'Ran both the first and the youth team at {tim} for {n} years, because the club could only pay one coach.'], tilt: 0, ability: [8, 16], age: [31, 48] },
    { trait: ['Pencetak juara kampus', 'Campus title maker'], story: ['Membawa tiga angkatan mahasiswa di {kota} ke final liga kampus. Belum pernah bekerja dengan pemain profesional.', 'Took three student generations in {kota} to a campus final. Has never worked with professionals.'], tilt: -2, ability: [6, 13], age: [27, 40] },
    { trait: ['Asisten veteran', 'Veteran assistant'], story: ['Sudah {n} tahun menjadi orang kedua di berbagai tim, terakhir di {tim}. Tidak pernah mengejar kursi pelatih kepala.', 'Has been the second in command for {n} years, last at {tim}, and never chased the top job.'], tilt: 1, ability: [13, 20], age: [40, 56] }
  ],
  ANALYST: [
    { trait: ['Pembaca draft', 'Draft reader'], story: ['Menebak ban pertama lawan menjadi kebiasaan sejak bekerja di {tim}.', 'Guessing the first ban has been a habit since the days at {tim}.'], tilt: 4, ability: [9, 17], age: [23, 34] },
    { trait: ['Ahli statistik', 'Statistician'], story: ['Meninggalkan kantor asuransi di {kota} untuk menghitung peluang Lord. Angkanya rapi, presentasinya kering.', 'Left an insurance office in {kota} to work out Lord odds. Tidy numbers, dry presentations.'], tilt: -4, ability: [9, 18], age: [26, 41] },
    { trait: ['Penonton ulang', 'Replay addict'], story: ['Menonton ulang setiap pertandingan {tim} paling sedikit tiga kali.', 'Watched every match of {tim} at least three times.'], tilt: 3, ability: [7, 15], age: [21, 33] },
    { trait: ['Pembuat dashboard', 'Dashboard builder'], story: ['Membangun sendiri sistem data {tim} dalam sebulan. Laporan scouting langsung lebih cepat dibaca.', 'Built the data system of {tim} alone in a month. Scouting reports became quicker to read.'], tilt: -3, ability: [8, 17], age: [24, 37] },
    { trait: ['Mantan caster', 'Former caster'], story: ['Bertahun-tahun mengomentari turnamen di {kota}, jadi hafal kebiasaan hampir semua tim.', 'Called tournaments in {kota} for years and knows the habits of nearly every team.'], tilt: 2, ability: [6, 14], age: [25, 38] },
    { trait: ['Magang berbakat', 'Gifted intern'], story: ['Mengirim laporan analisis tanpa diminta ke {tim} sampai akhirnya diberi kursi.', 'Sent unasked reports to {tim} until somebody offered a chair.'], tilt: -1, ability: [5, 11], age: [20, 24] },
    { trait: ['Analis utama', 'Lead analyst'], story: ['Memimpin ruang analisis {tim} selama {n} tahun dan jarang salah menilai rencana lawan.', 'Led the analysis room of {tim} for {n} years and seldom misjudges a plan.'], tilt: 1, ability: [13, 20], age: [31, 47] },
    { trait: ['Peneliti patch', 'Patch researcher'], story: ['Mencatat setiap perubahan hero sejak {n} tahun lalu dalam satu lembar kerja raksasa di {kota}.', 'Has logged every hero change for {n} years in one giant sheet in {kota}.'], tilt: 0, ability: [8, 16], age: [23, 36] }
  ],
  SCOUT: [
    { trait: ['Pemburu ranked', 'Ladder hunter'], story: ['Begadang menonton ranked dari {kota} dan menemukan nama sebelum orang lain mengenalnya.', 'Stays up watching ranked games from {kota} and finds names before others know them.'], tilt: -4, ability: [8, 17], age: [22, 34] },
    { trait: ['Penilai teliti', 'Careful judge'], story: ['Menulis laporan sepuluh halaman untuk satu pemain. {tim} jarang menyesal mengikuti sarannya.', 'Writes ten pages on a single player. {tim} seldom regretted the advice.'], tilt: 4, ability: [9, 18], age: [30, 48] },
    { trait: ['Kenal semua warnet', 'Knows every cafe'], story: ['Punya kenalan di hampir setiap warnet {kota}. Turnamen kecil selalu terpantau.', 'Has a contact in nearly every internet cafe in {kota}. No small tournament goes unseen.'], tilt: -3, ability: [6, 14], age: [28, 45] },
    { trait: ['Mantan pro player', 'Former pro'], story: ['Pernah bermain {n} musim untuk {tim}. Cukup dua game untuk mengukur mekanik seseorang.', 'Played {n} seasons for {tim}. Two games are enough to measure somebody\'s mechanics.'], tilt: 3, ability: [10, 18], age: [26, 35] },
    { trait: ['Scout lapangan', 'Road scout'], story: ['Lebih sering tidur di kereta daripada di rumahnya di {kota} selama bekerja untuk {tim}.', 'Slept on trains more often than at home in {kota} while working for {tim}.'], tilt: -2, ability: [9, 16], age: [29, 46] },
    { trait: ['Pemula rajin', 'Keen beginner'], story: ['Mengelola akun kecil tentang bakat MDL dari {kota}. Ini akan menjadi pekerjaan klub pertamanya.', 'Runs a small account about MDL talent from {kota}. This would be a first club job.'], tilt: -1, ability: [5, 11], age: [20, 25] },
    { trait: ['Kepala scouting', 'Chief scout'], story: ['Menyusun jaringan pemantau {tim} selama {n} tahun, dari Sabang sampai Merauke.', 'Built the scouting network of {tim} for {n} years, from one end of the country to the other.'], tilt: 0, ability: [13, 20], age: [36, 54] },
    { trait: ['Pembaca karakter', 'Judge of character'], story: ['Berbicara dengan orang tua pemain lebih dulu, baru menonton permainannya. Cara itu dipakai sejak di {tim}.', 'Talks to a player\'s parents first and watches the games later, a habit from {tim}.'], tilt: 2, ability: [7, 15], age: [33, 52] }
  ],
  PHYSIO: [
    { trait: ['Spesialis pergelangan', 'Wrist specialist'], story: ['Bekerja {n} tahun di klinik tangan di {kota}. Tahu kapan pemain harus meletakkan ponselnya.', 'Worked {n} years at a hand clinic in {kota}. Knows when a player must put the phone down.'], tilt: -3, ability: [10, 18], age: [30, 48] },
    { trait: ['Ahli tidur', 'Sleep expert'], story: ['Mengatur jam tidur seluruh pemain {tim}. Awalnya diprotes, lalu ditiru tim lain.', 'Set the bedtime of every player at {tim}. They protested first, then others copied it.'], tilt: 4, ability: [9, 17], age: [28, 43] },
    { trait: ['Pelatih kebugaran', 'Fitness trainer'], story: ['Datang dari pusat kebugaran di {kota} dan memaksa semua orang jalan pagi.', 'Came from a gym in {kota} and makes everybody walk in the morning.'], tilt: 2, ability: [6, 14], age: [25, 40] },
    { trait: ['Penjaga batas', 'Keeper of limits'], story: ['Pernah menghentikan scrim {tim} di tengah jalan karena seorang pemain terlihat kelelahan.', 'Once stopped a {tim} scrim halfway because a player looked worn out.'], tilt: -4, ability: [8, 17], age: [31, 50] },
    { trait: ['Fisioterapis sepak bola', 'Football physio'], story: ['Pindah dari klub sepak bola di {kota}. Tubuh yang duduk sepuluh jam ternyata sama rumitnya.', 'Moved over from a football club in {kota}. A body that sits for ten hours is just as tricky.'], tilt: 3, ability: [9, 16], age: [32, 51] },
    { trait: ['Terapis muda', 'Young therapist'], story: ['Baru menyelesaikan praktik di rumah sakit {kota} dan bersemangat mencoba dunia esports.', 'Just finished a placement at a hospital in {kota} and is keen to try esports.'], tilt: 1, ability: [5, 11], age: [23, 27] },
    { trait: ['Kepala medis', 'Head of medicine'], story: ['Memimpin tim medis {tim} selama {n} tahun. Catatan kelelahan setiap pemain tersimpan rapi.', 'Led the medical team of {tim} for {n} years and keeps a neat fatigue record of every player.'], tilt: 0, ability: [13, 20], age: [38, 57] },
    { trait: ['Ahli gizi', 'Nutritionist'], story: ['Mengganti mi instan di gaming house {tim} dengan sayur, dan entah bagaimana selamat.', 'Replaced the instant noodles in the house of {tim} with vegetables and somehow survived.'], tilt: -1, ability: [7, 15], age: [26, 42] }
  ],
  PSYCH: [
    { trait: ['Pendengar sabar', 'Patient listener'], story: ['Pintu ruang kerjanya di {tim} selalu terbuka. Pemain yang murung biasanya keluar dengan lebih ringan.', 'The office door at {tim} was always open. Gloomy players usually left it lighter.'], tilt: -4, ability: [9, 18], age: [29, 49] },
    { trait: ['Penghidup suasana', 'Life of the house'], story: ['Mengubah hari libur {tim} di {kota} menjadi acara yang ditunggu semua orang.', 'Turned the days off of {tim} in {kota} into something everybody looked forward to.'], tilt: 4, ability: [7, 16], age: [25, 38] },
    { trait: ['Ahli tekanan', 'Pressure expert'], story: ['Pernah mendampingi atlet panahan di {kota}. Kekalahan dibahas sampai tuntas, lalu ditinggalkan.', 'Used to work with archers in {kota}. Defeats are talked through and then left behind.'], tilt: -3, ability: [10, 18], age: [32, 52] },
    { trait: ['Konselor sekolah', 'School counsellor'], story: ['Menangani remaja di {kota} selama {n} tahun, jadi gaming house terasa seperti rumah kedua.', 'Looked after teenagers in {kota} for {n} years, so a gaming house feels like home.'], tilt: -2, ability: [6, 14], age: [30, 50] },
    { trait: ['Pembangun tim', 'Team builder'], story: ['Memulai setiap pagi di {tim} dengan satu pertanyaan ringan untuk semua orang.', 'Began every morning at {tim} with one light question for everybody.'], tilt: 3, ability: [8, 16], age: [27, 44] },
    { trait: ['Psikolog baru', 'New psychologist'], story: ['Menulis skripsi tentang tilt di {kota}. Teorinya kuat, pengalamannya belum banyak.', 'Wrote a thesis on tilt in {kota}. Strong theory, little experience so far.'], tilt: 0, ability: [5, 11], age: [23, 27] },
    { trait: ['Kepercayaan juara', 'Trusted by champions'], story: ['Mendampingi {tim} selama {n} tahun, termasuk pada malam-malam final.', 'Stood by {tim} for {n} years, finals nights included.'], tilt: 1, ability: [13, 20], age: [36, 55] },
    { trait: ['Mantan pemain', 'Former player'], story: ['Berhenti bermain karena burnout di {tim}, lalu kuliah psikologi supaya orang lain tidak mengalaminya.', 'Stopped playing after a burnout at {tim}, then studied psychology so others would not.'], tilt: -1, ability: [8, 15], age: [26, 36] }
  ]
};

const FIRST: Record<Nationality, string[]> = {
  ID: ['Andi', 'Bima', 'Citra', 'Dimas', 'Eka', 'Fajar', 'Gita', 'Hendra', 'Indra', 'Joko', 'Kirana', 'Laras', 'Maya', 'Nanda', 'Oki', 'Putri', 'Rangga', 'Sari', 'Tio', 'Yuda', 'Wulan', 'Bayu', 'Dewi', 'Galih', 'Intan', 'Krisna', 'Lestari', 'Made', 'Nyoman', 'Ratih', 'Surya', 'Teguh', 'Vina', 'Wahyu', 'Yanti', 'Zaki', 'Arief', 'Bagas', 'Damar', 'Fitri', 'Hana', 'Ilham', 'Melati', 'Niko', 'Reza', 'Tania', 'Umar', 'Winda'],
  PH: ['Rafael', 'Mikee', 'Jomar', 'Althea', 'Carlo', 'Dencio', 'Elisa', 'Gabriel', 'Isko', 'Liza', 'Marites', 'Paolo'],
  MY: ['Aiman', 'Farah', 'Hafiz', 'Izzat', 'Kavitha', 'Mei Ling', 'Nurul', 'Shafiq', 'Suresh', 'Wei Jie']
};
const LAST: Record<Nationality, string[]> = {
  ID: ['Pratama', 'Santoso', 'Wijaya', 'Saputra', 'Halim', 'Nugroho', 'Kusuma', 'Siregar', 'Lubis', 'Hakim', 'Permana', 'Setiawan', 'Gunawan', 'Maulana', 'Hartono', 'Simatupang', 'Wibowo', 'Ramadhan', 'Suryadi', 'Tanjung', 'Purnomo', 'Hidayat', 'Mahendra', 'Rusdi', 'Kurniawan'],
  PH: ['Reyes', 'Cruz', 'Santos', 'Bautista', 'Villanueva', 'Mendoza', 'Aquino', 'Dizon'],
  MY: ['Rahman', 'Tan', 'Lim', 'Ismail', 'Zulkifli', 'Nair', 'Yusof', 'Ong']
};
const CITY: Record<Nationality, string[]> = {
  ID: ['Bandung', 'Surabaya', 'Medan', 'Makassar', 'Yogyakarta', 'Semarang', 'Palembang', 'Denpasar', 'Malang', 'Pontianak', 'Balikpapan', 'Manado', 'Padang', 'Bogor', 'Solo'],
  PH: ['Quezon City', 'Cebu', 'Davao', 'Iloilo'],
  MY: ['Johor Bahru', 'Penang', 'Ipoh', 'Kuching']
};
const TEAMS = ['Garuda Timur', 'Rimba Esports', 'Pasar Malam Gaming', 'Kota Tua Esports', 'Bahari Squad', 'Lentera Gaming', 'Merapi Esports', 'Sagara Team', 'Candi Gaming', 'Delta Nusa', 'Angkringan Esports', 'Kala Senja', 'Tugu Muda Gaming', 'Selat Esports', 'Puncak Team'];

const PER_ROLE = 40;

/** Somebody who starts in a trade during a career, by the youngest background of the post. `season`: his first. */
export function inventNewcomer(role: 'SCOUT' | 'PHYSIO' | 'PSYCH', season: number, n: number, used: Set<string>): StaffInfo {
  const id = `SN_${role}_${season}_${n}`;
  const x = invent(id, role, KINDS[role][5], hashSeed(id), used);
  return { ...x, age: x.age! - (season - 18) };
}

function invent(id: string, role: StaffRole, kind: Kind, rng: () => number, used: Set<string>): StaffInfo {
  const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];
  const between = ([lo, hi]: [number, number]): number => lo + Math.floor(rng() * (hi - lo + 1));
  const r = rng();
  const nat: Nationality = r < 0.78 ? 'ID' : r < 0.9 ? 'PH' : 'MY';
  let name = '';
  do name = `${pick(FIRST[nat])} ${pick(LAST[nat])}`;
  while (used.has(name));
  used.add(name);
  const level = between(kind.ability);
  const cap = (v: number): number => Math.max(2, Math.min(20, v));
  const skills: [number, number] = [cap(level + kind.tilt), cap(level - kind.tilt)];
  const age = between(kind.age);
  const slots: Record<string, string> = { kota: pick(CITY[nat]), tim: pick(TEAMS), n: String(Math.max(2, Math.min(age - 22, 3 + Math.floor(rng() * 9)))) };
  const fill = (s: string): string => s.replace(/\{(\w+)\}/g, (_, k: string) => slots[k]);
  const [a, b] = KEY_ATTRS[role];
  const attrs = buildAttrs(id, (skills[0] + skills[1]) / 2, [role], { [a]: skills[0], [b]: skills[1] });
  return { id, name, role, posts: [role], nat, age, attrs, trait: kind.trait, story: [fill(kind.story[0]), fill(kind.story[1])], real: false };
}

function build(): StaffInfo[] {
  const rng = hashSeed('STAFF_DATABASE_1');
  const used = new Set<string>();
  return (Object.keys(KINDS) as StaffRole[]).flatMap((role) => Array.from({ length: PER_ROLE }, (_, i) => invent(`SF_${role}_${i}`, role, KINDS[role][i % KINDS[role].length], rng, used)));
}

// ===== Real people =====

const LEAGUE_LEVEL = [0, 10, 9, 8, 7];
const BEST_BONUS: Record<RealStaffRow['best'], number> = { W: 4, M: 3, F: 1.5, D: 1, '': 0 };

/**
 * No source rates a single assistant or analyst, so his level is worked out from what is on record: the league he
 * worked in, for how many years, and the best result of his team in that time. Thin records stay in the lower half.
 */
export function realLevel(r: RealStaffRow): number {
  const title = r.best === 'M' && r.league >= 3 ? 2 : BEST_BONUS[r.best];
  const luck = (hashSeed(`STAFFLEVEL_${r.id}`)() - 0.5) * 2;
  return Math.max(5, Math.min(18, LEAGUE_LEVEL[r.league] + Math.min(3, (r.years - 1) * 0.8) + title - (r.sure === 'R' ? 1 : 0) + luck));
}

const POST_TRAIT: Record<RealStaffRow['posts'][number], Two> = {
  ASSISTANT: ['Asisten pelatih', 'Assistant coach'],
  ANALYST: ['Analis', 'Analyst'],
  COACH: ['Pelatih', 'Coach']
};

const REAL: StaffInfo[] = REAL_STAFF.map((r) => {
  const posts: StaffPost[] = r.posts.map((x) => (x === 'COACH' ? 'HEAD' : x));
  return { id: r.id, name: r.name, role: posts[0], posts, nat: r.nat, age: null, years: r.years, attrs: buildAttrs(r.id, realLevel(r), posts), trait: POST_TRAIT[r.posts[0]], story: [r.career, r.career], real: true, realName: r.realName || undefined };
});

const INVENTED: StaffInfo[] = build();
/** Everybody who may be offered or hired. */
export const STAFF_DATABASE: StaffInfo[] = [...REAL, ...INVENTED.filter((x) => x.role !== 'ASSISTANT' && x.role !== 'ANALYST')];
const BY_ID = new Map([...REAL, ...INVENTED].map((x) => [x.id, x]));
export const staffInfo = (id: string): StaffInfo | undefined => BY_ID.get(id);
/** Coaches also take a job as assistant; everybody else works in the posts he knows. */
export const canWorkAs = (x: StaffInfo, role: StaffRole): boolean => x.posts.includes(role) || (role === 'ASSISTANT' && x.posts.includes('HEAD'));
export const abilityAs = (x: StaffInfo, post: StaffPost): number => postRating(x.attrs, post);
