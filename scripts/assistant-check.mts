// Run: npx tsx scripts/assistant-check.mts
// Matters handed to the assistant: never hold the day, are settled sensibly, and are reported.
import { register } from './lib/register.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = (m: string) => alerts.push(m); g.confirm = () => true; const alerts: string[] = [];
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, T, D, Desk, K, F, Fl, V, P, A] = await Promise.all(['/engine/season.ts', '/engine/todayTasks.ts', '/engine/deals.ts', '/engine/assistantDesk.ts', '/engine/contracts.ts', '/engine/financeEngine.ts', '/engine/seasonFlow.ts', '/engine/dealTerms.ts', '/engine/payments.ts', '/engine/aiWorld.ts'].map(at));
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const report = (): any => STATE.inbox.find((m: any) => m.titleEn === 'What I Settled Today');

// --- One matter at a time
S.startCareerS18('ONIC'); ok(!STATE.delegated.length, 'nothing is handed over at first');
const [x, y] = STATE.roster.slice(5).filter((p: any) => !p.contract?.isLoan); STATE.inbox = [];
D.restoreBid(x.id, 'EVOS', 5000); D.restoreBid(y.id, 'BTR', 5000); const dx = D.dealFor(x.id), dy = D.dealFor(y.id); dx.dueDay = dy.dueDay = STATE.calDay; x.transferListed = true;
ok(T.todayTasks().filter((t: any) => t.kind === 'DEAL').length === 2, 'held while they are mine'); Desk.setDelegated('BIDS', true); ok(!T.todayTasks().some((t: any) => t.kind === 'DEAL'), 'not held once handed over');
Desk.settleDelegated(); ok(dx.stage === 'DONE' && dy.stage === 'FAILED', `listed player sold, the other kept (${dx.stage} ${dy.stage})`); ok(report()?.bodyId.includes(x.baseName) && report().bodyId.includes(y.baseName), 'reported');
const z = STATE.roster[1]; z.transferListed = true; D.restoreBid(z.id, 'EVOS', 60); D.dealFor(z.id).dueDay = STATE.calDay; Desk.settleDelegated(); ok(STATE.roster.includes(z), 'never below a fair price');
STATE.inbox.unshift({ id: 'n', day: 0, dayLabel: '', category: 'BOARD', titleId: 'a', titleEn: 'a', bodyId: '', bodyEn: '', read: false, stop: true }); Desk.setAllDelegated(true); ok(T.todayTasks().some((t: any) => t.kind === 'NOTICE'), 'rare warnings still come to me');
STATE.inbox = []; Desk.settleDelegated(); ok(!report(), 'no letter on a quiet day');

// --- Whole careers, everything handed over
for (const club of ['ONIC', 'EVOS', 'NAVI', 'RRQ', 'GEEK']) {
  S.startCareerS18(club); Desk.setAllDelegated(true); const n = { reports: 0, renewed: 0, letGo: 0, sold: 0, refused: 0, sacked: 0, press: 0, held: 0, days: 0 }; const seen = new Set<string>(); let sum = 0;
  for (let i = 0; i < 2400 && STATE.seasonNum < 23; i++) {
    if (STATE.screen === 'SUMMARY') { if (STATE.summary.wasSacked) { n.sacked++; S.openManagerJobMarket('SACKED'); } else S.enterOffSeasonWindow(); continue; }
    if (STATE.screen === 'JOB_MARKET') { S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId); ok(STATE.delegated.length, 'the choice moves along to a new club'); continue; }
    register(); const tasks = T.todayTasks(); ok(tasks.every((t: any) => t.kind === 'NOTICE'), `held by ${tasks.map((t: any) => t.kind)}`); if (tasks.length) n.held++; tasks.forEach((t: any) => T.passTask(t.id)); n.days++;
    if (STATE.offSeason && STATE.rng() < 0.08) { const list = STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && p.clubId !== STATE.config.franchiseId && !D.blockedReason(p) && !D.dealFor(p.id)); const p = list[Math.floor(STATE.rng() * list.length)]; if (p) D.sendOffer(p.id, V.cashTerms(D.askingRangeJt(p)[1])); }
    if (Fl.todayUserMatch()) S.quickSimMatchToday(true); else if (!S.advanceDay(true)) S.concludeSeason();
    for (const m of STATE.inbox) if (!seen.has(m.id)) { seen.add(m.id); if (/Press Conference/.test(m.titleEn)) n.press++; ok(!/^Talks Lapsed|Got No Answer/.test(m.titleEn), `nobody dealt with ${m.titleEn}`); if (m.titleEn === 'What I Settled Today') { n.reports++; n.renewed += (m.bodyId.match(/Memperpanjang/g) ?? []).length; n.letGo += (m.bodyId.match(/Tidak memperpanjang/g) ?? []).length; n.sold += (m.bodyId.match(/Menerima/g) ?? []).length; n.refused += (m.bodyId.match(/Menolak/g) ?? []).length; ok(!/undefined|NaN|[{}]/.test(m.bodyId), m.bodyId); } }
    if (!STATE.offSeason && STATE.screen === 'SEASON') { ok(STATE.calDay < 1 || STATE.roster.filter(Boolean).length >= 5, 'always five players'); }
    sum += STATE.roster.slice(0, 5).reduce((s: number, p: any) => s + (p?.rating ?? 0), 0) / 5;
  }
  ok(STATE.seasonNum >= 23, `${club} reached S${STATE.seasonNum}`); ok(!n.press, 'no invitations to press conferences');
  console.log(club, JSON.stringify(n), 'average starter', (sum / n.days).toFixed(1));
}
ok(!alerts.length, `no browser alerts (${alerts[0]})`); void K; void F; void P; void A;
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
