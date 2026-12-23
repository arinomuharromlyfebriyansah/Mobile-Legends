import { getLang } from '../core/i18n';

/**
 * The real-date calendar of a season. Everything is counted in days from the Monday the pre-season
 * starts (day 0); the transfer window before a season has negative days.
 *
 * Season 18 follows the announced 2026 schedule. Later seasons have no announced dates, so they
 * repeat the pattern of the two latest seasons: odd seasons run March-June and lead to the MSC,
 * even seasons run August-November and lead to the M-Series in January.
 */
export interface SeasonCalendar {
  season: number;
  /** Dates announced by the league, as opposed to projected from earlier seasons. */
  official: boolean;
  /** Pre-season Monday, UTC midnight. */
  start: number;
  /** Day of each matchday: [week - 1][slot]. */
  matchDays: number[][];
  regularStart: number;
  regularEnd: number;
  /** Rounds 1-5, Wednesday to Sunday. */
  playoffDays: number[];
  /** Quarter-finals, semi-finals, grand final. */
  intlDays: number[];
  /** Last day of the transfer window that precedes this season (negative). */
  rosterLock: number;
}

const DAY = 86_400_000;
const FRI = 5;
const SAT = 6;

const utc = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d);
const dow = (t: number): number => new Date(t).getUTCDay();
const diff = (a: number, b: number): number => Math.round((a - b) / DAY);

/** The given weekday closest to a date. */
function nearest(t: number, weekday: number): number {
  let shift = (weekday - dow(t) + 7) % 7;
  if (shift > 3) shift -= 7;
  return t + shift * DAY;
}

const cache = new Map<number, SeasonCalendar>();

export function getSeasonCalendar(season: number): SeasonCalendar {
  const hit = cache.get(season);
  if (hit) return hit;
  const year = 2026 + Math.floor((season - 17) / 2);
  const cal = season === 18 ? season18() : season % 2 ? firstHalf(season, year) : secondHalf(season, year);
  cache.set(season, cal);
  return cal;
}

function build(season: number, official: boolean, opening: number, weeks: number[][], playoffs: number, intl: number[], lock: number): SeasonCalendar {
  // Opening Friday belongs to week 1; pre-season is the full week before
  const start = opening - 11 * DAY;
  const matchDays = weeks.map((w) => w.map((t) => diff(t, start)));
  return {
    season,
    official,
    start,
    matchDays,
    regularStart: matchDays[0][0],
    regularEnd: matchDays[8][2],
    playoffDays: [0, 1, 2, 3, 4].map((i) => diff(playoffs, start) + i),
    intlDays: intl.map((t) => diff(t, start)),
    rosterLock: diff(lock, start)
  };
}

function season18(): SeasonCalendar {
  const fridays = [utc(2026, 8, 14), utc(2026, 8, 21), utc(2026, 8, 28), utc(2026, 9, 4), utc(2026, 9, 11), utc(2026, 9, 18), utc(2026, 10, 2), 0, utc(2026, 10, 16)];
  const weeks = fridays.map((f) => [f, f + DAY, f + 2 * DAY]);
  weeks[7] = [utc(2026, 10, 8), utc(2026, 10, 9), utc(2026, 10, 11)];
  return build(18, true, fridays[0], weeks, utc(2026, 11, 4), [utc(2027, 1, 14), utc(2027, 1, 19), utc(2027, 1, 23)], utc(2026, 7, 27));
}

/** Nine weekends in a row, then playoffs from the Wednesday 17 days after the last matchday. */
function regular(opening: number): { weeks: number[][]; playoffs: number } {
  const weeks = Array.from({ length: 9 }, (_, i) => [0, 1, 2].map((d) => opening + (i * 7 + d) * DAY));
  return { weeks, playoffs: weeks[8][2] + 17 * DAY };
}

/** Pattern of Season 17: opens on the last Friday of March, MSC final on the last Saturday up to 1 August. */
function firstHalf(season: number, year: number): SeasonCalendar {
  let opening = utc(year, 3, 31);
  while (dow(opening) !== FRI) opening -= DAY;
  const { weeks, playoffs } = regular(opening);
  let final = utc(year, 8, 1);
  while (dow(final) !== SAT) final -= DAY;
  return build(season, false, opening, weeks, playoffs, [final - 2 * DAY, final - DAY, final], opening - 36 * DAY);
}

/** Pattern of Seasons 16 and 18: opens around 20 August, M-Series final on the fourth Saturday of January. */
function secondHalf(season: number, year: number): SeasonCalendar {
  const opening = nearest(utc(year, 8, 20), FRI);
  const { weeks, playoffs } = regular(opening);
  let final = utc(year + 1, 1, 22);
  while (dow(final) !== SAT) final += DAY;
  return build(season, false, opening, weeks, playoffs, [final - 9 * DAY, final - 4 * DAY, final], opening - 18 * DAY);
}

/** The same date expressed as a day of another season. */
export function convertDay(fromSeason: number, day: number, toSeason: number): number {
  return day + diff(getSeasonCalendar(fromSeason).start, getSeasonCalendar(toSeason).start);
}

/** Days since 1970: a date that means the same in every season. */
export function absDay(season: number, day: number): number {
  return Math.round(getSeasonCalendar(season).start / DAY) + day;
}

export function fromAbsDay(season: number, date: number): number {
  return date - Math.round(getSeasonCalendar(season).start / DAY);
}

const MON_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface DateParts {
  dayName: string;
  date: number;
  month: string;
  year: number;
}

export function dateParts(season: number, day: number): DateParts {
  const t = new Date(getSeasonCalendar(season).start + day * DAY);
  const id = getLang() === 'id';
  return { dayName: (id ? DAY_ID : DAY_EN)[t.getUTCDay()], date: t.getUTCDate(), month: (id ? MON_ID : MON_EN)[t.getUTCMonth()], year: t.getUTCFullYear() };
}

/** "Jumat, 14 Agustus 2026", or "14 Agu" when short. */
export function formatDate(season: number, day: number, full = false): string {
  const p = dateParts(season, day);
  return full ? `${p.dayName}, ${p.date} ${p.month} ${p.year}` : `${p.date} ${p.month.slice(0, 3)}`;
}

/** Week number of the league for a day of the regular season, 0 before it. */
export function leagueWeek(season: number, day: number): number {
  // A week starts on its Monday; a break counts towards the week it follows
  let w = 0;
  getSeasonCalendar(season).matchDays.forEach((days, i) => {
    if (day >= days[0] - (days[0] % 7)) w = i + 1;
  });
  return w;
}

/** A Monday-to-Sunday week between the first and last matchday without a match. */
export function isBreakWeek(season: number, day: number): boolean {
  const cal = getSeasonCalendar(season);
  const monday = Math.floor(day / 7) * 7;
  return monday > cal.regularStart && monday < cal.regularEnd && !cal.matchDays.some((w) => w.some((d) => d >= monday && d < monday + 7));
}

/**
 * How much a training day counts towards the yearly development budget. The budget is tuned for a
 * ten-week season, so a longer calendar spreads it thinner and days outside the season keep form only.
 */
export function developmentShare(season: number, day: number): number {
  const { regularEnd } = getSeasonCalendar(season);
  return day >= 0 && day <= regularEnd ? 70 / (regularEnd + 1) : 0;
}

export type SeasonPhase = 'WINDOW' | 'BREAK' | 'PRESEASON' | 'REGULAR' | 'BEFORE_PLAYOFFS' | 'PLAYOFFS' | 'BEFORE_INTL' | 'INTL';

/** The part of the calendar a day belongs to, by date alone. */
export function phaseOn(season: number, day: number): SeasonPhase {
  const cal = getSeasonCalendar(season);
  if (day <= cal.rosterLock) return 'WINDOW';
  if (day < 0) return 'BREAK';
  if (day < cal.regularStart) return 'PRESEASON';
  if (day <= cal.regularEnd) return 'REGULAR';
  if (day < cal.playoffDays[0]) return 'BEFORE_PLAYOFFS';
  if (day <= cal.playoffDays[4]) return 'PLAYOFFS';
  return day < cal.intlDays[0] ? 'BEFORE_INTL' : 'INTL';
}
