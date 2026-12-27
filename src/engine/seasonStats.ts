import type { LivePlayerStat, PerfSlot, Player, PlayerSeasonLine, Role, SeasonPlayerStat, SeasonStats, SeasonTeamStat, Team } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { getEffectiveMetaTier, getHeroByName, getHeroMetaScore, HEROES } from '../data/heroes';
import { shownSeason } from './seasonFlow';
import { logGame, resetGameLog, simulatedBans, type LoggedPlan } from './gameLog';
import { deathWeight, killWeight, pickWeighted } from './playerPerformance';

/**
 * Statistics of the MPL ID regular season: every game of every club, live or simulated.
 * They stay readable during the off-season and start again when the next season is launched.
 */

/** One player in one finished game. */
export interface BoxLine {
  id: string;
  name: string;
  role: Role;
  k: number;
  d: number;
  a: number;
  rating: number;
  heroId?: string;
}

export interface BoxSide {
  teamId: string;
  kills: number;
  deaths: number;
  turtles: number;
  lords: number;
  towers: number;
  lines: BoxLine[];
}

function toLine(season: number, p: SeasonPlayerStat, userClubId: string): PlayerSeasonLine {
  return { season, clubId: p.teamId === 'USER' ? userClubId : p.teamId, g: p.g, k: p.k, d: p.d, a: p.a, mvp: p.mvp, rating: +(p.rating / p.g).toFixed(2), heroes: p.heroes.length };
}

/** Start the statistics of a season. The season before moves to the archive of its players. */
export function resetSeasonStats(season: number): void {
  const old = STATE.seasonStats;
  const alive = new Set([...STATE.worldPlayers, ...STATE.roster].map((p) => p?.id));
  // Seasons from this one on can only belong to an earlier career
  const kept: Record<string, PlayerSeasonLine[]> = {};
  Object.entries(STATE.statsArchive ?? {}).forEach(([id, l]) => {
    const past = l.filter((x) => x.season < season);
    if (past.length && alive.has(id)) kept[id] = past;
  });
  if (old && old.season < season) {
    Object.entries(old.players).forEach(([id, p]) => {
      if (alive.has(id)) (kept[id] ??= []).push(toLine(old.season, p, old.userClubId ?? STATE.config.franchiseId));
    });
  }
  resetGameLog(season);
  STATE.statsArchive = kept;
  STATE.seasonStats = { season, userClubId: STATE.config.franchiseId, players: {}, teams: {} };
}

/** Every recorded MPL ID season of a player, newest first; the one on show included. */
export function playerSeasons(id: string): PlayerSeasonLine[] {
  const s = ensureSeasonStats();
  const now = s.players[id];
  const past = (STATE.statsArchive?.[id] ?? []).filter((x) => x.season !== s.season);
  return [...(now ? [toLine(s.season, now, s.userClubId ?? STATE.config.franchiseId)] : []), ...[...past].sort((x, y) => y.season - x.season)];
}

export function ensureSeasonStats(): SeasonStats {
  // Missing in saves from before the statistics existed
  if (!STATE.seasonStats) resetSeasonStats(shownSeason());
  return STATE.seasonStats!;
}

/** Book one regular season game. `winner` is the side whose best player is the MVP. */
export function recordSeasonGame(sides: [BoxSide, BoxSide], winner: 0 | 1): void {
  const s = ensureSeasonStats();
  const best = [...sides[winner].lines].sort((x, y) => y.rating - x.rating)[0];
  sides.forEach((side) => {
    const tm = (s.teams[side.teamId] ??= { g: 0, k: 0, d: 0, a: 0, turtles: 0, lords: 0, towers: 0 });
    tm.g++;
    tm.k += side.kills;
    tm.d += side.deaths;
    tm.a += side.lines.reduce((n, l) => n + l.a, 0);
    tm.turtles += side.turtles;
    tm.lords += side.lords;
    tm.towers += side.towers;
    side.lines.forEach((l) => {
      const p = (s.players[l.id] ??= { name: l.name, role: l.role, teamId: side.teamId, g: 0, k: 0, d: 0, a: 0, mvp: 0, rating: 0, heroes: [] });
      p.teamId = side.teamId;
      p.role = l.role;
      p.g++;
      p.k += l.k;
      p.d += l.d;
      p.a += l.a;
      p.rating = +(p.rating + l.rating).toFixed(1);
      if (l === best) p.mvp++;
      if (l.heroId && !p.heroes.includes(l.heroId)) p.heroes.push(l.heroId);
    });
  });
}

const lineId = (p: Player | null | undefined, teamId: string, name: string): string => p?.id ?? `${teamId}:${name}`;

/** The lines of a game that was played live. */
export function liveLines(stats: LivePlayerStat[], starters: (Player | null)[], teamId: string): BoxLine[] {
  return stats.map((x, i) => ({ id: lineId(starters[i], teamId, x.name), name: starters[i]?.baseName ?? x.name, role: x.role, k: x.k, d: x.d, a: x.a, rating: x.rating, heroId: x.heroId ?? (x.heroName ? getHeroByName(x.heroName)?.id : undefined) }));
}

/** The heroes a player is comfortable with: his signatures first, then as many others as his hero pool allows. */
function comfortHeroes(p: Player | null | undefined, name: string, role: Role): string[] {
  const own = (p?.signatureHeroes ?? []).map((n) => getHeroByName(n)?.id).filter((x): x is string => Boolean(x));
  const extra = Math.round(clamp(3 + ((p?.attrs?.heroPool ?? 78) - 70) * 0.4, 3, 12));
  const taste = hashSeed(`${p?.id ?? name}-${STATE.seasonNum}`);
  const others = HEROES.filter((h) => h.primaryRoles.includes(role) && !own.includes(h.id))
    .map((h) => ({ id: h.id, w: getHeroMetaScore(getEffectiveMetaTier(h, STATE.currentPatch)) + taste() * 4 }))
    .sort((x, y) => y.w - x.w)
    .slice(0, extra);
  return [...own, ...others.map((x) => x.id)];
}

export interface SimSide {
  team: Team;
  starters: (Player | null)[];
  slots: PerfSlot[];
  ratings: number[];
  kills: number;
  objMacro: number;
}

/**
 * Work out who did what in a simulated game whose winner and score are already known.
 * Same rules as the live engine for kills, deaths and assists. Uses its own random numbers,
 * so it never changes a result.
 */
export function recordSimulatedGame(sides: [SimSide, SimSide], winner: 0 | 1, gameNum: number, mins: number, plans: [LoggedPlan, LoggedPlan]): void {
  const rng = hashSeed(`BOX-${STATE.seed}-${STATE.seasonNum}-${STATE.calDay}-${sides[0].team.id}-${sides[1].team.id}-${gameNum}`);
  const picked = new Set<string>();
  const lines = sides.map((s) =>
    ROLES.map((role, i): BoxLine => {
      const p = s.starters[i];
      const listed = s.team.rosterNames?.find((n) => n.startsWith(`${role}:`))?.split(':')[1];
      const name = p?.baseName ?? listed ?? `${s.team.short} ${role}`;
      const pool = comfortHeroes(p, name, role).filter((h) => !picked.has(h));
      const heroId = pool.length ? pool[pickWeighted(pool.map((_, j) => 1 / (1 + j * 0.25)), rng)] : undefined;
      if (heroId) picked.add(heroId);
      return { id: lineId(p, s.team.id, name), name, role, k: 0, d: 0, a: 0, rating: s.ratings[i] ?? 6.5, heroId };
    })
  );
  sides.forEach((s, x) => {
    const mine = lines[x];
    const theirs = lines[1 - x];
    for (let n = 0; n < s.kills; n++) {
      const killer = pickWeighted(mine.map((l, i) => killWeight(s.slots[i], l.role, 0)), rng);
      mine[killer].k++;
      theirs[pickWeighted(theirs.map((l, i) => deathWeight(sides[1 - x].slots[i], l.role)), rng)].d++;
      pickAssists(mine.map((_, i) => s.slots[i]?.attrs.teamfight ?? 80), killer, rng).forEach((i) => mine[i].a++);
    }
  });
  // Objectives: the winner takes more of them, good macro in the jungle, mid and roam takes more still
  const w = sides[winner];
  const share = clamp(0.65 + (w.objMacro - sides[1 - winner].objMacro) * 0.015, 0.45, 0.85);
  const turtlesW = [0, 0, 0].filter(() => rng() < share).length;
  const lordsW = 1 + (rng() < 0.55 ? 1 : 0) + (rng() < 0.17 ? 1 : 0);
  const lordsL = rng() < 0.37 ? 1 + (rng() < 0.27 ? 1 : 0) : 0;
  const towersW = 7 + Math.floor(rng() * 3);
  const towersL = Math.min(8, Math.floor(rng() * 6));
  const box = sides.map((s, x): BoxSide => ({
    teamId: s.team.id,
    kills: s.kills,
    deaths: sides[1 - x].kills,
    turtles: x === winner ? turtlesW : 3 - turtlesW,
    lords: x === winner ? lordsW : lordsL,
    towers: x === winner ? towersW : towersL,
    lines: lines[x]
  }));
  recordSeasonGame([box[0], box[1]], winner);
  logGame([box[0], box[1]], winner, gameNum, mins, plans, simulatedBans(sides.map((s) => s.starters) as [(Player | null)[], (Player | null)[]], picked, rng));
}

/** Each teammate may help with a kill, good teamfighters more often: about two assists per kill on average. */
export function pickAssists(teamfight: number[], killer: number, rng: () => number): number[] {
  return teamfight.map((v, i) => (rng() < clamp(0.5 + (v - 81) * 0.018, 0.25, 0.75) ? i : -1)).filter((i) => i >= 0 && i !== killer);
}

// ===== Leaderboards =====

export type PlayerBoard = 'KILLS' | 'ASSISTS' | 'KDA' | 'DEATHS' | 'MVP' | 'HEROES';
export type TeamBoard = 'KILLS' | 'ASSISTS' | 'DEATHS' | 'LORDS' | 'TURTLES' | 'TOWERS';
export interface PlayerRow extends SeasonPlayerStat {
  id: string;
  value: number;
}
export interface TeamRow extends SeasonTeamStat {
  id: string;
  value: number;
}

export const kdaOf = (p: SeasonPlayerStat): number => (p.k + p.a) / Math.max(1, p.d);

/** An average only counts for someone who played at least 40% of the most games anybody played. */
export function kdaMinGames(): number {
  return Math.max(1, Math.ceil(Math.max(0, ...Object.values(ensureSeasonStats().players).map((p) => p.g)) * 0.4));
}

const PLAYER_VALUE: Record<PlayerBoard, (p: SeasonPlayerStat) => number> = {
  KILLS: (p) => p.k,
  ASSISTS: (p) => p.a,
  KDA: kdaOf,
  DEATHS: (p) => p.d,
  MVP: (p) => p.mvp,
  HEROES: (p) => p.heroes.length
};

/** Best first. Equal values: the higher average rating (deaths: fewer games) goes first. */
export function playerBoard(board: PlayerBoard, top = 5): PlayerRow[] {
  const min = board === 'KDA' ? kdaMinGames() : 1;
  return Object.entries(ensureSeasonStats().players)
    .filter(([, p]) => p.g >= min)
    .map(([id, p]) => ({ ...p, id, value: PLAYER_VALUE[board](p) }))
    .filter((p) => p.value > 0)
    .sort((x, y) => y.value - x.value || (board === 'DEATHS' ? x.g - y.g : y.rating / y.g - x.rating / x.g))
    .slice(0, top);
}

const TEAM_VALUE: Record<TeamBoard, (t: SeasonTeamStat) => number> = {
  KILLS: (t) => t.k,
  ASSISTS: (t) => t.a,
  DEATHS: (t) => t.d,
  LORDS: (t) => t.lords,
  TURTLES: (t) => t.turtles,
  TOWERS: (t) => t.towers
};

/** Best first. Equal values: whoever needed fewer games. */
export function teamBoard(board: TeamBoard, top = 5): TeamRow[] {
  return Object.entries(ensureSeasonStats().teams)
    .map(([id, t]) => ({ ...t, id, value: TEAM_VALUE[board](t) }))
    .filter((t) => t.value > 0)
    .sort((x, y) => y.value - x.value || x.g - y.g)
    .slice(0, top);
}

/** Games in the table that were played before statistics were recorded (older saves). */
export function unrecordedGames(): number {
  const played = STATE.teams.reduce((n, x) => n + x.gameW + x.gameL, 0) / 2;
  const booked = Object.values(ensureSeasonStats().teams).reduce((n, x) => n + x.g, 0) / 2;
  return Math.max(0, Math.round(played - booked));
}
