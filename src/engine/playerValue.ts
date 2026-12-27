import type { AttrKey, Player, PlayerAttributes, Role } from '../types';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { clubLastRank } from './aiWorld';
import { calcRoleOvr } from './ovr';

/**
 * Why a clever eye beats a full purse.
 *
 * IMPACT is what the OVR does not say: of two players rated 80, the one who stays calm late, plays every game alike and
 * reads the map wins more. It counts in every match for every club and leaves its mark on game ratings.
 * HYPE is what the market sees instead: a well-known name, a winning club, MVP awards. Prices and first impressions
 * follow the hype, results follow the impact. engine/bargains.ts looks for the gap between the two.
 */

/** How far each attribute usually lies from the OVR in a lane: only what goes beyond that is special. */
const SHAPE: Record<Role, Pick<PlayerAttributes, 'clutch' | 'consistency' | 'macro'>> = {
  EXP: { clutch: -1, consistency: -1, macro: -1 },
  JGL: { clutch: 0.5, consistency: -3, macro: -0.5 },
  MID: { clutch: -1.5, consistency: -1.5, macro: 1.5 },
  GOLD: { clutch: 1.5, consistency: -0.5, macro: -5 },
  ROAM: { clutch: -1.5, consistency: -0.5, macro: 3.5 }
};
const WEIGHT = { clutch: 1, consistency: 0.85, macro: 0.65 };
const MAX_IMPACT = 8;

/** Points above or below his OVR that he is worth in a match. Centred on zero over the league. */
export function impactOf(attrs: PlayerAttributes, role: Role): number {
  const ovr = calcRoleOvr(attrs, role);
  const s = SHAPE[role];
  const sum = (Object.keys(WEIGHT) as (keyof typeof WEIGHT)[]).reduce((n, k) => n + WEIGHT[k] * (attrs[k as AttrKey] - ovr - s[k]), 0);
  return +clamp(sum, -MAX_IMPACT, MAX_IMPACT).toFixed(2);
}
export const playerImpact = (p: Player): number => (p.attrs ? impactOf(p.attrs, p.role) : 0);

/** 0 to 1, always the same for the same words. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** What his name alone makes people believe. The same bias as in what everybody sees of him (engine/scouting.ts). */
export const nameHype = (p: Player): number => (hash01(`${p.id}:ovr`) - 0.5) * 4;

function spotlight(p: Player): number {
  const s = STATE.seasonStats?.players[p.id];
  const last = STATE.statsArchive?.[p.id]?.slice(-1)[0];
  const g = s && s.g >= 8 ? { n: s.g, mvp: s.mvp } : last ? { n: last.g, mvp: last.mvp } : null;
  return g ? clamp((g.mvp / Math.max(1, g.n) - 0.1) * 9, -0.7, 2) : 0;
}

/** Points the market adds to or takes from his real level. */
export function hype(p: Player): number {
  const club = p.tier === 'MPL' && p.clubId ? (5 - clubLastRank(p.clubId)) * 0.5 : p.tier === 'MDL' ? -1 : 0;
  return +clamp(nameHype(p) + club + spotlight(p), -4, 5).toFixed(2);
}
/** How good the market thinks he is. */
export const perceivedOvr = (p: Player): number => p.rating + hype(p);
