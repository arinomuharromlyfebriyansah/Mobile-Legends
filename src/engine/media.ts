import type { MediaState, Player, PressAnswer, PressConference, PressQuestion, Team } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { ensureAiClubs } from './aiClubs';
import { adjustBoardConfidence, getDerbyInfo } from './boardEngine';
import { pushInboxMessage } from './lockerRoom';
import { ensurePersonality } from './playerChat';
import { addMorale } from './team';

/**
 * Narrative & media.
 *
 * - Fan mood (0–100): moved by results, derbies, upsets and what the manager says.
 *   Feeds board confidence after every series and the fanbase at season end.
 * - Media relationship (0–100): friendly press asks easier questions; hostile press pounces.
 * - Press conference after every user series (and before derbies / playoff matches):
 *   2 questions, 3–4 answers each with real effects (squad/player morale, fans, media, board,
 *   or mind games that lower the next opponent's morale — or backfire).
 * - Headline generator: streaks, upsets, derbies, slumps and pressure stories around the league.
 */

const PRESS_EXPIRY_DAYS = 3;
const MAX_HEADLINES = 40;

export function ensureMedia(): MediaState {
  if (!STATE.media || typeof STATE.media !== 'object') {
    STATE.media = { fanMood: 60, mediaRel: 50, press: null, headlines: [], mindGames: null };
  }
  return STATE.media;
}

export function fanMoodLabel(v: number): string {
  if (v >= 80) return L('Euforia', 'Euphoric');
  if (v >= 62) return L('Antusias', 'Upbeat');
  if (v >= 45) return L('Stabil', 'Steady');
  if (v >= 30) return L('Gelisah', 'Restless');
  return L('Marah', 'Furious');
}

export function mediaRelLabel(v: number): string {
  if (v >= 70) return L('Bersahabat', 'Friendly');
  if (v >= 45) return L('Netral', 'Neutral');
  if (v >= 25) return L('Skeptis', 'Skeptical');
  return L('Bermusuhan', 'Hostile');
}

/** Stories already told this season (one-off stories are not repeated). */
function toldOnce(key: string): boolean {
  const m = ensureMedia();
  if (!m.told) m.told = [];
  const k = `${STATE.seasonNum}:${key}`;
  if (m.told.includes(k)) return true;
  m.told.push(k);
  if (m.told.length > 200) m.told.splice(0, m.told.length - 200);
  return false;
}

export function addHeadline(textId: string, textEn: string, tone: 'good' | 'bad' | 'info', aboutUser = false): void {
  const m = ensureMedia();
  m.headlines.unshift({ season: STATE.seasonNum || 18, day: STATE.calDay, textId, textEn, tone, aboutUser });
  if (m.headlines.length > MAX_HEADLINES) m.headlines.length = MAX_HEADLINES;
  if (aboutUser) {
    pushInboxMessage({ category: 'MEDIA', titleId: `📰 ${textId}`, titleEn: `📰 ${textEn}`, bodyId: 'Lihat tab Media & Fans untuk reaksi publik.', bodyEn: 'See the Media & Fans tab for the public reaction.' });
  }
}

function adjustFans(delta: number): void {
  const m = ensureMedia();
  m.fanMood = clamp(Math.round(m.fanMood + delta), 0, 100);
}

function adjustMedia(delta: number): void {
  const m = ensureMedia();
  m.mediaRel = clamp(Math.round(m.mediaRel + delta), 0, 100);
}

function starters(): Player[] {
  return STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
}

function squadMorale(delta: number): void {
  STATE.roster.forEach((p) => {
    if (p) p.morale = addMorale(p.morale ?? 70, delta);
  });
}

// ---------------------------------------------------------------------------
// Press conferences
// ---------------------------------------------------------------------------

function ans(id: string, textId: string, textEn: string, eff: PressAnswer['eff']): PressAnswer {
  return { id, textId, textEn, eff };
}

function bestAndWorst(): { best: Player | null; worst: Player | null } {
  const st = starters();
  const avg = (p: Player) => {
    const f = p.formHistory ?? [];
    return f.length ? f.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, f.length) : 7;
  };
  const sorted = [...st].sort((a, b) => avg(b) - avg(a));
  return { best: sorted[0] ?? null, worst: sorted.length > 1 && avg(sorted[sorted.length - 1]) < 6.6 ? sorted[sorted.length - 1] : null };
}

function postMatchQuestions(opp: Team, won: boolean, uScore: number, oScore: number, derby: boolean, upset: boolean): PressQuestion[] {
  const qs: PressQuestion[] = [];
  const hostile = ensureMedia().mediaRel < 35;
  const score = `${uScore}-${oScore}`;
  if (won) {
    qs.push({
      id: 'Q_WIN',
      textId: derby ? `Kemenangan ${score} di derby melawan ${opp.short}! Apa arti hasil ini untuk fans?` : upset ? `Banyak yang tidak menyangka kalian menang ${score} atas ${opp.short}. Apa rahasianya?` : `Menang ${score} atas ${opp.short}. Puas dengan performa tim?`,
      textEn: derby ? `A ${score} derby win over ${opp.short}! What does it mean for the fans?` : upset ? `Few expected a ${score} win over ${opp.short}. What was the secret?` : `A ${score} win over ${opp.short}. Happy with the performance?`,
      answers: [
        ans('HUMBLE', 'Kredit untuk pemain. Kami tetap rendah hati, perjalanan masih panjang.', 'Credit to the players. We stay humble, it is a long road.', { squad: 2, media: 2 }),
        ans('BOLD', 'Ini baru permulaan. Kami datang untuk juara!', 'This is just the start. We are here to win it all!', { squad: 3, fans: 4, media: -1, board: 1 }),
        ans('PRAISE_OPP', `${opp.short} tim hebat, kami beruntung bisa unggul hari ini.`, `${opp.short} are a great side, we were fortunate today.`, { media: 3, fans: -1 })
      ]
    });
  } else {
    qs.push({
      id: 'Q_LOSS',
      textId: hostile ? `Kalah ${score} lagi. Apakah posisi Anda sebagai pelatih mulai terancam?` : `Kalah ${score} dari ${opp.short}. Apa yang salah hari ini?`,
      textEn: hostile ? `Another ${score} defeat. Is your job starting to be at risk?` : `A ${score} loss to ${opp.short}. What went wrong today?`,
      answers: [
        ans('PROTECT', 'Tanggung jawab ada di saya. Pemain sudah berjuang maksimal.', 'The responsibility is mine. The players gave everything.', { squad: 3, media: 1, board: -1 }),
        ans('BLAME', 'Eksekusi pemain jauh di bawah standar. Ini tidak bisa diterima.', 'The players’ execution was far below standard. Unacceptable.', { squad: -4, fans: 2, board: 1, media: 1 }),
        ans('CALM', 'Kami akan evaluasi lewat VOD dan bangkit di match berikutnya.', 'We will review the VODs and bounce back next match.', { squad: 1, media: 1 }),
        ans('REF', 'Draft dan patch saat ini tidak menguntungkan gaya main kami.', 'The current draft meta and patch do not suit our style.', { fans: -2, media: -3 })
      ]
    });
  }
  const { best, worst } = bestAndWorst();
  if (best && won) {
    qs.push({
      id: 'Q_STAR',
      playerId: best.id,
      textId: `${best.baseName} tampil luar biasa. Apakah dia pemain terbaik liga saat ini?`,
      textEn: `${best.baseName} was outstanding. Is he the best player in the league right now?`,
      answers: [
        ans('HYPE', `Tanpa ragu. ${best.baseName} kelas dunia.`, `No doubt. ${best.baseName} is world class.`, { player: 6, squad: -1, fans: 2 }),
        ans('TEAM', 'Dia hebat, tapi ini kemenangan tim.', 'He was great, but this was a team win.', { player: 2, squad: 2 }),
        ans('PUSH', 'Dia masih bisa lebih baik lagi.', 'He can still do better.', { player: -2, media: 1 })
      ]
    });
  } else if (worst) {
    qs.push({
      id: 'Q_SLUMP',
      playerId: worst.id,
      textId: `${worst.baseName} terlihat kesulitan beberapa game terakhir. Akankah dia dicadangkan?`,
      textEn: `${worst.baseName} has struggled lately. Will he be dropped?`,
      answers: [
        ans('BACK', `Saya percaya penuh pada ${worst.baseName}. Dia akan bangkit.`, `I fully back ${worst.baseName}. He will bounce back.`, { player: 6, media: -1 }),
        ans('WARN', 'Semua pemain harus membuktikan diri. Tidak ada posisi yang aman.', 'Everyone has to prove themselves. No spot is safe.', { player: -3, squad: 1, fans: 1 }),
        ans('DODGE', 'Saya tidak membahas pemain secara individu di depan media.', 'I do not discuss individual players with the media.', { media: -2 })
      ]
    });
  }
  return qs;
}

function preMatchQuestions(opp: Team, derbyName: string | null): PressQuestion[] {
  return [
    {
      id: 'Q_PRE',
      textId: derbyName ? `${derbyName} melawan ${opp.short} sudah di depan mata. Ada pesan untuk mereka?` : `Babak penting melawan ${opp.short}. Ada pesan untuk lawan?`,
      textEn: derbyName ? `${derbyName} against ${opp.short} is coming up. Any message for them?` : `A big match against ${opp.short}. Any message for your opponent?`,
      answers: [
        ans('RESPECT', `Kami sangat menghormati ${opp.short}. Ini akan jadi laga hebat.`, `We have huge respect for ${opp.short}. It will be a great match.`, { media: 2, squad: 1 }),
        ans('MIND', `Tekanan ada di ${opp.short}. Mereka yang harus menang, bukan kami.`, `The pressure is on ${opp.short}. They must win, not us.`, { mindGames: true, media: -1 }),
        ans('CONFIDENT', 'Kami siap. Fans akan melihat tim terbaik kami.', 'We are ready. The fans will see our best team.', { squad: 2, fans: 3 })
      ]
    }
  ];
}

function openPress(kind: 'PRE' | 'POST', opp: Team, questions: PressQuestion[]): void {
  if (!questions.length) return;
  const m = ensureMedia();
  // An unanswered conference is attended by the assistant (small media penalty)
  if (m.press && !m.press.done) skipPressConference(true);
  const conf: PressConference = { kind, oppId: opp.id, oppShort: opp.short, day: STATE.calDay, questions, answered: {}, done: false };
  m.press = conf;
  pushInboxMessage({
    category: 'MEDIA',
    urgent: true,
    titleId: `🎤 Konferensi Pers ${kind === 'PRE' ? 'Pra-Match' : 'Pasca-Match'} vs ${opp.short}`,
    titleEn: `🎤 ${kind === 'PRE' ? 'Pre-Match' : 'Post-Match'} Press Conference vs ${opp.short}`,
    bodyId: 'Media menunggu jawabanmu di tab Media & Fans. Jika diabaikan 3 hari, asisten yang hadir (hubungan media sedikit turun).',
    bodyEn: 'The media are waiting in the Media & Fans tab. If ignored for 3 days, your assistant attends (media relations dip slightly).'
  });
}

/** Answer one question of the open conference. */
export function answerPress(questionId: string, answerId: string): void {
  const m = ensureMedia();
  const conf = m.press;
  if (!conf || conf.done || conf.answered[questionId]) return;
  const q = conf.questions.find((x) => x.id === questionId);
  const a = q?.answers.find((x) => x.id === answerId);
  if (!q || !a) return;
  conf.answered[questionId] = answerId;
  const e = a.eff;
  const mgr = STATE.managerProfile?.attrs;
  if (e.squad) squadMorale(e.squad + (e.squad > 0 && mgr ? Math.round((mgr.motivation - 10) / 5) : 0));
  if (e.fans) adjustFans(e.fans);
  if (e.media) adjustMedia(e.media);
  if (e.board) adjustBoardConfidence(e.board, 'Board menyukai sikap Anda di depan media.', 'The board liked your stance in front of the media.');
  if (e.player && q.playerId) {
    const p = STATE.roster.find((x) => x && x.id === q.playerId);
    if (p) {
      // Personality decides how public words land (arrogant players take criticism badly, etc.)
      const trait = ensurePersonality(p);
      let d = e.player;
      if (d < 0 && (trait === 'SENSITIVE' || trait === 'ARROGANT' || trait === 'TEMPERAMENTAL')) d *= 2;
      if (d < 0 && (trait === 'PROFESSIONAL' || trait === 'AMBITIOUS')) d = Math.abs(d) / 2; // takes it as motivation
      p.morale = addMorale(p.morale ?? 70, d);
      p.rapport = clamp((p.rapport ?? 50) + Math.round(d / 2), 0, 100);
    }
  }
  if (e.mindGames) {
    // Success depends on man-management; failure fires up the opponent instead
    const skill = mgr ? (mgr.manManagement + mgr.motivation) / 2 : 10;
    const success = STATE.rng() < clamp(0.35 + (skill - 10) * 0.04 + (m.mediaRel - 50) * 0.004, 0.15, 0.8);
    m.mindGames = { oppId: conf.oppId, success };
    const d = ensureAiClubs()[conf.oppId];
    if (d) d.morale = clamp(d.morale + (success ? -8 : 5), 15, 100);
    addHeadline(
      success ? `${conf.oppShort} terpancing komentar pelatih ${STATE.config.teamName}!` : `${conf.oppShort} membalas: "Kami akan bicara di Land of Dawn."`,
      success ? `${conf.oppShort} rattled by ${STATE.config.teamName} coach's comments!` : `${conf.oppShort} hit back: "We will talk in the Land of Dawn."`,
      success ? 'good' : 'bad',
      true
    );
  }
  if (conf.questions.every((x) => conf.answered[x.id])) conf.done = true;
  requestRender();
}

export function skipPressConference(auto = false): void {
  const m = ensureMedia();
  if (!m.press || m.press.done) return;
  m.press.done = true;
  adjustMedia(auto ? -2 : -3);
  requestRender();
}

/** Daily: expire unanswered conferences. */
export function mediaDailyTick(): void {
  const m = STATE.media;
  if (!m?.press || m.press.done) return;
  if (STATE.calDay - m.press.day >= PRESS_EXPIRY_DAYS) skipPressConference(true);
}

// ---------------------------------------------------------------------------
// Result hooks & headlines
// ---------------------------------------------------------------------------

/** After every user series: fans, board drift, headline, press conference. */
export function onUserSeriesResult(opp: Team, won: boolean, uScore: number, oScore: number, context: 'REGULAR' | 'PLAYOFF' | 'INTL'): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const m = ensureMedia();
  const derby = getDerbyInfo(STATE.config.franchiseId, opp.id);
  const sorted = [...STATE.teams].sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL));
  const userRank = sorted.findIndex((t) => t.isUser) + 1;
  const oppRank = sorted.findIndex((t) => t.id === opp.id) + 1;
  const upset = won && oppRank > 0 && oppRank + 3 <= userRank;
  const bigLoss = !won && oppRank >= userRank + 3;
  let fan = won ? 2 : -3;
  if (derby) fan *= 2;
  if (upset) fan += 3;
  if (bigLoss) fan -= 3;
  if (context !== 'REGULAR') fan *= 1.5;
  adjustFans(fan);
  // Fans' mood nudges the board after each series
  // Only clearly euphoric (≥70) or furious (≤30) fans move the board (±1 per series)
  const drift = Math.trunc((m.fanMood - 50) / 20);
  if (drift !== 0) adjustBoardConfidence(drift, 'Suasana fans memengaruhi board.', 'Fan mood is influencing the board.');
  // Mind games resolve
  if (m.mindGames && m.mindGames.oppId === opp.id) {
    if (!won && m.mindGames.success === false) adjustFans(-3);
    m.mindGames = null;
  }
  const user = STATE.teams.find((t) => t.isUser);
  const streak = user?.streak ?? 0;
  if (derby) {
    addHeadline(
      won ? `${derby.nameId}: ${STATE.config.teamName} menaklukkan ${opp.short} ${uScore}-${oScore}!` : `${derby.nameId}: ${opp.short} mempermalukan ${STATE.config.teamName} ${oScore}-${uScore}`,
      won ? `${derby.nameEn}: ${STATE.config.teamName} conquer ${opp.short} ${uScore}-${oScore}!` : `${derby.nameEn}: ${opp.short} humble ${STATE.config.teamName} ${oScore}-${uScore}`,
      won ? 'good' : 'bad',
      true
    );
  } else if (upset) {
    addHeadline(`Kejutan! ${STATE.config.teamName} tumbangkan ${opp.short}`, `Shock result! ${STATE.config.teamName} topple ${opp.short}`, 'good', true);
  } else if (won && streak >= 4) {
    addHeadline(`${STATE.config.teamName} tak terbendung: ${streak} kemenangan beruntun`, `${STATE.config.teamName} unstoppable: ${streak} straight wins`, 'good', true);
  } else if (!won && (STATE.board?.confidence ?? 60) < 35) {
    addHeadline(`Kursi pelatih ${STATE.config.teamName} mulai panas`, `Pressure mounts on the ${STATE.config.teamName} coach`, 'bad', true);
  }
  openPress('POST', opp, postMatchQuestions(opp, won, uScore, oScore, Boolean(derby), upset));
}

/** Before derbies and knockout matches the press wants a word. */
export function onUpcomingBigMatch(opp: Team, context: 'REGULAR' | 'PLAYOFF' | 'INTL'): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const derby = getDerbyInfo(STATE.config.franchiseId, opp.id);
  if (!derby && context === 'REGULAR') return;
  // One pre-match conference per fixture
  if (toldOnce(`PRE:${opp.id}:${STATE.calDay + 1}`)) return;
  openPress('PRE', opp, preMatchQuestions(opp, derby ? L(derby.nameId, derby.nameEn) : null));
}

/** League-wide stories after each round (streaks, slumps, upsets among AI clubs). */
export function leagueHeadlines(): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const ai = STATE.teams.filter((t) => !t.isUser);
  // Streak stories only at milestones, crisis stories once per club per season
  ai.filter((t) => [5, 8, 12, 16].includes(t.streak)).forEach((t) => {
    if (!toldOnce(`STREAK:${t.id}:${t.streak}`)) addHeadline(`${t.short} melaju dengan ${t.streak} kemenangan beruntun`, `${t.short} roll on with ${t.streak} straight wins`, 'info');
  });
  const sorted = [...STATE.teams].sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL));
  const last = sorted[sorted.length - 1];
  if (last && !last.isUser && last.losses >= 5 && last.wins <= 1 && !toldOnce(`CRISIS:${last.id}`)) addHeadline(`Krisis di ${last.short}: baru ${last.wins} kemenangan`, `Crisis at ${last.short}: only ${last.wins} win(s) so far`, 'info');
  // A streak ending is news too
  ai.forEach((t) => {
    const key = `LAST_STREAK_${t.id}`;
    const prev = (ensureMedia() as unknown as Record<string, number>)[key] ?? 0;
    if (prev >= 5 && t.streak === 0) addHeadline(`Rekor ${prev} kemenangan beruntun ${t.short} akhirnya terhenti`, `${t.short}'s ${prev}-match winning run finally ends`, 'info');
    (ensureMedia() as unknown as Record<string, number>)[key] = t.streak;
  });
}

/** Season end: fan mood shapes fanbase, media relationship shapes reputation. */
export function settleMediaSeason(): void {
  const m = STATE.media;
  if (!m) return;
  if (STATE.finances) STATE.finances.fanbase = clamp(Math.round(STATE.finances.fanbase + (m.fanMood - 50) / 10), 40, 100);
  if (STATE.managerCareer) STATE.managerCareer.reputation = clamp(Math.round(STATE.managerCareer.reputation + (m.mediaRel - 50) / 15), 1, 100);
  // Moods regress a little toward neutral for the new season
  m.fanMood = Math.round(m.fanMood + (60 - m.fanMood) * 0.4);
  m.mediaRel = Math.round(m.mediaRel + (50 - m.mediaRel) * 0.3);
}
