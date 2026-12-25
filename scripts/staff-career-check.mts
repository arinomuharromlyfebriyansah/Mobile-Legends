/** Staff over many seasons: the young grow, nobody gets worse, the old stop, newcomers follow. Run: npx tsx scripts/staff-career-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts'); const K = await import('../src/engine/staff.ts'); const Y = await import('../src/engine/staffCareer.ts'); const C = await import('../src/engine/coachCarousel.ts'); const E = await import('../src/engine/evolution.ts');
const A = await import('../src/data/staff/attributes.ts'); const { initOffSeasonWindow } = await import('../src/engine/transferEngine.ts'); const { playOut } = await import('./lib/play-out.mts'); const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const avg = (x: number[]) => (x.reduce((a, b) => a + b, 0) / x.length).toFixed(2);
const SEASONS = Number(process.env.SEASONS ?? 20);
for (const club of ['GEEK', 'ONIC', 'RRQ']) {
  S.startCareerS18(club); K.ensureClubStaff(); let retired = 0, mine = 0, warned = 0, letters = 0; const line: string[] = [];
  for (let y = 0; y < SEASONS; y++) {
    const at = `${club} S${STATE.seasonNum}`; const before = new Map(Y.staffPool().map((x: any) => [x.id, x.attrs])); const leaving = { ...(STATE.staffCareer?.leaving ?? {}) }; const team = K.ensureClubStaff().members.map((m: any) => m.id); const gone0 = STATE.staffCareer?.retired.length ?? 0;
    STATE.inbox = []; C.runEndOfSeasonCoachSackings(Object.keys(C.ensureCoachCarousel().assignments).map((id) => ({ id, isUser: id === club, name: id })).sort(() => Math.random() - 0.5) as any);
    E.runOffSeasonEvolution(); initOffSeasonWindow(STATE.seasonNum - 1, STATE.seasonNum); const c = STATE.staffCareer; const st = K.ensureClubStaff();
    const now = Y.staffPool(); ok(now.every((x: any) => !before.has(x.id) || A.ALL_ATTRS.every((k: any) => x.attrs[k] >= (before.get(x.id) as any)[k] && x.attrs[k] <= 20)), `${at}: nobody gets worse`);
    ok(Object.entries(leaving).every(([id]) => c.retired.includes(id)), `${at}: announced, then gone`);
    const left = team.filter((id: string) => c.retired.includes(id)); mine += left.length; ok(left.every((id: string) => leaving[id] !== undefined), `${at}: our people announce it a season before`); ok(!st.members.some((m: any) => c.retired.includes(m.id)), `${at}: retired people do not work here`);
    warned += st.members.filter((m: any) => c.leaving[m.id] !== undefined).length; retired += c.retired.length - gone0;
    ok(![...st.candidates, ...K.rivalStaff()].some((m: any) => c.retired.includes(m.id)) && ![...C.headCoachIds()].some((id) => c.retired.includes(id)), `${at}: nor anywhere else`);
    ok([...st.members, ...st.candidates, ...K.rivalStaff()].every((m: any) => !Y.staffInfo(m.id) || m.ability === A.postRating(Y.staffInfo(m.id)!.attrs, m.role)), `${at}: ratings follow the attributes`);
    const news = c.news; K.staffDailyTick(1); const letter = STATE.inbox.find((m: any) => m.staffPage); if (letter) letters++; ok(Boolean(letter) === Boolean(news && news.gone.length + news.last.length + news.better.length) && !/[{}]|undefined/.test((letter?.titleId ?? '') + (letter?.bodyId ?? '')), `${at}: the letter`);
    ok(st.members.every((m: any) => c.leaving[m.id] === undefined || !K.canRenew(m)), `${at}: no new contract for whoever stops`);
    for (let d = 0; d < 39; d++) K.staffDailyTick(1); STATE.offSeason = null; K.startSeasonStaff();
    K.STAFF_ROLES.forEach((r) => { if (!K.staffOf(r).length) { const x = st.candidates.find((m: any) => m.role === r && K.staffMood(m) !== 'NO'); ok(Boolean(x), `${at}: somebody to hire as ${r}`); if (x) { STATE.finances.transferBudgetJt = 3000; K.offerStaff(x.id, { wageJt: K.askingWageJt(x, 3), years: 3 }); } } });
    for (let d = 0; d < 70; d++) K.staffDailyTick(1);
    const cc = C.ensureCoachCarousel(); const ids = [...Object.values(cc.assignments), ...Object.values(cc.mdl!), ...[...st.members, ...st.candidates, ...K.rivalStaff()].map((m: any) => m.id)].filter((x) => x && x !== 'USER'); ok(new Set(ids).size === ids.length, `${at}: one person, one job ${ids.filter((x, i) => ids.indexOf(x) !== i)}`); ok(Object.values(cc.assignments).every(Boolean) && Object.values(cc.mdl!).every(Boolean), `${at}: every club has a coach`);
    if (y % 5 === 4 || !y) { const p = Y.staffPool(); line.push(`S${STATE.seasonNum} ${['ASSISTANT', 'ANALYST', 'SCOUT', 'PHYSIO', 'PSYCH'].map((r: any) => { const l = p.filter((x: any) => x.role === r); return `${r.slice(0, 3)} ${l.length}/${avg(l.map((x: any) => A.postRating(x.attrs, r)))}/${Math.max(...l.map((x: any) => A.postRating(x.attrs, r)))}`; }).join(' ')} real ${p.filter((x: any) => x.real).length} clubs ${avg(K.rivalStaff().map((m: any) => m.ability))} rep ${avg(Object.keys(cc.assignments).map((o) => C.coachRep(C.getClubHeadCoach(o))))}`); }
  }
  console.log(line.join('\n')); console.log(club, 'retired per season', (retired / SEASONS).toFixed(1), 'ours', mine, 'announced', warned, 'letters', letters, 'newcomers', STATE.staffCareer.newcomers.length, 'kB', Math.round(JSON.stringify(STATE.staffCareer).length / 1024));
}
{ // Saving and loading keeps what was learned; an older save starts without it
  const copy = JSON.parse(JSON.stringify(STATE.staffCareer)); const p = Y.staffPool().map((x: any) => JSON.stringify(x)).join(); STATE.staffCareer = copy; ok(Y.staffPool().map((x: any) => JSON.stringify(x)).join() === p, 'the same after loading'); STATE.staffCareer = null; ok(Y.staffPool().length === 416, 'older save'); }
S.startCareerS18('EVOS'); playOut(STATE, S); if (!STATE.summary.wasSacked) { S.enterOffSeasonWindow(); ok(Object.keys(STATE.staffCareer.last).length > 50, 'a season as it is played'); }
console.log(bad ? `${bad} FAIL` : 'PASS'); process.exit(bad ? 1 : 0);
