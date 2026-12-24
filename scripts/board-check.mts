// Run: npx tsx scripts/board-check.mts
// Board goals: what is shown is what is judged, every goal can be played for, and secondary goals change confidence.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, B] = await Promise.all(['/engine/season.ts', '/engine/boardEngine.ts'].map(at));
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; console.log('FAIL', msg); } };
const CLUBS = ['BTR', 'NAVI', 'TLID', 'AE', 'ONIC', 'EVOS', 'DEWA', 'RRQ', 'GEEK'];
const review = (regularRank: number, finalMplRank = regularRank): any =>
  B.evaluateEndOfSeasonBoard({ regularRank, finalMplRank, wins: 8, losses: 8, isDomChamp: false, isWorldChamp: false, isPerfect: false, intlEventName: '', mvpName: '' });
const goal = (id: string): any => STATE.board.objectives.find((o: any) => o.id === id);
const young = (games: number): void => STATE.roster.forEach((p: any, i: number) => { p.age = i ? 25 : 19; p.gamesPlayed = games; });

for (const c of CLUBS) {
  const tg = B.clubTarget(c), start = (): void => S.startCareerS18(c);
  start(); ok(goal('MANDATORY_RANK').labelId.includes(tg.textId) && goal('MANDATORY_RANK').labelEn.includes(tg.textEn), `${c}: the Board page shows the goal of club selection`);
  ok(review(tg.rank, 9).mandatoryMet, `${c}: rank ${tg.rank} meets the goal`);
  start(); ok(!review(tg.rank + 1, 9).mandatoryMet, `${c}: rank ${tg.rank + 1} misses it`);
  start(); ok(review(9, 2).mandatoryMet === (tg.playoffRank !== null), `${c}: the playoffs count only where the goal says so`);
  start(); const derby = Boolean(goal('RIVALRY_PRIDE'));
  ok(derby !== Boolean(goal('YOUTH_DEV')), `${c}: one of the two secondary goals`);
  if (derby) ok(CLUBS.some((o) => B.getDerbyInfo(c, o)), `${c}: a derby goal needs a derby`);
  const end = (good: boolean): number => {
    start(); young(good && !derby ? 5 : 0); if (derby) { STATE.board.derbyWins = good ? 1 : 0; STATE.board.derbyLosses = good ? 1 : 2; }
    B.refreshLiveBoardObjectives(1); const live = goal(derby ? 'RIVALRY_PRIDE' : 'YOUTH_DEV').status;
    ok(good ? live === 'ON_TRACK' : live !== 'ON_TRACK', `${c}: live status of the secondary goal (${live})`);
    STATE.board.confidence = 50; review(tg.rank, 9);
    ok(goal(derby ? 'RIVALRY_PRIDE' : 'YOUTH_DEV').status === (good ? 'MET' : 'FAILED'), `${c}: secondary goal ${good ? 'met' : 'missed'}`);
    return STATE.board.confidence;
  };
  ok(end(true) - end(false) === 8, `${c}: the secondary goal moves confidence`);
}
// Careers from before: a derby goal without a derby is neither rewarded nor blamed
S.startCareerS18('NAVI'); goal('YOUTH_DEV').id = 'RIVALRY_PRIDE'; STATE.board.confidence = 50; review(1); ok(STATE.board.confidence === 62, 'no derby, no effect');
// Dismissal: low confidence, two misses with low confidence, or three misses
const sacked = (confidence: number, fails: number): boolean => { S.startCareerS18('BTR'); STATE.board.confidence = confidence; STATE.board.consecutiveMandatoryFails = fails; return review(9).wasSacked; };
ok(sacked(24, 0) && !sacked(60, 0), 'low confidence alone ends it'); ok(sacked(45, 1) && !sacked(80, 1), 'two misses end it only with low confidence'); ok(sacked(100, 2), 'three misses always end it');
// Defeats: 1 while the goal is met, 2 below it, 3 far below or last
const cost = (club: string, rank: number): number => { S.startCareerS18(club); const b0 = STATE.board.confidence; B.recordBoardMatchReaction('XXX', 'X', false, 'REGULAR', rank, 0); return b0 - STATE.board.confidence; };
ok([cost('GEEK', 8), cost('GEEK', 9), cost('DEWA', 6), cost('DEWA', 7), cost('ONIC', 5)].join() === '1,3,1,2,3', 'the price of a defeat follows the goal');
ok(B.buildJobMarket('SACKED', 19).offers.every((o: any) => o.expectationId === B.clubTarget(o.clubOrgId).textId), 'job offers show the real goal');
console.log(errors ? `${errors} errors` : 'PASS');
process.exit(errors ? 1 : 0);
