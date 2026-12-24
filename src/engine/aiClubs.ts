import type { AiClubDyn, Player, Role, TacticalStyle, Team, TrainSessionId } from '../types';
import { settlingLoss } from './settling';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { ROLES } from '../data/rosters';
import { TRAIN_SESSIONS, TRAIN_TEMPLATES } from '../data/tactics';
import { aiAfterSeries, aiWeeklyManagement } from './aiWorld';
import { getDow } from './calendar';
import { phaseOn } from './seasonCalendar';
import { developSquadSession } from './development';
import { getClubHeadCoach, getCoachPowerBonus } from './coachCarousel';
import { applyChemDelta, calcInitialChemistry, trainingChemDelta } from './lockerRoom';
import { calcRoleOvr } from './ovr';
import {
  addMorale,
  addSharpness,
  chemistryPower,
  driftMorale,
  driftSharpness,
  dynamicEffRating,
  MORALE_LOSS,
  MORALE_WIN,
  styleBonusFor,
  TRAINING_MORALE_SCALE
} from './team';

/**
 * AI club dynamics (balance layer).
 *
 * AI clubs used to play with a frozen `power = avg OVR + 1.2`, while the user's squad
 * gained morale, sharpness, training bonus and chemistry every day. AI clubs now keep the
 * same club-level dynamics and run the same default (BALANCED) training plan a user gets
 * out of the box, and their power is computed with the same formula as the user's.
 */

const AI_TRAIN_TEMPLATE = TRAIN_TEMPLATES.BALANCED;
const BASE_MORALE = 74;
const BASE_SHARPNESS = 62;
const MAX_TRAIN_BONUS = 2.5;

function isCareer(): boolean {
  return STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0;
}

function aiStarters(orgId: string): Player[] {
  return getClubRosterFromWorld(STATE.worldPlayers, orgId).slice(0, 5);
}

function newDyn(orgId: string, starters: Player[], prev?: AiClubDyn): AiClubDyn {
  const lineup = starters.map((p) => p.id);
  let chemistry: number;
  if (prev && prev.lineup.length) {
    // Chemistry carries over only for the starters that stayed together.
    const kept = lineup.filter((id) => prev.lineup.includes(id)).length;
    const fresh = calcInitialChemistry(starters);
    chemistry = Math.round(Math.max(fresh, 42 + kept * 7));
  } else {
    chemistry = calcInitialChemistry(starters);
  }
  return {
    orgId,
    chemistry,
    morale: BASE_MORALE,
    sharpness: BASE_SHARPNESS,
    trainBonus: 0,
    lineup,
    lastTickDay: STATE.calDay || 0
  };
}

export function ensureAiClubs(): Record<string, AiClubDyn> {
  if (!STATE.aiClubs || typeof STATE.aiClubs !== 'object') STATE.aiClubs = {};
  return STATE.aiClubs;
}

function getDyn(orgId: string): AiClubDyn {
  const map = ensureAiClubs();
  if (!map[orgId]) map[orgId] = newDyn(orgId, aiStarters(orgId));
  return map[orgId];
}

const PERK_STANCE: Partial<Record<string, TacticalStyle>> = {
  AGGRO_BOOST: 'AGGRO',
  SCALE_BOOST: 'SCALE',
  OBJ_BOOST: 'OBJ'
};

/** AI head coaches pick the stance that best fits their starters and their own perk, as a user would. */
export function chooseAiStance(orgId: string, starters: Player[], exclude?: TacticalStyle): TacticalStyle {
  const perk = getClubHeadCoach(orgId)?.perkId ?? '';
  const styles = starters.map((p) => p.style);
  const options: TacticalStyle[] = ['BALANCED', 'AGGRO', 'OBJ', 'SCALE'];
  let best: TacticalStyle = 'BALANCED';
  let bestScore = -Infinity;
  options.forEach((st) => {
    if (st === exclude) return;
    const score = styleBonusFor(styles, st) + (PERK_STANCE[perk] === st ? 3.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = st;
    }
  });
  return best;
}

/** Called at the start of every season: rebuild AI dynamics from the (possibly changed) rosters. */
export function initAiClubsForSeason(teams: Team[]): void {
  if (!isCareer()) return;
  const map = ensureAiClubs();
  teams.forEach((tm) => {
    if (tm.isUser) return;
    const starters = aiStarters(tm.id);
    map[tm.id] = newDyn(tm.id, starters, map[tm.id]);
    map[tm.id].lastTickDay = 0;
    tm.style = chooseAiStance(tm.id, starters);
  });
  refreshAiTeamPowers(teams);
}

function applySession(d: AiClubDyn, sessId: TrainSessionId, squad: Player[], day: number): void {
  const s = TRAIN_SESSIONS[sessId];
  if (!s) return;
  // Same development model per session as the user's squad (development.ts)
  developSquadSession(squad, sessId, undefined, day);
  d.sharpness = addSharpness(d.sharpness, s.sharp);
  d.morale = addMorale(d.morale, s.mor * TRAINING_MORALE_SCALE);
  if (s.ovr > 0) d.trainBonus = +clamp(d.trainBonus + s.ovr, 0, MAX_TRAIN_BONUS).toFixed(2);
  d.chemistry = applyChemDelta(d.chemistry, trainingChemDelta(sessId));
}

/** Advance AI clubs' daily training up to the current calendar day. */
export function tickAiClubsToToday(): void {
  if (!isCareer()) return;
  const today = STATE.calDay || 0;
  const weeksCrossed = new Set<number>();
  Object.values(ensureAiClubs()).forEach((d) => {
    let day = d.lastTickDay ?? today;
    const squad = day < today ? getClubRosterFromWorld(STATE.worldPlayers, d.orgId) : [];
    while (day < today) {
      const [am, pm] = AI_TRAIN_TEMPLATE.days[getDow(day)];
      applySession(d, am, squad, day);
      applySession(d, pm, squad, day);
      if (day > 0 && day % 7 === 0 && phaseOn(STATE.seasonNum || 18, day) === 'REGULAR') weeksCrossed.add(day);
      // Same daily drift as the user's players (team.ts)
      d.morale = driftMorale(d.morale);
      d.sharpness = driftSharpness(d.sharpness);
      day++;
    }
    d.lastTickDay = Math.max(day, d.lastTickDay ?? 0);
  });
  // Weekly AI coaching decisions (rotation, academy call-ups) — engine/aiWorld.ts
  weeksCrossed.forEach(() => aiWeeklyManagement());
}

/** Same post-series effects the user's squad receives (morale swing, sharpness, chemistry). */
export function recordAiSeriesResult(team: Team, won: boolean, gamesPlayed: number): void {
  if (!isCareer() || team.isUser) return;
  const d = getDyn(team.id);
  d.morale = addMorale(d.morale, won ? MORALE_WIN : MORALE_LOSS);
  d.sharpness = addSharpness(d.sharpness, gamesPlayed * 3);
  d.chemistry = applyChemDelta(d.chemistry, won ? 2 : 1);
  aiAfterSeries(team, won);
}

export interface AiPowerBreakdown {
  base: number;
  chem: number;
  styleBonus: number;
  coach: number;
  total: number;
  roleRatings: Record<Role, number>;
}

export function calcAiTeamPower(team: Team): AiPowerBreakdown | null {
  if (!isCareer() || team.isUser) return null;
  const starters = aiStarters(team.id);
  if (!starters.length) return null;
  const d = getDyn(team.id);
  const perk = getClubHeadCoach(team.id)?.perkId ?? null;
  const roleRatings = {} as Record<Role, number>;
  let sum = 0;
  ROLES.forEach((role, idx) => {
    const p = starters[idx];
    const raw = p ? (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating) : 75;
    let eff = dynamicEffRating(raw, d.morale, d.sharpness, d.trainBonus);
    // Same off-role penalty & coach perks the user's squad gets in calcUserTeamStats
    if (p && p.role !== role) eff -= p.secondaryRoles?.includes(role) ? 3 : perk === 'FLEX' ? 5 : 10;
    if (p && perk === 'MONEYBALL' && p.rating < 86) eff += 1.3;
    if (p) eff -= settlingLoss(p);
    roleRatings[role] = +eff.toFixed(1);
    sum += eff;
  });
  const base = sum / ROLES.length;
  const chem = chemistryPower(d.chemistry, perk);
  const styleBonus = styleBonusFor(
    starters.map((p) => p.style),
    team.style || 'BALANCED'
  );
  const coach = getCoachPowerBonus(team.id);
  return {
    base: +base.toFixed(1),
    chem,
    styleBonus,
    coach,
    total: +(base + chem + styleBonus + coach).toFixed(1),
    roleRatings
  };
}

/** Recompute power & role ratings for every AI team in the list (after ticking training). */
export function refreshAiTeamPowers(teams: Team[] = STATE.teams): void {
  if (!isCareer()) return;
  tickAiClubsToToday();
  teams.forEach((tm) => {
    const b = calcAiTeamPower(tm);
    if (!b) return;
    tm.power = b.total;
    tm.roleRatings = b.roleRatings;
  });
}

/**
 * International seeds are defined on the raw-OVR scale. Shift them by the average
 * "readiness" (power above raw OVR) that MPL AI clubs currently carry, so foreign
 * champions stay as strong relative to MPL ID as the original seeds intended.
 */
export function getAiReadinessOffset(): number {
  if (!isCareer()) return 0;
  const diffs: number[] = [];
  STATE.teams.forEach((tm) => {
    if (tm.isUser) return;
    const starters = aiStarters(tm.id);
    if (!starters.length) return;
    const raw = starters.reduce((s, p) => s + (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating), 0) / starters.length;
    diffs.push(tm.power - raw);
  });
  if (!diffs.length) return 0;
  return +(diffs.reduce((a, b) => a + b, 0) / diffs.length).toFixed(1);
}

export interface AiSideMods {
  mod: number;
  triggers: string[];
}

/**
 * Match-time modifiers for an AI side, mirroring what the user's side receives in
 * `simulateSeries` (lane focus on its strongest role + its head coach's perk).
 * `scale` lets the live engine apply them on its own (slightly smaller) scale.
 */
export function getAiSideMods(
  team: Team,
  enemyRoleRatings: Partial<Record<Role, number>> | null | undefined,
  enemyPower: number,
  context: string,
  isDecider: boolean,
  scale = 1
): AiSideMods {
  const res: AiSideMods = { mod: 0, triggers: [] };
  if (!isCareer() || team.isUser) return res;
  const rr = team.roleRatings;
  let laneDiff = 0;
  let focusRole: Role | null = null;
  if (rr) {
    focusRole = (Object.entries(rr) as [Role, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    if (focusRole) {
      const mine = rr[focusRole];
      const theirs = enemyRoleRatings?.[focusRole] ?? enemyPower;
      laneDiff = mine > theirs + 1 ? 2.2 : mine < theirs - 3 ? -1.2 : 0;
    }
  }
  res.mod += laneDiff;
  const coach = getClubHeadCoach(team.id);
  const perk = coach?.perkId;
  const style = team.style || 'BALANCED';
  const add = (v: number, label: string): void => {
    res.mod += v;
    res.triggers.push(`${team.short} ${coach?.name ?? ''}: +${(v * scale).toFixed(1)} ${label}`);
  };
  if (perk === 'PLAYOFF' && context !== 'REGULAR') add(4.5, 'Playoff Aura');
  if (perk === 'GAME3' && isDecider) add(6.0, 'Decider Clutch');
  if (perk === 'AGGRO_BOOST' && style === 'AGGRO') add(3.5, 'Aggro Blitz');
  if (perk === 'SCALE_BOOST' && style === 'SCALE') add(3.5, 'Late Macro');
  if (perk === 'OBJ_BOOST' && style === 'OBJ') add(3.5, 'Lord Control');
  if (perk === 'LANE_FOCUS' && laneDiff > 0 && focusRole) add(2.5, `${focusRole} Diff`);
  if (perk === 'STREAK' && team.streak > 0) add(Math.min(4.5, team.streak * 1.0), 'Momentum');
  res.mod *= scale;
  return res;
}
