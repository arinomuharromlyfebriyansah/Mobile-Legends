// Run: npx tsx scripts/future-check.mts
// Feelings about staying: unrest, talks, promises, grudges, and that nobody stays stuck.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, D, U, P, Fin, W, L, Chat, A] = await Promise.all(['/engine/season.ts', '/engine/deals.ts', '/engine/playerFuture.ts', '/engine/payments.ts', '/engine/financeEngine.ts', '/engine/transferEngine.ts', '/engine/lockerRoom.ts', '/engine/playerChat.ts', '/engine/aiWorld.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
const TL = await at('/engine/transferList.ts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const open = (club = 'NAVI'): void => { S.startCareerS18(club); playOut(STATE, S); if (STATE.summary.wasSacked) return open(club); STATE.roster.filter(Boolean).forEach((p: any) => Object.assign(p, { unrest: undefined, unhappy: false, loyalty: 6, ambition: 6, morale: 74, rapport: 50 })); S.enterOffSeasonWindow(); STATE.roster.filter(Boolean).forEach((p: any) => (p.unrest = undefined)); STATE.roster.filter(Boolean).forEach((p: any) => { if (p.contract && !p.contract.isLoan) p.contract.seasonsLeft = Math.max(2, p.contract.seasonsLeft); }); STATE.promises = []; };
const big = (): string => ['ONIC', 'RRQ', 'TLID', 'BTR', 'EVOS'].filter((c) => STATE.worldPlayers.some((p: any) => p.clubId === c)).sort((a, b) => A.clubAppeal(b) - A.clubAppeal(a))[0];
const bid = (p: any, fee: number, club = big()): any => { D.restoreBid(p.id, club, fee); return D.dealFor(p.id); };
const real = STATE.rng; const roll = (v: number, f: () => any): any => { const r = STATE.rng; STATE.rng = () => v; try { return f(); } finally { STATE.rng = r; } }; void real;

// --- Refused bids
open(); const [a, b, c, e] = STATE.roster.filter(Boolean).filter((p: any) => !p.contract?.isLoan);
Object.assign(a, { ambition: 9, loyalty: 3 }); Object.assign(b, { ambition: 5, loyalty: 9 });
D.endTalks(bid(a, 900).id); D.endTalks(bid(b, 900).id);
console.log('unrest after a refusal: ambitious', a.unrest?.score, 'loyal', b.unrest?.score ?? 0);
ok(a.unrest?.score > (b.unrest?.score ?? 0) + 10 && STATE.inbox.some((m: any) => m.futurePlayerId === a.id), 'ambitious players mind more, and write');
ok(!U.talkBlocked(a), 'he can be talked to');
// --- A talk that works, one that fails, and the wait between them
const s0 = a.unrest.score; const r1 = roll(0.0, () => U.convince(a.id, 'PROJECT'));
ok(r1.ok && a.unrest.score < s0 && U.futureLevel(a) === 'CALM' && r1.reply && r1.coach, 'convinced'); ok(U.talkBlocked(a) && !U.convince(a.id, 'PROJECT'), 'one talk a week');
const s1 = a.unrest.score; D.endTalks(bid(a, 1000, 'EVOS').id); ok((a.unrest?.score ?? 0) - s1 < 14, 'a convinced player takes the next refusal calmly');
ok(Chat.getPlayerChat(a.id).length >= 2, 'the talk is kept in the chat');
Object.assign(c, { ambition: 9, loyalty: 3, transferListed: false }); c.unrest = { score: 70, cause: 'BID_REJECTED', clubName: 'ONIC', pull: 8, since: P.today(), fails: 1 };
roll(0.999, () => U.convince(c.id, 'FIRM')); ok(U.wantsOut(c) && c.unhappy, 'a second failure ends in a transfer request');
L.resolvePlayerComplaint(STATE.roster.indexOf(c)); ok(c.unhappy, 'the quick talk does not settle a transfer request');
const m0 = c.unrest.score; for (let i = 0; i < 200 && c.unrest; i++) { STATE.calDay++; U.tickFutures(); } ok(!c.unrest && !c.unhappy, `nobody stays stuck (was ${m0})`); STATE.calDay -= 0;

// --- What he says about a bid is what he feels when it is refused
for (const view of ['OPEN', 'STAY', 'REFUSES', 'WANTS']) for (const how of ['ask', 'silent']) {
  open(); const v = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); const d = bid(v, 900); STATE.inbox = []; const m = v.morale;
  const want = { OPEN: [6, 6], STAY: [5, 8], REFUSES: [4, 10], WANTS: [10, 2] }[view]!; Object.assign(v, { ambition: want[0], loyalty: want[1] });
  if (how === 'ask') D.askPlayer(d.id); const said = d.playerView ?? D.playerMoveView(v, d.clubId); D.endTalks(d.id);
  if (said === 'WANTS') ok(v.unrest?.score >= 20 && STATE.inbox.length === 1, `wanted to go: hurt (${v.unrest?.score})`); else ok(!v.unrest && v.morale >= m && !STATE.inbox.length, `said ${said}, so refusing is fine`);
}
open(); const fx = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); Object.assign(fx, { ambition: 10, loyalty: 2 }); const fd = bid(fx, 900); fd.playerView = 'OPEN'; D.endTalks(fd.id); ok(!fx.unrest, 'his given answer counts, whatever changed since');

// --- The transfer list is only ours to fill
open(); STATE.roster.filter(Boolean).forEach((p: any) => ok(!p.transferListed, 'the list starts empty')); const bench = STATE.roster[5]; if (bench) { Object.assign(bench, { rating: 88, unhappy: false, benchedStreak: 0 }); bench.contract.squadRole = 'STARTER'; for (let i = 0; i < 8; i++) L.evaluatePlayingTimePromises(); ok(bench.unhappy && !bench.transferListed, 'a benched player complains but does not list himself'); }
const lp = STATE.roster[2]; lp.contract.isLoan = false; TL.listPlayer(lp.id, 777); ok(lp.transferListed && TL.askingPriceJt(lp) === 777, 'listed by hand at a price'); TL.listPlayer(lp.id, 800); ok(lp.askJt === 800, 'price changed'); TL.unlistPlayer(lp.id); ok(!lp.transferListed && lp.askJt === undefined, 'and taken off');
lp.unrest = undefined; lp.unhappy = true; ok(TL.listingReaction(lp) === 'RELIEVED', 'who asked to be sold is relieved'); TL.listPlayer(lp.id); ok(!lp.unrest, 'and not hurt'); lp.unhappy = false;
const bids = (price: number): number => { let n = 0; for (let i = 0; i < 6; i++) { open('NAVI'); const s = STATE.roster.filter(Boolean).filter((p: any) => !p.contract?.isLoan).sort((x: any, y: any) => y.rating - x.rating)[0]; s.transferListed = true; s.askJt = Math.round(Fin.calcMarketValueJt(s) * price); const os = STATE.offSeason; while (STATE.offSeason === os && os.day < os.maxDays) { D.activeDeals().forEach((d: any) => D.endTalks(d.id)); S.advanceDay(true); } n += os.deals.filter((d: any) => d.dir === 'OUT' && d.playerId === s.id).length; } return n; };
const cheap = bids(0.8), dear = bids(2.5); console.log('bids for a listed player: cheap', cheap, 'far too dear', dear); ok(cheap > dear, 'the price matters');

// --- Listing
open(); const x = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); TL.listPlayer(x.id); const l0 = x.unrest?.score; ok(l0 >= 20, `listed unasked: upset (${l0})`); TL.unlistPlayer(x.id); ok((x.unrest?.score ?? 0) < l0 - 10, 'taking him off helps');
x.unrest = { score: 60, cause: 'BIGGER_CLUB', pull: 4, since: P.today(), fails: 0 }; TL.listPlayer(x.id); ok(x.unrest.score < 60, 'someone who wants to go is glad to be listed');

// --- Promises: contract
open(); const k = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); const promise = (p: any, o: string): any => { p.unrest = { score: 50, cause: 'BIGGER_CLUB', pull: 2, since: P.today(), fails: 0 }; const r = roll(0, () => U.convince(p.id, o)); ok(r?.ok && U.promiseOf(p.id), `promise ${o}`); return U.promiseOf(p.id); };
let pr = promise(k, 'CONTRACT'); STATE.finances.wageBudgetMonthlyJt = 9000; STATE.finances.balanceJt = 20000;
ok(U.convinceChances(k).filter((o: any) => o.promise).every((o: any) => o.blocked), 'only one open promise a player');
const res = Fin.renewPlayerContract(STATE.roster.indexOf(k), pr.need * 1.6, 3, 200, k.contract?.squadRole ?? 'STARTER'); ok(!U.promiseOf(k.id) && STATE.managerTrust?.kept === 1, `a new contract keeps the promise (${JSON.stringify(res)?.slice(0, 90)})`);
const k2 = STATE.roster.filter(Boolean).filter((p: any) => !p.contract?.isLoan)[1]; pr = promise(k2, 'CONTRACT'); let grace = false;
for (let i = 0; i < 40 && U.promiseOf(k2.id); i++) { STATE.calDay++; U.tickFutures(); grace ||= Boolean(U.promiseOf(k2.id)?.grace); }
ok(grace && !U.promiseOf(k2.id) && STATE.managerTrust.broken === 1 && k2.unrest.cause === 'PROMISE_BROKEN' && k2.unrest.score > 40, 'late, extended once, then broken');
ok(U.convinceFactors(k2).some((f: any) => /Janji/.test(f.label) && f.value < 0), 'a broken promise costs trust');

// --- Promises: signing
open(); const n = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); pr = promise(n, 'STRENGTHEN'); U.onSigned({ id: 'z', rating: pr.need - 1 }); ok(U.promiseOf(n.id), 'a weaker signing does not count'); U.onSigned({ id: 'z', rating: pr.need }); ok(!U.promiseOf(n.id) && STATE.managerTrust.kept === 1, 'the right one does');
n.unrest = undefined; pr = promise(n, 'STRENGTHEN'); for (let i = 0; i < 3; i++) U.onOfferMade({ rating: pr.need + 1 }); U.onWindowClosed(STATE.offSeason.toSeason); ok(!U.promiseOf(n.id) && !STATE.managerTrust.broken, 'three serious attempts are respected');
n.unrest = undefined; promise(n, 'STRENGTHEN'); for (let i = 0; STATE.offSeason && i < 200; i++) S.advanceDay(true); ok(STATE.managerTrust.broken === 1, 'doing nothing breaks it when the window closes');

// --- Promises: free to leave at a price
open(); const q = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan && STATE.roster.filter(Boolean).length > 5); pr = promise(q, 'SELL_IF');
let o = bid(q, Math.round(pr.need * 0.6)); ok(!D.promisedExit(o, q), 'a low bid does not count'); D.endTalks(o.id); ok(U.promiseOf(q.id), 'refusing a low bid is fine');
o = bid(q, Math.round(pr.need * 1.1), 'EVOS'); if (!D.promisedExit(o, q)) { D.endTalks(o.id); o = bid(q, Math.round(pr.need * 1.2)); }
ok(D.promisedExit(o, q), 'a full bid counts'); D.endTalks(o.id); ok(!U.promiseOf(q.id) && STATE.managerTrust.broken === 1 && q.unrest?.cause === 'PROMISE_BROKEN', 'refusing it breaks the promise');
open(); const q2 = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); if (STATE.roster.filter(Boolean).length < 6) STATE.roster.push(STATE.worldPlayers.find((p: any) => p.tier === 'LFT')); pr = promise(q2, 'SELL_IF'); o = bid(q2, Math.round(pr.need * 1.2)); D.acceptBid(o.id); ok(o.stage === 'DONE' && STATE.managerTrust.kept === 1 && !q2.grudge && !U.promises().length, 'letting him go as agreed keeps it');

// --- Sold against his will
open('ONIC'); if (STATE.roster.filter(Boolean).length < 6) STATE.roster.push(STATE.worldPlayers.find((p: any) => p.tier === 'LFT')); const h = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); const low = 'NAVI';
for (const loy of [3, 4, 5, 6, 7, 8, 9, 10]) { Object.assign(h, { loyalty: loy, ambition: 6 }); if (D.playerMoveView(h, low) === 'STAY') break; }
if (D.playerMoveView(h, low) === 'STAY') { D.acceptBid(bid(h, 900, low).id); ok(h.grudge?.clubId === 'ONIC' && /kecewa/.test(D.blockedReason(h) ?? ''), 'he will not come back for a while'); } else ok(false, `no STAY view found (${D.playerMoveView(h, low)})`);

// --- Whole seasons with a careless and a caring manager
const run = (style: 'careless' | 'caring', club: string): Record<string, number> => {
  const n: Record<string, number> = { letters: 0, requests: 0, maxOut: 0, daysOut: 0, days: 0, moraleSum: 0, promises: 0 }; const seen = new Set<string>(); let sacks = 0;
  S.startCareerS18(club);
  for (let i = 0; i < 1400 && STATE.seasonNum < 21; i++) {
    if (STATE.screen === 'SUMMARY') { if (STATE.summary.wasSacked) { sacks++; S.openManagerJobMarket('SACKED'); } else S.enterOffSeasonWindow(); continue; }
    if (STATE.screen === 'JOB_MARKET') { S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId); ok(!STATE.promises.length && STATE.roster.filter(Boolean).every((p: any) => !p.unrest || p.unrest.cause === 'BIGGER_CLUB'), 'a new club starts clean'); continue; }
    for (const d of [...D.activeDeals()]) if (d.dir === 'OUT' && D.needsAnswer(d)) D.endTalks(d.id);
    if (style === 'caring') for (const p of STATE.roster.filter(Boolean)) if (U.futureLevel(p) !== 'CALM' && !U.talkBlocked(p)) { const best = U.convinceChances(p).filter((z: any) => !z.blocked).sort((y: any, z: any) => z.chance - y.chance)[0]; if (U.convince(p.id, best.option)?.ok && best.promise) n.promises++; }
    for (const m of STATE.inbox) if (!seen.has(m.id)) { seen.add(m.id); if (m.futurePlayerId) n.letters++; if (/Asks to Leave/.test(m.titleEn)) n.requests++; ok(!/[{}]|undefined|NaN/.test(m.titleId + m.bodyId + (m.chips ?? []).join()), `letter ${m.titleId} ${m.bodyId} ${m.chips}`); }
    const out = STATE.roster.filter(Boolean).filter((p: any) => U.wantsOut(p)).length; n.maxOut = Math.max(n.maxOut, out); n.daysOut += out; n.days++; n.moraleSum += STATE.roster.filter(Boolean).reduce((s: number, p: any) => s + (p.morale ?? 74), 0) / STATE.roster.filter(Boolean).length;
    ok(STATE.roster.filter(Boolean).every((p: any) => !p.unrest || (p.unrest.score >= 0 && p.unrest.score <= 100)), 'score range'); ok(U.promises().length <= STATE.roster.filter(Boolean).length, 'promises bounded');
    if (STATE.offSeason || !(STATE.playoffs || 0)) { /* keep going */ }
    const F = Fl; if (F.todayUserMatch()) S.quickSimMatchToday(true); else if (!S.advanceDay(true)) S.concludeSeason();
  }
  ok(STATE.seasonNum >= 21, `reached S${STATE.seasonNum}`); n.morale = Math.round(n.moraleSum / n.days); delete (n as any).moraleSum; n.sacks = sacks; n.kept = STATE.managerTrust?.kept ?? 0; n.broken = STATE.managerTrust?.broken ?? 0; return n;
};
const Fl = await at('/engine/seasonFlow.ts'); void Fin; void W;
for (const club of ['NAVI', 'EVOS', 'ONIC']) for (const st of ['careless', 'caring'] as const) console.log(club, st, JSON.stringify(run(st, club)));
// --- A promised contract: every screen names the promised wage, less is refused and costs nothing, the promised wage settles it
S.startCareerS18('AE'); for (const v of STATE.roster.filter((x: any) => x && !x.contract?.isLoan)) {
  const slot = STATE.roster.indexOf(v); v.unrest = undefined; STATE.finances.balanceJt = 9000; const free = Fin.renewalAskJt(v); ok(roll(0, () => U.convince(v.id, 'CONTRACT')).ok, 'promise made'); const x = U.promiseOf(v.id), old = Fin.getPlayerMonthlyWageJt(v);
  ok(Fin.renewalAskJt(v, 'STARTER') === x.need && Fin.renewalAskJt(v, 'SUB') === x.need && x.need !== free, `${v.baseName} asks what was promised`);
  const cash = STATE.finances.balanceJt, low = Fin.renewPlayerContract(slot, x.need - 1, 2, 'STARTER'); ok(!low.ok && low.msg.includes(Fin.fmtJt(x.need)) && STATE.finances.balanceJt === cash && Fin.getPlayerMonthlyWageJt(v) === old && U.promiseOf(v.id) === x, 'less is refused, nothing is paid');
  // A save from before: he signed below the promise twice, and that money counts
  const twice = slot % 2 === 0; if (twice) { STATE.calDay++; [1, 2].forEach(() => Fin.recordFinanceEntry('EXPENSE', 30, `Bonus Perpanjangan Kontrak ${v.baseName} (2 Musim)`, 'x')); Fin.recordFinanceEntry('EXPENSE', 999, `Bonus Perpanjangan Kontrak ${v.baseName}x (2 Musim)`, 'x'); }
  ok(Fin.bonusCreditJt(v) === (twice ? 60 : 0), `credit ${Fin.bonusCreditJt(v)}`);
  if (slot === 1) v.unrest = { ...v.unrest, score: 90, cause: 'BID_REJECTED', since: P.today(), fails: 0 };
  const kept = STATE.managerTrust?.kept ?? 0, before = STATE.finances.balanceJt; const yes = Fin.renewPlayerContract(slot, x.need, 2, 'STARTER');
  ok(yes.ok && !U.promiseOf(v.id) && STATE.managerTrust.kept === kept + 1 && before - STATE.finances.balanceJt === Math.max(0, Math.round(x.need * 1.1) - (twice ? 60 : 0)) && Fin.bonusCreditJt(v) === 0, `${v.baseName}: the promised wage settles it (${yes.msg})`);
}
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
