/** Career paths of coaches: MPL and MDL clubs hire assistants, analysts and MDL coaches as head coach. Run: npx tsx scripts/coach-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts');
const K = await import('../src/engine/staff.ts');
const C = await import('../src/engine/coachCarousel.ts');
const { S18_CLUBS } = await import('../src/data/clubs.ts');
const { MDL_CLUBS } = await import('../src/data/activeDatabase.ts');
const { playOut } = await import('./lib/play-out.mts');
const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const audit = (at: string) => {
  const cc = C.ensureCoachCarousel(); const heads = [...Object.values(cc.assignments), ...Object.values(cc.mdl!)].filter((x: any) => x && x !== 'USER');
  const staff = [...K.ensureClubStaff().members, ...K.ensureClubStaff().candidates, ...K.rivalStaff()].map((m: any) => m.id);
  const twice = [...heads, ...staff].filter((x: any, i: number, l: any[]) => l.indexOf(x) !== i); ok(!twice.length, `${at}: one person, one job ${twice.map((x: any) => `${x} ${JSON.stringify(Object.entries({ ...cc.assignments, ...cc.mdl }).filter(([, v]) => v === x).map(([k]) => k))} ${staff.filter((y) => y === x).length} ${cc.history.filter((e: any) => e.coachId === x).map((e: any) => `S${e.season} ${e.kind} ${e.fromOrgId}>${e.toOrgId}`).join('; ')}`)}`);
  ok(Object.values(cc.assignments).every(Boolean) && Object.keys(cc.mdl!).length === MDL_CLUBS.length && Object.values(cc.mdl!).every(Boolean), `${at}: every club has a head coach`);
  ok(C.getFreeAgentCoaches().every((c: any) => !heads.includes(c.id) && !staff.filter((x: any) => !K.ensureClubStaff().candidates.some((m: any) => m.id === x)).includes(c.id)), `${at}: free coaches are free`);
  ok(new Set(STATE.coachesPool.map((c: any) => c.id)).size === STATE.coachesPool.length, `${at}: nobody twice on the coach list`);
};
const kinds: Record<string, number> = {}; const first = new Set<string>(); let seasons = 0;
for (let run = 0; run < 12; run++) {
  const club = S18_CLUBS[run % S18_CLUBS.length].orgId; S.startCareerS18(club); K.ensureClubStaff(); audit(`${club} start`);
  const mine = () => K.ensureClubStaff().members.map((m: any) => m.id).join();
  const start = new Set(Object.values(C.ensureCoachCarousel().assignments));
  for (let y = 0; y < 8; y++) {
    const before = mine(); STATE.seasonNum = 18 + y; if (STATE.mdlLeague) { STATE.mdlLeague.seasonNum = STATE.seasonNum; STATE.mdlLeague.teams.forEach((t: any) => { t.wins = Math.floor(Math.random() * 9); }); }
    const table = S18_CLUBS.map((c: any) => ({ id: c.orgId, isUser: c.orgId === club, name: c.name })).sort(() => Math.random() - 0.5);
    C.runEndOfSeasonCoachSackings(table as any).forEach((e: any) => { kinds[e.kind] = (kinds[e.kind] ?? 0) + 1; ok(Boolean(e.textId && e.textEn) && !/undefined|null/.test(e.textId + e.textEn), e.textId); }); seasons++;
    ok(mine() === before, 'our staff are left alone'); for (let d = 0; d < 40; d++) K.staffDailyTick(1); audit(`${club} S${18 + y}`);
  }
  Object.values(C.ensureCoachCarousel().assignments).forEach((id: any) => { if (!start.has(id)) first.add(C.getCoachById(id)!.name); });
}
console.log('moves per season', Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, +(v / seasons).toFixed(2)])));
console.log('new faces on MPL benches after eight seasons:', first.size, [...first].slice(0, 25).join(', '));
ok((kinds.STEPPED_UP ?? 0) > 0 && (kinds.PROMOTED_ASSISTANT ?? 0) > 0 && (kinds.FROM_MDL ?? 0) > 0 && (kinds.MDL_HIRED ?? 0) > 0, 'every path is used');
// A whole season as it is played
S.startCareerS18('RRQ'); playOut(STATE, S); audit('after a season'); if (!STATE.summary.wasSacked) { S.enterOffSeasonWindow(); audit('in the window'); }
// A save from before: no MDL coaches yet, invented assistants everywhere
S.startCareerS18('AE'); const st = K.ensureClubStaff(); delete STATE.coachCarousel.mdl; const fake = (role: string, i: number) => ({ id: `SF_${role}_${i}`, name: 'Lama', role, ability: 11, skills: [11, 11], wageJt: 9, joinedSeason: 18, until: 19 }) as any;
st.members = st.members.filter((m: any) => m.role !== 'ASSISTANT').concat(fake('ASSISTANT', 1)); let n = 2; Object.entries(st.league!).forEach(([o, l]) => (st.league![o] = l.map((m: any) => (m.role === 'ANALYST' ? { ...fake('ANALYST', n++), clubId: o } : m)))); st.candidates = [{ ...fake('ANALYST', 30), daysLeft: 9 }];
K.ensureClubStaff(); audit('old save'); ok(st.members.some((m: any) => m.id === 'SF_ASSISTANT_1') && !K.rivalStaff().some((m: any) => m.id.startsWith('SF_ANALYST')) && st.candidates.length >= 28, 'old save: ours stay, the others are real');
console.log(bad ? `${bad} FAIL` : 'PASS'); process.exit(bad ? 1 : 0);
