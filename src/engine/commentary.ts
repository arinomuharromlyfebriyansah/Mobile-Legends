import type { ActiveMatchState, LiveGameState, LivePlayerStat } from '../types';
import { getLang } from '../core/i18n';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { LIVE_LINES, LIVE_PAIRS } from '../data/text/live';
import { getDerbyInfo } from './boardEngine';
import { fillSlots, lines, matchScore, missingSlots, pickText, type Choice, type Facts, type Slots } from './narrative';

/**
 * Live commentary. Every line describes something the simulation has just decided: who got the kill,
 * who died, what fell. Numbers are chips next to the sentence.
 */
const FEED_MAX = 75;
export const LEAD = 3000;
const BIG_LEAD = 7000;
const BASE_LOW = 45;

/** How often each moment came up since the page loaded; only used to alternate the two kinds of line. */
const seenOften = new Map<string, number>();

export interface SayInput {
  facts?: Facts;
  slots?: Slots;
  chips?: (string | false)[];
}

function sceneFacts(m: ActiveMatchState): Facts {
  const live = m.live;
  const need = m.winsNeeded - 1;
  const diff = live ? live.goldU - live.goldO : 0;
  return {
    derby: Boolean(getDerbyInfo(STATE.config.franchiseId, m.opp.id)),
    playoff: m.context === 'PLAYOFF',
    firstGame: m.gameNum === 1,
    decider: m.winsNeeded > 1 && m.uScore === need && m.oScore === need,
    matchpoint: m.uScore === need && m.oScore < need,
    matchpointAgainst: m.oScore === need && m.uScore < need,
    ahead: diff >= LEAD,
    behind: diff <= -LEAD,
    even: Math.abs(diff) < 1500,
    bigAhead: diff >= BIG_LEAD,
    bigBehind: diff <= -BIG_LEAD,
    late: (live?.sec ?? 0) >= 720,
    baseLowU: (live?.baseHpU ?? 100) < BASE_LOW,
    baseLowO: (live?.baseHpO ?? 100) < BASE_LOW
  };
}

function sceneSlots(m: ActiveMatchState): Slots {
  const live = m.live;
  const out: Slots = { tim: m.uTeam.short, lawan: m.opp.short, lane: STATE.focusRole };
  live?.pStats.forEach((p) => (out[p.role.toLowerCase()] = p.name));
  live?.oppPStats.forEach((p) => (out[`l${p.role.toLowerCase()}`] = p.name));
  out.fokus = live?.pStats[ROLES.indexOf(STATE.focusRole)]?.name ?? '';
  return out;
}

const slotNames = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((x) => x[1]);

/** Joins two sentences. The second avoids names the first already used, so it reads as one thought. */
function pickHalves(key: string, pair: [string[], string[]], facts: Facts, slots: Slots): string | null {
  const usable = (i: 0 | 1): Choice<string>[] => lines(`lp.${key}.${i}`, pair[i]).filter((c) => !missingSlots(c.item, slots).length);
  const first = pickText(usable(0), facts, 'live');
  if (!first) return null;
  const said = slotNames(first.item);
  const rest = usable(1);
  const other = rest.filter((c) => matchScore(c.when, facts) >= 0 && !slotNames(c.item).some((n) => said.includes(n)));
  const second = pickText(other.length ? other : rest, facts, 'live');
  return second ? `${first.item} ${second.item}` : first.item;
}

/** Adds one line to the live feed. `en` is the single English version of the event. */
export function say(team: 'U' | 'O' | 'N', key: string, en: string, big = false, input: SayInput = {}): void {
  const m = STATE.match;
  const live = m?.live;
  if (!m || !live) return;
  let text = en;
  let chips: string[] | undefined;
  if (getLang() === 'id') {
    const slots = { ...sceneSlots(m), ...input.slots };
    const pool = lines(`lv.${key}`, LIVE_LINES[key] ?? []).filter((c) => !missingSlots(c.item, slots).length);
    const facts = { ...sceneFacts(m), ...input.facts };
    const pair = LIVE_PAIRS[key];
    const count = (seenOften.get(key) ?? 0) + 1;
    seenOften.set(key, count);
    // Frequent moments: two of three are assembled from halves, the rest use a complete line
    const halves = pair && count % 3 !== 0 ? pickHalves(key, pair, facts, slots) : null;
    const line = halves ? null : pickText(pool, facts, 'live');
    const sentence = halves ?? line?.item;
    if (sentence) {
      text = fillSlots(sentence, slots);
      chips = input.chips?.filter((c): c is string => Boolean(c));
    }
  }
  live.feed.unshift({ sec: live.sec, team, text, big, chips: chips?.length ? chips : undefined });
  if (live.feed.length > FEED_MAX) live.feed.pop();
}

export interface KillSnapshot {
  u: { k: number; d: number }[];
  o: { k: number; d: number }[];
}

export function snapshotKills(live: LiveGameState): KillSnapshot {
  const grab = (ps: LivePlayerStat[]): { k: number; d: number }[] => ps.map((p) => ({ k: p.k, d: p.d }));
  return { u: grab(live.pStats), o: grab(live.oppPStats) };
}

/** Who actually scored and who actually fell since the snapshot, from the winning side's view. */
export function killDetails(live: LiveGameState, before: KillSnapshot, winner: 'U' | 'O'): SayInput {
  const [win, lose] = winner === 'U' ? [live.pStats, live.oppPStats] : [live.oppPStats, live.pStats];
  const [wb, lb] = winner === 'U' ? [before.u, before.o] : [before.o, before.u];
  const top = <K extends 'k' | 'd'>(ps: LivePlayerStat[], base: { k: number; d: number }[], f: K): { p: LivePlayerStat; n: number } | null => {
    let best: { p: LivePlayerStat; n: number } | null = null;
    ps.forEach((p, i) => {
      const n = p[f] - (base[i]?.[f] ?? 0);
      if (n > 0 && (!best || n > best.n)) best = { p, n };
    });
    return best;
  };
  const killer = top(win, wb, 'k');
  const victim = top(lose, lb, 'd');
  const total = [...before.u, ...before.o].reduce((a, x) => a + x.k, 0);
  const hero = killer?.p.heroName && killer.p.heroName !== '-' ? killer.p.heroName : '';
  return {
    facts: { first: total === 0, multi: (killer?.n ?? 0) >= 2, onFire: (killer?.p.k ?? 0) >= 6, victimAgain: (victim?.p.d ?? 0) >= 4, withHero: Boolean(hero) },
    slots: { pelaku: killer?.p.name ?? '', korban: victim?.p.name ?? '', hero }
  };
}
