/** Simulate the rest of the season day by day, up to its report. */
export function playOut(STATE: any, season: any): void {
  for (let guard = 0; guard < 400 && !STATE.summary; guard++) {
    season.quickSimMatchToday(true);
    if (!season.advanceDay(true)) season.concludeSeason();
  }
}
