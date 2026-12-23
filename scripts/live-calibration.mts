// Run: npx tsx scripts/live-calibration.mts   (N=80 for tighter numbers, PAIRS=AE:NAVI,EVOS:RRQ to choose matchups)
// Live-engine calibration: live game win% vs reference (quick-sim logistic of pre-game power), snowball metrics.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.setInterval = () => 0; g.clearInterval = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const N = Number(process.env.N || 40);
const { STATE } = await import(SRC + '/core/state.ts');
const { hashSeed } = await import(SRC + '/core/rng.ts');
const season = await import(SRC + '/engine/season.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
const team = await import(SRC + '/engine/team.ts');
const pairs = (process.env.PAIRS || 'EVOS:RRQ,RRQ:EVOS,EVOS:ONIC,ONIC:EVOS,GEEK:ONIC,ONIC:GEEK,AE:NAVI,DEWA:TLID,BTR:TLID').split(',').map((s) => s.split(':'));
console.log('pair        refWin  liveWin  draftAdv  |gold|  mins  trail8Win  n');
let sqErr = 0, cnt = 0, allTrail = 0, allTrailW = 0;
for (const [club, oppId] of pairs) {
  let w = 0, adv = 0, gd = 0, mins = 0, ref = 0, trail = 0, trailW = 0;
  for (let i = 0; i < N; i++) {
    let s = (i + 7) * 7919; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    season.startCareerS18(club); STATE.screen = 'SEASON';
    STATE.rng = hashSeed(`C${club}${oppId}${i}`);
    const u = STATE.teams.find((t: any) => t.isUser); const o = STATE.teams.find((t: any) => t.id === oppId);
    // Reference: quick-sim single games for the same pair (all modifiers, no draft)
    for (let q = 0; q < 5; q++) { const r = team.simulateSeries(u, o, 1, 'REGULAR'); ref += r.winner.isUser ? 0.2 : 0; }
    live.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 3, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } as any });
    STATE.match.gameNum = 1 + (i % 2);
    STATE.autoPause = false;
    live.quickDraftAndStartLive();
    const m = STATE.match; adv += m.heroDraft?.evaluation?.advantage ?? 0;
    let g8: number | null = null;
    let guard = 0;
    while (m.live && !m.live.done && guard++ < 220) { live.tickLiveGame(); if (m.live.sec === 480) g8 = m.live.goldU - m.live.goldO; }
    const won = m.live.winner === 'U'; if (won) w++;
    gd += Math.abs(m.live.goldU - m.live.goldO); mins += m.live.sec / 60;
    if (g8 !== null && Math.abs(g8) >= 2000) { trail++; if ((g8 < 0) === won) trailW++; }
    STATE.match = null;
  }
  const lw = w / N, rw = ref / N;
  sqErr += (lw - rw) ** 2; cnt++; allTrail += trail; allTrailW += trailW;
  console.log(`${(club + ' v ' + oppId).padEnd(11)} ${(rw * 100).toFixed(0).padStart(5)}%  ${(lw * 100).toFixed(0).padStart(5)}%  ${(adv / N).toFixed(1).padStart(7)}  ${(gd / N / 1000).toFixed(1).padStart(5)}k  ${(mins / N).toFixed(1)}  ${trail ? (trailW / trail * 100).toFixed(0) + '%' : '-'}(${trail})`);
}
console.log(`RMSE live vs ref: ${(Math.sqrt(sqErr / cnt) * 100).toFixed(1)} pts | comeback rate when trailing >=2k at 8:00: ${allTrail ? (allTrailW / allTrail * 100).toFixed(1) : '-'}% of ${allTrail}`);
