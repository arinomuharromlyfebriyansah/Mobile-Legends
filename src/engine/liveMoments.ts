import type { ActiveMatchState, LivePlayerStat, PerfSlot } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';

/**
 * Explainable in-game moments (replace most of the old pure-random "game flow").
 *
 * Upsets should have a visible cause. Every swing here comes from a named player and his
 * attributes, and is written to the live commentary:
 *  - OUTPLAY: high mechanics/clutch players win fights they "should" lose.
 *  - MISPLAY: low-consistency players get caught out of position.
 *  - STEAL:   junglers with high mechanics/clutch can retribution-steal Turtle/Lord.
 * Bad game-day form (playerPerformance.ts) makes misplays likelier and outplays rarer.
 */

export const MOMENT_CAL = {
  /** Chance that a skirmish features a decisive individual moment. */
  fightMomentChance: 0.4,
  /** Edge shift (live edge points) of a moment for that fight. */
  momentShift: 9,
  /** Base retribution-steal chance for the side losing an objective fight. */
  stealBase: 0.05
};

export interface FightMoment {
  /** + favours the user's side for this fight. */
  shift: number;
  side: 'U' | 'O';
  kind: 'OUTPLAY' | 'MISPLAY';
  idx: number;
}

function slotScore(s: PerfSlot | undefined, kind: 'OUTPLAY' | 'MISPLAY'): number {
  if (!s) return 1;
  if (kind === 'OUTPLAY') return Math.exp(((s.attrs.mechanics + s.attrs.clutch) / 2 - 80) / 7 + s.form / 4);
  return Math.exp((80 - s.attrs.consistency) / 7 - s.form / 4);
}

function pick(weights: number[], rng: () => number): number {
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Roll an individual moment for a skirmish (or none). */
export function rollFightMoment(m: ActiveMatchState, rng: () => number): FightMoment | null {
  const live = m.live;
  if (!live || rng() > MOMENT_CAL.fightMomentChance) return null;
  const kind: FightMoment['kind'] = rng() < 0.55 ? 'OUTPLAY' : 'MISPLAY';
  const u = live.perfU?.slots ?? [];
  const o = live.perfO?.slots ?? [];
  const weights = [...[0, 1, 2, 3, 4].map((i) => slotScore(u[i], kind)), ...[0, 1, 2, 3, 4].map((i) => slotScore(o[i], kind))];
  const k = pick(weights, rng);
  const side: 'U' | 'O' = k < 5 ? 'U' : 'O';
  const idx = k % 5;
  const slot = (side === 'U' ? u : o)[idx];
  // Elite clutch makes outplays bigger; very shaky players make bigger mistakes
  const scale = slot ? (kind === 'OUTPLAY' ? clamp(1 + (slot.attrs.clutch - 80) * 0.02, 0.7, 1.4) : clamp(1 + (75 - slot.attrs.consistency) * 0.02, 0.7, 1.4)) : 1;
  const sign = (kind === 'OUTPLAY') === (side === 'U') ? 1 : -1;
  return { shift: +(sign * MOMENT_CAL.momentShift * scale).toFixed(2), side, kind, idx };
}

export function momentText(m: ActiveMatchState, mo: FightMoment, fightWonBySide: boolean): string {
  const live = m.live!;
  const ps: LivePlayerStat | undefined = (mo.side === 'U' ? live.pStats : live.oppPStats)[mo.idx];
  const who = ps ? `${ps.name}${ps.heroName && ps.heroName !== '-' ? ` (${ps.heroName})` : ''}` : mo.side === 'U' ? m.uTeam.short : m.opp.short;
  const team = mo.side === 'U' ? m.uTeam.short : m.opp.short;
  if (mo.kind === 'OUTPLAY') {
    return fightWonBySide
      ? L(`🎯 OUTPLAY! ${who} membalik war untuk ${team}!`, `🎯 OUTPLAY! ${who} turns the fight for ${team}!`)
      : L(`🎯 ${who} mencoba outplay, tapi ${team} tetap kalah jumlah.`, `🎯 ${who} goes for the outplay, but ${team} are outnumbered.`);
  }
  return fightWonBySide
    ? L(`⚠️ ${who} sempat salah posisi, untung ${team} masih bisa menutupinya.`, `⚠️ ${who} was caught out of position, but ${team} covered for it.`)
    : L(`⚠️ MISPLAY! ${who} salah posisi dan tertangkap, ${team} kehilangan war.`, `⚠️ MISPLAY! ${who} gets caught out of position and ${team} lose the fight.`);
}

/** Apply rating/KDA consequences of a moment to the player involved. */
export function applyMomentToStats(m: ActiveMatchState, mo: FightMoment, fightWonBySide: boolean): void {
  const live = m.live!;
  const ps = (mo.side === 'U' ? live.pStats : live.oppPStats)[mo.idx];
  if (!ps) return;
  if (mo.kind === 'OUTPLAY' && fightWonBySide) {
    ps.k++;
    ps.rating = +clamp(ps.rating + 0.5, 4.5, 10).toFixed(1);
  } else if (mo.kind === 'MISPLAY' && !fightWonBySide) {
    ps.d++;
    ps.rating = +clamp(ps.rating - 0.5, 4.5, 10).toFixed(1);
  }
}

/**
 * The side that lost an objective fight may still steal it with its jungler's Retribution.
 * Returns the jungler's name when a steal happens.
 */
export function rollObjectiveSteal(m: ActiveMatchState, loserSide: 'U' | 'O', rng: () => number): string | null {
  const live = m.live!;
  const slot = (loserSide === 'U' ? live.perfU : live.perfO)?.slots[1];
  const skill = slot ? (slot.attrs.mechanics + slot.attrs.clutch) / 2 : 80;
  const chance = clamp(MOMENT_CAL.stealBase + (skill - 80) * 0.006 + (slot?.form ?? 0) * 0.01, 0.02, 0.15);
  if (rng() >= chance) return null;
  const ps = (loserSide === 'U' ? live.pStats : live.oppPStats)[1];
  if (ps) ps.rating = +clamp(ps.rating + 0.8, 4.5, 10).toFixed(1);
  return ps?.name ?? (loserSide === 'U' ? m.uTeam.short : m.opp.short);
}
