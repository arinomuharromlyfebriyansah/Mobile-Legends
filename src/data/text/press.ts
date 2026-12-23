/**
 * Press conference lines (Indonesian, standard register, first person "aku").
 *
 * A situation is chosen by its conditions; more conditions = more specific = preferred.
 * Reporter tone: `friendly`, `sharp`, or `any`. Slots such as {lawan} are filled by engine/media.ts.
 * Style rules are enforced by scripts/text-check.mts.
 */
export interface PressEffect {
  squad?: number;
  player?: number;
  fans?: number;
  media?: number;
  board?: number;
  mindGames?: boolean;
}

export interface PressAnswerDef {
  id: string;
  eff: PressEffect;
  /** Interchangeable wordings. */
  text: string[];
  en: string;
  remember?: { type: string; key?: string };
}

export type PressSubject = 'terbaik' | 'terburuk' | 'cadangan' | 'muda' | 'impor' | 'lelah' | 'dibela';

export interface PressSituation {
  id: string;
  kind: 'POST' | 'PRE';
  /** main = the match itself, memory = brings up the past, general = squad and season. */
  slot: 'main' | 'memory' | 'general';
  when: string;
  /** Breaks ties in favour of the bigger story. */
  prio?: number;
  subject?: PressSubject;
  any?: string[];
  friendly?: string[];
  sharp?: string[];
  en: string;
  answers: PressAnswerDef[];
}

export const REPORTERS = {
  friendly: ['Dita, Arena Siar', 'Raka, Sudut Lane', 'Nuri, Radio Lane', 'Tomi, Arena Siar'],
  sharp: ['Bram, Kolom Esports', 'Vania, Meja Redaksi', 'Gilang, Kolom Esports'],
  any: ['Sekar, Catatan Draft', 'Yoga, Lini Masa Esports', 'Hesti, Meja Redaksi', 'Panji, Sudut Lane', 'Laras, Catatan Draft', 'Wisnu, Papan Skor']
} as const;

export const PRESS_SITUATIONS: PressSituation[] = [
  // ===== MENANG =====
  {
    id: 'win_comeback',
    kind: 'POST',
    slot: 'main',
    when: 'won comeback',
    prio: 0.3,
    any: [
      'Game pertama lepas, lalu {tim} membalikkan keadaan. Apa yang berubah di jeda pertama?',
      'Setelah tertinggal dari {lawan}, tim terlihat jauh lebih tenang. Apa isi pembicaraan di ruang tunggu?'
    ],
    friendly: ['Banyak yang mengira hari ini selesai setelah game pertama. Apa yang terjadi di jeda itu?'],
    sharp: ['Kemenangan ini hampir tidak terjadi. Kenapa {tim} baru bangun setelah kalah satu game?'],
    en: 'You lost the first game and still won. What changed at the break?',
    answers: [
      { id: 'CREDIT', eff: { squad: 3, media: 1 }, text: ['Pemain sendiri yang meminta tempo diperlambat. Aku hanya setuju.', 'Mereka sudah membahas kesalahannya sebelum aku sempat bicara. Itu tanda bagus.'], en: 'The players fixed it themselves. I just agreed.' },
      { id: 'TACTIC', eff: { media: 2, board: 1 }, text: ['Prioritas ban diganti. Di game pertama aku membiarkan mereka terlalu nyaman.', 'Kami berhenti mengejar kill dan mulai menjaga area Turtle. Sisanya mengikuti.'], en: 'We changed our ban priorities. I let them get comfortable in game one.' },
      { id: 'DODGE', eff: { media: -2, squad: 1 }, text: ['Itu disimpan untuk ruang tunggu. Yang penting hasilnya sudah didapat.'], en: 'That stays in the waiting room.' },
      { id: 'NEEDLE', eff: { squad: 2, fans: 3, media: -1 }, text: ['Setelah game pertama, {lawan} sudah bermain seperti pemenang. Kami memanfaatkannya.'], en: '{lawan} acted like winners after game one. We used that.', remember: { type: 'needle', key: '{lawanId}' } }
    ]
  },
  {
    id: 'win_comeback_again',
    kind: 'POST',
    slot: 'main',
    when: 'won comeback comebackCount>=2',
    any: ['Ini bukan pertama kalinya {tim} harus tertinggal dulu musim ini. Kebiasaan yang menyenangkan atau mengkhawatirkan?', 'Lagi-lagi kalah di game pertama, lagi-lagi menang di akhir. Ada apa dengan game pertama?'],
    sharp: ['Berapa lama {tim} bisa terus memberi lawan keunggulan satu game?'],
    en: 'Another comeback. Is losing game one becoming a habit?',
    answers: [
      { id: 'ADMIT', eff: { media: 3, squad: -1 }, text: ['Ini mengkhawatirkan. Persiapan game pertama akan dirombak pekan ini.', 'Itu masalah, dan sumbernya ada di draft awal yang aku pilih.'], en: 'It is a concern. Our game-one prep has to change.' },
      { id: 'SPIN', eff: { squad: 2, fans: 2 }, text: ['Lebih baik terbiasa bangkit daripada terbiasa runtuh.', 'Lawan jadi tahu bahwa unggul satu game belum berarti apa-apa.'], en: 'Better a habit of getting up than of falling apart.' },
      { id: 'JOKE', eff: { fans: 3, media: 1 }, text: ['Kalau jantung bisa mengajukan keluhan, punyaku sudah melakukannya sejak pekan pertama.'], en: 'If my heart could file a complaint, it would have done so weeks ago.' }
    ]
  },
  {
    id: 'win_stomp',
    kind: 'POST',
    slot: 'main',
    when: 'won sweep quick',
    any: ['Dua game selesai sebelum {lawan} sempat menemukan ritme. Apakah hasilnya memang diperkirakan semudah ini?', 'Pertandingan berakhir sangat cepat. Sejauh mana ini hasil persiapan, sejauh mana karena {lawan} sedang buruk?'],
    friendly: ['Dari kursi penonton, {lawan} terlihat selalu terlambat satu langkah. Apa sebabnya?'],
    en: 'That was quick. Was it meant to be this easy?',
    answers: [
      { id: 'RESPECT', eff: { media: 3, fans: -1 }, text: ['{lawan} kurang beruntung di draft. Hasil seperti ini mudah menipu.', 'Skornya terlihat mudah. Persiapannya tidak.'], en: '{lawan} were unlucky in draft. This result can fool people.' },
      { id: 'PREP', eff: { squad: 3, board: 1 }, text: ['Skenario itu dilatih sepanjang pekan. Hari ini semuanya keluar.', 'Rotasi awalnya persis seperti di scrim. Pemain layak pulang lebih cepat malam ini.'], en: 'We drilled that exact scenario all week.' },
      { id: 'COLD', eff: { fans: 3, media: -2 }, text: ['Pertanyaan itu lebih cocok untuk {lawan}.'], en: 'You should ask {lawan} that.', remember: { type: 'needle', key: '{lawanId}' } }
    ]
  },
  {
    id: 'win_sweep',
    kind: 'POST',
    slot: 'main',
    when: 'won sweep',
    any: ['Apa yang membuat {tim} tetap rapi setelah unggul satu game?', 'Menang {skor} tanpa kehilangan game. Bagian mana yang paling memuaskan?', '{lawan} tidak diberi satu game pun. Apa kuncinya hari ini?', 'Hasil bersih melawan {lawan}. Apa yang tersisa untuk dibahas besok?'],
    en: 'A clean {skor}. What pleased you most?',
    answers: [
      { id: 'DETAIL', eff: { media: 2, squad: 1 }, text: ['Cara tim menutup game. Begitu unggul, tidak ada yang serakah.', 'Menit-menit setelah Lord pertama. Tidak ada satu pun gerakan yang sia-sia.'], en: 'How we closed it out. Nobody got greedy.' },
      { id: 'DEMAND', eff: { squad: -1, board: 2, media: 1 }, text: ['Masih ada dua rotasi yang terlambat. Lawan yang lebih kuat akan menghukumnya.', 'Aku mencatat tiga hal yang harus dibereskan. Menang tidak menghapusnya.'], en: 'Two rotations were late. A stronger side would punish that.' },
      { id: 'ENJOY', eff: { squad: 3, fans: 2 }, text: ['Malam ini tidak ada catatan. Pemain boleh menikmatinya.', 'Biarkan mereka tidur nyenyak dulu. Koreksi bisa menunggu besok.'], en: 'No notes tonight. They can enjoy it.' }
    ]
  },
  {
    id: 'win_close',
    kind: 'POST',
    slot: 'main',
    when: 'won close !comeback',
    any: ['{lawan} memaksakan game penentuan. Apa yang akhirnya membedakan kedua tim?', 'Setelah unggul lebih dulu, {tim} sempat kehilangan kendali. Apa yang dibenahi?'],
    friendly: ['Game penentuan berjalan sangat ketat. Apa yang akhirnya menyelamatkan tim?'],
    sharp: ['Unggul satu game, lalu hampir terlepas. Apa yang akhirnya mencegah itu terjadi?'],
    en: 'It took a third game. What made the difference?',
    answers: [
      { id: 'NERVE', eff: { squad: 3 }, text: ['Ketenangan. Saat semuanya kacau, tidak ada pemain yang mencari pahlawan sendirian.', 'Satu keputusan untuk mundur di menit akhir. Setahun lalu tim ini pasti memaksakannya.'], en: 'Calm. Nobody tried to be the lone hero.' },
      { id: 'HONEST', eff: { media: 3, squad: -1 }, text: ['Sedikit keberuntungan juga ikut bicara. Kelengahan seperti tadi tidak boleh terulang.', 'Tim memang lengah. Aku lebih suka mengetahuinya setelah menang daripada setelah kalah.'], en: 'We had some luck. Game two cannot happen again.' },
      { id: 'PRAISE', eff: { media: 2, fans: -1 }, text: ['{lawan} memaksa kami bermain di batas kemampuan. Pertandingan seperti ini membuat liga menarik.'], en: '{lawan} pushed us to the limit.' }
    ]
  },
  {
    id: 'win_upset',
    kind: 'POST',
    slot: 'main',
    when: 'won upset',
    prio: 0.8,
    any: ['Hampir tidak ada yang menjagokan {tim} hari ini. Apa yang dilihat Coach tetapi dilewatkan orang lain?', '{lawan} berada jauh di atas klasemen, tetapi pulang dengan kekalahan. Seberapa nekat rencana hari ini?'],
    sharp: ['Banyak yang akan menyebut ini keberuntungan. Apa jawaban Coach?'],
    en: 'Nobody backed you today. What did you see that others missed?',
    answers: [
      { id: 'PLAN', eff: { media: 2, board: 2 }, text: ['Ada celah di cara mereka memulai Turtle. Seluruh rencana dibangun dari sana.', 'Rencananya memang nekat. Bermain aman melawan {lawan} hanya memperlambat kekalahan.'], en: 'There was a gap in how they start Turtle fights. We built everything on it.' },
      { id: 'DOUBTERS', eff: { squad: 4, fans: 3, media: -2 }, text: ['Prediksinya sudah dibaca pemain sejak pagi. Terima kasih atas bahan bakarnya.', 'Aku tidak perlu bicara banyak sebelum laga. Komentar orang sudah cukup.'], en: 'The players read every prediction. Thanks for the fuel.' },
      { id: 'GROUND', eff: { media: 2, squad: 1 }, text: ['Satu kemenangan belum mengubah posisi di klasemen terlalu jauh. Besok latihan seperti biasa.'], en: 'One win does not move us far. We train tomorrow as usual.' }
    ]
  },
  {
    id: 'win_derby',
    kind: 'POST',
    slot: 'main',
    when: 'won derby',
    prio: 0.8,
    any: ['Rivalitas ini selalu dibicarakan berpekan-pekan. Bagaimana rasanya keluar sebagai pemenang?', 'Penonton belum berhenti bernyanyi sejak tadi. Apa arti kemenangan atas {lawan} bagi ruang ganti?'],
    friendly: ['Pesan apa yang ingin disampaikan kepada pendukung {tim} malam ini?'],
    sharp: ['Satu kemenangan atas rival tidak mengubah musim. Kenapa dirayakan sebesar ini?'],
    en: 'You beat your rivals. What does it mean to the squad?',
    answers: [
      { id: 'FANS', eff: { fans: 5, squad: 1 }, text: ['Ini untuk mereka yang tetap datang ketika tim sedang buruk.', 'Suara penonton terdengar sampai ke dalam. Pemain merasakannya.'], en: 'This one is for the fans who kept coming.' },
      { id: 'COOL', eff: { media: 2, squad: 1, fans: -1 }, text: ['Nilainya sama dengan kemenangan lain. Rasanya memang sedikit lebih enak.', 'Pemain mendapat satu malam untuk merayakannya. Hanya satu.'], en: 'It counts the same as any win. It just tastes better.' },
      { id: 'TAUNT', eff: { fans: 6, squad: 2, media: -3 }, text: ['Kota ini malam ini berwarna {tim}. {lawan} boleh mencoba lagi pada putaran berikutnya.'], en: '{lawan} can try again next time.', remember: { type: 'needle', key: '{lawanId}' } }
    ]
  },
  {
    id: 'win_streak',
    kind: 'POST',
    slot: 'main',
    when: 'won winStreak>=4',
    prio: 0.4,
    any: ['Sudah {menangBeruntun} kemenangan beruntun. Apa yang membuat tim ini sulit dihentikan?', 'Setiap lawan kini mempelajari {tim} lebih teliti. Kenapa belum ada yang menemukan caranya?'],
    sharp: ['Rentetan seperti ini biasanya berakhir mendadak. Kenapa kali ini harus berbeda?'],
    en: 'That is a long winning run. What makes you so hard to stop?',
    answers: [
      { id: 'ROUTINE', eff: { squad: 2, media: 1 }, text: ['Hal-hal membosankan: tidur cukup, scrim tepat waktu, menonton ulang kesalahan.', 'Tidak ada yang istimewa. Tim hanya jarang mengulang kesalahan yang sama.'], en: 'Boring things: sleep, scrims, reviewing mistakes.' },
      { id: 'WARY', eff: { media: 2, board: 1, squad: -1 }, text: ['Latihan mulai terasa terlalu santai. Itu yang aku awasi.', 'Ketika semua orang memuji, biasanya ada yang luput dilihat.'], en: 'Training is getting comfortable. That is what I watch.' },
      { id: 'BOLD', eff: { squad: 3, fans: 4, media: -1 }, text: ['Lawan boleh menyiapkan apa saja. Sejauh ini belum ada yang berhasil.'], en: 'Let them prepare something special. Nothing has worked yet.', remember: { type: 'boast' } }
    ]
  },
  {
    id: 'win_revenge',
    kind: 'POST',
    slot: 'main',
    when: 'won prevLost',
    any: ['{lawan} menang pada pertemuan sebelumnya. Seberapa sering rekaman kekalahan itu diputar pekan ini?', 'Hasil putaran pertama akhirnya terbalas. Apa yang dipelajari dari pertemuan itu?'],
    en: 'They beat you last time. What did you learn from it?',
    answers: [
      { id: 'STUDY', eff: { media: 2, squad: 1 }, text: ['Rekamannya diputar dua kali. Kesalahannya jelas, dan tidak muncul lagi hari ini.', 'Kami mempelajari cara mereka memancing di sungai. Kali ini tidak ada yang terpancing.'], en: 'We watched it twice. That was enough.' },
      { id: 'SETTLED', eff: { squad: 3, fans: 2 }, text: ['Pemain tidak pernah mengucapkannya, tetapi semua orang di ruang itu mengingatnya.', 'Urusan lama sudah selesai. Sekarang kedudukannya sama.'], en: 'Nobody said it, but everyone remembered.' }
    ]
  },
  {
    id: 'win_relief',
    kind: 'POST',
    slot: 'main',
    when: 'won endedLosses>=2',
    prio: 0.4,
    any: ['Kemenangan pertama setelah {akhirKalah} kekalahan. Beban apa yang akhirnya turun hari ini?', 'Raut wajah pemain berbeda malam ini. Seberapa berat pekan-pekan terakhir?'],
    friendly: ['Akhirnya ada senyum lagi di {tim}. Seperti apa pekan-pekan terakhir dari dalam?'],
    en: 'A first win after a rough run. How heavy were the last weeks?',
    answers: [
      { id: 'OPEN', eff: { media: 3, squad: 2 }, text: ['Berat. Beberapa malam tidak ada yang bicara di meja makan.', 'Aku sempat meragukan pilihanku sendiri. Pemain tidak pernah meragukan satu sama lain.'], en: 'Heavy. Some nights nobody spoke at dinner.' },
      { id: 'FORWARD', eff: { board: 2, media: 1 }, text: ['Satu kemenangan belum memperbaiki semuanya. Setidaknya arahnya sudah benar.'], en: 'One win does not fix everything, but the direction is right.' },
      { id: 'CRITICS', eff: { squad: 3, fans: 2, media: -3 }, text: ['Aku ingat siapa saja yang menulis bahwa tim ini sudah selesai.'], en: 'I remember who wrote us off.' }
    ]
  },
  {
    id: 'win_draft',
    kind: 'POST',
    slot: 'main',
    when: 'won cause=DRAFT',
    any: ['Draft hari ini sudah memberi {tim} keunggulan sebelum pertandingan dimulai. Siapa yang menyusunnya?', 'Susunan hero {tim} membuat {lawan} kesulitan sejak menit awal. Dari mana idenya?'],
    en: 'You won that in the draft. Whose idea was it?',
    answers: [
      { id: 'ANALYST', eff: { media: 2, squad: 1 }, text: ['Analis tim yang menemukannya. Aku hanya berani memakainya.', 'Idenya lahir dari obrolan larut malam dengan staf. Kopinya juga pantas mendapat pujian.'], en: 'Our analyst found it. I was just brave enough to use it.' },
      { id: 'SECRET', eff: { media: -1, squad: 1, board: 1 }, text: ['Masih ada beberapa yang belum dipakai. Aku berhenti di situ.'], en: 'There are a few more we have not used yet.' },
      { id: 'PLAYERS', eff: { squad: 3 }, text: ['Draft bagus tidak berarti apa-apa tanpa pemain yang menguasai heronya.'], en: 'A good draft means nothing without players who can execute it.' }
    ]
  },
  {
    id: 'win_opener',
    kind: 'POST',
    slot: 'main',
    when: 'won opener',
    prio: 0.5,
    any: ['Laga pertama musim ini langsung dimenangkan. Sedekat apa tim ini dengan bayangan Coach?', 'Musim baru dibuka dengan kemenangan atas {lawan}. Seberapa jauh tim ini dari bentuk terbaiknya?'],
    friendly: ['Kemenangan resmi pertama musim ini sudah didapat. Sejauh apa {tim} bisa melangkah?'],
    en: 'A winning start. How close is the team to its best?',
    answers: [
      { id: 'EARLY', eff: { media: 2, squad: 1 }, text: ['Masih banyak yang kurang. Komunikasinya baru setengah jadi, tetapi keberaniannya sudah ada.'], en: 'Still far. The communication is half built.' },
      { id: 'PROMISE', eff: { fans: 4, squad: 2, board: 1 }, text: ['Cukup dekat untuk menargetkan dua besar. Silakan dicatat.', 'Dua besar bukan mimpi untuk skuad ini. Aku berani mengatakannya sekarang.'], en: 'Close enough to aim for the top two. Write it down.', remember: { type: 'promise', key: 'TOP2' } },
      { id: 'STAFF', eff: { squad: 1, board: 1, media: 1 }, text: ['Staf bekerja sejak subuh selama pramusim. Kemenangan ini milik mereka juga.'], en: 'The staff worked from dawn all pre-season. This is theirs too.' }
    ]
  },
  {
    id: 'win_playoff',
    kind: 'POST',
    slot: 'main',
    when: 'won playoff',
    prio: 1.5,
    any: ['{tim} melangkah lebih jauh di playoff. Apa yang berbeda dari musim reguler?', 'Tekanan di panggung ini jauh lebih besar. Bagaimana pemain menghadapinya?'],
    sharp: ['Lawan berikutnya sudah mencatat semuanya. Kenapa {tim} masih harus diperhitungkan?'],
    en: 'You go further in the playoffs. What is different from the regular season?',
    answers: [
      { id: 'SMALL', eff: { squad: 2, media: 2 }, text: ['Kesalahan kecil langsung dibayar mahal. Hari ini tagihannya jatuh ke {lawan}.', 'Tidak ada pekan depan untuk memperbaiki kesalahan. Semua orang tahu itu ketika duduk.'], en: 'Small mistakes cost everything here.' },
      { id: 'HUNGER', eff: { squad: 3, fans: 4 }, text: ['Belum ada yang puas. Jadwal pulang bahkan belum dibicarakan.'], en: 'Nobody is satisfied yet.' },
      { id: 'HIDE', eff: { media: -1, board: 2 }, text: ['Sebagian jawabannya masih disimpan untuk lawan berikutnya.'], en: 'There is more. You will see it in the next draft.' }
    ]
  },
  {
    id: 'win_intl',
    kind: 'POST',
    slot: 'main',
    when: 'won intl',
    prio: 1.5,
    any: ['Kemenangan di panggung dunia. Apa yang paling berbeda dari lawan-lawan di sini?', 'Nama Indonesia kembali dibicarakan malam ini. Bagaimana rasanya menghadapi tim-tim di sini?'],
    en: 'A win on the world stage. How different are these opponents?',
    answers: [
      { id: 'STYLE', eff: { media: 2, squad: 1 }, text: ['Mereka memulai pertempuran lebih cepat. Pemain butuh beberapa menit untuk terbiasa.', 'Tempo mereka asing. Untungnya, kebiasaan kami juga asing bagi mereka.'], en: 'They start fights earlier. It took a few minutes to adapt.' },
      { id: 'FLAG', eff: { fans: 6, squad: 2 }, text: ['Yang paling terasa adalah bendera di dada. Beban yang menyenangkan.'], en: 'You feel it the moment the flag goes up.' }
    ]
  },
  {
    id: 'win_plain',
    kind: 'POST',
    slot: 'main',
    when: 'won',
    any: [
      '{tim} mengambil kemenangan atas {lawan}. Momen mana yang paling menentukan?',
      'Hasil {skor} hari ini. Di titik mana {tim} mengambil kendali?',
      'Kemenangan sudah di tangan. Apa yang paling Coach ingat dari pertandingan ini?',
      'Apa yang dilakukan {tim} lebih baik daripada {lawan} hari ini?'
    ],
    en: 'A win over {lawan}. Which moment decided it?',
    answers: [
      { id: 'MOMENT', eff: { media: 2, squad: 1 }, text: ['Perebutan Turtle kedua. Setelah itu mereka selalu datang terlambat.', 'Saat pemain memilih mundur satu kali. Keputusan kecil itu menyelamatkan banyak hal.', 'Tidak ada satu momen besar. Keunggulannya dikumpulkan sedikit demi sedikit.'], en: 'The second Turtle fight. After that they were always late.' },
      { id: 'CREDIT', eff: { squad: 3 }, text: ['Pemain menjalankan hal-hal yang tidak terlihat di layar. Itu yang membuatku senang.', 'Komunikasinya bersih sejak awal. Aku hampir tidak perlu bicara.'], en: 'They did the things nobody sees on screen.' },
      { id: 'STRICT', eff: { board: 2, squad: -1, media: 1 }, text: ['Menit pertengahan masih berantakan. Itu yang dibuka pertama kali besok.', 'Hasilnya bagus, permainannya cukup. Aku menginginkan keduanya bagus.'], en: 'The mid game was messy. That is first on the list.' }
    ]
  },

  // ===== KALAH =====
  {
    id: 'loss_streak',
    kind: 'POST',
    slot: 'main',
    when: '!won lossStreak>=3',
    prio: 0.7,
    any: ['Pekan demi pekan hasilnya sama. Apa yang sebenarnya salah?', 'Setelah {kalahBeruntun} kekalahan, apa yang harus dibenahi lebih dulu?', 'Kesalahan apa yang paling sering terulang dalam rentetan kekalahan ini?', 'Sudah {kalahBeruntun} kekalahan beruntun. Di bagian mana masalahnya paling dalam?', '{tim} belum menang dalam {kalahBeruntun} pertandingan terakhir. Apa akar masalahnya?'],
    friendly: ['Masa ini tidak mudah bagi siapa pun. Menurut Coach, apa yang paling menghambat tim?'],
    sharp: ['{kalahBeruntun} kekalahan beruntun. Apa penjelasannya kali ini?', 'Kesabaran pendukung sudah habis. Di mana letak kesalahannya?'],
    en: 'That is several defeats in a row. Where is the deepest problem?',
    answers: [
      { id: 'OWN', eff: { squad: 4, media: 1, board: -2 }, text: ['Sumbernya ada di aku. Dua draft terakhir terlalu rumit untuk tim yang sedang ragu.', 'Tanggung jawabnya ada di aku. Pemain menjalankan rencana yang memang keliru.'], en: 'With me. My last two drafts were too complicated.', remember: { type: 'own' } },
      { id: 'CLEAR', eff: { media: 2, board: 1 }, text: ['Menit-menit setelah Lord pertama. Tim berhenti saling bicara, lalu semuanya runtuh.', 'Masalahnya sudah ketemu. Memperbaikinya butuh waktu lebih lama daripada menemukannya.'], en: 'The minutes after the first Lord. We stop talking.' },
      { id: 'BLAME', eff: { squad: -5, fans: 2, board: 2 }, text: ['Sebagian pemain perlu menonton ulang permainannya sendiri dengan jujur.', 'Rencananya ada. Yang tidak ada adalah kemauan untuk menjalankannya sampai selesai.'], en: 'Some players need to watch themselves honestly.', remember: { type: 'blame' } },
      { id: 'WALL', eff: { media: -4, squad: 2 }, text: ['Kalau yang dicari adalah kepanikan, ruangannya salah.'], en: 'If you want panic, you are in the wrong room.' }
    ]
  },
  {
    id: 'loss_two',
    kind: 'POST',
    slot: 'main',
    when: '!won lossStreak=2',
    any: ['Dua kekalahan beruntun. Kebetulan atau tanda sesuatu?', 'Laga sebelumnya kalah, hari ini kalah lagi. Apa yang belum berubah?'],
    en: 'Two defeats in a row. Coincidence or a sign?',
    answers: [
      { id: 'SIGN', eff: { media: 3, squad: -1 }, text: ['Ini sebuah tanda. Dua-duanya kalah dengan cara yang hampir sama.', 'Tidak ada kebetulan yang terjadi dua kali di tempat yang sama.'], en: 'A sign. We lost both the same way.' },
      { id: 'CALM', eff: { squad: 2, media: 1 }, text: ['Dua laga berbeda, dua masalah berbeda. Belum waktunya membongkar semuanya.', 'Musim masih menyisakan banyak pertandingan. Kepala dingin lebih berguna sekarang.'], en: 'Two different matches, two different problems.' },
      { id: 'EDGE', eff: { squad: -3, board: 2, fans: 1 }, text: ['Beberapa posisi tidak lagi aman. Pemain sudah mendengarnya langsung.'], en: 'Some spots are no longer safe. The players know.', remember: { type: 'blame' } }
    ]
  },
  {
    id: 'loss_blown',
    kind: 'POST',
    slot: 'main',
    when: '!won blownLead',
    any: ['{tim} memenangkan game pertama, lalu kehilangan semuanya. Apa yang ditemukan {lawan} setelah itu?', 'Keunggulan satu game tidak bertahan. Kapan Coach merasa kendali mulai lepas?'],
    sharp: ['Lagi-lagi soal menutup pertandingan. Kenapa keunggulan tidak pernah terasa aman di tim ini?'],
    en: 'You won game one and lost the series. What did they find?',
    answers: [
      { id: 'ADAPT', eff: { media: 3, board: -1 }, text: ['Mereka membaca pola ban kami dan menutup jalur Gold. Aku terlambat menyesuaikannya.', 'Penyesuaian mereka lebih cepat dari penyesuaianku. Itu bagian dari pekerjaanku.'], en: 'They read our bans and adapted faster than I did.', remember: { type: 'own' } },
      { id: 'MENTAL', eff: { squad: -2, media: 1, board: 1 }, text: ['Setelah game pertama, beberapa kepala sudah berada di bus pulang.'], en: 'After game one, some minds were already on the bus.', remember: { type: 'blame' } },
      { id: 'SHIELD', eff: { squad: 3, fans: -1 }, text: ['Pemain sudah cukup keras terhadap dirinya sendiri. Aku tidak akan menambahnya di sini.'], en: 'The players are hard enough on themselves.' }
    ]
  },
  {
    id: 'loss_swept',
    kind: 'POST',
    slot: 'main',
    when: '!won swept',
    any: ['Tidak ada game yang bisa dibawa pulang hari ini. Di mana letak perbedaannya?', '{lawan} selesai lebih cepat daripada perkiraan siapa pun. Kenapa bisa sejauh itu?', 'Kalah {skor} tanpa mengambil satu game pun. Seberapa jauh jarak dengan {lawan} saat ini?', '{lawan} mengendalikan hampir seluruh pertandingan. Apa yang tidak berjalan sejak awal?'],
    sharp: ['Penonton melihat tim yang tidak punya jawaban. Apakah Coach melihat hal yang sama?'],
    en: 'You lost {skor}. How big is the gap to {lawan} right now?',
    answers: [
      { id: 'GAP', eff: { media: 3, squad: -1, fans: -1 }, text: ['Hari ini jaraknya memang jauh. Berpura-pura sebaliknya tidak akan memperpendeknya.', 'Mereka lebih baik di setiap fase. Sulit mencari alasan lain.'], en: 'Today it was big. Pretending otherwise will not close it.' },
      { id: 'OWN', eff: { squad: 3, board: -1, media: 1 }, text: ['Rencananya tidak punya jalan kedua. Kesalahan itu milikku.'], en: 'The plan had no second option. That is on me.', remember: { type: 'own' } },
      { id: 'SHARP', eff: { squad: -4, board: 1, fans: 2 }, text: ['Beberapa orang bermain seolah hasilnya sudah ditentukan. Itu tidak bisa diterima.'], en: 'Some played as if it was already decided.', remember: { type: 'blame' } }
    ]
  },
  {
    id: 'loss_close',
    kind: 'POST',
    slot: 'main',
    when: '!won close !blownLead',
    any: ['Pertandingan berlangsung sampai game penentuan. Kapan momentum berpindah ke {lawan}?', 'Semuanya ditentukan di game terakhir, dan hasilnya jatuh ke {lawan}. Detail apa yang paling disesali?', 'Sempat menyamakan kedudukan, tetapi gagal menyelesaikannya. Seberapa tipis bedanya?'],
    friendly: ['Meski kalah, banyak hal baik yang terlihat hari ini. Apa yang ingin Coach pertahankan?'],
    en: 'It came down to game three. Which detail hurts most?',
    answers: [
      { id: 'DETAIL', eff: { media: 2 }, text: ['Satu Retribution yang terlambat. Pertandingan sebesar ini bisa sekecil itu.', 'Posisi di sungai sebelum Lord terakhir. Dua langkah terlalu maju.'], en: 'One late Retribution. It can be that small.' },
      { id: 'KEEP', eff: { squad: 3, fans: 1 }, text: ['Yang akan kuingat justru cara tim bangkit setelah game pertama. Kalau itu dijaga, hasilnya akan datang.', 'Tidak ada yang menyerah. Aku bisa bekerja dengan tim seperti ini.'], en: 'How we got back up after game one.' },
      { id: 'BITTER', eff: { squad: 1, media: -2, fans: 1 }, text: ['Ada beberapa hal yang ingin aku katakan. Lebih baik tidak malam ini.'], en: 'There are things I would like to say. Not tonight.' }
    ]
  },
  {
    id: 'loss_derby',
    kind: 'POST',
    slot: 'main',
    when: '!won derby',
    prio: 0.9,
    any: ['Kalah dari rival selalu terasa lebih lama. Apa yang akan dikatakan kepada pendukung {tim}?', 'Pendukung {lawan} masih merayakannya di luar. Seberapa menyakitkan malam ini?'],
    sharp: ['Pendukung {tim} meminta satu kemenangan dari daftar musim ini: laga ini. Kenapa justru di sini tim gagal?'],
    en: 'Losing to your rivals always lingers. What do you tell the fans?',
    answers: [
      { id: 'SORRY', eff: { fans: 4, media: 1, board: -1 }, text: ['Kepada pendukung, aku hanya bisa meminta maaf. Mereka layak mendapat lebih dari yang ditunjukkan hari ini.', 'Tidak ada pembelaan. Aku pulang dengan rasa malu yang sama seperti mereka.'], en: 'Sorry. They deserved more than that.' },
      { id: 'PLAIN', eff: { squad: 2, fans: -3 }, text: ['Satu kekalahan, nilainya sama dengan yang lain. Pemain tidak perlu memikulnya sepekan penuh.'], en: 'One defeat, worth the same as any other.' },
      { id: 'CREDIT_OPP', eff: { media: 3, fans: -2 }, text: ['{lawan} lebih siap menghadapi suasananya. Itu harus diakui.'], en: '{lawan} handled the occasion better.' },
      { id: 'VOW', eff: { fans: 3, squad: 2, media: -1 }, text: ['Masih ada pertemuan berikutnya. Malam ini akan ditempel di dinding ruang latihan.'], en: 'There is another meeting. This goes on the wall.', remember: { type: 'vow', key: '{lawanId}' } }
    ]
  },
  {
    id: 'loss_big',
    kind: 'POST',
    slot: 'main',
    when: '!won bigLoss',
    any: ['{lawan} datang dari papan bawah dan pulang dengan kemenangan. Apakah mereka diremehkan?', 'Di atas kertas ini laga yang seharusnya dimenangkan. Apa yang terjadi?'],
    sharp: ['Kalah dari tim papan bawah. Siapa yang harus menjawab untuk hasil ini?'],
    en: 'You lost to a lower-table side. Were they underestimated?',
    answers: [
      { id: 'YES', eff: { media: 3, squad: -2, board: 1 }, text: ['Kami meremehkan mereka. Terlihat dari cara tim masuk ke game pertama.', 'Persiapannya tidak seserius biasanya. Aku seharusnya menghentikannya sejak awal pekan.'], en: 'Yes. You could see it from the first minute.' },
      { id: 'NO', eff: { squad: 2, media: 1, fans: -2 }, text: ['{lawan} bermain jauh lebih baik daripada posisinya. Klasemen sering menipu.'], en: 'No. {lawan} are better than their position.' },
      { id: 'FIRE', eff: { squad: -3, fans: 3, board: 1 }, text: ['Besok pagi semua orang datang satu jam lebih awal. Termasuk aku.'], en: 'Everyone is in an hour early tomorrow. Me too.' }
    ]
  },
  {
    id: 'loss_draft',
    kind: 'POST',
    slot: 'main',
    when: '!won cause=DRAFT',
    any: ['Susunan hero {tim} banyak dipertanyakan hari ini. Masih yakin dengan pilihannya?', 'Komentator menyebut pertandingan sudah berat sejak draft. Setuju?'],
    sharp: ['Draft lagi. Siapa sebenarnya yang mengambil keputusan terakhir di meja itu?'],
    en: 'Your draft is being questioned. Do you still stand by it?',
    answers: [
      { id: 'WRONG', eff: { squad: 3, media: 2, board: -2 }, text: ['Aku membaca prioritas mereka dengan keliru. Pilihan itu tidak perlu dibela.', 'Pemain diminta memenangkan sesuatu yang sudah miring sejak awal. Itu kesalahanku.'], en: 'No. I misread their priorities.', remember: { type: 'own' } },
      { id: 'PAPER', eff: { squad: -2, media: 1 }, text: ['Di atas kertas susunannya benar. Eksekusinya tidak pernah sampai ke sana.'], en: 'On paper it was right. The execution never got there.', remember: { type: 'blame' } },
      { id: 'WRY', eff: { media: -1, fans: 1 }, text: ['Draft yang sama akan disebut jenius kalau hasilnya berbeda.'], en: 'The same draft is called genius when you win.' }
    ]
  },
  {
    id: 'loss_tactics',
    kind: 'POST',
    slot: 'main',
    when: '!won cause=TACTICS',
    any: ['{lawan} seperti selalu tahu ke mana {tim} akan bergerak. Apakah rencananya terbaca?', 'Rotasi {tim} berulang kali dipatahkan. Kenapa tidak diubah lebih cepat?'],
    en: 'They seemed to know your every move. Was the plan read?',
    answers: [
      { id: 'READ', eff: { media: 3, board: -1 }, text: ['Rencananya memang terbaca. Pola yang sama dipakai terlalu sering dalam beberapa laga terakhir.'], en: 'Yes. We have leaned on the same pattern too long.' },
      { id: 'LATE', eff: { squad: 2, media: 1, board: -1 }, text: ['Penggantian rencananya datang satu game terlambat. Keputusan itu ada di tanganku.'], en: 'The change came one game late. That was my call.', remember: { type: 'own' } },
      { id: 'EXEC', eff: { squad: -2, board: 1 }, text: ['Rencana cadangannya ada. Di lapangan, tidak ada yang memanggilnya.'], en: 'There was a backup plan. Nobody called it.' }
    ]
  },
  {
    id: 'loss_ended_run',
    kind: 'POST',
    slot: 'main',
    when: '!won endedWins>=3',
    any: ['Rentetan kemenangan berhenti di {lawan}. Apakah tim mulai kelelahan memikulnya?', 'Akhirnya ada yang menemukan cara mengalahkan {tim}. Apa yang akan ditiru tim lain?'],
    en: 'Your winning run ends here. Was it getting heavy?',
    answers: [
      { id: 'RELIEF', eff: { squad: 2, media: 1 }, text: ['Memang ada beban di sana. Sekarang tidak ada lagi angka yang harus dijaga.', 'Tidak ada rentetan yang abadi. Yang penting adalah laga setelah ini.'], en: 'A little. Now there is no number to protect.' },
      { id: 'COPY', eff: { media: 2, board: 1 }, text: ['Tim lain pasti akan meniru tekanan di jalur EXP. Kami akan siap ketika itu datang.'], en: 'They will copy the pressure on EXP lane. We will be ready.' },
      { id: 'ANGRY', eff: { squad: -2, fans: 2 }, text: ['Rentetan itu berhenti karena kelalaian, bukan kelelahan.'], en: 'It ended through carelessness, not fatigue.' }
    ]
  },
  {
    id: 'loss_opener',
    kind: 'POST',
    slot: 'main',
    when: '!won opener',
    prio: 0.5,
    any: ['Musim dibuka dengan kekalahan. Apa yang belum siap?', 'Bukan awal yang diharapkan. Apa yang harus dibenahi lebih dulu?'],
    en: 'A losing start to the season. What was not ready?',
    answers: [
      { id: 'COMM', eff: { media: 2, squad: 1 }, text: ['Komunikasi di menit-menit sibuk. Itu hanya bisa dilatih lewat pertandingan sungguhan.'], en: 'Communication in the busy minutes.' },
      { id: 'PATIENCE', eff: { squad: 2, fans: -1 }, text: ['Lebih baik kesalahan ini muncul sekarang daripada menjelang playoff.'], en: 'Better now than before the playoffs.' },
      { id: 'PROMISE', eff: { fans: 3, board: 1, squad: 1 }, text: ['Targetnya tetap empat besar. Satu malam tidak mengubahnya.'], en: 'The target is still the top four.', remember: { type: 'promise', key: 'TOP4' } }
    ]
  },
  {
    id: 'loss_playoff',
    kind: 'POST',
    slot: 'main',
    when: '!won playoff',
    prio: 1.5,
    any: ['Playoff tidak memberi banyak ruang untuk kesalahan. Apa yang pertama kali dikatakan kepada pemain tadi?', 'Malam seperti ini berat bagi pemain. Apa yang Coach sampaikan kepada mereka?'],
    sharp: ['{tim} tampil di bawah harapan pada saat terpenting. Apa yang Coach katakan di ruang ganti?'],
    en: 'What was the first thing you told the players?',
    answers: [
      { id: 'SILENCE', eff: { squad: 3, media: 2 }, text: ['Tidak ada. Kami duduk bersama beberapa menit. Itu sudah cukup.'], en: 'Nothing. We sat together for a few minutes.' },
      { id: 'THANKS', eff: { squad: 4, fans: 1 }, text: ['Terima kasih. Mereka memberi semua yang tersisa.'], en: 'Thank you. They gave everything they had left.' },
      { id: 'HARD', eff: { squad: -3, board: 2, media: 1 }, text: ['Bahwa rasa ini harus diingat sampai musim depan.'], en: 'That they must remember this feeling.' }
    ]
  },
  {
    id: 'loss_intl',
    kind: 'POST',
    slot: 'main',
    when: '!won intl',
    prio: 1.5,
    any: ['Kekalahan di turnamen dunia. Apa yang harus dipelajari liga Indonesia dari lawan seperti {lawan}?', 'Seberapa jauh jarak dengan tim terbaik dunia setelah hari ini?'],
    en: 'A defeat on the world stage. What should Indonesia learn?',
    answers: [
      { id: 'LEARN', eff: { media: 3 }, text: ['Keberanian mengambil keputusan lebih awal. Di sini, ragu dua detik berarti kalah.'], en: 'To decide earlier. Two seconds of doubt loses it here.' },
      { id: 'PROUD', eff: { squad: 3, fans: 2 }, text: ['Jaraknya ada, tetapi tidak sejauh yang dibayangkan orang.'], en: 'There is a gap, but smaller than people think.' }
    ]
  },
  {
    id: 'loss_plain',
    kind: 'POST',
    slot: 'main',
    when: '!won',
    any: ['{lawan} mengambil kemenangan hari ini. Di bagian mana pertandingan lepas dari tangan {tim}?', 'Hasil {skor} yang mengecewakan. Apa catatan pertama untuk evaluasi?', 'Apa yang dilakukan {lawan} lebih baik daripada {tim} hari ini?'],
    sharp: ['Rencana hari ini tampak berhenti di menit kesepuluh. Apa yang sebenarnya disiapkan?'],
    en: 'A defeat to {lawan}. Where did it slip away?',
    answers: [
      { id: 'WHERE', eff: { media: 2, squad: 1 }, text: ['Di sekitar Lord pertama. Tim datang satu per satu, dan itu selalu berakhir buruk.', 'Di pertengahan game. Peta terbuka, tetapi tidak ada yang mengambilnya.'], en: 'Around the first Lord. We arrived one by one.' },
      { id: 'OWN', eff: { squad: 3, board: -1, media: 1 }, text: ['Persiapanku kurang tepat. Pemain hanya menjalankan yang diminta.', 'Aku memilih bertahan ketika seharusnya menekan. Kekalahan ini dimulai dari sana.'], en: 'My preparation was off.', remember: { type: 'own' } },
      { id: 'DEMAND', eff: { squad: -3, board: 1, fans: 2 }, text: ['Terlalu banyak keputusan sendiri-sendiri. Ini permainan lima orang.'], en: 'Too many solo decisions. This is a five-man game.', remember: { type: 'blame' } },
      { id: 'SHORT', eff: { media: -2, squad: 1 }, text: ['Rekamannya belum ditonton ulang. Aku tidak ingin menebak di depan kamera.'], en: 'I have not watched it back. I would rather not guess.' }
    ]
  },

  // ===== MENGUNGKIT KEJADIAN LAMA =====
  {
    id: 'mem_mind_backfired',
    kind: 'POST',
    slot: 'memory',
    when: '!won mindPlayed',
    any: ['Sebelum laga, Coach menyebut tekanan ada di {lawan}. Setelah hasil ini, masih berpendapat sama?'],
    sharp: ['Perang urat saraf itu dimulai dari meja ini. Sekarang {lawan} yang tersenyum. Menyesal?'],
    friendly: ['Komentar sebelum laga tampaknya membakar semangat {lawan}. Apa pelajarannya?'],
    en: 'You said the pressure was on {lawan}. Still think so?',
    answers: [
      { id: 'ADMIT', eff: { media: 4, fans: -1 }, text: ['Mereka menjawabnya di pertandingan, dan jawabannya jelas. Aku keliru.', 'Ucapan itu keliru. Lain kali aku lebih baik diam.'], en: 'No. They answered on the map.' },
      { id: 'STAND', eff: { squad: 1, fans: 2, media: -3 }, text: ['Satu hasil tidak mengubah pendapatku tentang mereka.'], en: 'One result does not change my view.' },
      { id: 'CLOSE', eff: { media: -1 }, text: ['Topik itu sudah selesai. Pertanyaan berikutnya.'], en: 'That topic is closed.' }
    ]
  },
  {
    id: 'mem_mind_worked',
    kind: 'POST',
    slot: 'memory',
    when: 'won mindPlayed',
    any: ['Komentar sebelum laga tampaknya masuk ke kepala {lawan}. Apakah itu memang tujuannya?', '{lawan} terlihat terburu-buru sejak awal. Berapa persen berasal dari ucapan Coach kemarin?'],
    en: 'Your comments got into their heads. Was that the plan?',
    answers: [
      { id: 'SMILE', eff: { fans: 3, media: 1 }, text: ['Aku hanya menjawab pertanyaan. Apa yang mereka lakukan dengan jawabannya di luar kendaliku.'], en: 'I only answered a question.' },
      { id: 'PLAYERS', eff: { squad: 3, media: 1 }, text: ['Ucapan tidak pernah menghancurkan turret. Pemain yang melakukannya.'], en: 'Words never destroyed a turret. The players did.' }
    ]
  },
  {
    id: 'mem_promise_broken',
    kind: 'POST',
    slot: 'memory',
    when: 'promiseBroken',
    any: ['Di awal musim Coach menargetkan {janji}. Saat ini {tim} berada di posisi {peringkat}. Masih realistis?', 'Target {janji} diucapkan di depan media. Apakah targetnya perlu diubah sekarang?'],
    sharp: ['Coach sendiri yang menjanjikan {janji}. Posisi {peringkat} bukan itu. Apa yang harus dikatakan kepada pendukung?'],
    en: 'You promised {janjiEn}. Is it still realistic?',
    answers: [
      { id: 'HOLD', eff: { board: 2, fans: 1, squad: -1 }, text: ['Aku yang mengucapkannya, aku yang menanggungnya. Targetnya tidak berubah.'], en: 'I said it, I will carry it.' },
      { id: 'RETRACT', eff: { media: 3, board: -2, squad: 1 }, text: ['Waktu itu aku bicara terlalu cepat. Sekarang fokusnya satu laga demi satu laga.', 'Targetnya diucapkan sebelum aku mengenal kekurangan tim ini. Itu harus diakui.'], en: 'I spoke too soon.', remember: { type: 'promise_dropped' } },
      { id: 'WAIT', eff: { media: -1, squad: 1 }, text: ['Klasemen belum selesai ditulis. Tanyakan lagi di pekan terakhir.'], en: 'The table is not finished. Ask me in the last week.' }
    ]
  },
  {
    id: 'mem_promise_kept',
    kind: 'POST',
    slot: 'memory',
    when: 'promiseKept',
    any: ['Target {janji} sempat dianggap berlebihan. Sekarang {tim} berada di posisi {peringkat}. Ada yang ingin disampaikan?', 'Di awal musim sedikit orang percaya pada target {janji}. Bagaimana rasanya sekarang?'],
    en: 'Your target looked bold back then. How does it feel now?',
    answers: [
      { id: 'EARLY', eff: { media: 2, squad: 1 }, text: ['Terlalu cepat untuk merasa benar. Musim bisa berbalik dalam dua pekan.'], en: 'Too early to feel right about it.' },
      { id: 'TOLD', eff: { fans: 3, squad: 2, media: -1 }, text: ['Aku melihat mereka berlatih setiap hari. Bagiku target itu tidak pernah berlebihan.'], en: 'I see them train every day. It never felt bold to me.' }
    ]
  },
  {
    id: 'mem_backed_paid',
    kind: 'POST',
    slot: 'memory',
    when: 'won backedGood',
    subject: 'dibela',
    any: ['{dibela} pernah Coach bela ketika banyak yang memintanya dicadangkan. Hari ini dia membalasnya. Kaget?', 'Beberapa pekan lalu {dibela} diragukan. Kenapa Coach tetap percaya?'],
    en: 'You backed {dibela} when others doubted him. Surprised?',
    answers: [
      { id: 'NOT', eff: { player: 5, media: 1 }, text: ['Aku melihatnya datang paling awal setiap pagi. Orang lain tidak.', 'Posisinya tidak pernah berubah karena komentar orang. Hari ini terlihat alasannya.'], en: 'No. He is first in every morning.' },
      { id: 'HIS', eff: { player: 3, squad: 2 }, text: ['Itu hasil kerjanya sendiri. Aku hanya menolak ikut panik.'], en: 'He did that himself. I just refused to panic.' }
    ]
  },
  {
    id: 'mem_backed_bad',
    kind: 'POST',
    slot: 'memory',
    when: '!won backedBad',
    subject: 'dibela',
    any: ['Coach membela {dibela} beberapa waktu lalu, tetapi performanya belum membaik. Sampai kapan kepercayaan itu bertahan?'],
    sharp: ['{dibela} kembali kesulitan. Apakah pembelaan waktu itu keputusan yang keliru?'],
    en: 'You backed {dibela}, but his form has not improved. How long does that last?',
    answers: [
      { id: 'STILL', eff: { player: 5, fans: -2, board: -1 }, text: ['Kepercayaanku bertahan sampai dia sendiri berhenti berusaha. Itu belum terjadi.'], en: 'Until he stops trying. He has not.', remember: { type: 'backed', key: '{subjectId}' } },
      { id: 'LIMIT', eff: { player: -4, squad: 1, fans: 2 }, text: ['Kepercayaan tetap punya batas. Dia sudah mengetahuinya sebelum pertanyaan ini.'], en: 'Trust has limits. He already knows.' }
    ]
  },
  {
    id: 'mem_blamed',
    kind: 'POST',
    slot: 'memory',
    when: 'won blamedRecently',
    any: ['Setelah kekalahan terakhir, Coach mengkritik pemain secara terbuka. Apakah hari ini jawabannya?', 'Kritik terbuka itu sempat ramai dibicarakan. Bagaimana suasana ruang ganti setelahnya?'],
    en: 'You criticised the players in public last time. Was this their reply?',
    answers: [
      { id: 'REPLY', eff: { squad: 2, media: 1 }, text: ['Mereka marah, dan aku senang kemarahan itu dibawa ke pertandingan.'], en: 'Yes, and I am glad they were angry.' },
      { id: 'REGRET', eff: { squad: 4, media: 2, board: -1 }, text: ['Seharusnya itu dikatakan di ruang tertutup. Aku sudah menyampaikannya kepada mereka.'], en: 'I should have said it in private. I told them so.' }
    ]
  },
  {
    id: 'mem_blamed_loss',
    kind: 'POST',
    slot: 'memory',
    when: '!won blamedRecently',
    sharp: ['Belum lama ini pemain disalahkan di depan umum. Hari ini hasilnya sama. Apakah ruang ganti masih bersama Coach?'],
    any: ['Coach pernah menuntut jawaban dari para pemain. Apakah yang terlihat hari ini sudah termasuk jawaban?', 'Setelah kritik terbuka itu, permainan {tim} belum berubah. Apakah pesannya sampai?', 'Kritik terbuka pada laga sebelumnya tampaknya tidak mengubah hasil. Apa langkah berikutnya?'],
    en: 'You blamed the players last week and lost again. Are they still with you?',
    answers: [
      { id: 'WITH', eff: { media: -1, squad: 1 }, text: ['Tanyakan kepada mereka. Aku tidak akan menjawab atas nama orang lain.'], en: 'Ask them. I will not speak for others.' },
      { id: 'MEND', eff: { squad: 4, media: 2, board: -1 }, text: ['Cara itu tidak berhasil. Aku harus lebih dulu mendengarkan daripada bicara.'], en: 'That approach failed. I have to listen first.' },
      { id: 'DOUBLE', eff: { squad: -5, board: 2, media: 1 }, text: ['Kalau kata-kata tidak cukup, susunan pemain yang akan bicara.'], en: 'If words are not enough, the lineup will speak.', remember: { type: 'blame' } }
    ]
  },
  {
    id: 'mem_own_again',
    kind: 'POST',
    slot: 'memory',
    when: '!won ownCount>=2',
    any: ['Ini bukan pertama kalinya Coach mengambil tanggung jawab musim ini. Kapan pengakuan itu berubah menjadi perbaikan?'],
    sharp: ['Mengaku salah sudah dilakukan {ownWord} kali. Apa bedanya kali ini?'],
    en: 'You keep taking the blame. When does it turn into change?',
    answers: [
      { id: 'CHANGE', eff: { media: 2, board: 1 }, text: ['Mulai pekan ini asisten memimpin setengah sesi draft, dan aku lebih banyak mendengar.'], en: 'This week. My assistant leads half the draft sessions.' },
      { id: 'FAIR', eff: { media: 3, board: -1 }, text: ['Pertanyaan yang adil. Aku belum punya jawaban yang cukup baik.'], en: 'A fair question. I do not have a good enough answer.' }
    ]
  },
  {
    id: 'mem_vow',
    kind: 'POST',
    slot: 'memory',
    when: 'won vowKept',
    any: ['Setelah kekalahan sebelumnya, Coach bilang malam itu akan ditempel di dinding. Apakah sekarang sudah boleh diturunkan?'],
    en: 'You put that defeat on the wall. Can it come down now?',
    answers: [
      { id: 'DOWN', eff: { squad: 3, fans: 3 }, text: ['Pemain sudah menurunkannya sebelum aku sampai di ruang ganti.'], en: 'The players took it down before I got there.' },
      { id: 'KEEP', eff: { board: 1, squad: 1, media: 1 }, text: ['Dibiarkan saja. Dinding itu masih berguna.'], en: 'Leave it. That wall is still useful.' }
    ]
  },
  {
    id: 'mem_boast',
    kind: 'POST',
    slot: 'memory',
    when: '!won boasted',
    any: ['Belum lama ini Coach bilang belum ada tim yang berhasil menghentikan {tim}. Hari ini {lawan} melakukannya.', 'Kalimat "belum ada yang berhasil" kini beredar lagi di mana-mana. Komentar Coach?'],
    en: 'You said nobody had stopped you. {lawan} just did.',
    answers: [
      { id: 'EAT', eff: { media: 3, fans: 2 }, text: ['Kalimat itu memang pantas kembali kepadaku. Selamat untuk {lawan}.'], en: 'I deserved that one coming back.' },
      { id: 'BRUSH', eff: { media: -2, squad: 1 }, text: ['Satu kali. Mari lihat apakah bisa dua kali.'], en: 'Once. Let us see if they can do it twice.' }
    ]
  },
  {
    id: 'mem_soon',
    kind: 'POST',
    slot: 'memory',
    when: 'starBenched soonBroken',
    subject: 'cadangan',
    any: ['Coach pernah mengatakan {cadangan} akan bermain tidak lama lagi. Dia masih duduk di bangku cadangan. Apa yang berubah?'],
    en: 'You said {cadangan} would play soon. He is still on the bench. What changed?',
    answers: [
      { id: 'DELAY', eff: { player: -3, media: 1 }, text: ['Rencana berubah karena hasil. Aku berutang penjelasan kepadanya, dan dia akan mendapatkannya.'], en: 'Results changed the plan. I owe him an explanation.' },
      { id: 'NEXT', eff: { player: 4, media: -1 }, text: ['Tidak ada yang berubah. Namanya ada di rencana laga berikutnya.'], en: 'Nothing. He is in the plan for the next match.', remember: { type: 'soon', key: '{subjectId}' } }
    ]
  },
  {
    id: 'mem_skipped',
    kind: 'POST',
    slot: 'memory',
    when: 'skippedLast',
    any: ['Konferensi sebelumnya dihadiri asisten pelatih. Ada alasan khusus?', 'Selamat datang kembali. Kursi itu kosong pada kesempatan terakhir. Apakah ada yang dihindari?'],
    en: 'Your assistant came last time. Any reason?',
    answers: [
      { id: 'WORK', eff: { media: 1 }, text: ['Rekaman lawan lebih mendesak hari itu. Asistenku juga lebih pandai bicara.'], en: 'The VODs could not wait. My assistant talks better anyway.' },
      { id: 'SORRY', eff: { media: 3 }, text: ['Tidak ada yang dihindari. Seharusnya aku memberi kabar lebih dulu.'], en: 'Nothing to avoid. I should have let you know.' },
      { id: 'BLUNT', eff: { media: -3, squad: 1 }, text: ['Tidak semua pekan membutuhkan komentarku.'], en: 'Not every week needs a comment from me.' }
    ]
  },

  // ===== SKUAD DAN MUSIM =====
  {
    id: 'gen_star',
    kind: 'POST',
    slot: 'general',
    when: 'won starGreat',
    subject: 'terbaik',
    any: ['Statistik {terbaik} mencolok hari ini. Sebagus itukah dia sekarang?', 'Kenapa {terbaik} begitu sulit dihentikan belakangan ini?', '{terbaik} tampil menonjol hari ini. Bagaimana Coach menilainya?', 'Nama {terbaik} disebut berulang kali oleh penonton. Seberapa penting perannya bagi tim?'],
    friendly: ['{terbaik} menikmati malam yang luar biasa. Seberapa bagus dia sebenarnya?'],
    en: '{terbaik} stood out today. What has changed in his game?',
    answers: [
      { id: 'HYPE', eff: { player: 6, squad: -1, fans: 2 }, text: ['Saat ini tidak banyak pemain di posisinya yang bisa menandinginya.', 'Kalau ada daftar pemain terbaik liga, namanya harus ada di sana.'], en: 'Few in his role can match him right now.' },
      { id: 'WORK', eff: { player: 3, squad: 1, media: 1 }, text: ['Dia mulai berani tidak melakukan apa-apa. Itu kemampuan yang jarang dipuji.', 'Dia menghabiskan waktu paling lama dengan rekaman pertandingan. Tidak ada rahasia lain.'], en: 'He has learned when to do nothing.' },
      { id: 'TEAM', eff: { player: 1, squad: 3 }, text: ['Dia bersinar karena empat orang lain memberinya ruang.'], en: 'He shines because four others make space for him.' },
      { id: 'PUSH', eff: { player: -2, media: 1, board: 1 }, text: ['Bagus, tetapi belum cukup. Dia tahu aku akan mengatakan ini.'], en: 'Good, not enough. He knows I would say that.' }
    ]
  },
  {
    id: 'gen_slump',
    kind: 'POST',
    slot: 'general',
    when: 'slump',
    prio: 0.3,
    subject: 'terburuk',
    any: ['Catatan {terburuk} belakangan ini jauh dari kebiasaannya. Apakah ada yang perlu diketahui publik?', 'Lawan tampak sengaja mengincar {terburuk}. Apakah dia tetap akan dimainkan?', 'Apakah {terburuk} membutuhkan waktu untuk menepi?', '{terburuk} kesulitan dalam beberapa game terakhir. Apa yang sedang terjadi?', 'Performa {terburuk} menurun. Apakah posisinya masih aman?'],
    sharp: ['Berapa kesempatan lagi yang akan diberikan kepada {terburuk}?'],
    friendly: ['{terburuk} terlihat kehilangan kepercayaan diri. Apakah tim masih percaya kepadanya?'],
    en: '{terburuk} has struggled lately. Is his spot safe?',
    answers: [
      { id: 'BACK', eff: { player: 6, media: -1 }, text: ['Dia tetap pilihan pertama. Pemain tidak lupa cara bermain dalam sebulan.', 'Posisinya aman. Yang dia butuhkan adalah ketenangan, bukan ancaman.'], en: 'He stays first choice.', remember: { type: 'backed', key: '{subjectId}' } },
      { id: 'WARN', eff: { player: -3, squad: 1, fans: 1 }, text: ['Tidak ada kursi yang dijamin. Itu berlaku untuk semua orang.', 'Posisi itu terbuka untuk siapa pun yang berlatih lebih baik. Dia tahu artinya.'], en: 'No seat is guaranteed.' },
      { id: 'PRIVATE', eff: { player: 1, media: -2 }, text: ['Pembicaraan tentang pemain dilakukan dengan pemainnya, bukan di sini.'], en: 'I discuss players with the players.' }
    ]
  },
  {
    id: 'gen_bench',
    kind: 'POST',
    slot: 'general',
    when: 'starBenched',
    prio: 0.4,
    subject: 'cadangan',
    any: ['{cadangan} kembali duduk di bangku cadangan. Apakah ada masalah?', 'Pendukung menanyakan {cadangan}. Kapan dia kembali bermain?'],
    sharp: ['Nama sebesar {cadangan} tidak dicadangkan tanpa alasan. Apa alasannya?'],
    en: '{cadangan} is on the bench again. Is there a problem?',
    answers: [
      { id: 'NONE', eff: { player: 2, media: 1 }, text: ['Tidak ada masalah. Susunan mengikuti lawan, dan dia memahaminya.'], en: 'No problem. The lineup follows the opponent.' },
      { id: 'EARN', eff: { player: -5, squad: 2, media: 1 }, text: ['Nama besar tidak memberi tempat. Latihan yang memberinya.'], en: 'A big name does not earn a spot. Training does.' },
      { id: 'SOON', eff: { player: 5, squad: -1 }, text: ['Tidak lama lagi. Pemain sebaik itu tidak dibuat untuk duduk.'], en: 'Soon. He is too good to sit.', remember: { type: 'soon', key: '{subjectId}' } }
    ]
  },
  {
    id: 'gen_import',
    kind: 'POST',
    slot: 'general',
    when: 'hasImport',
    prio: -0.6,
    subject: 'impor',
    any: ['Bagaimana komunikasi dengan {impor} sejauh ini?', '{impor} datang dari liga yang berbeda. Seberapa cepat dia menyatu dengan tim?'],
    sharp: ['Pemain impor selalu diharapkan memberi lebih. Apakah {impor} sudah memenuhinya?'],
    en: 'How is communication with {impor} going?',
    answers: [
      { id: 'LEARN', eff: { player: 4, media: 2 }, text: ['Dia belajar bahasa Indonesia setiap hari. Kemarin dia yang mengoreksi istilahku.'], en: 'He studies Indonesian daily. Yesterday he corrected me.' },
      { id: 'GAME', eff: { player: 2, squad: 1 }, text: ['Di dalam game semua orang memakai bahasa yang sama: waktu yang tepat.'], en: 'In game we share one language: timing.' },
      { id: 'MORE', eff: { player: -3, fans: 1, board: 1 }, text: ['Harapannya memang lebih tinggi. Dia belum sampai di sana.'], en: 'Expectations are higher. He is not there yet.' }
    ]
  },
  {
    id: 'gen_young',
    kind: 'POST',
    slot: 'general',
    when: 'youngGood',
    subject: 'muda',
    any: ['{muda} masih sangat muda, tetapi bermain tanpa rasa takut. Bagaimana menjaganya tetap begitu?', 'Tidak banyak pemain seusia {muda} yang dipercaya di posisi ini. Kenapa dia?'],
    en: '{muda} is so young, yet fearless. How do you keep him that way?',
    answers: [
      { id: 'SHIELD', eff: { player: 4, media: -1 }, text: ['Untuk sementara dia dijauhkan dari pertanyaan seperti ini. Itu membantunya.', 'Dia belum perlu membaca namanya di berita. Biarkan dia bermain dulu.'], en: 'By keeping him away from questions like this.' },
      { id: 'TRUST', eff: { player: 5, fans: 1 }, text: ['Usianya muda, keputusannya tidak.'], en: 'He is young. His decisions are not.' },
      { id: 'SCHOOL', eff: { player: 2, fans: 2, media: 1 }, text: ['Dia bertanya lebih banyak daripada siapa pun di tim. Kebiasaan itu jangan diubah.'], en: 'He asks more questions than anyone. Never change that.' }
    ]
  },
  {
    id: 'gen_tired',
    kind: 'POST',
    slot: 'general',
    when: 'tiredStarter',
    subject: 'lelah',
    any: ['{lelah} tampak kelelahan di akhir pertandingan. Apakah bebannya terlalu berat?', 'Jadwal padat mulai terlihat pada {lelah}. Akankah ada rotasi?'],
    en: '{lelah} looked exhausted. Is the load too heavy?',
    answers: [
      { id: 'REST', eff: { player: 4, squad: 1 }, text: ['Dia akan mendapat istirahat. Tidak ada kemenangan yang sebanding dengan pergelangan tangannya.'], en: 'He will rest. No win is worth his wrist.' },
      { id: 'NEED', eff: { player: -2, board: 1 }, text: ['Semua orang lelah pada tahap ini. Dia masih dibutuhkan.'], en: 'Everyone is tired by now. We need him.' }
    ]
  },
  {
    id: 'gen_target',
    kind: 'POST',
    slot: 'general',
    when: 'week<=3 !promised !opener',
    prio: 1,
    any: ['Setiap tim menulis sasarannya di awal musim. Apa yang tertulis di dinding {tim}?', 'Di posisi berapa Coach akan menyebut musim ini berhasil?', 'Musim masih panjang. Posisi berapa yang akan membuat Coach puas?', 'Apa ukuran keberhasilan {tim} musim ini?'],
    en: 'What finish would satisfy you this season?',
    answers: [
      { id: 'TOP2', eff: { fans: 4, squad: 1, board: 1 }, text: ['Dua besar. Lebih rendah dari itu berarti ada yang salah.'], en: 'Top two. Anything lower means something went wrong.', remember: { type: 'promise', key: 'TOP2' } },
      { id: 'TOP4', eff: { fans: 2, board: 1, media: 1 }, text: ['Empat besar. Itu ambisius, tetapi masuk akal.'], en: 'Top four. Ambitious but reasonable.', remember: { type: 'promise', key: 'TOP4' } },
      { id: 'NONE', eff: { media: -1, squad: 1 }, text: ['Angka itu ada, tertulis di kertas, dan kertasnya tetap di laci.'], en: 'The number exists. It stays in my drawer.', remember: { type: 'promise', key: 'NONE' } }
    ]
  },
  {
    id: 'gen_patch',
    kind: 'POST',
    slot: 'general',
    when: 'nerfed week<=4',
    any: ['Banyak tim menata ulang draft setelah {heroNerf} dilemahkan. Sejauh mana {tim} terpengaruh?', 'Apakah {heroNerf} masih punya tempat di rencana {tim}?', 'Berapa lama pemain membutuhkan waktu untuk melepaskan kebiasaan memakai {heroNerf}?', 'Patch terbaru melemahkan {heroNerf}, salah satu andalan {tim}. Seberapa besar pengaruhnya?', '{heroNerf} tidak lagi sekuat dulu. Apa rencana penggantinya?'],
    en: 'The patch weakened {heroNerf}. How much does it hurt?',
    answers: [
      { id: 'READY', eff: { media: 1, squad: 1, board: 1 }, text: ['Penggantinya sudah dilatih sebelum patch itu keluar.'], en: 'We trained the replacement before the patch dropped.' },
      { id: 'HURT', eff: { media: 3, board: -1 }, text: ['Pengaruhnya terasa. Dua pekan ke depan mungkin tidak akan rapi.'], en: 'Quite a bit. The next two weeks may be untidy.' },
      { id: 'ALL', eff: { squad: 1 }, text: ['Semua tim membaca catatan patch yang sama. Tidak ada gunanya mengeluh.'], en: 'Everyone reads the same patch notes.' }
    ]
  },
  {
    id: 'gen_bubble',
    kind: 'POST',
    slot: 'general',
    when: 'week>=7 rank>=5 rank<=7',
    any: ['{tim} berada di posisi {peringkat} dan batas playoff sangat dekat. Bagaimana tim menghadapi tekanannya?', 'Setiap game kini memengaruhi tiket playoff. Apakah pemain membicarakan klasemen?'],
    en: 'The playoff line is very close. How is the team handling it?',
    answers: [
      { id: 'BAN', eff: { squad: 2, media: 1 }, text: ['Klasemen dicopot dari ruang latihan sejak Senin. Semua orang tetap tahu isinya.'], en: 'We took the table off the wall. Everyone still knows it.' },
      { id: 'EMBRACE', eff: { squad: 2, fans: 2 }, text: ['Tekanan berarti musim ini masih punya arti. Aku lebih suka begini.'], en: 'Pressure means the season still matters.' },
      { id: 'MATH', eff: { media: 1, board: 1 }, text: ['Hitungannya sederhana: menangkan sisanya, lalu tidak perlu menghitung lagi.'], en: 'Win the rest and there is nothing to calculate.' }
    ]
  },
  {
    id: 'gen_top',
    kind: 'POST',
    slot: 'general',
    when: 'week>=4 rank=1',
    any: ['{tim} memimpin klasemen. Apakah tim ini favorit juara?', '{tim} berada di puncak. Pantaskah tim ini disebut kandidat juara terkuat?', 'Klasemen menempatkan {tim} di urutan teratas. Apakah posisi itu sesuai dengan kekuatan tim ini?'],
    en: 'You lead the table. Are you the favourites?',
    answers: [
      { id: 'NO', eff: { media: 2, fans: -1, squad: 1 }, text: ['Favorit ditentukan di playoff. Sekarang kami hanya tim yang paling sedikit berbuat salah.'], en: 'Favourites are decided in the playoffs.' },
      { id: 'YES', eff: { fans: 4, squad: 3, media: -1 }, text: ['Ya. Menyangkalnya justru terdengar tidak jujur.'], en: 'Yes. Denying it would be dishonest.', remember: { type: 'boast' } }
    ]
  },
  {
    id: 'gen_bottom',
    kind: 'POST',
    slot: 'general',
    when: 'week>=4 rank>=8',
    any: ['Dengan posisi {peringkat}, apa yang masih dikejar {tim}?', '{tim} tertahan di papan bawah. Apa ukuran kemajuan yang masuk akal sekarang?', 'Posisi {peringkat} tentu bukan rencana awal. Apa yang harus diselamatkan dari musim ini?'],
    sharp: ['Apakah musim ini sudah selesai bagi {tim}?'],
    en: 'You are near the bottom. What counts as progress now?',
    answers: [
      { id: 'STEP', eff: { media: 2, squad: 2 }, text: ['Sasarannya sekarang kecil: satu game tanpa mengulang kesalahan lama. Setelah itu baru bicara kemenangan.'], en: 'One game without repeating old mistakes.' },
      { id: 'NOTOVER', eff: { fans: 2, squad: 1, board: 1 }, text: ['Musim ini belum selesai. Tim di atas kami juga masih saling menjegal.'], en: 'It is not over. The teams above still have to play each other.' },
      { id: 'YOUTH', eff: { board: -1, fans: 1, media: 1 }, text: ['Pemain muda akan mendapat menit lebih banyak. Musim sulit pun harus menghasilkan sesuatu.'], en: 'Young players will get more minutes.' }
    ]
  },
  {
    id: 'gen_job',
    kind: 'POST',
    slot: 'general',
    when: 'boardLow',
    prio: 0.6,
    any: ['Beredar kabar bahwa manajemen mulai kehilangan kesabaran. Apakah Coach merasa aman?', 'Masa depan Coach mulai dibicarakan. Apakah itu mengganggu pekerjaan?'],
    en: 'There is talk about your future. Do you feel safe?',
    answers: [
      { id: 'CALM', eff: { media: 2, squad: 1 }, text: ['Tidak ada pelatih yang benar-benar aman. Pekerjaannya tetap sama setiap pagi.'], en: 'No coach is ever safe. The work is the same every morning.' },
      { id: 'BOARD', eff: { board: 2, media: 1 }, text: ['Manajemen sudah bicara langsung denganku. Mereka berhak menuntut lebih.'], en: 'The board spoke to me directly. They are right to demand more.' },
      { id: 'DEFY', eff: { squad: 2, fans: 3, board: -4 }, text: ['Kalau ada yang ingin menggantiku, pintu ruang latihan selalu terbuka.'], en: 'If anyone wants my job, the door is open.' }
    ]
  },
  {
    id: 'gen_fans_angry',
    kind: 'POST',
    slot: 'general',
    when: '!won fansAngry',
    any: ['Sebagian pendukung meninggalkan arena sebelum laga selesai. Apakah itu terasa di dalam tim?', 'Kritik dari pendukung semakin keras. Apakah pemain membacanya?'],
    en: 'Some fans left early. What do you say to them?',
    answers: [
      { id: 'UNDERSTAND', eff: { fans: 4, media: 1 }, text: ['Aku mungkin akan melakukan hal yang sama. Tugas kami membuat mereka tinggal sampai akhir.'], en: 'I might have done the same. Our job is to make them stay.' },
      { id: 'PHONES', eff: { squad: 2, fans: -1 }, text: ['Ponsel dikumpulkan setelah pukul sepuluh. Tidur lebih berguna daripada kolom komentar.'], en: 'Phones are collected at ten. Sleep beats comments.' }
    ]
  },
  {
    id: 'gen_fans_happy',
    kind: 'POST',
    slot: 'general',
    when: 'won fansHappy',
    any: ['Antrean penonton {tim} semakin panjang setiap pekan. Apakah pemain merasakannya?', 'Pendukung mulai membuat lagu untuk tim ini. Apakah sampai ke telinga pemain?'],
    en: 'The crowds keep growing. Do the players feel it?',
    answers: [
      { id: 'FEEL', eff: { fans: 3, squad: 1 }, text: ['Terasa sekali. Beberapa pemain berjalan lebih tegak sejak turun dari bus.'], en: 'Very much. Some of them walk taller off the bus.' },
      { id: 'SING', eff: { fans: 4, media: 1 }, text: ['Sebagian lagunya sudah kuhafal. Suaraku tidak boleh direkam.'], en: 'Only the chorus. Please do not record me.' }
    ]
  },

  // ===== SEBELUM LAGA =====
  {
    id: 'pre_derby',
    kind: 'PRE',
    slot: 'main',
    when: 'derby',
    any: ['Kursi untuk laga melawan {lawan} sudah penuh dipesan. Apa yang ingin Coach sampaikan?', '{derby} sudah di depan mata. Apa yang membuat laga ini berbeda bagi Coach?', 'Semua orang membicarakan pertemuan dengan {lawan}. Ada pesan untuk mereka?'],
    friendly: ['Tiket laga melawan {lawan} habis dalam waktu singkat. Ada yang ingin disampaikan sebelum hari itu?'],
    en: 'The derby is here. Any message for {lawan}?',
    answers: [
      { id: 'RESPECT', eff: { media: 2, squad: 1 }, text: ['{lawan} tim yang bagus, dan laga ini membutuhkan dua tim bagus.', 'Rasa hormat kepada {lawan} ditunjukkan dengan persiapan yang serius.'], en: '{lawan} are a good side. This match needs two of them.' },
      { id: 'MIND', eff: { mindGames: true, media: -1 }, text: ['Tekanannya ada di {lawan}. Kami hanya datang untuk bermain.', 'Aku sudah menonton tiga laga terakhir mereka. Tidurku tetap nyenyak.'], en: 'The pressure is on {lawan}, not us.', remember: { type: 'mind', key: '{lawanId}' } },
      { id: 'FANS', eff: { squad: 2, fans: 3 }, text: ['Kepada pendukung: datang lebih awal dan bersuaralah sampai akhir. Sisanya bagian kami.'], en: 'Come early and stay loud. We will do the rest.' }
    ]
  },
  {
    id: 'pre_derby_lost',
    kind: 'PRE',
    slot: 'main',
    when: 'derby prevLost',
    any: ['{lawan} menang pada pertemuan terakhir. Seberapa besar keinginan membalas?', 'Kekalahan dari {lawan} masih segar. Apa yang akan berbeda kali ini?'],
    sharp: ['Pertemuan terakhir berakhir buruk bagi {tim}. Kenapa kali ini harus dipercaya?'],
    en: 'They won last time. What will be different?',
    answers: [
      { id: 'CHANGED', eff: { media: 2, squad: 1 }, text: ['Dua hal berubah di draft dan satu hal berubah di kepala. Yang ketiga paling lama dilatih.'], en: 'Two things in the draft, one in our heads.' },
      { id: 'MIND', eff: { mindGames: true, media: -1 }, text: ['Mereka memakai rencana terbaiknya waktu itu. Aku penasaran apa yang tersisa.'], en: 'They used their best plan last time. What is left?', remember: { type: 'mind', key: '{lawanId}' } },
      { id: 'BURN', eff: { squad: 3, fans: 2 }, text: ['Pemain tidak perlu diingatkan. Itu terlihat dari cara mereka datang latihan.'], en: 'The players need no reminder.' }
    ]
  },
  {
    id: 'pre_derby_won',
    kind: 'PRE',
    slot: 'main',
    when: 'derby prevWon',
    any: ['{tim} menang pada pertemuan terakhir dengan {lawan}. Apakah itu menjadi keuntungan?', '{lawan} pasti datang dengan rasa penasaran. Apa yang diantisipasi?'],
    en: 'You won the last meeting. Is that an advantage?',
    answers: [
      { id: 'TRAP', eff: { media: 2, board: 1 }, text: ['Kemenangan itu justru jebakan. Tim yang kalah belajar lebih banyak daripada tim yang menang.'], en: 'It is a trap. The losing side learns more.' },
      { id: 'MIND', eff: { mindGames: true, media: -1 }, text: ['Keuntungannya ada pada mereka. Setidaknya mereka sudah tahu rasanya.'], en: 'The advantage is theirs. They know how it feels.', remember: { type: 'mind', key: '{lawanId}' } },
      { id: 'SURE', eff: { squad: 2, fans: 3 }, text: ['Pemain sudah tahu mereka bisa. Itu tidak pernah merugikan.'], en: 'The players know they can. That never hurts.' }
    ]
  },
  {
    id: 'pre_badform',
    kind: 'PRE',
    slot: 'main',
    when: 'derby lossStreak>=2',
    any: ['{tim} datang ke laga ini setelah {kalahBeruntun} kekalahan. Waktu yang buruk untuk bertemu {lawan}?', 'Kepercayaan diri tim sedang diuji. Apakah derby datang terlalu cepat?'],
    en: 'You come in after defeats. Is this bad timing?',
    answers: [
      { id: 'GOOD', eff: { squad: 3, fans: 2 }, text: ['Waktu terbaik. Tidak ada pertandingan yang lebih cepat menghapus kenangan buruk.'], en: 'The best timing. Nothing wipes bad memories faster.' },
      { id: 'HONEST', eff: { media: 3 }, text: ['Aku akan memilih tanggal lain kalau bisa. Sayangnya jadwal tidak bertanya.'], en: 'I would pick another date. The schedule did not ask.' },
      { id: 'MIND', eff: { mindGames: true, media: -1 }, text: ['Semua orang menunggu {lawan} menang. Itu beban yang berat untuk dibawa.'], en: 'Everyone expects {lawan} to win. That is heavy.', remember: { type: 'mind', key: '{lawanId}' } }
    ]
  },
  {
    id: 'pre_mem_needle',
    kind: 'PRE',
    slot: 'memory',
    when: 'needled',
    any: ['Komentar Coach tentang {lawan} pada pertemuan terakhir belum dilupakan. Apakah itu akan memanaskan laga ini?', 'Kubu {lawan} masih mengingat ucapan Coach waktu itu. Ada yang ingin diluruskan?'],
    en: 'They have not forgotten your last comments. Anything to clarify?',
    answers: [
      { id: 'SOFTEN', eff: { media: 3 }, text: ['Diucapkan dalam emosi setelah menang. Tidak ada maksud merendahkan.'], en: 'It was said in the heat of a win.' },
      { id: 'REPEAT', eff: { fans: 3, squad: 1, media: -2 }, text: ['Tidak ada yang perlu diluruskan. Ucapannya sudah cukup lurus.'], en: 'Nothing to clarify. It was clear enough.', remember: { type: 'needle', key: '{lawanId}' } }
    ]
  }
];
