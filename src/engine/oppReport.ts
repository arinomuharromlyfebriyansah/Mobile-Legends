import type { EnemyPlan, MatchContext, PlanCategory, Player, Role, Team } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { GAMEPLAN_OPTS } from '../data/tactics';
import { getMatchStarters } from './playerPerformance';
import { facilityLevel, staffOf, staffSkill } from './staff';
import { reportStage, videoWork, workDone, type ReportStage } from './oppScout';
import { getEnemyPlan, seriesKey, STYLE_PLANS } from './team';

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
  stage: ReportStage;
  guesses: PlanGuess[];
  /** Whom he would press. */
  key: { role: Role; name: string } | null;
  sure: Sure;
}

const ORDER: PlanCategory[] = ['early', 'mid', 'late', 'lord'];

/** Video work from which the manager can read something without an analyst. */
export const OWN_READ_LEVEL = 40;

/** How much less is known at a stage, and how much a report suffers when no work went into it. */
const STAGE_LOSS: Record<ReportStage, number> = { EARLY: 0.2, FULL: 0.06, FINAL: 0 };
const NO_WORK_LOSS = 0.16;

/** Chance that one of his reads is right. */
export function readChance(opp: Team, stage: ReportStage = reportStage(opp) ?? 'FINAL'): number {
  const key = seriesKey(opp);
  const idle = staffOf('ANALYST').length ? (1 - workDone(key)) * NO_WORK_LOSS : 0;
  return clamp(0.42 + staffSkill('ANALYST', 0) * 0.022 + (facilityLevel('ANALYTICS') - 3) * 0.03 + (videoWork(key) / 100) * 0.25 - STAGE_LOSS[stage] - idle, 0.3, 0.96);
}
/** How many of their phases he covers. The early report only touches on two. */
export const readCount = (stage: ReportStage = 'FINAL'): number => {
  const data = staffSkill('ANALYST', 1);
  return stage === 'EARLY' ? 2 : data >= 14 ? 4 : data >= 9 ? 3 : 2;
};
const sureOf = (p: number): Sure => (p >= 0.8 ? 'HIGH' : p >= 0.62 ? 'FAIR' : 'LOW');

/** Null while nobody has looked at them: the match is more than two weeks away, or there is no analyst. */
export function opponentReport(opp: Team): OppReport | null {
  if (STATE.config.gameType !== 'CAREER_S18') return null;
  const stage = reportStage(opp);
  if (!stage) return null;
  const key = seriesKey(opp);
  const who = staffOf('ANALYST')[0];
  if (!who && videoWork(key) < OWN_READ_LEVEL) return null;
  const truth = getEnemyPlan(opp, 1);
  const usual = STYLE_PLANS[opp.style || 'BALANCED'];
  const p = readChance(opp, stage);
  const dice = (what: string): (() => number) => hashSeed(`READ_${key}_${what}_${STATE.seed || 'X'}`);
  const guesses = ORDER.slice(0, readCount(stage)).map((cat): PlanGuess => {
    const rng = dice(cat);
    const right = rng() < p;
    const others = GAMEPLAN_OPTS[cat].filter((o) => o.id !== truth[cat]);
    // When he misses that they leave their usual way, he expects the usual way
    const wrong = usual[cat] !== truth[cat] ? usual[cat] : others[Math.floor(rng() * others.length)].id;
    return { cat, id: right ? truth[cat] : wrong, sure: sureOf(p) };
  });
  const five = getMatchStarters(opp)
    .map((x, i) => ({ x, role: ROLES[i] }))
    .filter((e): e is { x: Player; role: Role } => Boolean(e.x))
    .sort((a, b) => b.x.rating - a.x.rating);
  const rng = dice('key');
  const star = five.length ? five[rng() < p ? 0 : Math.min(five.length - 1, 1 + Math.floor(rng() * 2))] : null;
  return { analyst: who?.name ?? null, stage, guesses, key: star && { role: star.role, name: star.x.baseName }, sure: sureOf(p) };
}

export const guessFor = (r: OppReport | null, cat: string): PlanGuess | undefined => r?.guesses.find((g) => g.cat === cat);

/** At the start of a series his reads are held against what they really do. */
export function judgeReport(opp: Team, plan: EnemyPlan, context: MatchContext): void {
  const r = opponentReport(opp);
  if (!r?.analyst || context === 'PRESEASON') return;
  const key = seriesKey(opp);
  const season = STATE.seasonNum || 18;
  const log = STATE.analystLog?.season === season && STATE.analystLog.name === r.analyst ? STATE.analystLog : { season, name: r.analyst, right: 0, total: 0, last: '' };
  if (log.last === key) return;
  STATE.analystLog = { ...log, last: key, right: log.right + r.guesses.filter((g) => plan[g.cat] === g.id).length, total: log.total + r.guesses.length };
}
