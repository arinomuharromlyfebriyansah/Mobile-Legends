/**
 * Daily training notes, written by the assistant coach (Indonesian, standard register).
 * Format: 'conditions :: text'. Slots: {pemain} {lelah} {tajam} {muda} {fokus} {lawan}.
 * `sess` is the session the note is about. Notes describe the mood and work of the day; they must
 * not claim an effect or a result that the game does not calculate.
 */
export const TRAINING_NOTES: string[] = [
  // Scrim
  'sess=SCRIM :: Scrim hari ini ramai. {pemain} paling banyak bicara, dan yang lain mulai mengikuti.',
  'sess=SCRIM :: Kami sengaja memulai setiap scrim dari posisi tertinggal. Tidak ada yang mengeluh, setidaknya tidak keras-keras.',
  'sess=SCRIM :: Kami sempat menghentikan scrim untuk membahas satu rotasi. Setelah itu semuanya berjalan sendiri.',
  'sess=SCRIM :: Lawan scrim meminta satu game tambahan. Anak-anak menerimanya tanpa menoleh ke arahku.',
  'sess=SCRIM lossStreak>=2 :: Scrim berjalan lebih sunyi dari biasanya. Hasil belakangan ini masih menempel di kepala mereka.',
  'sess=SCRIM winStreak>=3 :: Mereka datang ke scrim sambil tertawa. Aku menaikkan tingkat kesulitannya supaya tidak ada yang terlena.',
  'sess=SCRIM nextSoon :: Beberapa game scrim kami mainkan dengan meniru gaya {lawan}. Awalnya kacau, tetapi itu memang tujuannya.',
  'sess=SCRIM teamTired :: Di game terakhir reaksi mereka melambat. Aku menghentikan scrim lebih awal.',
  // Mekanik
  'sess=MECH :: Latihan mekanik hari ini soal ketepatan, bukan kecepatan. {tajam} yang paling cepat menangkap maksudnya.',
  'sess=MECH :: Satu gerakan diulang sampai membosankan. Setelah itu baru terlihat siapa yang sabar.',
  'sess=MECH :: {pemain} meminta sesi tambahan setelah yang lain selesai. Aku memberinya sebentar saja.',
  'sess=MECH :: Mereka berlatih satu lawan satu bergantian. Yang kalah membereskan kabel.',
  'sess=MECH hasYoung :: {muda} menempel terus di belakang pemain senior dan meniru setiap gerakannya. Aku membiarkannya.',
  'sess=MECH formLow :: Kami kembali ke dasar. Kadang jalan keluar dari permainan buruk memang sesederhana itu.',
  // Rotasi awal
  'sess=EARLY :: Seluruh sesi hanya membahas tiga menit pertama. Kedengarannya sepele sampai mereka mencobanya.',
  'sess=EARLY :: {pemain} menyarankan jalur rotasi yang lebih pendek. Kami mencobanya, dan usul itu masuk catatan.',
  'sess=EARLY :: Kami menggambar jalur jungle di papan sampai tidak ada ruang kosong lagi.',
  'sess=EARLY :: Latihan membuka game berjalan rapi. Yang masih kurang adalah siapa yang memberi aba-aba.',
  'sess=EARLY nextSoon :: Kami membahas cara {lawan} membuka game, lalu menyiapkan dua jawaban.',
  // Makro
  'sess=MIDLATE :: Kami berlatih menahan diri saat unggul. Itu ternyata lebih sulit daripada menyerang.',
  'sess=MIDLATE :: Papan strategi penuh panah. {pemain} yang akhirnya merapikannya menjadi satu rencana.',
  'sess=MIDLATE :: Sesi makro berakhir dengan perdebatan soal kapan harus mundur. Perdebatan yang sehat.',
  'sess=MIDLATE :: Setiap orang bergantian memimpin panggilan. Beberapa suara yang biasanya diam mulai terdengar.',
  'sess=MIDLATE lossStreak>=2 :: Kami memutar ulang fase akhir dari kekalahan terakhir. Tidak nyaman, tetapi perlu.',
  // Objektif
  'sess=OBJECTIVE :: Hari ini semuanya tentang Lord. Kapan mulai, kapan berhenti, dan siapa yang memutuskan.',
  'sess=OBJECTIVE :: Kami melatih datang lebih dulu ke Turtle. Bukan soal cepat, tetapi soal berangkat bersama.',
  'sess=OBJECTIVE :: {pemain} terus mengingatkan yang lain soal penglihatan di sungai. Aku tidak perlu berkata apa-apa.',
  'sess=OBJECTIVE :: Latihan adu Retribution selalu berakhir dengan teriakan. Hari ini pun begitu.',
  'sess=OBJECTIVE bigNext :: Melawan {lawan}, satu Lord bisa mengubah segalanya. Karena itu sesi ini kami perpanjang.',
  // Hero pool
  'sess=HEROPOOL :: Setiap pemain memakai hero yang biasanya dihindari. Banyak tawa, dan beberapa kejutan.',
  'sess=HEROPOOL :: {pemain} mulai nyaman dengan pilihan barunya. Belum untuk panggung, tetapi arahnya benar.',
  'sess=HEROPOOL :: Kami menyusun daftar hero cadangan kalau pilihan utama kena ban. Daftarnya bertambah panjang.',
  'sess=HEROPOOL :: Hero baru membuat semua orang bermain lebih hati-hati. Itu saja sudah berguna.',
  // VOD
  'sess=VOD :: Ruang rekaman gelap dan sunyi. Hanya terdengar suara pensil dan tombol jeda.',
  'sess=VOD :: Kami menonton rekaman tanpa suara dan meminta {pemain} yang menjelaskan. Hasilnya lebih jujur.',
  'sess=VOD hasNext :: Rekaman {lawan} kami bedah sampai habis. Mereka punya satu kebiasaan yang terlalu sering diulang.',
  'sess=VOD hasNext :: Setiap pemain mendapat satu klip lawan langsungnya di {lawan}. Besok mereka harus menjelaskannya kepadaku.',
  'sess=VOD lossStreak>=1 :: Kami menonton ulang kekalahan terakhir. Tidak ada yang mencari kambing hitam, dan itu melegakan.',
  'sess=VOD teamTired :: Hari yang ringan di ruang rekaman. {lelah} hampir tertidur, dan aku pura-pura tidak melihat.',
  // Kebersamaan
  'sess=TEAMBOND :: Tidak ada game hari ini. Kami memasak bersama, dan dapurnya belum pulih.',
  'sess=TEAMBOND :: Kami makan malam di luar. Kali ini tidak ada yang membahas draft.',
  'sess=TEAMBOND :: Permainan papan berubah serius dengan cepat. {pemain} menuntut pertandingan ulang.',
  'sess=TEAMBOND :: Kami berjalan sore bersama staf. Beberapa pemain ternyata lebih banyak bicara di luar ruangan.',
  'sess=TEAMBOND lossStreak>=2 :: Aku menyimpan papan strategi hari ini. Mereka perlu ingat bahwa mereka saling menyukai.',
  'sess=TEAMBOND hasYoung :: {muda} akhirnya ikut mengejek pemain senior. Berarti dia sudah merasa di rumah.',
  // Istirahat
  'sess=REST :: Hari libur. Ruang latihan dikunci, dan kuncinya ada padaku.',
  'sess=REST :: Tidak ada latihan. {lelah} yang paling membutuhkannya.',
  'sess=REST :: Kebanyakan dari mereka tidur sampai siang. Biarkan saja, itu juga bagian dari pekerjaan.',
  'sess=REST :: Hari tenang. {pemain} tetap datang untuk mengambil barang, lalu kusuruh pulang.',
  'sess=REST teamTired :: Fisioterapis meminta hari ini kosong, dan aku tidak membantah. Mereka memang butuh berhenti.',
  'sess=REST nextTomorrow :: Sehari sebelum laga, aku hanya meminta mereka tidur lebih awal. Tidak lebih.',
  // Konteks
  'nextTomorrow :: Besok laga. Semua sudah tahu tugasnya, dan aku tidak ingin menambah apa pun lagi.',
  'nextTomorrow bigNext :: Besok {lawan}. Hari ini tidak ada yang menyebut namanya, tetapi semua orang memikirkannya.',
  'camp :: Pramusim selalu berisik. Semua orang merasa ini akan menjadi musim mereka.',
  'camp :: Kami masih mencari kebiasaan bersama. Hal kecil dulu, seperti siapa yang bicara lebih dulu.',
  'camp :: {pemain} datang ke pemusatan latihan dalam kondisi baik. Terlihat dari cara dia menyelesaikan sesi.',
  'hasFocus !restDay :: {fokus} menjalani program tambahannya sendirian di pojok ruangan. Tidak perlu diingatkan.',
  'hasFocus !restDay :: Program khusus {fokus} berjalan sesuai jadwal. Dia sendiri yang meminta catatannya dibacakan.',
  'hardDay teamTired :: Dua sesi berat pada hari yang sama. Aku menyarankan besok lebih ringan.',
  'hardDay :: Dua sesi berat dalam sehari. Mereka menyelesaikannya, tetapi makan malam berlangsung tanpa suara.',
  'benchSore :: {cadangan} berlatih seperti biasa, tetapi tidak lagi bercanda. Mungkin Coach perlu mengajaknya bicara.',
  'benchSore :: Aku memperhatikan {cadangan}. Dia datang paling awal, dan tetap tidak bertanya kapan akan bermain.'
];
