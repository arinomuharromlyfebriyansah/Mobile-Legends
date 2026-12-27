/** Promised roles: reserves never complain about minutes, others only when their patience is gone. Run: npx tsx scripts/squad-role-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts'); const R = await import('../src/engine/squadRole.ts'); const L = await import('../src/engine/lockerRoom.ts'); const { openComplaints } = await import('../src/engine/complaints.ts'); const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const letters = () => STATE.inbox.filter((m: any) => m.complaint?.kind === 'BENCH').length;
const bench = (role: string, trait = 'EASYGOING') => { S.startCareerS18('ONIC'); const p = STATE.roster.find((x: any, i: number) => x && i >= 5); STATE.roster.slice(5).forEach((x: any) => x && (x.contract.squadRole = 'SUB')); Object.assign(p, { rating: 93, ambition: 10, personality: trait }); p.contract.squadRole = role; return p; };
// A star with the ambition of ten, but promised nothing: a whole season on the bench without a word
{ const p = bench('SUB', 'ARROGANT'); for (let i = 0; i < 20; i++) L.evaluatePlayingTimePromises(); ok(!p.unhappy && letters() === 0, 'a reserve stays quiet'); }
{ const p = bench('ACADEMY'); for (let i = 0; i < 20; i++) L.evaluatePlayingTimePromises(); ok(!p.unhappy, 'so does a prospect'); }
for (const [role, lo, hi] of [['STARTER', 4, 7], ['ROTATION', 9, 12]] as const) { const p = bench(role); let n = 0; while (!p.unhappy && n < 30) { L.evaluatePlayingTimePromises(); n++; } ok(n >= lo && n <= hi && letters() === 1, `${role} speaks up after ${n}`); }
// The coach changes the role: once disappointed, then quiet; an open complaint is settled
{ const p = bench('STARTER'); while (!p.unhappy) L.evaluatePlayingTimePromises(); ok(openComplaints().length === 1, 'held'); const m = p.morale; R.setSquadRole(p.id, 'SUB'); ok(!p.unhappy && openComplaints().length === 0 && p.morale < m, 'told where he stands'); const after = letters(); for (let i = 0; i < 20; i++) L.evaluatePlayingTimePromises(); ok(!p.unhappy && letters() === after, 'and no more letters'); const m2 = p.morale; R.setSquadRole(p.id, 'STARTER'); ok(p.morale === m2, 'no morale for free'); }
// Older save: a reserve who had already complained
{ const p = bench('SUB'); p.unhappy = true; p.benchedStreak = 4; L.evaluatePlayingTimePromises(); ok(!p.unhappy, 'an old complaint is over'); }
// Full seasons with a strong bench
{ let n = 0; for (const c of ['GEEK', 'RRQ', 'NAVI']) { S.startCareerS18(c); STATE.roster.slice(5).forEach((p: any) => { if (p) { Object.assign(p, { rating: 84, ambition: 9 }); p.contract.squadRole = 'SUB'; } }); for (let i = 0; i < 100 && !STATE.summary; i++) { S.quickSimMatchToday(true); S.advanceDay(true); } n += letters(); } ok(n === 0, `whole seasons: ${n}`); }
console.log(bad ? `FAILED ${bad}` : 'PASS'); process.exit(bad ? 1 : 0);
