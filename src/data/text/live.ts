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
    '"Kumpul di sungai." Tidak perlu kalimat kedua, {tim} sudah bergerak.',
    'Coach menunjuk pit di layar besar. {jgl} mengangguk tanpa menoleh.',
    '"Datang lebih dulu, bukan lebih ramai." {tim} mulai mengatur wave.',
    'Coach meminta semua mata ke objektif. {jgl} langsung bergerak ke arah pit.',
    '"Lupakan kill, ambil objektifnya." {roam} memasang penglihatan lebih awal.',
    'Suara Coach terdengar sampai baris depan. Objektif berikutnya tidak boleh lepas.'
  ],
  'shout.CALM': [
    'Coach mengangkat kedua telapak tangannya. {tim} berhenti memaksakan perkelahian.',
    '"Napas dulu." {mid} melepas bahunya, lalu kembali fokus.',
    '"Kita punya waktu." Suara Coach lebih tenang daripada tribunnya.',
    '"Pelan-pelan. Tidak ada yang harus dikejar." {tim} mundur dan menata ulang.',
    'Coach menurunkan tempo. Suara di headset {tim} kembali satu per satu, tidak lagi bersahutan.',
    'behind :: "Satu wave dulu, baru kita pikirkan sisanya." Pemain {tim} mengangguk.'
  ],
  'shout.ALL_IN': [
    'Coach mengepalkan tangan. {tim} mengerti maksudnya.',
    '"Ambil sekarang." {roam} langsung mencari celah masuk.',
    '{tim} berhenti menunggu. Coach yang memintanya.',
    '"Masuk sekarang, jangan tunggu mereka." {tim} menaikkan tempo.',
    'Coach melepas remnya. {fokus} yang pertama melangkah maju.',
    'late :: "Tidak ada lagi yang perlu disimpan." {tim} mencari perkelahian berikutnya.'
  ],
  'shout.PRAISE': [
    '"Terus begitu." {fokus} mengangkat ibu jari tanpa melepas pandangan dari layar.',
    'Coach tersenyum, dan itu cukup untuk {tim}.',
    '"Kalian bermain bagus, dengarkan satu sama lain." {tim} makin rapat.',
    '"Bagus, lanjutkan persis seperti itu." Beberapa pemain {tim} tersenyum tipis.',
    'Coach bertepuk tangan dari pinggir panggung. {tim} bermain makin yakin.',
    'ahead :: "Itu yang kita latih. Jangan ubah apa pun." {tim} menjaga ritmenya.'
  ],
  'shout.DEMAND': [
    '"Aku tahu kalian bisa lebih cepat dari ini." {fokus} mengeratkan headset.',
    'Nada Coach meninggi. {tim} mulai menekan lagi.',
    '"Berhenti menunggu keajaiban, buat sendiri." {jgl} langsung bergerak.',
    '"Kalian lebih baik dari ini, dan kalian tahu itu." {jgl} menegakkan duduknya.',
    'Coach menepuk dinding pembatas. {tim} seperti baru terbangun.',
    'behind :: "Mereka sudah merayakan. Hentikan itu." Tatapan pemain {tim} berubah.'
  ],
  'shout.bad_lead': [
    'Coach bertepuk tangan. {tim} sedang tertinggal, dan tepukan itu terdengar aneh.',
    '"Lanjutkan seperti ini." Pemain {tim} bertanya-tanya, seperti apa tepatnya.',
    'Coach memuji permainan tim, padahal {tim} sedang tertinggal. Beberapa pemain saling pandang.',
    'Pujian itu datang pada saat yang keliru. {roam} terdengar bertanya apa maksudnya.'
  ],
  'shout.bad_behind': [
    'Suara keras itu datang ketika semuanya berjalan baik. {mid} mengernyit.',
    '{tim} sudah memimpin jauh, dan tetap dimarahi. Tidak ada yang menjawab.',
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
  // {nama}: pemain yang paling menunjukkan tekanan itu; bisa dari kedua tim
  pressure_up: [
    'trailing :: Timnya tertinggal, tetapi suara {nama} tetap terdengar tenang.',
    'trailing :: Makin sulit keadaannya, makin rapi permainan {nama}.',
    'trailing :: {nama} menolak menyerah. Rekan-rekannya mengikuti.',
    'stage :: Panggung sebesar ini cocok untuk {nama}. Gerakannya terlihat lepas.',
    'stage :: {nama} seperti sudah menunggu laga ini sejak lama.',
    'stage :: Ketika taruhannya naik, {nama} justru terlihat makin yakin.',
    '{nama} menikmati tekanan ini.'
  ],
  pressure_down: [
    'trailing :: Keadaan tertinggal mulai mengganggu {nama}. Keputusannya terburu-buru.',
    'trailing :: {nama} terlihat kesal, dan posisinya mulai terlalu maju.',
    'trailing :: Bahu {nama} turun. Dia butuh satu momen baik untuk kembali percaya diri.',
    'stage :: Laga besar ini terasa berat untuk {nama}. Dia ragu di setiap langkah.',
    'stage :: {nama} belum menemukan permainannya. Sorotan malam ini terlalu terang.',
    'stage :: Ada ketegangan di wajah {nama}, dan itu terlihat dalam permainannya.',
    '{nama} tampak tertekan.'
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
    '{korban} terlambat melihat tanda bahaya. {pelaku} sudah di depannya.',
    '{exp} menahan di lane, {pelaku} menyelesaikan dari belakang.',
    '{pelaku} menukar darah dengan {korban}, dan keluar sebagai pemenang.',
    'Satu skill mengenai {korban}, dan sisanya mengikuti.',
    '{pelaku} memaksa {korban} memakai semua cara kabur. Tidak satu pun cukup.',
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
    '{pelaku} menunggu di semak yang tepat, dan {korban} berjalan ke sana.',
    '{exp} memulai, {pelaku} mengakhiri.',
    '{lawan} mundur, tetapi {korban} tidak cukup cepat.',
    '{tim} mengepung dari dua sisi. {korban} tidak pernah melihat sisi kedua.',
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
    'wipe :: Tiga pemain {lawan} tumbang dalam satu perkelahian. Jalan menuju base terbuka lebar.',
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
    '{korban} mencoba bertahan di bawah turret. {pelaku} tetap masuk.',
    '{pelaku} memancing {korban} keluar, lalu menutup jalannya.',
    'Tukar darah di lane berakhir buruk untuk {korban}.',
    '{korban} kehabisan mana dan kehabisan waktu.',
    '{lmid} datang dari samping, dan {korban} terjepit.',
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
    '{pelaku} menunggu di semak yang tepat, dan {korban} berjalan ke sana.',
    '{lexp} memulai, {pelaku} mengakhiri.',
    '{tim} mundur, tetapi {korban} tidak cukup cepat.',
    '{lawan} mengepung dari dua sisi, dan {korban} terkurung di tengah.',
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
    'wipe :: Tiga pemain {tim} tumbang dalam satu perkelahian. Tidak banyak yang bisa menahan {lawan} sekarang.',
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

/**
 * Moments that come up several times in every game are also built from two halves: [first, second].
 * Each sentence stands on its own, and every second sentence must follow every first one.
 */
export const LIVE_PAIRS: Record<string, [string[], string[]]> = {
  turtle_soon: [
    [
      'Sungai mulai ramai.',
      '{jgl} selesai membersihkan jungle dan berjalan ke bawah.',
      '{ljgl} terlihat bergerak ke arah pit.',
      '{roam} memeriksa semak satu per satu.',
      '{mid} mendorong wave, lalu menghilang dari lane.',
      '{lmid} meninggalkan lane lebih cepat dari biasanya.',
      '{exp} bersiap meninggalkan lane.',
      '{lroam} berdiri di jalan masuk pit.',
      'Kedua tim menahan serangan dan merapat.',
      '{gold} tetap di lane, empat rekannya turun.',
      'Tidak ada yang mau memulai perkelahian lebih dulu.'
    ],
    [
      'Turtle sebentar lagi muncul.',
      'Sasarannya jelas, Turtle berikutnya.',
      'Semua ini untuk satu Turtle.',
      'Tim yang tiba lebih dulu di Turtle biasanya memilih perkelahiannya.',
      'Setengah menit menuju Turtle.',
      'Turtle akan memaksa mereka bertemu.',
      'ahead :: Satu Turtle lagi, dan {lawan} makin sulit mengejar.',
      'behind :: {tim} tidak boleh melepas Turtle ini begitu saja.',
      'even :: Dengan gold seimbang, Turtle ini bisa menjadi pembeda.'
    ]
  ],
  lord_soon: [
    [
      'Kedua tim berhenti mengejar kill.',
      '{roam} membuka jalan ke sungai lebih awal.',
      '{lroam} sudah menunggu di dalam semak.',
      '{gold} berjalan di tengah barisan, dijaga dari dua sisi.',
      'Wave dirapikan, item diperiksa, posisi diatur.',
      '{ljgl} menyimpan Retribution, begitu juga {jgl}.',
      '{exp} meninggalkan sidelane dan bergabung dengan tim.',
      'Suara tribun turun menjadi bisikan.',
      '{lmid} mengintip pit, lalu mundur lagi.'
    ],
    [
      'Lord hampir muncul.',
      'Setengah menit lagi Lord berdiri di pit.',
      'Kesalahan sekecil apa pun di dekat Lord akan langsung dihukum.',
      'Semua keputusan sekarang berputar di sekitar Lord.',
      'Siapa yang menguasai pit, menguasai beberapa menit berikutnya.',
      'ahead :: Dengan Lord, {tim} bisa mulai memikirkan akhir game.',
      'behind :: Tanpa Lord ini, jalan kembali untuk {tim} makin sempit.',
      'even :: Jaraknya tipis, dan Lord bisa memutuskannya.',
      'late :: Lord di fase ini jarang berakhir tanpa base yang rusak.'
    ]
  ],
  lord_dance1: [
    [
      '{tim} masuk ke pit bersama-sama.',
      '{jgl} memukul {lord} lebih dulu.',
      '{roam} memasang badan di mulut pit.',
      '{mid} melepas satu skill ke semak, memastikan kosong.',
      'Tiga pemain {tim} di pit, dua lainnya menghilang.',
      '{exp} mengambil posisi di sisi yang paling gelap.',
      'Darah {lord} mulai berkurang.',
      '{gold} memukul {lord} dari jarak aman.',
      '{tim} tidak menunggu undangan.'
    ],
    [
      'Mereka sengaja membuat {lawan} mendengarnya.',
      'Tujuannya memancing, bukan terburu-buru menyelesaikan.',
      '{lawan} harus datang, atau kehilangan segalanya.',
      'Sekarang tinggal menunggu siapa yang kehilangan sabar.',
      'Langkah mereka teratur, seperti sudah dilatih ratusan kali.',
      '{ljgl} pasti sedang menghitung waktu Retribution.',
      'Tidak ada yang bicara di headset kecuali {jgl}.'
    ]
  ],
  lord_dance2: [
    [
      '{lawan} mulai mendekat.',
      '{lroam} memimpin {lawan} masuk ke sungai.',
      '{ljgl} terlihat di ujung semak.',
      'Langkah {lawan} terdengar dari sisi lain.',
      '{lawan} memilih datang berlima.',
      '{lexp} membuka jalan untuk {lawan}.',
      '{lawan} kehabisan alasan untuk menunggu.'
    ],
    [
      '{tim} melepas {lord} dan berpindah ke semak.',
      '{lord} ditinggalkan begitu saja. Perhatian {tim} beralih ke lawannya.',
      '{tim} mundur dua langkah, cukup untuk membuka jebakan.',
      '{jgl} berhenti memukul, dan semua orang ikut berhenti.',
      '{roam} menghilang dari pandangan. Itu tanda bahaya.',
      'Darah {lord} pulih lagi, tetapi {tim} tidak keberatan.',
      '{tim} membiarkan pit kosong. Pit yang kosong jarang berarti aman.'
    ]
  ],
  march_U: [
    [
      '{lord} terus berjalan.',
      '{tim} menempel di belakang {lord}.',
      'Wave besar datang bersama {lord}.',
      '{exp} dan {roam} membuka jalan di depan.',
      '{gold} memukul turret dari balik {lord}.',
      '{lawan} mencoba menahan di turret luar.'
    ],
    [
      'Pertahanan {lawan} runtuh satu lapis.',
      '{lawan} mundur, dan turretnya tidak ikut.',
      'Satu turret {lawan} menjadi harga yang harus dibayar.',
      '{lmid} membuang semua skill untuk membersihkan wave, tetapi terlambat.',
      '{lawan} hanya bisa memilih lane mana yang direlakan.',
      'ahead :: Keunggulan {tim} akhirnya berubah menjadi wilayah.',
      'behind :: Untuk pertama kalinya, {lawan} yang harus bertahan.'
    ]
  ],
  march_O: [
    [
      '{lord} milik {lawan} terus mendekat.',
      '{lawan} berjalan rapat di belakang {lord}.',
      'Wave besar datang ke arah {tim}.',
      '{lgold} memukul turret tanpa gangguan.',
      '{tim} mencoba menahan di turret luar.',
      '{lroam} berjalan paling depan, menantang siapa saja.'
    ],
    [
      'Satu lapis pertahanan {tim} hilang.',
      '{tim} mundur dan merelakan turretnya.',
      '{mid} membersihkan apa yang bisa dibersihkan. Turretnya tidak tertolong.',
      '{tim} memilih menjaga base daripada turret.',
      'Tidak banyak yang bisa dilakukan selain bertahan lebih dalam.',
      'ahead :: Keunggulan {tim} mulai terkikis di peta.',
      'behind :: Ruang gerak {tim} makin sempit.'
    ]
  ],
  march_U_base: [
    ['{lord} menembus gerbang terakhir.', '{tim} masuk ke base {lawan}.', 'Turret base {lawan} tidak lagi melindungi siapa pun.', '{gold} mulai memukul base {lawan}.', '{lawan} berkumpul di depan kristal.'],
    [
      'Setiap pukulan sekarang terdengar sampai tribun.',
      '{lawan} bertahan dengan apa pun yang tersisa.',
      '{lroam} memasang badan, tetapi hanya dia sendiri.',
      'Base itu retak, dan semua orang melihatnya.',
      'baseLowO :: Satu dorongan lagi bisa mengakhiri semuanya.',
      'baseLowO :: {lawan} bermain dengan waktu yang hampir habis.'
    ]
  ],
  march_O_base: [
    ['{lord} menembus gerbang base {tim}.', '{lawan} masuk ke base {tim}.', 'Semua pemain {tim} berdiri di depan kristal.', '{lgold} mulai memukul base {tim}.'],
    [
      '{roam} menahan sebanyak yang dia bisa.',
      '{mid} mencoba membersihkan wave sebelum terlambat.',
      'Base {tim} retak, tetapi belum runtuh.',
      'Pemain {tim} yang menunggu respawn hanya bisa menonton.',
      'baseLowU :: Tidak ada ruang lagi untuk satu kesalahan pun.',
      'baseLowU :: Kristal {tim} tinggal menunggu pukulan berikutnya.'
    ]
  ],
  outplay_won: [
    ['{siapa} tidak mundur.', '{siapa} menunggu sampai detik terakhir.', '{siapa} membaca gerakan {seberang} lebih dulu.', 'Semua orang mengira {siapa} sudah habis.', '{siapa} menghindari skill yang paling penting.', '{siapa} masuk dari sudut yang tidak dijaga.', 'Tangan {siapa} sedang ringan sekali.', 'withHero :: {siapa} memainkan {heroSiapa} seolah hero itu diciptakan untuknya.'],
    [
      'Perkelahian itu langsung berbalik.',
      '{timnya} hanya perlu menyelesaikan sisanya.',
      '{seberang} tidak sempat menyesuaikan diri.',
      'Reaksi tribun datang terlambat satu detik.',
      '{seberang} kehilangan arah setelah itu.',
      'Layar ulangan pasti akan memutarnya berkali-kali.',
      'late :: Di fase akhir, keberanian seperti itu bernilai satu game.'
    ]
  ],
  outplay_lost: [
    ['{siapa} memberi perlawanan terbaiknya.', '{siapa} menahan dua orang sekaligus.', '{siapa} lolos dari satu skill, lalu skill berikutnya.', '{siapa} hampir membuat sesuatu yang luar biasa.', 'withHero :: {siapa} memeras semua yang bisa dilakukan {heroSiapa}.'],
    ['Sayangnya {timnya} kalah jumlah.', 'Bantuan tidak pernah datang.', '{seberang} tetap terlalu banyak.', 'Hasil akhirnya tidak berubah.', 'Usaha itu pantas mendapat tepuk tangan, dan hanya itu yang didapat.']
  ],
  misplay_covered: [
    ['{siapa} berdiri terlalu jauh di depan.', '{siapa} salah menghitung jarak.', '{siapa} masuk sebelum rekannya siap.', '{siapa} membuang skill penting ke tempat kosong.', '{siapa} terlambat mundur.'],
    ['{timnya} menutupinya dengan cepat.', 'Rekan-rekannya membereskan kekacauan itu.', 'Kali ini {seberang} gagal menghukumnya.', 'Beruntung {timnya} tetap rapat.', 'Kesalahan itu selamat dari akibatnya.']
  ],
  misplay_lost: [
    ['{siapa} berjalan sendirian ke area gelap.', '{siapa} masuk terlalu cepat.', '{siapa} salah menghitung jarak.', '{siapa} membuang skill penting ke tempat kosong.', '{siapa} menoleh ke arah yang salah.', 'withHero :: {siapa} memaksa {heroSiapa} masuk tanpa jalan keluar.'],
    ['{seberang} langsung menghukumnya.', '{timnya} kehilangan bentuk karena itu.', 'Empat rekannya tidak sempat menolong.', 'Perkelahian selesai sebelum benar-benar dimulai.', '{seberang} hanya perlu menunggu.', 'late :: Di fase akhir, kesalahan seperti itu sulit dimaafkan.']
  ],
  phase_mid: [
    ['Enam menit pertama sudah lewat.', 'Turtle terakhir sudah di depan mata.', 'Lane mulai kosong.', '{gold} dan {lgold} berhenti saling menjaga.', 'Kedua jungler mulai bergerak bersama timnya.'],
    ['Mulai sekarang yang bicara adalah rotasi.', 'Perkelahian akan lebih besar dari sebelumnya.', 'Kesalahan kecil mulai berharga satu turret.', 'ahead :: {tim} datang ke fase ini dengan modal bagus.', 'behind :: {tim} perlu satu perkelahian bagus untuk kembali.', 'even :: Belum ada yang bisa disebut unggul.']
  ],
  phase_late: [
    ['Dua belas menit berlalu.', 'Item inti sudah lengkap di kedua sisi.', 'Waktu respawn mulai terasa panjang.', '{gold} dan {lgold} kini menjadi pemain paling berbahaya di peta.', 'Tidak ada lagi yang bergerak sendirian.'],
    ['Satu kill bisa berubah menjadi satu base.', 'Fase akhir tidak memberi kesempatan kedua.', 'Setiap langkah harus dibicarakan lebih dulu.', 'ahead :: {tim} hanya perlu tidak ceroboh.', 'behind :: Di fase ini, {tim} masih bisa membalikkan semuanya.', 'even :: Jaraknya terlalu tipis untuk ditebak.', 'decider :: Dan setelah ini, seri akan selesai.']
  ],
  turtle_win: [
    ['{tim} bergerak lebih kompak di sungai.', '{roam} menutup jalan masuk ke pit.', '{lawan} ragu setengah detik.', '{jgl} menjaga jarak, lalu masuk pada saat yang tepat.', '{mid} memaksa {lawan} mundur.', '{exp} tiba tepat waktu.'],
    ['Turtle menjadi milik {tim}.', '{jgl} menutupnya dengan Retribution.', '{tim} pulang membawa Turtle.', '{lawan} hanya bisa melihat Turtle itu pergi.', 'behind :: Turtle ini sedikit meringankan beban {tim}.', 'ahead :: Turtle ini menambah jarak yang sudah lebar.']
  ],
  turtle_loss: [
    ['{lawan} bergerak lebih kompak di sungai.', '{lroam} menutup jalan masuk ke pit.', '{tim} ragu setengah detik.', '{ljgl} masuk pada saat yang tepat.', '{lmid} memaksa {tim} mundur.', 'Bantuan {tim} datang terlambat.'],
    ['Turtle menjadi milik {lawan}.', '{ljgl} menutupnya dengan Retribution.', '{tim} hanya bisa melihat Turtle itu pergi.', '{lawan} pulang membawa Turtle.', 'behind :: Beban {tim} bertambah lagi.', 'ahead :: Untungnya {tim} masih punya bantalan.']
  ]
};
