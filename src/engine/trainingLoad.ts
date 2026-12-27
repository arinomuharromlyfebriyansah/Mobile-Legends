import type { Player, TrainSessionId } from '../types';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { TRAIN_SESSIONS } from '../data/tactics';
import { getDayPlan, getUserMatchOnDay, nightRecovery, playedToday, sessionStamina } from './calendar';
import { DURABILITY, durabilityLevel } from './fitness';
import { knockoutOn } from './knockout';
import { GAME_STAMINA } from './playerReport';

/**
 * How hard a day is and what it leaves in the players' bodies.
 *
 * The forecast walks through the days with the same numbers the game itself uses, so what the
 * calendar shows is what happens, except for the length of a series, which nobody knows before.
 */

export type LoadLevel = 'REST' | 'LIGHT' | 'MEDIUM' | 'HEAVY';

/** Games a series usually takes. */
const seriesGames = (bestOf: number): number => (bestOf + 2) / 2;

/** Stamina a day takes, before the night. Below zero it gives some back. */
export function dayLoad(sessions: TrainSessionId[], games = 0): number {
  return -sessions.reduce((sum, id) => sum + TRAIN_SESSIONS[id].stam, 0) + Math.round(games * GAME_STAMINA);
}

/** A series is never a light day, however quiet the morning was. */
export const loadLevel = (load: number, match = false): LoadLevel => (match ? (load <= 17 ? 'MEDIUM' : 'HEAVY') : load <= 0 ? 'REST' : load <= 9 ? 'LIGHT' : load <= 17 ? 'MEDIUM' : 'HEAVY');

export interface DayForecast {
  day: number;
  load: number;
  level: LoadLevel;
  match: boolean;
  /** Average stamina of the first five in the morning and in the evening. */
  from: number;
  to: number;
  /** Whose body reaches its limit that evening, most tired first. */
  risk: Player[];
}

/** What a day holds for our club: its sessions and the games of a series. */
function programme(day: number): { sessions: TrainSessionId[]; games: number } {
  const ko = knockoutOn(day);
  if (ko?.user) return { sessions: [], games: seriesGames(ko.user.bo) };
  const [am, pm] = getDayPlan(day);
  return getUserMatchOnDay(day) ? { sessions: [am], games: seriesGames(3) } : { sessions: [am, pm], games: 0 };
}

/** From today to `until`. `swap` tries another session without changing the plan. */
export function forecast(until: number, swap?: { day: number; slot: 0 | 1; id: TrainSessionId }): Map<number, DayForecast> {
  const out = new Map<number, DayForecast>();
  const squad = STATE.roster.map((p, i) => ({ p, i, stam: p?.stamina ?? 92 })).filter((x): x is { p: Player; i: number; stam: number } => x.p !== null);
  if (!squad.length) return out;
  const five = squad.filter((x) => x.i < 5);
  const average = (): number => Math.round(five.reduce((sum, x) => sum + x.stam, 0) / Math.max(1, five.length));
  const add = (x: { stam: number }, v: number): void => {
    x.stam = clamp(Math.round(x.stam + v), 20, 100);
  };
  for (let day = STATE.calDay; day <= until; day++) {
    // On holiday, and after a series that is already over, only the night is left
    if (day >= 0 && !(day === STATE.calDay && playedToday())) {
      const { sessions, games } = programme(day);
      if (swap?.day === day && sessions[swap.slot]) sessions[swap.slot] = swap.id;
      const from = average();
      squad.forEach((x) => {
        sessions.forEach((id) => add(x, sessionStamina(x.p, x.i, id)));
        if (games) add(x, x.i < 5 ? -games * GAME_STAMINA : games * 6);
      });
      const load = dayLoad(sessions, games);
      out.set(day, {
        day,
        load,
        level: loadLevel(load, games > 0),
        match: games > 0,
        from,
        to: average(),
        // Bodies give in at work, not on a day off
        risk: load > 0 ? squad.filter((x) => (x.i < 5 || !games) && x.stam <= DURABILITY[durabilityLevel(x.p)].limit).sort((a, b) => a.stam - b.stam).map((x) => x.p) : []
      });
    }
    squad.forEach((x) => add(x, nightRecovery(x.i)));
  }
  return out;
}
