/**
 * Talks about a player's future (Indonesian, standard register, first person "aku").
 * 'conditions :: text' lines, see engine/narrative.ts. No digits: figures are shown beside the talk.
 */
import type { ConvinceOption, SquadAnswer } from '../../types';

interface OptionLines {
  coach: string[];
  yes: string[];
  no: string[];
}

export const CONVINCE_LINES: Record<ConvinceOption, OptionLines> = {
  PROJECT: {
    coach: [
      '{nama}, rencana tim ini disusun di sekitar permainanmu. Tanpa kamu, aku harus memulai lagi dari halaman kosong.',
      'Aku tidak sedang merayu, {nama}. Setiap rencana draft yang kutulis pekan ini dimulai dari namamu.'
    ],
    yes: [
      'Aku tidak tahu Coach melihatku seperti itu. Baik. Aku tinggal, dan aku ingin membuktikan rencana itu benar.',
      'trait=AMBITIOUS :: Bila aku memang pusat rencananya, aku ingin tanggung jawabnya juga. Beri aku itu, dan aku tidak akan melihat ke tempat lain.',
      'trait=SENSITIVE :: Terima kasih sudah mengatakannya. Belakangan aku merasa hanya menjadi salah satu nama di papan.',
      'trait=ARROGANT :: Akhirnya ada yang mengakuinya. Baik, aku tetap di sini.'
    ],
    no: [
      'Kedengarannya bagus, Coach. Tetapi rencana yang bagus belum tentu membawa aku ke tempat yang kuinginkan.',
      'bench :: Pusat rencana? Aku bahkan tidak bermain sejak awal. Sulit mempercayainya dari bangku cadangan.',
      'trait=PROFESSIONAL :: Aku menghargai kejujuran Coach. Hanya saja, aku menilai proyek dari hasilnya, dan aku belum melihatnya.'
    ]
  },
  STRENGTHEN: {
    coach: [
      'Kamu benar, {nama}. Skuad ini belum cukup kuat. Sebelum bursa ditutup, aku akan membawa pemain yang sekelas denganmu.',
      'Beri aku waktu sampai bursa ditutup, {nama}. Kamu tidak akan bertarung sendirian musim depan.'
    ],
    yes: [
      'Baik. Bawa pemain itu, dan aku berhenti mendengarkan tawaran lain. Aku pegang ucapan Coach.',
      'trait=LEADER :: Itu yang ingin didengar seisi ruang ganti, bukan hanya aku. Aku menunggu kabarnya.',
      'trait=AMBITIOUS :: Aku ingin menang, bukan hanya bermain. Bila Coach serius memperkuat tim, aku tinggal.'
    ],
    no: [
      'Setiap bursa selalu ada janji seperti itu. Maaf, kali ini aku tidak bisa menunggu lagi.',
      'trait=TEMPERAMENTAL :: Janji lagi? Aku sudah kenyang dengan janji. Tunjukkan dulu pemainnya, baru kita bicara.'
    ]
  },
  RESULT: {
    coach: [
      'Musim ini kita akan sampai lebih jauh, {nama}. Bila aku gagal membuktikannya, kamu berhak menagihnya kepadaku.',
      'Aku mempertaruhkan namaku pada hasil musim ini, {nama}. Tinggallah dan lihat sendiri.'
    ],
    yes: [
      'Coach berani mengatakannya di depanku, jadi aku percaya. Satu musim lagi, dan kita lihat hasilnya.',
      'trait=EASYGOING :: Baiklah. Aku suka di sini, dan target itu membuatnya lebih menarik.',
      'trait=ARROGANT :: Dengan aku di dalam tim, target itu masuk akal. Aku setuju.'
    ],
    no: [
      'Target mudah diucapkan sebelum musim dimulai. Klub lain sudah punya pialanya.',
      'trait=PROFESSIONAL :: Aku melihat skuadnya setiap hari, Coach. Dengan segala hormat, target itu belum realistis.'
    ]
  },
  CONTRACT: {
    coach: [
      'Kontrakmu tidak lagi sesuai dengan permainanmu, {nama}. Aku akan memperbaikinya dalam waktu dekat.',
      'Kamu pantas mendapat penghargaan yang nyata, {nama}. Kontrak baru sedang kusiapkan.'
    ],
    yes: [
      'Itu menunjukkan klub menghargaiku. Aku menunggu dokumennya, dan sampai saat itu aku tidak akan bicara dengan siapa pun.',
      'trait=SENSITIVE :: Bukan soal uangnya saja. Aku hanya ingin merasa diperhitungkan. Terima kasih, Coach.',
      'trait=PROFESSIONAL :: Adil. Kirimkan tawarannya, dan kita selesaikan ini dengan rapi.'
    ],
    no: [
      'Ini bukan soal gaji, Coach. Aku ingin bermain di tempat yang membuatku berkembang.',
      'trait=AMBITIOUS :: Uang bisa kudapat di mana saja. Piala tidak.'
    ]
  },
  SELL_IF: {
    coach: [
      'Aku tidak akan menahanmu selamanya, {nama}. Bila datang tawaran yang pantas untuk klub, kamu boleh pergi dengan restuku.',
      'Kita buat kesepakatan yang adil, {nama}. Tetap bekerja seperti biasa, dan bila harganya sesuai, pintunya terbuka.'
    ],
    yes: [
      'Itu jawaban yang jujur. Aku akan terus berlatih seperti biasa sampai tawaran itu datang.',
      'trait=TEMPERAMENTAL :: Akhirnya ada kejelasan. Baik, tetapi jangan mengubah harganya di tengah jalan.',
      'trait=LOYAL :: Aku tidak tergesa pergi. Mengetahui pintunya terbuka saja sudah membuatku tenang.'
    ],
    no: [
      'Coach akan menyebut tawaran apa pun kurang pantas. Aku sudah melihat hal seperti itu terjadi pada pemain lain.'
    ]
  },
  LOYALTY: {
    coach: [
      'Ingat pekan pertamamu di sini, {nama}? Tidak semua klub akan memberimu waktu sebanyak itu.',
      'Kita sudah melewati banyak hal bersama, {nama}. Aku meminta kamu tidak melupakannya hanya karena satu tawaran.'
    ],
    yes: [
      'Coach benar. Tim ini menerimaku ketika belum ada yang mengenal namaku. Aku tinggal.',
      'trait=LOYAL :: Aku tidak pernah lupa, Coach. Aku hanya butuh diingatkan bahwa klub juga tidak melupakanku.'
    ],
    no: [
      'Aku berterima kasih untuk semuanya. Tetapi rasa terima kasih tidak bisa menjadi alasan untuk berhenti berkembang.',
      'trait=AMBITIOUS :: Aku sudah membayar semuanya di dalam permainan. Sekarang giliranku memikirkan karierku.',
      'trait=ARROGANT :: Tim ini juga beruntung memilikiku. Kita impas.'
    ]
  },
  FIRM: {
    coach: [
      'Kamu punya kontrak, {nama}, dan klub tidak akan menjualmu. Aku harap kamu bersikap profesional.',
      'Pembicaraan ini singkat saja, {nama}. Kamu tetap di sini, dan aku ingin fokusmu kembali ke latihan.'
    ],
    yes: [
      'Baik. Aku tidak senang, tetapi aku mengerti posisiku. Aku akan bekerja seperti biasa.',
      'trait=PROFESSIONAL :: Jelas. Aku lebih suka jawaban tegas daripada menunggu tanpa kepastian.'
    ],
    no: [
      'Jadi begitu caranya. Coach baru saja membuat keputusanku lebih mudah.',
      'trait=TEMPERAMENTAL :: Silakan simpan kontraknya. Kepalaku sudah tidak di sini.',
      'trait=SENSITIVE :: Aku datang untuk bicara, dan yang kudapat perintah. Aku tidak tahu harus menjawab apa.'
    ]
  }
};

/** Answers to a teammate who asks why a good player was sold. {rekan} is the one who left. */
export const SQUAD_ANSWERS: Record<SquadAnswer, OptionLines> = {
  REINVEST: {
    coach: [
      'Uang dari {rekan} akan kembali ke skuad ini, {nama}. Sebelum bursa ditutup, kamu akan melihat hasilnya.',
      'Aku menjual {rekan} untuk membangun tim yang lebih kuat. Tunggu sampai bursa ditutup, lalu nilai aku.'
    ],
    yes: [
      'Itu yang ingin kudengar. Aku akan menyampaikannya kepada yang lain, dan kami akan menagihnya.',
      'trait=LEADER :: Baik. Aku memegang ucapan itu di depan seluruh tim, Coach.',
      'trait=AMBITIOUS :: Asalkan yang datang tidak lebih lemah daripada {rekan}, aku setuju.'
    ],
    no: ['Aku ingin percaya, tetapi aku menunggu buktinya.']
  },
  HIS_WISH: {
    coach: [
      '{rekan} yang ingin pergi, {nama}. Aku tidak mau menahan orang yang hatinya sudah di tempat lain.',
      'Ini keinginan {rekan} sendiri. {klub} memberinya kesempatan, dan aku tidak menghalanginya.'
    ],
    yes: [
      'Aku mengerti. Bila itu pilihannya, kami harus menghormatinya.',
      'trait=LOYAL :: Aku sedih mendengarnya, tetapi lebih baik begitu daripada dia dipaksa pergi.',
      'trait=EASYGOING :: Kalau dia senang, aku ikut senang. Kita lanjutkan saja latihannya.'
    ],
    no: [
      'Aneh. {rekan} meneleponku semalam dan ceritanya berbeda. Kenapa Coach tidak jujur saja?',
      'trait=TEMPERAMENTAL :: Itu bohong, dan Coach tahu itu. {rekan} sudah menceritakan semuanya.'
    ]
  },
  REPLACEMENT: {
    coach: [
      'Penggantinya sudah ada di skuad ini, {nama}. Aku tidak akan menjual {rekan} tanpa rencana.',
      'Posisi {rekan} tidak akan kosong. Kamu melihat sendiri siapa yang siap mengisinya di latihan.'
    ],
    yes: [
      'Benar juga. Dia memang bermain bagus belakangan ini. Baiklah, kita beri dia kesempatan.',
      'trait=PROFESSIONAL :: Masuk akal. Aku akan membantu penggantinya menyesuaikan diri.'
    ],
    no: [
      'Dengan segala hormat, aku berlatih dengan mereka setiap hari. Tidak ada yang setara dengan {rekan}.',
      'trait=ARROGANT :: Pengganti yang mana? Aku tidak melihatnya.'
    ]
  },
  OWN_IT: {
    coach: [
      'Ini keputusan yang berat, {nama}, dan aku yang menanggungnya. Aku tidak meminta kamu menyukainya.',
      'Tidak ada jawaban yang membuatnya terasa lebih baik. Aku memilih ini untuk klub, dan aku siap dinilai karenanya.'
    ],
    yes: [
      'Aku menghargai kejujuran itu. Aku tidak setuju, tetapi aku tetap di belakang Coach.',
      'trait=SENSITIVE :: Terima kasih sudah tidak menutupinya. Itu membantu, walau sedikit.',
      'trait=LEADER :: Baik. Orang yang mau menanggung keputusannya layak didengar.'
    ],
    no: [
      'Aku mendengar Coach. Aku hanya belum tahu harus merasa bagaimana.',
      'Jujur, ya. Tetapi {rekan} tetap tidak ada di sini.'
    ]
  },
  END_TALK: {
    coach: [
      'Urusan transfer bukan urusan pemain, {nama}. Fokus pada latihanmu.',
      'Keputusannya sudah dibuat, {nama}. Aku tidak akan membahasnya lagi.'
    ],
    yes: ['trait=PROFESSIONAL :: Dimengerti. Aku hanya perlu tahu bahwa masalah ini sudah selesai.', 'Baik, Coach. Aku tidak akan menanyakannya lagi.'],
    no: [
      'Jadi begitu. Akan kusampaikan kepada yang lain, persis seperti yang Coach katakan.',
      'trait=TEMPERAMENTAL :: Jangan heran bila besok tidak ada yang mau bicara dengan Coach.',
      'trait=LEADER :: Aku datang sebagai jembatan, dan Coach baru saja membakarnya.'
    ]
  }
};

/** Transfer rumours as the outlets print them. {asal} is the player's present club. */
export const RUMOUR_LINES: Record<'ours' | 'league', string[]> = {
  ours: [
    '{klub} disebut memantau {pemain} dalam beberapa pekan terakhir.',
    'Orang dekat {klub} mengatakan nama {pemain} masuk daftar mereka.',
    '{pemain} dikabarkan menjadi incaran {klub} pada bursa ini.',
    'Seseorang dari staf {klub} terlihat menonton latihan {pemain}.'
  ],
  league: [
    '{klub} dikabarkan mendekati {pemain} dari {asal}.',
    '{pemain} disebut sudah berbicara dengan {klub}, sementara {asal} memilih diam.',
    'Agen {pemain} terlihat di kantor {klub}. {asal} belum memberi komentar.',
    '{asal} bisa kehilangan {pemain}. {klub} disebut siap membayar.'
  ]
};
