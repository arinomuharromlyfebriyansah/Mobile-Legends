import type { NarrativeEvent, NarrativeState } from '../types';
import { hashSeed } from '../core/rng';
import { STATE } from '../core/state';

/**
 * Context-aware text selection.
 *
 * Lines carry conditions ("won comeback lossStreak>=3"). Of the lines whose conditions all hold,
 * the most specific win; among those, the one unseen for longest is used. Everything the text may
 * refer back to later (promises, taunts, ignored warnings) is stored as an event in the save.
 *
 * Randomness is drawn from its own seeded stream, never STATE.rng, so wording cannot change results.
 */
export type FactValue = string | number | boolean;
export type Facts = Record<string, FactValue>;
export type Slots = Record<string, string>;

const MAX_EVENTS = 240;
/** Letters and asked questions only matter for a few weeks. */
const SHORT_LIVED_DAYS = 35;

export function ensureNarrative(): NarrativeState {
  if (!STATE.narrative || typeof STATE.narrative !== 'object') STATE.narrative = { tick: 0, seen: {}, events: [] };
  return STATE.narrative;
}

export function resetNarrative(): void {
  STATE.narrative = null;
}

// --- Conditions ------------------------------------------------------------

const COND = /^(!?)([A-Za-z]+)(?:(>=|<=|=|>|<)(.+))?$/;

export interface ParsedCond {
  negate: boolean;
  fact: string;
  op?: string;
  value?: string;
}

const parsed = new Map<string, ParsedCond[]>();

export function parseWhen(when: string): ParsedCond[] {
  const hit = parsed.get(when);
  if (hit) return hit;
  const out = when
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const m = COND.exec(tok);
      if (!m) throw new Error(`Bad condition "${tok}"`);
      return { negate: m[1] === '!', fact: m[2], op: m[3], value: m[4] };
    });
  parsed.set(when, out);
  return out;
}

function holds(c: ParsedCond, facts: Facts): boolean {
  const v = facts[c.fact];
  if (!c.op) return Boolean(v) !== c.negate;
  if (v === undefined) return false;
  if (c.op === '=') return String(v) === c.value;
  const n = Number(v);
  const t = Number(c.value);
  if (c.op === '>=') return n >= t;
  if (c.op === '<=') return n <= t;
  return c.op === '>' ? n > t : n < t;
}

/** Number of conditions when all hold, otherwise -1. */
export function matchScore(when: string | undefined, facts: Facts): number {
  if (!when) return 0;
  const conds = parseWhen(when);
  return conds.every((c) => holds(c, facts)) ? conds.length : -1;
}

// --- Selection -------------------------------------------------------------

export interface Choice<T> {
  id: string;
  when?: string;
  item: T;
}

function jitter(key: string): number {
  return hashSeed(`${STATE.seed || 'TEXT'}|${STATE.seasonNum}|${STATE.calDay}|${ensureNarrative().tick}|${key}`)();
}

export function lastSeen(id: string): number {
  return ensureNarrative().seen[id] ?? 0;
}

export function markSeen(id: string, channel?: string): void {
  const n = ensureNarrative();
  if (!channel) {
    n.seen[id] = ++n.tick;
    return;
  }
  n.ticks ??= {};
  n.ticks[channel] = (n.ticks[channel] ?? 0) + 1;
  n.seen[id] = n.ticks[channel];
}

/** Splits 'conditions :: text' lines into choices. Cached: the data never changes. */
const lineCache = new Map<string, Choice<string>[]>();
export function lines(prefix: string, raw: string[]): Choice<string>[] {
  const hit = lineCache.get(prefix);
  if (hit) return hit;
  const out = raw.map((l, i) => {
    const at = l.indexOf(' :: ');
    return at < 0 ? { id: `${prefix}.${i}`, item: l } : { id: `${prefix}.${i}`, when: l.slice(0, at), item: l.slice(at + 4) };
  });
  lineCache.set(prefix, out);
  return out;
}

/** A line shown within this many picks (roughly ten conferences) counts as recent. */
const FRESH_AFTER = 160;

/**
 * Most specific match first, among lines that have not been shown recently: a plainer line that is
 * new beats a precise one the player has just read. If everything is recent, the oldest wins.
 *
 * Kinds of text that appear far more often than interviews use their own `channel`, so they do not
 * push the memory of what was asked and written out of date.
 */
export function pickText<T>(pool: Choice<T>[], facts: Facts, channel?: string): Choice<T> | null {
  const chosen = peekText(pool, facts, channel);
  if (chosen) markSeen(chosen.id, channel);
  return chosen;
}

/** The line pickText would return now, without marking it as shown (for previews). */
export function peekText<T>(pool: Choice<T>[], facts: Facts, channel?: string): Choice<T> | null {
  const matches = pool.map((c) => ({ c, s: matchScore(c.when, facts) })).filter((x) => x.s >= 0);
  if (!matches.length) return null;
  const n = ensureNarrative();
  const now = channel ? (n.ticks?.[channel] ?? 0) : n.tick;
  const unread = matches.filter((x) => lastSeen(x.c.id) === 0 || now - lastSeen(x.c.id) > FRESH_AFTER);
  const usable = unread.length ? unread : matches;
  const best = unread.length ? Math.max(...usable.map((x) => x.s)) : -1;
  const top = usable.filter((x) => x.s >= best).map((x) => x.c);
  const oldest = Math.min(...top.map((c) => lastSeen(c.id)));
  const fresh = top.filter((c) => lastSeen(c.id) === oldest);
  return fresh[Math.floor(jitter(`${channel ? `${channel}${now}` : ''}${fresh[0].id}`) * fresh.length)] ?? fresh[0];
}

/** Rotates through interchangeable wordings of the same thing. */
export function pickVariant(id: string, variants: string[]): string {
  const c = pickText(
    variants.map((item, i) => ({ id: `${id}.${i}`, item })),
    {}
  );
  return c ? c.item : (variants[0] ?? '');
}

/** Fills {slots}. A number word that opens a sentence is capitalised; names keep their own casing. */
export function fillSlots(text: string, slots: Slots): string {
  return text.replace(/([.?!] )?\{(\w+)\}/g, (_, lead: string | undefined, k: string, at: number) => {
    const v = slots[k] ?? '';
    const opens = (lead !== undefined || at === 0) && NUMBERS.includes(v);
    return `${lead ?? ''}${opens ? v.charAt(0).toUpperCase() + v.slice(1) : v}`;
  });
}

export function missingSlots(text: string, slots: Slots): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).filter((k) => !slots[k]);
}

const NUMBERS = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas'];
export function numberWord(n: number): string {
  return NUMBERS[n] ?? String(n);
}
export function ordinalWord(n: number): string {
  return n === 1 ? 'pertama' : `ke${numberWord(n)}`;
}

// --- Memory ----------------------------------------------------------------

export function remember(type: string, key = '', value = 0): void {
  const n = ensureNarrative();
  n.events.push({ type, key, value, season: STATE.seasonNum || 18, day: STATE.calDay });
  const season = STATE.seasonNum || 18;
  n.events = n.events.filter(
    (e) => e.season === season && !((e.type === 'asked' || (e.type.startsWith('letter:') && !e.type.startsWith('letter:board'))) && STATE.calDay - e.day > SHORT_LIVED_DAYS)
  );
  if (n.events.length > MAX_EVENTS) n.events.splice(0, n.events.length - MAX_EVENTS);
}

/** Latest matching event of this season, optionally no older than `days`. */
export function recall(type: string, key?: string, days = 400): NarrativeEvent | null {
  const season = STATE.seasonNum || 18;
  const ev = ensureNarrative().events;
  for (let i = ev.length - 1; i >= 0; i--) {
    const e = ev[i];
    if (e.type === type && e.season === season && (key === undefined || e.key === key) && STATE.calDay - e.day <= days) return e;
  }
  return null;
}

export function countEvents(type: string, key?: string, days = 400): number {
  const season = STATE.seasonNum || 18;
  return ensureNarrative().events.filter(
    (e) => e.type === type && e.season === season && (key === undefined || e.key === key) && STATE.calDay - e.day <= days
  ).length;
}

export function forget(type: string, key?: string): void {
  const n = ensureNarrative();
  n.events = n.events.filter((e) => !(e.type === type && (key === undefined || e.key === key)));
}
