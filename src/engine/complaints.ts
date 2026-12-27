import type { ComplaintKind, InboxMessage, Player } from '../types';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { today } from './payments';
import { getRapport } from './playerChat';
import { futureLevel, promiseOf } from './playerFuture';
import { contentOnBench } from './squadRole';

/**
 * Complaints of our players. A letter that carries one holds "Lanjut" (engine/todayTasks.ts) until
 * the coach has dealt with it: talked to him, changed what bothers him, or decided to let it be.
 */

/** Older ones, left over from a long simulation, are no longer worth a stop. */
const FRESH_DAYS = 7;
/** What it costs to leave a player without an answer. */
export const IGNORED_RAPPORT = -3;

export interface OpenComplaint {
  msg: InboxMessage;
  kind: ComplaintKind;
  p: Player;
  slot: number;
}

/** Is what he wrote about still going on? */
function stillTrue(kind: ComplaintKind, p: Player, slot: number): boolean {
  if (kind === 'FUTURE') return futureLevel(p) !== 'CALM';
  if (kind === 'PROMISE') return Boolean(promiseOf(p.id));
  if (kind === 'SQUAD') return false; // held as the question itself
  if (kind === 'BODY') return slot < 5 && (p.burnoutDays ?? 0) > 0;
  return Boolean(p.unhappy) && !(kind === 'BENCH' && (slot < 5 || contentOnBench(p)));
}

/** Open complaints, the newest first, one per player and matter. */
export function openComplaints(): OpenComplaint[] {
  const seen = new Set<string>();
  const out: OpenComplaint[] = [];
  (STATE.inbox ?? []).forEach((msg) => {
    const c = msg.complaint;
    if (!c || c.done || today() - c.on > FRESH_DAYS) return;
    const slot = STATE.roster.findIndex((x) => x?.id === c.playerId);
    const p = STATE.roster[slot];
    const key = `${c.playerId}:${c.kind === 'BODY'}`;
    if (!p || seen.has(key) || !stillTrue(c.kind, p, slot)) return;
    seen.add(key);
    out.push({ msg, kind: c.kind, p, slot });
  });
  return out;
}

/** The coach has spoken to him or acted: nothing is waiting any more. */
export function answerComplaints(playerId: string, body = false): void {
  (STATE.inbox ?? []).forEach((m) => {
    if (m.complaint?.playerId === playerId && (m.complaint.kind === 'BODY') === body) m.complaint.done = true;
  });
}

/** Left without an answer. He notices, unless it was only the physio's warning. */
export function ignoreComplaint(c: OpenComplaint): void {
  answerComplaints(c.p.id, c.kind === 'BODY');
  if (c.kind !== 'BODY') c.p.rapport = clamp(getRapport(c.p) + IGNORED_RAPPORT, 0, 100);
}
