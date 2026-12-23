import type { ChatOutcome, ChatTone, ChatTopic, PersonalityTrait } from '../types';

/**
 * Player chat text data (no HTML). Placeholders: {coach} = manager short name, {name} = player IGN.
 */
export type ChatGroup = 'PRAISE' | 'CRIT' | 'MOTIVATE' | 'REASSURE';

export const TOPIC_GROUP: Record<ChatTopic, ChatGroup> = {
  PRAISE: 'PRAISE',
  CRIT_PERF: 'CRIT',
  CRIT_ATTITUDE: 'CRIT',
  TRAINING: 'CRIT',
  MOTIVATE: 'MOTIVATE',
  REASSURE: 'REASSURE'
};

export const PERSONALITY_INFO: Record<PersonalityTrait, { id: string; en: string; descId: string; descEn: string }> = {
  PROFESSIONAL: { id: 'Profesional', en: 'Professional', descId: 'Menerima kritik dengan dewasa dan tidak mudah terbuai pujian.', descEn: 'Takes criticism maturely, not swayed by praise.' },
  TEMPERAMENTAL: { id: 'Temperamental', en: 'Temperamental', descId: 'Cepat panas. Kritik yang terlalu keras bisa berbalik.', descEn: 'Short fuse. Harsh criticism can backfire.' },
  AMBITIOUS: { id: 'Ambisius', en: 'Ambitious', descId: 'Mengejar gelar. Menyukai tantangan dan benci dicadangkan.', descEn: 'Hungry for trophies. Loves a challenge, hates the bench.' },
  SENSITIVE: { id: 'Sensitif', en: 'Sensitive', descId: 'Mudah goyah. Butuh pendekatan yang tenang dan jelas.', descEn: 'Gets down easily. Needs a calm, supportive approach.' },
  ARROGANT: { id: 'Arogan', en: 'Arrogant', descId: 'Percaya diri berlebih. Pujian membuatnya terlena, kritik sering ditepis.', descEn: 'Big ego. Praise makes him complacent, criticism gets brushed off.' },
  LEADER: { id: 'Pemimpin', en: 'Leader', descId: 'Bertanggung jawab, dan semangatnya menular ke seluruh tim.', descEn: 'Takes responsibility; his drive spreads through the team.' },
  EASYGOING: { id: 'Santai', en: 'Easygoing', descId: 'Tenang dan jarang terburu-buru. Kadang perlu didorong lebih tegas.', descEn: 'Laid-back and chill. Sometimes needs a firmer push.' },
  LOYAL: { id: 'Loyal', en: 'Loyal', descId: 'Percaya penuh kepada pelatih dan klub.', descEn: 'Fully trusts the coach and the club.' }
};

export const TOPIC_INFO: Record<ChatTopic, { id: string; en: string }> = {
  PRAISE: { id: 'Puji permainan', en: 'Praise Form' },
  CRIT_PERF: { id: 'Kritik permainan', en: 'Criticise Form' },
  CRIT_ATTITUDE: { id: 'Tegur sikap', en: 'Criticise Attitude' },
  TRAINING: { id: 'Tuntut latihan', en: 'Demand Training Focus' },
  MOTIVATE: { id: 'Beri semangat', en: 'Motivate' },
  REASSURE: { id: 'Bahas peran', en: 'Discuss Role & Minutes' }
};

export const TONE_INFO: Record<ChatTone, { id: string; en: string }> = {
  CALM: { id: 'Tenang', en: 'Calm' },
  FIRM: { id: 'Tegas', en: 'Firm' },
  HARSH: { id: 'Keras', en: 'Harsh' }
};

/** English fallbacks: one line per situation. The Indonesian text lives in data/text/chat.ts. */
export const MANAGER_LINES_EN: Record<ChatTopic, Record<ChatTone, string>> = {
  PRAISE: {
    CALM: '{name}, your recent form has been really good. Keep it up.',
    FIRM: '{name}, you played solid. That is the standard I want every match.',
    HARSH: 'Finally you played like a pro, {name}. Do not make it a one-off.'
  },
  CRIT_PERF: {
    CALM: '{name}, a few decisions last match need a review together.',
    FIRM: '{name}, your form is below standard. I need more than this.',
    HARSH: 'You were a mess last match, {name}. Keep this up and you will be on the bench.'
  },
  CRIT_ATTITUDE: {
    CALM: '{name}, I noticed your attitude in scrims slipping. Something wrong?',
    FIRM: '{name}, being late to scrims and playing solo is unacceptable here.',
    HARSH: 'Your attitude is hurting the team, {name}. I do not need players who think they are bigger than the team.'
  },
  TRAINING: {
    CALM: '{name}, please focus on mechanics and hero pool this week.',
    FIRM: '{name}, I want your training hours up this week. No excuses.',
    HARSH: 'Less ranked grinding and streaming, {name}. Train properly or lose your starting spot.'
  },
  MOTIVATE: {
    CALM: '{name}, I believe in you. You are the key for the next match.',
    FIRM: '{name}, this is your moment. Show why you belong in MPL.',
    HARSH: 'Wake up, {name}! Fans are watching and rivals doubt us. Prove them wrong!'
  },
  REASSURE: {
    CALM: '{name}, you are still an important part of my plans. Your minutes will come.',
    FIRM: '{name}, your spot is earned in training. Show me and you will play.',
    HARSH: 'If you want to play, prove it first, {name}. I pick the lineup, not you.'
  }
};

type Pool = Record<ChatGroup, Record<ChatOutcome, string[]>>;

export const RESPONSE_LINES_EN: Record<PersonalityTrait, Pool> = {
  PROFESSIONAL: {
    PRAISE: {
      POSITIVE: ['Thanks coach. Still plenty to improve though, let us keep reviewing.'],
      NEUTRAL: ['Noted coach. Focus on the next match.'],
      NEGATIVE: ['Honestly coach, I think I played badly. No need to praise me.']
    },
    CRIT: {
      POSITIVE: ['Understood coach, that is fair. I will rewatch the VOD tonight.'],
      NEUTRAL: ['Okay coach. I will work on it, but can we go through the details later?'],
      NEGATIVE: ['I accept the criticism, coach, but there was no need to be that harsh.']
    },
    MOTIVATE: {
      POSITIVE: ['Ready coach. I have already prepped a draft plan for the next opponent.'],
      NEUTRAL: ['Got it. We just execute the plan, coach.'],
      NEGATIVE: ['Shouting does not win games, coach. Preparation does.']
    },
    REASSURE: {
      POSITIVE: ['Thanks for explaining, coach. I will prove it in training.'],
      NEUTRAL: ['Okay, I understand the situation. I will wait for my chance.'],
      NEGATIVE: ['I am a professional, coach, but I also need clarity about my future.']
    }
  },
  TEMPERAMENTAL: {
    PRAISE: {
      POSITIVE: ['THAT IS WHAT I LIKE, COACH! Next match I am wrecking everyone!'],
      NEUTRAL: ['Heh, yeah coach. I have been saying I can do it.'],
      NEGATIVE: ['Now you praise me? Where were you before, coach?']
    },
    CRIT: {
      POSITIVE: ['Fine, fine, I am angry at myself too. Just watch next match!'],
      NEUTRAL: ['Hmm... fine coach. But that was the team rotation too, not just me.'],
      NEGATIVE: [
        'Why is it always my fault?! Look at the others too, coach!',
        'Whatever coach. If you do not like it, just bench me!'
      ]
    },
    MOTIVATE: {
      POSITIVE: ['LET US GO COACH! I am fired up, send me in!'],
      NEUTRAL: ['Yeah yeah, I am ready.'],
      NEGATIVE: ['Do not yell at me, coach. I am not a kid.']
    },
    REASSURE: {
      POSITIVE: ['Okay, I will hold you to that, coach. Do not leave me hanging!'],
      NEUTRAL: ['Fine, I will wait. But my patience has limits.'],
      NEGATIVE: ['All talk! I would rather find a team that actually plays me!']
    }
  },
  AMBITIOUS: {
    PRAISE: {
      POSITIVE: ['Thanks coach. But my goal is not just playing well, I want the MPL title.'],
      NEUTRAL: ['Good is just the start, coach. I want MVP.'],
      NEGATIVE: ['Praise means nothing if we do not win titles, coach.']
    },
    CRIT: {
      POSITIVE: ['Fair criticism, coach. I want to be the best, so I take it.'],
      NEUTRAL: ['I know. I am not satisfied either.'],
      NEGATIVE: ['If this team does not trust me, maybe I need a more ambitious project.']
    },
    MOTIVATE: {
      POSITIVE: ['This is what I live for, coach! Big match, big stage!'],
      NEUTRAL: ['Ready. I am always motivated.'],
      NEGATIVE: ['My motivation does not need forcing, coach. Trust is what I need.']
    },
    REASSURE: {
      POSITIVE: ['Okay, I will hold you to that. I am taking that starting spot.'],
      NEUTRAL: ['I did not come here to sit on the bench, coach.'],
      NEGATIVE: ['If I do not play, my career stalls. I want to discuss a transfer.']
    }
  },
  SENSITIVE: {
    PRAISE: {
      POSITIVE: ['Really coach? Thank you so much... that means a lot to me.'],
      NEUTRAL: ['Thanks coach, I will keep trying.'],
      NEGATIVE: ['You are just comforting me, right coach? I know I was bad...']
    },
    CRIT: {
      POSITIVE: ['Yes coach, thanks for saying it kindly. I will improve step by step.'],
      NEUTRAL: ['...yes coach. Sorry.'],
      NEGATIVE: [
        '...I do not know what to say. Maybe I am just not good enough.',
        'I need some time alone, coach.'
      ]
    },
    MOTIVATE: {
      POSITIVE: ['Thanks for believing in me, coach. I will not let you down.'],
      NEUTRAL: ['I will try coach... a bit nervous though.'],
      NEGATIVE: ['The pressure is heavy, coach. Now I am even more afraid of mistakes.']
    },
    REASSURE: {
      POSITIVE: ['That is a relief, coach. I thought I did not matter anymore.'],
      NEUTRAL: ['Okay coach... I will try to be patient.'],
      NEGATIVE: ['So I am really not an option, coach...']
    }
  },
  ARROGANT: {
    PRAISE: {
      POSITIVE: ['Obviously, coach. But thanks for admitting it.'],
      NEUTRAL: ['I know I am the best in this role.'],
      NEGATIVE: ['Relax coach, the next opponent is easy too. No need to over-train.']
    },
    CRIT: {
      POSITIVE: ['Hmph... fine, maybe there are one or two things I can improve.'],
      NEUTRAL: ['That was a draft problem, coach, not me.'],
      NEGATIVE: ['Do you know who I am, coach? Other teams are queueing to sign me.']
    },
    MOTIVATE: {
      POSITIVE: ['Relax coach, give me the resources, I will carry.'],
      NEUTRAL: ['I am always ready. Talk to the others.'],
      NEGATIVE: ['Spare me the speech, coach. I know how to win.']
    },
    REASSURE: {
      POSITIVE: ['Good that you realise it, coach. This team needs me.'],
      NEUTRAL: ['Fine. Just do not take too long.'],
      NEGATIVE: ['If I do not play, my agent will be the one talking.']
    }
  },
  LEADER: {
    PRAISE: {
      POSITIVE: ['Thanks coach, but that was a team effort. I will pass it on to the boys.'],
      NEUTRAL: ['Got it coach. We keep the momentum.'],
      NEGATIVE: ['Do not get comfortable, coach. Our rotations still have holes.']
    },
    CRIT: {
      POSITIVE: ['That is on me as captain. I will gather the team for a review.'],
      NEUTRAL: ['Okay coach, I will look at it from the shotcalling side.'],
      NEGATIVE: ['I accept it, coach, but please do not break the team morale in public.']
    },
    MOTIVATE: {
      POSITIVE: ['Yes coach! I will fire the boys up before we go on stage.'],
      NEUTRAL: ['Okay, I will keep the team focused.'],
      NEGATIVE: ['The team is tense, coach. Maybe we need another approach.']
    },
    REASSURE: {
      POSITIVE: ['Thanks for the trust, coach. Whatever my role, I am ready.'],
      NEUTRAL: ['I will go with your decision for the team.'],
      NEGATIVE: ['I am captain but not involved? That makes me wonder, coach.']
    }
  },
  EASYGOING: {
    PRAISE: {
      POSITIVE: ['Oh nice, thanks coach. Easy, we keep going.'],
      NEUTRAL: ['Okay coach, cool.'],
      NEGATIVE: ['Heh thanks coach. So I can skip training for a day, right?']
    },
    CRIT: {
      POSITIVE: ['Okay okay coach, this time I am serious. Promise.'],
      NEUTRAL: ['Yeah coach, I will try later.'],
      NEGATIVE: ['Whoa coach, no need to be so tense. It is just a game.']
    },
    MOTIVATE: {
      POSITIVE: ['Okay coach, this time I go all in!'],
      NEUTRAL: ['Cool, ready.'],
      NEGATIVE: ['Chill coach... I will just play like usual.']
    },
    REASSURE: {
      POSITIVE: ['Okay coach, no problem. As long as the team wins.'],
      NEUTRAL: ['Alright coach, no worries.'],
      NEGATIVE: ['Hmm, okay... kind of lost my drive now, coach.']
    }
  },
  LOYAL: {
    PRAISE: {
      POSITIVE: ['Thanks coach! I am proud to play for this club.'],
      NEUTRAL: ['Yes coach, for the club.'],
      NEGATIVE: ['Thanks coach, but please praise the others too.']
    },
    CRIT: {
      POSITIVE: ['I understand coach. I do not want to let the club and fans down.'],
      NEUTRAL: ['Yes coach, I will fix it.'],
      NEGATIVE: ['I have given everything to this club, coach... that hurt a bit.']
    },
    MOTIVATE: {
      POSITIVE: ['For the badge, coach! Ready to fight!'],
      NEUTRAL: ['Ready coach.'],
      NEGATIVE: ['I am always ready for the club, coach. No need to doubt me.']
    },
    REASSURE: {
      POSITIVE: ['Thanks coach. I will wait for my turn, whatever it takes.'],
      NEUTRAL: ['I trust your decision, coach.'],
      NEGATIVE: ['I am staying, coach, but honestly I am disappointed.']
    }
  }
};

/** Words that make the manager's message read as harsh, whatever tone was picked. */
export const HARSH_WORDS = ['bodoh', 'goblok', 'tolol', 'payah', 'noob', 'sampah', 'beban', 'bego', 'stupid', 'trash', 'useless', 'idiot', 'pathetic', 'cupu'];
