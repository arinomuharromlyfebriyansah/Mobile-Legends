/** Staff market, replacing, adverts and effects (AGENTS.md section 16). Run: npx tsx scripts/staff-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g; g.alert = () => {};
const S = await import('../src/engine/season.ts');
const K = await import('../src/engine/staff.ts');
const Fin = await import('../src/engine/financeEngine.ts');
const DB = await import('../src/data/staff/staffDatabase.ts');
const { S18_CLUBS } = await import('../src/data/clubs.ts');
const { STATE } = (await import('../src/core/state.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const all = DB.STAFF_DATABASE; const A = await import('../src/data/staff/attributes.ts'); const CC = await import('../src/engine/coachCarousel.ts'); const { COACHES } = await import('../src/data/rosters.ts'); const Real = await import('../src/data/staff/realStaff.ts');
const real = all.filter((x) => x.real);
ok(real.length === 296 && all.length === 416 && new Set(all.map((x) => x.id)).size === 416, `${real.length} real people, ${all.length} in all`);
ok(all.every((x) => !/[{}]/.test(x.story.join('')) && A.ALL_ATTRS.length === 16 && A.ALL_ATTRS.every((k) => Number.isInteger(x.attrs[k]) && x.attrs[k] >= 1 && x.attrs[k] <= 20)), 'stories filled, 16 attributes from 1 to 20');
ok(all.filter((x) => x.real).every((x) => x.age === null && x.story[0].length > 2), 'nothing invented about real people');
ok(!all.some((x) => !x.real && (x.role === 'ASSISTANT' || x.role === 'ANALYST')), 'no invented assistants or analysts on offer');
{ const names = COACHES.map((c: any) => c.name.replace('Coach ', '').toLowerCase()); ok(!real.some((x) => names.includes(x.name.toLowerCase())), 'no head coach twice'); }
// Everybody is strongest where he works
(['ASSISTANT', 'ANALYST', 'SCOUT', 'PHYSIO', 'PSYCH', 'HEAD'] as const).forEach((r) => { const a = all.filter((x) => x.role === r); const avg = (p: any) => a.reduce((n, x) => n + A.postRating(x.attrs, p), 0) / a.length; const own = avg(r); ok(A.POST_WEIGHTS[r] && (['ASSISTANT', 'ANALYST', 'SCOUT', 'PHYSIO', 'PSYCH', 'HEAD'] as const).every((p) => p === r || avg(p) < own), `${r} is best in his own post`); console.log(r, a.length, 'own', own.toFixed(1), 'range', Math.min(...a.map((x) => A.postRating(x.attrs, r))), Math.max(...a.map((x) => A.postRating(x.attrs, r))), 'as head coach', avg('HEAD').toFixed(1)); });
COACHES.forEach((c: any) => ok(CC.coachRating(c) >= 8, c.name + ' ' + CC.coachRating(c)));
// Season 18: the real people in their real chairs
S.startCareerS18('TLID'); K.ensureClubStaff(); ok(['Pahlevi', 'Facehugger'].every((n) => STATE.clubStaff.members.some((m: any) => m.name === n)), 'Team Liquid with its real staff');
Object.entries(Real.REAL_S18_STAFF).forEach(([o, x]) => { if (o === 'TLID') return; Object.entries(x).forEach(([r, n]) => { const id = Real.realStaffId(n as string); ok(STATE.clubStaff.league[o].some((m: any) => m.id === id && m.role === r) || CC.headCoachIds().has(id), `${o} ${r} ${n}`); }); });

for (const club of S18_CLUBS.map((c: any) => c.orgId)) {
  S.startCareerS18(club);
  const st = K.ensureClubStaff(); const cap = K.staffAbilityCap(); const fin = Fin.ensureClubFinances();
  const unique = () => { const ids = [...st.members, ...st.candidates].map((x: any) => x.id); return new Set(ids).size === ids.length; };
  ok(st.candidates.length === 30 && unique(), `${club}: ${st.candidates.length} on the market`);
  K.STAFF_ROLES.forEach((r) => ok(st.candidates.filter((c: any) => c.role === r && c.ability <= cap).length >= 3, `${club} ${r}: three willing`));
  // Replace: one step, right price, never an empty post
  const c = st.candidates.filter((x: any) => x.role === 'ASSISTANT' && x.ability <= cap)[0]; const out = K.staffOf('ASSISTANT')[0];
  const ask = (x: any, y = 2) => ({ wageJt: K.askingWageJt(x, y), years: y }); const say = (r: any) => r.status;
  ok(say(K.offerStaff(c.id, ask(c))) === 'BLOCKED', 'a full post needs somebody to make room');
  const cost = K.hireCostJt(ask(c).wageJt, out); const budget = fin.transferBudgetJt; const before = JSON.stringify(st.members);
  K.withStaff(c, out, () => K.staffCoachingShare(25)); ok(JSON.stringify(st.members) === before, 'preview changes nothing');
  ok(say(K.offerStaff(c.id, ask(c), out.id)) === 'YES' && K.staffOf('ASSISTANT').length === 1 && K.staffOf('ASSISTANT')[0].id === c.id, 'replaced');
  ok(budget - fin.transferBudgetJt === cost, `paid ${budget - fin.transferBudgetJt}, shown ${cost}`);
  ok(st.candidates.some((x: any) => x.id === out.id) && unique(), 'the old one looks for work');
  const poor = fin.transferBudgetJt; fin.transferBudgetJt = 1; const c2 = st.candidates.find((x: any) => x.role === 'PHYSIO' && x.ability <= cap)!; ok(say(K.offerStaff(c2.id, ask(c2), K.staffOf('PHYSIO')[0].id)) === 'BLOCKED', 'no money, no deal'); fin.transferBudgetJt = poor;
  // The other clubs: own staff, people can be hired away, the club replaces them
  const D = await import('../src/engine/development.ts'); const lg = st.league!;
  ok(Object.keys(lg).length === S18_CLUBS.length - 1 && !lg[club] && Object.entries(lg).every(([o, l]) => K.STAFF_ROLES.every((r) => l.some((m: any) => m.role === r)) && l.every((m: any) => m.clubId === o && m.until >= 18)), 'every other club is staffed');
  const everybody = () => [...st.members, ...st.candidates, ...K.rivalStaff()].map((x: any) => x.id); ok(new Set(everybody()).size === everybody().length, 'nobody has two jobs');
  const openTo = K.rivalStaff().filter((x: any) => K.talkProblem(x) === null); if (club === 'BTR' || club === 'GEEK') console.log(club, 'cap', cap, 'open', openTo.length, 'of', K.rivalStaff().length, 'better', openTo.filter((x: any) => x.ability > Math.min(...K.staffOf(x.role).map((m: any) => m.ability))).length, 'best', Math.max(...openTo.map((x: any) => x.ability)), 'fees', openTo.map((x: any) => K.buyoutJt(x)).sort((a, b) => a - b).join(' '));
  ok(openTo.length >= 8, `${club}: ${openTo.length} of the others listen`);
  fin.transferBudgetJt = 5000; const target: any = openTo.find((x: any) => x.role === 'ASSISTANT' && x.until > 18) ?? openTo.find((x: any) => x.role === 'ASSISTANT'); const from = target?.clubId;
  if (target) { const mineNow = K.staffOf('ASSISTANT')[0]; const price = K.hireCostJt(ask(target).wageJt, mineNow, target); ok(price === ask(target).wageJt + K.severanceJt(mineNow) + 2 * K.severanceJt(target), 'the fee is in the price'); const purse = fin.transferBudgetJt;
    const pl: any = STATE.worldPlayers.find((p: any) => p.clubId === from && p.tier === 'MPL' && (p.age ?? 20) > 20); const had = pl && D.environmentParts(pl, []).coaching;
    ok(say(K.offerStaff(target.id, ask(target), mineNow.id)) === 'YES' && purse - fin.transferBudgetJt === price && K.staffOf('ASSISTANT')[0].id === target.id && !(K.staffOf('ASSISTANT')[0] as any).clubId && !lg[from].some((x: any) => x.role === 'ASSISTANT'), 'hired away');
    if (pl && target.skills[0] > 6) ok(D.environmentParts(pl, []).coaching < had, 'his old club feels it');
    const next: any = lg[from].find((x: any) => K.talkProblem(x) === null); if (next) { ok(say(K.offerStaff(next.id, ask(next), K.staffOf(next.role)[0].id)) === 'YES', 'a second one'); ok(lg[from].every((x: any) => say(K.offerStaff(x.id, ask(x), K.staffOf(x.role)[0]?.id)) === 'BLOCKED'), 'no third from the same club'); }
    for (let d = 0; d < 110; d++) K.staffDailyTick(1); ok(K.STAFF_ROLES.every((r) => lg[from].some((x: any) => x.role === r)) && new Set(everybody()).size === everybody().length, `they found a replacement ${from} ${lg[from].map((x: any) => x.role)} twice ${everybody().filter((x: any, i: number, l: any[]) => l.indexOf(x) !== i)}`);
    st.candidates = st.candidates.filter((x: any) => !x.applied); }
  // Talks: a doubter costs more, a far better one never listens, patience runs out
  const put = (ability: number, i: number): any => { const x = { id: `TALK_${club}_${i}`, name: 'Uji', role: 'ANALYST', ability, skills: [ability, ability], wageJt: K.staffWageJt(ability), joinedSeason: 18, daysLeft: 30 }; st.candidates.push(x as any); return x; };
  const seat = () => K.staffOf('ANALYST')[0].id; fin.transferBudgetJt = 5000;
  const far = put(cap + 4, 0); ok(cap + 4 > 20 || say(K.offerStaff(far.id, { wageJt: 200, years: 2 }, seat())) === 'BLOCKED', 'four above the club is out of reach');
  const doubter = put(cap + 2, 1); ok(K.staffMood(doubter) === 'DOUBT' && K.askingWageJt(doubter, 2) > doubter.wageJt * 1.2, 'a doubter asks for more');
  ok(say(K.offerStaff(doubter.id, ask(doubter), seat())) === 'YES' && K.staffOf('ANALYST')[0].id === doubter.id && doubter.until === undefined && K.staffOf('ANALYST')[0].until === K.staffSeason() + 1, 'and can be won for two seasons');
  for (let i = 2; i < 9; i++) { const x = put(Math.min(cap, 14), i); const w = K.staffWish(x); const [a, b, d] = [1, 2, 3].map((y) => K.askingWageJt(x, y)); ok(w === 'WAGE' ? a === b && b === d : w === 'SECURE' ? a > b && b > d : a < b && b < d, `${w} asks ${a} ${b} ${d}`);
    const first = ask(x); ok(say(K.offerStaff(x.id, { wageJt: Math.round(first.wageJt * 0.75), years: 2 }, seat())) === 'COUNTER' && K.askingWageJt(x, 2) <= first.wageJt && K.triesLeft(x) === 2, 'counter comes down');
    K.offerStaff(x.id, { wageJt: 1, years: 2 }, seat()); ok(Boolean(x.coldDays) && K.talkProblem(x) !== null && say(K.offerStaff(x.id, ask(x), seat())) === 'BLOCKED', 'an insult ends the talks'); }
  for (let d = 0; d < 10; d++) K.staffDailyTick(1); ok(st.candidates.filter((x: any) => x.id.startsWith('TALK_') && x.ability <= cap).every((x: any) => K.talkProblem(x) === null), 'and they talk again after ten days');
  st.candidates = st.candidates.filter((x: any) => !x.id.startsWith('TALK_'));
  // Severance follows the length, renewal once a season
  const mine: any = K.staffOf('ANALYST')[0]; ok(K.severanceJt(mine) === mine.wageJt * 5 && !K.canRenew(mine), 'two seasons cost five months');
  mine.until = K.staffSeason(); ok(!K.canRenew(mine), 'signed this season'); mine.signedIn = 1; ok(K.canRenew(mine) && say(K.offerStaff(mine.id, ask(mine, 1))) === 'YES' && mine.until === K.staffSeason() + 1 && !K.canRenew(mine), 'renewed by one');
  // Adverts
  ok(K.placeAdvert('PSYCH', 'BEST').ok && !K.placeAdvert('PSYCH', 'VALUE').ok, 'one advert per post');
  const names = new Set(st.candidates.map((x: any) => x.id)); const mail = STATE.inbox.length;
  for (let d = 0; d < K.ADVERT_DAYS; d++) K.staffDailyTick(1);
  const ap = st.candidates.filter((x: any) => x.applied);
  ok(ap.length >= 3 && ap.every((x: any) => x.role === 'PSYCH' && x.ability <= cap) && STATE.inbox.length === mail + 1 && STATE.inbox[0].staffRole === 'PSYCH', `${club}: ${ap.length} applicants, ${STATE.inbox.length - mail} letter`);
  { const held = new Set([...st.members, ...st.candidates, ...K.rivalStaff()].map((x: any) => x.id)); const left = all.filter((x) => x.role === 'PSYCH' && !held.has(x.id)).map((x) => A.postRating(x.attrs, 'PSYCH')).filter((v) => v <= cap); ok(Math.max(...ap.map((x: any) => x.ability)) >= Math.max(0, ...left), 'the best one free applies'); }
  for (let d = 0; d < 60; d++) K.staffDailyTick(1);
  ok(st.candidates.filter((x: any) => names.has(x.id)).length < 18 && !st.candidates.some((x: any) => x.applied) && unique() && st.candidates.length >= 30, `the market moves: ${st.candidates.filter((x: any) => names.has(x.id)).length} still or again there of ${names.size}`);
  // A weaker second scout never slows the first
  st.members = st.members.filter((m: any) => m.role !== 'SCOUT'); const sc = (a: number) => ({ id: `x${a}`, name: 'X', role: 'SCOUT', ability: a, skills: [a, a], wageJt: 1, joinedSeason: 18 }) as any;
  st.members.push(sc(16)); const alone = K.staffScoutingRate('PLAYER'); st.members.push(sc(6)); ok(K.staffScoutingRate('PLAYER') > alone, 'second scout helps');
  // Nobody dealt with the contracts: the willing stay a season, the others go, and a letter tells it
  st.members.forEach((m: any) => (m.until = STATE.seasonNum - 1)); st.members[0].ability = 20; const lost = st.members[0].name; const n = st.members.filter((m: any) => m.ability <= cap).length; const team = [...st.members]; const save = STATE.offSeason; STATE.offSeason = null;
  K.startSeasonStaff(); ok(st.members.length === n && n >= 3 && st.members.every((m: any) => m.until === STATE.seasonNum), 'contracts settled');
  const mails = STATE.inbox.length; K.staffDailyTick(1); ok(STATE.inbox.length === mails + 1 && JSON.stringify(STATE.inbox[0].chips).includes(lost), 'letter about it'); STATE.offSeason = save;
  // Neutral at ability 10 and level 3
  st.members = team; st.facilities = { TRAINING: 3, RECOVERY: 3, ANALYTICS: 3 }; st.members.forEach((m: any) => { m.ability = 10; m.skills = [10, 10]; });
  ok(K.staffCoachingShare(18) === 0 && K.staffRecoveryBonus() === 0 && K.staffBurnoutRiskMult() === 1 && K.staffMoraleBaseShift(40) === 0 && K.staffMatchPrepBonus() === 0, 'neutral club');
}
// A save from before the database
STATE.clubStaff = { orgId: STATE.config.franchiseId, members: K.STAFF_ROLES.map((r: any) => ({ id: `STF_${r}`, name: 'Lama', role: r, ability: 12, wageJt: 10, joinedSeason: 18 })), candidates: [{ id: 'STF_c', name: 'Lama', role: 'SCOUT', ability: 9, wageJt: 6, joinedSeason: 18 }], candidatesSeason: 18, facilities: { TRAINING: 4, RECOVERY: 3, ANALYTICS: 2 }, upgrade: null };
const old = K.ensureClubStaff(); ok(old.candidates.length >= 30 && old.members.length === 5 && old.facilities.TRAINING === 4 && K.staffSkill('PHYSIO', 1) === 12 && Object.keys(old.league!).length === 8 && old.members.every((m: any) => m.until >= 18), 'old save keeps its people and gets the new market');
// A manager who changes clubs: his staff stay, the new club's staff are there, nobody is lost
S.startCareerS18('GEEK'); const g1 = K.ensureClubStaff(); const mineIds = g1.members.map((m: any) => m.id).join(); const theirs = g1.league!.RRQ.map((m: any) => m.id).join(); const all1 = [...g1.members, ...K.rivalStaff()].length;
STATE.config.franchiseId = 'RRQ'; const g2 = K.ensureClubStaff(); ok(g2.members.map((m: any) => m.id).join() === theirs && g2.league!.GEEK.map((m: any) => m.id).join() === mineIds && !g2.league!.RRQ && [...g2.members, ...K.rivalStaff()].length === all1 && g2.members.every((m: any) => !m.clubId), 'job change');
{ // Everybody without a club can be found and asked, not only those looking for work
  S.startCareerS18('ONIC'); const st: any = K.ensureClubStaff(); const idle = K.idleStaff(); const all = [...st.candidates, ...idle]; const n = (r: string) => all.filter((x: any) => x.role === r).length; console.log('without a club', K.STAFF_ROLES.map((r) => `${r} ${n(r)}`).join(', '));
  ok(n('ASSISTANT') > 70 && n('ANALYST') > 80 && new Set(all.map((x: any) => x.id)).size === all.length && !idle.some((x: any) => K.rivalStaff().some((y: any) => y.id === x.id) || st.members.some((y: any) => y.id === x.id) || CC.headCoachIds().has(x.id)), 'all unattached people, once each');
  const m: any = idle.find((x: any) => x.role === 'ASSISTANT' && K.staffMood(x) !== 'NO')!; const plain = { ...m, idle: undefined }; ok(K.askingWageJt(m, 2) > K.askingWageJt(plain, 2), 'he asks for more'); (await import('../src/engine/financeEngine.ts')).ensureClubFinances().transferBudgetJt = 3000; const out = K.staffOf('ASSISTANT')[0].id;
  ok(K.offerStaff(m.id, { wageJt: 1, years: 2 }, out).status === 'COUNTER' && st.candidates.some((x: any) => x.id === m.id && x.talk) && !K.idleStaff().some((x: any) => x.id === m.id), 'talks are remembered'); const now = st.candidates.find((x: any) => x.id === m.id); ok(K.offerStaff(m.id, { wageJt: K.askingWageJt(now, 2), years: 2 }, out).status === 'YES' && st.members.some((x: any) => x.id === m.id && !x.idle) && !st.candidates.some((x: any) => x.id === m.id), 'and he can be hired');
  for (let d = 0; d < 40; d++) K.staffDailyTick(1); const ids = [...st.members, ...st.candidates, ...K.idleStaff(), ...K.rivalStaff()].map((x: any) => x.id); ok(new Set(ids).size === ids.length, 'nobody twice afterwards');
  const head = all.length && DB.STAFF_DATABASE.find((x: any) => x.role === 'HEAD' && !CC.headCoachIds().has(x.id))!; st.candidates.push({ ...m, id: head!.id, name: head!.name }); K.ensureClubStaff(); ok(!st.candidates.some((x: any) => x.id === head!.id), 'head coaches leave the list of an older save'); }
console.log(bad ? `${bad} FAIL` : 'PASS'); process.exit(bad ? 1 : 0);
