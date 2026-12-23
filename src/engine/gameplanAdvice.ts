import { GAMEPLAN_OPTS } from '../data/tactics';
import { ROLES } from '../data/rosters';
import type { ActiveMatchState, GamePlan, Role, TacticalStyle } from '../types';
import { STATE } from '../core/state';
import { calcUserTeamStats, getTacticalMatchup } from './team';

/** Scouting level at which the opponent's Early–Late plan is revealed (same gate as the VOD strip). */
export const VOD_REVEAL_LEVEL = 40;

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
 * the opponent's stance and lane ratings, plus their Early–Late plan once scouted.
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

  const theirs = m.opp.roleRatings;
  if (theirs) {
    const mine = calcUserTeamStats().roleRatings;
    const lead = (r: Role): number => (mine[r] ?? 0) - (theirs[r] ?? m.opp.power);
    const lane = ROLES.reduce((a, b) => (lead(b) > lead(a) ? b : a));
    if (lane !== STATE.focusRole && lead(lane) > lead(STATE.focusRole)) {
      out.push({ kind: 'focus', from: STATE.focusRole, to: lane, lead: lead(lane) });
    }
  }

  if (m.scoutLevel >= VOD_REVEAL_LEVEL) {
    for (const cat of ['early', 'mid', 'late'] as PhaseKey[]) {
      const to = counterOption(cat, ep[cat]);
      if (to && to !== STATE.plan[cat]) out.push({ kind: cat, from: STATE.plan[cat], to, vs: ep[cat] });
    }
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
