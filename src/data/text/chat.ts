import type { ChatGroup } from '../chatLines';
import type { ChatOutcome, ChatTone, ChatTopic, PersonalityTrait } from '../../types';

/**
 * One-on-one talks (Indonesian, standard register, first person "aku").
 *
 * Format: 'conditions :: text' or just 'text'. Slots: {nama} = player, {lawan} = next opponent.
 * Facts are built in engine/playerChat.ts (chatFacts). A line without conditions must fit every
 * situation of its cell: starter or bench, before or after the first match of the season.
 */
export const COACH_LINES: Record<ChatTopic, Record<ChatTone, string[]>> = {
  PRAISE: {
    CALM: [
      'Permainanmu akhir-akhir ini enak ditonton, {nama}. Teruskan seperti itu.',
      '{nama}, aku jarang harus mengulang instruksi kepadamu. Itu memudahkan seluruh tim.',
      'formHigh :: Laga-laga terakhirmu rapi, {nama}. Kamu masuk pada saat yang tepat hampir setiap kali.',
      'lastWon starter :: Kita menang, dan banyak bagiannya dimulai dari keputusanmu, {nama}.',
      'formLow :: Hasilnya belum terlihat di papan skor, {nama}, tetapi aku melihat usahamu di latihan.',
      'bench :: {nama}, caramu berlatih saat tidak dimainkan tidak luput dari perhatianku.',
      'lossStreak>=2 starter :: Tim sedang kalah, {nama}, tetapi kamu tetap bermain dengan kepala dingin.',
      'young formHigh :: Di usiamu, jarang ada yang bermain setenang itu, {nama}. Aku ingin kamu tahu itu.'
    ],
    FIRM: [
      'Itu standarnya, {nama}. Aku ingin melihatnya di setiap laga.',
      'Bagus, {nama}. Sekarang jadikan itu kebiasaan, bukan kejutan.',
      'formHigh :: Kamu sedang dalam bentuk terbaik, {nama}. Jangan turunkan temponya.',
      'formLow :: Ada satu dua hal yang sudah benar, {nama}. Mulailah dari sana.',
      'bench :: Latihanmu pekan ini bagus, {nama}. Pertahankan sampai namamu dipanggil.',
      'again :: Aku sudah memujimu sekali, {nama}. Anggap yang ini sebagai pengingat bahwa aku masih memperhatikan.'
    ],
    HARSH: [
      'Akhirnya, {nama}. Kukira aku harus menunggu sampai akhir musim.',
      'Lumayan, {nama}. Jangan berharap tepuk tangan untuk sesuatu yang memang tugasmu.',
      'formHigh :: Kamu bisa bermain sebaik ini dan baru menunjukkannya sekarang, {nama}?',
      'bench :: Di latihan kamu terlihat hebat, {nama}. Sayangnya laga tidak dimainkan di ruang latihan.'
    ]
  },
  CRIT_PERF: {
    CALM: [
      '{nama}, ada beberapa keputusan yang ingin kubahas. Kita lihat rekamannya bersama.',
      'Aku tidak marah, {nama}. Aku hanya ingin tahu apa yang kamu lihat saat mengambil keputusan itu.',
      'formLow :: Permainanmu sedang menurun, {nama}. Kita cari sebabnya sebelum menjadi kebiasaan.',
      'formHigh :: Kamu bermain bagus, {nama}. Justru karena itu kesalahan kecilnya terlihat jelas.',
      'lastLost starter :: Kekalahan terakhir bukan salah satu orang, {nama}, tetapi bagianmu perlu kita bicarakan.',
      'bench :: Aku ingin jujur soal alasan kamu belum bermain, {nama}. Keputusanmu di scrim masih terlambat.',
      'again :: Kita kembali ke pembahasan yang sama, {nama}. Bagian mana yang masih sulit?'
    ],
    FIRM: [
      'Ini di bawah kemampuanmu, {nama}. Aku membutuhkan lebih.',
      'Gerakanmu terlalu mudah dibaca, {nama}. Perbaiki itu sebelum laga berikutnya.',
      'formLow :: Beberapa laga terakhirmu tidak cukup baik, {nama}. Aku tidak akan menghaluskannya.',
      'lossStreak>=2 starter :: Kita sedang kalah beruntun, {nama}, dan permainanmu ikut menjadi sebabnya.',
      'again :: Catatannya belum berubah, {nama}. Aku sudah menyampaikannya dan sekarang aku menyampaikannya lagi.',
      'bigNext starter :: Kalau bermain seperti itu melawan {lawan}, kita selesai sebelum Lord pertama, {nama}.'
    ],
    HARSH: [
      'Itu bukan permainan seorang profesional, {nama}. Aku malu melihat rekamannya.',
      'starter :: Lima orang bermain, {nama}, dan yang terlihat hanya empat.',
      'starter formLow :: Permainanmu berantakan, {nama}. Kalau begini terus, tempatmu di bangku cadangan.',
      'bench :: Kamu bertanya mengapa tidak dimainkan, {nama}. Jawabannya ada di setiap scrim.',
      'again :: Berapa kali lagi hal yang sama harus kukatakan, {nama}?'
    ]
  },
  CRIT_ATTITUDE: {
    CALM: [
      '{nama}, suasana scrim berubah setiap kali kamu kesal. Aku ingin kita membicarakannya.',
      'Aku ingin menyelesaikan ini berdua saja, {nama}. Caramu bicara saat scrim mulai mengganggu yang lain.',
      'unhappy :: Aku tahu kamu sedang kecewa, {nama}. Tetapi caramu menunjukkannya mulai terasa oleh yang lain.',
      'lossStreak>=2 :: Semua orang lelah kalah, {nama}. Aku minta nada bicaramu dijaga saat scrim.',
      'senior :: Pemain muda memperhatikanmu, {nama}. Caramu marah pun mereka tiru.',
      'again :: Aku membuka lagi soal sikapmu, {nama}, karena aku belum melihat perubahannya.'
    ],
    FIRM: [
      'Bermain sendiri dan menutup telinga tidak punya tempat di tim ini, {nama}.',
      'Kalau ada yang tidak kamu setujui, katakan di ruang evaluasi, {nama}. Bukan di tengah scrim.',
      'formHigh :: Permainanmu bagus, {nama}. Itu tidak memberimu hak untuk berhenti mendengarkan.',
      'young :: Bakat membawamu ke sini, {nama}. Sikap yang menentukan berapa lama kamu bertahan.',
      'again :: Kita sudah pernah membicarakan ini, {nama}. Aku tidak ingin mengulanginya lagi.'
    ],
    HARSH: [
      'Sikapmu merusak tim, {nama}. Tidak ada pemain yang lebih besar dari klub ini.',
      'Kalau kamu ingin bermain sendiri, {nama}, ranked selalu terbuka.',
      'bench :: Kamu belum merebut posisi, {nama}, tetapi sudah bersikap seperti bintang.',
      'again :: Aku sudah memperingatkanmu, {nama}. Setelah ini aku tidak akan bicara, aku akan bertindak.'
    ]
  },
  TRAINING: {
    CALM: [
      'Pekan ini aku ingin kamu menambah satu hero baru, {nama}. Pilih yang paling nyaman untukmu.',
      '{nama}, tonton ulang rekaman latihanmu sebelum tidur. Besok kita bahas bersama.',
      'tired :: Kurangi jumlah gamenya, {nama}, tetapi pastikan setiap game punya tujuan.',
      'bench :: Gunakan waktu ini untuk memperluas pilihan heromu, {nama}. Itu jalan tercepat ke susunan utama.',
      'hasNext :: Sebelum bertemu {lawan}, aku ingin kamu berlatih khusus melawan gaya mereka, {nama}.',
      'again :: Aku melihat ada kemajuan, {nama}, tetapi porsinya masih kurang. Tambah sedikit lagi.'
    ],
    FIRM: [
      'Aku mau jam latihanmu naik pekan ini, {nama}. Mulai hari ini.',
      'Latihanmu terlalu nyaman, {nama}. Carilah lawan yang membuatmu kesulitan.',
      'formLow :: Jalan keluar dari masa sulit ini ada di ruang latihan, {nama}. Aku tunggu kamu di sana.',
      'formHigh :: Jangan berhenti sekarang, {nama}. Lawan sudah mulai mempelajarimu.',
      'again :: Porsi latihanmu belum seperti yang kuminta, {nama}. Aku menghitungnya.'
    ],
    HARSH: [
      'Aku melihat catatan latihanmu, {nama}. Pemain akademi berlatih lebih lama darimu.',
      'starter :: Kurangi siaran langsung dan ranked, {nama}. Berlatih dengan benar atau lepaskan posisimu.',
      'bench :: Kamu ingin bermain, tetapi berlatih seperti orang yang sudah puas, {nama}.',
      'again :: Permintaanku soal latihan tidak kamu dengar, {nama}. Jangan paksa aku memakai cara lain.'
    ]
  },
  MOTIVATE: {
    CALM: [
      'Aku percaya kepadamu, {nama}. Bermainlah seperti yang sudah kamu latih.',
      'Tidak perlu membuktikan apa pun kepada siapa pun, {nama}. Cukup jalankan bagianmu.',
      'bigNext :: Laga melawan {lawan} akan ramai, {nama}. Di dalam game, tetap hanya ada lima lawan lima.',
      'moraleLow :: Aku pernah melihatmu bermain dengan gembira, {nama}. Pemain itu belum pergi.',
      'lossStreak>=2 starter :: Kita hanya butuh satu kemenangan untuk bernapas lagi, {nama}. Aku ingin kamu yang memulainya.',
      'bench :: Kesempatanmu bisa datang di tengah seri, {nama}. Aku ingin kamu siap ketika itu terjadi.',
      'formLow :: Masa seperti ini dialami semua pemain, {nama}. Yang membedakan hanya apa yang dilakukan setelahnya.'
    ],
    FIRM: [
      'Ini saatnya, {nama}. Tunjukkan kenapa aku memilihmu.',
      'Aku tidak meminta keajaiban, {nama}. Aku meminta keberanian di menit pertama.',
      'hasNext starter :: {lawan} akan mengincarmu sejak awal, {nama}. Buat mereka menyesal.',
      'winStreak>=3 :: Semua orang mulai memperhitungkan kita, {nama}. Jangan beri mereka alasan untuk berhenti.',
      'young :: Usiamu bukan alasan untuk menunggu giliran, {nama}. Ambil alih permainannya.',
      'senior :: Tim ini membaca situasi dari wajahmu, {nama}. Masuklah dengan yakin.'
    ],
    HARSH: [
      'Bangun, {nama}. Lawan sudah menganggapmu bagian yang mudah.',
      'Berapa lama lagi kamu mau bermain aman, {nama}?',
      'lossStreak>=2 :: Orang-orang sudah menertawakan tim ini, {nama}. Kamu mau diam saja?',
      'bigNext :: Di kubu {lawan} tidak ada yang takut kepadamu, {nama}. Ubah itu.'
    ]
  },
  REASSURE: {
    CALM: [
      'Aku ingin bicara terbuka soal peranmu, {nama}. Kamu penting untuk tim ini.',
      'bench :: Kamu tetap bagian dari rencanaku, {nama}. Waktumu akan datang.',
      'bench :: Kamu belum bermain karena urutan prioritas, {nama}, bukan karena aku ragu. Kesempatanmu ada di depan.',
      'starter :: Posisimu aman, {nama}. Aku ingin kamu bermain tanpa menoleh ke bangku cadangan.',
      'starter :: Peranmu tidak berubah, {nama}. Kamu pilihan pertamaku.',
      'bench unhappy :: Aku mendengar keluhanmu, {nama}, dan aku tidak menganggapnya ringan. Kesempatanmu akan kubuka.',
      'bench promised :: Aku belum menepati ucapanku soal menit bermainmu, {nama}. Aku berutang penjelasan.'
    ],
    FIRM: [
      'Peranmu jelas, {nama}. Sekarang aku ingin kamu menjalankannya sepenuh hati.',
      'bench :: Posisi itu diperebutkan di latihan, {nama}. Tunjukkan di sana dan kamu akan bermain.',
      'bench :: Aku tidak membagikan menit bermain karena kasihan, {nama}. Yakinkan aku, lalu tempat itu milikmu.',
      'starter :: Kamu bermain karena pantas, {nama}. Selama itu berlaku, tidak ada yang berubah.',
      'starter :: Kursi itu milikmu, {nama}. Tugasmu membuat orang lain berhenti menginginkannya.'
    ],
    HARSH: [
      'Susunan pemain bukan bahan tawar-menawar, {nama}.',
      'bench :: Kalau mau bermain, rebut tempatnya, {nama}. Rasa kecewamu tidak masuk hitungan.',
      'starter :: Banyak yang menginginkan kursimu, {nama}. Berhentilah bertanya dan duduki dengan benar.'
    ]
  }
};

type Replies = Record<ChatGroup, Record<ChatOutcome, string[]>>;

export const PLAYER_REPLIES: Record<PersonalityTrait, Replies> = {
  // ===== PROFESIONAL: terukur, spesifik, jarang berlebihan =====
  PROFESSIONAL: {
    PRAISE: {
      POSITIVE: [
        'Terima kasih, Coach. Masih ada dua hal yang ingin kuperbaiki, tetapi senang mendengarnya.',
        'Aku catat, Coach. Yang membantu sebenarnya jadwal latihan yang lebih teratur.',
        'bench :: Terima kasih, Coach. Aku berlatih seolah bermain besok, karena mungkin saja begitu.'
      ],
      NEUTRAL: [
        'Baik, Coach. Fokusku sudah di laga berikutnya.',
        'Terima kasih. Aku lebih tenang kalau angkanya konsisten sampai akhir musim.',
        'formHigh :: Rekamannya memang bagus. Lawan juga menontonnya, jadi aku sedang menyiapkan pilihan lain.'
      ],
      NEGATIVE: [
        'formLow :: Dengan segala hormat, Coach, laga terakhirku tidak layak dipuji. Aku lebih butuh catatannya.',
        'Aku lebih suka catatan yang bisa kukerjakan, Coach. Pujian tidak memberi tahu apa yang harus kulakukan besok.',
        'again :: Kalimat itu sudah kudengar, Coach. Adakah sesuatu yang belum Coach katakan?'
      ]
    },
    CRIT: {
      POSITIVE: [
        'topic=CRIT_PERF :: Penilaian yang adil, Coach. Malam ini rekamannya kutonton ulang dari awal.',
        'topic=CRIT_PERF :: Aku menemukan hal yang sama di catatanku. Kita sepakat, jadi tinggal dikerjakan.',
        'topic=TRAINING :: Bisa, Coach. Aku susun jadwalnya dan kukirim sebelum makan malam.',
        'topic=CRIT_ATTITUDE :: Coach benar. Aku membawa urusan evaluasi ke tengah scrim, dan itu tidak pada tempatnya.'
      ],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Nadaku mungkin terdengar dingin, Coach. Itu bukan maksudku, tetapi aku mengerti kalau salah dibaca.', 'topic=CRIT_ATTITUDE :: Baik, Coach. Akan kuperhatikan caraku bicara. Isinya tetap perlu disampaikan.', 
        'topic=CRIT_PERF :: Aku mengerti, Coach. Boleh kita bahas satu contoh yang konkret nanti sore?',
        'topic=CRIT_PERF :: Baik. Aku tidak sepenuhnya setuju, tetapi akan kucoba dengan cara Coach.',
        'topic=TRAINING :: Porsinya kutambah, Coach. Kualitasnya kita lihat setelah sepekan.'
      ],
      NEGATIVE: ['topic=CRIT_ATTITUDE :: Yang kudengar soal penampilanku di mata orang, Coach. Aku lebih suka dinilai dari pekerjaanku.', 
        'tone=HARSH :: Isinya bisa kuterima, Coach. Cara menyampaikannya tidak.',
        'Aku sudah mengerjakan persis yang diminta, Coach. Kalau ukurannya berubah, tolong beri tahu sejak awal.',
        'formHigh :: Angkaku sedang yang terbaik musim ini, Coach. Aku tidak paham dasar kritik ini.',
        'topic=TRAINING :: Jam latihanku ada catatannya, Coach. Silakan diperiksa sebelum dibicarakan.'
      ]
    },
    MOTIVATE: {
      POSITIVE: [
        'Aku siap, Coach. Persiapannya sudah selesai, tinggal dijalankan.',
        'hasNext :: Aku sudah menonton cara {lawan} membuka game. Ada celah di sisi yang jarang mereka jaga.',
        'Terima kasih, Coach. Kepercayaan seperti itu membuat keputusan sulit terasa lebih ringan.'
      ],
      NEUTRAL: ['Baik, Coach. Kita jalankan sesuai rencana.', 'Semangatku tidak banyak berubah, Coach. Yang kujaga adalah rutinitasnya.'],
      NEGATIVE: [
        'tone=HARSH :: Suara keras tidak membuat persiapan lebih rapi, Coach.',
        'Aku tidak kekurangan semangat, Coach. Aku kekurangan informasi soal rencana kita.'
      ]
    },
    REASSURE: {
      POSITIVE: [
        'Terima kasih sudah menjelaskannya langsung, Coach. Sekarang aku tahu apa yang harus kukerjakan.',
        'bench :: Kalau ukurannya jelas, aku bisa menunggu. Aku buktikan di latihan.',
        'starter :: Baik, Coach. Dengan kepastian itu aku bisa fokus sepenuhnya pada permainan.'
      ],
      NEUTRAL: ['Aku mengerti situasinya, Coach.', 'bench :: Baik. Aku akan bertanya lagi kalau sebulan ke depan tidak ada yang berubah.', 'starter :: Aku memang tidak sedang khawatir, Coach, tetapi terima kasih.'],
      NEGATIVE: [
        'bench :: Aku menghormati keputusannya, Coach. Aku juga harus memikirkan masa depanku.',
        'bench promised :: Coach mengatakan hal serupa waktu itu, dan aku masih duduk di tempat yang sama.',
        'Aku butuh kepastian, Coach, bukan kalimat yang bisa berarti dua hal.'
      ]
    }
  },

  // ===== TEMPERAMENTAL: pendek, meletup, cepat panas dan cepat reda =====
  TEMPERAMENTAL: {
    PRAISE: {
      POSITIVE: ['Nah, itu yang ingin kudengar. Laga berikutnya mereka habis, Coach.', 'Akhirnya ada yang melihat. Aku tambah lagi nanti.', 'lastWon :: Aku masih panas sejak kemenangan itu, Coach. Beri aku lawan berikutnya sekarang juga.'],
      NEUTRAL: ['Iya, Coach. Dari dulu juga kubilang aku bisa.', 'Baik. Yang lain juga diberi tahu, supaya mereka mengikuti tempoku.', 'bench :: Terima kasih. Tetapi pujian terasa aneh dari orang yang tidak memainkanku.'],
      NEGATIVE: ['Baru sekarang? Selama ini Coach melihat ke mana?', 'formLow :: Jangan menghiburku. Aku tahu permainanku buruk dan aku sudah cukup kesal.', 'again :: Dipuji terus begini malah membuatku curiga, Coach.']
    },
    CRIT: {
      POSITIVE: ['topic=CRIT_PERF :: Aku juga kesal pada diriku sendiri. Tunggu saja laga berikutnya.', 'Baik, baik. Coach benar, dan aku benci mengakuinya.', 'topic=TRAINING :: Beri aku lawan scrim yang paling menyebalkan. Aku mau berlatih sampai menang.', 'topic=CRIT_ATTITUDE :: Aku kelepasan, Coach. Nanti aku minta maaf langsung kepada yang lain.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Aku memang meledak kemarin. Lima menit kemudian aku sudah lupa, jadi lupakan juga, Coach.', 'topic=CRIT_ATTITUDE :: Aku coba diam lebih lama sebelum bicara. Tidak janji selalu berhasil.', 'topic=CRIT_PERF :: Baiklah. Tetapi itu juga soal rotasi tim, bukan hanya aku.', 'Aku dengar. Beri aku sepuluh menit sendirian, setelah itu kita kerjakan.', 'topic=TRAINING :: Ya, aku tambah. Asal jangan dihitung setiap jam.'],
      NEGATIVE: [
        'Kenapa selalu aku yang pertama disalahkan? Coba tanya yang lain sekali saja.',
        'Terserah, Coach. Cadangkan saja aku kalau itu membuat Coach senang.',
        'tone=HARSH :: Bicara seperti itu sekali lagi dan aku keluar dari ruangan ini.',
        'again :: Lagi? Coach menyimpan daftar kesalahanku atau bagaimana?',
        'topic=CRIT_ATTITUDE :: Sikapku begini karena aku peduli. Yang diam saja justru tidak pernah ditegur.'
      ]
    },
    MOTIVATE: {
      POSITIVE: ['Sudah, jangan bicara lagi, Coach. Aku mau main sekarang.', 'hasNext :: Sebut nama {lawan} sekali lagi dan aku tidak akan bisa tidur. Bagus.', 'Tanganku sudah gatal, Coach. Lepaskan saja aku dari menit pertama.'],
      NEUTRAL: ['Iya, aku siap. Tidak usah ditanya dua kali.', 'Tenang, Coach. Apinya masih menyala.'],
      NEGATIVE: ['tone=HARSH :: Jangan membentakku. Aku bukan anak kecil.', 'Aku sudah cukup panas, Coach. Ditambah lagi, aku malah meledak.', 'lossStreak>=2 :: Kita kalah terus dan jawabannya pidato?']
    },
    REASSURE: {
      POSITIVE: ['bench :: Baik, aku pegang ucapan itu. Jangan sampai aku menagihnya, Coach.', 'starter :: Nah, begitu baru jelas, Coach. Sekarang aku bisa bermain lepas.', 'Aku lega. Sejak kemarin aku menunggu Coach mengatakan itu.'],
      NEUTRAL: ['bench :: Ya sudah, aku tunggu. Kesabaranku ada batasnya, Coach tahu itu.', 'starter :: Aku bermain setiap pekan, Coach. Kenapa ini perlu dibahas?', 'Baik. Kita lihat nanti apakah kenyataannya sama.'],
      NEGATIVE: ['bench :: Itu hanya ucapan. Tim lain mau memainkanku besok.', 'bench promised :: Coach sudah berjanji dan aku tetap duduk. Untuk apa aku percaya kali ini?', 'starter :: Jadi posisiku memang sedang dibicarakan? Bagus, terima kasih sudah membuatku gelisah.', 'Aku tidak mau dengar penjelasan yang berputar-putar.']
    }
  },

  // ===== AMBISIUS: selalu soal target =====
  AMBITIOUS: {
    PRAISE: {
      POSITIVE: ['Terima kasih, Coach. Targetku tetap gelar, jadi ini baru setengah jalan.', 'Bagus. Sekarang beri aku tugas yang lebih sulit.', 'formHigh :: Aku ingin namaku ada di daftar MVP, Coach. Pekan ini aku merasa lebih dekat.'],
      NEUTRAL: ['Bagus saja belum cukup untukku, Coach.', 'Aku simpan pujiannya sampai kita mengangkat piala.', 'bench :: Terima kasih, Coach. Aku akan lebih senang mendengarnya setelah bermain.'],
      NEGATIVE: ['Pujian tidak ada gunanya kalau tim ini tidak juara, Coach.', 'formLow :: Kalau ini sudah dianggap bagus, ukuran kita terlalu rendah.', 'lossStreak>=2 :: Kita sedang kalah, Coach. Aku tidak bisa menikmati pujian sekarang.']
    },
    CRIT: {
      POSITIVE: ['Itu yang kubutuhkan, Coach. Pemain terbaik tidak dibiarkan nyaman.', 'topic=CRIT_PERF :: Tepat. Aku ingin menjadi yang terbaik di posisi ini, jadi jangan ditahan.', 'topic=TRAINING :: Tambah saja porsinya. Aku yang akan mematikan lampu ruang latihan.', 'topic=CRIT_ATTITUDE :: Aku terlalu sibuk mengejar angkaku sendiri. Akan kuperbaiki, Coach.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Aku menuntut banyak karena aku ingin menang, Coach. Caranya bisa kuubah, tuntutannya tidak.', 'topic=CRIT_ATTITUDE :: Baik. Kalau itu membuat tim lebih cepat juara, aku ikuti.', 'topic=CRIT_PERF :: Aku tahu, Coach. Aku juga tidak puas.', 'topic=CRIT_PERF :: Baik. Beri aku ukuran yang jelas supaya aku bisa melewatinya.', 'topic=TRAINING :: Bisa. Asal latihannya membuatku lebih baik, bukan hanya lebih lelah.'],
      NEGATIVE: ['topic=CRIT_ATTITUDE :: Aku tidak datang ke sini untuk disukai semua orang, Coach.', 'Kalau tim ini meragukanku, mungkin aku butuh tim yang tidak.', 'formHigh :: Aku membawa tim ini beberapa laga terakhir, dan ini yang kudapat?', 'topic=CRIT_ATTITUDE :: Menuntut banyak dari rekan satu tim itu bukan sikap buruk, Coach. Itu cara menjadi juara.', 'bench :: Aku tidak bisa membuktikan apa pun dari kursi cadangan, Coach.']
    },
    MOTIVATE: {
      POSITIVE: ['hasNext :: Laga seperti ini alasan aku menjadi pemain, Coach.', 'bigNext :: Melawan {lawan}, dengan semua orang menonton. Aku tidak meminta lebih.', 'Aku mau tanggung jawab itu. Berikan kepadaku di menit-menit akhir.'],
      NEUTRAL: ['Aku selalu siap, Coach. Itu tidak pernah jadi masalah.', 'Semangat ada. Yang kucari tinggal hasilnya.'],
      NEGATIVE: ['Semangatku tidak perlu dipancing, Coach. Kepercayaan yang kubutuhkan.', 'bench :: Sulit bersemangat untuk laga yang akan kutonton, Coach.', 'tone=HARSH :: Meragukanku bukan cara yang tepat untuk membuatku bermain lebih baik.']
    },
    REASSURE: {
      POSITIVE: ['bench :: Baik. Beri aku satu kesempatan dan aku tidak akan mengembalikannya.', 'starter :: Bagus, Coach. Sekarang kita bisa bicara soal gelar, bukan soal kursi.', 'Terima kasih sudah terus terang. Aku bisa bekerja dengan itu.'],
      NEUTRAL: ['bench :: Aku tidak datang ke sini untuk menonton, Coach. Tetapi baiklah, aku tunggu sebentar.', 'starter :: Posisi utama hanya awalnya. Aku ingin peran yang lebih besar.', 'Aku mengerti. Aku akan mengingat percakapan ini.'],
      NEGATIVE: ['bench :: Kalau aku tidak bermain, karierku berhenti. Aku ingin kemungkinan pindah dibicarakan.', 'bench promised :: Waktu itu Coach meminta aku menunggu. Aku sudah menunggu, dan tidak ada yang terjadi.', 'Aku butuh proyek yang membutuhkan aku, Coach. Dari jawaban ini aku belum yakin.']
    }
  },

  // ===== SENSITIF: ragu, jujur soal rasa takut, butuh kejelasan =====
  SENSITIVE: {
    PRAISE: {
      POSITIVE: ['Sungguh? Aku sempat mengira Coach kecewa. Terima kasih.', 'Aku akan mengingat ini setiap kali mulai ragu, Coach.', 'bench :: Aku kira tidak ada yang memperhatikan latihanku. Terima kasih, Coach.'],
      NEUTRAL: ['Terima kasih, Coach. Semoga aku bisa mengulanginya.', 'Aku senang mendengarnya. Agak gugup juga, karena sekarang harus dijaga.'],
      NEGATIVE: ['formLow :: Coach hanya menghiburku, ya? Aku tahu aku bermain buruk.', 'Kalau dipuji begini, aku justru takut mengecewakan Coach berikutnya.', 'tone=HARSH :: Itu pujian, atau Coach sebenarnya kesal? Aku tidak bisa membedakannya.']
    },
    CRIT: {
      POSITIVE: ['Terima kasih sudah mengatakannya dengan baik, Coach. Akan kuperbaiki satu per satu.', 'topic=CRIT_PERF :: Aku memang merasa ada yang salah. Lega karena sekarang jelas.', 'topic=TRAINING :: Aku mau, Coach. Bolehkah pelatih ikut menonton? Aku lebih cepat belajar kalau langsung diberi tahu.', 'topic=CRIT_ATTITUDE :: Aku mudah kesal karena malu setelah bermain buruk, bukan karena mereka. Aku akan bicara lagi dengan yang lain.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Kepalaku penuh belakangan ini, dan rupanya terlihat. Akan kujaga, Coach.', 'topic=CRIT_ATTITUDE :: Maaf kalau terlihat begitu. Aku tidak bermaksud membuat yang lain tidak nyaman.', 'Iya, Coach. Maaf.', 'Aku mengerti. Beri aku sedikit waktu untuk mencernanya.', 'topic=TRAINING :: Akan kucoba, Coach. Semoga tidak mengganggu yang lain.'],
      NEGATIVE: ['topic=CRIT_ATTITUDE :: Aku tidak sadar aku mengganggu yang lain, Coach. Kenapa tidak ada yang memberitahuku?', 'topic=CRIT_ATTITUDE :: Jadi semua orang membicarakan sikapku, ya.', 
        'topic=CRIT_PERF :: Aku tidak tahu harus menjawab apa, Coach. Mungkin aku memang belum cukup baik.',
        'Boleh aku keluar sebentar, Coach? Aku sulit berpikir sekarang.',
        'topic=CRIT_PERF tone=HARSH :: Aku sudah tidak tidur memikirkan permainanku. Coach tidak perlu menambahnya.', 'tone=HARSH :: Kalimat itu akan terus kudengar sampai malam, Coach.',
        'again :: Sudah kucoba memperbaikinya sejak terakhir kali. Rupanya tidak terlihat, ya.',
        'formHigh :: Aku kira kali ini aku sudah bermain bagus. Ternyata belum juga.'
      ]
    },
    MOTIVATE: {
      POSITIVE: ['Terima kasih sudah percaya, Coach. Aku tidak merasa sendirian lagi.', 'Dengan begitu aku bisa bermain lebih lepas. Sungguh.', 'hasNext :: Aku sempat takut memikirkan {lawan}. Sekarang tinggal gugup sedikit.'],
      NEUTRAL: ['Akan kucoba, Coach. Tanganku masih agak dingin.', 'Semoga cukup, Coach.'],
      NEGATIVE: ['Bebannya terasa berat, Coach. Aku jadi makin takut salah.', 'tone=HARSH :: Kalau Coach bicara seperti itu, yang terdengar di kepalaku hanya kesalahanku.', 'bigNext :: Semua orang membicarakan laga melawan {lawan}. Aku berharap kita bicara soal hal lain.']
    },
    REASSURE: {
      POSITIVE: ['bench :: Aku kira aku sudah tidak dianggap. Terima kasih sudah memberi tahu.', 'starter :: Aku selalu khawatir digantikan setiap kali melakukan kesalahan. Terima kasih, Coach.', 'Lega mendengarnya langsung dari Coach.'],
      NEUTRAL: ['bench :: Baik, Coach. Aku coba bersabar.', 'starter :: Terima kasih. Semoga aku tidak merusaknya.', 'Aku mengerti. Boleh aku bertanya lagi kalau nanti ragu?'],
      NEGATIVE: ['bench :: Jadi aku memang bukan pilihan, ya.', 'bench promised :: Waktu itu aku percaya, Coach. Sekarang aku tidak tahu harus percaya yang mana.', 'starter :: Apakah ada yang mengeluhkan aku? Kenapa kita membicarakan ini?', 'Dari nadanya, aku merasa keputusannya sudah dibuat.']
    }
  },

  // ===== AROGAN: sinis, menganggap pujian sebagai hak =====
  ARROGANT: {
    PRAISE: {
      POSITIVE: ['Jelas, Coach. Tetapi terima kasih sudah mengakuinya.', 'Senang akhirnya penilaian kita sama.', 'lastWon starter :: Aku yang membuka jalan, yang lain tinggal masuk. Coach melihatnya dengan benar.'],
      NEUTRAL: ['Aku tahu siapa yang terbaik di posisi ini.', 'Itu permainan biasaku, Coach.', 'bench :: Kalau aku sebagus itu, susunan pemainnya aneh, bukan?'],
      NEGATIVE: ['Kalau begitu hari ini aku tidak perlu ikut sesi tambahan, bukan?', 'Tidak ada yang bisa menghentikanku sekarang, Coach. Evaluasinya untuk yang lain saja.', 'formLow :: Bahkan saat aku bermain setengah tenaga, Coach tetap terkesan. Menarik.']
    },
    CRIT: {
      POSITIVE: ['topic=CRIT_PERF :: Baiklah. Mungkin ada satu hal yang bisa kutingkatkan. Satu.', 'Coach satu-satunya orang yang boleh mengatakan itu kepadaku.', 'topic=TRAINING :: Aku berlatih. Bukan karena perlu, tetapi supaya tidak ada yang berani bertanya lagi.', 'topic=CRIT_ATTITUDE :: Baik, nadaku kuturunkan. Pendapatku tetap sama.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Aku tidak pandai berpura-pura, Coach. Tetapi baik, aku simpan komentarku sampai scrim selesai.', 'topic=CRIT_ATTITUDE :: Kalau yang lain terganggu, mereka bisa mengatakannya langsung kepadaku.', 'topic=CRIT_PERF :: Itu soal draft, Coach. Bukan aku.', 'Aku dengarkan. Setuju itu urusan lain.', 'topic=TRAINING :: Aku lebih suka kualitas daripada jumlah jam, Coach.'],
      NEGATIVE: ['Coach tahu berapa tim yang menanyakan kontrakku?', 'topic=CRIT_PERF :: Lucu. Orang lain membayar untuk menonton permainan yang Coach kritik.', 'formHigh :: Lihat lagi angkaku, lalu lihat angka yang lain. Setelah itu kita bicara.', 'topic=CRIT_ATTITUDE :: Yang Coach sebut sikap, di tim lain disebut percaya diri.', 'again :: Masih soal itu? Kukira Coach sudah menemukan bahan lain.']
    },
    MOTIVATE: {
      POSITIVE: ['Tenang, Coach. Beri aku ruang, sisanya urusanku.', 'hasNext :: {lawan} sebaiknya memakai satu ban untukku. Atau dua.', 'Bagus. Aku memang suka kalau semua orang menonton.'],
      NEUTRAL: ['Aku selalu siap. Sebaiknya Coach bicara dengan yang lain.', 'Tidak perlu diminta, Coach.'],
      NEGATIVE: ['Aku tahu cara menang, Coach. Simpan pidatonya untuk pemain yang membutuhkannya.', 'tone=HARSH :: Menantangku lewat hinaan? Kukira Coach lebih kreatif.', 'bench :: Coach ingin aku bersemangat dari bangku cadangan? Itu lelucon yang bagus.']
    },
    REASSURE: {
      POSITIVE: ['bench :: Bagus kalau Coach menyadarinya. Tim ini membutuhkan aku.', 'starter :: Tentu saja aman. Siapa yang mau menggantikanku?', 'Senang kita sepakat soal nilaiku, Coach.'],
      NEUTRAL: ['bench :: Baiklah. Jangan terlalu lama, Coach.', 'starter :: Aku tidak pernah meragukannya.', 'Terserah. Permainan yang akan menjawabnya.'],
      NEGATIVE: ['bench :: Kalau aku tidak bermain, agenku yang akan melanjutkan percakapan ini.', 'bench promised :: Coach sudah pernah mengatakan itu. Aku tidak suka menunggu dua kali.', 'starter :: Kalau posisiku perlu dijelaskan, berarti ada yang salah dengan penilaian Coach.', 'Pemain sepertiku tidak menunggu penjelasan, Coach.']
    }
  },

  // ===== PEMIMPIN: berbicara atas nama tim =====
  LEADER: {
    PRAISE: {
      POSITIVE: ['Terima kasih, Coach. Akan kusampaikan kepada yang lain, karena itu juga milik mereka.', 'lossStreak=0 :: Suasana tim sedang bagus. Aku hanya menjaga supaya tidak ada yang tertinggal.', 'lossStreak>=2 :: Terima kasih, Coach. Tim butuh mendengar sesuatu yang baik sekarang.'],
      NEUTRAL: ['Baik, Coach. Kita jaga ritmenya.', 'Kalau boleh, puji juga yang bekerja tanpa terlihat, Coach.', 'bench :: Terima kasih. Dari bangku cadangan pun masih banyak yang bisa kukerjakan.'],
      NEGATIVE: ['Jangan dulu, Coach. Rotasi kita masih bocor dan semua orang tahu.', 'formLow :: Kalau aku dipuji sekarang, yang lain akan bertanya-tanya. Permainanku belum pantas.', 'again :: Bagikan pujiannya, Coach. Kalau hanya untukku, yang lain mulai merasa.']
    },
    CRIT: {
      POSITIVE: ['Itu tanggung jawabku. Malam ini aku kumpulkan tim dan kita bahas bersama.', 'Terima kasih sudah bicara kepadaku lebih dulu, Coach. Aku yang akan memulai perbaikannya.', 'topic=TRAINING :: Aku tambah porsinya dan kuajak dua orang lagi. Sendirian tidak banyak gunanya.', 'topic=CRIT_ATTITUDE :: Kalau aku saja begitu, yang lain akan mengikuti. Coach benar menegurku.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Mungkin aku terlalu sibuk mengurus yang lain sampai lupa caraku sendiri. Akan kuperiksa.', 'topic=CRIT_ATTITUDE :: Aku dengar, Coach. Akan kutanyakan juga kepada tim, supaya aku tahu bagaimana mereka melihatnya.', 'topic=CRIT_PERF :: Baik, Coach. Akan kulihat dari sisi komunikasi tim.', 'Aku terima. Beri aku waktu sampai evaluasi berikutnya.', 'topic=TRAINING :: Bisa, asal tidak memotong sesi bersama.'],
      NEGATIVE: ['Aku terima untuk diriku, Coach. Tetapi jangan jatuhkan tim ini di depan umum.', 'blamed :: Setelah ucapan Coach di depan wartawan, tim butuh dilindungi. Bukan ditambah lagi.', 'tone=HARSH :: Kalau Coach bicara begini kepada pemain yang lebih muda, dia tidak akan bangkit. Aku mohon dipikirkan.', 'topic=CRIT_ATTITUDE :: Aku berbicara keras karena tidak ada yang lain yang mau. Jangan salah membacanya, Coach.']
    },
    MOTIVATE: {
      POSITIVE: ['Siap, Coach. Yang lain menjadi urusanku sebelum naik panggung.', 'hasNext :: Aku sudah bicara dengan yang lain soal {lawan}. Mereka siap, dan aku juga.', 'Kalau ada yang goyah di tengah game, suaraku yang akan mereka dengar dulu.'],
      NEUTRAL: ['Baik. Aku jaga supaya semua tetap fokus.', 'Tim sudah tahu tugasnya, Coach.'],
      NEGATIVE: ['Tim sedang tegang, Coach. Yang kami butuhkan ketenangan, bukan dorongan.', 'lossStreak>=2 :: Kami tidak kekurangan semangat, Coach. Kami kekurangan jawaban.', 'tone=HARSH :: Aku bisa menerimanya, Coach. Tetapi jangan ulangi itu di depan yang lain.']
    },
    REASSURE: {
      POSITIVE: ['Terima kasih kepercayaannya. Apa pun peranku, tim tidak akan melihatku mengeluh.', 'bench :: Aku tunggu waktunya, Coach. Sementara itu aku bantu yang sedang bermain.', 'starter :: Bagus. Sekarang aku bisa memikirkan yang lain, bukan diriku sendiri.'],
      NEUTRAL: ['Aku ikut keputusan Coach demi tim.', 'bench :: Baik. Aku hanya minta alasannya juga dijelaskan kepada yang lain.', 'starter :: Aku baik-baik saja, Coach. Coba tanyakan juga kepada yang di bangku cadangan.'],
      NEGATIVE: ['bench :: Sulit memimpin dari luar permainan, Coach. Aku harap itu dipertimbangkan.', 'bench promised :: Aku sudah menenangkan yang lain dengan janji Coach. Sekarang aku harus bilang apa kepada mereka?', 'Kalau peranku berubah, tim harus mendengarnya dari Coach. Bukan dari gosip.']
    }
  },

  // ===== SANTAI: ringan, bercanda kering =====
  EASYGOING: {
    PRAISE: {
      POSITIVE: ['Wah, terima kasih, Coach. Makan siangku jadi terasa lebih enak.', 'Senang mendengarnya. Kita lanjutkan saja pelan-pelan.', 'formHigh :: Aku juga heran kenapa semuanya kena belakangan ini. Jangan ditanya, nanti hilang.'],
      NEUTRAL: ['Oke, Coach. Terima kasih.', 'Bagus kalau begitu. Ada lagi?', 'bench :: Terima kasih, Coach. Kursi cadangannya juga nyaman, tetapi jangan terlalu lama.'],
      NEGATIVE: ['Berarti besok boleh datang agak siang, Coach?', 'formLow :: Serius? Aku kira tadi mau dimarahi. Ya sudah, aku santai saja.', 'Kalau sudah bagus, latihannya bisa dikurangi sedikit, bukan?']
    },
    CRIT: {
      POSITIVE: ['Baik, Coach. Kali ini aku serius, sampai aku sendiri kaget.', 'topic=CRIT_PERF :: Iya, itu memang malasku. Aku perbaiki.', 'topic=TRAINING :: Ya sudah, aku datang lebih pagi. Tolong siapkan kopi, Coach.', 'topic=CRIT_ATTITUDE :: Aku terlalu banyak bercanda saat scrim, ya. Baik, aku simpan untuk makan malam.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Aku kira aku hanya bercanda, Coach. Tetapi baik, akan kulihat dulu siapa yang tidak tertawa.', 'topic=CRIT_ATTITUDE :: Oke, bercandanya kukurangi. Separuh dulu.', 'Iya, Coach. Nanti kucoba.', 'Aku catat di kepala. Semoga tidak hilang sebelum makan malam.', 'Masuk akal, Coach. Aku tidak akan membantah hari ini.', 'Oke, aku dengar. Pelan-pelan saja, ya.', 'topic=TRAINING :: Ditambah, ya. Sedikit dulu, Coach, jangan langsung banyak.'],
      NEGATIVE: ['topic=CRIT_ATTITUDE :: Kalau semua orang tegang terus, siapa yang membuat mereka tertawa, Coach?', 'Aduh, Coach. Jangan tegang begitu, besok juga ada game lagi.', 'topic=CRIT_PERF :: Aku tidak merasa seburuk itu. Coach kurang tidur, mungkin?', 'tone=HARSH :: Biasanya aku bisa bercanda soal apa saja. Yang ini tidak.', 'topic=TRAINING :: Kalau latihannya makin lama, yang hilang duluan rasa senangnya, Coach.']
    },
    MOTIVATE: {
      POSITIVE: ['Oke, Coach. Kali ini aku bermain seperti orang yang belum sarapan.', 'Santai di luar, serius di dalam. Coach tahu aku bisa.', 'hasNext :: {lawan}, ya. Baik, kali ini aku mandi lebih awal dan langsung siap.'],
      NEUTRAL: ['Oke, siap saja.', 'Aku main seperti biasa, Coach. Biasanya cukup.'],
      NEGATIVE: ['Pelan, Coach. Aku bermain lebih baik kalau tidak dipanas-panasi.', 'tone=HARSH :: Kalau begini suasananya, aku lebih suka diam dulu, Coach.', 'bigNext :: Semua orang tegang soal {lawan}. Biarkan satu orang saja tetap santai.']
    },
    REASSURE: {
      POSITIVE: ['Tidak masalah, Coach. Yang penting tim menang.', 'bench :: Aman, Coach. Aku tunggu, sambil menghabiskan camilan di bangku cadangan.', 'starter :: Oh, aku tidak khawatir. Tetapi enak juga mendengarnya.'],
      NEUTRAL: ['Oke, Coach. Kabari saja kalau ada perubahan.', 'bench :: Ya sudah. Asal jangan sampai aku lupa rasanya naik panggung.', 'starter :: Kursinya masih kursiku, berarti aman.'],
      NEGATIVE: ['Hmm. Jujur, aku jadi agak malas mendengarnya, Coach.', 'bench :: Aku memang santai, Coach, tetapi bukan berarti aku tidak ingin bermain.', 'bench promised :: Aku jarang menagih, Coach. Tetapi yang waktu itu belum jadi, bukan?']
    }
  },

  // ===== LOYAL: klub dan pendukung di atas segalanya =====
  LOYAL: {
    PRAISE: {
      POSITIVE: ['Terima kasih, Coach. Tidak ada tempat lain yang kuinginkan untuk bermain seperti ini.', 'starter lastWon :: Itu untuk orang-orang yang selalu datang menonton kita.', 'lastWon :: Melihat pendukung kita pulang gembira sudah cukup untukku, Coach.'],
      NEUTRAL: ['Baik, Coach. Demi klub.', 'Terima kasih. Aku hanya mengerjakan bagianku.', 'bench :: Bermain atau tidak, aku tetap bagian dari tim ini, Coach.'],
      NEGATIVE: ['Terima kasih, tetapi tolong puji juga yang lain. Mereka jarang mendengarnya.', 'formLow :: Klub ini pantas mendapat permainan yang lebih baik dariku, Coach. Jangan dipuji dulu.']
    },
    CRIT: {
      POSITIVE: ['Aku mengerti, Coach. Aku tidak mau mengecewakan klub ini.', 'Coach berhak menuntut lebih. Aku juga menuntut lebih dari diriku.', 'topic=TRAINING :: Aku akan datang lebih awal, Coach. Kunci ruang latihannya titipkan saja kepadaku.', 'topic=CRIT_ATTITUDE :: Kalau sikapku merugikan tim, aku yang harus berubah. Maaf, Coach.'],
      NEUTRAL: ['topic=CRIT_ATTITUDE :: Aku terbawa suasana karena ingin klub ini menang. Akan kujaga, Coach.', 'topic=CRIT_ATTITUDE :: Aku tidak ingin menjadi beban bagi tim. Akan kujaga sikapku.', 'Baik, Coach. Akan kuperbaiki.', 'topic=CRIT_PERF :: Aku percaya penilaian Coach, meski berat mendengarnya.', 'topic=TRAINING :: Siap, Coach. Aku ikut jadwal yang Coach buat.'],
      NEGATIVE: ['Aku sudah memberikan semuanya untuk klub ini, Coach. Kalimat itu menyakitkan.', 'tone=HARSH :: Aku tidak akan membalasnya, Coach. Aku hanya berharap Coach tidak bersungguh-sungguh.', 'topic=CRIT_ATTITUDE :: Orang boleh meragukan permainanku. Kesetiaanku jangan.', 'again :: Aku sudah berusaha sejak percakapan yang lalu, Coach. Aku harap itu dihitung.']
    },
    MOTIVATE: {
      POSITIVE: ['Untuk lambang di dada ini, aku selalu siap, Coach.', 'bigNext :: Laga melawan {lawan} selalu berbeda untuk pendukung kita. Untukku juga.', 'Coach percaya kepadaku, jadi aku tidak akan main setengah-setengah.'],
      NEUTRAL: ['Siap, Coach.', 'Aku ikut arahan Coach.'],
      NEGATIVE: ['Aku selalu siap untuk klub ini, Coach. Rasanya aneh kalau masih ditanya.', 'lossStreak>=2 :: Tidak ada yang lebih ingin menang daripada aku, Coach. Percayalah.', 'tone=HARSH :: Tidak perlu seperti itu, Coach. Aku ada di pihakmu.']
    },
    REASSURE: {
      POSITIVE: ['bench :: Aku akan menunggu giliranku, Coach. Berapa lama pun.', 'starter :: Terima kasih, Coach. Aku akan menjaga tempat ini baik-baik.', 'Aku percaya kepada Coach. Itu sudah cukup.'],
      NEUTRAL: ['Aku percaya keputusan Coach.', 'bench :: Baik, Coach. Aku tetap datang paling awal, seperti biasa.', 'starter :: Aku tidak pernah meragukannya, Coach.'],
      NEGATIVE: ['bench :: Aku tidak akan ke mana-mana, Coach. Tetapi jujur, aku kecewa.', 'bench promised :: Aku membela Coach di depan yang lain waktu itu. Kali ini lebih sulit.', 'Aku berharap mendengar sesuatu yang lebih jelas dari orang yang kupercaya.']
    }
  }
};

/** Moments strong enough that any personality would bring them up. */
export const SHARED_REPLIES: Record<ChatOutcome, string[]> = {
  POSITIVE: [
    'group=REASSURE starter kept :: Coach pernah meminta aku menunggu, dan sekarang aku bermain. Itu berarti banyak untukku.',
    'lastBad warm :: Percakapan kita yang terakhir tidak berjalan baik. Senang kita bisa bicara lagi seperti ini.',
    'group=PRAISE backed :: Coach juga membelaku di depan wartawan. Aku membaca semuanya.',
    'group=MOTIVATE backed lossStreak>=1 :: Setelah Coach membelaku di depan media, aku berutang satu permainan bagus.',
    'group=CRIT warm again :: Coach sabar sekali mengulanginya. Kali ini aku benar-benar mengerti.',
    'group=REASSURE bench unhappy :: Aku memang kecewa, tetapi dibicarakan langsung seperti ini jauh lebih baik daripada menebak-nebak.'
  ],
  NEUTRAL: [
    'cold :: Baik, Coach.',
    'lastBad :: Aku masih memikirkan percakapan kita yang terakhir. Tetapi baiklah.',
    'topic=CRIT_PERF tired :: Aku dengar, Coach. Jujur, badanku sedang tidak ikut bekerja sama.',
    'group=MOTIVATE tired :: Kepalaku mau, Coach. Badanku yang meminta istirahat.',
    'group=CRIT blamed :: Sebagian sudah kubaca dari ucapan Coach di media.'
  ],
  NEGATIVE: [
    'cold lastBad :: Kita selalu berakhir di tempat yang sama setiap kali bicara, Coach.',
    'topic=CRIT_PERF tired :: Aku bermain dengan sisa tenaga selama ini, Coach. Tidak ada yang bertanya soal itu.',
    'group=CRIT blamed :: Pertama di depan kamera, sekarang di ruangan ini. Aku sudah menerima pesannya, Coach.',
    'group=MOTIVATE tired :: Yang kubutuhkan tidur, Coach. Bukan pidato.',
    'group=PRAISE unhappy :: Pujian tidak mengubah alasan aku kecewa, Coach.',
    'group=PRAISE blamed :: Belum lama ini pemain disalahkan di depan umum, sekarang dipuji. Yang mana yang Coach maksud?'
  ]
};
