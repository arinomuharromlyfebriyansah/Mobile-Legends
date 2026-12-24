// Run: npx tsx scripts/profile-check.mts
// The player profile tells the truth: its numbers are the ones the match and the training use, and nothing leaks past the scouts.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, R, V, T, C, O, L, X, Sc] = await Promise.all(['/engine/season.ts', '/engine/playerReport.ts', '/ui/profileView.ts', '/engine/team.ts', '/data/chatLines.ts', '/engine/ovr.ts', '/engine/lockerRoom.ts', '/data/text/profile.ts', '/engine/scouting.ts'].map(at));
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; console.log('FAIL', msg); } };
const near = (a: number, b: number, d = 0.11): boolean => Math.abs(a - b) <= d;
const page = (p: any, slot: number | null, id: string): string => { V.setProfileTab(id); return V.renderPlayerProfile(p, slot); };
const ROLES = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'];

for (const club of ['EVOS', 'ONIC', 'RRQ']) {
  S.startCareerS18(club);
  // Strength today is exactly what the team rating uses, in every condition and out of position
  const check = (what: string): void => { const rr = T.calcUserTeamStats().roleRatings; STATE.roster.slice(0, 5).forEach((p: any, i: number) => { const st = R.strengthToday(p, i); ok(near(st.total, rr[ROLES[i]]), `${what}: ${p.baseName} ${st.total} vs ${rr[ROLES[i]]}`); ok(near(st.parts.reduce((a: number, x: any) => a + x.value, 0), st.total), `${what}: parts add up`); }); };
  check('fresh');
  Object.assign(STATE.roster[0], { stamina: 22, morale: 30, burnoutDays: 5 }); Object.assign(STATE.roster[1], { stamina: 60, sharpness: 95, trainBonus: 1.2 }); check('worn');
  [STATE.roster[2], STATE.roster[3]] = [STATE.roster[3], STATE.roster[2]]; check('swapped');
  ok(R.assess(STATE.roster[2], 2).bad.some((x: any) => /posisinya/.test(x.text)), 'out of position is flagged'); ok(R.assess(STATE.roster[0], 0).bad[0].text.includes('burnout'), 'burnout comes first');
  // Every page draws for everybody, without holes
  [...STATE.roster.map((p: any, i: number) => [p, i]), ...STATE.worldPlayers.filter((p: any) => !STATE.roster.includes(p)).map((p: any) => [p, null])].forEach(([p, i]: any) => ['SUMMARY', 'MATCH', 'CLUB', 'CONTRACT'].forEach((id) => { const h = page(p, i, id); const text = h.replace(/<[^>]+>/g, ' '); ok(!/undefined|NaN|null|Infinity/.test(h), `${id} ${p.baseName}: ${h.match(/.{30}(undefined|NaN|null|Infinity).{10}/)?.[0]}`); ok(!/!|—/.test(text), `${id} style`); }));
  // Scouting: the rest stays hidden
  const far = STATE.worldPlayers.filter((p: any) => p.tier === 'MPL' && !Sc.isOwnPlayer(p) && Sc.scoutKnowledge(p) < 60);
  ok(far.length > 5, 'there are players we do not know');
  far.forEach((p: any) => { const all = ['SUMMARY', 'MATCH', 'CLUB'].map((id) => page(p, null, id)).join(''); const name = C.PERSONALITY_INFO[p.personality]?.id; ok(!/Kekuatan hari ini|OVR per musim|Kebugaran/.test(all), 'condition and growth stay hidden'); ok(!name || !all.includes(`>${name}<`), `personality of ${p.baseName} stays hidden`); });
  const f = far[0]; const before = page(f, null, 'SUMMARY'); f.stamina = 30; f.morale = 20; f.professionalism = 1; ok(page(f, null, 'SUMMARY').replace(/emb\d+/g, '') === before.replace(/emb\d+/g, ''), 'his condition does not show through');
}
// The growth forecast against a real season
let said = 0, got = 0;
for (const club of ['EVOS', 'ONIC', 'BTR', 'GEEK', 'NAVI', 'TLID']) {
  S.startCareerS18(club); const D = await at('/engine/development.ts');
  const list = STATE.roster.slice(0, 5).map((p: any) => ({ p, a: O.calcRoleOvr(p.attrs, p.role), g: R.growthReport(p).perSeason }));
  const { playOut } = await import('./lib/play-out.mts'); playOut(STATE, S); if (STATE.summary.wasSacked) continue;
  list.forEach((x: any) => { if (!STATE.roster.includes(x.p)) return; D.offSeasonDevelopment(x.p); said += x.g; got += O.calcRoleOvr(x.p.attrs, x.p.role) - x.a; });
}
console.log(`growth forecast ${said.toFixed(1)} OVR, real ${got.toFixed(1)}`); ok(got / said > 0.6 && got / said < 1.4, 'the forecast is in the right range');
// An ambitious reserve does speak up (the scale runs to 10)
S.startCareerS18('EVOS'); const r = STATE.worldPlayers.find((p: any) => p.tier === 'MDL'); T.initPlayerDyn(r); Object.assign(r, { rating: 74, ambition: 9 }); r.contract.squadRole = 'SUB'; const calm = { ...r, id: 'calm', ambition: 6, contract: { ...r.contract } }; STATE.roster = [...STATE.roster.slice(0, 5), r, calm]; for (let k = 0; k < 3; k++) L.evaluatePlayingTimePromises();
ok(r.unhappy && !calm.unhappy, 'ambition decides who complains about the bench');
Object.values(X.TRAIT_NOTES).flat().forEach((n: any) => ok(!/[!—0-9]/.test(n.id), n.id));
console.log(errors ? `FAILED (${errors})` : 'PASS');
