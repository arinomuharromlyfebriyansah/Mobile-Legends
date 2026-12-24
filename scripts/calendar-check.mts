// Run: npx tsx scripts/calendar-check.mts
// Plays whole careers one click at a time and checks that every event falls on its date and that no page is a dead end.
import { register } from './lib/register.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, T, C, F, D, LM, nav, flow] = await Promise.all(['/engine/season.ts', '/engine/transferEngine.ts', '/engine/seasonCalendar.ts', '/engine/seasonFlow.ts', '/data/fixtures.ts', '/engine/liveMatch.ts', '/engine/clubInfoEngine.ts', '/ui/continueFlow.ts'].map(at));
const { S18_FIXTURES } = D;
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 25) console.log('FAIL', msg); } };

// Fixture list and announced dates
const pairs: Record<string, number> = {};
for (const d of S18_FIXTURES) { const s = d.pairs.flat(); ok(new Set(s).size === s.length, `club twice on W${d.w}.${d.ri}`); d.pairs.forEach((p: string[]) => { const k = [...p].sort().join('-'); pairs[k] = (pairs[k] ?? 0) + 1; }); }
ok(Object.keys(pairs).length === 36 && Object.values(pairs).every((n) => n === 2), 'double round robin');
const f18 = (d: number): string => C.formatDate(18, d, true), c18 = C.getSeasonCalendar(18);
ok(f18(c18.regularStart) === 'Jumat, 14 Agustus 2026' && f18(c18.regularEnd) === 'Minggu, 18 Oktober 2026', 'S18 regular season');
ok(f18(c18.playoffDays[0]) === 'Rabu, 4 November 2026' && f18(c18.playoffDays[4]) === 'Minggu, 8 November 2026', 'S18 playoffs');
ok(f18(c18.intlDays[2]) === 'Sabtu, 23 Januari 2027' && f18(c18.rosterLock) === 'Senin, 27 Juli 2026', 'M8 final and roster lock');
for (let s = 18; s < 40; s++) {
  const c = C.getSeasonCalendar(s), days = [c.rosterLock, 0, ...c.matchDays.flat(), ...c.playoffDays, ...c.intlDays];
  ok(days.every((d: number, i: number) => !i || d > days[i - 1]), `S${s} dates in order`);
  ok(C.convertDay(s, c.intlDays[2] + 1, s + 1) < -1, `S${s} international ends before S${s + 1} pre-season`);
}

const outcomes: Record<string, number> = {}; const clicks: number[] = [];
for (const [club, seasons, live] of [['EVOS', 4, false], ['ONIC', 4, false], ['GEEK', 3, true], ['BTR', 3, false], ['RRQ', 3, false]] as [string, number, boolean][]) {
  S.startCareerS18(club);
  let last = '', stuck = 0, n = 0, lastDate = -1e9, played = 0, seenIntl = false;
  for (let guard = 0; guard < 4000 && STATE.seasonNum < 18 + seasons; guard++) {
    const cal = C.getSeasonCalendar(STATE.seasonNum), abs = cal.start / 864e5 + STATE.calDay;
    ok(abs >= lastDate, `time runs backwards S${STATE.seasonNum} D${STATE.calDay} ${STATE.screen}`); lastDate = abs;
    const key = [STATE.screen, STATE.seasonNum, STATE.calDay, STATE.match?.phase, STATE.match?.gameNum, STATE.preSeasonCup?.status].join();
    stuck = key === last ? stuck + 1 : 0; last = key;
    if (stuck > 3) { ok(false, `stuck at ${key}`); break; }
    // Wander off to other pages at any time, as a player would
    if (STATE.screen !== 'MATCH' && guard % 3 === 0 && STATE.screen !== 'JOB_MARKET') nav.openClubInfo('ONIC');
    if (STATE.screen === 'SEASON') {
      const m = F.todayUserMatch();
      if (m) {
        const inRs = !m.knockout;
        if (inRs) { played++; ok(STATE.calDay >= cal.regularStart && STATE.calDay <= cal.regularEnd, 'league match outside the season'); }
        else { ok(cal.playoffDays.includes(STATE.calDay) || cal.intlDays.includes(STATE.calDay), `knockout off date D${STATE.calDay}`); outcomes[STATE.intl ? 'intl series' : 'playoff series'] = (outcomes[STATE.intl ? 'intl series' : 'playoff series'] ?? 0) + 1; }
        const before = STATE.calDay;
        if (live) S.openTodayMatch(); else { S.quickSimMatchToday(true); ok(STATE.calDay === before + 1, 'a match takes one day'); }
      } else if (STATE.calDay === 6 && STATE.preSeasonCup.status !== 'COMPLETED') S.advanceDay(true);
      else {
        const b = STATE.calDay, sn = STATE.seasonNum, pend = F.pendingScreen() || F.seasonOver();
        const T = await import('../src/engine/todayTasks.ts'); if (!F.pendingScreen() && T.todayTasks().length) { flow.continueCareer(); ok(STATE.calDay === b, 'a held day does not move'); T.fillSquad(); register(); for (let k = 0; k < 4; k++) T.todayTasks().forEach((t: any) => T.passTask(t.id)); ok(!T.todayTasks().length, 'every task can be passed'); }
        if (F.seasonOver() && !F.pendingScreen()) { outcomes[STATE.intl ? 'finalist' : STATE.playoffs.seeds.some((x: any) => x.isUser) ? 'playoffs' : 'missed'] = (outcomes[STATE.intl ? 'finalist' : STATE.playoffs.seeds.some((x: any) => x.isUser) ? 'playoffs' : 'missed'] ?? 0) + 1; ok(played === 16, `league matches played ${played}`); ok(STATE.teams.every((x: any) => x.wins + x.losses === 16), 'every club plays 16'); played = 0; }
        flow.continueCareer(); n++;
        ok(pend || (STATE.seasonNum === sn && STATE.calDay === b + 1), `Lanjut moved ${STATE.calDay - b} days`);
      }
    } else if (STATE.screen === 'MATCH') {
      const m = STATE.match;
      if (m.phase === 'PREMATCH') LM.quickDraftAndStartLive(); else if (m.phase === 'LIVE') LM.liveSkipToEnd(); else if (m.phase === 'INTERMISSION') LM.proceedToNextGameAuto(); else LM.finishMatchSeries();
    } else if (STATE.screen === 'SUMMARY') {
      if (STATE.summary.wasSacked) { outcomes.sacked = (outcomes.sacked ?? 0) + 1; S.openManagerJobMarket('SACKED'); } else S.enterOffSeasonWindow();
      clicks.push(n); n = 0;
      if (STATE.offSeason) { const c = C.getSeasonCalendar(STATE.seasonNum), close = STATE.calDay + STATE.offSeason.maxDays - 1; ok(close === c.rosterLock || (close < 0 && STATE.offSeason.maxDays === 7), 'window closes on the roster lock'); }
    }
    else if (STATE.screen === 'JOB_MARKET') S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId ?? STATE.jobMarket.offers[0].orgId);
    else { ok(false, 'screen ' + STATE.screen); break; }
  }
  ok(STATE.seasonNum === 18 + seasons, `${club} reached S${STATE.seasonNum} only`);
}

// Shortcut stops exactly on the next date
S.startCareerS18('NAVI'); const stops: string[] = [];
for (let i = 0; i < 80 && !F.seasonOver(); i++) { if (F.todayUserMatch()) { S.quickSimMatchToday(true); continue; } if (STATE.media?.press) STATE.media.press.done = true; register(); const e = F.nextEvent(); S.skipToNextEvent(); ok(STATE.calDay <= e.day, `skipped past ${e.label}`); if (STATE.calDay === e.day) stops.push(`${C.formatDate(18, e.day)} ${e.label}`); else STATE.inbox.forEach((m: any) => (m.read = true)); if (e.day === STATE.calDay && !F.todayUserMatch()) (await import('../src/engine/todayTasks.ts')).todayTasks().length || flow.continueCareer(), STATE.preSeasonCup.status !== 'COMPLETED' && S.advanceDay(true); }
console.log('stops:', stops.join(' | '));
console.log('outcomes', JSON.stringify(outcomes), 'clicks per season', clicks.join(','));
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
