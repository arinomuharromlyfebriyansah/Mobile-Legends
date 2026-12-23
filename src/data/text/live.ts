/**
 * Live match commentary and coach shouts (Indonesian, standard register, neutral commentator).
 *
 * Format: 'conditions :: text'. Facts and slots: engine/commentary.ts. U = the user's team, O = the
 * opponent. Numbers go to chips next to the line. {pelaku}/{korban} are the players who really got
 * the kill and the death, {hero}/{heroKorban} their heroes; use them only in `kill.*` lines.
 */
export const LIVE_LINES: Record<string, string[]> = {
  start: [
    'Kedua tim keluar dari base. {tim} melawan {lawan}, dan permainan resmi dimulai.',
    'Layar terbuka, minion berjalan. Selamat datang di Land of Dawn.',
    'Headset terpasang, tribun mulai tenang. Permainan dimulai.',
    'firstGame derby :: Dua tim yang tidak pernah saling menyukai kini berhadapan. {tim} melawan {lawan}.',
    'firstGame playoff :: Panggung babak gugur, lampu paling terang musim ini. Permainan dimulai.',
    'decider :: Seri imbang, dan hanya tersisa satu game. Pemenangnya mengambil semuanya.',
    'matchpoint :: {tim} tinggal membutuhkan satu game lagi. {lawan} bermain untuk bertahan hidup.',
    'matchpointAgainst :: {tim} tidak punya ruang untuk kalah lagi. Semuanya dipertaruhkan di game ini.',
    'underdog firstGame :: Sedikit yang menjagokan {tim} hari ini. Mereka sendiri tampaknya tidak peduli.',
    'favorite firstGame :: {tim} datang sebagai unggulan. Tugas {lawan} adalah membuat mereka tidak nyaman.'
  ],
  timeout: [
    'Coach meminta waktu. Kelima pemain {tim} melepas tangan dari layar dan mendengarkan.',
    'Permainan berhenti atas permintaan {tim}. Ada sesuatu yang ingin diubah.',
    'behind :: Coach menghentikan permainan sebelum keadaan makin jauh. {tim} butuh napas.',
    'ahead :: {tim} sedang unggul, tetapi Coach tetap meminta waktu. Dia melihat sesuatu yang tidak disukainya.',
    'late :: Jeda di fase akhir. Satu keputusan di ruang kedap suara itu bisa menentukan game.'
  ],
  stance: [
    'Coach mengubah gaya bermain {tim}. Kelima pemain menyesuaikan posisi.',
    'Pendekatan {tim} berganti di tengah permainan. {lawan} belum tentu menyadarinya.',
    'behind :: Rencana awal ditinggalkan. {tim} mencoba cara lain untuk masuk kembali ke permainan.'
  ],
  focus: [
    'Perhatian {tim} bergeser ke lane {lane}. {fokus} akan mendapat lebih banyak bantuan.',
    'Coach meminta rotasi diarahkan ke lane {lane}. Giliran {fokus} yang diandalkan.',
    '{roam} berpindah sisi. Mulai sekarang lane {lane} menjadi pusat permainan {tim}.'
  ],
  plan: [
    'Instruksi baru dari Coach sudah sampai ke telinga pemain.',
    'Ada perubahan rencana dari bangku pelatih {tim}.',
    '{roam} mengulang instruksi Coach kepada yang lain. Rencananya berubah.',
    'Coach menyesuaikan rencana. {tim} mengatur ulang posisi mereka di peta.'
  ],

  // --- Teriakan pelatih ---
  'shout.FOCUS_OBJ': [
    'Coach meminta semua mata ke objektif. {jgl} langsung bergerak ke arah pit.',
    '"Lupakan kill, ambil objektifnya." {roam} memasang penglihatan lebih awal.',
    'Suara Coach terdengar sampai baris depan. Objektif berikutnya tidak boleh lepas.'
  ],
  'shout.CALM': [
    '"Pelan-pelan. Tidak ada yang harus dikejar." {tim} mundur dan menata ulang.',
    'Coach menurunkan tempo. Suara di headset {tim} kembali satu per satu, tidak lagi bersahutan.',
    'behind :: "Satu wave dulu, baru kita pikirkan sisanya." Pemain {tim} mengangguk.'
  ],
  'shout.ALL_IN': [
    '"Masuk sekarang, jangan tunggu mereka." {tim} menaikkan tempo.',
    'Coach melepas remnya. {fokus} yang pertama melangkah maju.',
    'late :: "Tidak ada lagi yang perlu disimpan." {tim} mencari perkelahian berikutnya.'
  ],
  'shout.PRAISE': [
    '"Bagus, lanjutkan persis seperti itu." Beberapa pemain {tim} tersenyum tipis.',
    'Coach bertepuk tangan dari pinggir panggung. {tim} bermain makin yakin.',
    'ahead :: "Itu yang kita latih. Jangan ubah apa pun." {tim} menjaga ritmenya.'
  ],
  'shout.DEMAND': [
    '"Kalian lebih baik dari ini, dan kalian tahu itu." {jgl} menegakkan duduknya.',
    'Coach menepuk dinding pembatas. {tim} seperti baru terbangun.',
    'behind :: "Mereka sudah merayakan. Hentikan itu." Tatapan pemain {tim} berubah.'
  ],
  'shout.bad_lead': [
    'Coach memuji permainan tim, padahal {tim} sedang tertinggal. Beberapa pemain saling pandang.',
    'Pujian itu datang pada saat yang keliru. {roam} terdengar bertanya apa maksudnya.'
  ],
  'shout.bad_behind': [
    'Coach menuntut lebih, padahal {tim} sudah unggul jauh. Pemain terlihat terganggu.',
    'Teguran itu terasa berlebihan untuk tim yang sedang memimpin. {fokus} menggelengkan kepala.'
  ],

  // --- Peringatan dan pergantian fase ---
  turtle_soon: [
    '{ljgl} sudah terlihat bergerak ke bawah. {jgl} mengikutinya dari sisi lain. Turtle sebentar lagi.',
    '{roam} meninggalkan lane lebih awal untuk menjaga jalan masuk ke pit.',
    'Kedua Mid mulai mendorong wave supaya bebas bergerak. Turtle hampir muncul.',
    'Tidak ada yang mau terlambat ke sungai. Turtle berikutnya sudah dekat.',
    '{lroam} mengintip dari semak, {roam} mengintip balik. Keduanya menunggu Turtle.',
    'Turtle akan muncul sebentar lagi. Kedua jungler mulai membersihkan sisi sungai.',
    '{jgl} dan {ljgl} sama-sama mendekat ke pit. Turtle hampir muncul.',
    'Peta mulai menyempit ke arah sungai. Semua menunggu Turtle.',
    'behind :: Turtle berikutnya penting untuk {tim}. Mereka tidak bisa membiarkan jaraknya melebar.',
    'ahead :: {tim} memimpin, dan Turtle berikutnya bisa memperlebar jarak itu.'
  ],
  lord_soon: [
    '{mid} dan {gold} merapatkan jarak. Setengah menit menuju Lord.',
    '{lawan} mulai mengirim pemain ke sekitar pit. {tim} tidak mau kalah cepat.',
    'Lord hampir muncul. Tidak ada lagi yang berani berjalan sendirian.',
    '{roam} masuk ke semak dekat pit dan mulai mencari penglihatan. Lord sebentar lagi muncul.',
    'Tribun mulai berdiri. Lord sebentar lagi hadir di peta.',
    'baseLowU :: Base {tim} sudah retak, dan sekarang Lord akan muncul. Ini saat yang berbahaya.',
    'baseLowO :: Base {lawan} hampir habis. Satu Lord bisa mengakhiri game ini.',
    'late :: Lord di fase ini bukan hanya membuka lane. Siapa yang mendapatkannya bisa langsung menang.',
    'even :: Gold hampir sama, dan Lord hampir muncul. Tidak ada saat yang lebih tegang dari ini.'
  ],
  phase_mid: [
    'Fase lane berakhir. Mulai sekarang kedua tim bergerak sebagai kelompok.',
    'Permainan memasuki fase tengah. Peta terbuka, dan kesalahan mulai mahal harganya.',
    'ahead :: {tim} menutup fase awal dengan keunggulan. Sekarang keunggulan itu harus menjadi turret.',
    'behind :: Fase awal menjadi milik {lawan}. {tim} harus mencari cara memperlambat permainan.',
    'even :: Fase awal selesai tanpa pemenang yang jelas. Semuanya masih terbuka.'
  ],
  phase_late: [
    'Memasuki fase akhir. Satu perkelahian yang salah bisa menutup game.',
    'Item hampir lengkap, waktu respawn makin panjang. Sekarang setiap kematian terasa berat.',
    'ahead :: {tim} masuk ke fase akhir dengan keunggulan. Tugasnya tinggal satu, menyelesaikan.',
    'behind :: {tim} berhasil membawa game ini ke fase akhir. Di sini gold tidak lagi menentukan segalanya.',
    'even :: Setelah sekian lama, jaraknya nyaris tidak ada. Fase akhir akan memutuskan.',
    'decider :: Fase akhir di game penentuan. Tidak ada yang duduk lagi di tribun.'
  ],
  flow_U: [
    'Pergerakan {tim} terlihat menyatu. Setiap panggilan dijawab dalam sekejap.',
    '{tim} sedang menemukan ritmenya, dan {lawan} mulai terlambat setengah langkah.',
    'Komunikasi {tim} terdengar rapi. Mereka tiba di mana-mana lebih dulu.',
    'behind :: Angkanya belum terlihat, tetapi permainan {tim} mulai membaik.'
  ],
  flow_O: [
    '{lawan} bermain sangat kompak saat ini. {tim} harus memutus ritme itu.',
    'Setiap rotasi {lawan} tepat waktu. {tim} selalu datang saat semuanya sudah selesai.',
    'Kendali permainan sedang ada di tangan {lawan}.',
    'ahead :: {tim} masih unggul, tetapi {lawan} mulai menentukan ke mana permainan berjalan.'
  ],

  // --- Turtle ---
  turtle_trade: [
    '{tim} merelakan Turtle dan mengambil turret di sisi seberang. Pertukaran yang adil.',
    '{lawan} mendapat Turtle, {tim} mendapat turret. Kedua pelatih mungkin sama-sama puas.',
    'Tidak ada perkelahian di sungai. {tim} memilih meruntuhkan turret selagi {lawan} sibuk di pit.'
  ],
  turtle_steal: [
    '{jgl} masuk sendirian, menekan Retribution, dan keluar membawa Turtle. {lawan} tidak percaya.',
    'Turtle sudah hampir menjadi milik {lawan}. Lalu {jgl} datang.',
    'Satu Retribution dari {jgl}, dan seluruh usaha {lawan} di pit hilang begitu saja.'
  ],
  turtle_steal_fail: [
    '{jgl} mencoba mencuri dari balik dinding, tetapi {ljgl} lebih cepat. Turtle untuk {lawan}.',
    'Percobaan mencuri itu tidak berhasil. Setidaknya {tim} tidak kehilangan banyak.',
    '{ljgl} sudah menduga kedatangan {jgl}. Turtle aman di tangan {lawan}.'
  ],
  turtle_dance: [
    '{tim} membuka jalan masuk ke pit dengan sengaja. {lawan} harus memutuskan apakah ini jebakan.',
    '{roam} dan {exp} menghilang ke semak sungai. Turtle dibiarkan sebagai umpan.',
    '{tim} menyentuh Turtle, lalu mundur. Mereka sedang memancing sesuatu.',
    'Kaki masuk, kaki keluar. {tim} menari di sekitar Turtle dan menunggu {lawan} kehilangan sabar.'
  ],
  turtle_thief_U: [
    'Perkelahian dimenangkan {lawan}, tetapi Turtle justru jatuh ke tangan {pencuri}.',
    '{pencuri} menekan Retribution di saat yang tepat. {lawan} menang war dan pulang dengan tangan kosong.',
    'Tidak ada yang melihat {pencuri} datang. Turtle berpindah tangan pada detik terakhir.'
  ],
  turtle_thief_O: [
    '{tim} sudah menang di pit, lalu {pencuri} mencuri Turtle pada pukulan terakhir.',
    '{pencuri} datang dari arah yang tidak dijaga. Turtle hilang di depan mata {tim}.',
    'Retribution {pencuri} lebih cepat sepersekian detik. {tim} hanya bisa menghela napas.'
  ],
  turtle_win: [
    '{tim} datang lebih dulu dan tidak memberi ruang. Turtle menjadi milik mereka.',
    '{jgl} menutupnya dengan Retribution. Turtle untuk {tim}.',
    '{lawan} terlambat berkumpul, dan {tim} tidak menunggu. Turtle selesai.',
    '{roam} menahan jalan masuk, {jgl} mengurus sisanya. Turtle aman.',
    'dance :: Umpannya dimakan. {lawan} masuk terlalu dalam, dan {tim} mengambil Turtle sekaligus kill.',
    'dance :: Kesabaran {tim} terbayar. {lawan} yang lebih dulu bergerak, dan itu kesalahannya.',
    'behind :: Turtle ini datang pada saat yang tepat bagi {tim}. Jaraknya mulai menipis.',
    'sweepTurtle :: Semua Turtle sejauh ini menjadi milik {tim}. {lawan} belum menemukan jawabannya.'
  ],
  turtle_loss: [
    '{lawan} menguasai pit sejak awal. Turtle lepas dari jangkauan {tim}.',
    '{ljgl} mengamankan Turtle, dan {tim} harus mundur.',
    '{tim} masuk satu per satu, dan {lawan} menerimanya satu per satu. Turtle hilang.',
    'dance :: {lawan} tidak termakan umpan. Mereka menunggu, lalu mengambil semuanya.',
    'dance :: Jebakan itu terbaca. {lroam} lebih dulu ada di semak yang sama.',
    'ahead :: {lawan} mendapat Turtle dan sedikit harapan. {tim} seharusnya bisa mencegahnya.',
    'sweptTurtle :: Belum satu pun Turtle menjadi milik {tim}. Ini mulai menjadi masalah.'
  ],

  // --- Lord ---
  lord_dance1: [
    '{lord} mulai dipukul. {mid} berjaga di tengah, menunggu tanda pertama dari {lawan}.',
    '{tim} memulai {lord} tanpa menyembunyikannya. Itu undangan, bukan kecerobohan.',
    'Satu orang memukul {lord}, empat orang mendengarkan langkah kaki.',
    '{tim} mulai memukul {lord}. {roam} dan {exp} menjaga semak di kedua sisi.',
    'Darah {lord} turun perlahan. {tim} tidak terburu-buru, mereka sedang menunggu tamu.',
    '{tim} membuka tarian di sekitar pit. {jgl} memegang ritmenya.'
  ],
  lord_dance2: [
    '{roam} memberi tanda, dan semua pemain {tim} keluar dari pit bersamaan.',
    'Umpan sudah dipasang. {ljgl} mulai masuk, dan {tim} menahan napas.',
    '{lawan} mengira {tim} mundur. {tim} hanya berpindah tempat.',
    '{lawan} datang. {tim} melepas {lord} dan menghilang ke semak.',
    '{tim} berhenti memukul. Sungai mendadak sunyi, dan {lawan} berjalan ke arah yang salah.',
    '{lord} dibiarkan pulih. Yang sebenarnya diburu {tim} adalah lima pemain {lawan}.'
  ],
  lord_split: [
    '{gold} dan {exp} menekan dua sisi peta. {lawan} belum bisa berkumpul di pit.',
    '{exp} mendorong lane sampai jauh ke dalam. {lawan} harus memilih, menjaga base atau menjaga {lord}.',
    'Tiga lane ditekan sekaligus. {lawan} mulai terpecah sebelum {lord} disentuh.',
    '{tim} merapikan wave lebih dulu. Baru setelah itu mereka melirik {lord}.'
  ],
  lord_steal: [
    '{jgl} melompat masuk, menekan Retribution, dan {lord} menjadi milik {tim}. Seluruh arena berteriak.',
    'Lima pemain {lawan} mengelilingi pit, dan {jgl} tetap mengambil {lord} dari tengah mereka.',
    'baseLowU :: Base {tim} tinggal menunggu runtuh, lalu {jgl} mencuri {lord}. Game ini hidup lagi.',
    'behind :: {tim} tertinggal jauh, tetapi {jgl} baru saja mencuri {lord}. Semua hitungan berubah.'
  ],
  lord_steal_fail: [
    '{jgl} tidak menemukan celah. {lawan} mendapat {lord}, dan {tim} bersiap bertahan.',
    '{lord} jatuh ke tangan {lawan}. {tim} mundur utuh ke base, itu satu-satunya kabar baik.',
    '{ljgl} tidak memberi kesempatan mencuri. Sekarang {tim} harus bertahan di depan base.'
  ],
  lord_thief_U: [
    '{lawan} memenangkan perkelahian, tetapi {pencuri} yang memenangkan {lord}.',
    'Retribution {pencuri} masuk tepat pada pukulan terakhir. {lord} berpindah ke {tim}, dan {lawan} terdiam.',
    'Entah dari mana, {pencuri} muncul dan mengambil {lord}. {lawan} menang war tanpa hadiah.'
  ],
  lord_thief_O: [
    '{tim} sudah memegang kendali di pit. Lalu {pencuri} mencuri {lord}, dan semuanya terbalik.',
    '{pencuri} mengambil {lord} dari tangan {tim}. Ini akan terasa sampai lama.',
    'Satu detik kelengahan, satu Retribution dari {pencuri}. {lord} menjadi milik {lawan}.'
  ],
  lord_win: [
    '{lord} jatuh ke tangan {tim}. Sekarang mereka punya teman untuk berjalan ke base {lawan}.',
    '{tim} menang di sungai, lalu menutupnya dengan {lord}. {lawan} terpaksa bertahan.',
    '{jgl} memastikan pukulan terakhir. {lord} berjalan bersama {tim}.',
    '{lawan} datang terlambat dan tidak lengkap. {lord} untuk {tim}.',
    'dance :: Tarian itu berakhir sempurna. {lawan} masuk perangkap, dan {lord} menyusul.',
    'dance :: {tim} memilih saatnya sendiri. Perkelahian menang, {lord} menang.',
    'wipe :: Tidak ada yang tersisa dari {lawan} di sekitar pit. {tim} mengambil {lord} tanpa gangguan.',
    'baseLowO :: {lord} untuk {tim}, dan base {lawan} sudah hampir runtuh. Ini bisa menjadi serangan terakhir.',
    'behind :: {tim} yang tertinggal baru saja mendapatkan {lord}. Kini {lawan} yang harus khawatir.',
    'even :: Permainan yang seimbang akhirnya condong. {lord} menjadi milik {tim}.'
  ],
  lord_loss: [
    '{lawan} menguasai pit dan membawa {lord} pulang. {tim} harus bersiap di depan base.',
    '{ljgl} mengamankan {lord}. Beberapa menit ke depan akan berat untuk {tim}.',
    '{tim} kalah jumlah di sungai, dan {lord} ikut hilang.',
    'dance :: {tim} mencoba memancing, {lawan} menyerang lebih dulu. {lord} lepas.',
    'dance :: Tarian itu berlangsung terlalu lama. {lawan} membaca polanya dan mengambil {lord}.',
    'baseLowU :: {lord} untuk {lawan}, sementara base {tim} sudah retak. Semua orang tahu apa artinya.',
    'ahead :: {tim} memimpin hampir sepanjang game, tetapi {lord} baru saja lepas. Pintunya terbuka lagi untuk {lawan}.',
    'even :: Satu perkelahian memecah keseimbangan, dan {lord} jatuh ke tangan {lawan}.'
  ],

  // --- Serangan bersama Lord ---
  march_U: [
    'Wave dan {lord} datang bersamaan. {lawan} hanya bisa memilih kerugian yang lebih kecil.',
    '{exp} berjalan di samping {lord} seperti pengawal. Turret {lawan} roboh.',
    '{lawan} melepas turret luar demi menjaga base. Pilihan yang pahit, tetapi masuk akal.',
    '{lord} berjalan paling depan, dan turret {lawan} tidak sanggup menahannya.',
    '{tim} mengawal {lord} menyusuri lane. {lawan} mundur selangkah demi selangkah.',
    '{lawan} harus membersihkan wave dan menahan {lord} sekaligus. Tangan mereka tidak cukup.'
  ],
  march_U_base: [
    '{gold} memukul base {lawan} dari jarak aman, dan {lord} menerima semua serangan balik.',
    '{lord} masuk ke base {lawan}. {tim} menyusul tepat di belakangnya.',
    'Dinding terakhir {lawan} terbuka. {tim} memukul base selagi {lord} menahan perhatian.',
    'baseLowO :: Base {lawan} hampir habis. Mereka bertahan dengan sisa tenaga terakhir.',
    'baseLowO :: Lampu di base {lawan} mulai berkedip. Satu serangan lagi mungkin cukup.'
  ],
  march_O: [
    '{lawan} datang bersama {lord}, dan turret {tim} hanya sempat bertahan sebentar.',
    '{gold} mencoba membersihkan wave dari kejauhan. {lord} tidak peduli.',
    '{tim} terpaksa mundur satu lapis. {lord} terus maju.',
    '{lord} milik {lawan} merobohkan pertahanan luar {tim}.',
    '{tim} mencoba membersihkan wave, tetapi {lord} terus berjalan.',
    '{lawan} berlindung di belakang {lord} dan mengambil lane tanpa perlawanan berarti.'
  ],
  march_O_base: [
    '{lord} memimpin serangan ke base {tim}. {mid} membuang semua skill untuk menahannya.',
    '{lord} sudah berada di dalam base {tim}. Semua pemain dipanggil pulang.',
    '{lawan} mengepung base. {roam} berdiri paling depan menahan mereka.',
    'highground :: {tim} sudah menunggu di tanah tinggi. Serangan itu tetap terasa, tetapi tidak separah yang diharapkan {lawan}.',
    'baseLowU :: Base {tim} nyaris runtuh. Entah bagaimana mereka masih berdiri.',
    'baseLowU :: {tim} bertahan dengan sisa darah terakhir base mereka. Tidak boleh ada kesalahan lagi.'
  ],

  // --- Momen perorangan ---
  outplay_won: [
    '{siapa} bertahan di saat yang mustahil, lalu membalikkan perkelahian itu untuk {timnya}.',
    'Satu gerakan dari {siapa}, dan arah perkelahian berubah.',
    '{siapa} melihat celah yang tidak dilihat orang lain. {timnya} memanfaatkannya.',
    'Tangan {siapa} bergerak lebih cepat daripada keputusan {seberang}.',
    'late :: Di fase ketika semua orang bermain aman, {siapa} memilih berani.',
    'withHero :: {siapa} dengan {heroSiapa} memaksa {seberang} membuang semua skill mereka.'
  ],
  outplay_lost: [
    '{siapa} bermain luar biasa, tetapi {timnya} tetap kalah jumlah.',
    '{siapa} hampir membalikkan keadaan sendirian. Hampir.',
    'Usaha {siapa} pantas mendapat akhir yang lebih baik. Rekan-rekannya terlambat tiba.',
    'withHero :: {heroSiapa} milik {siapa} menahan beberapa pemain sekaligus, tetapi tidak cukup lama.'
  ],
  misplay_covered: [
    '{siapa} berdiri di tempat yang salah. Beruntung rekan-rekannya cepat menutupi.',
    'Kesalahan kecil dari {siapa}, dan {timnya} nyaris membayarnya.',
    '{siapa} tertangkap sendirian, tetapi {timnya} membalas lebih keras.'
  ],
  misplay_lost: [
    '{siapa} melangkah terlalu jauh, dan {seberang} sudah menunggu di sana.',
    '{siapa} salah membaca situasi. {timnya} kehilangan perkelahian karena itu.',
    '{siapa} tertangkap sebelum perkelahian dimulai. Sisanya sudah bisa ditebak.',
    'late :: Kesalahan posisi dari {siapa}, dan di fase akhir harganya sangat mahal.',
    'withHero :: {heroSiapa} milik {siapa} terbuka tanpa perlindungan. {seberang} tidak menyia-nyiakannya.'
  ],

  // --- Perkelahian: tim pengguna menang ---
  'kill.U.early': [
    '{pelaku} menemukan {korban} sendirian. Selesai dalam sekejap.',
    '{korban} maju setengah langkah terlalu jauh, dan {pelaku} menghukumnya.',
    '{jgl} datang dari semak, {korban} kehabisan jalan pulang.',
    'Rotasi {roam} tiba lebih dulu. {pelaku} yang menyelesaikannya.',
    'Perkelahian kecil di pinggir sungai, dan {korban} tidak kembali dari sana.',
    '{pelaku} menunggu dengan sabar sampai {korban} membuang skill terakhirnya.',
    '{korban} mencoba mengamankan satu wave lagi. Itu keputusan yang keliru.',
    '{tim} menekan dari dua arah. {korban} hanya sempat memilih salah satunya.',
    'first :: Kill pertama di game ini menjadi milik {pelaku}.',
    'first :: Belum lama berjalan, {korban} sudah tumbang. {pelaku} membuka permainan.',
    'turret :: {korban} tumbang, dan turret yang dijaganya ikut jatuh.',
    'behind :: {tim} butuh sesuatu untuk dipegang, dan {pelaku} memberikannya.',
    'victimAgain :: {korban} lagi. {tim} sudah menandai namanya sejak awal.'
  ],
  'kill.U.mid': [
    '{pelaku} masuk dari sisi, dan barisan {lawan} langsung pecah.',
    '{tim} mendapatkan perkelahian yang mereka cari. {pelaku} yang paling merusak.',
    '{korban} tertangkap saat membersihkan wave. {lawan} kehilangan satu orang di waktu yang buruk.',
    '{mid} dan {roam} datang bersamaan. {korban} tidak punya jawaban.',
    '{lawan} mencoba menembus penglihatan {tim}, dan {korban} yang membayarnya.',
    'Perkelahian pecah di jungle. Ketika semuanya reda, {tim} yang masih berdiri.',
    '{pelaku} memotong jalan mundur, dan {korban} terkurung.',
    '{tim} membaca rotasi {lawan} lebih dulu. Hasilnya langsung terasa.',
    'turret :: {tim} menang perkelahian, lalu mengubahnya menjadi turret. Begitulah cara memakainya.',
    'turret :: {korban} tumbang, lane terbuka, dan satu turret {lawan} hilang.',
    'onFire :: {pelaku} sedang tidak bisa dihentikan. {lawan} belum menemukan cara menjaganya.',
    'multi :: {pelaku} mengambil lebih dari satu dalam perkelahian itu. {lawan} tercerai-berai.',
    'behind :: {tim} belum selesai. {pelaku} baru saja mengingatkan semua orang.',
    'bigAhead :: Jaraknya makin lebar. {lawan} mulai kehabisan tempat untuk bersembunyi.',
    'victimAgain :: {korban} kembali menjadi sasaran, dan kembali jatuh.',
    'withHero :: {hero} di tangan {pelaku} terlihat sangat nyaman. {korban} baru merasakannya.'
  ],
  'kill.U.late': [
    '{pelaku} menyentuh barisan belakang {lawan}, dan itu akhir dari perkelahian.',
    '{tim} memilih saat yang tepat. {korban} tumbang lebih dulu, sisanya menyusul mundur.',
    'Semua orang menunggu siapa yang bergerak duluan. {korban} yang bergerak, dan itu kesalahannya.',
    '{lawan} kehilangan {korban}, dan waktu respawn di fase ini tidak singkat.',
    '{gold} dijaga dengan baik, sementara {pelaku} menyelesaikan pekerjaannya.',
    '{pelaku} masuk, keluar, lalu masuk lagi. {lawan} tidak sempat menata barisan.',
    'multi :: {pelaku} menyapu perkelahian itu. {lawan} mundur dengan jumlah yang jauh berkurang.',
    'wipe :: {lawan} nyaris habis. Jalan menuju base terbuka lebar.',
    'turret :: Perkelahian dimenangkan, turret dirobohkan. {tim} terus berjalan maju.',
    'base :: {tim} menang dan langsung memukul base {lawan}.',
    'base baseLowO :: Base {lawan} tinggal sedikit lagi. Setiap pemain {tim} memukul secepat mungkin.',
    'behind :: Setelah tertinggal begitu lama, {tim} memenangkan perkelahian yang paling penting.',
    'baseLowU :: Dari base yang hampir runtuh, {tim} justru memenangkan perkelahian. {pelaku} memimpinnya.',
    'onFire :: Nama {pelaku} kembali muncul di layar. Ini benar-benar permainannya.',
    'decider :: Perkelahian besar di game penentuan, dan {tim} yang keluar dengan kepala tegak.',
    'withHero :: {hero} milik {pelaku} sudah terlalu kuat untuk dihadapi satu lawan satu.'
  ],

  // --- Perkelahian: lawan menang ---
  'kill.O.early': [
    '{pelaku} menangkap {korban} di luar posisi. Awal yang tidak nyaman.',
    '{korban} tidak melihat {ljgl} datang.',
    '{lawan} mengirim bantuan lebih cepat, dan {korban} harus menunggu respawn.',
    '{pelaku} menang di lane. {korban} harus bermain lebih hati-hati setelah ini.',
    '{korban} bertahan cukup lama, tetapi bantuan {tim} belum juga tiba.',
    'Semak di dekat sungai ternyata berpenghuni. {korban} mengetahuinya terlambat.',
    '{lroam} mengunci pergerakan, {pelaku} yang menuntaskan.',
    'first :: Kill pertama jatuh ke tangan {lawan}. {korban} yang menjadi korbannya.',
    'first :: {pelaku} membuka permainan untuk {lawan}.',
    'turret :: {korban} tumbang, dan turret {tim} tidak sempat diselamatkan.',
    'ahead :: {lawan} mendapat satu balasan. {tim} masih memimpin.',
    'victimAgain :: {korban} jatuh lagi. {lawan} jelas mengincarnya.'
  ],
  'kill.O.mid': [
    '{pelaku} menemukan celah di barisan {tim}. {korban} yang pertama jatuh.',
    '{lawan} memulai perkelahian dengan syarat mereka sendiri, dan memenangkannya.',
    '{korban} berjalan ke area gelap sendirian. {lawan} sudah menunggu.',
    '{tim} terlambat berkumpul. Dua langkah saja, tetapi itu cukup untuk {lawan}.',
    '{pelaku} memisahkan {korban} dari rekan-rekannya. Sisanya berjalan cepat.',
    'Panggilan mundur datang terlambat, dan {korban} tertinggal di belakang.',
    '{lmid} dan {lroam} bergerak bersama. {tim} hanya bisa bertahan.',
    '{lawan} menang di jungle dan mengambil ruang yang tadinya milik {tim}.',
    'turret :: {lawan} mengubah kemenangan kecil itu menjadi turret.',
    'turret :: Satu pemain {tim} hilang, satu turret ikut hilang.',
    'onFire :: {pelaku} mulai menjadi masalah besar. {tim} harus memutuskan siapa yang menjaganya.',
    'multi :: {pelaku} mendapat lebih dari satu. {tim} harus menata ulang semuanya.',
    'ahead :: {tim} masih unggul, tetapi {lawan} baru saja mengingatkan bahwa game belum selesai.',
    'bigBehind :: Jaraknya makin jauh. {tim} perlu berhenti berkelahi dan mulai bertahan.',
    'victimAgain :: {korban} kembali tertangkap. {lawan} tahu persis ke mana dia akan berjalan.',
    'withHero :: {hero} milik {pelaku} terlalu bebas bergerak. {korban} yang menanggung akibatnya.'
  ],
  'kill.O.late': [
    '{pelaku} menjangkau barisan belakang {tim}. {korban} tidak sempat bereaksi.',
    '{lawan} memenangkan perkelahian, dan sekarang peta ini milik mereka.',
    '{korban} tumbang di saat {tim} paling membutuhkannya.',
    '{tim} memilih bertarung, tetapi {lawan} lebih siap.',
    '{lgold} berdiri aman di belakang sepanjang perkelahian. Itulah masalahnya bagi {tim}.',
    'Satu kesalahan jarak, dan {korban} hilang dari peta untuk waktu yang lama.',
    'multi :: {pelaku} menghabisi perkelahian itu. {tim} mundur dengan sisa yang ada.',
    'wipe :: {tim} nyaris habis. Tidak banyak yang bisa menahan {lawan} sekarang.',
    'turret :: {lawan} tidak berhenti di kill. Satu turret {tim} ikut roboh.',
    'base :: {lawan} mendorong sampai ke base {tim} dan mulai memukul.',
    'base baseLowU :: Base {tim} tinggal menunggu waktu. {roam} mencoba menahan sebisanya.',
    'ahead :: Keunggulan {tim} mulai bocor. {pelaku} yang membuka kebocorannya.',
    'baseLowO :: Base {lawan} hampir runtuh, tetapi mereka masih menolak menyerah. {pelaku} memimpin perlawanan.',
    'onFire :: {pelaku} lagi. {tim} belum menemukan jawabannya sepanjang game.',
    'decider :: Perkelahian besar di game penentuan, dan {lawan} yang mengambilnya.',
    'withHero :: {hero} milik {pelaku} sudah menjadi mimpi buruk untuk {tim}.'
  ],

  // --- Akhir game ---
  victory: [
    'Base {lawan} runtuh. Game ini milik {tim}.',
    'Selesai. {tim} melepas headset lebih dulu, dan kali ini sambil tersenyum.',
    'Kristal {lawan} pecah, dan tribun {tim} bergemuruh.',
    'wasBehind :: {tim} sempat tertinggal jauh, dan sekarang mereka yang berdiri di base {lawan}. Luar biasa.',
    'baseHurtU :: Base mereka sendiri nyaris runtuh, tetapi {tim} yang menutup game ini.',
    'quickGame :: Tidak butuh waktu lama. {tim} menyelesaikannya sebelum {lawan} menemukan bentuk.',
    'longGame :: Game yang panjang akhirnya berakhir, dan {tim} yang masih punya tenaga di ujungnya.',
    'decider :: Game penentuan selesai. {tim} memenangkan seri ini.',
    'matchpoint :: {tim} tidak memberi kesempatan kedua. Seri ini selesai.',
    'matchpointAgainst :: {tim} menolak pulang. Seri ini masih berlanjut.',
    'derby :: Malam ini milik pendukung {tim}. {lawan} harus mendengarkan nyanyian mereka.'
  ],
  defeat: [
    'Base {tim} runtuh. {lawan} mengambil game ini.',
    'Selesai. {tim} duduk sejenak, menatap layar yang sudah berhenti.',
    'Pertahanan terakhir {tim} tidak cukup. Game ini untuk {lawan}.',
    'wasAhead :: {tim} pernah memegang kendali penuh, dan entah bagaimana game ini tetap lepas.',
    'baseHurtO :: Tinggal sedikit lagi base {lawan} runtuh. Justru base {tim} yang jatuh.',
    'quickGame :: Game ini berakhir terlalu cepat untuk {tim}. Tidak banyak yang bisa dibawa dari sini.',
    'longGame :: Setelah bertahan begitu lama, {tim} akhirnya kehabisan jawaban.',
    'decider :: Game penentuan jatuh ke tangan {lawan}. Seri ini berakhir di sini.',
    'matchpointAgainst :: {lawan} menutup seri ini. {tim} harus pulang dengan catatan panjang.',
    'matchpoint :: {tim} gagal menutup seri. {lawan} memaksakan satu game lagi.',
    'derby :: {lawan} merayakan di depan pendukung {tim}. Itu bagian yang paling menyakitkan.'
  ]
};
