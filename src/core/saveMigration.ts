import type { MatchPair, OffSeasonState, SeasonSummary } from '../types';
import { restoreBid } from '../engine/deals';
import { openFirstWindow, raiseClauses } from '../engine/transferEngine';
import { convertDay, getSeasonCalendar } from '../engine/seasonCalendar';
import { STATE } from './state';

/**
 * Saves from before the real-date calendar counted ten identical weeks (days 0-69) and left the
 * day counter behind for playoffs, international and off-season. Put them on the right date.
 */
export function migrateCalendar(): void {
  if (STATE.calendarVersion === 2) return;
  STATE.calendarVersion = 2;
  const season = STATE.seasonNum || 18;
  const cal = getSeasonCalendar(season);
  const monday = (w: number): number => (w < 1 ? w * 7 : cal.matchDays[Math.min(9, w) - 1][0] - (cal.matchDays[Math.min(9, w) - 1][0] % 7));
  const toDate = (d: number): number => (d >= 70 ? cal.regularEnd + 1 : monday(Math.floor(d / 7)) + (d % 7));

  // Friday and Sunday rounds keep their weekday
  STATE.schedule = (STATE.schedule ?? []).map((week, i) => {
    const days: MatchPair[][] = [[], [], []];
    const slot = (dow: number, fallback: number): number => {
      const ri = cal.matchDays[i].findIndex((d) => d % 7 === dow);
      return ri >= 0 ? ri : fallback;
    };
    if (week[0]) days[slot(4, 0)] = week[0];
    if (week[1]) days[slot(6, 2)] = week[1];
    return days;
  });
  const remap = <T>(rec: Record<number, T> | undefined): Record<number, T> =>
    Object.fromEntries(Object.entries(rec ?? {}).map(([d, v]) => [toDate(Number(d)), v]));
  STATE.dayLog = remap(STATE.dayLog);
  STATE.training = remap(STATE.training);

  const po = STATE.playoffs;
  const it = STATE.intl;
  // The report of an earlier season used to stay in the save
  if (STATE.summary && !STATE.offSeason && !STATE.jobMarket && (STATE.screen as string) !== 'SUMMARY' && isStale(STATE.summary)) STATE.summary = null;

  const seasonEnd = it ? cal.intlDays[2] + 1 : cal.playoffDays[4] + 1;
  if (STATE.offSeason) {
    const os = STATE.offSeason;
    const from = getSeasonCalendar(os.fromSeason);
    const opened = Math.min(-2, convertDay(os.fromSeason, (it ? from.intlDays[2] : from.playoffDays[4]) + 1, os.toSeason));
    const closes = Math.min(-1, Math.max(cal.rosterLock, opened + 6));
    const maxDays = closes - opened + 1;
    const windowDay = (day: number): number => 1 + Math.ceil(((Math.min(6, day) - 1) * (maxDays - 1)) / 5);
    (os.newsFeed ?? []).forEach((n) => (n.day = windowDay(n.day)));
    os.day = windowDay(os.day);
    os.maxDays = maxDays;
    STATE.calDay = opened + os.day - 1;
    STATE.schedule = [];
  } else if (STATE.jobMarket) {
    STATE.calDay = Math.min(-2, convertDay(season - 1, seasonEnd, season));
    STATE.schedule = [];
  } else if (it) STATE.calDay = it.round <= 3 ? cal.intlDays[it.round - 1] : seasonEnd;
  else if (po) {
    const finalist = po.champion?.isUser || po.runnerUp?.isUser;
    // A finalist waits on the day of the final: the next day brings the international
    STATE.calDay = po.round <= 5 ? cal.playoffDays[po.round - 1] : finalist ? cal.playoffDays[4] : seasonEnd;
  } else STATE.calDay = toDate(STATE.calDay);

  STATE.calView = Math.floor(STATE.calDay / 7);
  Object.values(STATE.aiClubs ?? {}).forEach((d) => (d.lastTickDay = STATE.calDay));

  if ((STATE.screen as string) === 'PLAYOFFS' || (STATE.screen as string) === 'INTL') {
    STATE.screen = 'SEASON';
    STATE.hubTab = 'KNOCKOUT';
  }
}

interface OldBid {
  status: string;
  buyerClubId: string;
  playerId: string;
  feeJt: number;
}

/** The transfer window used to be a screen of its own with simpler bids. */
export function migrateWindow(): void {
  if ((STATE.screen as string) === 'OFFSEASON') {
    STATE.screen = 'SEASON';
    STATE.hubTab = 'OVERVIEW';
  }
  const os = STATE.offSeason as (OffSeasonState & { incomingOffers?: OldBid[] }) | null;
  if (os && !Array.isArray(os.deals)) {
    raiseClauses();
    STATE.calView = Math.floor(STATE.calDay / 7);
    const bids = os.incomingOffers ?? [];
    STATE.offSeason = {
      fromSeason: os.fromSeason,
      toSeason: os.toSeason,
      day: os.day,
      maxDays: os.maxDays,
      seasonReady: false,
      deals: [],
      newsFeed: os.newsFeed ?? [],
      loanReviews: os.loanReviews ?? [],
      cooldowns: {},
      clubMoves: {},
      bidsReceived: bids.length
    };
    bids.filter((b) => b.status === 'PENDING').forEach((b) => restoreBid(b.playerId, b.buyerClubId, b.feeJt));
  }
  // Careers saved on the old deadline day
  if (!os && STATE.screen === 'SEASON' && STATE.config.gameType === 'CAREER_S18' && !STATE.jobMarket && STATE.calDay === getSeasonCalendar(STATE.seasonNum || 18).rosterLock) openFirstWindow();
}

function isStale(s: SeasonSummary): boolean {
  const po = STATE.playoffs;
  const user = STATE.teams.find((t) => t.isUser);
  return !po || po.round <= 5 || !user || s.userTeam.wins !== user.wins || s.userTeam.gameW !== user.gameW;
}
