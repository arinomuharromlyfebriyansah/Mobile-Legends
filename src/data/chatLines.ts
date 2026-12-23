import type { ChatOutcome, ChatTone, ChatTopic, PersonalityTrait } from '../types';

/**
 * Player chat text data (no HTML). Placeholders: {coach} = manager short name, {name} = player IGN.
 */
export type ChatGroup = 'PRAISE' | 'CRIT' | 'MOTIVATE' | 'REASSURE';
export interface Line {
  id: string;
  en: string;
}

export const TOPIC_GROUP: Record<ChatTopic, ChatGroup> = {
  PRAISE: 'PRAISE',
  CRIT_PERF: 'CRIT',
  CRIT_ATTITUDE: 'CRIT',
  TRAINING: 'CRIT',
  MOTIVATE: 'MOTIVATE',
  REASSURE: 'REASSURE'
};

export const PERSONALITY_INFO: Record<PersonalityTrait, { id: string; en: string; descId: string; descEn: string }> = {
  PROFESSIONAL: { id: 'Profesional', en: 'Professional', descId: 'Terima kritik dengan dewasa, tidak gampang terbuai pujian.', descEn: 'Takes criticism maturely, not swayed by praise.' },
  TEMPERAMENTAL: { id: 'Temperamental', en: 'Temperamental', descId: 'Emosinya meledak-ledak. Kritik keras bisa jadi bumerang.', descEn: 'Short fuse. Harsh criticism can backfire.' },
  AMBITIOUS: { id: 'Ambisius', en: 'Ambitious', descId: 'Lapar trofi. Termotivasi tantangan, benci dicadangkan.', descEn: 'Hungry for trophies. Loves a challenge, hates the bench.' },
  SENSITIVE: { id: 'Sensitif', en: 'Sensitive', descId: 'Mudah down. Butuh pendekatan tenang dan suportif.', descEn: 'Gets down easily. Needs a calm, supportive approach.' },
  ARROGANT: { id: 'Arogan', en: 'Arrogant', descId: 'Ego tinggi. Pujian bikin terlena, kritik sering ditepis.', descEn: 'Big ego. Praise makes him complacent, criticism gets brushed off.' },
  LEADER: { id: 'Pemimpin', en: 'Leader', descId: 'Bertanggung jawab, motivasinya menular ke satu tim.', descEn: 'Takes responsibility; his drive spreads through the team.' },
  EASYGOING: { id: 'Santai', en: 'Easygoing', descId: 'Kalem dan cuek. Kadang perlu didorong lebih tegas.', descEn: 'Laid-back and chill. Sometimes needs a firmer push.' },
  LOYAL: { id: 'Loyal', en: 'Loyal', descId: 'Percaya penuh pada pelatih dan klub.', descEn: 'Fully trusts the coach and the club.' }
};

export const TOPIC_INFO: Record<ChatTopic, { id: string; en: string }> = {
  PRAISE: { id: 'Puji Performa', en: 'Praise Form' },
  CRIT_PERF: { id: 'Kritik Performa', en: 'Criticise Form' },
  CRIT_ATTITUDE: { id: 'Kritik Sikap', en: 'Criticise Attitude' },
  TRAINING: { id: 'Tuntut Fokus Latihan', en: 'Demand Training Focus' },
  MOTIVATE: { id: 'Beri Motivasi', en: 'Motivate' },
  REASSURE: { id: 'Bahas Peran & Jam Main', en: 'Discuss Role & Minutes' }
};

export const TONE_INFO: Record<ChatTone, { id: string; en: string }> = {
  CALM: { id: 'Tenang', en: 'Calm' },
  FIRM: { id: 'Tegas', en: 'Firm' },
  HARSH: { id: 'Keras', en: 'Harsh' }
};

/** Default manager line when the user leaves the text box empty. */
export const MANAGER_LINES: Record<ChatTopic, Record<ChatTone, Line>> = {
  PRAISE: {
    CALM: { id: '{name}, performamu belakangan ini bagus banget. Pertahankan ya.', en: '{name}, your recent form has been really good. Keep it up.' },
    FIRM: { id: '{name}, kamu main solid. Itu standar yang saya mau tiap match.', en: '{name}, you played solid. That is the standard I want every match.' },
    HARSH: { id: 'Akhirnya kamu main kayak pro, {name}. Jangan cuma sekali doang.', en: 'Finally you played like a pro, {name}. Do not make it a one-off.' }
  },
  CRIT_PERF: {
    CALM: { id: '{name}, ada beberapa keputusan di match kemarin yang perlu kita evaluasi bareng.', en: '{name}, a few decisions last match need a review together.' },
    FIRM: { id: '{name}, performamu di bawah standar. Saya butuh lebih dari ini.', en: '{name}, your form is below standard. I need more than this.' },
    HARSH: { id: 'Main kamu kemarin berantakan, {name}. Kalau begini terus, siap-siap duduk di bangku cadangan.', en: 'You were a mess last match, {name}. Keep this up and you will be on the bench.' }
  },
  CRIT_ATTITUDE: {
    CALM: { id: '{name}, saya perhatikan sikapmu di scrim agak kurang. Ada masalah?', en: '{name}, I noticed your attitude in scrims slipping. Something wrong?' },
    FIRM: { id: '{name}, telat scrim dan main sendiri itu tidak bisa diterima di tim ini.', en: '{name}, being late to scrims and playing solo is unacceptable here.' },
    HARSH: { id: 'Sikapmu merusak tim, {name}. Saya tidak butuh pemain yang merasa paling hebat.', en: 'Your attitude is hurting the team, {name}. I do not need players who think they are bigger than the team.' }
  },
  TRAINING: {
    CALM: { id: '{name}, minggu ini tolong fokus latihan mekanik dan hero pool ya.', en: '{name}, please focus on mechanics and hero pool this week.' },
    FIRM: { id: '{name}, saya mau lihat jam latihanmu naik minggu ini. Tidak ada alasan.', en: '{name}, I want your training hours up this week. No excuses.' },
    HARSH: { id: 'Kurangi push rank dan streaming, {name}. Latihan atau keluar dari starting lineup.', en: 'Less ranked grinding and streaming, {name}. Train properly or lose your starting spot.' }
  },
  MOTIVATE: {
    CALM: { id: '{name}, saya percaya sama kamu. Match berikutnya kamu kuncinya.', en: '{name}, I believe in you. You are the key for the next match.' },
    FIRM: { id: '{name}, ini momen kamu. Tunjukkan kenapa kamu layak di MPL.', en: '{name}, this is your moment. Show why you belong in MPL.' },
    HARSH: { id: 'Bangun, {name}! Fans nonton, lawan meremehkan kita. Buktikan mereka salah!', en: 'Wake up, {name}! Fans are watching and rivals doubt us. Prove them wrong!' }
  },
  REASSURE: {
    CALM: { id: '{name}, kamu tetap bagian penting rencana saya musim ini. Jam mainmu akan datang.', en: '{name}, you are still an important part of my plans. Your minutes will come.' },
    FIRM: { id: '{name}, posisimu harus diperjuangkan di latihan. Tunjukkan dan kamu akan main.', en: '{name}, your spot is earned in training. Show me and you will play.' },
    HARSH: { id: 'Kalau mau main, buktikan dulu, {name}. Saya yang tentukan lineup, bukan kamu.', en: 'If you want to play, prove it first, {name}. I pick the lineup, not you.' }
  }
};

type Pool = Record<ChatGroup, Record<ChatOutcome, Line[]>>;

export const RESPONSE_LINES: Record<PersonalityTrait, Pool> = {
  PROFESSIONAL: {
    PRAISE: {
      POSITIVE: [{ id: 'Makasih coach. Tapi masih banyak yang bisa saya perbaiki, kita lanjut evaluasi.', en: 'Thanks coach. Still plenty to improve though, let us keep reviewing.' }],
      NEUTRAL: [{ id: 'Siap coach, dicatat. Fokus ke match berikutnya.', en: 'Noted coach. Focus on the next match.' }],
      NEGATIVE: [{ id: 'Jujur coach, menurut saya kemarin saya main jelek. Tidak perlu dipuji.', en: 'Honestly coach, I think I played badly. No need to praise me.' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Paham coach, itu masukan yang fair. Saya tonton ulang VOD-nya malam ini.', en: 'Understood coach, that is fair. I will rewatch the VOD tonight.' }],
      NEUTRAL: [{ id: 'Oke coach. Saya coba perbaiki, tapi boleh kita bahas detailnya nanti?', en: 'Okay coach. I will work on it, but can we go through the details later?' }],
      NEGATIVE: [{ id: 'Saya terima kritiknya, coach, tapi caranya tidak perlu sekeras itu.', en: 'I accept the criticism, coach, but there was no need to be that harsh.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Siap coach. Saya sudah siapkan draft plan buat lawan berikutnya.', en: 'Ready coach. I have already prepped a draft plan for the next opponent.' }],
      NEUTRAL: [{ id: 'Siap. Kita jalankan sesuai plan saja, coach.', en: 'Got it. We just execute the plan, coach.' }],
      NEGATIVE: [{ id: 'Teriak-teriak tidak bikin kita menang, coach. Yang penting persiapan.', en: 'Shouting does not win games, coach. Preparation does.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Terima kasih sudah jelasin, coach. Saya akan buktikan di latihan.', en: 'Thanks for explaining, coach. I will prove it in training.' }],
      NEUTRAL: [{ id: 'Oke, saya mengerti situasinya. Saya tunggu kesempatan.', en: 'Okay, I understand the situation. I will wait for my chance.' }],
      NEGATIVE: [{ id: 'Saya profesional, coach, tapi saya juga butuh kepastian soal masa depan saya.', en: 'I am a professional, coach, but I also need clarity about my future.' }]
    }
  },
  TEMPERAMENTAL: {
    PRAISE: {
      POSITIVE: [{ id: 'NAH GITU DONG COACH! Match depan saya bantai semua lawan!', en: 'THAT IS WHAT I LIKE, COACH! Next match I am wrecking everyone!' }],
      NEUTRAL: [{ id: 'Hehe, iya coach. Dari kemarin juga saya udah bilang saya bisa.', en: 'Heh, yeah coach. I have been saying I can do it.' }],
      NEGATIVE: [{ id: 'Baru sekarang dipuji? Kemarin-kemarin ke mana aja, coach?', en: 'Now you praise me? Where were you before, coach?' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Oke oke, saya kesel sama diri sendiri juga. Lihat aja match depan!', en: 'Fine, fine, I am angry at myself too. Just watch next match!' }],
      NEUTRAL: [{ id: 'Hmm... iya deh coach. Tapi itu juga gara-gara rotasi tim, bukan cuma saya.', en: 'Hmm... fine coach. But that was the team rotation too, not just me.' }],
      NEGATIVE: [
        { id: 'Kok saya terus yang disalahin?! Coba lihat yang lain juga dong, coach!', en: 'Why is it always my fault?! Look at the others too, coach!' },
        { id: 'Terserah coach deh. Kalau nggak suka, cadangin aja saya!', en: 'Whatever coach. If you do not like it, just bench me!' }
      ]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'GAS COACH! Saya udah panas dari tadi, langsung tempur!', en: 'LET US GO COACH! I am fired up, send me in!' }],
      NEUTRAL: [{ id: 'Iya iya, saya siap kok.', en: 'Yeah yeah, I am ready.' }],
      NEGATIVE: [{ id: 'Nggak usah teriak-teriak ke saya, coach. Saya bukan anak kecil.', en: 'Do not yell at me, coach. I am not a kid.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Oke, saya pegang omongan coach. Tapi jangan PHP ya!', en: 'Okay, I will hold you to that, coach. Do not leave me hanging!' }],
      NEUTRAL: [{ id: 'Ya udah, saya tunggu. Tapi kesabaran saya ada batasnya.', en: 'Fine, I will wait. But my patience has limits.' }],
      NEGATIVE: [{ id: 'Omong doang! Mending saya cari tim lain yang mau mainin saya!', en: 'All talk! I would rather find a team that actually plays me!' }]
    }
  },
  AMBITIOUS: {
    PRAISE: {
      POSITIVE: [{ id: 'Makasih coach. Tapi target saya bukan cuma main bagus, saya mau gelar MPL.', en: 'Thanks coach. But my goal is not just playing well, I want the MPL title.' }],
      NEUTRAL: [{ id: 'Bagus itu baru permulaan, coach. Saya mau jadi MVP.', en: 'Good is just the start, coach. I want MVP.' }],
      NEGATIVE: [{ id: 'Pujian nggak ada artinya kalau tim kita nggak juara, coach.', en: 'Praise means nothing if we do not win titles, coach.' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Kritik yang tepat, coach. Saya mau jadi yang terbaik, jadi saya terima.', en: 'Fair criticism, coach. I want to be the best, so I take it.' }],
      NEUTRAL: [{ id: 'Saya tahu kok. Saya sendiri juga nggak puas.', en: 'I know. I am not satisfied either.' }],
      NEGATIVE: [{ id: 'Kalau tim ini nggak percaya sama saya, mungkin saya harus cari proyek yang lebih ambisius.', en: 'If this team does not trust me, maybe I need a more ambitious project.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Ini yang saya tunggu, coach! Match besar, panggung besar!', en: 'This is what I live for, coach! Big match, big stage!' }],
      NEUTRAL: [{ id: 'Siap. Saya selalu termotivasi kok.', en: 'Ready. I am always motivated.' }],
      NEGATIVE: [{ id: 'Motivasi saya nggak perlu dipaksa, coach. Yang perlu itu kepercayaan.', en: 'My motivation does not need forcing, coach. Trust is what I need.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Oke, saya pegang janji itu. Saya bakal rebut posisi starter.', en: 'Okay, I will hold you to that. I am taking that starting spot.' }],
      NEUTRAL: [{ id: 'Saya nggak datang ke sini buat jadi cadangan, coach.', en: 'I did not come here to sit on the bench, coach.' }],
      NEGATIVE: [{ id: 'Kalau saya nggak main, karier saya mandek. Saya mau dibicarakan soal transfer.', en: 'If I do not play, my career stalls. I want to discuss a transfer.' }]
    }
  },
  SENSITIVE: {
    PRAISE: {
      POSITIVE: [{ id: 'Serius coach? Makasih banyak... itu berarti banget buat saya.', en: 'Really coach? Thank you so much... that means a lot to me.' }],
      NEUTRAL: [{ id: 'Makasih coach, saya akan terus berusaha.', en: 'Thanks coach, I will keep trying.' }],
      NEGATIVE: [{ id: 'Coach cuma ngehibur saya ya? Saya tahu saya kemarin jelek...', en: 'You are just comforting me, right coach? I know I was bad...' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Iya coach, makasih udah ngomong baik-baik. Saya perbaiki pelan-pelan.', en: 'Yes coach, thanks for saying it kindly. I will improve step by step.' }],
      NEUTRAL: [{ id: '...iya coach. Maaf ya.', en: '...yes coach. Sorry.' }],
      NEGATIVE: [
        { id: '...saya nggak tahu harus ngomong apa. Mungkin saya memang nggak cukup bagus.', en: '...I do not know what to say. Maybe I am just not good enough.' },
        { id: 'Saya butuh waktu sendiri dulu, coach.', en: 'I need some time alone, coach.' }
      ]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Makasih udah percaya sama saya, coach. Saya nggak akan ngecewain.', en: 'Thanks for believing in me, coach. I will not let you down.' }],
      NEUTRAL: [{ id: 'Saya coba ya coach... agak gugup sih.', en: 'I will try coach... a bit nervous though.' }],
      NEGATIVE: [{ id: 'Tekanannya berat banget, coach. Saya jadi makin takut salah.', en: 'The pressure is heavy, coach. Now I am even more afraid of mistakes.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Lega dengarnya, coach. Saya kira saya udah nggak dianggap.', en: 'That is a relief, coach. I thought I did not matter anymore.' }],
      NEUTRAL: [{ id: 'Oke coach... saya coba sabar.', en: 'Okay coach... I will try to be patient.' }],
      NEGATIVE: [{ id: 'Jadi saya memang bukan pilihan ya, coach...', en: 'So I am really not an option, coach...' }]
    }
  },
  ARROGANT: {
    PRAISE: {
      POSITIVE: [{ id: 'Ya jelas lah coach. Tapi makasih udah ngakuin.', en: 'Obviously, coach. But thanks for admitting it.' }],
      NEUTRAL: [{ id: 'Saya tahu kok saya yang terbaik di role ini.', en: 'I know I am the best in this role.' }],
      NEGATIVE: [{ id: 'Santai aja coach, lawan berikutnya juga gampang. Nggak usah latihan berlebihan.', en: 'Relax coach, the next opponent is easy too. No need to over-train.' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Hmph... oke, mungkin ada satu-dua hal yang bisa saya tingkatkan.', en: 'Hmph... fine, maybe there are one or two things I can improve.' }],
      NEUTRAL: [{ id: 'Itu salah draft, coach, bukan salah saya.', en: 'That was a draft problem, coach, not me.' }],
      NEGATIVE: [{ id: 'Coach tahu nggak saya siapa? Tim lain antri buat ngerekrut saya.', en: 'Do you know who I am, coach? Other teams are queueing to sign me.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Tenang coach, kasih bola ke saya, saya yang carry.', en: 'Relax coach, give me the resources, I will carry.' }],
      NEUTRAL: [{ id: 'Saya selalu siap. Yang lain aja yang perlu dimotivasi.', en: 'I am always ready. Talk to the others.' }],
      NEGATIVE: [{ id: 'Nggak perlu ceramah, coach. Saya tahu cara menang.', en: 'Spare me the speech, coach. I know how to win.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Bagus kalau coach sadar. Tim ini butuh saya.', en: 'Good that you realise it, coach. This team needs me.' }],
      NEUTRAL: [{ id: 'Ya udah. Tapi jangan lama-lama.', en: 'Fine. Just do not take too long.' }],
      NEGATIVE: [{ id: 'Kalau saya nggak main, agen saya yang akan bicara.', en: 'If I do not play, my agent will be the one talking.' }]
    }
  },
  LEADER: {
    PRAISE: {
      POSITIVE: [{ id: 'Makasih coach, tapi itu kerja satu tim. Saya sampaikan ke anak-anak.', en: 'Thanks coach, but that was a team effort. I will pass it on to the boys.' }],
      NEUTRAL: [{ id: 'Siap coach. Kita jaga momentum.', en: 'Got it coach. We keep the momentum.' }],
      NEGATIVE: [{ id: 'Jangan dulu puas, coach. Masih banyak lubang di rotasi kita.', en: 'Do not get comfortable, coach. Our rotations still have holes.' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Itu tanggung jawab saya sebagai kapten. Saya kumpulkan tim buat evaluasi.', en: 'That is on me as captain. I will gather the team for a review.' }],
      NEUTRAL: [{ id: 'Oke coach, saya lihat lagi dari sisi shotcalling.', en: 'Okay coach, I will look at it from the shotcalling side.' }],
      NEGATIVE: [{ id: 'Saya terima, coach, tapi tolong jangan jatuhkan mental tim di depan umum.', en: 'I accept it, coach, but please do not break the team morale in public.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Siap coach! Saya bakar semangat anak-anak sebelum masuk panggung.', en: 'Yes coach! I will fire the boys up before we go on stage.' }],
      NEUTRAL: [{ id: 'Oke, saya jaga fokus tim.', en: 'Okay, I will keep the team focused.' }],
      NEGATIVE: [{ id: 'Tim lagi tegang, coach. Mungkin kita perlu pendekatan lain.', en: 'The team is tense, coach. Maybe we need another approach.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Makasih kepercayaannya coach. Apa pun peran saya, saya siap.', en: 'Thanks for the trust, coach. Whatever my role, I am ready.' }],
      NEUTRAL: [{ id: 'Saya ikut keputusan coach demi tim.', en: 'I will go with your decision for the team.' }],
      NEGATIVE: [{ id: 'Saya kapten tapi tidak dilibatkan? Itu bikin saya bertanya-tanya, coach.', en: 'I am captain but not involved? That makes me wonder, coach.' }]
    }
  },
  EASYGOING: {
    PRAISE: {
      POSITIVE: [{ id: 'Wih, makasih coach. Santai aja, kita gas terus.', en: 'Oh nice, thanks coach. Easy, we keep going.' }],
      NEUTRAL: [{ id: 'Oke coach, sip.', en: 'Okay coach, cool.' }],
      NEGATIVE: [{ id: 'Hehe makasih coach. Berarti boleh libur latihan sehari dong?', en: 'Heh thanks coach. So I can skip training for a day, right?' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Oke oke coach, kali ini saya serius. Janji.', en: 'Okay okay coach, this time I am serious. Promise.' }],
      NEUTRAL: [{ id: 'Iya coach, nanti saya coba ya.', en: 'Yeah coach, I will try later.' }],
      NEGATIVE: [{ id: 'Waduh coach, nggak usah tegang gitu lah. Namanya juga game.', en: 'Whoa coach, no need to be so tense. It is just a game.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Oke coach, kali ini saya gas full!', en: 'Okay coach, this time I go all in!' }],
      NEUTRAL: [{ id: 'Sip, siap aja.', en: 'Cool, ready.' }],
      NEGATIVE: [{ id: 'Santai coach... saya main kayak biasa aja.', en: 'Chill coach... I will just play like usual.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Oke coach, saya nggak masalah kok. Yang penting tim menang.', en: 'Okay coach, no problem. As long as the team wins.' }],
      NEUTRAL: [{ id: 'Ya udah coach, santai.', en: 'Alright coach, no worries.' }],
      NEGATIVE: [{ id: 'Hmm, oke deh... saya jadi agak males sih, coach.', en: 'Hmm, okay... kind of lost my drive now, coach.' }]
    }
  },
  LOYAL: {
    PRAISE: {
      POSITIVE: [{ id: 'Makasih coach! Saya bangga main untuk klub ini.', en: 'Thanks coach! I am proud to play for this club.' }],
      NEUTRAL: [{ id: 'Siap coach, demi klub.', en: 'Yes coach, for the club.' }],
      NEGATIVE: [{ id: 'Makasih coach, tapi tolong puji juga teman-teman yang lain ya.', en: 'Thanks coach, but please praise the others too.' }]
    },
    CRIT: {
      POSITIVE: [{ id: 'Saya ngerti coach. Saya nggak mau ngecewain klub dan fans.', en: 'I understand coach. I do not want to let the club and fans down.' }],
      NEUTRAL: [{ id: 'Siap coach, saya perbaiki.', en: 'Yes coach, I will fix it.' }],
      NEGATIVE: [{ id: 'Saya udah kasih semuanya buat klub ini, coach... itu agak menyakitkan.', en: 'I have given everything to this club, coach... that hurt a bit.' }]
    },
    MOTIVATE: {
      POSITIVE: [{ id: 'Demi logo di dada, coach! Siap tempur!', en: 'For the badge, coach! Ready to fight!' }],
      NEUTRAL: [{ id: 'Siap coach.', en: 'Ready coach.' }],
      NEGATIVE: [{ id: 'Saya selalu siap untuk klub, coach. Nggak perlu diragukan.', en: 'I am always ready for the club, coach. No need to doubt me.' }]
    },
    REASSURE: {
      POSITIVE: [{ id: 'Makasih coach. Saya akan nunggu giliran saya, apa pun itu.', en: 'Thanks coach. I will wait for my turn, whatever it takes.' }],
      NEUTRAL: [{ id: 'Saya percaya keputusan coach.', en: 'I trust your decision, coach.' }],
      NEGATIVE: [{ id: 'Saya tetap di sini, coach, tapi jujur saya kecewa.', en: 'I am staying, coach, but honestly I am disappointed.' }]
    }
  }
};

/** Words that make the manager's message read as harsh, whatever tone was picked. */
export const HARSH_WORDS = ['bodoh', 'goblok', 'tolol', 'payah', 'noob', 'sampah', 'beban', 'bego', 'stupid', 'trash', 'useless', 'idiot', 'pathetic', 'cupu'];
