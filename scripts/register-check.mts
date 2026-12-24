/** The MPL list of ten (AGENTS.md section 36). Run: npx tsx scripts/register-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts');
const M = await import('../src/engine/mplList.ts');
const T = await import('../src/engine/todayTasks.ts');
const LU = await import('../src/engine/lineup.ts');
const Fin = await import('../src/engine/financeEngine.ts');
const D = await import('../src/data/activeDatabase.ts');
const { S18_CLUBS } = await import('../src/data/clubs.ts');
const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const team = () => STATE.roster.filter(Boolean);
/** Days pass; whatever is not the list is let through. */
const until = (stop: () => boolean) => { let n = 0; while (!stop() && n++ < 400) { T.todayTasks().filter((t: any) => t.pass).forEach((t: any) => T.passTask(t.id)); if (STATE.playedDay !== STATE.calDay && S.advanceDay(true)) continue; if (STATE.playedDay !== STATE.calDay) S.quickSimMatchToday(true); else S.advanceDay(true); } return n; };

for (const club of ['TLID', 'GEEK']) {
  S.startCareerS18(club);
  // Buy without a limit
  const extra = STATE.worldPlayers.filter((p: any) => p.tier === 'LFT').sort((a: any, b: any) => b.rating - a.rating).slice(0, 12);
  extra.forEach((p: any) => S.signWorldPlayer(p.id));
  ok(team().length >= 17, `${club}: signs freely, has ${team().length}`);
  ok(!M.listSent() && !M.listDue(), 'nothing due in the window');
  // An AI club with too many players
  const ai = S18_CLUBS.find((c: any) => c.orgId !== club)!.orgId;
  STATE.worldPlayers.filter((p: any) => p.tier === 'LFT').slice(0, 7).forEach((p: any) => { p.tier = 'MPL'; p.clubId = ai; });
  until(() => M.listDue());
  ok(STATE.calDay === M.listDay(), `list is due on its day (${STATE.calDay})`);
  const task = T.todayTasks().find((t: any) => t.kind === 'REGISTER');
  ok(Boolean(task) && !task.pass, 'the list holds the day and cannot be passed');
  T.passTask('register'); ok(T.todayTasks().some((t: any) => t.kind === 'REGISTER'), 'passing does nothing');
  const day = STATE.calDay; S.skipToNextEvent(); S.quickSimRegular(); ok(STATE.calDay === day, 'no other button goes past it');
  S18_CLUBS.filter((c: any) => c.orgId !== club).forEach((c: any) => { const sq = D.getClubRosterFromWorld(STATE.worldPlayers, c.orgId); ok(sq.length <= 10 && sq.filter((p: any) => p.nationality !== 'ID').length <= 3, `${c.orgId} registered ${sq.length}`); });
  ok(STATE.worldPlayers.some((p: any) => p.sentDown === ai), 'the AI club sent somebody down');
  const all = team();
  ok(!M.submitList(all).ok && !M.listSent(), 'more than ten is refused');
  ok(!M.submitList(all.slice(0, 4)).ok, 'fewer than five is refused');
  const wages = Fin.calcCurrentMonthlyWageBillJt(Fin.payroll());
  const list = M.suggestList(); ok(M.listProblem(list) === null && list.length === 10, `the assistant names ${list.length}`);
  ok(M.submitList(list).ok && M.listSent(), 'list accepted');
  ok(team().length === 10 && STATE.roster.slice(0, 5).every(Boolean), 'ten in the first team, every lane taken');
  ok(new Set(STATE.roster.map((p: any) => p.id)).size === 10, 'nobody twice');
  ok(Fin.calcCurrentMonthlyWageBillJt(Fin.payroll()) === wages, 'players in the MDL are still paid');
  ok(!T.todayTasks().some((t: any) => t.kind === 'REGISTER'), 'the day goes on');
  const downIds = STATE.worldPlayers.filter((p: any) => p.sentDown === club).map((p: any) => p.id);
  ok(downIds.length === all.length - 10, 'the others are in the MDL');
  // Mid-season
  const up = M.mdlSide().find((p: any) => p.sentDown && p.nationality === 'ID')!; ok(!M.moveUp(up.id).ok, 'eleventh player refused');
  const out = STATE.roster[2]; ok(M.moveUp(up.id, out.id).ok && team().length === 10 && team().some((p: any) => p.id === up.id) && !team().some((p: any) => p.id === out.id), 'swap one for one');
  ok(up.tier === 'MPL' && !up.sentDown && out.tier === 'MDL' && out.sentDown === club, 'both know where they play');
  const free = STATE.worldPlayers.find((p: any) => p.tier === 'LFT'); const n = team().length; S.signWorldPlayer(free.id); ok(team().length === n, 'the market is closed');
  const kid = M.mdlSide().find((p: any) => !p.sentDown)!; ok(M.moveDown(team()[9].id).ok && M.moveUp(kid.id).ok && kid.fromAcademy, 'academy player moves up'); ok(M.moveDown(kid.id).ok && !kid.sentDown && !kid.fromAcademy, 'and back without a first-team contract');
  until(() => STATE.mdlLeague.lastWeekSimulated >= 3);
  ok(STATE.mdlLeague.playerStats.some((x: any) => downIds.includes(x.playerId) && x.games > 0), 'sent-down players play in the MDL');
  until(() => Boolean(STATE.summary) || STATE.playoffs?.round >= 6);
  S18_CLUBS.filter((c: any) => c.orgId !== club).forEach((c: any) => ok(STATE.worldPlayers.filter((p: any) => p.clubId === c.orgId && p.tier === 'MPL').length <= 10, `${c.orgId} stays within ten`));
  const mine = team().length + STATE.worldPlayers.filter((p: any) => p.sentDown === club).length;
  if (!STATE.summary) S.concludeSeason();
  S.enterOffSeasonWindow();
  ok(!STATE.worldPlayers.some((p: any) => p.sentDown), 'everyone is back after the season');
  ok(team().length >= mine - STATE.lastOffSeasonReport.retired.length, `first team complete again: ${team().length} of ${mine}`);
  ok(new Set(STATE.roster.filter(Boolean).map((p: any) => p.id)).size === team().length, 'nobody twice after the season');
  ok(STATE.worldPlayers.some((p: any) => p.unrest?.cause === 'SENT_DOWN'), 'a season in the MDL is resented');
  // A run without a manager must not hang
  until(() => !STATE.offSeason && STATE.calDay > M.listDay()); ok(M.listSent() && team().length <= 10 && STATE.seasonNum === 19, 'next season: a list again');
}
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0);
