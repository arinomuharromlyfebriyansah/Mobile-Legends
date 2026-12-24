// Run: npx tsx scripts/analysis-check.mts   (factor breakdown, season analysis & assistant advice)
import { register } from './lib/register.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
g.setInterval = () => 0; g.clearInterval = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
const ma = await import(SRC + '/engine/matchAnalysis.ts');
const { L } = await import(SRC + '/core/i18n.ts');
season.startCareerS18(process.env.CLUB || 'AE'); STATE.screen = 'SEASON';
// a few live games vs several opponents
const u = STATE.teams.find((t: any) => t.isUser);
for (const oppId of ['NAVI', 'ONIC', 'GEEK', 'RRQ']) {
  const o = STATE.teams.find((t: any) => t.id === oppId);
  live.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 1, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } as any });
  STATE.autoPause = false; live.quickDraftAndStartLive(); live.liveSkipToEnd();
  const gr = STATE.match.games[0]; console.log(`live vs ${oppId}: ${gr.winner === 'USER' ? 'W' : 'L'} factors ${JSON.stringify(gr.factors)}`);
  STATE.match = null;
}
STATE.screen = "SEASON"; STATE.roster.forEach((p: any) => p && (p.stamina = 90));
let guard = 0; while (STATE.calDay < 35 && guard++ < 60) { register(); season.quickSimRegular(); }
const a = ma.analyzeSeason();
console.log(`games ${a.games} wins ${a.wins} live ${a.liveGames}`);
console.log('factor wins  ', JSON.stringify(a.factorWins));
console.log('factor losses', JSON.stringify(a.factorLosses));
console.log('phase', JSON.stringify(a.phase), 'objectives', JSON.stringify(a.objectives));
console.log('players', a.players.slice(0, 5).map((p: any) => `${p.name}:${p.avg}/${p.last5}`).join(' '));
const q = ma.seasonLog().filter((e: any) => e.mode === 'QUICK');
const exp = q.reduce((s: number, e: any) => s + e.expectedWin, 0); console.log(`quick-sim calibration: expected wins ${exp.toFixed(1)} vs actual ${q.filter((e: any) => e.won).length} of ${q.length}`);
console.log('INSIGHTS:'); ma.buildInsights(a).forEach((i: any) => console.log(' -', i.tone, i.textId));
