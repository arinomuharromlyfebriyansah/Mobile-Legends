// Run: npx tsx scripts/lineup-check.mts
// Lanes stay with their players: departures, arrivals, moves by hand, the automatic five, and how AI coaches replace a leaver.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, LU, DB, AW, T, D, TM, F] = await Promise.all(['/engine/season.ts', '/engine/lineup.ts', '/data/activeDatabase.ts', '/engine/aiWorld.ts', '/engine/todayTasks.ts', '/engine/deals.ts', '/engine/team.ts', '/engine/seasonFlow.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 25) console.log('FAIL', msg); } };
const ROLES = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'], CLUBS = ['BTR', 'NAVI', 'TLID', 'AE', 'ONIC', 'EVOS', 'DEWA', 'RRQ', 'GEEK'];
const natural = (): boolean => STATE.roster.slice(0, 5).every((p: any, i: number) => !p || p.role === ROLES[i]);
const reserve = (role: string): any => STATE.roster.slice(5).find((p: any) => p?.role === role);

// Someone leaves: nobody slides, a reserve of the same role takes over, otherwise the lane is empty
for (const club of CLUBS) for (let i = 0; i < 5; i++) {
  S.startCareerS18(club); const sub = reserve(ROLES[i]), left = STATE.roster[i], r = LU.removeFromSquad(left.id);
  ok(natural() && (sub ? STATE.roster[i]?.role === ROLES[i] : STATE.roster[i] === null) && Boolean(r.by) === Boolean(sub) && !STATE.roster.slice(5).includes(null), `${club} ${ROLES[i]} leaves`);
}
// Selling through a bid does the same; a signing fills the empty lane of his role
S.startCareerS18('ONIC'); const mid = STATE.roster[2]; const hadSub = reserve('MID'); D.restoreBid(mid.id, 'EVOS', 900); D.acceptBid(D.dealFor(mid.id).id);
ok(mid.clubId === 'EVOS' ? natural() && STATE.roster[2]?.id === hadSub?.id : true, 'sold: the reserve of his role starts');
S.startCareerS18('GEEK'); const exp = STATE.roster[0]; const power = TM.calcUserTeamStats().total; while (reserve('EXP')) LU.removeFromSquad(reserve('EXP').id); LU.removeFromSquad(exp.id);
ok(STATE.roster[0] === null && LU.emptyLanes().join() === 'EXP' && TM.calcUserTeamStats().total < power - 3, 'an empty lane weakens the team');
LU.addToSquad(exp); ok(STATE.roster[0] === exp && !LU.emptyLanes().length, 'he comes back into his lane');

// Moves by hand: any two slots, to the bench and back, never against the import quota
S.startCareerS18('ONIC'); const [a, b] = STATE.roster; ok(LU.movePlayer(0, 1).ok && STATE.roster[0] === b && STATE.roster[1] === a, 'two starters swap');
ok(LU.movePlayer(0, 99).ok && STATE.roster[0] === null && STATE.roster[STATE.roster.length - 1] === b, 'starter to the bench'); ok(LU.movePlayer(LU.slotOf(b.id), 0).ok && STATE.roster[0] === b, 'and back');
LU.autoLineup(); ok(natural(), 'automatic five: everybody at home');
STATE.roster[5].nationality = 'PH'; ok(!LU.movePlayer(5, 0).ok || STATE.roster.slice(0, 5).filter((p: any) => p.nationality !== 'ID').length <= 2, 'at most two imports start');

// A match never starts with an empty lane, and the day asks for it first
S.startCareerS18('ONIC'); while (STATE.offSeason) S.advanceDay(true);
for (let i = 0; i < 60 && !F.todayUserMatch(); i++) { T.todayTasks().forEach((t: any) => T.passTask(t.id)); S.advanceDay(true); }
while (STATE.roster.length > 5 && reserve('ROAM')) LU.movePlayer(4, 99), LU.removeFromSquad(STATE.roster.find((p: any) => p?.role === 'ROAM').id);
if (STATE.roster[4]) LU.movePlayer(4, 99); ok(STATE.roster[4] === null && T.todayTasks().some((t: any) => t.kind === 'LINEUP'), 'match day: the empty lane holds the day');
S.quickSimMatchToday(true); ok(STATE.roster.slice(0, 5).every(Boolean), 'nobody missing in the match');

// AI coaches: every lane keeps its natural player, a leaver is replaced the same day
S.startCareerS18('ONIC');
for (const club of CLUBS.filter((c) => c !== 'ONIC')) for (let i = 0; i < 5; i++) {
  const five = DB.getClubRosterFromWorld(STATE.worldPlayers, club).slice(0, 5); ok(five.length === 5 && five.every((p: any, j: number) => p.role === ROLES[j]), `${club} fields natural players`);
  const left = five[i]; left.clubId = 'GONE'; left.tier = 'IMPORT'; AW.coverDeparture(club, left);
  const now = DB.getClubRosterFromWorld(STATE.worldPlayers, club).slice(0, 5); ok(now.length === 5 && now[i].role === ROLES[i] && now.every((p: any, j: number) => j === i || p === five[j]), `${club} replaces his ${ROLES[i]}, the others stay`);
}
// Even with nobody to take over, the others keep their lanes
const w = STATE.worldPlayers.filter((p: any) => p.clubId === 'BTR'); w.filter((p: any) => p.role === 'MID').forEach((p: any) => (p.clubId = 'GONE')); const rest = DB.getClubRosterFromWorld(STATE.worldPlayers, 'BTR').slice(0, 5);
ok(!rest.some((p: any, i: number) => p.role !== ROLES[i] && rest.length === 5 && w.filter((x: any) => x.clubId === 'BTR' && x.role === ROLES[i]).length > 0), 'covering one lane never moves the others');

// Whole careers: at every season start both sides play in position
let off = 0, starts = 0, aiOff = 0, aiAll = 0, empty = 0;
for (const club of ['DEWA', 'GEEK', 'AE', 'RRQ', 'EVOS']) { S.startCareerS18(club);
  for (let s = 0; s < 3; s++) { while (STATE.offSeason) S.advanceDay(true); starts++; empty += LU.emptyLanes().length; off += STATE.roster.slice(0, 5).filter((p: any, i: number) => p && p.role !== ROLES[i]).length;
    for (const c of CLUBS.filter((x) => x !== club)) { aiAll += 5; aiOff += DB.getClubRosterFromWorld(STATE.worldPlayers, c).slice(0, 5).filter((p: any, i: number) => p.role !== ROLES[i]).length; }
    playOut(STATE, S); S.enterOffSeasonWindow(); if (STATE.screen === 'JOB_MARKET') break; } }
ok(off === 0, `${off} of our starters out of position at ${starts} season starts`); ok(aiOff === 0, `${aiOff} of ${aiAll} AI starters out of position`);
console.log(`season starts ${starts}, empty lanes ${empty}, AI starters out of position ${aiOff}/${aiAll}`);
console.log(errors ? `${errors} errors` : 'PASS');
process.exit(errors ? 1 : 0);
