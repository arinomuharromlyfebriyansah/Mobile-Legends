import type { Player, Role, Team } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getHeroByName } from '../data/heroes';
import { ROLES } from '../data/rosters';
import { fmtDay, getDow, getUserMatchOnDay, playedToday } from './calendar';
import { heroesOf } from './gameLog';
import { sendLetter } from './inboxVoice';
import { knockoutOn, nextKnockoutDay } from './knockout';
import { betweenSeasons, knockoutLabel } from './seasonFlow';
import { getMatchStarters } from './playerPerformance';
import { estOvr, isOwnPlayer, scoutKnowledge } from './scouting';
import { getSeasonCalendar } from './seasonCalendar';
import { staffOf, staffSkill } from './staff';
import { seriesKey } from './team';

/**
 * The work on coming opponents. An analyst starts two weeks before a match and delivers in three stages: first the
 * broad picture, a week before the full report, two days before the final one. With several matches ahead he divides his
 * days, and the manager decides which series comes first.
 */

export const REPORT_DAYS = { EARLY: 14, FULL: 7, FINAL: 2 } as const;
export type ReportStage = keyof typeof REPORT_DAYS;

export interface OppFixture {
  opp: Team;
  day: number;
  daysAway: number;
  label: string;
  key: string;
  /** Null while it is too far away. */
  stage: ReportStage | null;
}

export const stageOn = (daysAway: number): ReportStage | null => (daysAway <= REPORT_DAYS.FINAL ? 'FINAL' : daysAway <= REPORT_DAYS.FULL ? 'FULL' : daysAway <= REPORT_DAYS.EARLY ? 'EARLY' : null);

/** All our league matches that are still to come, with their place in the season. */
function leagueAhead(): { opp: Team; day: number; label: string; nth: number }[] {
  const from = playedToday() ? STATE.calDay + 1 : STATE.calDay;
  const out: { opp: Team; day: number; label: string; nth: number }[] = [];
  let nth = 0;
  getSeasonCalendar(STATE.seasonNum || 18)
    .matchDays.flat()
    .forEach((day) => {
      const um = getUserMatchOnDay(day);
      if (!um) return;
      if (day >= from) out.push({ opp: um.opp, day, label: um.label, nth });
      nth++;
    });
  return out;
}

export const upcomingFixture = (oppId: string): { day: number; nth: number } | undefined => leagueAhead().find((x) => x.opp.id === oppId);

/** Everything we already know we have to play, the nearest first. */
export function fixturesAhead(): OppFixture[] {
  if (betweenSeasons() || STATE.summary) return [];
  const make = (opp: Team, day: number, label: string): OppFixture => {
    const daysAway = Math.max(0, day - STATE.calDay);
    return { opp, day, daysAway, label, key: '', stage: stageOn(daysAway) };
  };
  let list: OppFixture[];
  if (STATE.playoffs || STATE.intl) {
    const day = nextKnockoutDay();
    const ko = day === null ? null : knockoutOn(Math.max(day, STATE.calDay));
    list = ko?.user && !(playedToday() && Math.max(day!, STATE.calDay) === STATE.calDay) ? [make(ko.user.a.isUser ? ko.user.b : ko.user.a, Math.max(day!, STATE.calDay), knockoutLabel(ko.user, ko.stage))] : [];
  } else {
    const seen = new Set<string>();
    // The return match against the same club comes into view after the first one
    list = leagueAhead()
      .filter((x) => !seen.has(x.opp.id) && seen.add(x.opp.id))
      .map((x) => make(x.opp, x.day, x.label));
  }
  list.forEach((x) => (x.key = seriesKey(x.opp)));
  return list;
}

/** The matches of the next two weeks. */
export const reportFixtures = (): OppFixture[] => fixturesAhead().filter((x) => x.stage);

/** The stage of the report on a club, also while we are playing it. */
export function reportStage(opp: Team): ReportStage | null {
  if (STATE.match?.opp.id === opp.id) return 'FINAL';
  return fixturesAhead().find((x) => x.opp.id === opp.id)?.stage ?? null;
}

// ===== Work =====

/** Days of full attention a report needs to be as good as it gets. */
const NEEDED = 10;
/** How much of a day the series that do not come first still get. */
const restShare = (): number => clamp(0.3 + staffSkill('ANALYST', 1) * 0.03, 0.3, 0.9);

/** The series that comes first: the manager's choice as long as it is ahead, else the next match. */
export function priorityKey(): string | null {
  const list = reportFixtures();
  return (list.find((x) => x.key === STATE.oppPriority) ?? list[0])?.key ?? null;
}

export function setPriority(key: string): void {
  STATE.oppPriority = reportFixtures()[0]?.key === key ? null : key;
}

/** 0 to 1: how much of the work on a series is done. */
export function workDone(key: string): number {
  // Saves from before this existed: he has been at it since the usual day
  if (!STATE.oppWork) startWork();
  return clamp((STATE.oppWork?.[key] ?? 0) / NEEDED, 0, 1);
}

function startWork(): void {
  STATE.oppWork = Object.fromEntries(reportFixtures().map((x) => [x.key, (REPORT_DAYS.EARLY - x.daysAway) * restShare()]));
}

/** Video work on a series, 0 to 100. The next opponent's is STATE.scout, which also helps during the match. */
export function videoWork(key: string): number {
  const kept = STATE.oppPrep?.[key] ?? 0;
  return fixturesAhead()[0]?.key === key ? Math.max(STATE.scout, kept) : kept;
}

/** A video session goes to the series that comes first. */
export function addVideoWork(points: number): void {
  const list = fixturesAhead();
  const key = priorityKey();
  if (!key || list[0]?.key === key) {
    STATE.scout = clamp(Math.round(STATE.scout + points), 0, 100);
    return;
  }
  STATE.oppPrep = { ...STATE.oppPrep, [key]: clamp(Math.round((STATE.oppPrep?.[key] ?? 0) + points), 0, 100) };
}

/** After a series a little of the video work stays useful, and what was done on the next opponent takes over. */
export function dropScout(): void {
  STATE.scout = Math.max(0, Math.round(STATE.scout * 0.25));
}

/** Every night: a day of work, and on Monday the overview of the weeks ahead. */
export function oppScoutTick(): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  const all = fixturesAhead();
  const list = all.filter((x) => x.stage);
  if (!STATE.oppWork) startWork();
  const first = priorityKey();
  if (staffOf('ANALYST').length) list.forEach((x) => (STATE.oppWork![x.key] = +((STATE.oppWork![x.key] ?? 0) + (x.key === first ? 1 : restShare())).toFixed(2)));
  if (all[0]) STATE.scout = Math.max(STATE.scout, STATE.oppPrep?.[all[0].key] ?? 0);
  const ahead = new Set(all.map((x) => x.key));
  [STATE.oppWork!, (STATE.oppPrep ??= {})].forEach((m) => Object.keys(m).forEach((k) => ahead.has(k) || delete m[k]));
  if (STATE.oppPriority && !ahead.has(STATE.oppPriority)) STATE.oppPriority = null;
  // The tick runs at the end of a Sunday, so the letter lies there on Monday morning
  if (getDow(STATE.calDay) === 6) weeklyLetter();
}

function weeklyLetter(): void {
  const who = staffOf('ANALYST')[0];
  const soon = fixturesAhead().filter((x) => x.daysAway > 0 && x.daysAway <= REPORT_DAYS.EARLY + 1);
  if (!who || !soon.length) return;
  const week = soon.filter((x) => x.daysAway <= REPORT_DAYS.FULL);
  sendLetter('opponent_week', {
    category: 'SCOUT',
    facts: { two: week.length >= 2, none: !week.length },
    slots: { lawan: (week[0] ?? soon[0]).opp.name, lawanLain: week[1]?.opp.name ?? '' },
    dataHub: true,
    chips: soon.map((x) => `${x.opp.short}, ${fmtDay(x.day)}`),
    titleEn: 'Reports on the coming opponents',
    bodyEn: `The reports on ${soon.map((x) => x.opp.name).join(', ')} are in the Data Hub.`
  });
}

// ===== What we know about their men =====

/** Our estimate of a lane of theirs: scouting knowledge, sharpened by the full report. */
export function laneRead(opp: Team, role: Role): number {
  const i = ROLES.indexOf(role);
  const p = getMatchStarters(opp)[i];
  const truth = opp.roleRatings?.[role] ?? p?.rating ?? opp.power;
  if (!p || STATE.config.gameType !== 'CAREER_S18') return truth;
  const stage = staffOf('ANALYST').length ? reportStage(opp) : null;
  const sharp = stage === 'FINAL' ? 0.6 : stage === 'FULL' ? 0.35 : 0;
  // How far our picture of him is off, laid over what the lane is worth in a match
  return truth + (estOvr(p) - p.rating) * (1 - sharp);
}
export const powerRead = (opp: Team): number => Math.round(opp.power + ROLES.reduce((n, r) => n + laneRead(opp, r) - (opp.roleRatings?.[r] ?? laneRead(opp, r)), 0) / ROLES.length);

/** Knowledge from which everybody knows what a player likes to play. */
const FAMOUS = 78;

/** His signature heroes as far as we know them: seen in games, read by the scouts, or found by the analyst. */
export function knownSignatures(p: Player): { heroes: string[]; hidden: number } {
  const all = p.signatureHeroes ?? [];
  if (STATE.config.gameType !== 'CAREER_S18' || isOwnPlayer(p) || scoutKnowledge(p) >= FAMOUS) return { heroes: all, hidden: 0 };
  const used = heroesOf(p.id);
  const team = STATE.teams.find((x) => x.id === p.clubId);
  const stage = team && staffOf('ANALYST').length ? reportStage(team) : null;
  const chance = stage === 'FINAL' ? 0.45 + staffSkill('ANALYST', 0) * 0.027 : stage === 'FULL' ? 0.25 + staffSkill('ANALYST', 0) * 0.027 : 0;
  const heroes = all.filter((n) => (used.find((x) => x.heroId === getHeroByName(n)?.id)?.g ?? 0) >= 2 || hashSeed(`SIG_${STATE.seasonNum}_${p.id}_${n}`)() < chance);
  return { heroes, hidden: all.length - heroes.length };
}

export const stageName = (s: ReportStage | null): string => (s === 'FINAL' ? L('Laporan akhir', 'Final report') : s === 'FULL' ? L('Laporan lengkap', 'Full report') : s === 'EARLY' ? L('Laporan awal', 'Early report') : L('Belum dimulai', 'Not started'));
