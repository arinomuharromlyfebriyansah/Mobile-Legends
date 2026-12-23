/**
 * Inbox letters (Indonesian, standard register, first person "aku").
 *
 * Each topic has one sender with one voice. `again` counts earlier letters on the same topic and
 * person within three weeks, so a repeated problem is answered with a different tone.
 * Numbers and gameplay effects do not belong here: pass them as chips.
 */
export type SenderId = 'board' | 'assistant' | 'analyst' | 'physio' | 'scout' | 'pr' | 'player' | 'league' | 'finance' | 'facility';

export interface LetterDef {
  when?: string;
  title: string;
  body: string;
}

export interface LetterTopic {
  sender: SenderId;
  lines: LetterDef[];
}

export const INBOX_TOPICS: Record<string, LetterTopic> = {
  // ===== FISIOTERAPIS: tenang, soal tubuh, makin tegas bila diabaikan =====
  burnout: {
    sender: 'physio',
    lines: [
      { title: '{pemain} perlu berhenti sejenak', body: '{pemain} menyelesaikan laga tadi dengan sisa tenaga terakhirnya. Pergelangan tangannya kaku dan reaksinya akan terlambat selama sepekan. Dua hari tanpa scrim sudah banyak membantu.' },
      { title: 'Hasil pemeriksaan {pemain}', body: 'Pemeriksaan {pemain} sudah selesai. Tidak ada cedera berat, tetapi tubuhnya meminta jeda. Bila tetap dimainkan, aku tidak bisa menjanjikan kondisi yang sama pada akhir pekan.' },
      { title: 'Tangan {pemain} kelelahan', body: '{pemain} mengaku baik-baik saja. Tangannya mengatakan hal lain. Kurangi jam latihannya pekan ini, lalu kita lihat lagi.' },
      { when: 'again>=1', title: '{pemain} kelelahan lagi', body: 'Ini kali kedua dalam waktu dekat untuk {pemain}. Pekan lalu masih bisa dianggap kebetulan. Sekarang tidurnya ikut terganggu. Aku membutuhkan keputusan Coach hari ini.' },
      { when: 'again>=1', title: 'Peringatan yang sama untuk {pemain}', body: 'Aku menulis hal yang sama beberapa waktu lalu. {pemain} belum benar-benar pulih, lalu kembali dipaksa. Tubuh tidak bisa ditawar terus-menerus.' },
      { when: 'othersTired>=2', title: 'Bukan hanya {pemain}', body: '{pemain} yang tumbang lebih dulu, tetapi ada pemain lain yang menyusul bila jadwal latihan tidak dikurangi. Aku menyarankan satu hari libur untuk seluruh tim.' },
      { when: 'mainstay', title: 'Soal {pemain} dan menit bermainnya', body: 'Aku tahu {pemain} sulit digantikan. Justru karena itu dia harus diistirahatkan sekarang, bukan nanti ketika playoff sudah dekat.' }
    ]
  },
  burnout_clear: {
    sender: 'physio',
    lines: [
      { title: '{pemain} sudah pulih', body: 'Pemeriksaan terakhir {pemain} bersih. Gerak tangannya normal dan tidurnya kembali teratur. Dia boleh berlatih penuh mulai besok.' },
      { title: 'Lampu hijau untuk {pemain}', body: '{pemain} siap bermain. Aku hanya meminta satu hal: jangan langsung diberi dua sesi scrim pada hari pertama.' },
      { title: 'Kabar baik soal {pemain}', body: 'Pagi ini {pemain} menyelesaikan seluruh tes tanpa keluhan. Dia bahkan bertanya kapan jadwal scrim berikutnya.' },
      { when: 'again>=1', title: '{pemain} pulih, dengan catatan', body: '{pemain} kembali sehat. Mengingat ini bukan yang pertama, beban latihannya sebaiknya dinaikkan bertahap. Aku akan memantaunya setiap pagi.' }
    ]
  },

  // ===== PEMAIN: menulis langsung =====
  bench_complaint: {
    sender: 'player',
    lines: [
      { title: 'Soal menit bermain', body: 'Coach, sudah {beruntun} seri aku hanya menonton. Aku datang ke sini untuk bermain. Bila posisiku memang sudah berubah, lebih baik dikatakan terus terang.' },
      { title: 'Boleh bicara sebentar?', body: 'Aku tidak ingin membuat suasana buruk. Tetapi duduk selama {beruntun} seri membuatku bertanya apakah masih ada tempat untukku di tim ini.' },
      { when: 'trait=ARROGANT', title: 'Ini tidak masuk akal', body: '{beruntun} seri di bangku cadangan, padahal semua orang tahu siapa yang seharusnya bermain. Mainkan aku, atau biarkan tim lain yang melakukannya.' },
      { when: 'trait=TEMPERAMENTAL', title: 'Aku sudah cukup sabar', body: 'Jangan minta aku tersenyum di bangku cadangan untuk keempat kalinya. Aku ingin jawaban, bukan alasan soal rotasi.' },
      { when: 'trait=SENSITIVE', title: 'Apakah aku melakukan kesalahan?', body: 'Coach, apakah ada yang salah dengan permainanku? Tidak ada yang menjelaskan apa pun. Aku jadi sulit tidur memikirkannya.' },
      { when: 'trait=PROFESSIONAL', title: 'Permintaan penjelasan', body: 'Aku tetap berlatih seperti biasa dan akan terus begitu. Namun, setelah {beruntun} seri tanpa bermain, aku perlu tahu apa yang harus kuperbaiki. Bila tidak ada, aku ingin membicarakan pilihan lain.' },
      { when: 'trait=LOYAL', title: 'Aku masih ingin di sini', body: 'Tim ini rumahku, jadi menulis ini tidak mudah. Tetapi aku tidak bisa membantu dari bangku cadangan. Beri aku satu kesempatan, Coach.' },
      { when: 'trait=AMBITIOUS', title: 'Karierku tidak menunggu', body: 'Setiap pekan tanpa bermain adalah pekan yang hilang. Aku ingin menjadi yang terbaik di posisiku, dan itu tidak terjadi sambil duduk.' },
      { when: 'trait=LEADER', title: 'Bicara apa adanya', body: 'Pemain lain mulai bertanya kepadaku, dan aku tidak punya jawaban. Ini bukan hanya soal menit bermainku. Ruang ganti perlu mendengar alasannya dari Coach.' },
      { when: 'trait=EASYGOING', title: 'Biasanya aku tidak begini', body: 'Coach tahu aku jarang mengeluh. Kalau aku sampai menulis, artinya ini sudah terlalu lama. Mari cari jalan keluarnya.' }
    ]
  },
  complaint_settled: {
    sender: 'player',
    lines: [
      { title: 'Terima kasih sudah bicara', body: 'Sekarang aku mengerti alasannya. Aku menarik permintaan pindahku. Tolong jangan biarkan ucapan tadi hanya menjadi ucapan.' },
      { title: 'Baik, aku percaya', body: 'Pembicaraan tadi membantu. Aku akan menunggu giliran, asalkan giliran itu benar-benar datang dalam beberapa seri ke depan.' },
      { when: 'trait=ARROGANT', title: 'Kita lihat saja', body: 'Penjelasannya bisa kuterima. Tiga seri. Setelah itu aku akan bertanya lagi.' },
      { when: 'trait=SENSITIVE', title: 'Aku merasa lebih tenang', body: 'Aku sempat mengira tidak diinginkan lagi. Terima kasih sudah menjelaskannya langsung, Coach.' }
    ]
  },
  chat_clash: {
    sender: 'assistant',
    lines: [
      { title: '{pemain} meminta dijual', body: '{pemain} keluar dari ruangan Coach tanpa bicara kepada siapa pun, lalu meminta namanya dimasukkan ke daftar transfer. Beri waktu sehari, kemudian ajak bicara lagi dengan tenang soal perannya.' },
      { title: 'Pembicaraan tadi berakhir buruk', body: 'Aku sempat menyusul {pemain} di lorong. Dia merasa tidak didengar dan ingin pergi. Menurutku ini masih bisa diperbaiki, tetapi tidak dengan nada yang sama.' },
      { when: 'again>=1', title: '{pemain} semakin menjauh', body: 'Ini bukan pertengkaran pertama. Pemain lain mulai memilih pihak. Mungkin lebih baik aku ikut duduk pada pembicaraan berikutnya.' }
    ]
  },
  bid_rejected: {
    sender: 'player',
    lines: [
      { title: 'Tentang tawaran {klub}', body: 'Aku mendengar tawaran {klub} ditolak. Kesempatan seperti itu tidak datang setiap tahun. Setidaknya aku berharap diajak bicara lebih dulu.' },
      { title: 'Aku kecewa', body: '{klub} menginginkanku, dan aku mengetahuinya dari orang lain. Aku akan tetap bekerja, tetapi jangan minta aku berpura-pura senang.' }
    ]
  },
  new_hero: {
    sender: 'assistant',
    lines: [
      { title: '{pemain} menguasai {hero}', body: 'Setelah berhari-hari mengulang kombinasi yang sama, {pemain} akhirnya nyaman memakai {hero}. Coach boleh memasukkannya ke rencana draft.' },
      { title: 'Pilihan baru untuk draft', body: '{pemain} meminta satu sesi tambahan dengan {hero} dan hasilnya memuaskan. Lawan belum pernah melihatnya memakai hero itu.' },
      { title: '{hero} milik {pemain}', body: 'Tiga scrim terakhir {pemain} memakai {hero}, dan tidak satu pun terlihat dipaksakan. Aku menganggapnya siap.' },
      { when: 'metaHero', title: '{pemain} siap dengan {hero}', body: '{hero} sedang kuat di patch ini, dan sekarang {pemain} bisa memainkannya. Lawan harus memilih: membuang ban atau menanggung akibatnya.' }
    ]
  },

  // ===== MANAJEMEN: formal, dingin, bicara soal target dan citra =====
  board_warning: {
    sender: 'board',
    lines: [
      { title: 'Pertemuan dengan pemilik klub', body: 'Aku baru saja keluar dari rapat dengan pemilik. Hasil belakangan ini sulit dijelaskan, dan kesabaran mereka mulai menipis. Dalam beberapa laga ke depan, kami perlu melihat perubahan yang nyata.' },
      { title: 'Posisi Coach sedang dibahas', body: 'Lebih baik kabar ini datang dariku daripada dari media: masa depan Coach masuk agenda rapat. Belum ada keputusan. Hasil di lapangan yang akan menentukannya.' },
      { when: 'lossStreak>=3', title: 'Setelah {kalahBeruntun} kekalahan', body: '{kalahBeruntun} kekalahan beruntun tidak bisa lagi disebut nasib buruk. Sponsor mulai bertanya dan aku kehabisan jawaban. Tolong berikan aku satu yang bisa kusampaikan.' },
      { when: 'again>=1', title: 'Peringatan terakhir', body: 'Kita sudah pernah membicarakan ini. Waktu itu aku meminta perubahan dan yang datang hanyalah penjelasan. Setelah surat ini, aku tidak bisa lagi membela Coach di ruang rapat.' }
    ]
  },
  board_derby_win: {
    sender: 'board',
    lines: [
      { title: 'Malam yang baik untuk klub', body: 'Pemilik klub menonton sampai selesai, dan itu jarang terjadi. Kemenangan atas {lawan} berarti lebih dari satu angka di klasemen. Sampaikan terima kasih kami kepada para pemain.' },
      { title: 'Setelah kemenangan atas {lawan}', body: 'Dua sponsor menelepon sebelum aku sampai di rumah. Hasil seperti ini memudahkan pekerjaanku. Semoga tidak hanya sekali.' },
      { when: 'again>=1', title: '{lawan} kalah lagi', body: 'Menang dua kali atas rival dalam satu musim akan diingat pendukung lebih lama daripada posisi akhir. Manajemen sangat puas.' },
      { when: 'boardLow', title: 'Tepat pada waktunya', body: 'Aku tidak akan menyembunyikannya: pertemuan pekan ini tadinya akan berjalan sulit. Kemenangan atas {lawan} mengubah suasananya. Pertahankan.' }
    ]
  },
  board_derby_loss: {
    sender: 'board',
    lines: [
      { title: 'Hasil yang sulit dijelaskan', body: 'Aku duduk di samping salah satu sponsor sepanjang laga melawan {lawan}. Percakapan kami berhenti di game kedua.' },
      { title: 'Tentang laga melawan {lawan}', body: 'Kekalahan bisa kami terima. Kekalahan dari {lawan} selalu lebih mahal. Telepon kantor berbunyi sejak pagi dan tidak satu pun membawa kabar baik.' },
      { title: 'Pendukung menunggu jawaban', body: 'Laga itu yang paling ditunggu pendukung, dan hasilnya mengecewakan. Manajemen berharap persiapan untuk pertemuan berikutnya dimulai lebih awal.' },
      { when: 'again>=1', title: 'Dua kali dari lawan yang sama', body: 'Dua pertemuan dengan {lawan}, dua kekalahan. Pemilik klub menanyakan alasannya, dan aku ingin jawabannya datang langsung dari Coach.' }
    ]
  },
  board_welcome: {
    sender: 'board',
    lines: [
      { title: 'Selamat datang di {tim}', body: 'Kontrak sudah ditandatangani dan ruang kerja sudah disiapkan. Anggaran transfer ada di tangan Coach selama bursa dibuka. Target kami jelas: {target}. Selebihnya kami serahkan kepada Coach.' },
      { title: 'Awal yang baru di {tim}', body: 'Nama Coach dipilih dari daftar yang cukup panjang. Kami menginginkan {target}, dan bursa transfer adalah kesempatan pertama untuk mendekatinya.' }
    ]
  },
  board_review_good: {
    sender: 'board',
    lines: [
      { title: 'Evaluasi akhir musim', body: 'Target utama tercapai. Rapat hari ini berlangsung singkat, dan itu pertanda baik. Rencana Coach untuk bursa transfer mendapat dukungan penuh.' },
      { title: 'Hasil rapat manajemen', body: 'Tidak banyak yang perlu diperdebatkan musim ini. Apa yang diminta sudah diberikan. Silakan mulai menyusun daftar pemain untuk musim depan.' }
    ]
  },
  board_review_bad: {
    sender: 'board',
    lines: [
      { title: 'Evaluasi akhir musim', body: 'Target utama tidak tercapai. Coach tetap mendapat kesempatan, tetapi rapat berikutnya tidak akan membahas alasan yang sama. Satu kegagalan lagi dan keputusannya bukan lagi milikku.' },
      { title: 'Musim yang tidak sesuai rencana', body: 'Kami memilih melanjutkan kerja sama, dan pilihan itu tidak diambil dengan suara bulat. Gunakan bursa transfer sebaik mungkin.' }
    ]
  },
  board_sacked: {
    sender: 'board',
    lines: [
      { title: 'Keputusan mengenai kontrak Coach', body: 'Rapat sudah selesai dan keputusannya bulat. {tim} mengakhiri kerja sama dengan Coach. Terima kasih atas pekerjaan yang sudah diberikan. Beberapa klub lain sedang mencari pelatih, dan aku bersedia memberikan rekomendasi.' }
    ]
  },
  facility_done: {
    sender: 'facility',
    lines: [
      { title: '{fasilitas} selesai diperbarui', body: 'Tukang terakhir pulang tadi malam. {fasilitas} bisa dipakai mulai hari ini. Catnya masih sedikit berbau, jadi biarkan jendelanya terbuka.' },
      { title: 'Pekerjaan di {fasilitas} rampung', body: 'Semua peralatan sudah diuji dan berfungsi. Para pemain sudah mengintip sejak kemarin, jadi jangan terlalu lama menutup pintunya.' }
    ]
  },

  // ===== ASISTEN: jembatan ke ruang ganti =====
  mood_losing: {
    sender: 'assistant',
    lines: [
      { when: 'lossStreak=2', title: 'Dua kekalahan, satu meja yang sunyi', body: 'Mereka menonton ulang laga tadi tanpa diminta, dan itu bagus. Mereka melakukannya tanpa saling bicara, dan itu yang perlu diperbaiki.' },
      { when: 'lossStreak>=3', title: 'Mereka butuh kemenangan kecil', body: 'Tidak harus di pertandingan. Kemenangan di scrim ringan pun akan membantu. Sekarang setiap kesalahan terasa seperti bukti bahwa mereka memang buruk.' },
      { when: 'lossStreak>=5', title: 'Aku mulai khawatir', body: '{kalahBeruntun} kekalahan. Ada pemain yang bertanya apakah susunannya akan dibongkar. Aku tidak punya jawaban, dan mereka melihatnya di wajahku.' },
      { when: 'lossStreak=2', title: 'Suasana setelah dua kekalahan', body: 'Makan malam tadi lebih sepi dari biasanya. Belum ada yang saling menyalahkan, tetapi semua orang menghitung. Satu sesi kebersamaan mungkin lebih berguna daripada scrim tambahan.' },
      { when: 'lossStreak=2', title: 'Pemain mulai ragu', body: 'Dalam scrim tadi mereka menunggu perintah untuk hal yang biasanya otomatis. Itu tanda ragu, bukan tanda malas. Latihan yang sederhana akan membantu.' },
      { when: 'lossStreak>=3', title: 'Kita perlu bicara soal ruang ganti', body: '{kalahBeruntun} kekalahan membuat ruang ganti terbagi. Sebagian ingin membahas semuanya, sebagian lagi tidak ingin membahas apa pun. Mereka perlu mendengar satu suara, dan sebaiknya itu suara Coach.' },
      { when: 'lossStreak>=3 blamedRecently', title: 'Ucapan di depan media', body: 'Para pemain membaca apa yang Coach katakan kepada wartawan. Tidak ada yang membahasnya di depanku, dan justru itu yang mengkhawatirkan. Bicaralah dengan mereka sebelum laga berikutnya.' },
      { when: 'lossStreak>=3 ownCount>=1', title: 'Mereka masih bersama Coach', body: 'Ketika Coach mengambil tanggung jawab di depan media, beberapa pemain justru merasa malu. Tadi mereka meminta sesi tambahan tanpa disuruh. Belum terlambat untuk membalikkan keadaan.' }
    ]
  },
  mood_winning: {
    sender: 'assistant',
    lines: [
      { title: 'Suasana sedang bagus', body: 'Tidak ada yang terlambat latihan pekan ini, bahkan yang biasanya terlambat. Kemenangan memang jam beker terbaik. Aku akan tetap mengawasi siapa yang mulai merasa terlalu nyaman.' },
      { title: 'Percaya diri, mungkin terlalu percaya diri', body: 'Dalam scrim tadi dua pemain mencoba hal yang tidak akan mereka coba bulan lalu. Satu berhasil, satu berakhir lucu. Sebaiknya kakinya tetap menapak tanah.' },
      { when: 'winStreak>=5', title: '{menangBeruntun} kemenangan dan satu kekhawatiran', body: 'Aku tidak ingin merusak suasana, tetapi tidak ada yang mencatat saat evaluasi kemarin. Mereka pikir tidak ada yang perlu diperbaiki. Lawan berikutnya pasti berpikir sebaliknya.' }
    ]
  },
  opponent_preview: {
    sender: 'analyst',
    lines: [
      { title: 'Catatan tentang {lawan}', body: '{lawan} bermain dengan gaya {gaya}. Titik terlemah mereka ada di {lane}. Artinya, tekanan di area itu lebih menguntungkan daripada mengejar pertempuran di tempat lain.' },
      { title: 'Sebelum bertemu {lawan}', body: 'Aku menonton ulang beberapa laga {lawan}. Kebiasaan mereka mudah dikenali: {gaya}. Jalur {lane} paling sering terlambat mendapat bantuan.' },
      { title: 'Ringkasan lawan berikutnya', body: 'Singkatnya: {lawan}, gaya {gaya}, dan paling rapuh di {lane}. Rencana lengkapnya bisa disusun di menu Taktik.' },
      { when: 'prevLost', title: '{lawan}, kali kedua', body: 'Pada pertemuan sebelumnya {lawan} menang, dan cara mereka bermain belum banyak berubah: {gaya}. Yang harus berubah adalah kami. Aku menyarankan memulai dari {lane}.' },
      { when: 'prevWon', title: '{lawan} akan datang berbeda', body: 'Rencana yang mengalahkan {lawan} sudah mereka pelajari. Gaya dasarnya masih {gaya}, tetapi jangan berharap jebakan yang sama berhasil dua kali. Jalur {lane} tetap layak diserang.' },
      { when: 'oppStreak>=4', title: '{lawan} sedang sulit dihentikan', body: '{lawan} datang dengan {oppBeruntun} kemenangan beruntun. Itu bukan keberuntungan. Mereka konsisten dengan gaya {gaya}. Celah paling masuk akal ada di {lane}.' },
      { when: 'oppBottom', title: 'Jangan tertipu klasemen', body: '{lawan} ada di papan bawah, tetapi beberapa kekalahan mereka sangat tipis. Gaya {gaya} tetap berbahaya bila dibiarkan. Selesaikan lewat {lane} selagi awal.' },
      { when: 'oppTop', title: 'Lawan terberat sejauh ini', body: '{lawan} memimpin klasemen karena jarang membuat kesalahan. Menunggu mereka keliru bukan rencana. {lane} satu-satunya jalur tempat mereka terlihat manusiawi.' }
    ]
  },
  dev_report: {
    sender: 'assistant',
    lines: [
      { title: 'Perkembangan pemain', body: 'Catatan bulan ini sudah kurangkum. Kemajuan terbesar ada pada {atas}. Rinciannya ada di bawah.' },
      { title: 'Rapor latihan', body: 'Kalau harus memilih satu nama bulan ini, aku memilih {atas}. Yang lain bergerak dengan kecepatan masing-masing.' },
      { when: 'declining', title: 'Perkembangan pemain, dengan catatan', body: '{atas} terus berkembang, sedangkan {bawah} berjalan di tempat. Mungkin fokus latihannya perlu diganti.' },
      { when: 'flat', title: 'Bulan yang tenang', body: 'Tidak ada lompatan besar bulan ini. Itu tidak selalu buruk, tetapi beberapa pemain muda butuh tantangan baru.' }
    ]
  },

  // ===== PEMANDU BAKAT: antusias, suka membandingkan, tidak pernah menjamin =====
  scout_report: {
    sender: 'scout',
    lines: [
      { when: 'verdict=STAR', title: 'Aku menemukan seseorang: {pemain}', body: 'Aku menonton {pemain} beberapa kali untuk memastikan mataku tidak keliru. Dia belum jadi, tetapi yang seperti ini jarang muncul. Kalau kami tidak bergerak, klub lain akan melakukannya.' },
      { when: 'verdict=STAR', title: '{pemain} layak dikejar', body: '{pemain} membaca permainan lebih cepat daripada orang seusianya. Masih banyak yang mentah. Aku tetap ingin namanya ada di urutan teratas daftar kami.' },
      { when: 'verdict=READY', title: '{pemain} siap dimainkan', body: 'Tidak perlu menunggu lama untuk {pemain}. Dia bisa masuk ke tim utama dan langsung berguna. Harganya mungkin mencerminkan hal itu.' },
      { when: 'verdict=READY', title: 'Laporan tentang {pemain}', body: '{pemain} tidak bermain untuk sorotan kamera, dan mungkin karena itu jarang dibicarakan. Kemampuannya cukup untuk panggung ini sekarang juga.' },
      { when: 'verdict=PROSPECT', title: '{pemain}, untuk nanti', body: 'Belum sekarang. Beri {pemain} waktu dan pelatih yang sabar, lalu kita bicara lagi musim depan. Bahannya ada.' },
      { when: 'verdict=PROSPECT', title: 'Prospek: {pemain}', body: 'Dari tiga laga yang kutonton, {pemain} tampil baik dua kali dan menghilang sekali. Untuk pemain yang masih belajar, itu wajar.' },
      { when: 'verdict=NO', title: '{pemain} belum memenuhi syarat', body: 'Aku sudah menonton cukup banyak. {pemain} pemain yang baik, tetapi tidak lebih baik dari yang kami miliki. Waktuku lebih berguna untuk nama lain.' },
      { when: 'verdict=NO', title: 'Tidak untuk {pemain}', body: 'Rekaman terbaiknya memang menarik. Sisanya tidak. Aku menyarankan mencoret {pemain} dari daftar.' }
    ]
  },
  mdl_spotlight: {
    sender: 'scout',
    lines: [
      { title: 'Nama dari MDL: {pemain}', body: 'Babak pertama MDL sudah selesai dan satu nama terus muncul di catatanku: {pemain} dari {klub}. Coach sebaiknya menonton sendiri sebelum semua orang melakukannya.' },
      { title: '{pemain} mencuri perhatian di MDL', body: 'Aku datang untuk menonton orang lain dan pulang membicarakan {pemain}. Dia bermain untuk {klub}, setidaknya untuk saat ini.' }
    ]
  },

  // ===== HUMAS =====
  press_post: {
    sender: 'pr',
    lines: [
      { when: 'won', title: 'Lampu kamera sudah menyala', body: 'Hasil yang baik membuat pekerjaanku ringan. Tinggal dua pertanyaan, lalu Coach bisa pulang. {wartawan} sudah menyiapkan yang pertama.' },
      { when: 'won', title: 'Dua pertanyaan sebelum pulang', body: 'Aku menahan mereka sampai Coach siap. Kebanyakan ingin tahu bagaimana {lawan} dikalahkan. Jawab seperlunya, sisanya biarkan menjadi rahasia.' },
      { when: 'won', title: 'Catatan sebelum konferensi pers', body: '{wartawan} biasanya memulai dengan pujian, lalu berpindah ke hal yang lebih sulit. Coach sudah terbiasa dengan itu.' },
      { when: 'won', title: 'Kursi Coach sudah disiapkan', body: 'Media datang dengan suasana hati yang baik setelah laga melawan {lawan}. Manfaatkan selagi bisa.' },
      { when: 'won sweep', title: 'Tidak banyak yang bisa mereka keluhkan', body: 'Setelah kemenangan sebersih itu, wartawan kesulitan mencari pertanyaan yang tajam. Aku yakin {wartawan} tetap menemukannya.' },
      { when: 'won close', title: 'Mereka ingin tahu soal game terakhir', body: 'Hampir semua pertanyaan yang masuk membahas game penentuan melawan {lawan}. Coach boleh memilih seberapa banyak yang ingin dibagikan.' },
      { when: '!won', title: 'Ruang konferensi agak dingin', body: 'Tidak ada yang tersenyum ketika aku lewat tadi. {wartawan} mendapat giliran pertama. Tarik napas dulu, tidak perlu terburu-buru.' },
      { when: '!won', title: 'Lebih baik dihadapi hari ini', body: 'Semakin lama ditunda, semakin panjang daftar pertanyaannya. Dua jawaban sudah cukup untuk menutup laga melawan {lawan}.' },
      { when: '!won', title: 'Pertanyaan setelah kekalahan', body: 'Aku sudah membaca beberapa pertanyaan yang masuk. Tidak semuanya ramah, tetapi semuanya wajar. Kursi Coach tersedia sampai tiga hari.' },
      { when: '!won', title: 'Media sudah berkumpul', body: 'Pemain sudah kuminta langsung ke bus, jadi semua mikrofon mengarah ke Coach. Mereka terutama ingin membahas laga melawan {lawan}.' },
      { when: '!won close', title: 'Kekalahan tipis, pertanyaan panjang', body: 'Karena hasilnya setipis itu, semua orang punya teori. {wartawan} bahkan membawa catatan menit demi menit.' },
      { when: '!won swept', title: 'Hari yang berat untuk bicara', body: 'Aku menawarkan untuk mengirim asisten, tetapi media akan menganggapnya sebagai jawaban. Keputusan ada di tangan Coach.' },
      { when: 'won', title: 'Media menunggu setelah laga melawan {lawan}', body: 'Suasana di ruang konferensi cukup hangat. {wartawan} sudah duduk di baris depan. Bila Coach berhalangan, asisten bisa menggantikan, meskipun media tidak menyukainya.' },
      { when: 'won', title: 'Beberapa pertanyaan soal kemenangan tadi', body: 'Kali ini pertanyaannya seharusnya menyenangkan. {wartawan} meminta giliran pertama. Kursi disediakan sampai tiga hari ke depan.' },
      { when: 'won upset', title: 'Ruang konferensi mendadak penuh', body: 'Tadi pagi hanya empat kursi yang terisi. Setelah mengalahkan {lawan}, kami harus menambah satu baris. Semua ingin mendengar dari Coach.' },
      { when: '!won', title: 'Konferensi pers setelah laga melawan {lawan}', body: 'Aku sudah meminta mereka bersikap wajar, tetapi tidak bisa menjanjikannya. {wartawan} akan bertanya lebih dulu. Jawaban singkat tetap lebih baik daripada kursi kosong.' },
      { when: '!won', title: 'Media ingin penjelasan', body: 'Hasil tadi menimbulkan banyak pertanyaan. Kalau Coach tidak hadir dalam tiga hari, asisten akan maju, dan beritanya mungkin tentang ketidakhadiran itu.' },
      { when: '!won lossStreak>=3', title: 'Bersiaplah untuk pertanyaan sulit', body: 'Judul beritanya sudah ditulis sebelum Coach bicara. Satu jawaban yang jujur mungkin bisa mengubahnya. {wartawan} datang membawa catatan panjang.' },
      { when: 'derby won', title: 'Semua ingin bicara soal {lawan}', body: 'Belum pernah aku menerima permintaan wawancara sebanyak ini. Nikmati malam ini, tetapi hati-hati: ucapan tentang {lawan} akan disimpan orang lama sekali.' },
      { when: 'derby !won', title: 'Setelah kekalahan dari {lawan}', body: 'Pendukung akan menonton konferensi ini lebih teliti daripada pertandingannya. Satu kalimat untuk mereka akan sangat berarti.' }
    ]
  },
  press_pre: {
    sender: 'pr',
    lines: [
      { title: 'Beberapa menit untuk media', body: 'Laga melawan {lawan} sudah mengisi semua halaman depan. Media hanya butuh sedikit bahan bakar tambahan.' },
      { when: 'prevLost', title: 'Mereka akan menanyakan pertemuan terakhir', body: 'Kekalahan dari {lawan} pasti diungkit. Coach bisa menjadikannya beban atau bahan bakar. Media akan menulis keduanya dengan senang hati.' },
      { title: 'Wawancara sebelum laga melawan {lawan}', body: 'Media meminta beberapa menit sebelum pertemuan dengan {lawan}. Apa pun yang diucapkan akan sampai ke kubu mereka malam ini juga.' },
      { title: 'Mikrofon sudah menyala untuk laga berikutnya', body: 'Laga melawan {lawan} selalu menjual koran. Mereka mencari satu kalimat untuk dijadikan judul. Coach bebas memberikannya, atau tidak.' },
      { when: 'needled', title: 'Mereka belum melupakan ucapan Coach', body: 'Komentar Coach tentang {lawan} masih beredar. Wartawan pasti mengungkitnya. Sebaiknya jawabannya disiapkan dari sekarang.' }
    ]
  },
  story_good: {
    sender: 'pr',
    lines: [
      { title: '{judul}', body: 'Pemilik kedai di dekat ruang latihan menempel berita ini di kacanya. Pemain mendapat minuman gratis hari ini.' },
      { title: '{judul}', body: 'Aku mengirim tautannya ke grup tim. Tidak ada yang membalas, tetapi semua orang sudah membacanya.' },
      { when: 'fansHappy', title: '{judul}', body: 'Akun resmi tim kebanjiran pesan sejak berita ini terbit. Beberapa pendukung sudah meminta jadwal jumpa penggemar.' },
      { title: '{judul}', body: 'Beritanya positif, dan untuk sekali ini kutipannya juga benar.' },
      { title: '{judul}', body: 'Berita ini dibagikan lebih banyak daripada biasanya, dan sebagian besar komentarnya ramah. Aku menyimpan beberapa untuk ditunjukkan kepada pemain.' },
      { title: '{judul}', body: 'Judulnya bagus, fotonya lebih bagus lagi. Tim media ingin memakai momen ini untuk mengajak pendukung datang pekan depan.' },
      { title: '{judul}', body: 'Untuk pertama kalinya pekan ini, kolom komentar bisa dibaca tanpa menarik napas panjang.' }
    ]
  },
  story_bad: {
    sender: 'pr',
    lines: [
      { title: '{judul}', body: 'Aku sudah meminta satu koreksi kecil, dan mereka menolaknya. Isinya memang tidak salah, hanya saja tidak enak dibaca.' },
      { title: '{judul}', body: 'Ada dua media lain yang akan menulis hal serupa besok. Setelah itu biasanya mereda dengan sendirinya.' },
      { title: '{judul}', body: 'Orang tua salah satu pemain menelepon setelah membaca berita ini. Aku menenangkannya. Mungkin Coach bisa melakukan hal yang sama di ruang ganti.' },
      { title: '{judul}', body: 'Komentarnya terbelah: setengah marah, setengah masih membela. Selama masih ada yang membela, keadaannya belum buruk.' },
      { title: '{judul}', body: 'Berita ini sudah tersebar luas. Aku menyarankan tidak menanggapinya. Hasil di laga berikutnya akan menjawab lebih baik.' },
      { title: '{judul}', body: 'Potongan video dari laga itu mulai dijadikan bahan lelucon. Kebanyakan masih ringan. Pemain sebaiknya tidak membuka ponsel malam ini.' },
      { when: 'fansAngry', title: '{judul}', body: 'Pendukung sedang marah, dan berita ini menambah bahan. Bila Coach ingin bicara langsung kepada mereka, aku bisa menyiapkan sesi singkat.' }
    ]
  },

  // ===== LIGA: administratif, netral =====
  patch: {
    sender: 'analyst',
    lines: [
      { title: '{versi}: {namaPatch}', body: '{ringkas} Daftar lengkap hero yang berubah ada di bawah. Aku menyarankan meninjau ulang prioritas ban sebelum laga pertama.' },
      { when: 'nerfed', title: '{versi} mengganggu rencana kami', body: '{ringkas} Bagi kami, bagian terpenting adalah {heroNerf}: hero itu dilemahkan, padahal {pemilikHero} sering mengandalkannya. Artinya, penggantinya harus dilatih sejak pramusim.' }
    ]
  },
  cup_start: {
    sender: 'league',
    lines: [
      { title: 'Pre-Season Cup dan MDL dimulai', body: 'Pre-Season Cup berlangsung pada pekan pramusim dan diikuti empat tim. Hasilnya tidak memengaruhi klasemen, tetapi memberi waktu bermain bersama sebelum pekan pertama. MDL Indonesia berjalan setiap pekan pada periode yang sama.' }
    ]
  },
  cup_result: {
    sender: 'assistant',
    lines: [
      { when: 'outcome=CHAMPION', title: 'Trofi pertama musim ini', body: 'Memang hanya pramusim, tetapi lihat wajah mereka ketika mengangkat trofi itu. Tim ini mulai terasa seperti satu tim.' },
      { when: 'outcome=CHAMPION', title: 'Juara Pre-Season Cup', body: 'Pialanya kecil dan sudah diletakkan di meja makan. Yang lebih penting, para pemain mulai saling mengerti tanpa banyak bicara.' },
      { when: 'outcome=RUNNER_UP', title: 'Kalah di final, tetapi berguna', body: '{juara} lebih baik di final. Tidak ada yang terlalu sedih, dan aku menganggapnya wajar untuk pramusim. Kekompakan kami jelas bertambah.' },
      { title: 'Pramusim selesai lebih cepat', body: 'Perjalanan kami di Pre-Season Cup berhenti di semifinal, dan {juara} yang mengangkat trofi. Setidaknya kesalahan itu muncul sekarang, ketika belum ada yang menghitungnya.' }
    ]
  },
  mdl_champion: {
    sender: 'league',
    lines: [
      { title: '{klub} menjuarai MDL Indonesia', body: '{klub} memenangi Grand Final dengan skor {skor}. Selamat kepada seluruh pemain dan staf. Penghargaan individu diumumkan bersamaan dengan pesan ini.' }
    ]
  },
  intl_qualified: {
    sender: 'league',
    lines: [
      { when: 'userIn', title: '{tim} berangkat ke {ajang}', body: '{juara} dan {runner} mewakili Indonesia di {ajang}. Jadwal keberangkatan dan daftar lawan akan menyusul. Selamat bertanding.' },
      { title: 'Wakil Indonesia di {ajang}', body: '{juara} dan {runner} mewakili Indonesia di {ajang}. Mereka akan menghadapi juara dari Filipina, Malaysia, dan kawasan lain.' }
    ]
  },
  awards: {
    sender: 'league',
    lines: [
      { title: 'Penghargaan akhir musim', body: 'Musim reguler dan playoff sudah selesai. Berikut penerima penghargaan musim ini. Terima kasih kepada semua tim yang berpartisipasi.' }
    ]
  },
  coach_moves: {
    sender: 'league',
    lines: [
      { when: 'userMove', title: 'Pergantian Coach berdampak ke klub lain', body: 'Penunjukan pelatih baru di satu klub menggerakkan beberapa kursi lain. Berikut urutannya.' },
      { title: 'Pergantian pelatih di MPL ID', body: 'Beberapa klub mengumumkan pergantian pelatih. Berikut urutannya.' }
    ]
  },

  // ===== KEUANGAN DAN TRANSFER =====
  contracts_expiring: {
    sender: 'finance',
    lines: [
      { title: 'Kontrak yang akan habis', body: 'Beberapa kontrak mendekati akhir. Tanpa perpanjangan, para pemain itu bisa pergi tanpa biaya. Pembicaraannya bisa dimulai dari menu Keuangan.' },
      { when: 'free', title: 'Kontrak yang sudah habis', body: 'Ada kontrak yang tidak lagi tersisa satu musim pun. Bila tidak ditangani sekarang, klub kehilangan pemainnya tanpa menerima apa pun.' }
    ]
  },
  signing: {
    sender: 'finance',
    lines: [
      { title: '{pemain} resmi bergabung', body: 'Semua dokumen {pemain} dari {klub} sudah lengkap. Dia menanyakan jam latihan sebelum menanyakan tanggal gajian. Menurutku itu pertanda baik.' },
      { title: 'Kesepakatan dengan {klub} selesai', body: '{pemain} menandatangani kontrak siang ini. Nomor punggung dan kursi latihannya sudah disiapkan. Rinciannya ada di bawah.' }
    ]
  },
  bid_in: {
    sender: 'finance',
    lines: [
      { title: '{klub} menginginkan {pemain}', body: 'Tawaran resmi untuk {pemain} masuk pagi ini. {klub} terdengar serius. Coach bisa menerima, menaikkan harga, atau menolaknya di menu bursa transfer.' },
      { title: 'Tawaran untuk {pemain}', body: '{klub} menghubungi kami soal {pemain}. Angkanya layak dipertimbangkan, tetapi keputusannya tetap di tangan Coach.' },
      { when: 'mainstay', title: '{klub} mengincar pemain kunci', body: '{klub} menawar {pemain}. Aku tahu jawabannya mungkin tidak. Tetap saja, tawaran sebesar ini harus Coach lihat sendiri.' }
    ]
  },
  season_accounts: {
    sender: 'finance',
    lines: [
      { when: 'profit', title: 'Laporan keuangan akhir musim', body: 'Musim ini ditutup dengan keuntungan. Sebagian sudah dialihkan ke anggaran transfer. Rinciannya ada di bawah.' },
      { title: 'Laporan keuangan akhir musim', body: 'Pengeluaran musim ini lebih besar daripada pemasukan. Klub masih mampu menanggungnya, tetapi tidak untuk selamanya. Mohon dipertimbangkan saat bursa dibuka.' }
    ]
  },
  contract_renewed: {
    sender: 'finance',
    lines: [
      { title: '{pemain} bertahan', body: '{pemain} menandatangani kontrak baru dan keluar ruangan sambil tersenyum. Satu urusan selesai.' },
      { title: 'Kontrak baru untuk {pemain}', body: 'Pembicaraan dengan {pemain} berjalan lancar. Tanda tangannya sudah kering, dan rinciannya ada di bawah.' }
    ]
  }
};
