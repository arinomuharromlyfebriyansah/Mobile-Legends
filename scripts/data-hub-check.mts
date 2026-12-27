/** Game log, staged opponent reports and the Data Hub. Run: npx tsx scripts/data-hub-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts'); const K = await import('../src/engine/staff.ts'); const R = await import('../src/engine/oppReport.ts'); const O = await import('../src/engine/oppScout.ts'); const G = await import('../src/engine/gameLog.ts'); const I = await import('../src/engine/oppInsights.ts'); const T = await import('../src/engine/team.ts'); const V = await import('../src/ui/dataHubView.ts'); const C = await import('../src/engine/calendar.ts');
const { playOut } = await import('./lib/play-out.mts'); const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const skill = (a: number, b: number) => { const m: any = K.ensureClubStaff().members.find((x: any) => x.role === 'ANALYST'); if (m) m.skills = [a, b]; };
const day = () => { S.quickSimMatchToday(true); S.advanceDay(true); };

// 1. The plan of a series is fixed from the start, and the stages arrive on time
S.startCareerS18('GEEK');
{
  const first: Record<string, string> = {}; const stages: Record<string, string[]> = {}; let letters = 0; let twoAhead = 0; const used: string[] = [];
  for (let i = 0; i < 95 && !STATE.playoffs; i++) {
    const list = O.fixturesAhead();
    list.forEach((x) => { const plan = JSON.stringify(T.getEnemyPlan(x.opp).early + T.getEnemyPlan(x.opp).mid + T.getEnemyPlan(x.opp).late); const id = `${x.key}/${x.opp.style}`; if (!first[id]) first[id] = plan; ok(first[id] === plan, 'the plan of a series never changes before it'); (stages[x.key] ??= []).push(x.stage ?? '-'); });
    if (O.reportFixtures().filter((x) => x.daysAway <= 7).length >= 2) twoAhead++;
    O.reportFixtures().forEach((x) => { const r = R.opponentReport(x.opp)!; ok(Boolean(r) && r.stage === x.stage, 'a report for every match within two weeks'); ok(I.oppInsights(x.opp).length > 0, 'something to say'); I.oppInsights(x.opp).forEach((y) => ok(!/undefined|NaN|\{/.test(y.text), y.text)); });
    if (list[0]?.daysAway === 0) used.push(list[0].key);
    day();
  }
  letters = STATE.inbox.filter((m: any) => m.dataHub).length;
  Object.values(stages).forEach((l) => { const order = ['-', 'EARLY', 'FULL', 'FINAL'].filter((s) => l.includes(s)).join(); ok(l.map((s) => ['-', 'EARLY', 'FULL', 'FINAL'].indexOf(s)).every((v, i, a) => !i || v >= a[i - 1]), `stages only go forward: ${order}`); });
  ok(used.length === 16 && new Set(used).size === 16, `every match its own series (${used.length})`);
  ok(twoAhead > 10, 'weeks with two matches'); ok(letters >= 6, `a letter every Monday (${letters})`);
  const n = STATE.gameLog.games.length; const boxes = Object.values(STATE.seasonStats.teams).reduce((a: number, t: any) => a + t.g, 0) as number;
  ok(n * 2 === boxes, `every game is on record (${n}, ${boxes / 2})`);
  STATE.gameLog.games.forEach((x: any) => { const all = [...x.picks.flat(), ...x.bans.flat()]; ok(x.bans.flat().length === 10 && x.picks.every((p: string[]) => p.length === 5), 'five picks, five bans'); ok(new Set(all.filter(Boolean)).size === all.filter(Boolean).length, 'no hero twice'); ok(x.plans.flat().every(Boolean) && x.mins >= 11, 'plans and length'); });
  console.log('games', n, 'log size', Math.round(JSON.stringify(STATE.gameLog).length / 1024) + ' KB', 'letters', letters, 'read right', STATE.analystLog?.right, '/', STATE.analystLog?.total);
}
// Pages in every stage and state
{ const html = V.renderDataHub(); ok(!/undefined|NaN/.test(html), 'the page'); }

// 2. Next season: last season's games help for the first weeks
{ playOut(STATE, S); S.enterOffSeasonWindow?.(); const before = STATE.gameLog.games.length; ok(before > 100, 'the log lives on through the winter'); G.resetGameLog(19); STATE.offSeason = null; ok(STATE.gameLog.before.length > 20 && STATE.gameLog.before.length < 60 && !STATE.gameLog.games.length, `kept ${STATE.gameLog.before.length}`); STATE.teams.filter((t: any) => !t.isUser).forEach((t: any) => { const r = G.clubRecord(t.id); ok(r.old && r.games.length >= 6, 'six games of everybody'); }); }

// 3. Earlier means less sure, skill and work pay off, priority moves the work
const acc: Record<string, number> = {};
for (const lvl of [5, 18]) for (const stage of ['EARLY', 'FULL', 'FINAL'] as const) { let right = 0, all = 0; for (let r = 0; r < 40; r++) { S.startCareerS18(['GEEK', 'ONIC'][r % 2]); STATE.seed = `T${r}`; skill(lvl, 14); STATE.calDay = O.fixturesAhead()[0].day - { EARLY: 12, FULL: 6, FINAL: 1 }[stage]; STATE.oppWork = undefined; const x = O.fixturesAhead()[0]; const rep = R.opponentReport(x.opp)!; const plan: any = T.getEnemyPlan(x.opp); rep.guesses.forEach((q) => { all++; if (plan[q.cat] === q.id) right++; }); } acc[`${lvl}${stage}`] = right / all; }
console.log('right by stage', Object.entries(acc).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
ok(acc['18FINAL'] > acc['18EARLY'] + 0.1 && acc['18FINAL'] > acc['5FINAL'] + 0.1, 'stages and skill matter');
{ S.startCareerS18('ONIC'); skill(12, 4); while (O.reportFixtures().filter((x) => x.daysAway <= 9).length < 2) day(); const [a, b] = O.reportFixtures(); STATE.oppWork = {}; O.setPriority(b.key); ok(O.priorityKey() === b.key, 'the manager decides'); const s0 = STATE.scout; O.addVideoWork(18); ok(STATE.scout === s0 && O.videoWork(b.key) === 18, 'video work goes to the chosen one'); O.oppScoutTick(); ok(O.workDone(b.key) > O.workDone(a.key), 'and so do his days'); O.setPriority(a.key); ok(STATE.oppPriority === null, 'back to the usual order'); }

// 4. What we do not know is not shown
{ S.startCareerS18('GEEK'); const opp = O.fixturesAhead().at(-1)!.opp; const five = STATE.worldPlayers.filter((p: any) => p.clubId === opp.id && p.tier === 'MPL'); const hidden = five.reduce((n: number, p: any) => n + O.knownSignatures(p).hidden, 0); ok(hidden > 0, 'some favourites are unknown'); ok(O.knownSignatures(STATE.roster[0]).hidden === 0, 'our own are known'); ok(R.opponentReport(opp) === null, 'no report on a match months away'); const tips = I.banTips(opp); ok(tips.every((x) => x.owner === '' || five.some((p: any) => p.baseName === x.owner && O.knownSignatures(p).heroes.length)), 'tips only from what we know'); }

// 5. A save from before the log
{ S.startCareerS18('EVOS'); for (let i = 0; i < 45; i++) day(); STATE.gameLog = undefined; STATE.oppWork = undefined; STATE.oppPrep = undefined; STATE.oppPriority = undefined; ok(!/undefined|NaN/.test(V.renderDataHub()), 'an old save opens'); ok(G.clubRecord(O.fixturesAhead()[0].opp.id).games.length === 0, 'empty, not broken'); for (let i = 0; i < 14; i++) day(); ok(STATE.gameLog.games.length > 0, 'and starts recording'); ok(C.getNextUserMatch() !== undefined, 'goes on'); }
// 6. Our team, the players and the league
{ const D = await import('../src/engine/leagueData.ts'); const P = await import('../src/ui/dataHubParts.ts');
  const views = () => [P.renderTeamPart(), P.renderPlayersPart(), P.renderLeaguePart()];
  S.startCareerS18('GEEK'); ok(views().every((v) => /dh-empty/.test(v) && !/undefined|NaN/.test(v)), 'empty before the season');
  for (let i = 0; i < 58; i++) { day(); if (i % 6 === 0) { ok(views().every((v) => !/undefined|NaN|Infinity/.test(v)), `pages on day ${STATE.calDay}`); [...D.clubFindings(), ...D.leagueFindings(), ...D.playerRows(false).flatMap((p) => D.playerFindings(p))].forEach((x) => ok(!/undefined|NaN|\{/.test(x.text), x.text)); } }
  const clubs = D.clubRows(); ok(clubs.length === 9 && Math.abs(clubs.reduce((a, c) => a + c.win * c.g, 0) / clubs.reduce((a, c) => a + c.g, 0) - 0.5) < 0.01, 'half of all games are won');
  const h = D.heroRows(); const n = STATE.gameLog.games.length; ok(h.reduce((a, x) => a + x.picks, 0) === n * 10 && h.reduce((a, x) => a + x.wins, 0) === n * 5 && h.every((x) => x.presence <= 1), 'every pick counted once');
  D.playerRows(false).forEach((p) => { const l = D.playerGames(p.id); ok(l.length === p.g && Math.abs(l.reduce((a, x) => a + x.rating, 0) / l.length - p.rating) < 0.1, `${p.name}: his games add up to his season`); ok(p.part <= 1 && D.playerHeroes(p.id).reduce((a, x) => a + x.g, 0) === p.g, 'heroes and share'); });
  // Games logged before the box score was added
  STATE.gameLog.games.forEach((x: any) => delete x.lines); ok(views().every((v) => !/undefined|NaN/.test(v)), 'a log without box scores'); STATE.gameLog = undefined; ok(views().every((v) => !/undefined|NaN/.test(v)), 'and no log at all'); }
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
