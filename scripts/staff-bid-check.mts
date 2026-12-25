/** Other clubs want our staff: how often, and what each answer does. Run: npx tsx scripts/staff-bid-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts'); const K = await import('../src/engine/staff.ts'); const B = await import('../src/engine/staffBids.ts'); const C = await import('../src/engine/coachCarousel.ts');
const F = await import('../src/engine/financeEngine.ts'); const T = await import('../src/engine/todayTasks.ts'); const { S18_CLUBS } = await import('../src/data/clubs.ts'); const { MDL_CLUBS } = await import('../src/data/activeDatabase.ts'); const { playOut } = await import('./lib/play-out.mts'); const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const single = (at: string) => { const cc = C.ensureCoachCarousel(); const st = K.ensureClubStaff(); const ids = [...Object.values(cc.assignments), ...Object.values(cc.mdl!), ...[...st.members, ...st.candidates, ...K.rivalStaff()].map((m: any) => m.id)].filter((x) => x && x !== 'USER'); ok(new Set(ids).size === ids.length, `${at}: one person, one job ${ids.filter((x, i) => ids.indexOf(x) !== i)}`); ok(Object.values(cc.assignments).every(Boolean) && Object.values(cc.mdl!).every(Boolean), `${at}: every club has a coach`); };
const fresh = (club: string) => { S.startCareerS18(club); return K.ensureClubStaff() as any; };
// Every answer, for the same post and for a chair as head coach
for (const post of ['ANALYST', 'HEAD', 'MDL'] as const) for (const answer of ['RAISE', 'HOLD', 'RELEASE'] as const) {
  const st = fresh('GEEK'); const m = st.members.find((x: any) => x.role === 'ANALYST'); const real = K.rivalStaff().find((x: any) => x.role === 'ANALYST' && x.id.startsWith('RS_')) as any; if (!m.id.startsWith('RS_')) ok(false, `our analyst is real ${m.id} ${real?.id}`);
  m.until = 19; const org = post === 'MDL' ? 'MDL_ONIC' : 'ONIC'; const b = B.placeBid(st, m, org, post === 'ANALYST' ? 'ANALYST' : 'HEAD', 0.5); const purse = F.ensureClubFinances().transferBudgetJt; const fee = K.buyoutFor(m); const stay = B.stayWageJt(b); const skill = K.staffSkill('ANALYST', 0);
  ok(b.wageJt > m.wageJt && stay >= b.wageJt && !K.canRenew(m) && STATE.inbox[0].staffBidId === b.id && !/[{}]/.test(STATE.inbox[0].titleId + STATE.inbox[0].bodyId), `${post}: letter and figures`);
  ok(B.answerBid(b.id, answer).ok && !B.staffBids().length && !B.answerBid(b.id, answer).ok, `${post} ${answer} once`);
  if (answer === 'RAISE') ok(m.wageJt === stay && m.until >= 20 && st.members.includes(m), 'raise');
  if (answer === 'HOLD') { ok(m.upsetDays === B.UPSET_DAYS && K.staffSkill('ANALYST', 0) === Math.max(1, skill - B.UPSET_LOSS), 'held: weaker'); for (let i = 0; i < B.UPSET_DAYS; i++) K.staffDailyTick(1); ok(K.staffSkill('ANALYST', 0) === skill && m.heldBack, 'held: anger fades, memory stays'); }
  if (answer === 'RELEASE') { ok(!st.members.includes(m) && K.staffOf('ANALYST').length === 0 && F.ensureClubFinances().transferBudgetJt === purse + fee && fee > 0, `released for ${fee}`); ok(post === 'ANALYST' ? K.rivalStaff().filter((x: any) => x.clubId === 'ONIC' && x.role === 'ANALYST').length === 1 && K.rivalStaff().some((x: any) => x.id === m.id) : post === 'MDL' ? C.getMdlHeadCoach('MDL_ONIC')!.id === m.id : C.getClubHeadCoach('ONIC')!.id === m.id, `${post}: he works there`); }
  single(`${post} ${answer}`);
}
{ // The last day holds "Lanjut"; silence keeps him, unless his contract is over
  for (const over of [false, true]) { const st = fresh('RRQ'); const m = st.members[0]; m.until = over ? 17 : 19; const b = B.placeBid(st, m, 'ONIC', m.role, 0); for (let i = 0; i < B.BID_DAYS - 1; i++) K.staffDailyTick(1); ok(!T.todayTasks().some((t: any) => t.kind === 'STAFF'), 'not yet due'); K.staffDailyTick(1); STATE.screen = 'SEASON'; ok(T.todayTasks().some((t: any) => t.kind === 'STAFF' && t.pass), 'due today'); if (over) ok(!B.answerBid(b.id, 'HOLD').ok, 'nobody is held without a contract'); K.staffDailyTick(1); ok(st.members.includes(m) !== over && !T.todayTasks().some((t: any) => t.kind === 'STAFF'), `silence, contract over: ${over}`); single('silence'); }
  const st = fresh('RRQ'); const m = st.members[0]; m.until = 19; const b = B.placeBid(st, m, 'ONIC', m.role, 0); b.daysLeft = 0; STATE.screen = 'SEASON'; T.passTask(`staff:${b.id}`); ok(m.upsetDays > 0 && !B.staffBids().length, 'passing holds him'); }
{ // Held back and not renewed: he goes
  const st = fresh('EVOS'); const m = st.members[0]; m.until = 18; m.heldBack = true; STATE.seasonNum = 19; K.startSeasonStaff(); ok(!st.members.includes(m), 'held back, then gone'); }
// How often: seasons as they are played
const seen: Record<string, number> = {}; let seasons = 0; const most: number[] = [];
for (let r = 0; r < 12; r++) { const club = S18_CLUBS[r % S18_CLUBS.length].orgId; fresh(club); let n = 0;
  const onDay = () => { for (const b of [...B.staffBids()]) { n++; const k = b.post === 'HEAD' ? (MDL_CLUBS.some((c: any) => c.id === b.orgId) ? 'head MDL' : 'head MPL') : 'same post'; seen[k] = (seen[k] ?? 0) + 1; B.answerBid(b.id, (['RAISE', 'HOLD', 'RELEASE'] as const)[Math.floor(Math.random() * 3)]); single(`${club} ${k}`); K.STAFF_ROLES.forEach((role) => { if (!K.staffOf(role).length) { const c = K.ensureClubStaff().candidates.find((x: any) => x.role === role && K.staffMood(x) !== 'NO'); if (c) { F.ensureClubFinances().transferBudgetJt = 3000; K.offerStaff(c.id, { wageJt: K.askingWageJt(c, 2), years: 2 }); } } }); } };
  const tick = () => { K.staffDailyTick(1); onDay(); };
  for (let y = 0; y < 3; y++) { n = 0; STATE.seasonNum = 18 + y; STATE.offSeason = null; for (let d = 1; d <= 75; d++) { STATE.calDay = d; tick(); } STATE.offSeason = { day: 1, maxDays: 40, toSeason: 19 + y, deals: [], loanReviews: [] }; for (let d = 1; d <= 40; d++) { STATE.offSeason.day = d; tick(); } STATE.offSeason = null; STATE.seasonNum++; K.startSeasonStaff(); seasons++; most.push(n); } }
console.log('bids per season', (Object.values(seen).reduce((a, b) => a + b, 0) / seasons).toFixed(2), seen, 'most', Math.max(...most));
ok(['same post', 'head MDL'].every((k) => seen[k] > 0), 'both kinds of bid come');
fresh('BTR'); playOut(STATE, S); single('a season as it is played');
console.log(bad ? `${bad} FAIL` : 'PASS'); process.exit(bad ? 1 : 0);
