import type { AttrKey, GamePhase, PerfSlot, Player, PlayerAttributes, Role, Team, TeamPerfProfile } from '../types';

export type { PerfSlot, TeamPerfProfile };
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { ROLES } from '../data/rosters';
import { ensurePersonality } from './playerChat';
import { calcRoleOvr } from './ovr';
import { impactOf } from './playerValue';

/**
 * Individual attributes in matches.
 *
 * Team power already contains each player's role-weighted OVR. This module adds what an
 * average hides, for both the live engine and quick sim:
 *  - consistency → how much a player's form swings from game to game
 *  - mechanics / macro / teamfight / clutch → which phase of the game a squad is good at
 *  - impact → what clutch, consistency and macro add beyond the OVR in every game (playerValue.ts)
 *  - clutch → deciding games and late-game objective fights
 *  - mechanics → who gets the kills, who gets caught
 *  - per-player game ratings (4.0–10.0) driven by quality + form, feeding form history,
 *    season ratings (player development) and the game MVP.
 */

const DEFAULT_ATTRS: PlayerAttributes = { mechanics: 80, macro: 80, teamfight: 80, heroPool: 80, clutch: 80, consistency: 80 };

/** A point of impact is worth as much as a point of OVR, which also counts in lane match-ups and focus. */
const IMPACT_POWER = 1.4;

/** Attribute blend that decides each phase (sums to 1). */
export const PHASE_BLEND: Record<GamePhase, Partial<Record<AttrKey, number>>> = {
  early: { mechanics: 0.5, heroPool: 0.2, macro: 0.15, consistency: 0.15 },
  mid: { macro: 0.4, teamfight: 0.3, mechanics: 0.2, consistency: 0.1 },
  late: { teamfight: 0.45, clutch: 0.3, macro: 0.15, mechanics: 0.1 }
};

export function gauss(rng: () => number): number {
  const u = Math.max(1e-9, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Standard deviation of a player's game form (OVR points) from consistency. */
export function formSd(consistency: number): number {
  return clamp(1.2 + (92 - consistency) * 0.11, 0.8, 4.5);
}

function attrsOf(p: Player | null | undefined): PlayerAttributes {
  return p?.attrs ?? { ...DEFAULT_ATTRS };
}

/** Starters (slot order = ROLES) a team fields: user roster, or the AI club's world roster. */
export function getMatchStarters(team: Team): (Player | null)[] {
  if (team.isUser) return STATE.roster.slice(0, 5);
  if (STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0) {
    const r = getClubRosterFromWorld(STATE.worldPlayers, team.id).slice(0, 5);
    if (r.length === 5) return r;
  }
  return [];
}

/**
 * Build a team's profile for one game. Teams without known players (e.g. international
 * seeds) get a neutral profile: no form swing, no phase shape.
 */
export function buildTeamPerfProfile(starters: (Player | null)[], rng: () => number = STATE.rng): TeamPerfProfile {
  const real = starters.filter((p): p is Player => Boolean(p));
  if (!real.length) {
    return { slots: [], form: 0, phase: { early: 0, mid: 0, late: 0 }, clutch: 0, objMacro: 80, impact: 0 };
  }
  const slots: PerfSlot[] = starters.map((p, i) => {
    const attrs = attrsOf(p);
    const role = p?.role ?? ROLES[i];
    return {
      role,
      ovr: p ? calcRoleOvr(attrs, role) : 75,
      attrs,
      form: +(gauss(rng) * formSd(attrs.consistency)).toFixed(2),
      trait: p ? ensurePersonality(p) : undefined
    };
  });
  const avgOvr = slots.reduce((s, x) => s + x.ovr, 0) / slots.length;
  const phaseScore = (ph: GamePhase): number => {
    const blend = PHASE_BLEND[ph];
    const avg =
      slots.reduce((s, x) => {
        let v = 0;
        (Object.entries(blend) as [AttrKey, number][]).forEach(([k, w]) => {
          v += x.attrs[k] * w;
        });
        return s + v;
      }, 0) / slots.length;
    return +(avg - avgOvr).toFixed(2);
  };
  const objSlots = slots.filter((x) => x.role === 'JGL' || x.role === 'MID' || x.role === 'ROAM');
  return {
    slots,
    form: +(slots.reduce((s, x) => s + x.form, 0) / slots.length).toFixed(2),
    phase: { early: phaseScore('early'), mid: phaseScore('mid'), late: phaseScore('late') },
    clutch: +((slots.reduce((s, x) => s + x.attrs.clutch, 0) / slots.length - 75) * 0.08).toFixed(2),
    objMacro: objSlots.length ? objSlots.reduce((s, x) => s + x.attrs.macro, 0) / objSlots.length : 80,
    impact: +(slots.reduce((s, x) => s + impactOf(x.attrs, x.role), 0) / slots.length).toFixed(2)
  };
}

export function buildMatchProfile(team: Team, rng: () => number = STATE.rng): TeamPerfProfile {
  return buildTeamPerfProfile(getMatchStarters(team), rng);
}

/**
 * Edge (power points, user/teamA perspective) from individual attributes for a moment of the game.
 * Used per tick by the live engine and per game (phase-averaged) by quick sim.
 */
export function attributeEdge(
  a: TeamPerfProfile,
  b: TeamPerfProfile,
  phase: GamePhase | 'all',
  isDecider: boolean
): number {
  let edge = a.form - b.form + (a.impact - b.impact) * IMPACT_POWER;
  if (phase === 'all') {
    // Quick sim: games pass through all phases; teams strong in one phase get part of it.
    edge += ((a.phase.early + a.phase.mid + a.phase.late) - (b.phase.early + b.phase.mid + b.phase.late)) / 3 * 0.5;
    edge += (a.clutch - b.clutch) * (isDecider ? 1 : 0.35);
  } else {
    edge += (a.phase[phase] - b.phase[phase]) * 0.5;
    if (phase === 'late') edge += (a.clutch - b.clutch) * 0.6;
    if (isDecider) edge += (a.clutch - b.clutch) * 0.6;
  }
  return +edge.toFixed(2);
}

/** Objective-fight edge from JGL/MID/ROAM macro (+ clutch late), in the pit-probability scale used by the live engine. */
export function objectiveAttrEdge(a: TeamPerfProfile, b: TeamPerfProfile, late: boolean): number {
  return (a.objMacro - b.objMacro) * 0.12 + (late ? (a.clutch - b.clutch) * 0.5 : 0);
}

/** How his own attributes shape the three phases, in points above or below his OVR. */
export function phaseShape(attrs: PlayerAttributes, role: Role): Record<GamePhase, number> {
  const ovr = calcRoleOvr(attrs, role);
  const of = (ph: GamePhase): number => (Object.entries(PHASE_BLEND[ph]) as [AttrKey, number][]).reduce((s, [k, w]) => s + attrs[k] * w, 0) - ovr;
  return { early: of('early'), mid: of('mid'), late: of('late') };
}

/** Kills landed and deaths suffered compared with an 80-rated player in the same lane (1 = the same). */
export function duelProfile(attrs: PlayerAttributes): { kill: number; death: number } {
  return { kill: Math.exp((attrs.mechanics - 80) / 20), death: Math.exp((80 - (attrs.mechanics + attrs.consistency) / 2) / 15) };
}

/** Weight for who lands a kill: role share × mechanics × this game's form. */
export function killWeight(slot: PerfSlot | undefined, role: Role, focusBonus: number): number {
  const roleW = role === 'JGL' || role === 'GOLD' ? 2.4 : role === 'MID' ? 1.8 : 1.0;
  if (!slot) return roleW + focusBonus;
  const form = Math.exp(slot.form / 5);
  return (roleW + focusBonus) * duelProfile(slot.attrs).kill * form;
}

/** Weight for who gets caught: low mechanics/consistency and bad form die more. */
export function deathWeight(slot: PerfSlot | undefined, role: Role): number {
  const roleW = role === 'ROAM' || role === 'EXP' ? 1.25 : 1.0; // frontliners absorb more
  if (!slot) return roleW;
  return roleW * duelProfile(slot.attrs).death * Math.exp(-slot.form / 5);
}

export function pickWeighted(weights: number[], rng: () => number): number {
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Starting rating for a live game: better & in-form players start higher. */
export function startingLiveRating(slot: PerfSlot | undefined): number {
  if (!slot) return 7.0;
  return +clamp(6.7 + (slot.ovr - 82) * 0.025 + impactOf(slot.attrs, slot.role) * 0.045 + slot.form * 0.12, 5.8, 7.8).toFixed(1);
}

/**
 * Quick-sim game rating (4.0–10.0) for one player: quality + form + result,
 * so ratings (and therefore development & MVP) follow the attributes.
 */
export function quickSimGameRating(slot: PerfSlot, won: boolean, rng: () => number): number {
  const r = 6.75 + (slot.ovr - 82) * 0.04 + impactOf(slot.attrs, slot.role) * 0.07 + slot.form * 0.22 + (won ? 0.45 : -0.4) + gauss(rng) * 0.25;
  return +clamp(r, 4.0, 10.0).toFixed(1);
}
