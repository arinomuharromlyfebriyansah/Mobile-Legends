// Run: npx tsx scripts/drama-check.mts
// Bidding wars, auctions, teammates' questions, rumours, deadline day and old players with a grudge.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, D, V, W, Q, R, X, U, A, T, Fl, B] = await Promise.all(['/engine/season.ts', '/engine/deals.ts', '/engine/dealTerms.ts', '/engine/transferEngine.ts', '/engine/squadQuestions.ts', '/engine/rumours.ts', '/engine/exPlayers.ts', '/engine/playerFuture.ts', '/engine/aiWorld.ts', '/engine/team.ts', '/engine/seasonFlow.ts', '/engine/biddingWar.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const open = (club: string): void => { S.startCareerS18(club); playOut(STATE, S); if (STATE.summary.wasSacked) return open(club); S.enterOffSeasonWindow(); STATE.finances.transferBudgetJt = 30000; STATE.finances.balanceJt = 40000; STATE.roster.filter(Boolean).forEach((p: any) => { p.unrest = undefined; Object.assign(p, { loyalty: 6, ambition: 6, morale: 74, rapport: 50 }); }); STATE.roster.filter(Boolean).forEach((p: any) => { if (p.contract && !p.contract.isLoan) p.contract.seasonsLeft = Math.max(2, p.contract.seasonsLeft); }); STATE.promises = []; while (STATE.roster.filter(Boolean).length > 6) S.demoteToAcademy(STATE.roster.length - 1); };
const market = (): any[] => STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && p.clubId !== STATE.config.franchiseId && p.nationality === 'ID').sort((a: any, b: any) => b.rating - a.rating);
const until = (d: any): void => { for (let i = 0; i < 6 && (d.stage === 'CLUB_WAIT' || d.stage === 'PLAYER_WAIT'); i++) W.advanceOffSeasonDay(true); };

// --- Bidding war: win it, lose it, walk away
open('ONIC');
const race = (skip: string[]): any => { for (const p of market()) { if (skip.includes(p.id) || D.blockedReason(p) || D.dealFor(p.id)) continue; const club = ['EVOS', 'RRQ', 'BTR', 'TLID', 'AE', 'GEEK', 'NAVI', 'DEWA'].find((c) => B.canSign(c, p)); if (!club) continue; D.sendOffer(p.id, V.cashTerms(D.askingRangeJt(p)[1] * 1.05)); const d = D.dealFor(p.id); if (!d) continue; d.raced = true; const v = d.terms.feeJt * 1.1; d.rivalClub = { clubId: club, clubName: W.getClubNameById(club), valueJt: v, limitJt: v * 1.1, raises: 0 }; d.stage = 'CLUB_REPLY'; d.counter = V.cashTerms(Math.round(v * 1.03)); d.dueDay = STATE.calDay + 3; return { d, p, club }; } throw new Error('no race'); };
const w1 = race([]); ok(D.acceptCounter(w1.d.id).ok && w1.d.stage === 'CLUB_WAIT', 'raising is a new bid'); let n = 0;
while (w1.d.rivalClub && n++ < 5) { until(w1.d); if (w1.d.stage === 'CLUB_REPLY') D.acceptCounter(w1.d.id); }
ok(w1.d.stage === 'PLAYER_TERMS' && !w1.d.rivalClub && n <= 4, `the rival gives up after a few rounds (${w1.d.stage}, ${n})`);
const w2 = race([w1.p.id]); D.endTalks(w2.d.id); ok(w2.p.clubId === w2.club && w2.d.stage === 'FAILED' && STATE.inbox[0].dealId === w2.d.id, 'walking away sends him to the rival');
const w3 = race([w1.p.id, w2.p.id]); D.sendOffer(w3.p.id, V.cashTerms(Math.round(w3.d.rivalClub.valueJt * 0.9))); until(w3.d); ok(w3.d.stage === 'FAILED' && w3.p.clubId === w3.club, 'bidding less loses the race');
const w4 = race([w1.p.id, w2.p.id, w3.p.id]); D.payReleaseClause(w4.p.id); ok(w4.d.stage === 'PLAYER_TERMS' && !w4.d.rivalClub, 'the release clause ends the race');

// --- Two clubs for our player
open('RRQ'); const s1 = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); D.restoreBid(s1.id, 'EVOS', 1000); let a = D.dealFor(s1.id);
a.rivalClub = { clubId: 'BTR', clubName: 'BTR', valueJt: 0, limitJt: 2600, raises: 0 }; a.limitJt = 1500; const fee0 = a.terms.feeJt; D.startAuction(a.id); until(a);
ok(a.stage === 'CLUB_REPLY' && !a.rivalClub && a.terms.feeJt >= fee0 && ['EVOS', 'BTR'].includes(a.clubId), `auction (${a.clubId} ${a.terms.feeJt})`); ok(D.counterBid(a.id, a.terms).ok === false, 'the result is final');

// --- A mainstay is sold: somebody asks
const sell = (view: string): any => { const p = STATE.roster.slice(0, 5).filter((x: any) => x && !x.contract?.isLoan).sort((x: any, y: any) => y.rating - x.rating)[0]; if (view === 'WANTS') p.unrest = { score: 90, cause: 'BIGGER_CLUB', pull: 5, since: 0, fails: 0 }; D.restoreBid(p.id, 'NAVI', 1500); const d = D.dealFor(p.id); D.acceptBid(d.id); return { p, d }; };
const m0 = STATE.roster.filter(Boolean).reduce((x: number, p: any) => x + p.morale, 0) / STATE.roster.filter(Boolean).length; if (a.stage !== 'DONE') D.endTalks(a.id);
const x1 = sell('WANTS'); let q = Q.questions()[0]; ok(x1.d.stage === 'DONE' && q?.soldId === x1.p.id && q.willing && STATE.inbox.some((m: any) => m.squadQuestionId === q.id), 'a teammate asks'); ok(STATE.roster.filter(Boolean).reduce((x: number, p: any) => x + p.morale, 0) / STATE.roster.filter(Boolean).length < m0, 'the squad feels it');
Q.answerSquad(q.id, 'HIS_WISH'); ok(q.good && q.replyText && !/[{}]/.test(q.coachText + q.replyText) && q.effects.length, 'the truth is accepted'); const e0 = JSON.stringify(q.effects); Q.answerSquad(q.id, 'END_TALK'); ok(JSON.stringify(q.effects) === e0, 'one answer only');
if (STATE.roster.filter(Boolean).length < 6) STATE.roster.push(...STATE.worldPlayers.filter((p: any) => p.tier === 'LFT').slice(0, 2)); const x2 = sell('WANTS'); q = Q.questions()[0]; ok(q.soldId === x2.p.id, 'second question'); Q.answerSquad(q.id, 'REINVEST'); ok(U.promiseOf(q.askerId)?.kind === 'STRENGTHEN', 'reinvesting is a promise');
if (STATE.roster.filter(Boolean).length < 6) STATE.roster.push(...STATE.worldPlayers.filter((p: any) => p.tier === 'LFT' && !STATE.roster.includes(p)).slice(0, 2)); sell('WANTS'); q = Q.questions()[0]; for (let i = 0; i < 7; i++) S.advanceDay(true); ok(q.ignored && STATE.inbox.some((m: any) => /Got No Answer/.test(m.titleEn)), 'silence is noticed');

// --- Rumours: what is announced happens, and denials count
const rec = { TRUE: 0, FALSE: 0, DROPPED: 0, OPEN: 0 } as Record<string, number>; let ours = 0, windows = 0, panic = 0, bargains = 0, wars = 0, seconds = 0, reports = 0; const vols: number[] = [];
for (const club of ['EVOS', 'ONIC', 'NAVI', 'BTR', 'GEEK', 'AE']) {
  open(club); windows++; const os = STATE.offSeason; let denied: any = null;
  while (STATE.offSeason && STATE.offSeason === os) {
    for (const d of [...D.activeDeals()]) if (d.dir === 'OUT' && d.stage === 'CLUB_REPLY') { if (d.rivalClub) seconds++; if (!d.rivalClub || d.auction) D.endTalks(d.id); else D.startAuction(d.id); }
    if (os.day < os.maxDays && STATE.rng() < 0.15) { const list = market().filter((p) => !D.blockedReason(p) && !D.dealFor(p.id)).slice(0, 15); const p = list[Math.floor(STATE.rng() * list.length)]; if (p) D.sendOffer(p.id, V.cashTerms(D.askingRangeJt(p)[1])); }
    for (const d of [...D.activeDeals()]) if (d.dir === 'IN' && d.stage !== 'CLUB_WAIT') { if (d.rivalClub) wars++; D.endTalks(d.id); }
    if (!denied) { denied = os.rumours?.find((r: any) => r.ours && r.status === 'OPEN'); if (denied) R.denyRumour(denied.id); }
    S.advanceDay(true); for (const m of STATE.inbox) ok(!/[{}]|undefined|NaN/.test(m.titleId + m.bodyId + (m.chips ?? []).join()), `letter ${m.titleId} | ${m.bodyId}`);
    if (STATE.offSeason === os && os.day === os.maxDays) { panic += STATE.inbox.filter((m: any) => m.dealId && /panik|larut/.test(m.titleId + m.bodyId)).length; bargains += os.bargains?.length ?? 0; ok(STATE.inbox.filter((m: any) => m.offerPlayerId).length >= (os.bargains?.length ?? 0), 'a bargain comes with a letter'); }
  }
  reports += STATE.inbox.some((m: any) => /Window Has Closed/.test(m.titleEn)) ? 1 : 0; const mv: any = Object.values(os.clubMoves); vols.push(mv.reduce((s: number, m: any) => s + m.in, 0)); ok(mv.every((m: any) => m.in <= 3), 'signing limits hold');
  if (denied) ok(denied.denied, 'denied'); for (const r of os.rumours ?? []) { rec[r.status]++; if (r.ours) ours++; if (r.status === 'TRUE' && !r.ours) ok(r.real, 'only real rumours come true'); }
  ok(!STATE.worldPlayers.some((p: any) => os.bargains?.includes(p.id) && p.clubId !== STATE.config.franchiseId && p.transferListed), 'bargains end with the window');
}
console.log('rumours', JSON.stringify(rec), 'ours', ours, '| windows', windows, 'panic', panic, 'bargains', bargains, 'race days', wars, 'second buyers', seconds, 'reports', reports, 'AI signings', vols.join(' '));
ok(!rec.OPEN && rec.TRUE > 3 && rec.FALSE > 2, 'rumours are settled'); ok(Math.max(...vols) <= 17, 'the market stays calm'); ok(reports >= 4, 'a report closes the window');

// --- An old player with a grudge
S.startCareerS18('EVOS'); const opp = STATE.teams.find((t: any) => t.id === 'RRQ'); ok(X.exPlayerEdge(opp) === 0, 'no edge without a grudge'); const me = STATE.teams.find((t: any) => t.isUser);
const rate = (): number => { let w = 0; for (let i = 0; i < 6000; i++) w += T.simulateSeries(me, opp, 1).winner.isUser ? 1 : 0; return w / 60; }; const r0 = rate();
const rrq = STATE.worldPlayers.filter((p: any) => p.clubId === 'RRQ' && p.tier === 'MPL'); /* a certain starter: no reserve comes close */ const old = rrq.filter((p: any) => !rrq.some((x: any) => x !== p && x.role === p.role && x.rating >= p.rating - 6)).sort((x: any, y: any) => y.rating - x.rating)[0]; old.grudge = { clubId: 'EVOS', untilSeason: 20 }; const r1 = rate();
console.log(`win rate against a club with a hurt old player: ${r0.toFixed(1)}% -> ${r1.toFixed(1)}%`); ok(X.exPlayerEdge(opp) > 0 && r1 < r0 && r0 - r1 < 9, 'he makes it a little harder'); STATE.seasonNum = 20; ok(X.exPlayerEdge(opp) === 0, 'the grudge passes'); STATE.seasonNum = 18;
for (let i = 0; i < 260 && !STATE.playoffs; i++) { if (Fl.todayUserMatch()) S.quickSimMatchToday(true); else S.advanceDay(true); }
ok(STATE.media.headlines.length && (STATE.narrative?.events ?? []).some((e: any) => e.type === 'letter:ex_meeting'), 'the analyst warns before we meet him'); void A;
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
