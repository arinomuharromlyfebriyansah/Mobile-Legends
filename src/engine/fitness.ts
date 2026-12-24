import type { Player } from '../types';

/**
 * How well a player's body copes with a full schedule (1 to 20, hidden, fixed for life).
 * It decides at what stamina burnout becomes possible, how likely it is and how long it lasts.
 */

export type DurabilityLevel = 'FRAGILE' | 'NORMAL' | 'TOUGH';

export const DURABILITY: Record<DurabilityLevel, { limit: number; risk: number; days: number }> = {
  FRAGILE: { limit: 35, risk: 1.3, days: 9 },
  NORMAL: { limit: 25, risk: 1, days: 7 },
  TOUGH: { limit: 22, risk: 0.6, days: 5 }
};

export function durability(p: Player): number {
  if (typeof p.durability === 'number') return p.durability;
  let h = 2166136261;
  for (const c of `BODY_${p.canon || p.baseName || p.id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  p.durability = 1 + ((h >>> 9) % 20);
  return p.durability;
}

export function durabilityLevel(p: Player): DurabilityLevel {
  const d = durability(p);
  return d <= 5 ? 'FRAGILE' : d >= 16 ? 'TOUGH' : 'NORMAL';
}

/** Chance of burnout after a match at this stamina, before the physio's work. */
export function burnoutChance(p: Player, stamina: number): number {
  const d = DURABILITY[durabilityLevel(p)];
  if (stamina > d.limit) return 0;
  return (stamina <= d.limit - 5 ? 0.65 : 0.38) * d.risk;
}
