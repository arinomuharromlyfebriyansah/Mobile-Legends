// Run: npx tsx scripts/instructions-check.mts   (live win% per instruction scenario, AE vs NAVI; N=150)
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.setInterval = () => 0; g.clearInterval = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const N = Number(process.env.N || 80);
const { STATE } = await import(SRC + '/core/state.ts');
const { hashSeed } = await import(SRC + '/core/rng.ts');
const season = await import(SRC + '/engine/season.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
const pi = await import(SRC + '/engine/playerInstructions.ts');
const { getMatchStarters } = await import(SRC + '/engine/playerPerformance.ts');
const COUNTER: any = { AGGRO: 'OBJ', OBJ: 'SCALE', SCALE: 'AGGRO', BALANCED: 'BALANCED' };
const COUNTERED: any = { AGGRO: 'SCALE', OBJ: 'AGGRO', SCALE: 'OBJ', BALANCED: 'BALANCED' };
function run(label: string, setup: (m: any) => void, mutate?: (p: any) => void, club = 'AE', oppId = 'NAVI') {
  let w = 0;
  for (let i = 0; i < N; i++) {
    let s = (i + 3) * 4241; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    season.startCareerS18(club); STATE.screen = 'SEASON'; STATE.rng = hashSeed('A' + i);
    if (mutate) STATE.roster.slice(0, 5).forEach(mutate);
    const u = STATE.teams.find((t: any) => t.isUser); const o = STATE.teams.find((t: any) => t.id === oppId);
    live.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 3, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } as any });
    STATE.match.gameNum = 1 + (i % 2); STATE.autoPause = false;
    setup(STATE.match);
    live.quickDraftAndStartLive();
    const m = STATE.match; let guard = 0;
    while (m.live && !m.live.done && guard++ < 220) live.tickLiveGame();
    if (m.live.winner === 'U') w++;
    STATE.match = null;
  }
  console.log(`${label.padEnd(44)} ${(w / N * 100).toFixed(0).padStart(3)}%`);
}

const oppInstr = (m: any) => pi.teamInstructions(m.opp, m.enemyPlan.stance);
run('AE v NAVI AUTO (default)', () => { STATE.playerInstructions = {}; STATE.oppTarget = null; });
run('Counter every lane (perfect read)', (m) => { STATE.oppTarget = null; STATE.playerInstructions = {}; oppInstr(m).forEach((d: any) => { const c = pi.instructionsFor(d.role).find((x: any) => x.beats === d.id); if (c) STATE.playerInstructions[d.role] = c.id; }); });
run('Countered in every lane', (m) => { STATE.oppTarget = null; STATE.playerInstructions = {}; oppInstr(m).forEach((d: any) => { const c = pi.instructionsFor(d.role).find((x: any) => d.beats === x.id); if (c) STATE.playerInstructions[d.role] = c.id; }); });
run('Worst-fit instructions', () => { STATE.oppTarget = null; STATE.playerInstructions = {}; STATE.roster.slice(0, 5).forEach((p: any, i: number) => { const role = ['EXP','JGL','MID','GOLD','ROAM'][i]; const w = pi.instructionsFor(role).sort((a: any, b: any) => pi.instructionFit(p, a) - pi.instructionFit(p, b))[0]; STATE.playerInstructions[role] = w.id; }); });
run('Press opponent best player', (m) => { STATE.playerInstructions = {}; const st = getMatchStarters(m.opp); const r = st.map((p: any) => p.rating); STATE.oppTarget = ['EXP','JGL','MID','GOLD','ROAM'][r.indexOf(Math.max(...r))]; });
