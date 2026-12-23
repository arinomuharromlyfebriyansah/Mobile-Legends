// Run: npx tsx scripts/troll-draft-check.mts   (PAIR=TLID:DEWA; coach draft vs random draft, win% by comp grade)
// TLID vs DEWA: coach draft vs a "troll" draft (random bans & picks), single live games.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.setInterval = () => 0; g.clearInterval = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const N = Number(process.env.N || 150);
const { STATE } = await import(SRC + '/core/state.ts');
const { hashSeed } = await import(SRC + '/core/rng.ts');
const season = await import(SRC + '/engine/season.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
const hd = await import(SRC + '/engine/heroDraft.ts');
const { HEROES } = await import(SRC + '/data/heroes.ts');
const [club, oppId] = (process.env.PAIR || 'TLID:DEWA').split(':');
function run(label: string, troll: boolean) {
  let w = 0, adv = 0, uComp: Record<string, number> = {};
  for (let i = 0; i < N; i++) {
    let s = (i + 5) * 6151; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    season.startCareerS18(club); STATE.screen = 'SEASON'; STATE.rng = hashSeed('T' + i);
    const u = STATE.teams.find((t: any) => t.isUser); const o = STATE.teams.find((t: any) => t.id === oppId);
    live.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 3, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } as any });
    STATE.match.gameNum = 1 + (i % 2); STATE.autoPause = false;
    if (troll) {
      live.enterHeroDraft();
      const d = STATE.match.heroDraft; let guard = 0;
      while (!d.completed && guard++ < 40) {
        const used = hd.getUsedHeroIds(d); const avail = HEROES.filter((h: any) => !used.has(h.id));
        hd.selectHeroInDraft(avail[Math.floor(Math.random() * avail.length)].id);
      }
      live.beginLiveGame();
    } else live.quickDraftAndStartLive();
    const m = STATE.match; adv += m.heroDraft?.evaluation?.advantage ?? 0;
    const gr = m.heroDraft?.evaluation?.userComp?.grade; uComp[gr] = (uComp[gr] || 0) + 1;
    let guard = 0; while (m.live && !m.live.done && guard++ < 220) live.tickLiveGame();
    if (m.live.winner === 'U') w++;
    (g.__byGrade ||= {}); const gk = gr ?? '?'; (g.__byGrade[gk] ||= [0, 0]); g.__byGrade[gk][1]++; if (m.live.winner === 'U') g.__byGrade[gk][0]++;
    STATE.match = null;
  }
  const bg = g.__byGrade; g.__byGrade = {}; console.log('   by grade: ' + Object.entries(bg).map(([k, v]: any) => `${k} ${Math.round(v[0] / v[1] * 100)}% (n=${v[1]})`).join(' | '));
  console.log(`${label.padEnd(26)} win ${(w / N * 100).toFixed(0)}%  avg draft adv ${(adv / N).toFixed(1)}  comp grades ${JSON.stringify(uComp)}`);
}
run(`${club} v ${oppId} coach draft`, false);
run(`${club} v ${oppId} TROLL draft`, true);
