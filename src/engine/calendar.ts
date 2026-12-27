import { BONDING_DAYS, speedUpSettling, tickSettling } from './settling';
import { unrestMoraleShift } from './playerFuture';
import { trainingNote } from './trainingNotes';
import { developmentShare, formatDate, getSeasonCalendar } from './seasonCalendar';
import { knockoutOn } from './knockout';
import type {
  CalendarRound,
  Familiarity,
  Player,
  PlayerAttributes,
  TrainSessionId,
  TrainTemplateId,
  UpcomingUserMatch,
  UserMatchInfo
} from '../types';
import { getLang } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import {
  DAY_SHORT_EN,
  DAY_SHORT_ID,
  TRAIN_SESSIONS,
  TRAIN_TEMPLATES
} from '../data/tactics';
import {
  addMorale,
  addSharpness,
  driftMorale,
  driftSharpness,
  initPlayerDyn,
  TRAINING_MORALE_SCALE
} from './team';
import { applyAttrGrowth } from './ovr';
import { developSquadSession, postDevelopmentReport } from './development';
import { scoutTick } from './scouting';
import { tickTrials } from './trials';
import { adjustChemistry, checkBurnoutAfterTraining, tickDailyBurnoutRecovery, trainingChemDelta, tryHeroPoolExpansion } from './lockerRoom';
import { addVideoWork, oppScoutTick } from './oppScout';
import { staffNotesTick } from './staffNotes';
import { staffDailyTick, staffMoraleBaseShift, staffRecoveryBonus } from './staff';
import { mediaDailyTick, onUpcomingBigMatch } from './media';

/** Calendar week counted from the pre-season Monday; negative before it. */
export function getWeekOfDay(d: number): number {
  return Math.floor(d / 7);
}

export function getDow(d: number): number {
  return ((d % 7) + 7) % 7;
}

/** "Jum 14 Agu", or "Jumat, 14 Agustus 2026" in full. */
export function fmtDay(d: number, full = false): string {
  const season = STATE.seasonNum || 18;
  if (full) return formatDate(season, d, true);
  return `${(getLang() === 'id' ? DAY_SHORT_ID : DAY_SHORT_EN)[getDow(d)]} ${formatDate(season, d)}`;
}

export function getRoundForDay(d: number): CalendarRound | null {
  const { matchDays } = getSeasonCalendar(STATE.seasonNum || 18);
  for (let w = 0; w < matchDays.length; w++) {
    const ri = matchDays[w].indexOf(d);
    const matches = ri >= 0 ? STATE.schedule[w]?.[ri] : undefined;
    if (matches?.length) return { w: w + 1, ri, matches };
  }
  return null;
}

/** Our series is over but the day is not: the press waits, and "Lanjut" ends the day. */
export function playedToday(): boolean {
  return STATE.playedDay === STATE.calDay;
}

export function getUserMatchOnDay(d: number): UserMatchInfo | null {
  const r = getRoundForDay(d);
  if (!r) return null;
  const pair = r.matches.find(([a, b]) => a === 'USER' || b === 'USER');
  if (!pair) return null;
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  const isA = pair[0] === 'USER';
  const opp = teamMap[isA ? pair[1] : pair[0]];
  return {
    w: r.w,
    ri: r.ri,
    opp,
    isA,
    pair,
    roundObj: r,
    label: `Week ${r.w}`
  };
}

export function getNextUserMatch(fromDay = STATE.calDay): UpcomingUserMatch | null {
  const { regularEnd } = getSeasonCalendar(STATE.seasonNum || 18);
  for (let d = Math.max(0, playedToday() ? Math.max(fromDay, STATE.calDay + 1) : fromDay); d <= regularEnd; d++) {
    const um = getUserMatchOnDay(d);
    if (um) return { ...um, day: d, daysAway: d - fromDay };
  }
  return null;
}

export function getDayPlan(d: number): [TrainSessionId, TrainSessionId] {
  if (STATE.training[d]) return [...STATE.training[d]];
  const tpl = TRAIN_TEMPLATES[STATE.trainTemplate] || TRAIN_TEMPLATES.BALANCED;
  return [...tpl.days[getDow(d)]];
}

export function setDayTraining(d: number, slotIdx: 0 | 1, sessId: TrainSessionId): void {
  if (d < STATE.calDay) return;
  const cur = getDayPlan(d);
  cur[slotIdx] = sessId;
  STATE.training[d] = cur;
  requestRender();
}

export function applyTrainTemplate(tplId: TrainTemplateId, weekOnly = false): void {
  STATE.trainTemplate = tplId;
  const tpl = TRAIN_TEMPLATES[tplId];
  if (!tpl) return;
  if (weekOnly) {
    const start = STATE.calView * 7;
    for (let d = Math.max(start, STATE.calDay); d < start + 7; d++) {
      STATE.training[d] = [...tpl.days[getDow(d)]];
    }
  } else {
    Object.keys(STATE.training).forEach((k) => {
      const dayNum = parseInt(k, 10);
      if (dayNum >= STATE.calDay) delete STATE.training[dayNum];
    });
  }
  requestRender();
}

/** Stamina one session costs (or gives) this player: the first substitute trains a little less, extra work costs more. */
export function sessionStamina(p: Player, idx: number, sessId: TrainSessionId): number {
  let d = TRAIN_SESSIONS[sessId].stam;
  if (idx === 5 && d < 0) d = Math.round(d * 0.75);
  if (p.indivFocus === 'MECH') d -= 2;
  else if (p.indivFocus === 'RECOVERY') d += 5;
  return d;
}

/** Stamina that comes back in one night, with the physio and the recovery room. */
export const nightRecovery = (idx: number): number => (idx >= 5 ? 8 : 5) + staffRecoveryBonus();

export function applyTrainingSlot(sessId: TrainSessionId, isSubOnly = false): void {
  const s = TRAIN_SESSIONS[sessId];
  if (!s) return;
  const growing = developmentShare(STATE.seasonNum || 18, STATE.calDay) > 0;
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    initPlayerDyn(p);
    const isSub = idx === 5;
    if (isSubOnly && !isSub) return;
    const dStam = sessionStamina(p, idx, sessId);
    const dSharp = s.sharp;
    let dMor = s.mor;
    let dOvr = s.ovr;
    if (p.indivFocus === 'MECH') dOvr += 0.06;
    else if (p.indivFocus === 'MENTAL') { dMor += 3; }
    else if (p.indivFocus === 'OBJ' && sessId === 'OBJECTIVE') { dOvr += 0.05; }
    p.stamina = clamp(Math.round((p.stamina ?? 92) + dStam), 20, 100);
    p.fatigue = 100 - p.stamina;
    p.sharpness = addSharpness(p.sharpness ?? 62, dSharp);
    p.morale = addMorale(p.morale ?? 74, dMor * TRAINING_MORALE_SCALE);
    if (dOvr > 0) p.trainBonus = +clamp((p.trainBonus ?? 0) + dOvr, 0, 2.5).toFixed(2);
    if (sessId === 'TEAMBOND') speedUpSettling(p, BONDING_DAYS);
    if (sessId === 'HEROPOOL' && growing) tryHeroPoolExpansion(p, STATE.currentPatch);
  });
  // Attribute development: each session spends a slice of every player's yearly budget
  // (age, potential, professionalism, facilities, coaching, mentor) — engine/development.ts
  const squad = STATE.roster.filter((p): p is Player => p !== null);
  developSquadSession(squad, sessId, isSubOnly ? (p) => STATE.roster.indexOf(p) === 5 : undefined);
  // Dynamic Team Chemistry progression & extra burnout healing on Rest
  const chemDelta = trainingChemDelta(sessId);
  if (chemDelta) adjustChemistry(chemDelta);
  if (sessId === 'REST') tickDailyBurnoutRecovery(1);
  (Object.entries(s.fam) as [keyof Familiarity, number][]).forEach(([k, v]) => {
    STATE.fam[k] = clamp(Math.round(STATE.fam[k] + v), 10, 100);
  });
  if (s.scout) addVideoWork(s.scout);
}

export function overnightRecovery(): void {
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    initPlayerDyn(p);
    // Physio & recovery center add to the nightly recovery (staff.ts)
    p.stamina = clamp(Math.round((p.stamina ?? 92) + nightRecovery(idx)), 20, 100);
    p.fatigue = 100 - p.stamina;
    // Morale & sharpness drift back toward baseline every day (see team.ts); psychologist shifts it
    p.morale = driftMorale(p.morale ?? 74, staffMoraleBaseShift(p.morale ?? 74) + unrestMoraleShift(p));
    p.sharpness = driftSharpness(p.sharpness ?? 62);
  });
  // Scouting knowledge & assignments advance every day (engine/scouting.ts)
  scoutTick(1);
  tickTrials();
  staffDailyTick(1);
  staffNotesTick();
  oppScoutTick();
  // Media: expire unanswered press conferences; pre-match press the day before a derby
  mediaDailyTick();
  if (STATE.screen === 'SEASON' && STATE.config.gameType === 'CAREER_S18') {
    const tomorrow = getUserMatchOnDay(STATE.calDay + 1);
    const knockout = knockoutOn(STATE.calDay + 1);
    if (tomorrow) onUpcomingBigMatch(tomorrow.opp, 'REGULAR');
    else if (knockout?.user) onUpcomingBigMatch(knockout.user.a.isUser ? knockout.user.b : knockout.user.a, knockout.stage === 'intl' ? 'INTL' : 'PLAYOFF');
  }
  // Monthly coaching-staff development report (regular season)
  if (STATE.screen === 'SEASON' && [27, 55, getSeasonCalendar(STATE.seasonNum || 18).regularEnd].includes(STATE.calDay)) postDevelopmentReport();
  tickDailyBurnoutRecovery(0);
  tickSettling();
}

export function executeDayTraining(d: number, morningOnly = false): [TrainSessionId, TrainSessionId] {
  const [am, pm] = getDayPlan(d);
  applyTrainingSlot(am);
  if (!morningOnly) {
    applyTrainingSlot(pm);
    if (TRAIN_SESSIONS[am].stam + TRAIN_SESSIONS[pm].stam < 0) checkBurnoutAfterTraining(STATE.roster);
    overnightRecovery();
    STATE.dayLog[d] = { kind: 'train', txt: '', sess: [am, pm], note: trainingNote(d, am, pm) };
  }
  return [am, pm];
}
