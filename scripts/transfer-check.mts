// Run: npx tsx scripts/transfer-check.mts
// Rules of the transfer market: prices, talks, instalments, bonuses, sell-ons, bans, and a bot manager that trades for several seasons.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
const LS: Record<string, string> = {};
g.document = mkEl(); g.window = g; g.localStorage = { getItem: (k: string) => LS[k] ?? null, setItem(k: string, v: string) { LS[k] = v; }, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, D, V, P, C, F, W, Fin, Per] = await Promise.all(['/engine/season.ts', '/engine/deals.ts', '/engine/dealTerms.ts', '/engine/payments.ts', '/engine/seasonCalendar.ts', '/engine/seasonFlow.ts', '/engine/transferEngine.ts', '/engine/financeEngine.ts', '/core/persistence.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
const { renewExpired } = await import('./lib/renew.mts');
const T = await at('/engine/todayTasks.ts'); const L = await at('/engine/mplList.ts');
const TL = await at('/engine/transferList.ts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 30) console.log('FAIL', msg); } };
const market = (): any[] => STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && p.clubId !== STATE.config.franchiseId);
const until = (d: any): void => { for (let i = 0; i < 12 && (d.stage === 'CLUB_WAIT' || d.stage === 'PLAYER_WAIT'); i++) W.advanceOffSeasonDay(true); };
const openWindow = (club: string): void => { S.startCareerS18(club); playOut(STATE, S); if (STATE.summary.wasSacked) return openWindow(club); S.enterOffSeasonWindow(); };

// --- First window: five days, everyone else stays put
S.startCareerS18('EVOS');
ok(STATE.offSeason?.seasonReady && STATE.offSeason.maxDays === 5 && C.formatDate(18, STATE.calDay, true) === 'Kamis, 23 Juli 2026', 'career starts on 23 July 2026');
const s18 = market().map((p) => p.id + p.clubId).join();
for (let i = 0; i < 5; i++) S.advanceDay(true);
ok(!STATE.offSeason && STATE.calDay === -6 && market().map((p) => p.id + p.clubId).join() === s18, 'real S18 squads survive the first window');
ok(D.blockedReason(market()[0]), 'no talks while the window is closed');

// --- Valuation
openWindow('ONIC');
const p0 = market().sort((a, b) => b.rating - a.rating)[8], t0 = V.cashTerms(1000), val = (t: any): number => V.dealValueJt(V.cleanTerms({ ...t0, ...t }), p0, p0.clubId, 'ONIC');
ok(val({}) === 1000, 'cash counts in full');
ok(val({ instalments: 2, upfrontPct: 50 }) < 1000 && val({ instalments: 4, upfrontPct: 30 }) < val({ instalments: 2, upfrontPct: 50 }), 'later money is worth less');
ok(val({ addOns: [{ kind: 'TITLE', amountJt: 300 }] }) > 1000 && val({ addOns: [{ kind: 'TITLE', amountJt: 300 }] }) < 1300, 'add-ons count by their chance');
ok(val({ sellOnPct: 20 }) > 1000, 'a sell-on clause has value');
for (const tm of [{ instalments: 3, upfrontPct: 40 }, { instalments: 4, upfrontPct: 30, feeJt: 997 }]) { const c = V.cleanTerms({ ...t0, ...tm }); ok(V.upfrontJt(c) + V.laterPayments(c).reduce((a: number, x: number) => a + x, 0) === c.feeJt, 'payments add up to the fee'); }
ok(Math.abs(V.dealValueJt({ ...t0, instalments: 3, upfrontPct: 40, feeJt: V.feeForValueJt(1500, { ...t0, instalments: 3, upfrontPct: 40 }, p0, p0.clubId, 'ONIC') }, p0, p0.clubId, 'ONIC') - 1500) < 15, 'fee solved for a target value');

// --- A purchase in instalments, followed to the last payment
STATE.finances.transferBudgetJt = 9000; STATE.finances.balanceJt = 12000; while (STATE.roster.filter(Boolean).length > 6) S.demoteToAcademy(STATE.roster.length - 1);
const buy = market().find((p) => p.nationality === 'ID' && p.rating >= 78 && p.rating <= 83 && !D.blockedReason(p));
const [, hi] = D.askingRangeJt(buy); const from = buy.clubId;
ok(!D.sendOffer(buy.id, { ...t0, feeJt: 99999 }).ok, 'cannot offer more than the budget');
ok(!D.sendOffer(buy.id, { ...t0, feeJt: 500, addOns: [{ kind: 'TITLE', amountJt: 400 }] }).ok, 'add-ons are capped');
ok(D.sendOffer(buy.id, { feeJt: Math.round(hi * 1.15), upfrontPct: 40, instalments: 3, addOns: [{ kind: 'PLAYOFF', amountJt: 100 }], sellOnPct: 10, swapPlayerId: null }).ok, 'offer sent');
const d = D.dealFor(buy.id); d.raced = true; ok(d.stage === 'CLUB_WAIT' && d.dueDay > STATE.calDay && d.dueDay <= STATE.calDay + 3, 'the club takes one to three days');
until(d); ok(d.stage === 'PLAYER_TERMS', `generous offer accepted (${d.stage})`); d.rivalBid = null;
D.offerContract(d.id, { wageJt: 10, seasons: 2, bonusJt: 0, role: 'SUB' }); until(d); ok(d.stage === 'PLAYER_TERMS' && d.noteId.includes('gaji'), 'a poor contract is turned down with a reason');
const cash0 = STATE.finances.balanceJt, day0 = P.today();
D.offerContract(d.id, { wageJt: d.expectedWageJt * 2, seasons: 3, bonusJt: 50, role: 'STARTER' }); until(d);
ok(d.stage === 'DONE' && buy.clubId === 'ONIC' && STATE.roster.includes(buy), `signed (${d.stage} ${d.noteEn})`);
const dates = STATE.finances.payments.map((x: any) => x.date - P.today()); ok(dates.join() === '30,60,90', `instalments after 30, 60 and 90 days (${dates})`);
ok(cash0 - STATE.finances.balanceJt === V.upfrontJt(d.terms) + D.agentFeeJt(d) + 50, 'only the first payment, agent and bonus leave today'); void day0;
ok(buy.sellOn?.pct === 10 && buy.sellOn.clubId === from && STATE.finances.addOns.length === 1, 'clauses are recorded');
// reload the save: the bought player must still be one and the same everywhere
LS['mpl_fm_save_x'] = JSON.stringify({ id: 'x', version: 1, meta: { id: 'x' }, state: (({ rng, ...r }: any) => r)(STATE) });
await Per.loadFromSlot('x'); ok(STATE.roster.filter(Boolean).every((p: any) => STATE.worldPlayers.includes(p)), 'squad and world share players after loading');
playOut2(); function playOut2(): void { let g2 = 0; while (STATE.offSeason && g2++ < 300) S.advanceDay(true); playOut(STATE, S); }
ok(!STATE.finances.payments.some((x: any) => x.labelEn.startsWith('Instalment')), 'instalments were paid through the season');
ok(STATE.finances.addOns.length === 0, 'the add-on was settled at the end of the season');

// --- Lowball, counter-offer, cooldown and release clause
openWindow('BTR'); STATE.finances.transferBudgetJt = 9000; STATE.finances.balanceJt = 12000;
const low = market().find((p) => p.rating >= 80 && !D.blockedReason(p)); const ask = D.askingRangeJt(low)[0];
D.sendOffer(low.id, V.cashTerms(Math.round(ask * 0.3))); const dl = D.dealFor(low.id); dl.raced = true; until(dl);
ok(dl.stage === 'CLUB_REPLY' && dl.counter.feeJt > ask * 0.8 && dl.noteId, 'a lowball gets a counter-offer with a reason');
D.sendOffer(low.id, V.cashTerms(Math.round(ask * 0.3))); until(dl); ok(dl.stage === 'FAILED' && D.blockedReason(low), 'a second one ends the talks for a while');
const mid = market().find((p) => p.id !== low.id && p.rating >= 78 && !D.blockedReason(p)); const mask = D.askingRangeJt(mid)[0];
D.sendOffer(mid.id, V.cashTerms(Math.round(mask * 0.8))); const dm = D.dealFor(mid.id); dm.raced = true; until(dm); ok(dm.stage === 'CLUB_REPLY' && D.acceptCounter(dm.id).ok && dm.stage === 'PLAYER_TERMS', 'their counter-offer can be accepted as it is');
const cl = market().find((p) => ![low.id, mid.id].includes(p.id) && W.getPlayerReleaseClauseJt(p) < 4000 && !D.blockedReason(p)); ok(D.payReleaseClause(cl.id).ok && D.dealFor(cl.id).stage === 'PLAYER_TERMS', 'the release clause skips the club');
W.skipOffSeasonTo(999); const late = market().find((p) => !D.blockedReason(p) && !D.dealFor(p.id) && p.rating >= 76); STATE.finances.transferBudgetJt = 20000;
if (late) { D.sendOffer(late.id, V.cashTerms(D.askingRangeJt(late)[1] * 1.3)); ok(D.dealFor(late.id)?.stage === 'PLAYER_TERMS' || D.dealFor(late.id)?.rivalClub, 'on deadline day the answer comes at once'); }
S.advanceDay(true); ok(!STATE.offSeason && STATE.inbox.some((m: any) => /Bursa|Waktu habis|pembicaraan/.test(m.titleId)), 'open talks lapse with the window');

// --- Bids for our players
openWindow('RRQ'); const mine = STATE.roster.filter(Boolean).find((p: any) => !p.contract?.isLoan); const before = STATE.roster.filter(Boolean).length;
mine.loyalty = 4; mine.unhappy = true; D.restoreBid(mine.id, 'EVOS', 1000); const b = D.dealFor(mine.id);
D.askPlayer(b.id); ok(b.playerView, 'the player has an opinion');
b.limitJt = 1500; D.counterBid(b.id, { feeJt: 1300, upfrontPct: 50, instalments: 2, addOns: [], sellOnPct: 20, swapPlayerId: null }); until(b);
ok(b.stage === 'CLUB_REPLY' && b.terms.feeJt === 1300, 'a fair counter is agreed'); D.acceptBid(b.id);
ok(b.stage === 'DONE' && STATE.roster.filter(Boolean).length === before - 1 && mine.clubId === 'EVOS' && P.owedJt('RECEIVE') === 650, 'sold in instalments');
const inc = STATE.finances.balanceJt; P.collectSellOn(mine, 2300); ok(STATE.finances.balanceJt - inc === 200, 'our share of the next sale: 20% of the profit');

// --- Unpaid instalments: warning, fine, ban
openWindow('GEEK'); STATE.finances.payments = [{ id: 'T', dir: 'PAY', date: P.today() + 1, amountJt: 5000, playerName: 'Uji', clubName: 'EVOS', labelId: 'Cicilan 1 dari 1', labelEn: 'Instalment 1 of 1', late: 0 }]; STATE.finances.balanceJt = 100;
const seen: number[] = []; for (let i = 0; i < 40; i++) { STATE.calDay++; P.processPayments(); seen.push(STATE.finances.payments[0].late); }
ok(seen[0] === 1 && seen[9] === 1 && seen[10] === 2 && seen[29] === 2 && seen[30] === 3, `late, fined, banned on time (${seen.join('')})`);
ok(STATE.finances.payments[0].amountJt === 5250 && STATE.finances.banSeason === STATE.offSeason.toSeason && D.blockedReason(market()[0]).includes('dilarang'), 'the ban blocks signings');
STATE.finances.balanceJt = 9000; P.processPayments(); ok(!STATE.finances.payments.length, 'paying up clears the debt');

// --- A bot manager trades for seasons
const stats: Record<string, number> = {}; const count = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };
const topics = new Set<string>(); const windows: string[] = [];
for (const club of ['EVOS', 'ONIC', 'DEWA', 'NAVI']) {
  S.startCareerS18(club); const cash: string[] = []; let size = 0;
  for (let guard = 0; guard < 1600 && STATE.seasonNum < 22; guard++) {
    if (STATE.screen === 'SUMMARY') { cash.push(Fin.fmtJt(STATE.finances.balanceJt)); if (STATE.summary.wasSacked) { count('sacked'); S.openManagerJobMarket('SACKED'); } else S.enterOffSeasonWindow(); continue; }
    if (STATE.screen === 'JOB_MARKET') { S.acceptManagerJob(STATE.jobMarket.offers[0].clubOrgId ?? STATE.jobMarket.offers[0].orgId); size = 9; continue; }
    if (STATE.offSeason) {
      const rnd = STATE.rng;
      for (const x of [...D.activeDeals()]) {
        if (!D.needsAnswer(x)) continue;
        if (x.dir === 'OUT') { const r = rnd(); if (r < 0.3 && STATE.roster.filter(Boolean).length > 6) D.acceptBid(x.id); else if (r < 0.6 && x.patience > 0) D.counterBid(x.id, { ...x.terms, feeJt: Math.round(x.terms.feeJt * (1.1 + rnd() * 0.4)) }); else if (r < 0.8) D.endTalks(x.id); }
        else if (x.stage === 'CLUB_REPLY') { if (x.mode === 'LOAN') D.sendLoanOffer(x.playerId, { ...x.loan, feeJt: x.loan.feeJt + 60 }); else if (!D.acceptCounter(x.id).ok) D.endTalks(x.id); }
        else { const c = D.defaultContract(D.findPlayer(x.playerId)); const r = D.offerContract(x.id, { ...c, wageJt: Math.round(c.wageJt * (1 + rnd() * 0.4)) }); if (!r.ok) { count('contract blocked'); D.endTalks(x.id); } }
      }
      if (rnd() < 0.25 && STATE.roster.filter(Boolean).length < 8) {
        const list = STATE.worldPlayers.filter((p: any) => !D.blockedReason(p) && !D.dealFor(p.id) && p.rating >= 76); const p = list[Math.floor(rnd() * list.length)];
        if (p?.tier === 'LFT') D.approachFreeAgent(p.id);
        else if (p && rnd() < 0.2 && D.canLoan(p)) D.sendLoanOffer(p.id, D.defaultLoan(p));
        else if (p) D.sendOffer(p.id, { feeJt: Math.round(D.askingRangeJt(p)[0] * (0.7 + rnd() * 0.5)), upfrontPct: 30 + Math.floor(rnd() * 5) * 10, instalments: Math.floor(rnd() * 5), addOns: rnd() < 0.4 ? [{ kind: 'APPS', amountJt: 60 }] : [], sellOnPct: rnd() < 0.3 ? 10 : 0, swapPlayerId: rnd() < 0.15 && STATE.roster.filter(Boolean).length > 5 ? STATE.roster[STATE.roster.length - 1].id : null });
      }
      if (rnd() < 0.03) { const z = STATE.roster[STATE.roster.length - 1]; if (z.transferListed) TL.unlistPlayer(z.id); else TL.listPlayer(z.id); };
      if (STATE.offSeason.day === STATE.offSeason.maxDays) { const os = STATE.offSeason; os.deals.forEach((x: any) => count(`${x.dir} ${x.stage}`)); const mv: any = Object.values(os.clubMoves); windows.push(`${os.maxDays}d:${mv.reduce((a: number, m: any) => a + m.in, 0)}`); ok(mv.every((m: any) => m.in <= 4 && m.out <= 5), 'AI clubs stay within their limits'); }
    }
    STATE.inbox.forEach((m: any) => { topics.add(m.titleEn.replace(/[A-Z]\w+/g, '').trim()); ok(m.titleId && m.bodyId && !/[{}]|undefined|NaN/.test(m.titleId + m.bodyId + (m.chips ?? []).join()), `letter text: ${m.titleId} ${m.chips}`); });
    const ids = STATE.roster.filter(Boolean).map((p: any) => p.id); ok(new Set(ids).size === ids.length && (ids.length >= 5 || T.squadShort()) && (!L.listSent() || ids.length <= 10), `squad size ${ids.length}`); size = ids.length;
    ok(STATE.roster.filter(Boolean).every((p: any) => STATE.worldPlayers.includes(p) && p.clubId === STATE.config.franchiseId), 'our players belong to us');
    ok(!L.listSent() || STATE.roster.filter(Boolean).filter((p: any) => p.nationality !== 'ID').length <= 3, 'import quota on the MPL list'); ok(STATE.finances.transferBudgetJt >= 0, 'budget');
    if (STATE.offSeason) renewExpired(STATE, Fin);
    if (T.squadShort()) T.fillSquad();
    if (F.todayUserMatch()) S.quickSimMatchToday(true); else if (!S.advanceDay(true)) S.concludeSeason();
  }
  ok(STATE.seasonNum === 22, `${club} reached S${STATE.seasonNum}`); console.log(club, 'cash per season', cash.join(', '));
}
console.log('deals', JSON.stringify(stats)); console.log('AI signings per window', windows.join(' '));
console.log(errors ? `FAILED (${errors})` : 'PASS'); process.exit(errors ? 1 : 0);
