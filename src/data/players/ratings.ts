import type { AttrKey, PlayerAttributes, Role } from '../../types';
import { STATS, TOP_HEROES, type League, type StatLine } from './stats2026';

/**
 * Ability from a player's own play, not from where his club finished. Every number is compared with players of the
 * same lane in the same league, most of the team's level is taken out (a good player of a weak team must stand out,
 * a passenger in a strong one must not hide), and few games count for little.
 *
 *   level      = this season's play; the career estimate only fills in where games are missing
 *   attributes = how he gets there: kills and survival are mechanics, taking part and surviving are macro, ...
 */

/** Level of an average regular of the league, and what one standard deviation is worth. */
const LEVEL: Record<League, [number, number]> = { MPL_ID: [80, 5.6], MPL_PH: [82, 5.4], MPL_MY: [79, 5], MDL_ID: [72.5, 3.6] };
const SEASON_SHARE = 1;
/** Games after which half of the season share counts. */
const HALF_TRUST = 20;
/**
 * How much of the team's own level is taken out of a player's numbers. A winning team lifts the numbers of all
 * five, so without this the ratings would only repeat the table. Not all of it goes: good players do make a good team.
 */
const TEAM_CUT = 0.65;

/** Brings the best and the worst as far apart as they are among real regulars. */
const SPREAD = 1.8;

type Metric = 'k' | 'd' | 'a' | 'kp';
const METRICS: Metric[] = ['k', 'd', 'a', 'kp'];

/** What a lane is judged by. */
const LANE: Record<Role, Record<Metric, number>> = {
  EXP: { k: 0.2, d: 0.42, a: 0.26, kp: 0.12 },
  JGL: { k: 0.42, d: 0.3, a: 0.12, kp: 0.16 },
  MID: { k: 0.2, d: 0.36, a: 0.28, kp: 0.16 },
  GOLD: { k: 0.32, d: 0.46, a: 0.14, kp: 0.08 },
  ROAM: { k: 0.08, d: 0.42, a: 0.34, kp: 0.16 }
};

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const cap = (v: number, m: number): number => Math.max(-m, Math.min(m, v));

/** Standard scores within lane and league. Fewer deaths are better. Only regulars set the scale. */
function score(s: StatLine, m: Metric): number {
  const group = STATS.filter((x) => x.league === s.league && x.role === s.role && x.games >= 9).map((x) => x[m]);
  const avg = mean(group);
  const sd = Math.sqrt(mean(group.map((v) => (v - avg) ** 2))) || 1;
  return cap(((s[m] - avg) / sd) * (m === 'd' ? -1 : 1), 2.4);
}

const raw = new Map(STATS.map((s) => [s.ign, Object.fromEntries(METRICS.map((m) => [m, score(s, m)])) as Record<Metric, number>]));

export interface Form {
  line: StatLine;
  /** Standard scores with part of the team's level removed */
  z: Record<Metric, number>;
  /** 0 to 1 */
  trust: number;
  /** Level he played at, in OVR */
  level: number;
}

const forms = new Map<string, Form>(
  STATS.map((line) => {
    const team = STATS.filter((x) => x.team === line.team && x.league === line.league && x.games >= 9);
    const z = Object.fromEntries(METRICS.map((m) => [m, raw.get(line.ign)![m] - TEAM_CUT * mean(team.map((x) => raw.get(x.ign)![m]))])) as Record<Metric, number>;
    const w = LANE[line.role];
    // The four move together and the team is taken out, so their weighted sum spreads less than a single one
    const total = METRICS.reduce((a, m) => a + z[m] * w[m], 0) * SPREAD;
    const [base, step] = LEVEL[line.league];
    return [line.ign, { line, z, trust: line.games / (line.games + HALF_TRUST), level: base + cap(total, 2.2) * step }];
  })
);

export const formOf = (ign: string): Form | undefined => forms.get(ign);

/** OVR of a player: the career estimate moved towards what he showed this season. */
export function realLevel(ign: string, career: number): number {
  const f = forms.get(ign);
  if (!f) return career;
  // Full trust at about forty-five games
  const share = SEASON_SHARE * Math.min(1, f.trust / 0.69);
  return career * (1 - share) + f.level * share;
}

/** Points each attribute lies above or below his level, from the way he plays. Null without numbers. */
export function playShape(ign: string): Record<AttrKey, number> | null {
  const f = forms.get(ign);
  if (!f) return null;
  const { z, trust, line } = f;
  const pool = STATS.filter((x) => x.heroes && x.role === line.role && x.games >= 9);
  // Heroes seen depend on games played, so compare with the usual number for that many games
  const usual = (g: number): number => 3.1 * Math.log2(1 + g / 2);
  const extra = line.heroes ? line.heroes - usual(line.games) - mean(pool.map((x) => x.heroes! - usual(x.games))) : 0;
  const t = trust * 3.6;
  return {
    mechanics: (z.k * 0.75 + z.d * 0.25) * t,
    macro: (z.kp * 0.6 + z.d * 0.4) * t,
    teamfight: (z.a * 0.75 + z.kp * 0.25) * t,
    heroPool: cap(extra * 1.8, 9) * trust,
    clutch: (CLUTCH[ign] ?? 0) * 0.5 + z.k * 0.25 * t,
    consistency: (z.d * 0.85 + (trust - 0.6) * 1.2) * t
  };
}

/** Proven when it counted in 2026: finals, titles and awards. Half of it counts, because a title is won by five. */
const CLUTCH: Record<string, number> = {
  Shogun: 8, Nnael: 5, Finn: 5, Morenoo: 4, EMANN: 4, Joshua: 2, Aprho: 3, Jiizee: 1, Zeonn: 1, Karss: 2, Kevin: 2,
  Demonkite: 6, Kairi: 4, Kelra: 5, Kiboy: 4, 'S A N Z': 4, Nino: 3, Yazukee: 2, alekk: 2, Hijumee: 2, Arfy: 2, Widy: 5,
  Domeng: 8, Light: 4, Yue: 4, Koyl: 3, Nathzz: 3, Sanford: 6, KarlTzy: 6, Jaypee: 4, Bennyqt: 4, Hadji: 4, Flap: 2, Owgwen: 2,
  Kramm: 5, Sekys: 4, Innocent: 4, Stormie: 4, Yums: 4, 'Digimon Digi': 7, Ebioway: 3, Glenn: 3, Sanera: 4, Pheww: 6, Skylar: 2, Kyy: 4
};

export const topHeroes = (ign: string): string[] | undefined => TOP_HEROES[ign];

/** Attributes with the wanted shape whose weighted average is exactly the level. */
export function shapeAttrs(level: number, shape: Record<AttrKey, number>, weights: Record<AttrKey, number>): PlayerAttributes {
  const keys = Object.keys(weights) as AttrKey[];
  const shift = keys.reduce((a, k) => a + shape[k] * weights[k], 0);
  return Object.fromEntries(keys.map((k) => [k, Math.round(Math.max(45, Math.min(99, level + shape[k] - shift)))])) as unknown as PlayerAttributes;
}
