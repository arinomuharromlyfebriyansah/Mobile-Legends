import { contentOnBench } from './squadRole';
import type { MatchContext, MatchFactorKey, Player, PressQuestion, Team } from '../types';
import { leagueWeek } from './seasonCalendar';
import { STATE } from '../core/state';
import { getHeroById } from '../data/heroes';
import { PRESS_SITUATIONS, REPORTERS, type PressSituation, type PressSubject } from '../data/text/press';
import { getDerbyInfo } from './boardEngine';
import {
  countEvents,
  ensureNarrative,
  fillSlots,
  lastSeen,
  markSeen,
  matchScore,
  missingSlots,
  numberWord,
  ordinalWord,
  pickText,
  pickVariant,
  recall,
  remember,
  type Facts,
  type Slots
} from './narrative';

/** Turns the state of the season into questions: what happened, what was said before, who is in form. */

const ASKED_COOLDOWN_DAYS = 21;
const PROMISE_RANK: Record<string, number> = { TOP2: 2, TOP4: 4 };
const PROMISE_ID: Record<string, string> = { TOP2: 'dua besar', TOP4: 'empat besar' };
const PROMISE_EN: Record<string, string> = { TOP2: 'the top two', TOP4: 'the top four' };

export interface SeriesInfo {
  opp: Team;
  won: boolean;
  uScore: number;
  oScore: number;
  context: MatchContext;
  rank: number;
  upset: boolean;
  bigLoss: boolean;
  /** Mind games were played on this opponent before the series. */
  mindPlayed: boolean;
}

export interface PressBrief {
  facts: Facts;
  slots: Slots;
  subjects: Partial<Record<PressSubject, Player>>;
}

interface SeriesEvent {
  won: boolean;
  opp: string;
}

/** This season's league and knockout series, oldest first. */
function seriesHistory(): SeriesEvent[] {
  return ensureNarrative()
    .events.filter((e) => e.type === 'series' && e.season === (STATE.seasonNum || 18))
    .map((e) => ({ won: e.value > 0, opp: e.key }));
}

function runLength(h: SeriesEvent[], won: boolean): number {
  let n = 0;
  for (let i = h.length - 1; i >= 0 && h[i].won === won; i--) n++;
  return n;
}

export function currentRuns(): { wins: number; losses: number } {
  const h = seriesHistory();
  return { wins: runLength(h, true), losses: runLength(h, false) };
}

export function lastMeeting(oppId: string): 'won' | 'lost' | null {
  const h = seriesHistory().filter((e) => e.opp === oppId);
  return h.length ? (h[h.length - 1].won ? 'won' : 'lost') : null;
}

function mainCause(games: { won: boolean; factors: Partial<Record<MatchFactorKey, number>> }[], won: boolean): string {
  const sum: Record<string, number> = {};
  const relevant = games.filter((g) => g.won === won);
  for (const g of relevant) {
    for (const [k, v] of Object.entries(g.factors)) {
      if (k === 'FLOW' || k === 'SQUAD') continue;
      sum[k] = (sum[k] ?? 0) + (v ?? 0) / relevant.length;
    }
  }
  const sign = won ? 1 : -1;
  const [key, val] = Object.entries(sum).sort((a, b) => sign * (b[1] - a[1]))[0] ?? ['', 0];
  return sign * val >= 2 ? key : '';
}

function squadBrief(brief: PressBrief, ratings: Map<string, number>): void {
  const { facts, slots, subjects } = brief;
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const set = (k: PressSubject, p: Player | undefined): void => {
    if (!p) return;
    subjects[k] = p;
    slots[k] = p.baseName;
  };
  const recent = (p: Player): number => {
    const f = (p.formHistory ?? []).slice(-3);
    return f.length ? f.reduce((a, b) => a + b, 0) / f.length : 7;
  };

  const best = [...starters].sort((a, b) => (ratings.get(b.id) ?? recent(b)) - (ratings.get(a.id) ?? recent(a)))[0];
  if (best && (ratings.get(best.id) ?? 0) >= 7.6) {
    facts.starGreat = true;
    set('terbaik', best);
  }
  const worst = [...starters].sort((a, b) => recent(a) - recent(b))[0];
  if (worst && worst !== best && recent(worst) < 6.5) {
    facts.slump = true;
    set('terburuk', worst);
  }
  const benched = STATE.roster.slice(5).find((p) => p && (p.benchedStreak ?? 0) >= 2 && !contentOnBench(p));
  if (benched) {
    facts.starBenched = true;
    set('cadangan', benched);
    const soon = recall('soon', benched.id);
    if (soon && STATE.calDay - soon.day >= 5) facts.soonBroken = true;
  }
  const imp = starters.find((p) => (p.nationality ?? 'ID') !== 'ID');
  if (imp) {
    facts.hasImport = true;
    set('impor', imp);
  }
  const young = starters.find((p) => (p.age ?? 20) <= 18 && (ratings.get(p.id) ?? 0) >= 7);
  if (young) {
    facts.youngGood = true;
    set('muda', young);
  }
  const tired = starters.find((p) => (p.burnoutDays ?? 0) > 0 || (p.stamina ?? 92) < 45);
  if (tired) {
    facts.tiredStarter = true;
    set('lelah', tired);
  }
  const backed = recall('backed', undefined, 35);
  const backedP = backed && backed.day < STATE.calDay ? starters.find((p) => p.id === backed.key) : undefined;
  if (backedP) {
    set('dibela', backedP);
    const r = ratings.get(backedP.id) ?? 7;
    if (r >= 7.4) facts.backedGood = true;
    if (r <= 6.3) facts.backedBad = true;
  }
  const nerfed = nerfedSignature();
  if (nerfed) {
    facts.nerfed = true;
    slots.heroNerf = nerfed.hero;
  }
}

/** A starter's signature hero that the current patch weakened. */
export function nerfedSignature(): { hero: string; owner: string } | null {
  const ids = STATE.currentPatch?.nerfedIds ?? [];
  const names = new Set(ids.map((id) => getHeroById(id)?.name));
  for (const p of STATE.roster.slice(0, 5)) {
    const hero = p?.signatureHeroes?.find((h) => names.has(h));
    if (p && hero) return { hero, owner: p.baseName };
  }
  return null;
}

function baseBrief(opp: Team): PressBrief {
  const runs = currentRuns();
  const meeting = lastMeeting(opp.id);
  const derby = getDerbyInfo(STATE.config.franchiseId, opp.id);
  return {
    facts: {
      week: Math.max(1, leagueWeek(STATE.seasonNum || 18, STATE.calDay)),
      derby: Boolean(derby),
      winStreak: runs.wins,
      lossStreak: runs.losses,
      prevWon: meeting === 'won',
      prevLost: meeting === 'lost',
      boardLow: (STATE.board?.confidence ?? 60) < 35,
      fansAngry: (STATE.media?.fanMood ?? 60) < 35,
      fansHappy: (STATE.media?.fanMood ?? 60) >= 75,
      needled: Boolean(recall('needle', opp.id))
    },
    slots: {
      lawan: opp.short,
      lawanId: opp.id,
      tim: STATE.config.teamName,
      derby: derby ? 'Laga klasik ini' : '',
      menangBeruntun: numberWord(runs.wins),
      kalahBeruntun: numberWord(runs.losses)
    },
    subjects: {}
  };
}

/** Call once per finished series, before building questions: it also writes the result into memory. */
export function briefAfterSeries(info: SeriesInfo): PressBrief {
  const { opp, won, uScore, oScore } = info;
  const before = currentRuns();
  const meetingBefore = lastMeeting(opp.id);
  const first = seriesHistory().length === 0;
  remember('series', opp.id, won ? 1 : -1);

  const brief = baseBrief(opp);
  const { facts, slots } = brief;
  const games = (STATE.matchLog ?? []).filter((g) => g.season === (STATE.seasonNum || 18) && g.day === STATE.calDay && g.oppId === opp.id).slice(-(uScore + oScore));
  const mins = games.length ? games.reduce((a, g) => a + g.mins, 0) / games.length : 15;
  const comeback = won && oScore > 0 && games.length > 0 && !games[0].won;
  if (comeback) remember('comeback', opp.id);

  Object.assign(facts, {
    won,
    opener: first,
    playoff: info.context === 'PLAYOFF',
    intl: info.context === 'INTL',
    upset: info.upset,
    bigLoss: info.bigLoss,
    sweep: won && oScore === 0,
    swept: !won && uScore === 0,
    close: Math.abs(uScore - oScore) === 1 && Math.min(uScore, oScore) > 0,
    comeback,
    comebackCount: countEvents('comeback'),
    blownLead: !won && uScore > 0 && games.length > 0 && games[0].won,
    quick: mins <= 13,
    cause: mainCause(games, won),
    rank: info.rank,
    prevWon: meetingBefore === 'won',
    prevLost: meetingBefore === 'lost',
    endedLosses: won ? before.losses : 0,
    endedWins: won ? 0 : before.wins,
    mindPlayed: info.mindPlayed,
    blamedRecently: Boolean(recall('blame', undefined, 14)),
    ownCount: countEvents('own'),
    vowKept: won && Boolean(recall('vow', opp.id)),
    boasted: Boolean(recall('boast', undefined, 28))
  });
  Object.assign(slots, {
    skor: `${uScore}-${oScore}`,
    peringkat: ordinalWord(info.rank),
    akhirKalah: numberWord(before.losses),
    ownWord: numberWord(countEvents('own'))
  });

  const promise = recall('promise');
  facts.promised = Boolean(promise);
  const target = promise ? PROMISE_RANK[promise.key] : undefined;
  if (promise && target && !recall('promise_dropped')) {
    slots.janji = PROMISE_ID[promise.key];
    slots.janjiEn = PROMISE_EN[promise.key];
    const week = Number(facts.week);
    facts.promiseBroken = week >= 4 && info.rank > target + 1;
    facts.promiseKept = week >= 6 && info.rank <= target;
  }
  const skipped = recall('skipped');
  const attended = recall('attended');
  facts.skippedLast = Boolean(skipped && (!attended || attended.day < skipped.day) && STATE.calDay - skipped.day <= 14);

  const ratings = new Map<string, number>();
  for (const g of games) for (const p of g.players) ratings.set(p.id, (ratings.get(p.id) ?? 0) + p.rating / games.length);
  squadBrief(brief, ratings);
  return brief;
}

export function briefBeforeMatch(opp: Team): PressBrief {
  return baseBrief(opp);
}

function chooseSituation(kind: 'PRE' | 'POST', slot: PressSituation['slot'], brief: PressBrief): PressSituation | null {
  let best: PressSituation | null = null;
  let bestScore = -Infinity;
  for (const s of PRESS_SITUATIONS) {
    if (s.kind !== kind || s.slot !== slot) continue;
    const m = matchScore(s.when, brief.facts);
    if (m < 0) continue;
    if (s.subject && !brief.subjects[s.subject]) continue;
    const askedLately = recall('asked', s.id, ASKED_COOLDOWN_DAYS) !== null;
    // Bringing up the same old story twice in three weeks is nagging, not memory
    if (slot === 'memory' && askedLately) continue;
    const score = m + (s.prio ?? 0) - (askedLately ? 1.5 : 0) - lastSeen(`sit.${s.id}`) / 1e6;
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}

type Tone = keyof typeof REPORTERS;

function buildQuestion(s: PressSituation, brief: PressBrief): PressQuestion | null {
  const rel = STATE.media?.mediaRel ?? 50;
  const subject = s.subject ? brief.subjects[s.subject] : undefined;
  const slots: Slots = { ...brief.slots, subjectId: subject?.id ?? '' };
  const tones: Tone[] = ['any'];
  if (rel < 45 || Number(brief.facts.lossStreak) >= 3) tones.push('sharp');
  if (rel >= 50) tones.push('friendly');
  // A hostile room skips the polite version when a pointed one exists
  const useTones = rel < 30 && s.sharp?.length ? (['sharp'] as Tone[]) : tones;
  const pool = useTones.flatMap((tone) =>
    (s[tone] ?? []).map((text, i) => ({ id: `q.${s.id}.${tone}.${i}`, item: { text, tone } })).filter((c) => missingSlots(c.item.text, slots).length === 0)
  );
  const q = pickText(pool, {});
  if (!q) return null;
  markSeen(`sit.${s.id}`);
  remember('asked', s.id);
  return {
    id: s.id,
    reporter: pickVariant(`rep.${q.item.tone}`, [...REPORTERS[q.item.tone]]),
    playerId: subject?.id,
    textId: fillSlots(q.item.text, slots),
    textEn: fillSlots(s.en, slots),
    answers: s.answers.map((a) => ({
      id: a.id,
      textId: fillSlots(pickVariant(`a.${s.id}.${a.id}`, a.text), slots),
      textEn: fillSlots(a.en, slots),
      eff: { ...a.eff },
      remember: a.remember ? { type: a.remember.type, key: fillSlots(a.remember.key ?? '', slots) } : undefined
    }))
  };
}

/** Two questions: the match first, then something from the past if there is anything, else the season. */
export function buildPressQuestions(kind: 'PRE' | 'POST', brief: PressBrief): PressQuestion[] {
  const main = chooseSituation(kind, 'main', brief);
  const second = chooseSituation(kind, 'memory', brief) ?? chooseSituation(kind, 'general', brief);
  return [main, second].flatMap((s) => {
    const q = s ? buildQuestion(s, brief) : null;
    return q ? [q] : [];
  });
}
