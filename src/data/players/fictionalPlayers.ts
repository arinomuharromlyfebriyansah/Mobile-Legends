import type { AttrKey, Nationality, PersonalityTrait, Role } from '../../types';
import { hashSeed } from '../../core/rng';
import { ROLES } from '../rosters';

/**
 * Invented players: amateurs, students, comebacks and late bloomers nobody has signed yet. They keep the search
 * for talent alive, like the unknown names in a football manager. Everything about them is made up and follows
 * from their nickname, so the same player always has the same story. A type is more than text: it shapes his
 * attributes, potential, character and hero pool.
 */

type Two = [string, string];

interface Kind {
  trait: Two;
  /** {kota} home town, {tim} last team, {hero} favourite hero, {n} a number */
  story: Two;
  /** What it means on the pitch, true for the numbers below. */
  effect: Two;
  age: [number, number];
  ovr: [number, number];
  /** Distance from OVR to potential */
  room: [number, number];
  tilt: Partial<Record<AttrKey, number>>;
  nature: PersonalityTrait;
  ambition: number;
  loyalty: number;
  /** 1 to 20 */
  work: number;
  body: number;
  heroes?: 1 | 5;
  second?: 1 | 2;
  role?: Role;
  weight?: number;
}

const KINDS: Kind[] = [
  { trait: ['Satu hero', 'One-trick'], story: ['Dikenal di {kota} karena hampir selalu memakai {hero}. Lebih dari {n} ratus match ranked dia lewati dengan hero itu.', 'Known in {kota} for playing almost nothing but {hero}: more than {n} hundred ranked games with him.'], effect: ['Mekanik sangat tajam, tetapi pool hero sempit dan mudah di-ban.', 'Very sharp mechanics, but a narrow pool that is easy to ban.'], age: [17, 21], ovr: [66, 73], room: [6, 15], tilt: { mechanics: 9, heroPool: -14, clutch: 2 }, nature: 'ARROGANT', ambition: 7, loyalty: 5, work: 11, body: 11, heroes: 1, weight: 5 },
  { trait: ['Pool hero luas', 'Huge hero pool'], story: ['Membuat konten "satu hari satu hero" dari kamarnya di {kota} selama dua tahun, lalu bermain untuk {tim}.', 'Made a hero-a-day series from his room in {kota} for two years, then played for {tim}.'], effect: ['Bisa memakai hampir semua hero di posisinya, tetapi tidak ada yang benar-benar istimewa.', 'Plays nearly every hero of his lane, none of them outstandingly.'], age: [18, 23], ovr: [66, 73], room: [4, 12], tilt: { heroPool: 13, mechanics: -5, clutch: -3 }, nature: 'EASYGOING', ambition: 5, loyalty: 6, work: 13, body: 12, heroes: 5, weight: 5 },
  { trait: ['Juara kampus', 'Campus champion'], story: ['Membawa kampusnya di {kota} menjuarai liga mahasiswa bersama {tim} sambil menyelesaikan kuliah.', 'Led his university in {kota} to a student title with {tim} while finishing his degree.'], effect: ['Membaca permainan dengan baik dan disiplin berlatih. Refleksnya biasa saja.', 'Reads the game well and trains hard. His reflexes are ordinary.'], age: [20, 23], ovr: [66, 72], room: [3, 9], tilt: { macro: 8, consistency: 4, mechanics: -7 }, nature: 'PROFESSIONAL', ambition: 5, loyalty: 7, work: 17, body: 12, weight: 5 },
  { trait: ['Permata tersembunyi', 'Hidden gem'], story: ['Baru punya ponsel sendiri setahun lalu, tetapi sudah mengalahkan pemain profesional di ranked dari {kota}.', 'Got his own phone only a year ago and already beats professionals in ranked from {kota}.'], effect: ['Masih mentah, dengan ruang berkembang yang sangat besar.', 'Raw, with a very high ceiling.'], age: [16, 18], ovr: [63, 69], room: [20, 27], tilt: { mechanics: 6, macro: -7, consistency: -5, clutch: 3 }, nature: 'AMBITIOUS', ambition: 9, loyalty: 5, work: 16, body: 13, weight: 4 },
  { trait: ['Top global ranked', 'Top of the ladder'], story: ['Pernah menembus {n} besar ranked nasional sendirian dari {kota}. Bermain dalam tim masih hal baru baginya.', 'Reached the national top {n} alone from {kota}. Playing in a team is still new to him.'], effect: ['Menang duel hampir selalu, tetapi sering lupa objektif.', 'Wins almost every duel and often forgets the objective.'], age: [17, 21], ovr: [68, 74], room: [7, 16], tilt: { mechanics: 10, macro: -10, teamfight: -3, consistency: -2 }, nature: 'ARROGANT', ambition: 9, loyalty: 3, work: 8, body: 12, weight: 5 },
  { trait: ['Kapten warnet', 'Internet cafe captain'], story: ['Memimpin tim warnet {tim} di {kota} sejak SMA dan terbiasa memberi arahan sepanjang laga.', 'Has led the cafe team {tim} in {kota} since school and calls the whole game.'], effect: ['Suara utama di dalam game. Makro kuat, mekanik di bawah rata-rata.', 'The voice of the team. Strong macro, mechanics below average.'], age: [19, 24], ovr: [66, 73], room: [3, 9], tilt: { macro: 11, teamfight: 3, mechanics: -10 }, nature: 'LEADER', ambition: 6, loyalty: 8, work: 15, body: 12, weight: 5 },
  { trait: ['Mental baja', 'Ice in his veins'], story: ['Membalikkan final turnamen {kota} dengan {hero} setelah timnya, {tim}, tertinggal dua game.', 'Turned a {kota} final around on {hero} after his team, {tim}, was two games down.'], effect: ['Bermain paling baik saat tertekan. Di laga biasa dia kurang menonjol.', 'At his best under pressure. In ordinary games he stands out less.'], age: [18, 23], ovr: [67, 74], room: [5, 13], tilt: { clutch: 12, consistency: -5, heroPool: -3 }, nature: 'LEADER', ambition: 7, loyalty: 6, work: 13, body: 14, weight: 5 },
  { trait: ['Demam panggung', 'Stage fright'], story: ['Angkanya luar biasa di turnamen online bersama {tim}, tetapi tangannya gemetar di panggung pertama di {kota}.', 'Superb numbers online with {tim}, but his hands shook on his first stage in {kota}.'], effect: ['Berbakat, tetapi rapuh di momen penentuan. Butuh pendampingan sabar.', 'Gifted, but fragile when it counts. Needs patient handling.'], age: [17, 20], ovr: [67, 73], room: [10, 19], tilt: { clutch: -13, mechanics: 6, teamfight: 4 }, nature: 'SENSITIVE', ambition: 5, loyalty: 7, work: 15, body: 11, weight: 5 },
  { trait: ['Kembali dari vakum', 'Back from a break'], story: ['Berhenti dua tahun untuk membantu usaha keluarganya di {kota}. Kini dia mencoba sekali lagi setelah latihan keras bersama {tim}.', 'Stopped for two years to help the family business in {kota}. Now he tries once more after hard practice with {tim}.'], effect: ['Berpengalaman dan rendah hati. Ruang berkembangnya tidak banyak lagi.', 'Experienced and humble, with little room left to grow.'], age: [23, 26], ovr: [70, 76], room: [1, 4], tilt: { macro: 5, consistency: 4, mechanics: -6 }, nature: 'PROFESSIONAL', ambition: 4, loyalty: 8, work: 17, body: 9, weight: 5 },
  { trait: ['Terlambat bersinar', 'Late bloomer'], story: ['Baru serius bermain pada usia dua puluh, setelah {tim} dari {kota} kekurangan pemain untuk satu turnamen.', 'Took it seriously only at twenty, when {tim} from {kota} was a player short for one tournament.'], effect: ['Masih bisa naik banyak meski usianya tidak muda lagi.', 'Can still improve a lot although he is no longer young.'], age: [21, 24], ovr: [66, 72], room: [9, 15], tilt: { consistency: 4, teamfight: 3, mechanics: -3 }, nature: 'EASYGOING', ambition: 6, loyalty: 7, work: 16, body: 14, weight: 4 },
  { trait: ['Pindahan dari game lain', 'Came from another game'], story: ['Bekas pemain game tembak-tembakan yang pindah setelah timnya di {kota} bubar. Refleksnya terbawa ke Land of Dawn.', 'A former shooter player who switched when his team in {kota} folded. The reflexes came with him.'], effect: ['Refleks dan duel istimewa, tetapi masih belajar rotasi.', 'Exceptional reflexes and duels, still learning rotations.'], age: [19, 23], ovr: [65, 71], room: [8, 16], tilt: { mechanics: 9, macro: -9, heroPool: -4, clutch: 3 }, nature: 'AMBITIOUS', ambition: 8, loyalty: 5, work: 13, body: 14, weight: 5 },
  { trait: ['Tiga posisi', 'Three lanes'], story: ['Menggantikan siapa pun yang berhalangan di {tim}, jadi dia belajar tiga posisi sekaligus di {kota}.', 'Stood in for whoever was missing at {tim}, so he learned three lanes in {kota}.'], effect: ['Bisa bermain di tiga lane, cocok untuk skuad tipis.', 'Plays three lanes, ideal for a thin squad.'], age: [19, 24], ovr: [67, 73], room: [3, 10], tilt: { heroPool: 7, macro: 3, mechanics: -4 }, nature: 'LOYAL', ambition: 4, loyalty: 9, work: 15, body: 14, heroes: 5, second: 2, weight: 5 },
  { trait: ['Pekerja sunyi', 'Quiet worker'], story: ['Jarang bicara dan tidak punya media sosial. Pelatih {tim} di {kota} bilang dia selalu datang paling awal.', 'Says little and has no social media. The {tim} coach in {kota} says he is always first to arrive.'], effect: ['Sangat stabil dan jarang bermain buruk, juga jarang jadi bintang.', 'Very steady: seldom bad, seldom the star.'], age: [18, 23], ovr: [67, 73], room: [6, 13], tilt: { consistency: 12, clutch: -6, mechanics: -3 }, nature: 'PROFESSIONAL', ambition: 4, loyalty: 8, work: 19, body: 15, weight: 5 },
  { trait: ['Temperamen panas', 'Hot-headed'], story: ['Dikeluarkan dari {tim} setelah membanting headset di {kota}. Sebulan kemudian mereka kalah tanpa dia.', 'Thrown out of {tim} for smashing a headset in {kota}. A month later they lost without him.'], effect: ['Bisa memenangkan game sendirian atau merusaknya. Hati-hati saat menegurnya.', 'Can win a game alone, or ruin it. Tell him off with care.'], age: [18, 23], ovr: [70, 76], room: [6, 14], tilt: { mechanics: 6, clutch: 5, consistency: -12 }, nature: 'TEMPERAMENTAL', ambition: 8, loyalty: 3, work: 7, body: 13, weight: 5 },
  { trait: ['Spesialis Lord', 'Lord specialist'], story: ['Di turnamen {kota}, dia mencuri {n} Lord dengan {hero} hanya dalam satu akhir pekan untuk {tim}.', 'Stole {n} Lords on {hero} in one weekend in {kota} for {tim}.'], effect: ['Sangat kuat merebut objektif dan tenang di momen besar.', 'Excellent at taking objectives and calm in big moments.'], age: [18, 22], ovr: [67, 74], room: [6, 14], tilt: { macro: 6, clutch: 7, teamfight: -4 }, nature: 'AMBITIOUS', ambition: 7, loyalty: 6, work: 13, body: 13, role: 'JGL', weight: 4 },
  { trait: ['Penjaga carry', 'Carry bodyguard'], story: ['Memilih roamer karena kakaknya bermain gold lane. Keduanya memulai dari {tim} di {kota}.', 'Chose roam because his brother played gold. Both started at {tim} in {kota}.'], effect: ['Pelindung yang cermat dalam teamfight, bukan pembuka serangan.', 'A careful protector in teamfights rather than an initiator.'], age: [18, 23], ovr: [66, 73], room: [5, 13], tilt: { teamfight: 8, consistency: 5, clutch: -5 }, nature: 'LOYAL', ambition: 4, loyalty: 9, work: 15, body: 14, role: 'ROAM', weight: 4 },
  { trait: ['Raja farming', 'Farming king'], story: ['Rata-rata farming tertinggi di liga komunitas {kota}. Lawan {tim} tahu mereka harus menang sebelum menit kedua belas.', 'The best farmer of the {kota} community league. Opponents of {tim} knew they had to win before minute twelve.'], effect: ['Sangat kuat di akhir game, tetapi mudah ditekan di awal.', 'Very strong late, easy to punish early.'], age: [18, 22], ovr: [67, 74], room: [6, 14], tilt: { teamfight: 7, consistency: 3, macro: -7 }, nature: 'EASYGOING', ambition: 6, loyalty: 6, work: 12, body: 12, role: 'GOLD', weight: 4 },
  { trait: ['Tembok EXP', 'Wall of the EXP lane'], story: ['Tidak pernah kalah telak di lane selama satu musim bersama {tim}. Penonton di {kota} memanggilnya tembok.', 'Never lost his lane badly in a season with {tim}. The crowd in {kota} calls him the wall.'], effect: ['Sulit dijatuhkan dan rajin membuka teamfight. Jarang mencetak kill.', 'Hard to bring down and quick to engage. Seldom gets the kill.'], age: [18, 24], ovr: [67, 73], room: [4, 12], tilt: { teamfight: 8, consistency: 6, mechanics: -7 }, nature: 'PROFESSIONAL', ambition: 5, loyalty: 7, work: 15, body: 17, role: 'EXP', weight: 4 },
  { trait: ['Otak mid lane', 'Brains of the mid lane'], story: ['Mencatat posisi semua lawan di buku tulis saat menonton rekaman. Kebiasaan itu dimulai di {tim}, {kota}.', 'Writes down where every opponent stood while watching replays. It began at {tim}, {kota}.'], effect: ['Rotasi dan penempatan skill sangat rapi. Duel satu lawan satu bukan kekuatannya.', 'Very clean rotations and skill placement. One-on-one is not his strength.'], age: [18, 23], ovr: [67, 74], room: [6, 14], tilt: { macro: 9, heroPool: 4, mechanics: -8 }, nature: 'PROFESSIONAL', ambition: 6, loyalty: 6, work: 18, body: 11, role: 'MID', weight: 4 },
  { trait: ['Kreator konten', 'Content creator'], story: ['Punya {n} puluh ribu pengikut dari siaran malamnya di {kota}. Banyak yang ragu dia serius ingin jadi pemain.', 'Has {n} tens of thousands of followers from his night streams in {kota}. Many doubt he really wants to be a player.'], effect: ['Mekanik bagus dan percaya diri, tetapi latihan rutin membuatnya bosan.', 'Good hands and confidence, bored by regular practice.'], age: [19, 24], ovr: [68, 74], room: [3, 11], tilt: { mechanics: 6, clutch: 3, consistency: -8 }, nature: 'ARROGANT', ambition: 6, loyalty: 3, work: 5, body: 9, weight: 5 },
  { trait: ['Anak pulau', 'Island kid'], story: ['Berlatih dengan sinyal seadanya di sekitar {kota} dan sering bermain dengan ping tinggi. Di server lokal dia terasa jauh lebih cepat.', 'Practised on a poor signal around {kota}, often on high ping. On a local server he looks much faster.'], effect: ['Pandai menebak gerakan lawan. Pengalaman turnamennya sangat sedikit.', 'Good at predicting opponents. Very little tournament experience.'], age: [17, 20], ovr: [63, 70], room: [12, 21], tilt: { macro: 4, mechanics: 4, heroPool: -6, consistency: -4 }, nature: 'LOYAL', ambition: 7, loyalty: 9, work: 17, body: 15, weight: 5 },
  { trait: ['Bekas akademi', 'Former academy player'], story: ['Dilepas sebuah akademi tanpa pernah diturunkan. Sejak itu dia bermain untuk {tim} di {kota} dan ingin membuktikan mereka salah.', 'Released by an academy without a single game. Since then he has played for {tim} in {kota} and wants to prove them wrong.'], effect: ['Punya dasar yang rapi dan ambisi besar.', 'Solid basics and a lot of ambition.'], age: [19, 22], ovr: [69, 75], room: [6, 13], tilt: { teamfight: 3, macro: 2, clutch: -2 }, nature: 'AMBITIOUS', ambition: 9, loyalty: 4, work: 15, body: 13, weight: 6 },
  { trait: ['Tubuh rapuh', 'Fragile body'], story: ['Cedera pergelangan tangan menghentikan musim terbaiknya bersama {tim}. Dokter di {kota} sudah mengizinkannya bermain lagi.', 'A wrist injury ended his best season with {tim}. A doctor in {kota} has cleared him to play again.'], effect: ['Kualitasnya di atas pemain tanpa tim lain, tetapi cepat lelah. Atur menit bermainnya.', 'Better than most without a team, but he tires quickly. Manage his minutes.'], age: [20, 24], ovr: [72, 77], room: [3, 9], tilt: { mechanics: 3, teamfight: 2, consistency: -4 }, nature: 'SENSITIVE', ambition: 6, loyalty: 7, work: 14, body: 2, weight: 4 },
  { trait: ['Tidak kenal lelah', 'Never tired'], story: ['Bermain futsal setiap pagi sebelum latihan bersama {tim} di {kota}. Rekan setimnya menyerah mengikutinya.', 'Plays futsal every morning before practice with {tim} in {kota}. His teammates gave up keeping pace.'], effect: ['Tahan jadwal padat dan stabil sampai game terakhir.', 'Copes with a packed schedule and stays steady to the last game.'], age: [18, 23], ovr: [66, 72], room: [5, 12], tilt: { consistency: 7, teamfight: 2, heroPool: -5 }, nature: 'EASYGOING', ambition: 5, loyalty: 7, work: 16, body: 20, weight: 4 },
  { trait: ['Jagoan komunitas', 'Community hero'], story: ['Memenangi {n} turnamen antarkecamatan di sekitar {kota} bersama {tim}. Belum pernah melawan tim MDL.', 'Won {n} district tournaments around {kota} with {tim}. He has never faced an MDL team.'], effect: ['Pemain serba cukup. Potensinya terbatas untuk level MPL.', 'Decent at everything, limited for MPL level.'], age: [20, 26], ovr: [62, 69], room: [1, 6], tilt: { consistency: 2 }, nature: 'EASYGOING', ambition: 3, loyalty: 8, work: 10, body: 12, weight: 6 },
  { trait: ['Pencinta draft', 'Draft nerd'], story: ['Hafal win rate setiap hero dan menyusun draft untuk {tim} sebelum pelatihnya datang ke {kota}.', 'Knows the win rate of every hero and drafted for {tim} before their coach came to {kota}.'], effect: ['Pool hero dan makro bagus. Eksekusinya sering terlambat.', 'Good pool and macro. His execution is often late.'], age: [18, 24], ovr: [65, 71], room: [5, 12], tilt: { heroPool: 9, macro: 5, mechanics: -9 }, nature: 'PROFESSIONAL', ambition: 5, loyalty: 6, work: 16, body: 10, heroes: 5, weight: 4 },
  { trait: ['Agresor awal', 'Early aggressor'], story: ['Rekornya {n} kill dalam lima menit dengan {hero}, disiarkan langsung dari {kota}.', 'His record is {n} kills in five minutes on {hero}, streamed live from {kota}.'], effect: ['Menakutkan di awal game. Makin lama laga, makin besar risikonya.', 'Frightening early. The longer the game, the bigger the risk.'], age: [17, 21], ovr: [68, 74], room: [7, 15], tilt: { mechanics: 8, clutch: 2, teamfight: -6, consistency: -4 }, nature: 'TEMPERAMENTAL', ambition: 8, loyalty: 4, work: 10, body: 13, weight: 5 },
  { trait: ['Anak didik legenda', "A legend's pupil"], story: ['Belajar dari seorang mantan pemain yang membuka kelas di {kota}. {tim} adalah tim pertamanya.', 'Learned from a former player who opened a class in {kota}. {tim} was his first team.'], effect: ['Muda, cerdas, dan matang sebelum waktunya.', 'Young, clever and mature beyond his years.'], age: [16, 19], ovr: [65, 71], room: [15, 22], tilt: { macro: 6, clutch: 3, mechanics: -2 }, nature: 'PROFESSIONAL', ambition: 8, loyalty: 7, work: 18, body: 13, weight: 3 },
  { trait: ['Kerja sampingan', 'Second job'], story: ['Siang bekerja di bengkel di {kota}, malam bermain untuk {tim}. Dia hanya mau berhenti bekerja bila kontraknya jelas.', 'Works in a garage in {kota} by day and plays for {tim} at night. He will only quit with a proper contract.'], effect: ['Setia dan bekerja keras. Waktu latihannya selama ini terbatas.', 'Loyal and hard-working. His practice time has been limited.'], age: [20, 25], ovr: [64, 71], room: [5, 13], tilt: { teamfight: 4, consistency: 2, heroPool: -5 }, nature: 'LOYAL', ambition: 4, loyalty: 10, work: 18, body: 16, weight: 5 },
  { trait: ['Percaya diri berlebih', 'Overconfident'], story: ['Menulis di media sosial bahwa dia lebih baik daripada separuh pemain MPL. {tim} dari {kota} melepasnya minggu berikutnya.', 'Posted that he is better than half the MPL. {tim} from {kota} let him go the next week.'], effect: ['Tidak gentar melawan siapa pun, tetapi sulit menerima kursi cadangan.', 'Fears nobody, and takes the bench badly.'], age: [18, 22], ovr: [68, 74], room: [4, 13], tilt: { clutch: 6, mechanics: 4, macro: -6 }, nature: 'ARROGANT', ambition: 10, loyalty: 2, work: 7, body: 12, weight: 4 }
];

const HABITS: Two[] = [
  ['Selalu memakai jaket yang sama saat bertanding.', 'Always wears the same jacket to matches.'],
  ['Mengunyah permen mint sejak draft sampai base hancur.', 'Chews mints from the draft until a base falls.'],
  ['Menelepon ibunya sebelum setiap laga penting.', 'Calls his mother before every big match.'],
  ['Menyetel lagu dangdut sebelum latihan dimulai.', 'Plays dangdut before practice starts.'],
  ['Menolak duduk di kursi nomor empat.', 'Refuses to sit in chair number four.'],
  ['Mengoleksi casing ponsel dari setiap kota yang dikunjungi.', 'Collects a phone case from every city he visits.'],
  ['Menggambar rute rotasi di telapak tangannya.', 'Draws rotation routes on his palm.'],
  ['Memelihara tiga kucing yang dinamai dari nama hero.', 'Has three cats named after heroes.'],
  ['Makan nasi goreng sebelum bertanding, tanpa pengecualian.', 'Eats fried rice before a match, without exception.'],
  ['Mematikan ponsel pribadinya sehari sebelum laga.', 'Switches his private phone off the day before a match.'],
  ['Bangun pukul lima untuk lari pagi.', 'Gets up at five to run.'],
  ['Menyimpan tiket turnamen pertamanya di dompet.', 'Keeps the ticket of his first tournament in his wallet.'],
  ['Suka memasak untuk seluruh gaming house.', 'Likes to cook for the whole gaming house.'],
  ['Tidak pernah memakai skin saat latihan.', 'Never uses skins in practice.'],
  ['Menulis satu kalimat evaluasi setiap malam.', 'Writes one line of review every night.'],
  ['Bersiul saat timnya unggul.', 'Whistles when his team is ahead.'],
  ['Punya ritual mengetuk meja dua kali sebelum game mulai.', 'Knocks on the table twice before a game.'],
  ['Hanya minum air hangat selama musim berjalan.', 'Drinks only warm water during the season.'],
  ['Membaca komik di sela-sela game.', 'Reads comics between games.'],
  ['Menghafal nama semua penonton tetap timnya.', "Knows the names of his team's regular fans."],
  ['Bermain catur online untuk melatih kesabaran.', 'Plays chess online to train his patience.'],
  ['Selalu memilih sisi kiri bus tim.', 'Always takes the left side of the team bus.'],
  ['Mengirim sebagian hadiahnya untuk sekolah adiknya.', "Sends part of his prize money for his brother's school."],
  ['Mudah tertawa saat gugup.', 'Laughs easily when nervous.'],
  ['Mengganti sensitivitas layar setiap minggu.', 'Changes his screen sensitivity every week.'],
  ['Tidur dengan rekaman pertandingan masih menyala.', 'Falls asleep with replays still running.'],
  ['Bermain gitar untuk menenangkan diri.', 'Plays the guitar to calm down.'],
  ['Menyebut semua pelatih dengan panggilan "Pak".', 'Calls every coach "sir".'],
  ['Mencatat setiap kekalahan di dinding kamarnya.', 'Notes every defeat on his bedroom wall.'],
  ['Punya nazar mencukur rambut bila lolos playoff.', 'Has sworn to shave his head if he reaches the playoffs.'],
  ['Tidak mau memakai nomor atau nama lama timnya.', "Refuses to use anything with his old team's name."],
  ['Rutin mengajar anak-anak bermain di kampungnya.', 'Regularly teaches children in his village to play.'],
  ['Selalu datang dengan dua ponsel cadangan.', 'Always brings two spare phones.'],
  ['Menonton ulang final dunia setiap awal bulan.', 'Rewatches a world final at the start of each month.'],
  ['Menghindari kopi sejak kalah di turnamen pertamanya.', 'Has avoided coffee since losing his first tournament.'],
  ['Menyapa wasit satu per satu sebelum laga.', 'Greets every referee before a match.'],
  ['Berjalan kaki pulang bila bermain buruk.', 'Walks home when he has played badly.'],
  ['Menyimpan catatan kebiasaan setiap lawan.', 'Keeps notes on the habits of every opponent.'],
  ['Hanya mau difoto dari sisi kanan.', 'Only lets himself be photographed from the right.'],
  ['Sering lupa membawa charger.', 'Often forgets his charger.'],
  ['Mendengarkan suara hujan saat pemanasan.', 'Listens to rain sounds while warming up.']
];

const CITIES: Record<Nationality, string[]> = {
  ID: ['Medan', 'Padang', 'Pekanbaru', 'Palembang', 'Bengkulu', 'Bandar Lampung', 'Serang', 'Tangerang', 'Bekasi', 'Depok', 'Bogor', 'Bandung', 'Cirebon', 'Tasikmalaya', 'Garut', 'Tegal', 'Semarang', 'Solo', 'Yogyakarta', 'Magelang', 'Surabaya', 'Malang', 'Kediri', 'Jember', 'Banyuwangi', 'Denpasar', 'Mataram', 'Kupang', 'Pontianak', 'Banjarmasin', 'Balikpapan', 'Samarinda', 'Makassar', 'Palu', 'Kendari', 'Manado', 'Gorontalo', 'Ambon', 'Ternate', 'Jayapura', 'Sorong', 'Batam', 'Jambi', 'Banda Aceh'],
  PH: ['Quezon City', 'Cebu', 'Davao', 'Iloilo', 'Baguio', 'Cagayan de Oro'],
  MY: ['Kuala Lumpur', 'Johor Bahru', 'Ipoh', 'Kuching', 'Kota Kinabalu', 'Melaka']
};

const TEAMS = ['Kopi Pagi Esports', 'Garis Depan', 'Lima Sekawan', 'Warnet Bintang', 'Sinar Timur', 'Rantau Gaming', 'Bukit Barisan', 'Tepi Sungai', 'Anak Kost United', 'Layar Kaca', 'Nusa Raya', 'Pasar Malam', 'Kampung Sebelah', 'Langit Biru', 'Jalur Utara', 'Selat Muda', 'Pos Ronda', 'Tanah Merah', 'Kilat Senja', 'Rumah Kedua'];

const FIRST: Record<Nationality, string[]> = {
  ID: ['Aditya', 'Bagas', 'Candra', 'Dimas', 'Eka', 'Fajar', 'Galih', 'Hendra', 'Irfan', 'Joko', 'Krisna', 'Luthfi', 'Made', 'Naufal', 'Oki', 'Pandu', 'Rizal', 'Satria', 'Taufik', 'Umar', 'Vito', 'Wahyu', 'Yoga', 'Zaki', 'Bayu', 'Danar', 'Gilang', 'Reza'],
  PH: ['Angelo', 'Carlo', 'Emilio', 'Jericho', 'Marvin', 'Paolo', 'Rafael', 'Vince'],
  MY: ['Aiman', 'Danish', 'Faris', 'Hakim', 'Iskandar', 'Syafiq', 'Wei Jian', 'Zul']
};
const LAST: Record<Nationality, string[]> = {
  ID: ['Pratama', 'Saputra', 'Nugroho', 'Wijaya', 'Siregar', 'Hidayat', 'Kurniawan', 'Setiawan', 'Lubis', 'Mahendra', 'Santoso', 'Ramadhan', 'Tanjung', 'Simatupang', 'Permana', 'Firmansyah', 'Halim', 'Wibowo', 'Tarigan', 'Suryadi', 'Pangestu', 'Laksana'],
  PH: ['Alcaraz', 'Bautista', 'Dizon', 'Manalo', 'Navarro', 'Ocampo', 'Salonga'],
  MY: ['Azman', 'Lim', 'Osman', 'Rahim', 'Tan', 'Yusof', 'Zainal']
};

/** All nicknames are invented. Before adding one, run scripts/database-check.mts: it must not belong to a real player. */
const NAMES: Record<Nationality, string[]> = {
  ID: (
    'Sangkur Rawitzz Kelabang Tembaga Lintangg Senjaku Kapass Gerhana Batuapi Kopisusu Tigapagi Angkasaa Cakrawala Guntur7 Badaii Karambit Siluman Ombakk Rimbaa Jagatt ' +
    'Pandawaa Nakulaa Sadewaa Wisangg Abiyasa Palapaa Merapii Semeruu Krakatau Kelimutu Bromoo Ciliwung Kapuas Mahakam Barito Brantas Cisadane Kemarau Hujandini Gerimiss ' +
    'Kabutt Embunpagi Bintangg Komett Meteorr Orionn Nebulaa Antares Siriuss Rigell Altairr Procyon Quasarr Zenithh Kosong8 Nolkoma Tigabelas Satupeluru Empatlima Jarumjam ' +
    'Semenit Larutmalam Begadang Ngantukk Nasgorr Rendangg Seblakk Bakwann Cilokk Klepon Lemperr Getukk Cendoll Terasi Kerupuk Rempeyek Martabakk Ketoprak Baksourat Tekwan ' +
    'Papedaa Vandroz Kyrell Zhevan Ravenka Lexxar Orvynn Thalric Zyvorn Krevaz Faelzo Morvain Quillzz Tarvosz Wrenzo Xalvador Zorvath Brevinn Cadmuzz Elvarro Fenryzz ' +
    'Hextorr Ivarno Jorvikk Kelvrax Lunvarr Anginribut Sepatuhilang Sinyalhijau Layarretak Jempolbesi'
  ).split(' '),
  PH: 'Bagani Tikbalang Lakann Habagat Tadhana Bulkang Kidlatt Alonzz Sinagg Bayaniqt'.split(' '),
  MY: 'Harimauu Kancill Tamingsari Keriss Lembing Hangjebat Rentapp Cempedak'.split(' ')
};

/** The five of the sixteenth MDL club, which stands in for the women's team that plays the real league. */
const CLUB_NAMES: [string, Role][] = [['Arungjeram', 'EXP'], ['Rajawalii', 'JGL'], ['Tintahitam', 'MID'], ['Panahapi', 'GOLD'], ['Benteng10', 'ROAM'], ['Kudalumping', 'JGL']];

export const FICTIONAL_MDL_CLUB = 'MDL_NSM';

export interface FictionalPlayer {
  ign: string;
  nat: Nationality;
  role: Role;
  second: Role[];
  age: number;
  ovr: number;
  pa: number;
  fullName: string;
  city: string;
  team: string;
  heroes: string[];
  clubId: string | null;
  kind: Kind;
  story: Two;
  habit: Two;
}

const HERO_POOL: Record<Role, string[]> = {
  EXP: ['Yu Zhong', 'Arlott', 'Freya', 'Phoveus', 'Terizla', 'Benedetta', 'Cici', 'Lapu-Lapu', 'Ruby', 'Paquito', 'Edith', 'Gloo', 'Uranus'],
  JGL: ['Nolan', 'Ling', 'Hayabusa', 'Suyou', 'Joy', 'Fanny', 'Lancelot', 'Alpha', 'Aulus', 'Barats'],
  MID: ['Zhuxin', 'Valentina', 'Lylia', 'Novaria', 'Pharsa', 'Yve', 'Xavier', 'Selena', 'Kagura', 'Vexana'],
  GOLD: ['Claude', 'Harith', 'Granger', 'Moskov', 'Beatrix', 'Brody', 'Karrie', 'Bruno', 'Natan'],
  ROAM: ['Chou', 'Tigreal', 'Gatotkaca', 'Belerick', 'Mathilda', 'Khufra', 'Atlas', 'Minotaur', 'Hylos', 'Kaja', 'Floryn']
};

function pickFrom<T>(list: T[], rng: () => number): T {
  return list[Math.floor(rng() * list.length)];
}

const between = ([lo, hi]: [number, number], rng: () => number): number => lo + Math.floor(rng() * (hi - lo + 1));

/** Shuffled decks instead of single draws: every kind and habit turns up equally often. */
function deck<T>(list: T[], size: number, rng: () => number): T[] {
  const out: T[] = [];
  while (out.length < size) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    out.push(...copy);
  }
  return out;
}

const fill = (text: string, x: Record<string, string>): string => text.replace(/\{(\w+)\}/g, (_, k: string) => x[k] ?? '');

function build(): FictionalPlayer[] {
  const rng = hashSeed('MPL_DYNASTY_AMATEURS_1');
  const all: [string, Nationality, Role | null, string | null][] = [
    ...(Object.entries(NAMES) as [Nationality, string[]][]).flatMap(([nat, names]) => names.map((n): [string, Nationality, Role | null, string | null] => [n, nat, null, null])),
    ...CLUB_NAMES.map(([n, role]): [string, Nationality, Role | null, string | null] => [n, 'ID', role, FICTIONAL_MDL_CLUB])
  ];
  const kinds = deck(KINDS.flatMap((k) => Array<Kind>(k.weight ?? 5).fill(k)), all.length, rng);
  const habits = deck(HABITS, all.length, rng);
  const roles = deck([...ROLES], all.length, rng);
  const people = new Set<string>();
  return all.map(([ign, nat, wanted, clubId], i) => {
    // A role written into the kind counts unless his club needs another one
    let kind = kinds[i];
    if (wanted && kind.role && kind.role !== wanted) kind = KINDS.find((k) => k.role === wanted) ?? KINDS.find((k) => !k.role)!;
    const role = wanted ?? kind.role ?? roles[i];
    const heroes = deck(HERO_POOL[role], 5, rng).slice(0, kind.heroes ?? 3);
    const city = pickFrom(CITIES[nat], rng);
    const team = pickFrom(TEAMS, rng);
    let fullName = '';
    do fullName = `${pickFrom(FIRST[nat], rng)} ${pickFrom(LAST[nat], rng)}`;
    while (people.has(fullName));
    people.add(fullName);
    const ovr = between(kind.ovr, rng) + (clubId ? 2 : 0);
    const x = { kota: city, tim: team, hero: heroes[0], n: `${3 + Math.floor(rng() * 7)}` };
    return {
      ign,
      nat,
      role,
      second: kind.second ? deck(ROLES.filter((r) => r !== role), 4, rng).slice(0, kind.second) : rng() < 0.2 ? [pickFrom(ROLES.filter((r) => r !== role), rng)] : [],
      age: between(kind.age, rng),
      ovr,
      pa: Math.min(95, ovr + between(kind.room, rng)),
      fullName,
      city,
      team,
      heroes,
      clubId,
      kind,
      story: [fill(kind.story[0], x), fill(kind.story[1], x)],
      habit: habits[i]
    };
  });
}

export const FICTIONAL_PLAYERS: FictionalPlayer[] = build();

/** Home town and habit of a newcomer the game itself creates in later seasons. */
export function newcomerStory(name: string, nat: Nationality): { city: string; habit: Two } {
  const rng = hashSeed(`NEWCOMER_${name}`);
  return { city: pickFrom(CITIES[nat], rng), habit: pickFrom(HABITS, rng) };
}
