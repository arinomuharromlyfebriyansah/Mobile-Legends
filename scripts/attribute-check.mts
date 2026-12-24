// Headless check that player attributes drive match outcomes & ratings (quick sim + live engine).
// Run: npx tsx scripts/attribute-check.mts
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.setInterval = () => 0; g.clearInterval = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const { hashSeed } = await import(SRC + '/core/rng.ts');
const season = await import(SRC + '/engine/season.ts');
const seasonFlow = await import(SRC + '/engine/seasonFlow.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
const { calcRoleOvr } = await import(SRC + '/engine/ovr.ts');
const corr = (xs: number[], ys: number[]) => { const n = xs.length, mx = xs.reduce((a,b)=>a+b)/n, my = ys.reduce((a,b)=>a+b)/n; let sxy=0,sx=0,sy=0; for (let i=0;i<n;i++){sxy+=(xs[i]-mx)*(ys[i]-my);sx+=(xs[i]-mx)**2;sy+=(ys[i]-my)**2;} return sxy/Math.sqrt(sx*sy); };

// 1) Quick sim: season avg rating vs OVR across all clubs' starters
const ovr: number[] = [], avgR: number[] = [], mech: number[] = [];
for (const c of ['BTR','NAVI','TLID','AE','ONIC','EVOS','DEWA','RRQ','GEEK']) {
  season.startCareerS18(c); STATE.screen = 'SEASON'; STATE.rng = hashSeed('Q'+c); while (STATE.offSeason) season.advanceDay(true);
  let stuck = 0; while (!STATE.playoffs) { const b = STATE.calDay; if (seasonFlow.todayUserMatch()) season.quickSimMatchToday(true); else season.advanceDay(true); if (b === STATE.calDay && ++stuck > 20) break; if (b !== STATE.calDay) stuck = 0; }
  STATE.roster.slice(0,5).forEach((p: any) => { if (p.seasonRatings.length) { ovr.push(calcRoleOvr(p.attrs, p.role)); avgR.push(p.seasonRatings.reduce((a:number,b:number)=>a+b,0)/p.seasonRatings.length); } });
}
console.log(`QUICK SIM: ${ovr.length} starters, corr(OVR, season avg rating) = ${corr(ovr, avgR).toFixed(2)}; rating range ${Math.min(...avgR).toFixed(2)}..${Math.max(...avgR).toFixed(2)}; players >=7.5: ${avgR.filter(r=>r>=7.5).length}`);

// 2) Live engine: kills/deaths/rating vs attributes
function playLive(club: string, oppId: string, n: number, mutate?: (p: any) => void) {
  season.startCareerS18(club); STATE.screen = 'SEASON';
  if (mutate) STATE.roster.slice(0,5).forEach(mutate);
  const u = STATE.teams.find((t: any) => t.isUser); const o = STATE.teams.find((t: any) => t.id === oppId);
  const rows: any[] = []; let wins = 0, games = 0, decW = 0, decN = 0;
  for (let i = 0; i < n; i++) {
    STATE.rng = hashSeed(`L${club}${i}${mutate ? 'm' : ''}`);
    STATE.roster.forEach((p: any) => { if (p) { p.stamina = 92; p.morale = 80; p.sharpness = 75; } });
    live.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 3, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } as any });
    let guard = 0;
    while (STATE.match && guard++ < 10) {
      const m = STATE.match;
      if (m.phase === 'PREMATCH' || m.phase === 'HERO_DRAFT' || m.phase === 'INTERMISSION') { if (m.phase === 'INTERMISSION') { m.gameNum++; } live.quickDraftAndStartLive(); }
      if (m.phase === 'LIVE') {
        const dec = m.uScore === 1 && m.oScore === 1;
        live.liveSkipToEnd();
        const lv = m.live; games++; if (lv.winner === 'U') wins++;
        if (dec) { decN++; if (lv.winner === 'U') decW++; }
        lv.pStats.forEach((ps: any, j: number) => rows.push({ mech: STATE.roster[j].attrs.mechanics, cons: STATE.roster[j].attrs.consistency, ovr: calcRoleOvr(STATE.roster[j].attrs, STATE.roster[j].role), role: ps.role, k: ps.k, d: ps.d, r: ps.rating }));
      }
      if (m.uScore >= 2 || m.oScore >= 2) { STATE.match = null; break; }
      if (m.phase === 'LIVE' && m.live?.done) m.phase = 'INTERMISSION';
    }
  }
  return { rows, wins, games, decW, decN };
}
const base = playLive('EVOS', 'RRQ', 60);
console.log(`LIVE EVOS vs RRQ: game win ${(base.wins/base.games*100).toFixed(1)}% (${base.games} games), deciders ${base.decW}/${base.decN}`);
const byRole: Record<string, any[]> = {}; base.rows.forEach(r => (byRole[r.role] ||= []).push(r));
for (const [role, rs] of Object.entries(byRole)) console.log(`  ${role} mech ${rs[0].mech} cons ${rs[0].cons}: K ${(rs.reduce((a,b)=>a+b.k,0)/rs.length).toFixed(2)} D ${(rs.reduce((a,b)=>a+b.d,0)/rs.length).toFixed(2)} rating ${(rs.reduce((a,b)=>a+b.r,0)/rs.length).toFixed(2)}`);
// A/B: GOLD laner mechanics +12 (rest same)
const ab = playLive('EVOS', 'RRQ', 60, (p: any) => { if (p.role === 'GOLD') p.attrs.mechanics = Math.min(99, p.attrs.mechanics + 12); });
const gold = (rows: any[]) => rows.filter(r => r.role === 'GOLD');
const gk = (rs: any[]) => (rs.reduce((a,b)=>a+b.k,0)/rs.length).toFixed(2), gr = (rs: any[]) => (rs.reduce((a,b)=>a+b.r,0)/rs.length).toFixed(2), gd = (rs: any[]) => (rs.reduce((a,b)=>a+b.d,0)/rs.length).toFixed(2);
console.log(`A/B GOLD mechanics +12: kills ${gk(gold(base.rows))} -> ${gk(gold(ab.rows))}, deaths ${gd(gold(base.rows))} -> ${gd(gold(ab.rows))}, rating ${gr(gold(base.rows))} -> ${gr(gold(ab.rows))}, team game win ${(base.wins/base.games*100).toFixed(1)}% -> ${(ab.wins/ab.games*100).toFixed(1)}%`);
// A/B: whole team clutch +15
const cl = playLive('EVOS', 'RRQ', 60, (p: any) => { p.attrs.clutch = Math.min(99, p.attrs.clutch + 15); });
console.log(`A/B team clutch +15: game win ${(base.wins/base.games*100).toFixed(1)}% -> ${(cl.wins/cl.games*100).toFixed(1)}%, deciders ${base.decW}/${base.decN} -> ${cl.decW}/${cl.decN}`);
