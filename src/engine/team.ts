import type {
  ActiveMatchState,
  MatchFactorKey,
  EnemyPlan,
  GameResultRecord,
  MatchContext,
  PlanCategory,
  Player,
  Role,
  SeriesResult,
  TacticalMatchup,
  TacticalStyle,
  Team,
  TeamStats,
  WeekRounds
} from '../types';
import { getLang, L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { S18_FIXTURES } from '../data/fixtures';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { GAMEPLAN_OPTS } from '../data/tactics';
import { getAiSideMods } from './aiClubs';
import { aiMatchStance, recordAiPlayerGame } from './aiWorld';
import { isBigGame, pressurePower } from './pressure';
import { settlingLoss } from './settling';
import { attributeEdge, buildTeamPerfProfile, getMatchStarters, quickSimGameRating } from './playerPerformance';
import { calcRoleOvr, generatePlayerAttrs, generatePlayerBio } from './ovr';
import { exPlayerEdge, exPlayersOf } from './exPlayers';
import { instructionEdge, targetEdge, teamInstructions } from './playerInstructions';
import { recordMatchLog } from './matchAnalysis';
import type { LoggedPlan } from './gameLog';
import { upcomingFixture } from './oppScout';
import { recordSimulatedGame } from './seasonStats';

/**
 * Temperature of the power-difference → single-game win probability curve used by every
 * simulated game (quick sim, Pre-Season Cup, MDL). Higher = more upsets. 7.5 means a
 * 16-point favourite (ONIC vs Geek Fam) still drops ~1 game in 10, closer to Football
 * Manager's unpredictability than the old 4.2 (~1 in 50). The live engine is calibrated
 * against this curve (scripts/live-calibration.mts).
 */
export const GAME_WIN_TEMP = 7.5;

/** Single-game win probability for side A from the power difference (A − B). */
export function gameWinProb(diff: number): number {
  return 1 / (1 + Math.exp(-diff / GAME_WIN_TEMP));
}

/**
 * Morale & sharpness dynamics (shared by user players and AI clubs).
 * Gains shrink as values approach 100, losses apply in full, and every day both drift back
 * toward a baseline — so they reflect recent results/match load instead of sitting at 100.
 */
export const MORALE_BASE = 62;
/** Series result morale swing: losses sting more than wins lift. */
export const MORALE_WIN = 6;
export const MORALE_LOSS = -8;
export const SHARPNESS_BASE = 55;
/** Training affects morale less than results do. */
export const TRAINING_MORALE_SCALE = 0.5;

export function addMorale(cur: number, delta: number): number {
  const eff = delta > 0 ? delta * clamp((100 - cur) / 40, 0.1, 1) : delta;
  return clamp(Math.round(cur + eff), 15, 100);
}

export function addSharpness(cur: number, delta: number): number {
  const eff = delta > 0 ? delta * clamp((100 - cur) / 35, 0.1, 1) : delta;
  return clamp(Math.round(cur + eff), 20, 100);
}

/** One day of drift toward the baselines (called once per calendar day). */
export function driftMorale(cur: number, baseShift = 0): number {
  return clamp(Math.round(cur + (MORALE_BASE + baseShift - cur) * 0.1), 15, 100);
}

export function driftSharpness(cur: number): number {
  return clamp(Math.round(cur + (SHARPNESS_BASE - cur) * 0.08), 20, 100);
}

export function initPlayerDyn(p: Player | null): Player | null {
  if (!p) return p;
  if (p.stamina === undefined) p.stamina = 92;
  if (p.fatigue === undefined) p.fatigue = 100 - p.stamina;
  if (p.morale === undefined) p.morale = 74;
  if (p.sharpness === undefined) p.sharpness = 62;
  if (p.trainBonus === undefined) p.trainBonus = 0;
  if (p.indivFocus === undefined) p.indivFocus = 'NONE';
  if (!p.formHistory) p.formHistory = [];
  if (!p.seasonRatings) p.seasonRatings = [];
  if (p.gamesPlayed === undefined) p.gamesPlayed = 0;
  if (!p.nationality) p.nationality = 'ID';
  if (!p.secondaryRoles) p.secondaryRoles = [];
  if (!p.signatureHeroes) p.signatureHeroes = [];
  if (!p.attrs) p.attrs = generatePlayerAttrs(p);
  if (p.age === undefined || p.potential === undefined || !p.contract) {
    const bio = generatePlayerBio(p);
    if (p.age === undefined) p.age = bio.age;
    if (p.potential === undefined) p.potential = bio.potential;
    if (p.ambition === undefined) p.ambition = bio.ambition;
    if (p.loyalty === undefined) p.loyalty = bio.loyalty;
    if (!p.contract) p.contract = bio.contract;
    if (p.salary === undefined) p.salary = Math.round(p.contract.wageMonthlyIDR / 1_000_000);
    if (p.contractEnd === undefined) p.contractEnd = (STATE.seasonNum || 18) + p.contract.seasonsLeft;
  }
  return p;
}

export type RatingPartId = 'BASE' | 'TRAINING' | 'STAMINA' | 'MORALE' | 'SHARPNESS' | 'SETTLING' | 'BURNOUT';

/** Everything that makes up a player's strength today. The profile shows these same parts. */
export function ratingParts(p: Player): { id: RatingPartId; value: number }[] {
  const base = p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
  const stamina = p.stamina ?? 92;
  const fatigue = 100 - stamina;
  let stam = 0;
  if (stamina >= 85) stam = 0.4;
  else if (fatigue >= 75) stam = -base * (0.06 + ((fatigue - 75) / 25) * 0.06); // Rule 03: -6% to -12%
  else if (stamina < 65) stam = -(65 - stamina) * 0.12;
  return [
    { id: 'BASE', value: base },
    { id: 'TRAINING', value: p.trainBonus || 0 },
    { id: 'STAMINA', value: stam },
    { id: 'MORALE', value: moraleMod(base, p.morale ?? 74) },
    { id: 'SHARPNESS', value: sharpnessMod(p.sharpness ?? 62) },
    { id: 'SETTLING', value: -settlingLoss(p) },
    // Active Burnout / Wrist Strain penalty
    { id: 'BURNOUT', value: (p.burnoutDays ?? 0) > 0 ? -6.5 : 0 }
  ];
}

export function effRating(p: Player | null): number {
  if (!p) return 75;
  if (p.stamina === undefined) return p.rating;
  return +ratingParts(p).reduce((a, x) => a + x.value, 0).toFixed(1);
}

/** Points lost by playing in a lane that is not his own. */
export function offRolePenalty(p: Player, role: Role): number {
  if (p.role === role) return 0;
  if (p.secondaryRoles?.includes(role)) return 3;
  return STATE.coach?.perkId === 'FLEX' ? 5 : 10;
}

const moraleMod = (baseOvr: number, morale: number): number => baseOvr * ((morale - 55) / 45) * 0.04;
const sharpnessMod = (sharpness: number): number => ((sharpness - 60) / 40) * 1.0;

/** Rule 02: morale applies a -4%..+4% modifier; sharpness adds up to +1.0. Shared by user & AI. */
export function moraleSharpnessMod(baseOvr: number, morale: number, sharpness: number): number {
  return moraleMod(baseOvr, morale) + sharpnessMod(sharpness);
}

/** Effective rating from club-level dynamics (used for AI clubs, which are tracked per club). */
export function dynamicEffRating(baseOvr: number, morale: number, sharpness: number, trainBonus: number): number {
  return baseOvr + trainBonus + moraleSharpnessMod(baseOvr, morale, sharpness);
}

/** Team chemistry (0..100) converted to team power. Shared by user & AI. */
export function chemistryPower(chemistry: number, coachPerk: string | null): number {
  let chem = (chemistry / 100) * 9.5;
  if (coachPerk === 'CHEM') chem = chem * 1.3 + 1.2;
  return Math.min(13, +chem.toFixed(1));
}

/** Bonus when starters' natural styles match the team's stance. Shared by user & AI. */
export function styleBonusFor(styles: TacticalStyle[], stance: TacticalStyle): number {
  const matching = styles.filter((st) => st === stance).length;
  let bonus = matching >= 3 ? 2.5 : matching === 2 ? 1.2 : 0;
  if (stance === 'BALANCED') bonus += 1.0;
  return +bonus.toFixed(1);
}

export function avgForm(p: Player | null): string {
  if (!p || !p.formHistory || !p.formHistory.length) return '-';
  const s = p.formHistory.reduce((a, b) => a + b, 0) / p.formHistory.length;
  return s.toFixed(1);
}

export function moraleBadge(m: number): { txt: string; cls: string } {
  if (m >= 85) return { txt: L('On Fire', 'Inspired'), cls: 'green' };
  if (m >= 70) return { txt: L('Percaya Diri', 'Confident'), cls: 'cyan' };
  if (m >= 52) return { txt: L('Stabil', 'Okay'), cls: '' };
  if (m >= 36) return { txt: L('Ragu', 'Low'), cls: 'gold' };
  return { txt: L('Tilt', 'Tilted'), cls: 'red' };
}

export function stamColor(s: number): string {
  if (s >= 75) return 'var(--green)';
  if (s >= 55) return 'var(--gold)';
  return 'var(--red)';
}

export function evalPhaseMatchup(cat: PlanCategory, myId: string, enId: string): TacticalMatchup {
  const list = GAMEPLAN_OPTS[cat];
  const my = list.find((x) => x.id === myId);
  const en = list.find((x) => x.id === enId);
  if (my && my.beats === enId) return { bonus: 2.6, note: L('Unggul gaya main', 'Tactic Counter!') };
  if (en && en.beats === myId) return { bonus: -2.0, note: L('Kalah gaya main', 'Countered!') };
  return { bonus: 0, note: L('Seimbang', 'Even') };
}

/**
 * One series against this opponent: the same from the day the season is drawn up until its first game, so that a report
 * written two weeks ahead is about the plan they will really use. A cup game is a series of its own.
 */
export function seriesKey(opp: Team, context: MatchContext | undefined = STATE.match?.opp.id === opp.id ? STATE.match.context : undefined): string {
  const us = STATE.teams.find((x) => x.isUser);
  const played = us ? us.wins + us.losses : 0;
  const knockout = Boolean(STATE.playoffs || STATE.intl);
  const nth = context === 'PRESEASON' ? 'CUP' : knockout ? played : (upcomingFixture(opp.id)?.nth ?? played);
  return `${STATE.seasonNum || 18}_${opp.id}_${nth}_${STATE.playoffs?.round ?? '-'}_${STATE.intl?.round ?? '-'}`;
}
/** How often a coach leaves the textbook of his style in one phase, so that his plan has to be read and not looked up. */
const OWN_IDEA = 0.35;

export function getEnemyPlan(opp: Team, gameNum = 1, context?: MatchContext): EnemyPlan {
  let focusRole: Role = 'GOLD';
  if (opp.roleRatings) {
    const entries = Object.entries(opp.roleRatings) as [Role, number][];
    const top = entries.sort((a, b) => b[1] - a[1])[0];
    if (top) focusRole = top[0];
  }
  return { ...planFor(opp.style || 'BALANCED', seriesKey(opp, context)), focusRole, gameNum };
}

/** The textbook plan of each style. */
export const STYLE_PLANS: Record<TacticalStyle, Omit<EnemyPlan, 'focusRole' | 'gameNum'>> = {
  AGGRO: { stance: 'AGGRO', early: 'INVADE', mid: 'GROUP', late: 'PICK', turtle: 'CONTEST', lord: 'BURST' },
  OBJ: { stance: 'OBJ', early: 'GANK', mid: 'TEMPO', late: 'FRONT', turtle: 'DANCE', lord: 'DANCE' },
  SCALE: { stance: 'SCALE', early: 'FREEZE', mid: 'SPLIT', late: 'HIGHGROUND', turtle: 'TRADE', lord: 'SPLIT' },
  BALANCED: { stance: 'BALANCED', early: 'PLATES', mid: 'PICK', late: 'FRONT', turtle: 'DANCE', lord: 'CONTEST_TF' }
};

/** The plan of a coach for one series: his style, with an idea of his own now and then. */
export function planFor(style: TacticalStyle, key: string): Omit<EnemyPlan, 'focusRole' | 'gameNum'> {
  const plan = { ...STYLE_PLANS[style] };
  if (STATE.config.gameType === 'CAREER_S18')
    (['early', 'mid', 'late', 'turtle', 'lord'] as const).forEach((cat) => {
      const rng = hashSeed(`PLAN_${key}_${cat}_${STATE.seed || 'X'}`);
      if (rng() < OWN_IDEA) plan[cat] = GAMEPLAN_OPTS[cat][Math.floor(rng() * GAMEPLAN_OPTS[cat].length)].id;
    });
  return plan;
}

/** What a side played in a simulated game, for the record. */
function loggedPlan(tm: Team, foe: Team, stance: TacticalStyle, gameNum: number): LoggedPlan {
  if (tm.isUser) return { stance, ...STATE.plan };
  if (foe.isUser) return { ...getEnemyPlan(tm, gameNum), stance };
  return { ...planFor(tm.style || 'BALANCED', `${STATE.seasonNum || 18}_${tm.id}_${foe.id}_${STATE.calDay}`), stance };
}

export function adaptEnemyPlan(m: ActiveMatchState, lastGame: GameResultRecord | null): void {
  const ep: EnemyPlan = { ...m.enemyPlan };
  const rng = STATE.rng;
  if (lastGame && lastGame.winner === 'USER') {
    const counterStance: Record<TacticalStyle, TacticalStyle> = {
      AGGRO: 'OBJ',
      OBJ: 'SCALE',
      SCALE: 'AGGRO',
      BALANCED: rng() < 0.5 ? 'OBJ' : 'AGGRO'
    };
    if (rng() < 0.65) ep.stance = counterStance[STATE.stance];
    const findCounter = (cat: 'early' | 'mid' | 'late', targetId: string): string => {
      const c = GAMEPLAN_OPTS[cat].find((x) => x.beats === targetId);
      return c ? c.id : ep[cat];
    };
    if (rng() < 0.55) ep.early = findCounter('early', STATE.plan.early);
    if (rng() < 0.55) ep.mid = findCounter('mid', STATE.plan.mid);
    if (rng() < 0.55) ep.late = findCounter('late', STATE.plan.late);
    if ((lastGame.uLords ?? 0) > (lastGame.oLords ?? 0)) ep.lord = rng() < 0.5 ? 'CONTEST_TF' : 'DANCE';
    if ((lastGame.uTurtles ?? 0) > (lastGame.oTurtles ?? 0)) ep.turtle = rng() < 0.5 ? 'DANCE' : 'TRADE';
  } else if (rng() < 0.3) {
    ep.lord = GAMEPLAN_OPTS.lord[Math.floor(rng() * 4)].id;
  }
  m.enemyPlan = ep;
}

/** Rating of a lane without a player, shown until the manager or his assistant fills it */
const EMPTY_LANE = 55;

export function calcUserTeamStats(): TeamStats {
  const starters = STATE.roster.slice(0, 5);
  const filled = starters.filter((p): p is Player => p !== null);
  if (filled.length === 0) {
    return { base: 0, chem: 0, penalty: 0, styleBonus: 0, total: 0, roleRatings: {} };
  }

  const coachPerk = STATE.coach ? STATE.coach.perkId : null;
  let sumRating = 0;
  let totalPenalty = 0;
  const roleRatings: Partial<Record<Role, number>> = {};
  const orgCount: Record<string, number> = {};
  const seasonCount: Record<number, number> = {};

  starters.forEach((p, idx) => {
    const reqRole = ROLES[idx];
    if (!p) {
      roleRatings[reqRole] = STATE.config.gameType === 'CAREER_S18' ? EMPTY_LANE : 75;
      return;
    }
    let eff = effRating(p);
    if (p.role !== reqRole) {
      const pen = offRolePenalty(p, reqRole);
      eff -= pen;
      totalPenalty += pen;
    }
    if (coachPerk === 'MONEYBALL' && p.rating < 86) eff += 1.3;
    sumRating += eff;
    roleRatings[reqRole] = eff;
    orgCount[p.orgId] = (orgCount[p.orgId] || 0) + 1;
    seasonCount[p.season] = (seasonCount[p.season] || 0) + 1;
  });

  // Nobody in a lane is worse than anybody out of position
  const missing = STATE.config.gameType === 'CAREER_S18' ? 5 - filled.length : 0;
  const base = (sumRating + missing * EMPTY_LANE) / (filled.length + missing);

  let chem = 0;
  if (STATE.config.gameType === 'CAREER_S18') {
    // Rule 02 Sec 5: Dynamic Team Chemistry (0..100) grown via matches & synergy scrims
    const dynChem = typeof STATE.teamChemistry === 'number' ? STATE.teamChemistry : 72;
    chem = chemistryPower(dynChem, coachPerk);
  } else {
    Object.values(orgCount).forEach((cnt) => {
      if (cnt === 2) chem += 1.5;
      else if (cnt === 3) chem += 3.5;
      else if (cnt === 4) chem += 6.0;
      else if (cnt >= 5) chem += 9.0;
    });
    Object.values(seasonCount).forEach((cnt) => {
      if (cnt >= 2) chem += (cnt - 1) * 1.2;
    });
    if (coachPerk === 'CHEM') chem = chem * 1.5 + 1.5;
  }
  chem = Math.min(13, +chem.toFixed(1));

  const styleBonus = styleBonusFor(
    filled.map((p) => p.style),
    STATE.stance
  );

  return {
    base: +base.toFixed(1),
    chem,
    penalty: totalPenalty,
    styleBonus: +styleBonus.toFixed(1),
    total: +(base + chem + styleBonus).toFixed(1),
    roleRatings
  };
}

export function getTacticalMatchup(myStyle: TacticalStyle, enemyStyle: TacticalStyle): TacticalMatchup {
  if (myStyle === 'AGGRO' && enemyStyle === 'SCALE') return { bonus: 3.5, note: L('Unggul gaya main', 'Counter! Snowball > Scaling') };
  if (myStyle === 'OBJ' && enemyStyle === 'AGGRO') return { bonus: 3.5, note: L('Unggul gaya main', 'Counter! Objective > Snowball') };
  if (myStyle === 'SCALE' && enemyStyle === 'OBJ') return { bonus: 3.5, note: L('Unggul gaya main', 'Counter! Scaling > Objective') };
  if (enemyStyle === 'AGGRO' && myStyle === 'SCALE') return { bonus: -3.0, note: L('Kalah gaya main', 'Countered! Snowball > Scaling') };
  if (enemyStyle === 'OBJ' && myStyle === 'AGGRO') return { bonus: -3.0, note: L('Kalah gaya main', 'Countered! Objective > Snowball') };
  if (enemyStyle === 'SCALE' && myStyle === 'OBJ') return { bonus: -3.0, note: L('Kalah gaya main', 'Countered! Scaling > Objective') };
  return { bonus: 0, note: L('Imbang', 'Even') };
}

/**
 * Regular season fixtures as [week][matchday]. Season 18 uses the announced schedule; other seasons
 * keep its shape (each pair twice, nobody twice a day) with the clubs drawn into other places.
 */
export function buildSchedule(teams: Team[], season: number): WeekRounds[] {
  const slots = [...new Set(S18_FIXTURES.flatMap((d) => d.pairs.flat()))];
  const idOf = (tm: Team): string => (tm.isUser ? STATE.config.franchiseId : tm.id);
  const real = season === 18 && slots.every((org) => teams.some((tm) => idOf(tm) === org));
  const order = real ? slots.map((org) => teams.find((tm) => idOf(tm) === org)!) : [...teams];
  if (!real) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(STATE.rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const clubAt = new Map(slots.map((slot, i) => [slot, order[i].id]));
  const weeks: WeekRounds[] = Array.from({ length: 9 }, () => [[], [], []]);
  S18_FIXTURES.forEach(({ w, ri, pairs }) => {
    weeks[w - 1][ri] = pairs.map(([a, b]): [string, string] => [clubAt.get(a)!, clubAt.get(b)!]);
  });
  return weeks;
}

export function simulateSeries(
  teamA: Team,
  teamB: Team,
  bestOf: number,
  context: MatchContext = 'REGULAR'
): SeriesResult {
  const winsNeeded = Math.ceil(bestOf / 2);
  let scoreA = 0;
  let scoreB = 0;
  const games: GameResultRecord[] = [];
  const rng = STATE.rng;
  const userStats = calcUserTeamStats();
  const startersA = getMatchStarters(teamA);
  const startersB = getMatchStarters(teamB);
  // AI coach may set up to counter the user's habitual stance (engine/aiWorld.ts)
  const userOpp = teamA.isUser ? teamB : teamB.isUser ? teamA : null;
  const aiRead = userOpp && !userOpp.isUser ? aiMatchStance(userOpp) : null;
  // Former players of ours with something to prove (engine/exPlayers.ts)
  const exEdge = userOpp ? exPlayerEdge(userOpp) : 0;
  const exNote = exEdge && userOpp ? L(`${exPlayersOf(userOpp).map((p) => p.baseName).join(', ')} tampil lebih kuat melawan mantan klubnya`, `${exPlayersOf(userOpp).map((p) => p.baseName).join(', ')} raised his game against his old club`) : '';
  // Player instructions (engine/playerInstructions.ts): user's choices vs AI auto-fit
  const stanceOf = (tm: Team): TacticalStyle => (tm.isUser ? STATE.stance : tm === userOpp && aiRead ? aiRead.style : tm.style || 'BALANCED');
  const instrA = teamInstructions(teamA, stanceOf(teamA));
  const instrB = teamInstructions(teamB, stanceOf(teamB));
  let instrDiff = instructionEdge(startersA, instrA, stanceOf(teamA), startersB, instrB, stanceOf(teamB), 'all');
  if (teamA.isUser) instrDiff += targetEdge(startersB);
  if (teamB.isUser) instrDiff -= targetEdge(startersA);

  for (let g = 1; g <= bestOf && scoreA < winsNeeded && scoreB < winsNeeded; g++) {
    const isDecider = scoreA === winsNeeded - 1 && scoreB === winsNeeded - 1;
    let powA = teamA.isUser ? userStats.total : teamA.power;
    let powB = teamB.isUser ? userStats.total : teamB.power;
    const triggers: string[] = [];

    const applyUserMods = (isA: boolean): number => {
      const enemy = isA ? teamB : teamA;
      const uTeam = isA ? teamA : teamB;
      let mod = 0;
      mod += getTacticalMatchup(STATE.stance, aiRead?.style ?? (enemy.style || 'BALANCED')).bonus;

      const myLane = userStats.roleRatings[STATE.focusRole] || 84;
      const enLane = enemy.roleRatings ? enemy.roleRatings[STATE.focusRole] : enemy.power;
      let laneDiff = 0;
      if (myLane > enLane + 1) laneDiff = 2.2;
      else if (myLane < enLane - 3) laneDiff = -1.2;
      mod += laneDiff;

      const coach = STATE.coach;
      const perk = coach ? coach.perkId : null;
      if (coach) {
        if (perk === 'PLAYOFF' && context !== 'REGULAR') { mod += 4.5; triggers.push(`${coach.name}: +4.5 Playoff Aura`); }
        if (perk === 'GAME3' && isDecider) { mod += 6.0; triggers.push(`${coach.name}: +6.0 Decider Clutch!`); }
        if (perk === 'AGGRO_BOOST' && STATE.stance === 'AGGRO') { mod += 3.5; triggers.push(`${coach.name}: +3.5 Aggro Blitz`); }
        if (perk === 'SCALE_BOOST' && STATE.stance === 'SCALE') { mod += 3.5; triggers.push(`${coach.name}: +3.5 Late Macro`); }
        if (perk === 'OBJ_BOOST' && STATE.stance === 'OBJ') { mod += 3.5; triggers.push(`${coach.name}: +3.5 Lord Control`); }
        if (perk === 'LANE_FOCUS' && laneDiff > 0) { mod += 2.5; triggers.push(`${coach.name}: +2.5 ${STATE.focusRole} Diff`); }
        if (perk === 'STREAK' && uTeam.streak > 0) {
          const sb = Math.min(4.5, uTeam.streak * 1.0);
          mod += sb;
          triggers.push(`${coach.name}: +${sb.toFixed(1)} Momentum`);
        }
      }
      return mod;
    };

    // Factor bookkeeping for post-match analysis (user perspective)
    let fUserMods = 0;
    let fAiMods = 0;
    if (teamA.isUser) powA += fUserMods = applyUserMods(true);
    if (teamB.isUser) powB += fUserMods = applyUserMods(false);
    // AI sides get the same kind of modifiers (lane focus + their coach's perk)
    const userRR = userStats.roleRatings;
    if (aiRead?.countered) {
      if (teamA === userOpp) powA += aiRead.delta;
      else powB += aiRead.delta;
      triggers.push(L(`Lawan membaca stance ${STATE.stance} kita → main ${aiRead.style}`, `Opponent scouted our ${STATE.stance} stance → plays ${aiRead.style}`));
    }
    if (!teamA.isUser) {
      const am = getAiSideMods(teamA, teamB.isUser ? userRR : teamB.roleRatings, powB, context, isDecider);
      powA += am.mod;
      if (teamB.isUser) fAiMods = am.mod;
      if (teamB.isUser) triggers.push(...am.triggers);
      if (teamB.isUser && exEdge) {
        powA += exEdge;
        fAiMods += exEdge;
        triggers.push(exNote);
      }
    }
    if (!teamB.isUser) {
      const bm = getAiSideMods(teamB, teamA.isUser ? userRR : teamA.roleRatings, powA, context, isDecider);
      powB += bm.mod;
      if (teamA.isUser) fAiMods = bm.mod;
      if (teamA.isUser) triggers.push(...bm.triggers);
      if (teamA.isUser && exEdge) {
        powB += exEdge;
        fAiMods += exEdge;
        triggers.push(exNote);
      }
    }
    if (!teamA.isUser && !teamB.isUser) powA += getTacticalMatchup(teamA.style || 'BALANCED', teamB.style || 'BALANCED').bonus;

    // Individual attributes: this game's form (consistency), phase shape & clutch in deciders
    const perfA = buildTeamPerfProfile(startersA, rng);
    const perfB = buildTeamPerfProfile(startersB, rng);
    // Personality under pressure: a game down, or a match that decides something
    const big = isBigGame(context, bestOf > 1 && isDecider);
    const attrEdge = attributeEdge(perfA, perfB, 'all', isDecider) + pressurePower(perfA, { behind: scoreA < scoreB, big }) - pressurePower(perfB, { behind: scoreB < scoreA, big });
    const diff = powA - powB + attrEdge + instrDiff;
    const probA = gameWinProb(diff);
    const aWins = rng() < probA;
    if (aWins) scoreA++;
    else scoreB++;

    let factors: Partial<Record<MatchFactorKey, number>> | undefined;
    let expectedWin: number | undefined;
    if (userOpp) {
      const s = teamA.isUser ? 1 : -1;
      const stanceBonus = getTacticalMatchup(STATE.stance, aiRead?.style ?? (userOpp.style || 'BALANCED')).bonus;
      expectedWin = s > 0 ? probA : 1 - probA;
      const userWonGame = s > 0 ? aWins : !aWins;
      // Same scale as the live engine's breakdown (power differences × 0.72)
      const k = 0.72;
      factors = {
        SQUAD: +((userStats.total - userOpp.power) * k).toFixed(2),
        TACTICS: +((stanceBonus - (aiRead?.countered ? aiRead.delta : 0)) * k).toFixed(2),
        COACH: +((fUserMods - stanceBonus - fAiMods) * k).toFixed(2),
        INSTRUCTIONS: +(instrDiff * s * k).toFixed(2),
        FORM: +(attrEdge * s * k).toFixed(2),
        // Result vs expectation (e.g. a 30% win counts as +5.6 of "flow")
        FLOW: +(((userWonGame ? 1 : 0) - expectedWin) * 8).toFixed(2)
      };
    }

    const winTeam = aWins ? teamA : teamB;
    // Same level as the live engine (about 18 against 11)
    const winKills = 12 + Math.floor(rng() * 13);
    const loseKills = Math.max(1, winKills - 3 - Math.floor(rng() * 8));
    // Teams that are strong early win quickly, teams that scale need time
    const wp = (aWins ? perfA : perfB).phase;
    const tempo = clamp((wp.late - wp.early) * 0.5 + { AGGRO: -1.5, OBJ: -0.5, BALANCED: 0, SCALE: 1.5 }[stanceOf(winTeam)], -4, 4);
    const mins = Math.round(clamp(12 + Math.floor(rng() * 11) + tempo, 11, 25));
    const moments = getLang() === 'id'
      ? [`Retribution Lord steal krusial menit ${mins - 2}!`, `Wipeout 5-0 di pit Lord!`, `Split push straight push ke Base!`, `Snowball bersih sejak Turtle pertama!`]
      : [`Clutch Retribution Lord steal at ${mins - 2}m!`, `Clean 5-0 wipeout at Lord pit!`, `Unstoppable straight push to Base!`, `Relentless snowball from first Turtle!`];
    const moment = moments[Math.floor(rng() * moments.length)];

    // Per-player game ratings from quality + form; MVP = best rating on the winning side
    const ratingsA = perfA.slots.map((s) => quickSimGameRating(s, aWins, rng));
    const ratingsB = perfB.slots.map((s) => quickSimGameRating(s, !aWins, rng));
    const winStarters = aWins ? startersA : startersB;
    const winRatings = aWins ? ratingsA : ratingsB;
    // AI players' ratings & appearances feed their form, rotation and development
    if (!teamA.isUser) startersA.forEach((p, i) => recordAiPlayerGame(p, ratingsA[i]));
    if (!teamB.isUser) startersB.forEach((p, i) => recordAiPlayerGame(p, ratingsB[i]));
    let userRatings: number[] | undefined;
    if (teamA.isUser || teamB.isUser) {
      userRatings = teamA.isUser ? ratingsA : ratingsB;
      const userStarters = teamA.isUser ? startersA : startersB;
      userStarters.forEach((p, i) => {
        if (!p || userRatings![i] === undefined) return;
        initPlayerDyn(p);
        p.formHistory!.push(userRatings![i]);
        if (p.formHistory!.length > 5) p.formHistory!.shift();
        p.seasonRatings!.push(userRatings![i]);
      });
    }

    let mvp = `${winTeam.short} Star`;
    if (winRatings.length && winStarters.length) {
      const bi = winRatings.indexOf(Math.max(...winRatings));
      const bp = winStarters[bi];
      if (bp) mvp = `${winTeam.isUser ? bp.name : bp.baseName} (⭐${winRatings[bi]})`;
    } else if (winTeam.rosterNames && winTeam.rosterNames.length) {
      const pick = winTeam.rosterNames[Math.floor(rng() * winTeam.rosterNames.length)];
      mvp = pick.split(':')[1] || mvp;
    }

    games.push({
      g,
      winner: winTeam.id,
      winnerName: winTeam.short,
      killsA: aWins ? winKills : loseKills,
      killsB: aWins ? loseKills : winKills,
      mins,
      moment,
      mvp,
      triggers: [...new Set(triggers)],
      userRatings,
      factors,
      expectedWin: expectedWin !== undefined ? +expectedWin.toFixed(3) : undefined
    });
    if (context === 'REGULAR') {
      recordSimulatedGame(
        [
          { team: teamA, starters: startersA, slots: perfA.slots, ratings: ratingsA, kills: aWins ? winKills : loseKills, objMacro: perfA.objMacro },
          { team: teamB, starters: startersB, slots: perfB.slots, ratings: ratingsB, kills: aWins ? loseKills : winKills, objMacro: perfB.objMacro }
        ],
        aWins ? 0 : 1,
        g,
        mins,
        [loggedPlan(teamA, teamB, stanceOf(teamA), g), loggedPlan(teamB, teamA, stanceOf(teamB), g)]
      );
    }
    if (userOpp && factors) {
      const userStarters = teamA.isUser ? startersA : startersB;
      recordMatchLog({
        context,
        oppId: userOpp.id,
        oppShort: userOpp.short,
        mode: 'QUICK',
        won: teamA.isUser ? aWins : !aWins,
        factors,
        expectedWin,
        mins,
        players: userStarters.map((p, i) => ({ id: p?.id ?? `S${i}`, name: p?.baseName ?? '-', role: ROLES[i], rating: userRatings?.[i] ?? 6.5 }))
      });
    }
  }

  return {
    winner: scoreA > scoreB ? teamA : teamB,
    loser: scoreA > scoreB ? teamB : teamA,
    scoreA,
    scoreB,
    games
  };
}
