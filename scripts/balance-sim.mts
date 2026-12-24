// Headless balance check: quick-sims N regular seasons per club and compares the user-managed
// club with the same club under AI control. Run: npx tsx scripts/balance-sim.mts  (N=20 for more runs)
// Headless balance harness: run full regular seasons for each club, report user standing.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.indexedDB = undefined;
const SRC = new URL("../src", import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const flow = await import(SRC + '/engine/seasonFlow.ts');
const { hashSeed } = await import(SRC + '/core/rng.ts');
const { calcUserTeamStats } = await import(SRC + '/engine/team.ts');
const clubs = ['BTR','NAVI','TLID','AE','ONIC','EVOS','DEWA','RRQ','GEEK'];
const N = Number(process.env.N || 20);
const origRandom = Math.random;
const aiRank: Record<string, number[]> = {};
console.log('club  avgRank  winRate  title%  userPow  aiPowAvg');
let tot = 0, totR = 0;
for (const c of clubs) {
  let rankSum = 0, w = 0, l = 0, titles = 0, up = 0, ap = 0;
  for (let i = 0; i < N; i++) {
    let s = (i + 1) * 9973 + c.charCodeAt(0);
    Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    STATE.config.franchiseId = c;
    season.startCareerS18(c);
    STATE.rng = hashSeed(`H-${c}-${i}`);
    STATE.screen = 'SEASON';
    if (process.env.TRAIN) STATE.trainTemplate = process.env.TRAIN;
    up += calcUserTeamStats().total;
    ap += STATE.teams.filter((t: any) => !t.isUser).reduce((a: number, t: any) => a + t.power, 0) / 8;
    while (STATE.offSeason) season.advanceDay(true);
    let stuck = 0, guard = 0;
    while (!STATE.playoffs && guard++ < 400) {
      const before = STATE.calDay;
      if (flow.todayUserMatch()) season.quickSimMatchToday(true); else season.advanceDay(true);
      if (STATE.calDay === before && ++stuck > 20) break; else if (STATE.calDay !== before) stuck = 0;
    }
    const st = season.getSortedStandings();
    const rank = st.findIndex((t: any) => t.isUser) + 1;
    const u = st.find((t: any) => t.isUser);
    st.forEach((t: any, i: number) => { if (!t.isUser) (aiRank[t.id] ||= []).push(i + 1); });
    rankSum += rank; w += u.wins; l += u.losses; if (rank === 1) titles++;
  }
  Math.random = origRandom;
  console.log(`${c.padEnd(5)} ${(rankSum / N).toFixed(2).padStart(7)}  ${(w / (w + l) * 100).toFixed(1).padStart(6)}%  ${(titles / N * 100).toFixed(0).padStart(5)}%  ${(up / N).toFixed(1)}  ${(ap / N).toFixed(1)}`);
  tot += w / (w + l); totR += rankSum / N;
}
console.log(`ALL avgRank ${(totR / 9).toFixed(2)}  winRate ${(tot / 9 * 100).toFixed(1)}%`);
console.log('AI-controlled avg rank: ' + clubs.map((c) => `${c} ${(aiRank[c].reduce((a, b) => a + b, 0) / aiRank[c].length).toFixed(2)}`).join('  '));
