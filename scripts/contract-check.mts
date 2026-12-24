// Run: npx tsx scripts/contract-check.mts
// A contract that runs out means something: warnings, renewal, leaving for free, and a squad that survives it.
import { register } from './lib/register.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, T, D, U, K, F, Fl, M] = await Promise.all(['/engine/season.ts', '/engine/todayTasks.ts', '/engine/deals.ts', '/engine/playerFuture.ts', '/engine/contracts.ts', '/engine/financeEngine.ts', '/engine/seasonFlow.ts', '/engine/mdlLeague.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
const { renewExpired } = await import('./lib/renew.mts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const open = (club: string): void => { S.startCareerS18(club); ok(!K.expiredPlayers().length, 'nobody is out of contract in a new career'); while (STATE.offSeason) S.advanceDay(true); STATE.roster.filter(Boolean).forEach((p: any, i: number) => { p.contract.seasonsLeft = i < 2 ? 1 : 3; }); playOut(STATE, S); if (STATE.summary.wasSacked) return open(club); STATE.roster.filter(Boolean).forEach((p: any) => Object.assign(p, { loyalty: 6, ambition: 6, unrest: undefined })); S.enterOffSeasonWindow(); };
const last = (): void => { while (STATE.offSeason && STATE.offSeason.day < STATE.offSeason.maxDays) { D.activeDeals().forEach((d: any) => D.endTalks(d.id)); S.advanceDay(true); } };
const kinds = (): string[] => T.todayTasks().map((t: any) => t.kind);

open('ONIC');
let gone = K.expiredPlayers(); ok(gone.length >= 1, `contracts are over (${gone.length})`);
ok(STATE.inbox.some((m: any) => m.contractIds?.includes(gone[0].id)), 'the letter lists him'); ok(!kinds().includes('CONTRACT'), 'not held before deadline day');
// Renewal: below his price no, at his price yes; the price rises when another club calls
const a = gone[0]; const i = STATE.roster.indexOf(a); const ask = F.renewalAskJt(a); a.wantedBy = 'RRQ'; ok(F.renewalAskJt(a) > ask, 'another club makes him dearer'); a.wantedBy = undefined;
STATE.finances.balanceJt = 30000; ok(!F.renewPlayerContract(i, ask - 1, 2, 'STARTER').ok, 'below his price'); a.unrest = { score: 90, cause: 'BIGGER_CLUB', pull: 4, since: 0, fails: 0 }; ok(!F.renewPlayerContract(i, ask * 3, 2, 'STARTER').ok, 'someone who wants out will not sign'); a.unrest = undefined; a.unhappy = false;
ok(F.renewPlayerContract(i, F.renewalAskJt(a), 2, 'STARTER').ok && !K.isExpired(a) && a.contract.seasonsLeft === 2, 'at his price');
// Let one go: held on the last day, one by one, gone after it
if (!K.expiredPlayers().length) STATE.roster.filter(Boolean).find((p: any) => p !== a && !p.contract.isLoan).contract.seasonsLeft = 0;
const b = K.expiredPlayers()[0]; Object.assign(b, { loyalty: 10, ambition: 4, renewalTalk: undefined }); last(); if (!K.expiredPlayers().includes(b)) ok(false, 'still here on the last day');
ok(kinds().includes('CONTRACT'), 'held on deadline day'); T.passTask(`contract:${b.id}`); ok(!kinds().includes('CONTRACT') || K.expiredPlayers().length > 1, 'let go'); ok(STATE.roster.includes(b), 'he stays until the evening');
K.expiredPlayers().forEach((p: any) => T.passTask(`contract:${p.id}`)); S.advanceDay(true);
ok(!STATE.roster.filter(Boolean).some((p: any) => p.id === b.id) && !STATE.offSeason, 'gone when the window closes'); ok((b.tier === 'LFT') || (b.tier === 'MPL' && b.clubId !== 'ONIC' && b.contract.seasonsLeft === 2), `he has a new place (${b.clubId})`);
ok(b.grudge?.clubId === 'ONIC', 'never asked although he wanted to stay: he remembers'); ok(STATE.inbox.some((m: any) => /Leaves for Free/.test(m.titleEn)) && STATE.inbox.some((m: any) => /Window Has Closed/.test(m.titleEn) && m.bodyId.includes(b.baseName)), 'letters');
if (b.tier === 'LFT') { const n = STATE.roster.filter(Boolean).length; STATE.roster = STATE.roster.slice(0, 4); S.signWorldPlayer(b.id); ok(!STATE.roster.includes(b), 'no way back through the emergency door'); void n; }
// Everyone's contract is over and the manager does nothing
open('EVOS'); STATE.roster.filter(Boolean).forEach((p: any) => { if (!p.contract.isLoan) p.contract.seasonsLeft = 0; }); STATE.promises = [{ id: 'z', kind: 'CONTRACT', playerId: STATE.roster[0].id, playerName: 'x', madeOn: 0, dueOn: 1e6, season: 19, need: 50, tried: 0, grace: false }]; STATE.managerTrust = { kept: 0, broken: 0 };
last(); K.expiredPlayers().forEach((p: any) => T.passTask(`contract:${p.id}`)); STATE.offSeason.loanReviews.forEach((r: any) => !r.resolved && T.passTask(`loan:${r.playerId}`)); S.advanceDay(true);
ok(STATE.managerTrust.broken === 1 && !STATE.promises.length, 'a promised contract that never came counts'); ok(T.squadShort(), 'too few players: held'); T.fillSquad(); ok(STATE.roster.filter(Boolean).length === 5, 'and solvable'); for (let k = 0; k < 40; k++) { if (Fl.todayUserMatch()) S.quickSimMatchToday(true); else S.advanceDay(true); } ok(STATE.calDay > 0, 'the season goes on');

// Whole careers: a careless and a careful manager
const run = (club: string, careful: boolean): void => {
  S.startCareerS18(club); const n = { windows: 0, over: 0, left: 0, suitors: 0, stops: 0, sacked: 0 }; const seen = new Set<string>(); const start = STATE.seasonNum; let w: any = null; let sum = 0, days = 0;
  for (let k = 0; k < 2600 && STATE.seasonNum < start + 5; k++) {
    if (STATE.screen === 'SUMMARY') { if (STATE.summary.wasSacked) { n.sacked++; S.openManagerJobMarket('SACKED'); } else S.enterOffSeasonWindow(); continue; }
    if (STATE.screen === 'JOB_MARKET') { S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId); continue; }
    if (STATE.offSeason && STATE.offSeason !== w) { w = STATE.offSeason; n.windows++; n.over += K.expiredPlayers().length; }
    if (careful && STATE.offSeason) renewExpired(STATE, F);
    register(); for (const t of T.todayTasks()) { if (t.kind === 'CONTRACT') n.stops++; if (t.kind === 'SHORT_SQUAD') T.fillSquad(); else if (t.kind === 'CUP') M.simPreSeasonCup(false); else T.passTask(t.id); }
    for (let k = 0; k < 3; k++) T.todayTasks().filter((t: any) => t.kind === 'COMPLAINT').forEach((t: any) => T.passTask(t.id));
    ok(!T.todayTasks().some((t: any) => t.kind !== 'CUP'), 'nothing keeps blocking');
    if (Fl.todayUserMatch()) S.quickSimMatchToday(true); else if (!S.advanceDay(true)) S.concludeSeason();
    for (const m of STATE.inbox) if (!seen.has(m.id)) { seen.add(m.id); if (/Leaves for Free/.test(m.titleEn)) n.left++; if (/Are Talking to/.test(m.titleEn)) n.suitors++; ok(!/[{}]|undefined|NaN/.test(m.titleId + m.bodyId + (m.chips ?? []).join()), `letter ${m.titleId} ${m.bodyId}`); }
    if (!STATE.offSeason && STATE.screen === 'SEASON') { ok(!K.expiredPlayers().length || STATE.calDay > 0, 'nobody plays without a contract'); sum += STATE.roster.slice(0, 5).filter(Boolean).reduce((s: number, p: any) => s + p.rating, 0) / 5; days++; }
  }
  ok(STATE.seasonNum >= start + 5, `${club} reached S${STATE.seasonNum}`);
  ok(STATE.worldPlayers.every((p: any) => p.tier !== 'MPL' || !p.clubId || STATE.worldPlayers.filter((x: any) => x.clubId === p.clubId && x.tier === 'MPL').length <= 14), `no club overflows ${JSON.stringify(Object.entries(STATE.worldPlayers.filter((x: any) => x.tier === 'MPL').reduce((m: any, x: any) => ((m[x.clubId] ??= []).push(`${x.baseName}/${x.movedFor ?? '-'}/${x.contract?.squadRole}/${x.contract?.isLoan ? 'loan' : ''}/${STATE.roster.includes(x) ? 'R' : ''}`), m), {})).filter(([, v]: any) => v.length > 10))} user ${STATE.config.franchiseId}`);
  console.log(club, careful ? 'careful ' : 'careless', JSON.stringify(n), 'average starter', (sum / days).toFixed(1));
};
for (const c of ['ONIC', 'EVOS', 'NAVI']) { run(c, false); run(c, true); }
void U;
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
