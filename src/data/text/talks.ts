import type { PersonalityTrait } from '../../types';

/**
 * Team talks before and between games (Indonesian, standard register).
 * Format: 'conditions :: text'. Slots: {lawan}, {tim}. Facts: engine/teamTalk.ts.
 * Reactions describe what the coach sees; they are never quotes and never mention numbers.
 */
export const TALK_LINES: Record<string, string[]> = {
  // --- Sebelum laga ---
  CONFIDENT: [
    'Semua yang kita butuhkan sudah ada di latihan pekan ini. Jalankan saja.',
    'Aku tidak punya pidato panjang. Rencananya jelas, dan kalian lebih dari mampu.',
    'Dengarkan satu sama lain. Selama suara di tim ini tenang, kita selalu punya jalan.',
    'underdog :: Di atas kertas mereka lebih kuat. Di ruangan ini, aku tidak melihat alasan untuk takut.',
    'favorite :: Kalian lebih baik dari mereka. Tunjukkan itu dengan sabar, bukan terburu-buru.',
    'lossStreak>=2 :: Hasil kita belakangan ini buruk. Cara kalian bekerja tidak, dan aku melihatnya setiap hari.',
    'winStreak>=3 :: Kalian sudah tahu cara menang. Hari ini ulangi saja hal-hal kecilnya.',
    'prevLost :: Pertemuan terakhir milik {lawan}. Kita sudah mempelajarinya, dan hari ini mereka menghadapi tim yang berbeda.',
    'prevWon :: Kalian pernah mengalahkan {lawan}. Tidak perlu mengubah siapa kalian hari ini.',
    'playoff :: Panggungnya lebih besar, gamenya tetap sama. Percayai kebiasaan kalian.',
    'intl :: Mereka belum mengenal kita. Biarkan mereka mengenal kita lewat permainan yang rapi.'
  ],
  FIRE_UP: [
    'Tekan mereka sejak menit pertama. Aku ingin {lawan} tidak sempat bernapas.',
    'Ambil jungle mereka, ambil lane mereka, lalu ambil suara penonton mereka.',
    'Kalau ada yang harus ragu hari ini, pastikan itu mereka.',
    'derby :: Kalian tahu apa arti {lawan} bagi pendukung kita. Masuk ke sana dan buat tribun mereka diam.',
    'prevLost :: Ingat wajah mereka saat menang dari kita. Hari ini giliran kita.',
    'lossStreak>=2 :: Aku bosan melihat tim lain merayakan kemenangan di depan kita. Kalian juga.',
    'underdog :: Semua orang sudah menuliskan hasilnya. Robek kertas itu di menit-menit awal.',
    'winStreak>=3 :: Mereka sudah takut sebelum kita duduk. Jangan beri waktu untuk pulih.',
    'playoff :: Tidak ada lagi laga untuk menyimpan tenaga. Habiskan semuanya di atas panggung itu.'
  ],
  NO_PRESSURE: [
    'Bermainlah seperti saat scrim terbaik kalian. Tidak ada yang perlu dibuktikan.',
    'Kalau ada kesalahan, lewatkan. Yang kuminta hanya permainan berikutnya.',
    'Apa pun hasilnya, besok kita tetap bertemu di ruang latihan yang sama. Mainkan dengan lepas.',
    'underdog :: Tidak ada yang menunggu kita menang. Berarti seluruh bebannya ada di {lawan}.',
    'regular lossStreak>=2 :: Lupakan klasemen sampai laga ini selesai. Nikmati lagi permainannya.',
    'derby :: Biarkan tribun yang berisik. Di dalam headset hanya ada suara kalian.',
    'playoff :: Kalian sudah sampai di sini. Sekarang bermainlah seperti orang yang menyukai game ini.',
    'opener :: Laga pertama tidak menentukan musim. Cari ritmenya, sisanya menyusul.',
    'favorite :: Diunggulkan bukan berarti harus sempurna. Bermainlah dengan tenang dan nikmati.'
  ],
  DEMAND_WIN: [
    'Aku tidak menerima alasan hari ini. Kita datang untuk menang bersih.',
    'Hanya ada satu hasil yang bisa diterima, dan kalian sudah tahu yang mana.',
    'Aku sudah melihat kemampuan kalian. Sekarang aku menuntutnya.',
    'favorite :: Tim seperti kita tidak kehilangan game dari {lawan}. Buktikan tanpa celah.',
    'underdog :: Aku tidak peduli siapa yang diunggulkan. Kita pulang membawa kemenangan.',
    'winStreak>=3 :: Rangkaian ini hanya berhenti kalau kalian mengizinkannya. Jangan izinkan.',
    'lossStreak>=2 :: Cukup. Rangkaian kekalahan ini berakhir hari ini.',
    'derby :: Kalah dari {lawan} bukan pilihan. Tidak di laga ini.',
    'playoff :: Tim ini dibangun untuk malam seperti ini. Aku menuntut hasilnya.'
  ],
  OBJ_DISC: [
    'Satu kill tidak ada artinya kalau Turtle hilang. Datang lebih awal, datang berlima.',
    'Jaga sungai, jaga penglihatan, lalu Lord akan menjadi milik kita.',
    'Aku lebih suka permainan yang membosankan daripada satu war yang tidak perlu.',
    'underdog :: Kita tidak harus menang di setiap lane. Kita hanya harus hadir di setiap objektif.',
    'favorite :: Mereka akan memancing perkelahian karena hanya itu peluang mereka. Jangan ikut.',
    'prevLost :: Melawan {lawan} tidak ada ruang untuk ceroboh lagi. Hitung mundur setiap objektif bersama-sama.',
    'derby :: Laga ini akan memancing emosi. Yang paling sabar di sekitar Lord yang akan pulang menang.',
    'playoff :: Di babak ini satu Lord bisa menentukan segalanya. Perlakukan setiap objektif seperti yang terakhir.'
  ],

  // --- Jeda, unggul ---
  FINISH_IT: [
    'Kita unggul, belum selesai. Mereka hanya butuh satu celah untuk kembali.',
    'Simpan senyumnya. Game berikutnya dimulai dari nol.',
    'matchpoint :: Satu game lagi. Jangan memainkannya seolah sudah menang.',
    'shortGame :: Tadi berjalan cepat. Mereka malu, dan tim yang malu selalu datang lebih keras.',
    'longGame :: Kalian menang lewat kesabaran. Kali ini selesaikan lebih cepat, sebelum mereka percaya diri.',
    'objLost :: Kita menang, tetapi terlalu banyak objektif yang lepas. Celah itu akan mereka datangi lagi.',
    'derby :: {lawan} tidak akan menyerah begitu saja. Tutup pintunya sekarang.'
  ],
  PRAISE_KEEP: [
    'Itu permainan yang ingin kulihat. Komunikasinya jelas, geraknya bersama. Ulangi.',
    'Tidak ada yang perlu diubah. Minum, tarik napas, lalu lanjutkan.',
    'Kalian saling menutup kesalahan tadi. Itu yang membuatku tenang.',
    'shortGame :: Kalian menyelesaikannya sebelum mereka sempat bertanya apa yang terjadi. Pertahankan temponya.',
    'longGame :: Banyak tim akan panik di game sepanjang itu. Kalian tidak. Aku bangga melihatnya.',
    'objWon :: Setiap kali objektif muncul, kalian sudah ada di sana. Jaga kebiasaan itu.',
    'underdog :: Lihat ke seberang. Mereka yang diunggulkan, dan mereka yang sedang kebingungan.'
  ],
  STAY_CALM: [
    'Mereka akan mengubah sesuatu. Baca dulu, baru bergerak.',
    'Bersiaplah untuk draft yang berbeda. Kalau kalian terkejut, bertahan dulu sampai kita paham.',
    'Pelatih mereka sedang bicara lebih banyak daripada aku. Itu tanda baik, tetapi tetap waspada.',
    'matchpoint :: Mereka tidak punya apa-apa lagi untuk disimpan. Harapkan hal yang aneh di menit awal.',
    'objWon :: Mereka akan datang ke sungai dengan kekuatan penuh kali ini. Pasang penglihatan lebih awal.',
    'objLost :: Mereka tahu cara mengambil objektif dari kita. Kali ini kita tiba lebih dulu.'
  ],

  // --- Jeda, tertinggal ---
  HAIRDRYER: [
    'Yang tadi itu bukan tim yang kulatih. Bangun, sekarang juga.',
    'Tidak ada yang bicara, tidak ada yang bergerak. Kalian menonton mereka bermain.',
    'Aku tidak akan mencari kata yang halus. Itu buruk, dan kalian tahu itu.',
    'shortGame :: Selesai secepat itu? Pendukung kita bahkan belum sempat duduk.',
    'objLost :: Mereka mengambil objektif seolah kita tidak ada di peta. Itu berhenti sekarang.',
    'matchpointAgainst :: Satu game lagi seperti itu dan kita pulang. Putuskan sekarang apakah kalian mau.',
    'derby :: Dan ini terjadi melawan {lawan}. Aku harap kalian marah, karena aku marah.',
    'favorite :: Di atas kertas kita lebih kuat. Kertas tidak ikut bermain, dan tadi kalian juga tidak.'
  ],
  BELIEVE_RS: [
    'Lupakan game tadi. Tarik napas, lihat orang di sebelah kalian, lalu mulai lagi.',
    'Aku masih memegang tim yang sama seperti satu jam yang lalu. Percayaku tidak berubah.',
    'Seri ini belum selesai. Mereka yang sekarang harus menjaga keunggulan, bukan kita.',
    'longGame :: Selisihnya hanya satu keputusan di akhir. Kalian tidak sejauh yang kalian kira.',
    'shortGame :: Game itu berjalan salah sejak awal. Buang seluruhnya, tidak ada yang perlu dibawa.',
    'matchpointAgainst :: Jangan pikirkan seri. Menangkan satu game, lalu kita bicara lagi di sini.',
    'lossStreak>=2 :: Aku tahu kepala kalian penuh dengan hasil yang lalu. Letakkan di luar pintu, cukup untuk satu game.',
    'underdog :: Tidak ada yang mengira ini mudah. Kita masih berdiri, dan mereka tahu itu.'
  ],
  TACTICAL_RESET: [
    'Kita sudah melihat pola mereka. Dengarkan tiga perubahan ini, lalu jalankan persis.',
    'Tidak perlu emosi. Kesalahannya bisa ditunjuk, berarti bisa diperbaiki.',
    'Rencana awalnya tidak bekerja, dan itu urusanku. Ini penggantinya.',
    'objLost :: Masalahnya ada di sungai. Kita ubah waktu rotasi dan tiba lebih dulu.',
    'objWon :: Objektif milik kita, tetapi hasilnya tidak. Kita perbaiki cara memakai keunggulan itu.',
    'longGame :: Kita kalah di fase akhir. Kali ini susunannya harus selesai bekerja lebih cepat.',
    'shortGame :: Kita kalah di menit-menit awal. Tahan lane, jangan berkelahi sebelum waktunya.'
  ],

  // --- Jeda, imbang ---
  ALL_OUT_DECIDER: [
    'Tidak ada lagi yang perlu disimpan. Mainkan semua yang kalian punya.',
    'Kedua tim lelah. Menanglah karena kalian lebih menginginkannya.',
    'decider :: Satu game untuk semuanya. Setelah ini tidak ada kesempatan memperbaiki.',
    'decider derby :: Game penentuan melawan {lawan}. Kalian akan mengingat ini lama sekali, jadi pilih kenangannya.',
    'decider playoff :: Seluruh musim kita ada di game berikutnya. Aku tidak ingin memainkannya dengan tim lain.',
    'lastGameWon :: Momentumnya baru saja pindah ke kita. Jangan lepaskan.',
    'lastGameLost :: Mereka baru saja menyamakan. Balas sebelum mereka percaya bisa menang.'
  ],
  CALM_CLUTCH: [
    'Jangan panik. Tim yang paling tenang di sekitar Lord yang akan memenangkan ini.',
    'Kalau game menjadi panjang, itu milik kita. Tidak perlu memaksa apa pun.',
    'decider :: Semua orang akan bermain dengan tangan gemetar. Bicaralah lebih pelan dari biasanya.',
    'longGame :: Tadi kita sudah merasakan game panjang. Kita tahu jalannya, mereka juga. Yang sabar yang menang.',
    'objLost :: Kita terlalu terburu-buru di sekitar objektif. Tunggu semua datang, baru mulai.',
    'lastGameLost :: Satu game hilang, bukan serinya. Kembali ke hal yang kalian kuasai.'
  ],
  NO_FEAR: [
    'Buang semua keraguan. Kalau kalian melihat kesempatan, ambil, dan aku yang menanggung risikonya.',
    'Main berani. Aku lebih rela kalah karena mencoba daripada karena menunggu.',
    'decider :: Tim yang takut kalah akan bermain mundur. Biarkan itu mereka.',
    'underdog :: Kita tidak seharusnya sampai sejauh ini, kata mereka. Teruskan membuat mereka salah.',
    'lastGameWon :: Kalian baru saja melihat mereka goyah. Dorong lagi di tempat yang sama.',
    'shortGame :: Game tadi berakhir cepat. Yang berani lebih dulu, menang lebih dulu.'
  ]
};

export type TalkMood = 'FIRED' | 'READY' | 'LISTEN' | 'NERVOUS' | 'UNSURE';

/** What the coach sees. Shared lines first, then what is typical of one personality. */
export const TALK_REACTIONS: Record<TalkMood, string[]> = {
  FIRED: [
    'Berdiri sebelum pidatonya selesai',
    'Menepuk meja dan mengambil headset',
    'Matanya tidak lepas dari pintu menuju panggung',
    'Menarik rekan di sebelahnya untuk berdiri',
    'Memukul telapak tangannya sendiri dan tersenyum lebar',
    'Berteriak pendek, dan yang lain ikut',
    'Sudah berada di depan pintu sebelum disuruh',
    'Memasang headset dengan gerakan cepat',
    'Menggoyangkan bahu rekannya sambil tertawa',
    'Mengulang kalimat terakhir pidato dengan suara keras',
    'Tidak bisa duduk diam lagi',
    'trait=TEMPERAMENTAL :: Hampir menjatuhkan kursinya saat berdiri',
    'trait=PROFESSIONAL :: Untuk sekali ini, suaranya ikut meninggi',
    'trait=AMBITIOUS :: Meminta matchup yang paling sulit',
    'trait=SENSITIVE :: Tertawa lepas, ketegangannya hilang',
    'trait=ARROGANT :: Bertaruh dengan rekannya soal siapa yang menjadi MVP',
    'trait=LEADER :: Meneriakkan nama tim, dan semua menjawab',
    'trait=EASYGOING :: Melompat-lompat kecil di tempat',
    'trait=LOYAL :: Mengangkat jersey dan memperlihatkan nama klubnya',
    'trait=TEMPERAMENTAL :: Mondar-mandir, tidak sabar menunggu dipanggil',
    'trait=TEMPERAMENTAL :: Mengepalkan tangan dan tertawa pendek',
    'trait=PROFESSIONAL :: Menutup catatannya dan mengangguk mantap',
    'trait=AMBITIOUS :: Tersenyum seperti orang yang sudah menunggu laga ini',
    'trait=SENSITIVE :: Duduk lebih tegak, wajahnya berubah cerah',
    'trait=ARROGANT :: Merapikan jersey seolah hasilnya sudah pasti',
    'trait=LEADER :: Mengumpulkan yang lain dan melanjutkan pidatonya',
    'trait=EASYGOING :: Berhenti bercanda, dan itu jarang terjadi',
    'trait=LOYAL :: Menyentuh lambang di dadanya, lalu berdiri'
  ],
  READY: [
    'Mengangguk dan langsung menyiapkan perangkatnya',
    'Mengulang rencana pelan-pelan dengan rekan di sebelahnya',
    'Tenang, matanya fokus ke papan strategi',
    'Melemaskan jari, siap bermain',
    'Membersihkan layar perangkatnya sampai dua kali',
    'Menutup percakapan lain dan memasang headset',
    'Duduk di ujung kursi, menunggu aba-aba',
    'Menggulung lengan jersey tanpa berkata apa-apa',
    'Bertukar anggukan dengan rekan satu lane',
    'Meletakkan botol minumnya dan merapikan meja',
    'Mengulang nama hero lawan dengan suara pelan',
    'Berdiri sebentar, meregangkan bahu, lalu duduk lagi',
    'Memeriksa pengaturan perangkatnya untuk terakhir kali',
    'Menggambar jalur rotasi di telapak tangan',
    'Mendengarkan dengan mata terpejam, lalu mengangguk',
    'Menggeser kursinya lebih dekat ke meja',
    'trait=TEMPERAMENTAL :: Menggigit bibir, menahan diri supaya tetap tenang',
    'trait=TEMPERAMENTAL :: Meminta pidatonya dipersingkat, lalu memasang headset',
    'trait=PROFESSIONAL :: Membuka catatan kecilnya dan menandai dua hal',
    'trait=PROFESSIONAL :: Memulai pemanasan yang sama seperti biasanya',
    'trait=AMBITIOUS :: Menatap logo turnamen di dinding cukup lama',
    'trait=AMBITIOUS :: Memastikan yang lain juga mendengarkan',
    'trait=SENSITIVE :: Bertanya sekali lagi soal tugasnya, lalu tampak lega',
    'trait=SENSITIVE :: Tersenyum tipis ketika namanya disebut',
    'trait=ARROGANT :: Menguap, tetapi jarinya sudah mulai pemanasan',
    'trait=ARROGANT :: Berkata bahwa rencananya cukup bagus',
    'trait=LEADER :: Menepuk punggung setiap rekannya satu per satu',
    'trait=LEADER :: Merangkum pidato itu dalam satu kalimat untuk yang lain',
    'trait=EASYGOING :: Bersenandung pelan sambil menyiapkan perangkat',
    'trait=EASYGOING :: Melempar satu lelucon, lalu benar-benar fokus',
    'trait=LOYAL :: Menata jaket klubnya di sandaran kursi',
    'trait=LOYAL :: Mendengarkan tanpa mengalihkan pandangan',
    'trait=TEMPERAMENTAL :: Diam, tetapi kakinya terus bergerak',
    'trait=PROFESSIONAL :: Mengajukan satu pertanyaan tepat soal rotasi',
    'trait=AMBITIOUS :: Bertanya siapa yang akan dijaganya',
    'trait=SENSITIVE :: Menarik napas panjang dan terlihat lebih ringan',
    'trait=ARROGANT :: Mendengarkan sampai akhir, dan itu sudah pertanda baik',
    'trait=LEADER :: Membagi tugas sebelum diminta',
    'trait=EASYGOING :: Bersandar santai, tetapi menyimak setiap kata',
    'trait=LOYAL :: Menjawab singkat bahwa Coach bisa mengandalkannya'
  ],
  LISTEN: [
    'Mendengarkan tanpa banyak reaksi',
    'Mengangguk sekali, lalu kembali ke layarnya',
    'Menyimak sambil memasang headset',
    'Menatap papan strategi tanpa ekspresi',
    'Memutar-mutar tutup botol sambil mendengarkan',
    'Mengangkat ibu jari, lalu diam lagi',
    'Menunggu pidatonya selesai dengan sabar',
    'Melipat tangan di dada dan menyimak',
    'Mengatur kursinya di tengah pidato',
    'trait=TEMPERAMENTAL :: Menggumam pelan, sulit ditebak artinya',
    'trait=PROFESSIONAL :: Mencatat satu hal, tidak lebih',
    'trait=AMBITIOUS :: Terlihat menunggu tantangan yang lebih besar',
    'trait=SENSITIVE :: Mengangguk, tetapi menghindari tatapan',
    'trait=ARROGANT :: Melirik jam di tengah pidato',
    'trait=LEADER :: Lebih banyak memperhatikan reaksi rekan-rekannya',
    'trait=EASYGOING :: Mengacungkan jempol sambil mengunyah permen',
    'trait=LOYAL :: Menyimak dengan sopan sampai selesai'
  ],
  NERVOUS: [
    'Menunduk dan meremas ujung jersey',
    'Meminum airnya sampai habis tanpa sadar',
    'Tatapannya kosong ketika nama lawan disebut',
    'Jarinya terus mengetuk kursi',
    'trait=TEMPERAMENTAL :: Rahangnya mengeras dan dia memalingkan wajah',
    'trait=SENSITIVE :: Wajahnya pucat, suaranya nyaris hilang',
    'trait=EASYGOING :: Mencoba bercanda, tetapi suaranya tidak meyakinkan',
    'trait=LEADER :: Berusaha terlihat kuat demi yang lain',
    'trait=ARROGANT :: Terlalu cepat mengatakan bahwa semuanya baik-baik saja'
  ],
  UNSURE: [
    'Saling pandang dengan rekan di sebelahnya',
    'Mengernyit, seperti tidak yakin tuntutan itu masuk akal',
    'Mengangguk terlambat',
    'Diam cukup lama sebelum berdiri',
    'trait=PROFESSIONAL :: Memeriksa lagi data lawan, tampak tidak sependapat',
    'trait=TEMPERAMENTAL :: Mendengus pelan',
    'trait=SENSITIVE :: Menggigit bibir dan melihat ke lantai',
    'trait=LEADER :: Ingin mengatakan sesuatu, tetapi menahannya'
  ]
};

/** After a private word before or between games. Unconditional lines fit every personality. */
export const PRIVATE_REACTIONS: Record<'ENC' | 'CHAL' | 'RELAX' | 'CHAL_BAD', string[]> = {
  ENC: [
    'Tersenyum kecil dan mengucapkan terima kasih',
    'Bahunya turun, seperti beban yang baru dilepas',
    'Mengangguk beberapa kali, lalu kembali dengan langkah cepat',
    'moraleLow :: Diam sebentar, lalu berkata bahwa dia butuh mendengar itu',
    'trait=TEMPERAMENTAL :: Menepuk dada dan berkata laga ini miliknya',
    'trait=ARROGANT :: Menjawab bahwa dia sudah tahu, tetapi tersenyum',
    'trait=SENSITIVE :: Matanya berkaca-kaca, lalu dia tertawa malu',
    'trait=LEADER :: Berjanji meneruskan kata-kata itu kepada yang lain'
  ],
  CHAL: [
    'Menatap balik dan berkata singkat, lihat saja nanti',
    'Kembali ke kursinya dengan wajah yang berbeda',
    'Tidak menjawab, tetapi langsung membuka daftar heronya',
    'trait=AMBITIOUS :: Meminta tanggung jawab yang lebih besar lagi',
    'trait=TEMPERAMENTAL :: Tertawa pendek dan mengambil headset dengan kasar',
    'trait=ARROGANT :: Bertanya apakah Coach sudah menyiapkan permintaan maaf',
    'trait=EASYGOING :: Mengangkat alis, lalu meletakkan camilannya',
    'trait=PROFESSIONAL :: Menerima tantangan itu dengan satu anggukan'
  ],
  RELAX: [
    'Memejamkan mata sebentar, lalu bernapas lebih teratur',
    'Meregangkan tangan dan akhirnya tersenyum',
    'Duduk, minum, dan berhenti mengetuk meja',
    'tired :: Bersandar sejenak dan membiarkan tangannya beristirahat',
    'trait=TEMPERAMENTAL :: Suaranya turun ke volume biasa',
    'trait=SENSITIVE :: Tangannya tidak lagi gemetar',
    'trait=EASYGOING :: Kembali bercanda dengan yang lain',
    'trait=PROFESSIONAL :: Merapikan posisi duduk dan mulai pemanasan jari'
  ],
  CHAL_BAD: [
    'Menunduk dan tidak menjawab',
    'Mengiyakan dengan suara yang hampir tidak terdengar',
    'Memaksakan senyum, lalu berjalan pergi',
    'trait=TEMPERAMENTAL :: Membalas ketus bahwa dia tidak butuh tekanan tambahan',
    'trait=SENSITIVE :: Wajahnya makin tegang setelah percakapan itu'
  ]
};
