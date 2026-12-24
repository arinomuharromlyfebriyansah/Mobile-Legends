// Run: npx tsx scripts/ai-budget-check.mts
// AI clubs pay for their players: money only moves between clubs, nobody spends more than he has, and the market stays alive.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, B, D, C, T] = await Promise.all(['/engine/season.ts', '/engine/aiBudget.ts', '/engine/deals.ts', '/data/clubs.ts', '/engine/todayTasks.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
const { renewExpired } = await import('./lib/renew.mts');
const Fin = await at('/engine/financeEngine.ts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 25) console.log('FAIL', msg); } };
const ids = C.S18_CLUBS.map((c: any) => c.orgId);
const others = (): string[] => ids.filter((i: string) => i !== STATE.config.franchiseId);

const signings: number[] = [], bids: number[] = [], spent: number[] = []; let sold = 0;
for (const club of ['ONIC', 'GEEK', 'EVOS', 'DEWA', 'BTR', 'AE']) {
  S.startCareerS18(club);
  for (let season = 0; season < 3; season++) {
    while (STATE.offSeason) S.advanceDay(true);
    playOut(STATE, S); S.enterOffSeasonWindow();
    const os = STATE.offSeason, start: Record<string, number> = Object.fromEntries(others().map((i) => [i, B.aiBudgetJt(i)]));
    ok(others().every((i) => start[i] === Math.round(C.getS18ClubProfile(i).budgetJt * 0.6)), 'every window starts with a fresh budget');
    let got = 0, seen = 0; const paid = new Set<string>();
    while (STATE.offSeason === os) {
      renewExpired(STATE, Fin);
      for (const d of D.activeDeals().filter((x: any) => x.dir === 'OUT' && x.stage === 'CLUB_REPLY')) {
        ok(d.limitJt <= B.aiBudgetJt(d.clubId) + 1, `${d.clubId} bids up to ${d.limitJt} with ${B.aiBudgetJt(d.clubId)}`);
        if (STATE.roster.filter(Boolean).length > 6 && season < 2) {
          const before = B.aiBudgetJt(d.clubId), fee = d.terms.feeJt; D.acceptBid(d.id);
          if (d.stage === 'DONE') { sold++; ok(B.aiBudgetJt(d.clubId) === Math.max(0, before - fee), 'a club that buys from us pays the fee'); }
        }
      }
      others().forEach((i) => ok(B.aiBudgetJt(i) >= 0 && B.aiFreeJt(i) <= B.aiBudgetJt(i), `${i} is never overdrawn`));
      T.todayTasks().forEach((t: any) => T.passTask(t.id));
      S.advanceDay(true);
      got = os.newsFeed.filter((n: any) => n.kind === 'OFFICIAL' && / sign | win the race/.test(n.textEn) && !n.textEn.startsWith(STATE.config.teamName)).length; seen = os.bidsReceived;
    }
    signings.push(got); bids.push(seen); void paid;
    spent.push(others().reduce((a, i) => a + Math.max(0, start[i] - (os.aiBudget?.[i] ?? start[i])), 0));
    if (STATE.screen === 'JOB_MARKET') break;
  }
}
const avg = (l: number[]): number => +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1);
ok(avg(signings) >= 3 && Math.max(...signings) <= 20, `the market stays alive (${avg(signings)} signings per window)`);
ok(avg(bids) >= 1, `clubs still bid for our players (${avg(bids)} per window)`);
ok(avg(spent) > 0, 'clubs spend money'); ok(sold > 0, 'we could sell to them');
// A purchase from an AI club gives it the money
S.startCareerS18('ONIC'); const b0 = B.aiBudgetJt('RRQ'); B.aiTransferFee('ONIC', 'RRQ', 500); ok(B.aiBudgetJt('RRQ') === b0 + 500, 'our fee goes to the seller');
B.aiTransferFee('RRQ', 'EVOS', 300); ok(B.aiBudgetJt('RRQ') === b0 + 200, 'and he can spend it');
console.log(`signings ${signings.join(' ')} | bids for us ${avg(bids)} | net spending per window ${avg(spent)} Jt | sold ${sold}`);
console.log(errors ? `${errors} errors` : 'PASS');
process.exit(errors ? 1 : 0);
