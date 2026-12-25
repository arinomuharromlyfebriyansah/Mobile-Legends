/** Staff market, replacing, adverts and effects (AGENTS.md section 16). Run: npx tsx scripts/staff-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts');
const K = await import('../src/engine/staff.ts');
const Fin = await import('../src/engine/financeEngine.ts');
const DB = await import('../src/data/staff/staffDatabase.ts');
const { S18_CLUBS } = await import('../src/data/clubs.ts');
const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const all = DB.STAFF_DATABASE;
ok(all.length === 200 && new Set(all.map((x) => x.name)).size === 200 && new Set(all.map((x) => x.id)).size === 200, '200 different people');
ok(all.every((x) => !/[{}]/.test(x.story.join('')) && x.skills.every((v) => v >= 1 && v <= 20)), 'stories filled, skills 1 to 20');
K.STAFF_ROLES.forEach((r) => { const a = all.filter((x) => x.role === r).map((x) => x.ability); ok(Math.max(...a) >= 18 && Math.min(...a) <= 8, `${r} from ${Math.min(...a)} to ${Math.max(...a)}`); });

for (const club of S18_CLUBS.map((c: any) => c.orgId)) {
  S.startCareerS18(club);
  const st = K.ensureClubStaff(); const cap = K.staffAbilityCap(); const fin = Fin.ensureClubFinances();
  const unique = () => { const ids = [...st.members, ...st.candidates].map((x: any) => x.id); return new Set(ids).size === ids.length; };
  ok(st.candidates.length === 30 && unique(), `${club}: 30 on the market`);
  K.STAFF_ROLES.forEach((r) => ok(st.candidates.filter((c: any) => c.role === r && c.ability <= cap).length >= 3, `${club} ${r}: three willing`));
  // Replace: one step, right price, never an empty post
  const c = st.candidates.filter((x: any) => x.role === 'ASSISTANT' && x.ability <= cap)[0]; const out = K.staffOf('ASSISTANT')[0];
  ok(!K.hireStaff(c.id).ok, 'a full post needs somebody to make room');
  const cost = K.hireCostJt(c, out); const budget = fin.transferBudgetJt; const before = JSON.stringify(st.members);
  K.withStaff(c, out, () => K.staffCoachingShare(25)); ok(JSON.stringify(st.members) === before, 'preview changes nothing');
  ok(K.hireStaff(c.id, out.id).ok && K.staffOf('ASSISTANT').length === 1 && K.staffOf('ASSISTANT')[0].id === c.id, 'replaced');
  ok(budget - fin.transferBudgetJt === cost, `paid ${budget - fin.transferBudgetJt}, shown ${cost}`);
  ok(st.candidates.some((x: any) => x.id === out.id) && unique(), 'the old one looks for work');
  const poor = fin.transferBudgetJt; fin.transferBudgetJt = 1; const c2 = st.candidates.find((x: any) => x.role === 'PHYSIO' && x.ability <= cap)!; ok(!K.hireStaff(c2.id, K.staffOf('PHYSIO')[0].id).ok, 'no money, no deal'); fin.transferBudgetJt = poor;
  // Adverts
  ok(K.placeAdvert('PSYCH', 'BEST').ok && !K.placeAdvert('PSYCH', 'VALUE').ok, 'one advert per post');
  const names = new Set(st.candidates.map((x: any) => x.id)); const mail = STATE.inbox.length;
  for (let d = 0; d < K.ADVERT_DAYS; d++) K.staffDailyTick(1);
  const ap = st.candidates.filter((x: any) => x.applied);
  ok(ap.length >= 3 && ap.every((x: any) => x.role === 'PSYCH' && x.ability <= cap) && STATE.inbox.length === mail + 1 && STATE.inbox[0].staffRole === 'PSYCH', `${club}: ${ap.length} applicants, ${STATE.inbox.length - mail} letter`);
  ok(ap.reduce((a: number, x: any) => a + x.ability, 0) / ap.length >= cap - 4, 'the best apply');
  for (let d = 0; d < 60; d++) K.staffDailyTick(1);
  ok(st.candidates.filter((x: any) => names.has(x.id)).length < 18 && !st.candidates.some((x: any) => x.applied) && unique() && st.candidates.length >= 30, `the market moves: ${st.candidates.filter((x: any) => names.has(x.id)).length} still or again there of ${names.size}`);
  // A weaker second scout never slows the first
  st.members = st.members.filter((m: any) => m.role !== 'SCOUT'); const sc = (a: number) => ({ id: `x${a}`, name: 'X', role: 'SCOUT', ability: a, skills: [a, a], wageJt: 1, joinedSeason: 18 }) as any;
  st.members.push(sc(16)); const alone = K.staffScoutingRate('PLAYER'); st.members.push(sc(6)); ok(K.staffScoutingRate('PLAYER') > alone, 'second scout helps');
  // Neutral at ability 10 and level 3
  st.facilities = { TRAINING: 3, RECOVERY: 3, ANALYTICS: 3 }; st.members.forEach((m: any) => { m.ability = 10; m.skills = [10, 10]; });
  ok(K.staffCoachingShare(18) === 0 && K.staffRecoveryBonus() === 0 && K.staffBurnoutRiskMult() === 1 && K.staffMoraleBaseShift(40) === 0 && K.staffMatchPrepBonus() === 0, 'neutral club');
}
// A save from before the database
STATE.clubStaff = { orgId: STATE.config.franchiseId, members: K.STAFF_ROLES.map((r: any) => ({ id: `STF_${r}`, name: 'Lama', role: r, ability: 12, wageJt: 10, joinedSeason: 18 })), candidates: [{ id: 'STF_c', name: 'Lama', role: 'SCOUT', ability: 9, wageJt: 6, joinedSeason: 18 }], candidatesSeason: 18, facilities: { TRAINING: 4, RECOVERY: 3, ANALYTICS: 2 }, upgrade: null };
const old = K.ensureClubStaff(); ok(old.candidates.length >= 30 && old.members.length === 5 && old.facilities.TRAINING === 4 && K.staffSkill('PHYSIO', 1) === 12, 'old save keeps its people and gets the new market');
console.log(bad ? `${bad} FAIL` : 'PASS'); process.exit(bad ? 1 : 0);
