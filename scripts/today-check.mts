// Run: npx tsx scripts/today-check.mts
// What holds "Lanjut": nothing important may lapse unseen, and no task may ever block for good.
import { register } from './lib/register.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, T, D, V, U, P, Fl, W, M] = await Promise.all(['/engine/season.ts', '/engine/todayTasks.ts', '/engine/deals.ts', '/engine/dealTerms.ts', '/engine/playerFuture.ts', '/engine/payments.ts', '/engine/seasonFlow.ts', '/engine/transferEngine.ts', '/engine/mdlLeague.ts'].map(at));
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const kinds = (): string[] => T.todayTasks().map((t: any) => t.kind);
const size = (): number => STATE.roster.filter(Boolean).length;

// --- Too few players: held, never passable, always solvable
const shorten = (n: number): void => { S.startCareerS18('ONIC'); while (STATE.offSeason) S.advanceDay(true); STATE.roster = STATE.roster.slice(0, n); };
for (const n of [4, 2, 0]) { shorten(n); ok(kinds()[0] === 'SHORT_SQUAD', `held with ${n}`); T.passTask('short'); ok(kinds()[0] === 'SHORT_SQUAD', 'cannot be passed'); T.fillSquad(); ok(size() === 5 && !kinds().includes('SHORT_SQUAD'), `assistant fills ${n} to five`); if (n === 4) ok(new Set(STATE.roster.filter(Boolean).map((p: any) => p.role)).size === 5 && STATE.roster[0].role === 'EXP', 'every role on its own slot'); }
shorten(3); STATE.worldPlayers = STATE.worldPlayers.filter((p: any) => p.tier !== 'LFT' && p.clubId !== STATE.roster[0].clubId.concat('_X')); STATE.finances.academyCallUpsUsed = 2; STATE.finances.balanceJt = 0; T.fillSquad(); ok(size() === 5, 'also with no free agents, no call-ups and no money');
shorten(4); for (let i = 0; i < 60 && !Fl.todayUserMatch(); i++) S.advanceDay(true); STATE.roster = STATE.roster.slice(0, 4); S.quickSimMatchToday(true); ok(size() === 5, 'no match with four players, whatever starts it');

// --- A bid is held on its last day, not before; passing it is a refusal
S.startCareerS18('ONIC'); while (STATE.offSeason.day < STATE.offSeason.maxDays && !D.activeDeals().length) { const p = STATE.roster.filter(Boolean).find((x: any) => !x.contract?.isLoan); D.restoreBid(p.id, 'EVOS', 900); }
const bid = D.activeDeals().find((d: any) => d.dir === 'OUT'); bid.dueDay = STATE.calDay + 1; ok(!kinds().includes('DEAL'), 'not held a day early'); bid.dueDay = STATE.calDay; ok(kinds().includes('DEAL'), 'held on the last day'); T.passTask(`deal:${bid.id}`); ok(bid.stage === 'FAILED' && !kinds().includes('DEAL'), 'passing refuses it');
// --- A promise and a letter that must be read
const k = STATE.roster.filter(Boolean).find((x: any) => !x.contract?.isLoan); STATE.promises.push({ id: 'x', kind: 'CONTRACT', playerId: k.id, playerName: k.baseName, madeOn: P.today(), dueOn: P.today(), season: 18, need: 50, tried: 0, grace: false });
let pt = T.todayTasks().find((t: any) => t.kind === 'PROMISE'); ok(pt && STATE.roster[pt.slot].id === k.id, 'promise due today'); T.passTask(pt.id); ok(!kinds().includes('PROMISE'), 'passed for today'); S.advanceDay(true); ok(STATE.promises[0]?.grace, 'and then he waits two more weeks');
STATE.inbox.unshift({ id: 'n', day: 0, dayLabel: '', category: 'BOARD', titleId: 'a', titleEn: 'a', bodyId: '', bodyEn: '', read: false, stop: true }); ok(kinds().includes('NOTICE'), 'a rare warning holds'); T.passTask('note:n'); ok(!kinds().includes('NOTICE'), 'until it is read');

// --- After a match the day goes on: the press holds it, then "Lanjut" ends it
const Me = await at('/engine/media.ts'); const Desk = await at('/engine/assistantDesk.ts');
const toMatch = (): number => { S.startCareerS18('ONIC'); while (STATE.offSeason) S.advanceDay(true); for (let i = 0; i < 90 && !Fl.todayUserMatch(); i++) S.advanceDay(true); T.todayTasks().forEach((t: any) => T.passTask(t.id)); return STATE.calDay; };
let day = toMatch(); S.quickSimMatchToday(false); const u0 = STATE.teams.find((t: any) => t.isUser); ok(STATE.calDay === day, 'the date stays after the match'); ok(!Fl.todayUserMatch() && kinds().includes('PRESS'), 'the match is over and the press waits');
S.quickSimMatchToday(false); S.openTodayMatch(); ok(u0.wins + u0.losses === 1 && STATE.screen === 'SEASON', 'it cannot be played twice');
STATE.media.press.questions.forEach((q: any) => Me.answerPress(q.id, q.answers[0].id)); ok(!kinds().includes('PRESS'), 'answered: free to go'); const st0 = STATE.roster[0].stamina; ok(S.advanceDay(true) && STATE.calDay === day + 1 && STATE.playedDay === null, 'one more click ends the day'); ok(STATE.roster[0].stamina > st0, 'and the squad rests at night');
day = toMatch(); S.quickSimMatchToday(false); const rel = STATE.media.mediaRel; T.passTask(T.todayTasks().find((t: any) => t.kind === 'PRESS').id); ok(STATE.media.press.done && STATE.media.mediaRel < rel, 'the assistant goes, at a price');
day = toMatch(); Desk.setDelegated('PRESS', true); S.quickSimMatchToday(false); ok(!kinds().includes('PRESS'), 'handed over: no hold'); Desk.setDelegated('PRESS', false);

// --- Complaints of our players hold the day until they are dealt with
const Lk = await at('/engine/lockerRoom.ts'); const Ch = await at('/engine/playerChat.ts'); const Cp = await at('/engine/complaints.ts');
const calmDay = (): any => { S.startCareerS18('ONIC'); while (STATE.offSeason) S.advanceDay(true); T.todayTasks().forEach((t: any) => T.passTask(t.id)); STATE.inbox = []; STATE.preSeasonCup.status = 'COMPLETED'; const q = STATE.roster[1]; Object.assign(q, { loyalty: 4, ambition: 9, rapport: 50 }); return q; };
const complain = (q: any): void => { U.upset(q, 60, 'BIGGER_CLUB', { pull: 5 }); };
let who = calmDay(); complain(who); const hold = T.todayTasks()[0]; ok(kinds().join() === 'COMPLAINT' && STATE.roster[hold.slot].id === who.id && hold.msgId, 'a player who is upset holds the day'); const r0 = who.rapport; T.passTask(hold.id); ok(!kinds().length && who.rapport === r0 - 3, 'left alone: free to go, at a price');
who = calmDay(); complain(who); U.convince(who.id, 'PROJECT'); ok(!kinds().includes('COMPLAINT'), 'talked to, whatever the outcome');
who = calmDay(); complain(who); who.unrest = undefined; ok(!kinds().length, 'over by itself');
who = calmDay(); const sixth = { ...STATE.roster[4], id: 'sub', baseName: 'Sub', rating: 84, unhappy: false, benchedStreak: 2, contract: { ...STATE.roster[4].contract, squadRole: 'STARTER' } }; STATE.roster.push(sixth); Lk.evaluatePlayingTimePromises(); ok(kinds().join() === 'COMPLAINT', 'the bench complaint holds'); Lk.resolvePlayerComplaint(STATE.roster.indexOf(sixth)); ok(!kinds().length && !sixth.unhappy, 'a promise of minutes settles it');
sixth.benchedStreak = 2; Lk.evaluatePlayingTimePromises(); Ch.sendPlayerChat(STATE.roster.indexOf(sixth), 'REASSURE', 'CALM', ''); ok(!Cp.openComplaints().some((c: any) => c.kind === 'BENCH'), 'so does a chat');
who = calmDay(); for (let i = 0; i < 60 && !who.burnoutDays; i++) { who.stamina = 20; Lk.checkBurnoutAfterMatch([who]); } ok(kinds().join() === 'COMPLAINT', 'burnout of a starter holds'); T.passTask(T.todayTasks()[0].id); ok(!kinds().length, 'play him anyway');
who = calmDay(); Desk.setDelegated('COMPLAINTS', true); complain(who); const r1 = who.rapport; ok(!kinds().length, 'handed over: no hold'); S.advanceDay(true); ok(who.rapport >= r1 && STATE.inbox.some((m: any) => m.titleEn === 'What I Settled Today'), 'the assistant listens and reports'); Desk.setDelegated('COMPLAINTS', false);

// --- Careers played by someone who lets everything pass
for (const club of ['ONIC', 'EVOS', 'NAVI', 'RRQ', 'GEEK']) {
  S.startCareerS18(club); const n: Record<string, number> = {}; let windowDays = 0, seasonDays = 0, heldW = 0, heldS = 0, maxList = 0; const seen = new Set<string>();
  for (let i = 0; i < 1600 && STATE.seasonNum < 21; i++) {
    if (STATE.screen === 'SUMMARY') { if (STATE.summary.wasSacked) S.openManagerJobMarket('SACKED'); else S.enterOffSeasonWindow(); continue; }
    if (STATE.screen === 'JOB_MARKET') { ok(!T.todayTasks().length, 'the job market is not held'); S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId); continue; }
    const tasks = T.todayTasks(); const inWindow = Boolean(STATE.offSeason); if (inWindow) windowDays++; else seasonDays++;
    if (tasks.length) { if (inWindow) heldW++; else heldS++; } maxList = Math.max(maxList, tasks.length);
    ok(new Set(tasks.map((t: any) => t.id)).size === tasks.length, 'task ids are unique');
    register(); for (const t of tasks) { n[t.kind] = (n[t.kind] ?? 0) + 1; ok(!/undefined|NaN|[{}]/.test(t.title + t.detail), `text ${t.title} ${t.detail}`); if (t.kind === 'SHORT_SQUAD') T.fillSquad(); else if (t.kind === 'CUP') M.simPreSeasonCup(false); else T.passTask(t.id); }
    // Refusing a bid can upset the player at once: that is a matter of its own
    for (let k = 0; k < 3; k++) T.todayTasks().filter((t: any) => t.kind === 'COMPLAINT').forEach((t: any) => { n.COMPLAINT = (n.COMPLAINT ?? 0) + 1; T.passTask(t.id); });
    const rest = T.todayTasks().filter((t: any) => t.kind !== 'CUP'); ok(!rest.length, `everything can be passed (${rest.map((t: any) => t.id)})`);
    if (STATE.offSeason && STATE.rng() < 0.12) { const list = STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && p.clubId !== STATE.config.franchiseId && !D.blockedReason(p) && !D.dealFor(p.id)); const p = list[Math.floor(STATE.rng() * list.length)]; if (p) D.sendOffer(p.id, V.cashTerms(D.askingRangeJt(p)[1])); }
    if (Fl.todayUserMatch()) S.quickSimMatchToday(true); else if (!S.advanceDay(true)) S.concludeSeason();
    for (const m of STATE.inbox) if (!seen.has(m.id)) { seen.add(m.id); ok(!/^Talks Lapsed/.test(m.titleEn), `lapsed unseen: ${m.titleEn}`); }
    ok(STATE.offSeason || size() >= 5 || T.squadShort() || STATE.screen !== 'SEASON', 'a short squad is noticed');
  }
  ok(STATE.seasonNum >= 21, `${club} reached S${STATE.seasonNum}`);
  console.log(club, JSON.stringify(n), `| held ${heldW} of ${windowDays} window days, ${heldS} of ${seasonDays} other days, longest list ${maxList}`);
  ok(heldS / seasonDays < 0.35, 'few stops outside the window'); ok(heldW / windowDays < 0.35, 'most window days are free');
}
void V; void U; void W;
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
