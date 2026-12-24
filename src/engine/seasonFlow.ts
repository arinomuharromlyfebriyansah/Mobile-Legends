import type { IntlSpec, PlayoffSpec, Screen, Team } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getNextUserMatch, getUserMatchOnDay, playedToday } from './calendar';
import { knockoutOn, nextKnockoutDay } from './knockout';
import { getInternationalEventInfo } from './mdlLeague';
import { listDay, listDue, listSent } from './mplList';
import { getSeasonCalendar, phaseOn, type SeasonPhase } from './seasonCalendar';

/** Where the career stands on the calendar. Read-only: season.ts changes things. */

/**
 * The full screen the career is waiting on. The club pages stay open meanwhile, so the top bar
 * always has a way back to it.
 */
export function pendingScreen(): Screen | null {
  if (STATE.jobMarket) return 'JOB_MARKET';
  // The window is open on the club pages; last season's report stays readable but is not due
  if (STATE.offSeason) return null;
  if (STATE.summary) return 'SUMMARY';
  return null;
}

/** Every event of the season has been played and the season report is due. */
export function seasonOver(): boolean {
  if (STATE.offSeason || STATE.jobMarket) return false;
  const po = STATE.playoffs;
  if (STATE.intl) return STATE.intl.round >= 4;
  return Boolean(po && po.round >= 6 && !(po.champion?.isUser || po.runnerUp?.isUser));
}

/** Players may join while a transfer window is open. */
export function registrationOpen(): boolean {
  return STATE.config.gameType !== 'CAREER_S18' || Boolean(STATE.offSeason);
}

/** Between two seasons: the old one is history and the next has no fixtures yet. */
export function betweenSeasons(): boolean {
  return Boolean(STATE.jobMarket || (STATE.offSeason && !STATE.offSeason.seasonReady));
}

/** Season whose fixtures and bracket are on the club pages: the finished one until the next starts. */
export function shownSeason(): number {
  const n = STATE.seasonNum || 18;
  return betweenSeasons() ? n - 1 : n;
}

export const PLAYOFF_ROUND_NAMES = ['', 'Play-In', 'Upper Semi', 'Upper Final & Lower Semi', 'Lower Final', 'Grand Final'];
export const INTL_ROUND_NAMES = (): string[] => ['', L('Perempat final', 'Quarter-finals'), L('Semifinal', 'Semi-finals'), 'Grand Final'];

export interface TodayMatch {
  opp: Team;
  label: string;
  bestOf: number;
  knockout: boolean;
  /** Club ahead in the pairing. */
  userFirst: boolean;
}

export function knockoutLabel(spec: PlayoffSpec | IntlSpec, stage: 'playoffs' | 'intl'): string {
  return stage === 'intl' ? `${STATE.intl?.eventShort ?? ''} ${spec.label.replace('World ', '')}`.trim() : spec.label;
}

/** The user's own series today, league or knockout. */
export function todayUserMatch(): TodayMatch | null {
  if (betweenSeasons() || STATE.summary || playedToday()) return null;
  const um = getUserMatchOnDay(STATE.calDay);
  if (um) return { opp: um.opp, label: um.label, bestOf: 3, knockout: false, userFirst: um.isA };
  const ko = knockoutOn(STATE.calDay);
  if (!ko?.user) return null;
  return { opp: ko.user.a.isUser ? ko.user.b : ko.user.a, label: knockoutLabel(ko.user, ko.stage), bestOf: ko.user.bo, knockout: true, userFirst: ko.user.a.isUser };
}

export interface UpcomingEvent {
  day: number;
  label: string;
}

/** The next date worth stopping at: a match, a knockout round or the start of a new phase. */
export function nextEvent(): UpcomingEvent | null {
  if (pendingScreen() || seasonOver()) return null;
  const cal = getSeasonCalendar(STATE.seasonNum || 18);
  const today = STATE.calDay;
  const os = STATE.offSeason;
  if (os && os.day < os.maxDays) return { day: today + os.maxDays - os.day, label: L('hari terakhir bursa', 'deadline day') };
  if (today < 0) return { day: 0, label: L('Pramusim', 'Pre-season') };
  const cup = STATE.preSeasonCup;
  if (today < 6 && cup && cup.status !== 'COMPLETED') return { day: 6, label: 'Pre-Season Cup' };
  if (STATE.config.gameType === 'CAREER_S18' && !listSent() && !listDue() && today < listDay()) return { day: listDay(), label: L('pendaftaran roster', 'roster registration') };
  if (STATE.intl) {
    const day = nextKnockoutDay();
    return day === null ? null : { day, label: `${STATE.intl.eventShort} ${INTL_ROUND_NAMES()[STATE.intl.round]}` };
  }
  if (STATE.playoffs) {
    const day = nextKnockoutDay();
    if (day !== null) return { day, label: `Playoff ${PLAYOFF_ROUND_NAMES[STATE.playoffs.round]}` };
    return { day: cal.intlDays[0], label: getInternationalEventInfo(STATE.seasonNum || 18).eventShort };
  }
  const um = getNextUserMatch(getUserMatchOnDay(today) ? today + 1 : today);
  if (um) return { day: um.day, label: L(`laga lawan ${um.opp.short}`, `the ${um.opp.short} match`) };
  return { day: cal.playoffDays[0], label: 'Playoff MPL ID' };
}

export function currentPhase(): SeasonPhase | 'OVER' {
  if (STATE.offSeason || STATE.jobMarket) return 'WINDOW';
  if (seasonOver()) return 'OVER';
  if (STATE.config.gameType !== 'CAREER_S18' && STATE.calDay < 0) return 'PRESEASON';
  return phaseOn(STATE.seasonNum || 18, STATE.calDay);
}

export function phaseLabel(): string {
  const names: Record<SeasonPhase | 'OVER', string> = {
    WINDOW: L('Bursa transfer', 'Transfer window'),
    BREAK: L('Libur tim', 'Team break'),
    PRESEASON: L('Pramusim', 'Pre-season'),
    REGULAR: L('Musim reguler', 'Regular season'),
    BEFORE_PLAYOFFS: L('Jeda menuju playoff', 'Break before the playoffs'),
    PLAYOFFS: 'Playoff MPL ID',
    BEFORE_INTL: L(`Menuju ${getInternationalEventInfo(STATE.seasonNum || 18).eventShort}`, `Before ${getInternationalEventInfo(STATE.seasonNum || 18).eventShort}`),
    INTL: getInternationalEventInfo(STATE.seasonNum || 18).eventShort,
    OVER: L('Musim selesai', 'Season over')
  };
  return names[currentPhase()];
}
