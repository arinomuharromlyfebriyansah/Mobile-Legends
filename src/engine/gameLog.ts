import type { GameLog, GameLogEntry, PlanCategory, Player, Role, TacticalStyle } from '../types';
import { STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroByName, getHeroMetaScore, HEROES } from '../data/heroes';
import { ROLES } from '../data/rosters';
import type { BoxSide } from './seasonStats';

/**
 * The record of every regular season game, ours and those between other clubs: draft, plans, length and objectives.
 * Anybody can watch these games, so nothing in here is a secret; what an analyst adds is in engine/oppReport.ts.
 */

export interface LoggedPlan {
  stance: TacticalStyle;
  early: string;
  mid: string;
  late: string;
  lord: string;
}

/** Order of the plans of one side in an entry. */
export const LOG_PHASES: PlanCategory[] = ['early', 'mid', 'late', 'lord'];
/** Games of the season before that stay readable per club. */
const KEPT = 6;
/** Below this many games of this season the last ones of the season before still count. */
const ENOUGH = 3;

export function resetGameLog(season: number): void {
  const old = STATE.gameLog;
  const count: Record<string, number> = {};
  const before =
    old && old.season === season - 1
      ? [...old.games]
          .reverse()
          .filter((x) => {
            const keep = x.teams.some((id) => (count[id] ?? 0) < KEPT);
            if (keep) x.teams.forEach((id) => (count[id] = (count[id] ?? 0) + 1));
            return keep;
          })
          .reverse()
      : [];
  STATE.gameLog = { season, games: [], before };
}

function ensure(): GameLog {
  if (!STATE.gameLog) resetGameLog(STATE.seasonStats?.season ?? (STATE.seasonNum || 18));
  return STATE.gameLog!;
}

export function logGame(sides: [BoxSide, BoxSide], winner: 0 | 1, g: number, mins: number, plans: [LoggedPlan, LoggedPlan], bans: [string[], string[]]): void {
  const each = <T>(f: (s: BoxSide, i: 0 | 1) => T): [T, T] => [f(sides[0], 0), f(sides[1], 1)];
  ensure().games.push({
    day: STATE.calDay,
    g,
    teams: each((s) => s.teamId),
    winner,
    mins: Math.round(mins),
    kills: each((s) => s.kills),
    turtles: each((s) => s.turtles),
    lords: each((s) => s.lords),
    players: each((s) => s.lines.map((l) => l.id)),
    picks: each((s) => s.lines.map((l) => l.heroId ?? '')),
    lines: each((s) => s.lines.map((l) => [l.k, l.d, l.a, +l.rating.toFixed(1)])),
    bans,
    stance: each((_, i) => plans[i].stance),
    plans: each((_, i) => LOG_PHASES.map((c) => plans[i][c as 'early']))
  });
}

/** The bans of a simulated game: the strongest heroes of the patch and the favourites of the men opposite. */
export function simulatedBans(starters: [(Player | null)[], (Player | null)[]], picked: Set<string>, rng: () => number): [string[], string[]] {
  const gone = new Set(picked);
  const out: [string[], string[]] = [[], []];
  const favourite = starters.map((five) => new Set(five.flatMap((p) => (p?.signatureHeroes ?? []).map((n) => getHeroByName(n)?.id))));
  const value = HEROES.map((h) => ({ id: h.id, w: getHeroMetaScore(getEffectiveMetaTier(h, STATE.currentPatch)) * 2.4 }));
  for (let n = 0; n < 10; n++) {
    const side = (n % 2) as 0 | 1;
    const best = value.filter((h) => !gone.has(h.id)).reduce<{ id: string; w: number } | null>((a, h) => {
      const w = h.w + (favourite[1 - side].has(h.id) ? 5.5 : 0) + rng() * 5;
      return !a || w > a.w ? { id: h.id, w } : a;
    }, null);
    if (!best) break;
    gone.add(best.id);
    out[side].push(best.id);
  }
  return out;
}

// ===== What the record says about one club =====

export interface HeroRecord {
  heroId: string;
  g: number;
  w: number;
  role: Role;
}
export interface PlanHabit {
  cat: PlanCategory;
  id: string;
  g: number;
  of: number;
}
export interface ClubRecord {
  games: GameLogEntry[];
  /** The games are partly from the season before. */
  old: boolean;
  wins: number;
  avgMins: number;
  /** Games shorter than the league's middle value, and the others. */
  split: number;
  short: { g: number; w: number };
  long: { g: number; w: number };
  /** Share of the Turtles and Lords in their games. */
  turtles: number;
  lords: number;
  picks: HeroRecord[];
  /** What they ban, and what others ban against them. */
  bans: { heroId: string; g: number }[];
  banned: { heroId: string; g: number }[];
  habits: PlanHabit[];
  stances: { id: TacticalStyle; g: number }[];
}

export const sideOf = (x: GameLogEntry, teamId: string): 0 | 1 => (x.teams[0] === teamId ? 0 : 1);
export const wonBy = (x: GameLogEntry, teamId: string): boolean => sideOf(x, teamId) === x.winner;

/** Games of a club, oldest first, helped out by last season's while this one is young. */
export function gamesOf(teamId: string): { games: GameLogEntry[]; old: boolean } {
  const log = STATE.gameLog;
  if (!log) return { games: [], old: false };
  const mine = (l: GameLogEntry[]): GameLogEntry[] => l.filter((x) => x.teams.includes(teamId));
  const now = mine(log.games);
  if (now.length >= ENOUGH) return { games: now, old: false };
  const before = mine(log.before);
  return { games: [...before, ...now], old: before.length > 0 };
}

const tally = (ids: string[]): { heroId: string; g: number }[] => {
  const n: Record<string, number> = {};
  ids.filter(Boolean).forEach((id) => (n[id] = (n[id] ?? 0) + 1));
  return Object.entries(n)
    .map(([heroId, g]) => ({ heroId, g }))
    .sort((a, b) => b.g - a.g);
};

/** The middle length of the season's games. */
export function leagueLength(): number {
  const all = [...(STATE.gameLog?.games ?? []), ...(STATE.gameLog?.before ?? [])].map((x) => x.mins).sort((a, b) => a - b);
  return all.length ? all[Math.floor(all.length / 2)] : 17;
}

export function clubRecord(teamId: string): ClubRecord {
  const { games, old } = gamesOf(teamId);
  const split = leagueLength();
  const count = (l: GameLogEntry[]): { g: number; w: number } => ({ g: l.length, w: l.filter((x) => wonBy(x, teamId)).length });
  const share = (key: 'turtles' | 'lords'): number => {
    const own = games.reduce((n, x) => n + x[key][sideOf(x, teamId)], 0);
    const all = games.reduce((n, x) => n + x[key][0] + x[key][1], 0);
    return all ? own / all : 0;
  };
  const picks = new Map<string, HeroRecord>();
  games.forEach((x) =>
    x.picks[sideOf(x, teamId)].forEach((heroId, i) => {
      if (!heroId) return;
      const r = picks.get(heroId) ?? { heroId, g: 0, w: 0, role: ROLES[i] };
      r.g++;
      if (wonBy(x, teamId)) r.w++;
      picks.set(heroId, r);
    })
  );
  const habits = LOG_PHASES.map((cat, i): PlanHabit | null => {
    const top = tally(games.map((x) => x.plans[sideOf(x, teamId)][i]))[0];
    return top ? { cat, id: top.heroId, g: top.g, of: games.length } : null;
  }).filter((x): x is PlanHabit => Boolean(x));
  return {
    games,
    old,
    wins: count(games).w,
    avgMins: games.length ? games.reduce((n, x) => n + x.mins, 0) / games.length : 0,
    split,
    short: count(games.filter((x) => x.mins < split)),
    long: count(games.filter((x) => x.mins >= split)),
    turtles: share('turtles'),
    lords: share('lords'),
    picks: [...picks.values()].sort((a, b) => b.g - a.g || b.w - a.w),
    bans: tally(games.flatMap((x) => x.bans[sideOf(x, teamId)])),
    banned: tally(games.flatMap((x) => x.bans[1 - sideOf(x, teamId)])),
    habits,
    stances: tally(games.map((x) => x.stance[sideOf(x, teamId)])).map((x) => ({ id: x.heroId as TacticalStyle, g: x.g }))
  };
}

/** Heroes a player used in recorded games, most often first. */
export function heroesOf(playerId: string): { heroId: string; g: number }[] {
  const log = STATE.gameLog;
  if (!log) return [];
  return tally([...log.before, ...log.games].flatMap((x) => x.players.flatMap((five, s) => five.flatMap((id, i) => (id === playerId ? [x.picks[s][i]] : [])))));
}

/** Our games against a club, newest first. */
export function meetings(teamId: string): GameLogEntry[] {
  const log = STATE.gameLog;
  return log ? [...log.before, ...log.games].filter((x) => x.teams.includes('USER') && x.teams.includes(teamId)).reverse() : [];
}
