import { GAMEPLAN_OPTS } from '../data/tactics';
import { ROLES } from '../data/rosters';
import type { ActiveMatchState, GamePlan, Role, TacticalStyle } from '../types';
import { STATE } from '../core/state';
import { guessFor, opponentReport } from './oppReport';
import { laneRead } from './oppScout';
import { calcUserTeamStats, getTacticalMatchup } from './team';

type PhaseKey = 'early' | 'mid' | 'late';

export type AdviceChange =
  | { kind: 'stance'; from: TacticalStyle; to: TacticalStyle; vs: TacticalStyle }
  | { kind: 'focus'; from: Role; to: Role; lead: number }
  | { kind: PhaseKey; from: string; to: string; vs: string };

/** The option that beats `enemyOpt`, if the category has a counter relation. */
export function counterOption(cat: PhaseKey, enemyOpt: string): string | null {
  return GAMEPLAN_OPTS[cat].find((o) => o.beats === enemyOpt)?.id ?? null;
}

/**
 * Staff suggestion for Game 1. Only uses what the player can already see:
 * the opponent's stance and our estimate of his lanes, plus what our analyst
 * expects of their Early–Late plan as long as he is at least fairly sure (engine/oppReport.ts).
 */
export function getStaffAdvice(m: ActiveMatchState): AdviceChange[] {
  const out: AdviceChange[] = [];
  const ep = m.enemyPlan;

  const stances: TacticalStyle[] = ['AGGRO', 'OBJ', 'SCALE', 'BALANCED'];
  const current = getTacticalMatchup(STATE.stance, ep.stance).bonus;
  const best = stances.reduce((a, b) =>
    getTacticalMatchup(b, ep.stance).bonus > getTacticalMatchup(a, ep.stance).bonus ? b : a
  );
  if (getTacticalMatchup(best, ep.stance).bonus > current) {
    out.push({ kind: 'stance', from: STATE.stance, to: best, vs: ep.stance });
  }

  if (m.opp.roleRatings) {
    const mine = calcUserTeamStats().roleRatings;
    const lead = (r: Role): number => (mine[r] ?? 0) - laneRead(m.opp, r);
    const lane = ROLES.reduce((a, b) => (lead(b) > lead(a) ? b : a));
    if (lane !== STATE.focusRole && lead(lane) > lead(STATE.focusRole)) {
      out.push({ kind: 'focus', from: STATE.focusRole, to: lane, lead: lead(lane) });
    }
  }

  const report = opponentReport(m.opp);
  for (const cat of ['early', 'mid', 'late'] as PhaseKey[]) {
    const guess = guessFor(report, cat);
    // Nobody changes a drilled plan for a hunch
    const vs = guess && guess.sure !== 'LOW' ? guess.id : null;
    const to = vs && counterOption(cat, vs);
    if (vs && to && to !== STATE.plan[cat]) out.push({ kind: cat, from: STATE.plan[cat], to, vs });
  }
  return out;
}

export function applyStaffAdvice(changes: AdviceChange[]): void {
  const plan: GamePlan = STATE.plan;
  for (const c of changes) {
    if (c.kind === 'stance') STATE.stance = c.to;
    else if (c.kind === 'focus') STATE.focusRole = c.to;
    else plan[c.kind] = c.to;
  }
}
