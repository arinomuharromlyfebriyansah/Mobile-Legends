/**
 * News and fan reactions (Indonesian, standard register).
 *
 * News format: 'conditions :: judul | isi'. Facts are those of the press room (pressRoom.ts) plus
 * the ones listed in engine/news.ts. Scores are allowed through {skor}. {kutipan} is what the
 * coach really answered at the press conference.
 */
export const OUTLETS = ['Arena Siar', 'Sudut Lane', 'Kolom Esports', 'Meja Redaksi', 'Catatan Draft', 'Lini Masa Esports'] as const;

export const NEWS: Record<string, string[]> = {
  result_win: [
    '{tim} atasi {lawan} {skor} | Kemenangan yang tidak ribut, tetapi tetap dihitung penuh di klasemen.',
    '{tim} tambah satu kemenangan dari {lawan} | Tidak semua bagiannya rapi. Hasilnya tetap rapi.',
    '{lawan} pulang tanpa hasil dari laga melawan {tim} | Skor {skor} menggambarkan jalannya laga dengan cukup jujur.',
    '{tim} menang {skor}, pekerjaan rumah tetap ada | Staf pelatih terlihat masih mencatat ketika pemain sudah bersalaman.',
    'sweep :: {tim} sapu bersih {lawan} | Dua tim masuk ke arena, hanya satu yang benar-benar bermain sesuai rencananya.',
    'sweep :: Tanpa balas: {tim} lewati {lawan} | {lawan} mencoba beberapa cara berbeda. Tidak satu pun bertahan lama.',
    'close :: {tim} menang tipis atas {lawan} | Kedua tim layak pulang dengan kepala tegak. Hanya satu yang pulang dengan kemenangan.',
    'close :: Laga panjang berakhir untuk {tim} | {lawan} memaksa pertandingan sampai game terakhir, lalu kehabisan jawaban.',
    'comeback :: {tim} bangkit setelah kehilangan game pertama | Setelah awal yang buruk, {tim} kembali dari ruang ganti sebagai tim yang berbeda.',
    'comeback :: Sempat goyah, {tim} balikkan keadaan atas {lawan} | Yang berubah bukan hanya draft. Cara mereka duduk di kursi pun berbeda.',
    'opener :: {tim} membuka musim dengan kemenangan | Masih terlalu awal untuk menyimpulkan apa pun, dan pendukungnya tidak peduli.',
    'prevLost :: {tim} balas kekalahan dari {lawan} | Pertemuan sebelumnya masih diingat. Kali ini jalan ceritanya terbalik.',
    'endedLosses>=2 :: {tim} akhirnya menang lagi | Rangkaian hasil buruk itu berhenti di laga melawan {lawan}. Beberapa pemain tampak lebih lega daripada gembira.',
    'winStreak>=3 :: {tim} belum mau berhenti | Lawan berganti, hasilnya sama. {lawan} menjadi nama berikutnya di daftar itu.',
    'starGreat :: {terbaik} memimpin {tim} melewati {lawan} | Hampir setiap perkelahian penting melibatkan namanya.',
    'youngGood :: Pemain muda {tim} mencuri perhatian | {muda} bermain seolah sudah bertahun-tahun ada di panggung ini.',
    'playoff :: {tim} lewati {lawan} di babak gugur | Tekanannya terlihat di wajah semua orang, kecuali di papan skor.',
    'intl :: {tim} menang di panggung internasional | {lawan} datang dengan nama besar. {tim} datang dengan persiapan.'
  ],
  ex_haunts: [
    '{mantan} tersenyum paling lebar | {lawan} mengalahkan {tim}, dan mantan pemain mereka ada di tengah hampir semua perkelahian penting.',
    'Pembalasan kecil {mantan} | Dia dijual oleh {tim}. Malam ini dia menjawabnya bersama {lawan}.'
  ],
  ex_beaten: [
    '{tim} redam {mantan} | Mantan pemain itu datang dengan sesuatu untuk dibuktikan. {lawan} tetap pulang tanpa kemenangan.',
    'Reuni yang pahit untuk {mantan} | Dia menyalami bekas rekannya satu per satu setelah {lawan} kalah.'
  ],
  result_loss: [
    '{tim} takluk dari {lawan} {oskor} | Ada saat ketika laga ini terlihat bisa dimenangkan. Saat itu tidak berlangsung lama.',
    '{lawan} terlalu rapi untuk {tim} | Setiap kesalahan {tim} dibalas, dan jumlah kesalahannya tidak sedikit.',
    '{tim} pulang dengan tangan kosong | Hasil melawan {lawan} meninggalkan lebih banyak pertanyaan daripada jawaban.',
    'swept :: {tim} tidak mendapat satu game pun dari {lawan} | Bangku pelatih {tim} sunyi sejak pertengahan game pertama.',
    'swept :: {lawan} menang mudah atas {tim} | Dua game, dua cerita yang hampir sama.',
    'close :: {tim} kalah tipis di game terakhir | Jaraknya hanya satu keputusan. Papan klasemen tidak mencatat jarak seperti itu.',
    'blownLead :: {tim} unggul lebih dulu, {lawan} yang menang | Setelah game pertama, tidak ada yang mengira malam ini akan berakhir begini.',
    'opener :: Awal musim yang pahit untuk {tim} | {lawan} merusak rencana pembukaan {tim}. Masih ada banyak waktu untuk memperbaikinya.',
    'bigLoss :: {tim} tersandung lawan di papan bawah | Tidak banyak yang memasang {lawan} sebagai pemenang. {tim} juga tidak, dari cara mereka bermain.',
    'lossStreak=2 :: {tim} kalah lagi | Satu kekalahan bisa disebut kebetulan. Yang kedua mulai membutuhkan penjelasan.',
    'lossStreak>=3 :: Rangkaian kekalahan {tim} berlanjut | {lawan} menjadi tim berikutnya yang memanfaatkan keadaan itu.',
    'endedWins>=3 :: {lawan} hentikan laju {tim} | Rangkaian kemenangan itu harus berakhir di suatu tempat. {lawan} yang memilih tempatnya.',
    'slump :: {terburuk} masih mencari bentuk terbaiknya | Kekalahan dari {lawan} menambah sorotan kepadanya, adil atau tidak.',
    'starBenched :: Nama {cadangan} kembali disebut setelah {tim} kalah | Pendukung bertanya mengapa dia hanya menonton dari pinggir panggung.',
    'playoff :: {lawan} mengalahkan {tim} di babak gugur | Pemain {tim} masih duduk di kursinya ketika lampu panggung mulai diredupkan.',
    'intl :: {tim} belum menemukan jawaban di panggung internasional | {lawan} bermain dengan tempo yang jarang ditemui di liga sendiri.'
  ],
  derby_win: [
    '{tim} menangkan laga klasik atas {lawan} | Skornya {skor}. Pendukung {tim} akan mengulangnya setidaknya sampai pertemuan berikutnya.',
    'Laga klasik menjadi milik {tim} | {lawan} meninggalkan panggung dengan cepat. Tribun seberang tidak ikut pulang.',
    'sweep :: Laga klasik yang berat sebelah: {tim} {skor} {lawan} | Yang ditunggu berminggu-minggu selesai lebih cepat dari perkiraan.',
    'comeback :: {tim} balikkan laga klasik melawan {lawan} | Setelah game pertama, tribun {tim} sempat diam. Setelah itu tidak lagi.'
  ],
  derby_loss: [
    '{lawan} menangkan laga klasik, {tim} tertunduk | Skor {oskor} akan sering muncul di kolom komentar pekan ini.',
    'Laga klasik lepas dari tangan {tim} | Kalah dari tim lain bisa dilupakan. Kalah dari {lawan} biasanya tidak.',
    'swept :: {lawan} tidak memberi satu game pun dalam laga klasik | Beberapa pendukung {tim} sudah berjalan ke pintu keluar sebelum game kedua selesai.'
  ],
  upset_win: [
    'Kejutan pekan ini: {tim} tumbangkan {lawan} | Di atas kertas ini tidak seharusnya terjadi. {tim} rupanya tidak membaca kertas itu.',
    '{lawan} tersandung {tim} | Tim papan atas itu terlihat bingung sejak game pertama dan tidak pernah benar-benar pulih.'
  ],
  streak_win: [
    '{tim} tak terhentikan: {beruntun} kemenangan beruntun | Pertanyaannya bukan lagi apakah mereka bagus, tetapi siapa yang bisa menghentikan mereka.',
    '{beruntun} kemenangan beruntun untuk {tim} | {lawan} mencoba memutusnya dan pulang dengan catatan yang sama seperti yang lain.'
  ],
  pressure: [
    'Kursi pelatih {tim} mulai panas | Manajemen belum berkomentar. Diamnya manajemen jarang menjadi kabar baik.',
    'Masa depan pelatih {tim} dipertanyakan | Kekalahan dari {lawan} menambah daftar yang sudah cukup panjang.'
  ],
  // --- Ucapan pelatih yang menjadi berita ---
  quote_promise: [
    'Pelatih {tim}: "{kutipan}" | Ucapan itu kini tercatat. Klasemen yang akan mengujinya.',
    '"{kutipan}" | Pelatih {tim} memasang target di depan wartawan. Pendukung sudah menyimpan rekamannya.'
  ],
  quote_needle: [
    'Pelatih {tim} soal {lawan}: "{kutipan}" | Kubu {lawan} belum menanggapi. Pertemuan berikutnya akan menarik.',
    '"{kutipan}" | Kalimat pelatih {tim} itu cepat menyebar, terutama di kalangan pendukung {lawan}.'
  ],
  quote_blame: [
    '"{kutipan}" | Pelatih {tim} tidak melindungi pemainnya di depan kamera. Suasana ruang ganti kini menjadi pertanyaan.',
    'Pelatih {tim} menunjuk pemainnya: "{kutipan}" | Beberapa pemain meninggalkan arena tanpa berhenti di depan wartawan.'
  ],
  quote_own: [
    '"{kutipan}" | Pelatih {tim} memilih mengambil tanggung jawab, sesuatu yang tidak selalu terdengar setelah kekalahan.',
    'Pelatih {tim} pasang badan: "{kutipan}" | Para pemain mendengar kalimat itu dari lorong.'
  ],
  quote_vow: [
    'Pelatih {tim} belum selesai dengan {lawan}: "{kutipan}" | Pertemuan berikutnya sudah ditandai di kalender banyak orang.',
    '"{kutipan}" | Kekalahan dari {lawan} rupanya tidak akan cepat dilupakan di kubu {tim}.'
  ],
  quote_backed: [
    'Pelatih {tim} membela {subjek}: "{kutipan}" | Kini giliran {subjek} menjawab di atas panggung.',
    '"{kutipan}" | Pelatih {tim} berdiri di belakang {subjek} ketika banyak orang memilih menjauh.'
  ],
  mind_success: [
    '{lawan} terpancing ucapan pelatih {tim} | Latihan terakhir mereka dikabarkan berlangsung dengan suasana tegang.',
    'Ucapan pelatih {tim} mengusik {lawan} | Seharusnya mereka membahas draft. Yang dibahas justru satu kalimat dari konferensi pers.'
  ],
  mind_fail: [
    '{lawan} membalas ucapan pelatih {tim} | Mereka memilih menjawab di Land of Dawn, dan terdengar bersungguh-sungguh.',
    'Sindiran pelatih {tim} menjadi bahan bakar {lawan} | Potongan wawancaranya dikabarkan diputar di ruang latihan mereka.'
  ],
  // --- Liga ---
  league_streak: [
    '{klub} mencatat {beruntun} kemenangan beruntun | Tim lain mulai menjadikan mereka patokan saat menyusun rencana.',
    '{beruntun} kemenangan tanpa putus untuk {klub} | Belum ada yang menemukan cara memperlambat mereka.',
    'Siapa yang bisa menahan {klub}? | Sudah {beruntun} seri mereka lewati tanpa kalah.'
  ],
  league_end: [
    'Laju {klub} terhenti setelah {beruntun} kemenangan | Mereka mengaku sudah lama lupa rasanya kalah.',
    '{klub} akhirnya kalah | Rangkaian {beruntun} kemenangan itu selesai. Seluruh liga ikut bernapas lega.'
  ],
  league_crisis: [
    'Krisis di {klub} makin dalam | Kemenangan menjadi barang langka, dan pertanyaan soal pelatih mulai terdengar.',
    '{klub} belum menemukan jalan keluar | Setiap pekan rencananya baru, hasilnya lama.'
  ],
  league_leader: [
    '{klub} ambil alih puncak klasemen | Posisi itu lebih mudah direbut daripada dijaga. Sekarang giliran mereka merasakannya.',
    'Puncak klasemen berganti pemilik: {klub} | Tim yang sebelumnya di atas kini harus melihat ke depan, bukan ke belakang.',
    '{klub} memimpin liga | Mereka tidak banyak bicara soal gelar. Klasemen yang bicara untuk mereka.'
  ],
  user_leader: [
    '{tim} naik ke puncak klasemen | Mulai pekan depan, semua tim akan bermain lebih keras melawan mereka.',
    'Puncak klasemen kini milik {tim} | Pendukungnya sudah menyimpan tangkapan layar, untuk berjaga-jaga.'
  ],
  user_drop: [
    '{tim} terlempar dari zona playoff | Masih ada waktu, tetapi tidak lagi sebanyak yang mereka kira.',
    'Zona playoff menjauh dari {tim} | Setiap hasil tim lain kini ikut menentukan nasib mereka.'
  ]
};

/** Invented fan accounts. */
export const FAN_NAMES = [
  'Tribun Utara', 'Baris Ketiga', 'Penjaga Turret', 'Kopi Tengah Malam', 'Suara Semak', 'Pemburu Buff',
  'Layar Retak', 'Pulang Larut', 'Kursi Plastik', 'Radio Lane', 'Payung Biru', 'Wave Terakhir',
  'Sinyal Merah', 'Ruang Tamu', 'Tiket Terusan', 'Nasi Bungkus'
] as const;

/** Format: 'conditions :: text'. Fans may contradict each other; they never insult anyone. */
export const FAN_VOICES: Record<'win' | 'loss', string[]> = {
  win: [
    'Menang tetap menang. Besok aku masuk kerja dengan senyum.',
    'Aku menonton sambil berdiri sejak game pertama. Kakiku pegal, tetapi puas.',
    'Permainannya belum sempurna, dan justru itu yang membuatku optimistis.',
    'Tolong jangan membuat jantungku bekerja sekeras itu setiap pekan.',
    'Rotasinya lebih rapi dari biasanya. Pelatihnya mendengarkan kritik rupanya.',
    'Akhirnya aku bisa membuka kolom komentar tanpa takut.',
    'Jangan dulu bicara gelar. Bicara makan malam dulu, aku lupa makan karena menonton.',
    'sweep :: Bersih, cepat, dan aku masih sempat tidur cukup. Terima kasih, {tim}.',
    'sweep :: {lawan} datang hanya untuk berfoto rupanya.',
    'close :: Game terakhir itu mengurangi umurku.',
    'comeback :: Aku mematikan siaran setelah game pertama. Jangan ada yang memberi tahu {tim}.',
    'comeback :: Tim yang dulu pasti sudah menyerah setelah game pertama. Tim yang ini tidak.',
    'derby :: Aku punya tetangga pendukung {lawan}. Malam ini jendelaku kubuka lebar-lebar.',
    'derby :: Musim boleh berakhir hari ini, dan aku sudah puas.',
    'upset :: Semua orang menertawakan tebakanku tadi pagi. Sekarang giliranku.',
    'winStreak>=3 :: Aku mulai memakai kaus yang sama setiap laga. Belum kucuci sejak rangkaian ini dimulai.',
    'winStreak>=3 :: Pelan-pelan aku mulai berani melihat jadwal playoff.',
    'endedLosses>=2 :: Aku hampir lupa seperti apa rasanya. Ternyata masih enak.',
    'endedLosses>=2 :: Satu kemenangan tidak menghapus semuanya, tetapi malam ini aku mau pura-pura.',
    'starGreat :: {terbaik} bermain lapar sekali hari ini. Jangan diberi makan dulu.',
    'starGreat :: Kalau {terbaik} main seperti ini terus, sisakan satu piala untuknya.',
    'youngGood :: {muda} masih semuda itu dan sudah setenang itu. Aku di usianya masih lupa membawa kunci rumah.',
    'starBenched :: Senang menang, tetapi aku tetap bertanya. Ke mana {cadangan}?',
    'fansAngry :: Bagus. Sekarang ulangi sepuluh kali lagi, baru aku percaya.',
    'fansAngry :: Aku masih marah, hanya saja malam ini lebih pelan.',
    'promised :: Target yang diucapkan pelatih itu mulai terdengar masuk akal.',
    'opener :: Satu laga, satu kemenangan. Aku sudah memesan tiket sampai akhir musim.',
    'playoff :: Tanganku masih gemetar saat menulis ini.',
    'vowKept :: Pelatih kita berjanji akan membalas {lawan}, dan dia menepatinya.'
  ],
  loss: [
    'Aku tidak marah. Aku hanya akan diam sampai besok siang.',
    'Kita kalah, dan bagian terburuknya, kita memang pantas kalah.',
    'Tolong ada yang menjelaskan draft itu kepadaku pelan-pelan.',
    'Ada bagian yang bagus. Aku menontonnya ulang supaya tidak lupa.',
    'Besok aku tetap memakai jersey. Itu saja yang bisa kulakukan.',
    'Permainannya tidak buruk, tetapi klasemen tidak punya kolom untuk itu.',
    'Semoga pemainnya tidak membaca komentar malam ini. Istirahat saja dulu.',
    'swept :: Aku baru selesai membuat mi, laganya sudah berakhir.',
    'swept :: Tidak satu game pun. Aku bahkan tidak tahu harus marah pada bagian mana.',
    'close :: Lebih baik kalah telak daripada kalah seperti ini. Yang ini akan kupikirkan semalaman.',
    'blownLead :: Kita sudah menang satu game. Setelah itu siapa yang mematikan listrik di kepala mereka?',
    'derby :: Kalah dari siapa saja boleh. Dari {lawan} jangan.',
    'derby :: Aku tidak akan membuka ponsel sampai pekan depan. Teman-temanku mendukung {lawan}.',
    'bigLoss :: Tim yang di bawah kita saja bisa menang. Siapa lagi yang belum?',
    'lossStreak>=2 :: Aku mulai hafal wajah pemain setelah kalah. Itu bukan kebanggaan.',
    'lossStreak>=3 :: Aku masih datang setiap pekan. Entah setia, entah keras kepala.',
    'lossStreak>=3 :: Sudah waktunya ada yang berubah. Aku tidak peduli apa, asal berubah.',
    'endedWins>=3 :: Rangkaian kemenangan selesai. Tidak apa-apa, kita mulai lagi pekan depan.',
    'slump :: Beri {terburuk} waktu. Kita dulu juga memuji dia saat bagus.',
    'slump :: Aku menyukai {terburuk}, tetapi dia butuh istirahat satu dua laga.',
    'starBenched :: {cadangan} duduk di pinggir panggung sementara kita kalah. Aku tidak paham.',
    'blamedRecently :: Pemain disalahkan di depan umum, lalu kita kalah lagi. Aku tidak terkejut.',
    'fansHappy :: Satu kekalahan tidak mengubah apa pun. Aku masih percaya tim ini.',
    'fansAngry :: Aku mau bicara langsung dengan siapa pun yang menyusun rencana itu.',
    'promiseBroken :: Ada yang masih ingat target {janji} itu? Aku ingat.',
    'opener :: Baru satu laga. Tarik napas. Baru satu laga.',
    'playoff :: Terima kasih untuk musim ini, apa pun kelanjutannya. Mataku pedih karena layar, tentu saja.',
    'mindPlayed :: Mungkin lain kali jangan menyindir {lawan} sebelum bertanding.'
  ]
};

/** Reactions to what the coach said, used when the answer becomes news. */
export const FAN_ON_QUOTES: Record<string, string[]> = {
  promise: ['Sudah kusimpan tangkapan layarnya. Kita lihat akhir musim.', 'Akhirnya ada pelatih yang berani menyebut target.', 'Aku suka keberaniannya. Aku juga takut dengan keberaniannya.'],
  needle: ['Pelatih kita tidak bisa diam, dan aku menyukainya.', 'Semoga permainannya setajam mulutnya.', 'Pendukung {lawan} sudah memenuhi kolom komentar. Bagus.'],
  blame: ['Ucapan seperti itu seharusnya tetap di ruang ganti.', 'Kejam, tetapi ada benarnya.', 'Kalau aku pemainnya, aku tidak akan tidur nyenyak malam ini.'],
  own: ['Jarang ada pelatih yang mengaku salah. Hormat.', 'Mengaku salah itu baik. Tidak mengulanginya lebih baik lagi.', 'Setidaknya dia tidak mencari kambing hitam.'],
  vow: ['Catat tanggal pertemuan berikutnya. Aku datang.', 'Aku suka tim yang tidak mudah lupa.', 'Janji seperti ini yang membuatku tetap membeli tiket.'],
  backed: ['Bagus. {subjek} butuh mendengar itu.', 'Aku setuju dibela, asal dia juga membalasnya di panggung.', 'Pelatih yang membela pemainnya selalu mendapat nilai lebih dariku.']
};
