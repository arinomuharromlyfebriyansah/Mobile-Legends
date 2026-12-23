import type { MediaState, Player, PressConference, PressQuestion, Role, Team } from '../types';
import { L, t } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { ensureAiClubs } from './aiClubs';
import { adjustBoardConfidence, getDerbyInfo } from './boardEngine';
import { sendLetter } from './inboxVoice';
import { numberWord, remember, type Facts, type Slots } from './narrative';
import { ensurePersonality } from './playerChat';
import { briefAfterSeries, briefBeforeMatch, buildPressQuestions, lastMeeting } from './pressRoom';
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
    sendLetter(tone === 'bad' ? 'story_bad' : 'story_good', {
      category: 'MEDIA',
      facts: { fansAngry: m.fanMood < 35, fansHappy: m.fanMood >= 75 },
      slots: { judul: textId },
      chips: [`Suasana fans: ${fanMoodLabel(m.fanMood)}`],
      titleEn: textEn,
      bodyEn: 'See the Media & Fans tab for the public reaction.'
    });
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

function openPress(kind: 'PRE' | 'POST', opp: Team, questions: PressQuestion[], facts: Facts): void {
  if (!questions.length) return;
  const m = ensureMedia();
  // An unanswered conference is attended by the assistant (small media penalty)
  if (m.press && !m.press.done) skipPressConference(true);
  const conf: PressConference = { kind, oppId: opp.id, oppShort: opp.short, day: STATE.calDay, questions, answered: {}, done: false };
  m.press = conf;
  sendLetter(kind === 'PRE' ? 'press_pre' : 'press_post', {
    category: 'MEDIA',
    urgent: true,
    facts,
    slots: { lawan: opp.short, wartawan: (questions[0].reporter ?? 'Media').split(',')[0] },
    chips: [`Tersedia ${PRESS_EXPIRY_DAYS} hari`, 'Jika dilewatkan: hubungan media turun'],
    titleEn: `${kind === 'PRE' ? 'Pre-Match' : 'Post-Match'} Press Conference vs ${opp.short}`,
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
  if (a.remember) remember(a.remember.type, a.remember.key ?? '', a.remember.value ?? 0);
  const e = a.eff;
  const mgr = STATE.managerProfile?.attrs;
  if (e.squad) squadMorale(e.squad + (e.squad > 0 && mgr ? Math.round((mgr.motivation - 10) / 5) : 0));
  if (e.fans) adjustFans(e.fans);
  if (e.media) adjustMedia(e.media);
  if (e.board) adjustBoardConfidence(e.board, 'Manajemen menyukai sikap Coach di depan media.', 'The board liked your stance in front of the media.');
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
      success ? `${conf.oppShort} terpancing komentar pelatih ${STATE.config.teamName}` : `${conf.oppShort} membalas: "Kami akan bicara di Land of Dawn."`,
      success ? `${conf.oppShort} rattled by ${STATE.config.teamName} coach's comments!` : `${conf.oppShort} hit back: "We will talk in the Land of Dawn."`,
      success ? 'good' : 'bad',
      true
    );
  }
  if (conf.questions.every((x) => conf.answered[x.id])) {
    conf.done = true;
    remember('attended');
  }
  requestRender();
}

export function skipPressConference(auto = false): void {
  const m = ensureMedia();
  if (!m.press || m.press.done) return;
  m.press.done = true;
  remember('skipped');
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
  const mindPlayed = m.mindGames?.oppId === opp.id;
  // Mind games resolve
  if (m.mindGames && m.mindGames.oppId === opp.id) {
    if (!won && m.mindGames.success === false) adjustFans(-3);
    m.mindGames = null;
  }
  const user = STATE.teams.find((t) => t.isUser);
  const streak = user?.streak ?? 0;
  if (derby) {
    addHeadline(
      won ? `${derby.nameId}: ${STATE.config.teamName} menaklukkan ${opp.short} ${uScore}-${oScore}` : `${derby.nameId}: ${opp.short} mempermalukan ${STATE.config.teamName} ${oScore}-${uScore}`,
      won ? `${derby.nameEn}: ${STATE.config.teamName} conquer ${opp.short} ${uScore}-${oScore}!` : `${derby.nameEn}: ${opp.short} humble ${STATE.config.teamName} ${oScore}-${uScore}`,
      won ? 'good' : 'bad',
      true
    );
  } else if (upset) {
    addHeadline(`Kejutan pekan ini: ${STATE.config.teamName} tumbangkan ${opp.short}`, `Shock result! ${STATE.config.teamName} topple ${opp.short}`, 'good', true);
  } else if (won && [4, 6, 9, 12, 16].includes(streak)) {
    addHeadline(`${STATE.config.teamName} tak terbendung: ${streak} kemenangan beruntun`, `${STATE.config.teamName} unstoppable: ${streak} straight wins`, 'good', true);
  } else if (!won && (STATE.board?.confidence ?? 60) < 35 && !toldOnce(`PRESSURE:${Math.floor(STATE.calDay / 21)}`)) {
    addHeadline(`Kursi pelatih ${STATE.config.teamName} mulai panas`, `Pressure mounts on the ${STATE.config.teamName} coach`, 'bad', true);
  }
  const brief = briefAfterSeries({ opp, won, uScore, oScore, context, rank: userRank, upset, bigLoss, mindPlayed });
  openPress('POST', opp, buildPressQuestions('POST', brief), brief.facts);
  sendMoodLetter(brief.facts, brief.slots);
}

/** The assistant writes when a run starts to change the dressing room, not after every result. */
function sendMoodLetter(facts: Facts, slots: Slots): void {
  const losses = Number(facts.lossStreak);
  const wins = Number(facts.winStreak);
  const losing = [2, 3, 5, 7].includes(losses);
  if (!losing && ![3, 5, 8].includes(wins)) return;
  const st = starters();
  const morale = st.length ? Math.round(st.reduce((a, p) => a + (p.morale ?? 70), 0) / st.length) : 70;
  sendLetter(losing ? 'mood_losing' : 'mood_winning', {
    category: 'MORALE',
    facts,
    slots,
    chips: [`Rata-rata morale ${morale}`],
    titleEn: losing ? 'Dressing room mood after the defeats' : 'Dressing room mood during the run',
    bodyEn: losing ? 'Your assistant reports that the players are losing belief. Consider bonding sessions or a calm team talk.' : 'Your assistant reports high spirits, and warns against complacency.'
  });
}

/** The analyst's short read on tomorrow's opponent. */
function sendOpponentPreview(opp: Team): void {
  if (!opp.roleRatings) return;
  const lane = (Object.entries(opp.roleRatings) as [Role, number][]).sort((a, b) => a[1] - b[1])[0][0];
  const sorted = [...STATE.teams].sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL));
  const rank = sorted.findIndex((x) => x.id === opp.id) + 1;
  const settled = STATE.calDay >= 21;
  const meeting = lastMeeting(opp.id);
  const style = t('styles')[opp.style].name;
  sendLetter('opponent_preview', {
    category: 'SCOUT',
    facts: { prevLost: meeting === 'lost', prevWon: meeting === 'won', oppStreak: opp.streak, oppBottom: settled && rank >= 8, oppTop: settled && rank === 1 },
    slots: { lawan: opp.name, gaya: style, lane, oppBeruntun: numberWord(opp.streak) },
    chips: [`Posisi ${rank}`, `Menang ${opp.wins}, kalah ${opp.losses}`, `Lane terlemah: ${lane}`],
    titleEn: `Next opponent: ${opp.name}`,
    bodyEn: `${opp.name} play ${style}. Their weakest lane is ${lane}.`
  });
}

/** Before derbies and knockout matches the press wants a word. */
export function onUpcomingBigMatch(opp: Team, context: 'REGULAR' | 'PLAYOFF' | 'INTL'): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const derby = getDerbyInfo(STATE.config.franchiseId, opp.id);
  if (!toldOnce(`PREVIEW:${opp.id}:${STATE.calDay + 1}`)) sendOpponentPreview(opp);
  if (!derby && context === 'REGULAR') return;
  // One pre-match conference per fixture
  if (toldOnce(`PRE:${opp.id}:${STATE.calDay + 1}`)) return;
  const brief = briefBeforeMatch(opp);
  openPress('PRE', opp, buildPressQuestions('PRE', brief), brief.facts);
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
