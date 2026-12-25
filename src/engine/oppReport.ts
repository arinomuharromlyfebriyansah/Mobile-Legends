import type { ActiveMatchState, EnemyPlan, PlanCategory, Player, Role, Team } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { GAMEPLAN_OPTS } from '../data/tactics';
import { getMatchStarters } from './playerPerformance';
import { facilityLevel, staffOf, staffSkill } from './staff';
import { getEnemyPlan, seriesKey } from './team';

/**
 * What we expect of the next opponent's plan. The analyst says how sure he is, and he can be wrong: "Membaca lawan"
 * and the video sessions decide how often he is right, "Mengolah data" how much he covers. The same questions always
 * get the same answer for one series, unless more video work improves it. Without an analyst the manager has to make
 * sense of the recordings himself, and only once there are enough of them.
 */

export type Sure = 'HIGH' | 'FAIR' | 'LOW';
export interface PlanGuess {
  cat: PlanCategory;
  /** The option he expects them to choose. */
  id: string;
  sure: Sure;
}
export interface OppReport {
  /** Null when the manager watched the recordings himself. */
  analyst: string | null;
  guesses: PlanGuess[];
  /** Whom he would press. */
  key: { role: Role; name: string } | null;
  sure: Sure;
}

const ORDER: PlanCategory[] = ['early', 'mid', 'late', 'lord'];

/** Video work from which the manager can read something without an analyst. */
export const OWN_READ_LEVEL = 40;

/** Chance that one of his reads is right. */
export const readChance = (): number => clamp(0.2 + staffSkill('ANALYST', 0) * 0.022 + (facilityLevel('ANALYTICS') - 3) * 0.03 + (STATE.scout / 100) * 0.35, 0.3, 0.96);
/** How many of their phases he covers. */
export const readCount = (): number => {
  const data = staffSkill('ANALYST', 1);
  return data >= 14 ? 4 : data >= 9 ? 3 : 2;
};
const sureOf = (p: number): Sure => (p >= 0.8 ? 'HIGH' : p >= 0.62 ? 'FAIR' : 'LOW');

export function opponentReport(opp: Team): OppReport | null {
  if (STATE.config.gameType !== 'CAREER_S18') return null;
  const who = staffOf('ANALYST')[0];
  if (!who && STATE.scout < OWN_READ_LEVEL) return null;
  const truth = getEnemyPlan(opp, 1);
  const p = readChance();
  const dice = (what: string): (() => number) => hashSeed(`READ_${seriesKey(opp)}_${what}_${STATE.seed || 'X'}`);
  const guesses = ORDER.slice(0, readCount()).map((cat): PlanGuess => {
    const rng = dice(cat);
    const right = rng() < p;
    const others = GAMEPLAN_OPTS[cat].filter((o) => o.id !== truth[cat]);
    return { cat, id: right ? truth[cat] : others[Math.floor(rng() * others.length)].id, sure: sureOf(p) };
  });
  const five = getMatchStarters(opp)
    .map((x, i) => ({ x, role: ROLES[i] }))
    .filter((e): e is { x: Player; role: Role } => Boolean(e.x))
    .sort((a, b) => b.x.rating - a.x.rating);
  const rng = dice('key');
  const star = five.length ? five[rng() < p ? 0 : Math.min(five.length - 1, 1 + Math.floor(rng() * 2))] : null;
  return { analyst: who?.name ?? null, guesses, key: star && { role: star.role, name: star.x.baseName }, sure: sureOf(p) };
}

export const guessFor = (r: OppReport | null, cat: string): PlanGuess | undefined => r?.guesses.find((g) => g.cat === cat);

/** At the start of a series his reads are held against what they really do. */
export function judgeReport(m: ActiveMatchState): void {
  const r = opponentReport(m.opp);
  if (!r?.analyst || m.context === 'PRESEASON') return;
  const key = seriesKey(m.opp);
  const season = STATE.seasonNum || 18;
  const log = STATE.analystLog?.season === season && STATE.analystLog.name === r.analyst ? STATE.analystLog : { season, name: r.analyst, right: 0, total: 0, last: '' };
  if (log.last === key) return;
  const plan: EnemyPlan = m.enemyPlan;
  STATE.analystLog = { ...log, last: key, right: log.right + r.guesses.filter((g) => plan[g.cat] === g.id).length, total: log.total + r.guesses.length };
}
