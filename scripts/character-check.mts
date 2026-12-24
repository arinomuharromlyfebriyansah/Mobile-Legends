// Run: npx tsx scripts/character-check.mts
// Personality under pressure, durability and settling in: fair on average, felt in matches, and never stuck.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true; g.setInterval = () => 0; g.clearInterval = () => {};
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, P, F, Z, T, A, L, V, M, K, Cal] = await Promise.all(['/engine/season.ts', '/engine/pressure.ts', '/engine/fitness.ts', '/engine/settling.ts', '/engine/team.ts', '/engine/aiClubs.ts', '/engine/lockerRoom.ts', '/ui/profileView.ts', '/engine/liveMatch.ts', '/engine/playerReport.ts', '/engine/calendar.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
const { hashSeed } = await at('/core/rng.ts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const five = (t: string[]): any => ({ slots: t.map((trait) => ({ trait })) });

// Pressure
(['behind', 'big'] as const).forEach((k) => ok(Math.abs(Object.values(P.PRESSURE).reduce((a: number, x: any) => a + x[k], 0) as number) < 0.01, `${k} is fair on average`));
const calm = { behind: false, big: false }, down = { behind: true, big: false };
ok(P.pressurePower(five(['SENSITIVE', 'SENSITIVE', 'LOYAL', 'LOYAL', 'LOYAL']), calm) === 0, 'no pressure, no effect');
const soft = ['TEMPERAMENTAL', 'SENSITIVE', 'SENSITIVE', 'EASYGOING']; ok(P.slotPressure(five([...soft, 'LEADER']).slots, down)[0] === P.PRESSURE.TEMPERAMENTAL.behind / 2 && P.slotPressure(five([...soft, 'ARROGANT']).slots, down)[0] === P.PRESSURE.TEMPERAMENTAL.behind, 'a leader halves the losses');
const winRate = (trait: string, context: string): number => { S.startCareerS18('EVOS'); STATE.rng = hashSeed('P'); STATE.roster.filter(Boolean).forEach((p: any) => (p.personality = trait)); const u = STATE.teams.find((t: any) => t.isUser), o = STATE.teams.find((t: any) => t.id === 'RRQ'); let w = 0; for (let i = 0; i < 1500; i++) w += T.simulateSeries(u, o, 5, context).winner.isUser ? 1 : 0; return w / 1500; };
const po = winRate('AMBITIOUS', 'PLAYOFF'), pw = winRate('SENSITIVE', 'PLAYOFF'); console.log(`playoff series won: five ambitious ${(po * 100).toFixed(0)}%, five sensitive ${(pw * 100).toFixed(0)}%`); ok(po - pw > 0.08 && po - pw < 0.45, 'felt in the playoffs, but not everything');
// Live: the edge is there, the commentary names somebody, the analysis has it
let told = 0; for (let i = 0; i < 12; i++) { S.startCareerS18('EVOS'); STATE.screen = 'SEASON'; STATE.rng = hashSeed(`L${i}`); STATE.roster.filter(Boolean).forEach((p: any) => (p.personality = i % 2 ? 'TEMPERAMENTAL' : 'LEADER')); const u = STATE.teams.find((t: any) => t.isUser), o = STATE.teams.find((t: any) => t.id === 'ONIC'); M.startMatchExperience({ context: 'PLAYOFF', label: 't', bestOf: 5, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } }); STATE.autoPause = false; M.quickDraftAndStartLive(); let n = 0; while (STATE.match.live && !STATE.match.live.done && n++ < 400) M.tickLiveGame(); const lv = STATE.match.live; ok(lv.done && Number.isFinite(lv.pressureSum) && lv.pressureTicks > 10, 'live game ends with a measured pressure'); told += lv.pressureTold?.U ? 1 : 0; ok(Number.isFinite(lv.goldU), 'gold stays a number'); }
console.log(`commentary named our player in ${told} of 12 games`); ok(told >= 5, 'the swing has a face');

// Durability
S.startCareerS18('ONIC'); const all = STATE.worldPlayers; const share = (l: string): number => all.filter((p: any) => F.durabilityLevel(p) === l).length / all.length; console.log(`fragile ${(share('FRAGILE') * 100).toFixed(0)}%, tough ${(share('TOUGH') * 100).toFixed(0)}%`); ok(share('FRAGILE') > 0.15 && share('FRAGILE') < 0.35 && share('TOUGH') > 0.15 && share('TOUGH') < 0.35, 'most are normal');
const hit = (d: number, stam: number): number => { let n = 0; for (let i = 0; i < 400; i++) { const p = STATE.roster[0]; Object.assign(p, { durability: d, stamina: stam, burnoutDays: 0 }); L.checkBurnoutAfterMatch([p]); n += p.burnoutDays ? 1 : 0; } return n / 400; };
ok(hit(2, 32) > 0.2 && hit(10, 32) === 0 && hit(19, 24) === 0 && hit(2, 22) > hit(10, 22) && hit(10, 22) > hit(19, 22), 'fragile first, tough last'); Object.assign(STATE.roster[0], { durability: 2, stamina: 36 }); ok(K.gamesBeforeBurnout(STATE.roster[0]) === 0, 'the profile warns in time');

// Settling in
S.startCareerS18('EVOS'); ok(!all.some((p: any) => p.settling) && !STATE.roster.filter(Boolean).some((p: any) => p.settling), 'nobody is new when a career starts');
while (STATE.offSeason) S.advanceDay(true); ok(!STATE.roster.filter(Boolean).some((p: any) => p.settling), 'still nobody');
const world = STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && p.clubId !== 'EVOS'); const mv = world.find((p: any) => p.nationality === 'ID' && p.role === 'EXP'); const from = mv.clubId; const old = STATE.roster[0];
const before = T.calcUserTeamStats().total; mv.clubId = mv.orgId = 'EVOS'; old.clubId = old.orgId = from; STATE.roster[0] = mv; T.initPlayerDyn(mv); Object.assign(mv, { stamina: 92, morale: 74, sharpness: 62, personality: 'SENSITIVE' }); const full = T.effRating(mv); Z.tickSettling(); ok(mv.settling && old.settling?.clubId === from, 'both start to settle in'); ok(full - T.effRating(mv) > 2, 'he plays below his level'); void before;
const tm = STATE.teams.find((t: any) => t.id === from); const w1 = A.calcAiTeamPower(tm).roleRatings.EXP, keep = old.settling; old.settling = undefined; const w2 = A.calcAiTeamPower(tm).roleRatings.EXP; old.settling = keep; ok(w2 - w1 > 1.5 || !w1, `the other club pays too (${w1} ${w2})`);
V.setProfileTab('CLUB'); ok(V.renderPlayerProfile(mv, 0).includes('Sisa waktu'), 'the profile shows it'); V.setProfileTab('MATCH'); ok(V.renderPlayerProfile(mv, 0).includes('Adaptasi'), 'and why he is weaker');
const l0 = mv.settling.left; Cal.applyTrainingSlot('TEAMBOND'); ok(mv.settling.left === l0 - 2, 'team bonding helps'); const win = STATE.offSeason; STATE.offSeason = { day: 1, maxDays: 9 }; const l1 = mv.settling.left; Z.tickSettling(); ok(mv.settling.left === l1, 'the clock stops in the window'); STATE.offSeason = win;
STATE.calDay = 20; let days = 0; while (mv.settling && days++ < 120) Z.tickSettling(); ok(days > 30 && days < 60, `done after ${days} days`); ok(STATE.inbox.some((m: any) => /Has Settled In/.test(m.titleEn)), 'he writes a letter'); ok(!Z.mustSettle(mv, from) && !Z.mustSettle(mv, 'EVOS') && Z.mustSettle(mv, from === 'RRQ' ? 'ONIC' : 'RRQ'), 'he knows his old clubs');
const imp = { id: 'x', canon: 'x', nationality: 'PH', personality: 'AMBITIOUS', tier: 'MPL', clubId: 'EVOS' }; const alone = STATE.roster.filter(Boolean).some((p: any) => p.nationality === 'PH'); const pl = Z.settlingPlan(imp, 'EVOS'); ok(pl.abroad && pl.points > 4 && Boolean(pl.countryman) === alone, 'an import has it harder');
const kid = STATE.worldPlayers.find((p: any) => p.clubId === 'MDL_EVOS'); kid.tier = 'MPL'; kid.clubId = 'EVOS'; Z.noticeMove(kid); ok(!kid.settling && kid.settledAt === 'EVOS', 'the academy is home');
// Whole careers: it happens, it ends
const { renewExpired } = await import('./lib/renew.mts'); const Fi = await at('/engine/financeEngine.ts'); const Td = await at('/engine/todayTasks.ts');
S.startCareerS18('ONIC'); let started = 0, stuck = 0, opening = 0; const seen = new Set();
const { getSeasonCalendar } = await at('/engine/seasonCalendar.ts');
for (let y = 0, tries = 0; y < 3 && tries < 12; y++, tries++) { playOut(STATE, S); STATE.worldPlayers.forEach((p: any) => { if (p.settling) stuck++; }); if (STATE.summary?.wasSacked) { S.startCareerS18('ONIC'); y--; continue; } S.enterOffSeasonWindow(); for (let k = 0; k < 80 && STATE.offSeason; k++) { renewExpired(STATE, Fi); Td.todayTasks().forEach((t: any) => (t.kind === 'SHORT_SQUAD' ? Td.fillSquad() : Td.passTask(t.id))); S.advanceDay(true); } for (let k = 0; k < 3; k++) S.advanceDay(true); STATE.worldPlayers.forEach((p: any) => { if (p.settling && !seen.has(p.id + y)) { seen.add(p.id + y); started++; } }); const first = getSeasonCalendar(STATE.seasonNum).regularStart; for (let k = 0; k < 80 && STATE.calDay < first; k++) { Td.todayTasks().forEach((t: any) => Td.passTask(t.id)); if (!S.advanceDay(true)) break; } opening += STATE.worldPlayers.filter((p: any) => p.settling && T.effRating && Z.settlingLoss(p) > 0.5).length; }
console.log(`careers: ${started} players settling in after 3 windows, ${opening} still when the league opens, ${stuck} unfinished at season's end`); ok(started >= 3 && opening >= 2 && stuck <= 2, 'it starts and it ends');
console.log(errors ? `FAILED (${errors})` : 'PASS');
