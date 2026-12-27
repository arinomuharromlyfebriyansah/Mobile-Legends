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
      { when: '!training', title: '{pemain} perlu berhenti sejenak', body: '{pemain} menyelesaikan laga tadi dengan sisa tenaga terakhirnya. Pergelangan tangannya kaku dan reaksinya akan terlambat selama beberapa hari. Dua hari tanpa scrim sudah banyak membantu.' },
      { when: 'training', title: '{pemain} tumbang saat latihan', body: '{pemain} menghentikan sesi terakhir karena pergelangan tangannya kaku. Tenaganya sudah habis sebelum latihan dimulai. Kurangi sesi berat beberapa hari ke depan, supaya yang lain tidak menyusul.' },
      { when: 'training', title: 'Beban latihan terlalu berat untuk {pemain}', body: 'Aku meminta {pemain} berhenti berlatih sore ini. Ini bukan karena laga, melainkan karena beban latihan yang menumpuk. Satu hari istirahat penuh lebih berguna baginya daripada satu sesi tambahan.' },
      { title: 'Hasil pemeriksaan {pemain}', body: 'Pemeriksaan {pemain} sudah selesai. Tidak ada cedera berat, tetapi tubuhnya meminta jeda. Bila tetap dimainkan, aku tidak bisa menjanjikan kondisi yang sama pada akhir pekan.' },
      { title: 'Tangan {pemain} kelelahan', body: '{pemain} mengaku baik-baik saja. Tangannya mengatakan hal lain. Kurangi jam latihannya pekan ini, lalu kita lihat lagi.' },
      { when: 'again>=1', title: '{pemain} kelelahan lagi', body: 'Ini kali kedua dalam waktu dekat untuk {pemain}. Pekan lalu masih bisa dianggap kebetulan. Sekarang tidurnya ikut terganggu. Aku membutuhkan keputusan Coach hari ini.' },
      { when: 'again>=1', title: 'Peringatan yang sama untuk {pemain}', body: 'Aku menulis hal yang sama beberapa waktu lalu. {pemain} belum benar-benar pulih, lalu kembali dipaksa. Tubuh tidak bisa ditawar terus-menerus.' },
      { when: 'othersTired>=2', title: 'Bukan hanya {pemain}', body: '{pemain} yang tumbang lebih dulu, tetapi ada pemain lain yang menyusul bila jadwal latihan tidak dikurangi. Aku menyarankan satu hari libur untuk seluruh tim.' },
      { when: 'fragile', title: 'Tubuh {pemain} tidak sama dengan yang lain', body: '{pemain} lebih cepat kehabisan tenaga daripada rekan-rekannya. Itu bukan soal kemauan, tubuhnya memang begitu. Istirahatkan dia lebih awal, sebelum tanda lelahnya terlihat.' },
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
  settled_in: {
    sender: 'player',
    lines: [
      { title: 'Aku sudah merasa di rumah', body: 'Coach, beberapa pekan pertama tidak mudah. Sekarang aku sudah hafal cara bermain rekan-rekanku, dan mereka hafal caraku. Terima kasih sudah memberi waktu.' },
      { title: 'Sudah mulai terbiasa', body: 'Aku tidak lagi perlu bertanya siapa yang bergerak lebih dulu. Semuanya terasa wajar sekarang. Aku siap dipakai kapan saja.' },
      { when: 'import', title: 'Indonesia mulai terasa akrab', body: 'Bahasa di ruang latihan sudah bisa aku ikuti, dan makanannya ternyata cocok untukku. Aku siap menunjukkan permainanku yang sebenarnya.' },
      { when: 'import', title: 'Tidak ada lagi yang asing', body: 'Awalnya aku sering terlambat menangkap maksud rekan-rekan. Sekarang satu kata saja sudah cukup. Coach bisa mengandalkanku.' },
      { when: 'trait=SENSITIVE', title: 'Terima kasih sudah sabar', body: 'Aku sempat takut tidak cocok di sini. Ternyata aku hanya butuh waktu. Sekarang aku tidur nyenyak dan bermain lebih lepas.' },
      { when: 'trait=ARROGANT', title: 'Sekarang giliranku', body: 'Kalian belum melihat permainanku yang sebenarnya. Mulai sekarang kalian akan melihatnya.' }
    ]
  },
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
      { when: 'silent', title: 'Tentang tawaran {klub}', body: 'Aku mendengar tawaran {klub} ditolak. Kesempatan seperti itu tidak datang setiap tahun. Setidaknya aku berharap diajak bicara lebih dulu.' },
      { when: 'silent', title: 'Aku kecewa', body: '{klub} menginginkanku, dan aku mengetahuinya dari orang lain. Aku akan tetap bekerja, tetapi jangan minta aku berpura-pura senang.' },
      { when: 'silent trait=AMBITIOUS', title: 'Karierku, bukan hanya jadwal tim', body: 'Aku berlatih sejak kecil untuk bermain di klub seperti {klub}. Coach menutup pintunya tanpa bertanya apa yang kuinginkan. Aku butuh alasan yang lebih baik daripada diam.' },
      { when: 'asked', title: 'Aku sudah mengatakannya', body: 'Coach bertanya, dan aku menjawab dengan jujur bahwa aku ingin ke {klub}. Tawarannya tetap ditolak. Aku ingin tahu apa rencana Coach untukku sekarang.' },
      { when: 'asked', title: 'Soal jawabanku tentang {klub}', body: 'Aku tidak menyembunyikan keinginanku, jadi keputusan ini sulit kuterima. Aku akan tetap berlatih. Tetapi aku butuh alasan untuk percaya bahwa bertahan adalah pilihan yang benar.' },
      { when: 'asked trait=TEMPERAMENTAL', title: 'Untuk apa bertanya?', body: 'Coach menanyakan pendapatku soal {klub}, lalu mengabaikannya. Lain kali tidak usah bertanya.' },
      { when: 'trait=PROFESSIONAL', title: 'Penolakan tawaran {klub}', body: 'Aku menghormati keputusan klub soal {klub}. Aku tetap ingin tahu apa rencana Coach untukku, karena saat ini aku tidak melihatnya.' },
      { when: 'trait=LOYAL', title: 'Aku tidak menyangka akan menulis ini', body: 'Aku mencintai tim ini, Coach. Tetapi tawaran {klub} membuatku berpikir, dan aku tidak suka menyimpannya sendirian. Bisakah kita bicara?' },
      { when: 'silent trait=TEMPERAMENTAL', title: 'Kenapa ditolak?', body: '{klub} datang dengan tawaran serius, dan jawabannya tidak begitu saja. Aku bukan barang yang disimpan di gudang.' }
    ]
  },
  bid_ignored: {
    sender: 'player',
    lines: [
      { title: 'Mereka menunggu jawaban kita', body: '{klub} menunggu berhari-hari dan tidak mendapat jawaban. Ditolak masih bisa kuterima. Didiamkan membuatku merasa tidak dianggap.' },
      { title: 'Tawaran {klub} dibiarkan lewat', body: 'Aku menunggu kabar soal {klub} setiap malam. Ternyata tidak ada yang membalas mereka. Aku ingin mendengar penjelasannya langsung dari Coach.' }
    ]
  },
  listed_reaction: {
    sender: 'player',
    lines: [
      { title: 'Namaku ada di daftar jual', body: 'Aku melihat namaku ditawarkan ke klub lain. Tidak ada yang memberitahuku. Apa yang salah dengan permainanku?' },
      { title: 'Aku membacanya dari orang lain', body: 'Seorang teman mengirim pesan, menanyakan apakah benar aku dijual. Aku tidak bisa menjawabnya, karena aku sendiri baru tahu.' },
      { when: 'trait=LOYAL', title: 'Setelah semua yang kita lewati', body: 'Aku menolak bicara dengan klub lain demi tim ini. Sekarang tim ini yang menawarkanku. Aku tidak marah, Coach. Aku sedih.' },
      { when: 'trait=PROFESSIONAL', title: 'Soal daftar jual', body: 'Bila klub ingin melepasku, aku berharap mendengarnya di ruang rapat, bukan dari kabar bursa. Aku akan tetap berlatih sampai hari terakhir.' },
      { when: 'trait=ARROGANT', title: 'Kalian akan menyesal', body: 'Silakan tawarkan aku. Klub mana pun yang membelinya akan tahu siapa yang rugi.' }
    ]
  },
  wants_bigger: {
    sender: 'player',
    lines: [
      { title: 'Aku ingin membicarakan masa depanku', body: 'Musim lalu berakhir terlalu cepat bagi kita. Aku melihat tim lain mengangkat piala dan bertanya kapan giliranku. Aku ingin tahu apakah jawabannya ada di sini.' },
      { title: 'Aku tidak ingin mengulang musim lalu', body: 'Aku sudah memberikan semuanya musim lalu, dan hasilnya tetap jauh dari harapan. Yakinkan aku bahwa musim ini akan berbeda, Coach.' },
      { when: 'trait=AMBITIOUS', title: 'Aku ingin bersaing untuk piala', body: 'Aku tidak mau dikenang sebagai pemain bagus di tim yang biasa saja. Bila tim ini tidak bergerak naik, aku harus mencari tempat yang mau.' },
      { when: 'trait=LEADER', title: 'Bicara sebagai sesama pemimpin', body: 'Aku bisa menenangkan ruang ganti, tetapi aku tidak bisa membohongi diri sendiri. Skuad ini perlu berkembang, atau aku perlu pindah.' }
    ]
  },
  promise_broken: {
    sender: 'player',
    lines: [
      { title: 'Janji itu tidak ditepati', body: 'Coach memberiku janji, dan aku memegangnya. Sekarang waktunya sudah lewat. Aku tidak tahu lagi mana ucapan Coach yang bisa kupercaya.' },
      { title: 'Aku menunggu, dan tidak ada hasilnya', body: 'Aku menolak mendengarkan klub lain karena janji Coach. Hari ini aku merasa bodoh karena mempercayainya.' },
      { when: 'trait=TEMPERAMENTAL', title: 'Sudah kuduga', body: 'Janji itu manis waktu diucapkan. Jangan panggil aku untuk mendengar yang berikutnya.' },
      { when: 'trait=PROFESSIONAL', title: 'Kesepakatan yang dilanggar', body: 'Aku memenuhi bagianku. Klub tidak memenuhi bagiannya. Aku mencatat itu, dan pemain lain juga.' }
    ]
  },
  transfer_request: {
    sender: 'player',
    lines: [
      { title: 'Aku ingin pindah', body: 'Aku sudah memikirkannya cukup lama, Coach. Aku meminta klub mendengarkan tawaran untukku. Aku tetap datang berlatih, tetapi hatiku sudah tidak di sini.' },
      { when: 'bid', title: 'Biarkan aku pergi', body: 'Tawaran {klub} seharusnya menjadi awal pembicaraan, bukan akhirnya. Aku meminta secara resmi agar klub mengizinkanku pindah.' },
      { when: 'broken', title: 'Kepercayaanku sudah habis', body: 'Setelah janji itu dilanggar, aku tidak melihat alasan untuk bertahan. Tolong carikan aku klub baru.' },
      { when: 'listed', title: 'Kalau begitu, jual aku', body: 'Klub sudah menunjukkan bahwa aku tidak dibutuhkan. Baik. Sekarang aku juga ingin pergi, dan aku harap prosesnya cepat.' }
    ]
  },
  promise_reminder: {
    sender: 'assistant',
    lines: [
      { title: 'Janji kepada {pemain} hampir jatuh tempo', body: 'Tinggal sepekan lagi, Coach. {pemain} belum menanyakannya, tetapi dia menghitung harinya. Aku menyarankan ini diselesaikan lebih dulu.' },
      { when: 'contract', title: '{pemain} menunggu kontraknya', body: 'Agen {pemain} menelepon dan bertanya dengan sopan soal kontrak baru. Kesopanan itu ada batas waktunya, dan batasnya pekan depan.' }
    ]
  },
  promise_late: {
    sender: 'player',
    lines: [
      { title: 'Aku masih menunggu', body: 'Tanggal yang Coach sebutkan sudah lewat. Aku memberi waktu dua pekan lagi, karena aku ingin percaya. Setelah itu aku tidak akan bertanya lagi.' },
      { when: 'trait=TEMPERAMENTAL', title: 'Mana kontraknya?', body: 'Coach menyebut tanggal, dan tanggalnya sudah lewat. Dua pekan lagi. Bukan karena aku sabar, tetapi karena agenku yang memintanya.' }
    ]
  },
  promise_kept: {
    sender: 'player',
    lines: [
      { title: 'Terima kasih sudah menepatinya', body: 'Banyak orang memberi janji di dunia ini, dan sedikit yang mengingatnya. Coach mengingatnya. Aku tidak akan melupakan itu.' },
      { when: 'contract', title: 'Kontraknya sudah kutanda tangani', body: 'Angkanya sesuai dengan yang Coach katakan. Sekarang giliranku membuktikan bahwa klub tidak salah.' },
      { when: 'squad', title: 'Itu pemain yang kita butuhkan', body: 'Aku melihat latihan pertamanya, dan aku langsung mengerti. Coach serius soal tim ini, dan aku ikut.' }
    ]
  },
  promise_excused: {
    sender: 'player',
    lines: [
      { title: 'Bursa sudah ditutup', body: 'Yang kita bicarakan waktu itu tidak terjadi, dan aku tahu bukan karena Coach diam saja. Aku tetap di sini. Kita bisa membahasnya lagi nanti.' },
      { when: 'squad', title: 'Setidaknya Coach sudah mencoba', body: 'Aku mendengar tentang semua tawaran yang ditolak klub lain. Pemain barunya tidak datang, tetapi usahanya terlihat. Itu cukup untukku.' }
    ]
  },
  sale_thanks: {
    sender: 'player',
    lines: [
      { title: 'Terima kasih, Coach', body: 'Coach bisa saja menahanku, tetapi memilih mendengarkan. Aku akan bermain sebaik mungkin di {klub}, kecuali saat bertemu tim ini. Saat itu aku akan sedikit gugup.' },
      { title: 'Pamit', body: 'Aku sudah berpamitan kepada semua orang kecuali Coach, karena yang ini paling sulit. Terima kasih sudah mengizinkanku pergi ke {klub}.' },
      { when: 'trait=PROFESSIONAL', title: 'Terima kasih atas prosesnya', body: 'Semua berjalan terbuka dan rapi. Aku berharap klub mendapat pengganti yang baik, dan pintuku untuk Coach selalu terbuka.' }
    ]
  },
  sale_hurt: {
    sender: 'player',
    lines: [
      { title: 'Aku tidak meminta ini', body: 'Aku ingin bertahan, dan Coach tahu itu. Aku akan pergi ke {klub} dan bekerja seperti biasa. Tetapi jangan hubungi aku untuk kembali dalam waktu dekat.' },
      { when: 'asked', title: 'Coach bertanya, lalu tetap menjualku', body: 'Coach menanyakan pendapatku, dan aku menjawab ingin tinggal. Ternyata jawabanku tidak mengubah apa pun. Aku akan mengingatnya di {klub}.' },
      { when: 'trait=LOYAL', title: 'Aku mengira ini rumah', body: 'Aku membayangkan pensiun dengan jersey ini. Sekarang aku mengemasi loker untuk pindah ke {klub}. Aku butuh waktu lama untuk memaafkan ini.' }
    ]
  },
  squad_question: {
    sender: 'player',
    lines: [
      { title: 'Kenapa {rekan} pergi?', body: 'Kami baru tahu {rekan} pindah ke {klub}. Dia bagian penting dari cara kami bermain. Aku bertanya mewakili beberapa orang di ruang ganti: apa rencana Coach sekarang?' },
      { title: 'Soal {rekan}', body: 'Kursi {rekan} kosong di latihan pagi ini, dan tidak ada yang menjelaskan apa pun. Aku lebih suka mendengarnya dari Coach daripada dari media.' },
      { when: 'forced', title: '{rekan} tidak ingin pergi', body: 'Aku berbicara dengan {rekan} sebelum dia berangkat ke {klub}. Dia ingin bertahan, Coach. Sekarang yang lain bertanya siapa berikutnya.' },
      { when: 'second', title: 'Satu lagi pergi', body: 'Belum lama kami kehilangan satu pemain, sekarang {rekan}. Sulit meyakinkan yang lain bahwa tim ini masih mengejar sesuatu. Tolong jelaskan arahnya.' },
      { when: 'trait=LEADER', title: 'Ruang ganti butuh jawaban', body: 'Aku bisa menenangkan yang lain untuk sehari, bukan untuk sebulan. {rekan} pergi ke {klub}, dan mereka menunggu alasannya. Apa yang boleh kusampaikan?' },
      { when: 'trait=AMBITIOUS', title: 'Apakah kita masih mengejar piala?', body: '{rekan} salah satu alasan aku percaya pada tim ini. Tanpa dia, aku ingin tahu apakah target kita masih sama.' },
      { when: 'trait=SENSITIVE', title: 'Aku kehilangan teman', body: 'Aku duduk di sebelah {rekan} setiap hari. Mungkin ini hal biasa bagi klub. Bagiku tidak. Bisakah Coach menjelaskan kenapa harus dia?' }
    ]
  },
  squad_ignored: {
    sender: 'assistant',
    lines: [
      { title: '{pemain} tidak mendapat jawaban', body: '{pemain} bertanya tentang {rekan}, dan sampai hari ini belum ada penjelasan. Yang lain mulai membuat penjelasan sendiri, dan versinya tidak menguntungkan Coach.' },
      { title: 'Diam juga sebuah jawaban', body: 'Aku mendengar pembicaraan di ruang makan. {pemain} berhenti menunggu penjelasan soal {rekan}. Suasananya tidak rusak, tetapi terasa lebih dingin.' }
    ]
  },
  rumour_ours: {
    sender: 'pr',
    lines: [
      { title: '{media} menyebut nama {pemain}', body: '{media} menulis bahwa {klub} memantau {pemain}. Belum ada yang menghubungi kita. Coach bisa membantahnya di depan media atau membiarkannya lewat.' },
      { title: 'Kabar soal {pemain} dan {klub}', body: 'Teleponku berdering sejak pagi karena tulisan {media}. Mereka bilang {klub} tertarik pada {pemain}. Aku tidak tahu seberapa benar kabar ini.' },
      { when: 'again>=1', title: '{pemain} lagi', body: 'Nama {pemain} muncul lagi di {media}, kali ini dengan {klub}. Bila kita diam terus, orang akan menganggapnya benar.' }
    ]
  },
  club_war: {
    sender: 'finance',
    lines: [
      { title: '{saingan} masuk ke perebutan {pemain}', body: '{klub} sudah hampir setuju ketika {saingan} menelepon dengan angka yang lebih tinggi. Kita diberi waktu singkat untuk menjawab. Bila kita mundur, {pemain} pergi ke sana.' },
      { title: 'Kita tidak sendirian mengejar {pemain}', body: '{klub} dengan senang hati memberi tahu bahwa {saingan} juga menawar {pemain}. Angkanya ada di bawah. Kita bisa menaikkan tawaran atau membiarkannya.' },
      { when: 'more', title: '{saingan} menaikkan tawaran lagi', body: 'Aku mengira {saingan} akan berhenti. Ternyata belum. {klub} menunggu jawaban kita soal {pemain}, dan harganya sudah tidak murah. Pikirkan batas kita sebelum menjawab.' }
    ]
  },
  war_won: {
    sender: 'finance',
    lines: [
      { title: '{saingan} mundur, {pemain} mau bicara', body: '{saingan} menyerah setelah tawaran terakhir kita. {klub} sudah setuju, jadi tinggal kontrak {pemain} yang perlu disepakati.' },
      { title: 'Perebutan {pemain} selesai', body: 'Telepon dari {klub} akhirnya membawa kabar baik. {saingan} tidak menawar lagi. Sekarang kita bisa berbicara dengan {pemain}.' }
    ]
  },
  war_lost: {
    sender: 'finance',
    lines: [
      { title: '{pemain} pergi ke {saingan}', body: '{saingan} menang dalam perebutan {pemain}. {klub} tidak menunggu lebih lama. Uang kita masih utuh, dan masih ada nama lain.' },
      { title: '{saingan} lebih cepat', body: '{pemain} sudah berfoto dengan jersey {saingan}. Aku tidak menyesal kita berhenti di angka itu, tetapi rasanya tetap tidak enak.' }
    ]
  },
  auction_result: {
    sender: 'finance',
    lines: [
      { title: 'Penawaran terbaik untuk {pemain}', body: 'Kedua klub mengirim angka terakhir. {klub} menang atas {saingan}. Tidak ada ruang untuk menawar lagi, jadi tinggal diterima atau ditolak.' },
      { when: 'scared', title: '{saingan} tidak suka diadu', body: 'Begitu mendengar ada klub lain, {saingan} menutup telepon. Untungnya {klub} masih memegang tawaran awal mereka untuk {pemain}.' }
    ]
  },
  deadline_bid: {
    sender: 'finance',
    lines: [
      { title: '{klub} panik dan menelepon', body: 'Bursa ditutup malam ini, dan {klub} belum mendapat pemain yang mereka cari. Mereka menawar {pemain} jauh di atas harga biasa, dibayar penuh. Jawabannya harus hari ini.' },
      { title: 'Telepon larut dari {klub}', body: '{klub} kehilangan incaran utamanya siang tadi. Sekarang mereka menginginkan {pemain} dan tidak lagi memikirkan harga. Mencari pengganti dalam beberapa jam akan sulit, jadi pertimbangkan baik-baik.' }
    ]
  },
  deadline_bargain: {
    sender: 'scout',
    lines: [
      { title: '{klub} ingin melepas {pemain} hari ini', body: '{klub} kelebihan pemain dan ingin {pemain} pergi sebelum tengah malam. Harganya turun banyak. Aku sudah menonton beberapa laganya, dan dia layak dipertimbangkan.' },
      { title: 'Peluang di jam terakhir', body: 'Agen {pemain} menelepon langsung. {klub} mau menerima tawaran yang pekan lalu pasti mereka tolak. Peluang ini hilang bersama bursanya malam ini.' }
    ]
  },
  window_closed: {
    sender: 'finance',
    lines: [
      { title: 'Bursa sudah ditutup', body: 'Roster sudah dikunci. Di bawah ini ringkasan keluar masuk pemain kita, juga langkah klub lain yang perlu diperhatikan.' },
      { when: 'quiet', title: 'Bursa yang tenang untuk kita', body: 'Kita menutup bursa dengan skuad yang sama. Klub lain tidak diam. Langkah mereka ada di bawah.' },
      { when: 'sold', title: 'Lebih banyak yang pergi', body: 'Kas kita lebih sehat, tetapi ruang gantinya lebih sepi. Ringkasan bursa ada di bawah. Pemain akademi mungkin perlu mulai bersiap.' },
      { when: 'bought', title: 'Wajah baru di ruang ganti', body: 'Bursa ditutup dan skuad kita bertambah kuat di atas kertas. Sekarang tugas Coach membuat mereka bermain sebagai satu tim.' }
    ]
  },
  ex_meeting: {
    sender: 'analyst',
    lines: [
      { title: '{pemain} menunggu laga ini', body: 'Besok kita bertemu {lawan}, dan {pemain} ada di sana. Dia pergi dari sini bukan karena keinginannya. Pemain seperti itu biasanya tampil di atas kemampuan biasa.' },
      { title: 'Mantan yang belum lupa', body: '{pemain} mengenal kebiasaan kita lebih baik daripada siapa pun di {lawan}. Menurutku dia akan bermain untuk membuktikan sesuatu. Kita perlu rencana khusus untuknya.' },
      { when: 'prevLost', title: '{pemain} sudah menang sekali', body: 'Pertemuan terakhir dengan {lawan} berakhir buruk, dan {pemain} menikmatinya. Jangan beri dia awal yang nyaman kali ini.' },
      { when: 'many', title: 'Lebih dari satu wajah lama', body: '{lawan} diperkuat beberapa mantan pemain kita, termasuk {pemain}. Mereka pergi dengan perasaan yang belum selesai. Laga ini akan terasa pribadi.' }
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
  staff_contracts: {
    sender: 'finance',
    lines: [
      { title: 'Kontrak staf yang berakhir', body: 'Kontrak beberapa staf habis bersama musim lalu. Mereka tetap bekerja sampai bursa ditutup. Lebih enak dibicarakan sekarang daripada pada hari terakhir.' },
      { title: 'Staf menunggu kepastian', body: 'Ada staf yang belum punya kontrak untuk musim baru. Mereka belum mencari pekerjaan lain, tetapi mulai bertanya kepadaku setiap kali berpapasan.' }
    ]
  },
  staff_contracts_done: {
    sender: 'finance',
    lines: [
      { when: 'gone', title: 'Ada staf yang pergi', body: 'Bursa sudah ditutup dan tidak semua kontrak staf sempat dibicarakan. Yang masih betah kami perpanjang satu musim dengan gaji yang mereka minta. Sisanya memilih melanjutkan karier di tempat lain.' },
      { title: 'Kontrak staf diperpanjang satu musim', body: 'Kontrak yang belum sempat Coach bicarakan kami perpanjang satu musim dengan gaji yang mereka minta. Tidak ada yang pergi.' }
    ]
  },
  staff_meeting: {
    sender: 'assistant',
    lines: [
      { title: 'Hasil rapat staf', body: 'Kami berkumpul sore ini untuk membahas pekan yang baru. Usulannya ada di bawah. Tidak ada yang berubah sebelum Coach setuju.' },
      { title: 'Catatan staf pekan ini', body: 'Rapatnya singkat, kopinya habis lebih dulu. Ini hal yang menurut kami perlu Coach putuskan sendiri.' },
      { when: 'up', title: 'Ada nama dari tim MDL', body: 'Aku menonton latihan tim MDL beberapa hari ini, dan ada satu pemain yang sulit kuabaikan. Usulan lengkapnya ada di bawah, bersama catatan staf yang lain.' },
      { when: 'tired', title: 'Ada pemain yang mulai kelelahan', body: 'Dalam rapat staf kami paling lama membahas kondisi tubuh pemain. Lebih baik satu latihan yang ringan sekarang daripada kehilangan dia nanti.' },
      { when: 'low', title: 'Suasana hati perlu perhatian', body: 'Tidak semua masalah terlihat di layar permainan. Ada pemain yang lebih pendiam dari biasanya, dan kami punya saran cara mendekatinya.' },
      { when: 'up tired', title: 'Tenaga baru untuk yang lelah', body: 'Rapat staf kali ini berputar pada dua hal: pemain yang mulai kehabisan tenaga dan pemain MDL yang mengetuk pintu. Keduanya ada di bawah.' },
      { when: 'tired low', title: 'Tubuh lelah, pikiran juga', body: 'Fisioterapis dan psikolog datang ke rapat dengan catatan yang mirip. Jadwal padat mulai terasa. Usulan mereka ada di bawah.' }
    ]
  },
  staff_years: {
    sender: 'pr',
    lines: [
      { when: 'better', title: 'Staf kita makin matang', body: 'Musim lalu tidak hanya mengajari para pemain. Beberapa staf yang masih muda bekerja lebih baik daripada setahun lalu, dan itu mulai terlihat di ruang latihan.' },
      { when: 'better', title: 'Kabar baik dari ruang staf', body: 'Kami membandingkan catatan kerja staf dengan musim sebelumnya. Yang masih muda belajar dengan cepat. Klub lain mungkin juga memperhatikannya.' },
      { when: 'last', title: 'Satu musim terakhir', body: 'Ada staf yang memberi tahu bahwa musim depan akan menjadi musim terakhirnya. Dia ingin menyelesaikannya dengan baik, jadi Coach punya cukup waktu untuk mencari pengganti.' },
      { when: 'last better', title: 'Ada yang tumbuh, ada yang bersiap pamit', body: 'Staf muda kita berkembang sepanjang musim lalu. Di sisi lain, ada yang memutuskan berhenti setelah musim depan. Lebih baik penggantinya dicari pelan-pelan dari sekarang.' },
      { when: 'gone', title: 'Perpisahan di ruang staf', body: 'Seperti yang sudah diumumkan, dia benar-benar berhenti. Kuenya habis dalam lima menit dan pidatonya lebih singkat lagi. Kursinya sekarang kosong.' },
      { when: 'gone better', title: 'Satu kursi kosong, yang lain makin matang', body: 'Kami melepas staf yang pensiun dengan makan malam sederhana. Kursinya perlu diisi. Kabar baiknya, staf yang lebih muda berkembang sepanjang musim lalu.' }
    ]
  },
  staff_bid: {
    sender: 'pr',
    lines: [
      { title: '{klub} menginginkan {staf}', body: '{klub} menghubungi kami pagi ini. Mereka mencari {posisi} dan nama pertama di daftar mereka adalah {staf}. Dia sudah tahu, dan dia ingin mendengar pendapat Coach dulu.' },
      { title: 'Tawaran {klub} untuk {staf}', body: '{staf} datang ke kantor membawa surat dari {klub}. Pekerjaannya sama, bayarannya lebih baik. Dia belum menjawab apa pun kepada mereka.' },
      { when: 'head', title: '{klub} menawari {staf} kursi pelatih kepala', body: '{klub} ingin {staf} memimpin tim mereka sendiri. Kesempatan seperti ini jarang datang kepada seorang {posisi}, dan dia tidak menyembunyikan bahwa dia tertarik.' },
      { when: 'head', title: '{staf} bisa menjadi pelatih kepala', body: 'Selama ini {staf} duduk di belakang Coach. Sekarang {klub} menawarkan kursi paling depan. Dia meminta waktu untuk berbicara dengan Coach sebelum menjawab mereka.' },
      { when: 'over', title: '{klub} mendekati {staf}', body: 'Kontrak {staf} sudah habis dan {klub} mengetahuinya. Kita tidak bisa lagi melarangnya pergi. Yang tersisa hanya meyakinkannya untuk tinggal.' },
      { when: 'over head', title: '{staf} ditunggu kursi pelatih kepala', body: '{klub} menawari {staf} kursi pelatih kepala, tepat setelah kontraknya di sini habis. Kalau Coach ingin dia bertahan, sekarang waktunya bicara.' }
    ]
  },
  staff_bid_over: {
    sender: 'pr',
    lines: [
      { title: '{staf} tetap di sini, dengan berat hati', body: '{klub} menarik tawarannya karena tidak ada kabar dari kita. {staf} kembali bekerja seperti biasa, tetapi dia berharap setidaknya diajak bicara.' },
      { when: 'gone', title: '{staf} sudah pergi', body: 'Tidak ada kabar dari kita sampai hari terakhir, dan kontraknya memang sudah habis. {staf} menerima tawaran {klub} dan membereskan mejanya tadi sore.' }
    ]
  },
  staff_applicants: {
    sender: 'pr',
    lines: [
      { title: 'Pelamar untuk posisi {posisi}', body: 'Lowongan {posisi} sudah ditutup. Semua yang tersisa di daftar ini bersedia bergabung, jadi Coach tinggal memilih. Mereka tidak akan menunggu terlalu lama.' },
      { title: 'Lamaran {posisi} sudah kami saring', body: 'Kami membaca semua lamaran untuk posisi {posisi} dan menyingkirkan yang hanya ingin berfoto dengan para pemain. Sisanya pantas Coach lihat.' }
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
  opponent_week: {
    sender: 'analyst',
    lines: [
      { title: 'Laporan lawan pekan ini', body: 'Laporan tentang {lawan} sudah bisa dibaca di Data Hub. Catatan awal untuk lawan sesudahnya juga sudah mulai kususun.' },
      { title: 'Lawan pekan ini: {lawan}', body: 'Aku sudah menonton laga terakhir {lawan}. Kebiasaan draft dan rencana main mereka kutulis di Data Hub, supaya latihan pekan ini bisa disesuaikan.' },
      { when: 'two', title: 'Dua laga pekan ini', body: 'Pekan ini kita bertemu {lawan}, lalu {lawanLain}. Kedua laporannya ada di Data Hub. Waktuku terbatas, jadi beri tahu aku lawan mana yang harus didahulukan.' },
      { when: 'two', title: '{lawan} dan {lawanLain}', body: 'Dua lawan dalam satu pekan. Aku mengerjakan {lawan} lebih dulu karena mereka datang lebih awal. Urutannya bisa kamu ubah di Data Hub.' },
      { when: 'none', title: 'Mulai mempelajari {lawan}', body: 'Pekan ini tidak ada laga, jadi aku memakai waktunya untuk mempelajari {lawan}. Laporan awalnya ada di Data Hub dan akan bertambah lengkap mendekati hari laga.' }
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
  scout_search: {
    sender: 'scout',
    lines: [
      { when: 'found', title: 'Hasil pencarian: {cari}', body: 'Pencarianku selesai. Dari semua yang kutonton, {pemain} paling menarik perhatianku. Nama lain yang layak dibicarakan ada di bawah.' },
      { when: 'found', title: 'Daftar pendek untuk {cari}', body: 'Aku kembali dengan beberapa nama. Kalau hanya boleh memilih satu, aku memilih {pemain}. Penilaian lengkap butuh pantauan khusus untuk masing-masing.' },
      { when: 'found', title: '{pemain} menonjol di antara yang lain', body: 'Untuk pencarian {cari}, {pemain} paling sering membuatku menonton ulang. Aku menyarankan memantaunya lebih lama sebelum mengambil keputusan.' },
      { when: '!found', title: 'Belum ada nama untuk {cari}', body: 'Aku sudah berkeliling, tetapi belum menemukan pemain yang cocok dengan permintaanmu. Mungkin kriterianya perlu dilonggarkan.' }
    ]
  },
  trial_report: {
    sender: 'assistant',
    lines: [
      { when: 'good', title: '{pemain} meyakinkan di latihan', body: '{pemain} menyatu dengan cepat dan beberapa kali membuat pemain lain menoleh. Angkanya bagus, dan kesan kami sama. Kalau kamu tertarik, jangan terlalu lama.' },
      { when: 'good', title: 'Hasil uji coba {pemain}', body: 'Aku tidak berharap banyak ketika {pemain} datang. Sekarang aku berharap dia tinggal. Datanya sudah masuk ke Data Hub.' },
      { when: 'bad', title: '{pemain} belum cukup', body: '{pemain} berlatih dengan sopan dan tekun, tetapi permainannya tidak menolong siapa pun. Nama besarnya mungkin dari masa yang sudah lewat.' },
      { when: 'bad', title: 'Uji coba {pemain} selesai', body: 'Beberapa kali {pemain} terlihat menjanjikan, lalu hilang di game berikutnya. Aku tidak akan menyarankannya, kecuali kita benar-benar butuh orang.' },
      { title: 'Uji coba {pemain} selesai', body: '{pemain} menjalani semua sesi tanpa masalah. Tidak menonjol, tidak juga mengecewakan. Angkanya ada di Data Hub kalau kamu ingin membandingkannya.' },
      { title: 'Catatan tentang {pemain}', body: 'Sekarang kita punya data tentang {pemain}. Dia pemain yang bisa mengisi tempat, dan harganya tidak ada. Keputusannya kuserahkan kepadamu.' }
    ]
  },
  trial_lost: {
    sender: 'assistant',
    lines: [{ title: '{pemain} tidak datang lagi', body: 'Uji coba {pemain} berhenti di tengah jalan. {klub} lebih cepat menyodorkan kontrak.' }]
  },
  shortlist_news: {
    sender: 'scout',
    lines: [
      { when: 'what=LISTED', title: '{pemain} dijual klubnya', body: 'Kabar tentang pemain di daftar incaran kita: {pemain} masuk daftar jual. Klub lain juga pasti sudah mendengarnya.' },
      { when: 'what=FREE', title: '{pemain} tidak punya klub', body: '{pemain} dari daftar incaran kita sekarang bebas dikontrak. Kesempatan seperti ini biasanya tidak bertahan lama.' },
      { when: 'what=MOVED', title: '{pemain} pindah klub', body: 'Kita terlambat, setidaknya untuk sekarang. {pemain} dari daftar incaran kita bergabung dengan {klub}.' },
      { when: 'what=EXPIRING', title: 'Kontrak {pemain} hampir habis', body: 'Kontrak {pemain} masuk musim terakhir. Klubnya punya alasan untuk mendengarkan tawaran, dan dia sendiri mulai memikirkan langkah berikutnya.' }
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
      { title: 'Kontrak yang akan habis', body: 'Kontrak para pemain di bawah ini tinggal satu musim. Belum mendesak, tetapi memperpanjangnya sekarang lebih murah daripada menunggu klub lain datang.' },
      { when: 'free', title: 'Kontrak yang sudah habis', body: 'Ada kontrak yang sudah berakhir. Pemain itu masih milik kita sampai bursa ditutup. Setelah itu dia pergi, dan klub tidak menerima apa pun.' }
    ]
  },
  free_approach: {
    sender: 'finance',
    lines: [
      { title: '{klub} sudah menghubungi {pemain}', body: 'Kontrak {pemain} sudah habis, jadi {klub} tidak perlu meminta izin kita. Agennya mengaku tertarik. Dia masih mau mendengar tawaran kita, tetapi sekarang dia punya pembanding.' },
      { title: '{pemain} punya pilihan lain', body: 'Aku mendapat kabar bahwa {klub} mengajak {pemain} makan malam. Kita tidak akan menerima apa pun bila dia pergi. Sebaiknya kontrak barunya dibicarakan pekan ini.' }
    ]
  },
  contract_ended: {
    sender: 'player',
    lines: [
      { title: 'Saatnya berpisah', body: 'Kontrakku sudah selesai, dan kita tidak menemukan kesepakatan. Terima kasih untuk semuanya, Coach. Aku mengosongkan loker pagi ini.' },
      { when: 'joined', title: 'Aku melanjutkan karier di {klub}', body: 'Kontrakku di sini sudah selesai, jadi aku menerima ajakan {klub}. Tidak ada yang perlu disesali. Sampai bertemu di pertandingan.' },
      { when: 'hurt', title: 'Tidak ada yang meneleponku', body: 'Aku menunggu tawaran kontrak sampai malam terakhir, dan tidak ada satu pun yang datang. Aku ingin bertahan, Coach. Sekarang aku tahu keinginan itu hanya milikku.' },
      { when: 'hurt', title: 'Aku berharap mendengar sesuatu', body: 'Bila klub tidak membutuhkanku lagi, aku bisa menerimanya. Yang sulit kuterima adalah mengetahuinya dari kalender. Aku pergi dengan perasaan yang belum selesai.' },
      { when: 'trait=PROFESSIONAL', title: 'Kontrak selesai', body: 'Kontrakku berakhir dan tugasku di sini selesai. Aku sudah berpamitan kepada staf dan rekan setim. Semoga tim ini mendapat musim yang baik.' }
    ]
  },
  assistant_report: {
    sender: 'assistant',
    lines: [
      { title: 'Yang kuselesaikan hari ini', body: 'Sesuai permintaan Coach, aku mengurus beberapa hal tanpa mengganggu. Ini daftarnya.' },
      { title: 'Laporan singkat', body: 'Beberapa urusan berakhir hari ini, jadi aku mengambil keputusan atas nama Coach. Bila ada yang ingin Coach pegang lagi, ubah saja pembagian tugasnya.' },
      { when: 'again>=2', title: 'Catatan dari meja sebelah', body: 'Seperti biasa, aku membereskan yang jatuh tempo hari ini. Rinciannya di bawah.' }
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
      { title: '{klub} menginginkan {pemain}', body: 'Tawaran resmi untuk {pemain} masuk pagi ini. {klub} terdengar serius. Rinciannya ada di bawah surat ini, dan Coach bisa langsung menjawabnya dari sini.' },
      { title: 'Tawaran untuk {pemain}', body: '{klub} menghubungi kami soal {pemain}. Angkanya layak dipertimbangkan. Sebelum memutuskan, mungkin ada baiknya menanyakan pendapat pemainnya lebih dulu.' },
      { when: 'mainstay', title: '{klub} mengincar pemain kunci', body: '{klub} menawar {pemain}. Aku tahu jawabannya mungkin tidak. Tetap saja, tawaran sebesar ini harus Coach lihat sendiri.' },
      { when: 'listed', title: 'Ada peminat untuk {pemain}', body: '{pemain} sudah kita tawarkan, dan {klub} yang pertama kali menelepon dengan angka yang masuk akal. Mereka tahu kita ingin menjual, jadi jangan heran bila harganya agak ditekan.' },
      { when: 'back', title: '{klub} kembali untuk {pemain}', body: '{klub} belum menyerah. Setelah ditolak, mereka kembali dengan tawaran yang lebih besar untuk {pemain}. Menurutku mereka tidak akan datang untuk ketiga kalinya.' },
      { when: 'second', title: 'Dua klub menginginkan {pemain}', body: '{klub} mengirim tawaran untuk {pemain}, dan {saingan} juga sudah bertanya soal harganya. Kita bisa meminta keduanya memberi penawaran terbaik.' }
    ]
  },
  bid_agreed: {
    sender: 'finance',
    lines: [
      { title: '{klub} setuju dengan permintaan kita', body: '{klub} menerima semua syarat untuk {pemain}. Tinggal persetujuan akhir dari Coach. Setelah itu tidak ada jalan mundur.' },
      { title: 'Syarat untuk {pemain} diterima', body: 'Aku sempat mengira mereka akan menolak. Ternyata {klub} menyanggupi semuanya. Dokumen penjualan {pemain} sudah siap ditandatangani.' }
    ]
  },
  bid_raised: {
    sender: 'finance',
    lines: [
      { title: '{klub} menaikkan tawaran', body: '{klub} bergerak, tetapi belum sampai ke angka yang kita minta untuk {pemain}. Masih ada ruang untuk satu kali tawar lagi.' },
      { when: 'last', title: 'Tawaran terakhir {klub}', body: 'Direktur {klub} terdengar lelah di telepon tadi. Ini batas mereka untuk {pemain}. Kita terima, atau pembicaraannya selesai.' }
    ]
  },
  bid_withdrawn: {
    sender: 'finance',
    lines: [
      { title: '{klub} mundur', body: 'Permintaan kita untuk {pemain} terlalu tinggi bagi {klub}. Mereka menutup pembicaraan dengan sopan dan mulai mencari pemain lain.' },
      { title: 'Tidak ada kesepakatan soal {pemain}', body: '{klub} menghitung ulang dan memilih mundur. {pemain} tetap di sini, dan kursinya di ruang latihan tidak ke mana-mana.' }
    ]
  },
  bid_expired: {
    sender: 'finance',
    lines: [
      { title: 'Tawaran {klub} sudah lewat', body: '{klub} menunggu jawaban soal {pemain} sampai batas waktunya, lalu menarik tawaran itu. Mereka tidak marah, hanya kecewa tidak mendapat kabar.' }
    ]
  },
  sale_done: {
    sender: 'finance',
    lines: [
      { title: '{pemain} pindah ke {klub}', body: 'Semua dokumen {pemain} sudah dikirim ke {klub}. Dia mengosongkan lokernya sore ini dan berpamitan kepada staf satu per satu.' },
      { title: 'Penjualan {pemain} selesai', body: '{klub} sudah mengirim pembayaran pertama untuk {pemain}. Jadwal sisanya, bila ada, bisa dilihat di menu Keuangan.' }
    ]
  },
  player_refuses_move: {
    sender: 'player',
    lines: [
      { title: 'Aku tidak ingin pindah', body: 'Coach, aku tahu klub sudah setuju dengan {klub}. Tetapi aku tidak mau pergi ke sana. Tempatku di sini, dan aku ingin membuktikannya.' },
      { title: 'Soal {klub}', body: 'Aku sudah berbicara dengan keluargaku. Jawabannya tidak. Aku menghargai minat {klub}, tetapi aku belum selesai dengan tim ini.' }
    ]
  },
  club_accept: {
    sender: 'finance',
    lines: [
      { title: '{klub} menerima tawaran kita', body: 'Kesepakatan dengan {klub} sudah tercapai. Sekarang kita boleh berbicara langsung dengan {pemain} soal kontraknya.' },
      { title: 'Lampu hijau untuk {pemain}', body: '{klub} setuju melepas {pemain}. Bagian yang sulit belum tentu selesai, karena dia juga harus mau datang.' },
      { when: 'rival', title: '{klub} setuju, tetapi ada saingan', body: '{klub} menerima tawaran kita untuk {pemain}. Masalahnya, {saingan} juga sudah menghubungi agennya. Tawaran kontrak pertama kita sebaiknya langsung yang terbaik.' }
    ]
  },
  club_counter: {
    sender: 'finance',
    lines: [
      { title: '{klub} meminta lebih', body: '{klub} mau berbicara soal {pemain}, tetapi nilai paketnya belum cukup. Mereka mengirim syarat balasan yang bisa kita terima atau tawar lagi.' },
      { when: 'upfront', title: '{klub} ingin uang di muka', body: 'Angkanya sebenarnya sudah dekat. Yang membuat {klub} ragu adalah cicilannya. Mereka ingin bagian yang lebih besar dibayar pada hari {pemain} pindah.' },
      { when: 'addons', title: '{klub} tidak percaya pada janji', body: '{klub} menganggap terlalu banyak bagian tawaran kita yang bergantung pada bonus. Mereka lebih memilih uang yang pasti untuk {pemain}.' },
      { when: 'low', title: '{klub} tersinggung', body: 'Aku mendapat telepon yang tidak menyenangkan. {klub} menganggap tawaran kita untuk {pemain} tidak serius, dan harganya justru naik.' },
      { when: 'last', title: 'Jawaban terakhir {klub}', body: '{klub} mengirim syarat untuk {pemain} dan menegaskan ini yang terakhir. Bila kita menawar lagi di bawah angka itu, mereka akan menutup telepon.' }
    ]
  },
  club_reject: {
    sender: 'finance',
    lines: [
      { title: '{klub} menutup pembicaraan', body: 'Kita sudah mencoba beberapa kali, dan {klub} tidak mau melanjutkan soal {pemain}. Beri mereka waktu sebelum menelepon lagi.' },
      { when: 'lowball', title: '{klub} menutup telepon', body: 'Tawaran kita untuk {pemain} terlalu jauh dari harga {klub}. Mereka berhenti menjawab. Lain kali kita perlu memulai dari angka yang lebih masuk akal.' }
    ]
  },
  player_counter: {
    sender: 'finance',
    lines: [
      { title: '{pemain} belum setuju', body: 'Agen {pemain} membaca tawaran kontrak kita dua kali, lalu menggeleng. Dia terbuka untuk bicara lagi bila gajinya lebih baik.' },
      { when: 'role', title: '{pemain} ingin kepastian bermain', body: 'Bagi {pemain} ini bukan hanya soal uang. Dia ingin tahu apakah akan bermain sejak awal. Peran yang kita tawarkan terlalu kecil baginya.' },
      { when: 'last', title: '{pemain} mulai kehilangan minat', body: 'Agen {pemain} memberi tanda bahwa kesabarannya hampir habis. Tawaran berikutnya harus benar, karena sepertinya tidak ada lagi setelah itu.' }
    ]
  },
  player_no: {
    sender: 'finance',
    lines: [
      { title: '{pemain} memilih tidak bergabung', body: '{pemain} berterima kasih atas minat kita dan mengakhiri pembicaraan. Syarat kontraknya tidak pernah sampai ke titik yang dia inginkan.' }
    ]
  },
  rival_won: {
    sender: 'finance',
    lines: [
      { title: '{pemain} memilih {saingan}', body: 'Kita kalah cepat dan kalah tawaran. {pemain} menandatangani kontrak dengan {saingan} pagi ini. Agennya menitip salam.' },
      { title: 'Kita kehilangan {pemain}', body: '{pemain} membandingkan kedua kontrak semalaman dan memilih {saingan}. Uang yang kita siapkan masih utuh, jadi mari lihat nama berikutnya di daftar.' }
    ]
  },
  signing_blocked: {
    sender: 'finance',
    lines: [
      { title: '{pemain} belum bisa didaftarkan', body: 'Semua pihak sudah setuju soal {pemain}, tetapi pendaftarannya terhenti. Alasannya ada di bawah. Selesaikan itu lebih dulu, lalu ajukan lagi.' }
    ]
  },
  talks_lapsed: {
    sender: 'finance',
    lines: [
      { title: 'Pembicaraan soal {pemain} berakhir', body: 'Terlalu lama tidak ada kabar soal {pemain}, jadi pembicaraan dengan {klub} dianggap selesai. Kita bisa memulai lagi dari awal bila masih berminat.' }
    ]
  },
  loan_done: {
    sender: 'finance',
    lines: [
      { title: '{pemain} datang sebagai pinjaman', body: '{klub} setuju meminjamkan {pemain} selama semusim. Dia sudah meminta jadwal scrim pertamanya.' },
      { when: 'option', title: '{pemain} dipinjam dengan opsi beli', body: '{pemain} datang dari {klub} untuk semusim. Bila cocok, kita boleh membelinya dengan harga yang sudah disepakati.' }
    ]
  },
  loan_counter: {
    sender: 'finance',
    lines: [
      { title: '{klub} menawar syarat pinjaman', body: '{klub} tidak keberatan meminjamkan {pemain}, tetapi syaratnya masih terlalu ringan bagi mereka. Biaya atau porsi gajinya perlu ditambah.' }
    ]
  },
  loan_end: {
    sender: 'finance',
    lines: [
      { title: 'Masa pinjaman {pemain} habis', body: '{pemain} seharusnya kembali ke {klub}. Tidak ada opsi beli di kontraknya, jadi kita hanya bisa mengucapkan terima kasih.' },
      { when: 'option', title: 'Keputusan soal {pemain}', body: 'Masa pinjaman {pemain} dari {klub} sudah selesai. Kita masih punya hak untuk membelinya. Tanpa keputusan, dia pulang saat bursa ditutup.' }
    ]
  },
  window_open: {
    sender: 'finance',
    lines: [
      { title: 'Bursa transfer dibuka', body: 'Mulai hari ini pemain boleh berpindah klub. Calon pemain bisa dicari lewat menu Scouting, dan setiap tawaran yang masuk akan kukirim ke kotak masuk ini.' },
      { when: 'first', title: 'Pekan terakhir bursa', body: 'Coach datang di ujung bursa transfer. Skuad sudah hampir lengkap, tetapi masih ada waktu untuk satu atau dua perubahan lewat menu Scouting.' },
      { when: 'banned', title: 'Bursa dibuka tanpa kita', body: 'Bursa transfer dibuka, tetapi liga melarang kita mendaftarkan pemain baru karena tagihan yang belum lunas. Kita hanya boleh menjual atau memakai pemain akademi.' }
    ]
  },
  window_last: {
    sender: 'finance',
    lines: [
      { title: 'Hari terakhir bursa', body: 'Malam ini roster dikunci. Klub lain akan menjawab tawaran pada hari yang sama, jadi masih ada kesempatan bila Coach bergerak cepat.' },
      { when: 'talks', title: 'Hari terakhir, masih ada yang menggantung', body: 'Malam ini roster dikunci dan masih ada pembicaraan yang belum selesai. Yang tidak ditandatangani hari ini harus menunggu bursa berikutnya.' }
    ]
  },
  window_talks_lost: {
    sender: 'finance',
    lines: [
      { title: 'Waktu habis untuk {pemain}', body: 'Bursa ditutup sebelum pembicaraan soal {pemain} selesai. Kita bisa mencobanya lagi pada bursa berikutnya.' },
      { when: 'many', title: 'Beberapa pembicaraan tidak selesai', body: 'Bursa sudah ditutup dan tidak semua urusan kita rampung. Daftarnya ada di bawah.' }
    ]
  },
  instalment_soon: {
    sender: 'finance',
    lines: [
      { title: 'Kas tidak cukup untuk cicilan {pemain}', body: 'Pekan depan cicilan {pemain} untuk {klub} jatuh tempo, dan kas kita belum cukup. Menjual pemain adalah jalan tercepat bila Coach ingin menghindari denda.' }
    ]
  },
  instalment_late: {
    sender: 'finance',
    lines: [
      { title: 'Cicilan {pemain} tertunggak', body: 'Hari ini cicilan {pemain} jatuh tempo dan kita tidak bisa membayarnya. {klub} masih sabar, tetapi liga sudah mencatatnya.' }
    ]
  },
  instalment_fine: {
    sender: 'finance',
    lines: [
      { title: 'Denda karena cicilan {pemain}', body: '{klub} melapor ke liga soal cicilan {pemain}. Dendanya sudah ditambahkan ke tagihan kita. Bila ini berlanjut, kita bisa dilarang merekrut pemain.' }
    ]
  },
  instalment_ban: {
    sender: 'league',
    lines: [
      { title: 'Larangan merekrut pemain', body: 'Tagihan transfer {pemain} kepada {klub} belum juga dilunasi. Liga memutuskan klub tidak boleh mendaftarkan pemain baru pada bursa yang disebutkan di bawah.' }
    ]
  },
  addon_out: {
    sender: 'finance',
    lines: [
      { title: 'Bonus untuk {klub}', body: 'Syarat bonus dalam transfer {pemain} terpenuhi musim ini. Artinya dia memberi yang kita harapkan, dan sekarang {klub} menerima bagiannya.' },
      { when: 'many', title: 'Beberapa bonus transfer jatuh tempo', body: 'Beberapa syarat bonus dari transfer lama terpenuhi musim ini. Pembayarannya sudah kujadwalkan, dan rinciannya ada di bawah.' }
    ]
  },
  addon_in: {
    sender: 'finance',
    lines: [
      { title: 'Bonus dari penjualan {pemain}', body: '{pemain} menjalani musim yang baik bersama {klub}, dan kita ikut merasakannya. Bonus dari penjualannya akan masuk dalam beberapa hari.' },
      { when: 'many', title: 'Bonus dari penjualan lama', body: 'Beberapa pemain yang pernah kita jual memenuhi syarat bonusnya. Uangnya masuk dalam beberapa hari.' }
    ]
  },
  sellon_in: {
    sender: 'finance',
    lines: [
      { title: 'Bagian kita dari {pemain}', body: '{pemain} baru saja dijual lagi oleh klub barunya. Klausul yang kita minta dulu ternyata berguna, dan bagian kita sudah masuk ke kas.' }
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

/** What one of our players says when asked about a bid from another club. */
export const MOVE_VIEWS: Record<'WANTS' | 'OPEN' | 'STAY' | 'REFUSES', string[]> = {
  WANTS: [
    'Jujur saja, aku ingin pergi ke {klub}. Kesempatan seperti ini belum tentu datang dua kali.',
    'Aku sudah memikirkannya sejak semalam. Bila Coach mengizinkan, aku ingin mencoba bersama {klub}.',
    'Aku menghormati tim ini, tetapi aku merasa sudah waktunya. {klub} adalah langkah yang aku tunggu.'
  ],
  OPEN: [
    'Aku tidak mencari jalan keluar, tetapi aku juga tidak menutup pintu untuk {klub}. Aku ikut keputusan Coach.',
    'Aku nyaman di sini. Bila klub merasa penjualan ini baik untuk semua, aku bisa menerimanya.',
    'Aku belum punya jawaban pasti soal {klub}. Yang penting bagiku adalah tetap bermain.'
  ],
  STAY: [
    'Aku lebih suka bertahan. Bila klub tetap menjualku ke {klub}, aku akan pergi, tetapi dengan berat hati.',
    'Coach, aku baru merasa menjadi bagian dari tim ini. Tolong jangan terima tawaran {klub} kecuali memang terpaksa.',
    'Rekan satu timku ada di sini. Aku harap Coach menolaknya.'
  ],
  REFUSES: [
    'Aku tidak akan pindah ke {klub}. Bila tawarannya diterima, jawabanku tetap tidak.',
    'Tim ini rumahku. Coach boleh menyetujui harganya, tetapi aku tidak akan menandatangani apa pun.'
  ]
};
