// Run: npx tsx scripts/season-stats-check.mts
// Season statistics: every regular season game is booked once, the sums agree, live and simulated games are on the same level.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.alert = () => {}; g.confirm = () => true; g.setInterval = () => 0; g.clearInterval = () => {};
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE } = await at('/core/state.ts');
const [S, ST, L, F] = await Promise.all(['/engine/season.ts', '/engine/seasonStats.ts', '/engine/liveMatch.ts', '/engine/seasonFlow.ts'].map(at));
const { playOut } = await import('./lib/play-out.mts');
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; if (errors < 25) console.log('FAIL', msg); } };
const sum = (l: any[], f: (x: any) => number): number => l.reduce((n, x) => n + f(x), 0);
const P = ['KILLS', 'ASSISTS', 'KDA', 'DEATHS', 'MVP', 'HEROES'], T = ['KILLS', 'ASSISTS', 'DEATHS', 'LORDS', 'TURTLES', 'TOWERS'];

function audit(label: string): void {
  const s = STATE.seasonStats, teams = Object.entries(s.teams) as [string, any][], players = Object.values(s.players) as any[], games = sum(teams, ([, t]) => t.g) / 2;
  ok(ST.unrecordedGames() === 0 && teams.length === 9, `${label}: every game booked (${ST.unrecordedGames()} missing)`);
  for (const [id, t] of teams) { const row = STATE.teams.find((x: any) => x.id === id); ok(row && row.gameW + row.gameL === t.g, `${label}: ${id} games match the table`); }
  ok(sum(players, (p) => p.g) === games * 10, `${label}: ten players a game`); ok(sum(players, (p) => p.mvp) === games, `${label}: one MVP a game`);
  ok(sum(teams, ([, t]) => t.k) === sum(teams, ([, t]) => t.d), `${label}: kills equal deaths`);
  ok(sum(players, (p) => p.k) === sum(teams, ([, t]) => t.k), `${label}: player kills add up to the team's`); ok(sum(players, (p) => p.a) === sum(teams, ([, t]) => t.a), `${label}: assists add up`);
  ok(sum(teams, ([, t]) => t.turtles) <= games * 3, `${label}: at most three Turtles a game`);
  for (const [f, boards] of [[ST.playerBoard, P], [ST.teamBoard, T]] as any) for (const b of boards) { const r = f(b); ok(r.length === 5 && r.every((x: any, i: number) => !i || x.value <= r[i - 1].value), `${label}: ${b} has five in order`); }
}
for (const club of ['ONIC', 'AE', 'GEEK']) {
  S.startCareerS18(club); ok(!Object.keys(STATE.seasonStats.teams).length && STATE.seasonStats.season === 18, 'a new career starts empty');
  playOut(STATE, S); audit(`${club} S18`);
  const top = ST.playerBoard('MVP')[0]; ok(STATE.summary.awards?.regSeasonMvp.name === top.name, `${club}: the season award goes to the leader of the MVP list`);
  const keep = STATE.roster[0], shown = ST.playerSeasons(keep.id)[0]; const before = STATE.config.franchiseId;
  S.enterOffSeasonWindow(); if (STATE.screen === 'JOB_MARKET') continue;
  ok(STATE.seasonStats.season === 18 && F.shownSeason() === 18, 'the finished season stays on show in the window');
  while (STATE.offSeason) S.advanceDay(true); ok(STATE.seasonStats.season === 19 && !Object.keys(STATE.seasonStats.teams).length, 'the next season starts empty');
  if (STATE.roster.some((p: any) => p?.id === keep.id)) { const l = ST.playerSeasons(keep.id); ok(l.length === 1 && JSON.stringify(l[0]) === JSON.stringify(shown) && l[0].season === 18 && l[0].clubId === before, 'the finished season moves to his history'); }
  playOut(STATE, S); const top2 = ST.playerBoard('KILLS')[0]; const h = ST.playerSeasons(top2.id); ok(h[0].season === 19 && h[0].k === top2.k && h.every((x: any, i: number) => !i || x.season < h[i - 1].season), 'history newest first'); const size = JSON.stringify(STATE.statsArchive).length; ok(size < 20000, `archive stays small (${size})`);
  S.startCareerS18(club); ok(!Object.keys(STATE.statsArchive).length && !ST.playerSeasons(STATE.roster[0].id).length, 'a new career has no history');
  if (club === 'AE') { for (const f of [ST.playerBoard, ST.teamBoard]) ok(!f('KILLS').length, 'empty boards'); }
}
// Live games
S.startCareerS18('AE'); ST.resetSeasonStats(18); STATE.screen = 'SEASON'; const N = 60;
for (let i = 0; i < N; i++) { const u = STATE.teams.find((t: any) => t.isUser), o = STATE.teams.filter((t: any) => !t.isUser)[i % 8];
  L.startMatchExperience({ context: 'REGULAR', label: 't', bestOf: 1, uTeam: u, opp: o, isA: true, onFinish: { kind: 'NONE' } }); STATE.autoPause = false; L.quickDraftAndStartLive();
  let k = 0; while (STATE.match?.live && !STATE.match.live.done && k++ < 300) L.tickLiveGame(); if (STATE.match?.phase === 'LIVE') L.finishLiveGame?.(); STATE.match = null; }
const mine = STATE.seasonStats.teams.USER, rest = Object.entries(STATE.seasonStats.teams).filter(([id]) => id !== 'USER').map(([, t]) => t) as any[];
ok(mine?.g === N, `live games booked: ${mine?.g}/${N}`);
{ const l = STATE.gameLog.games.slice(-N); const heroes = l.flatMap((x: any) => [[...x.picks.flat(), ...x.bans.flat()]]); ok(l.length === N && heroes.every((h: string[]) => h.length === 20 && h.every(Boolean) && new Set(h).size === 20) && l.every((x: any) => x.teams[0] === 'USER' && x.plans.flat().every(Boolean)), `live games logged with the whole draft: ${JSON.stringify(l[0])}`); }
const ratio = (l: any[]): number => sum(l, (t) => t.a) / Math.max(1, sum(l, (t) => t.k)); console.log(`live assists per kill: us ${ratio([mine]).toFixed(2)}, them ${ratio(rest).toFixed(2)}; kills a game ${(mine.k / mine.g).toFixed(1)} v ${(mine.d / mine.g).toFixed(1)}`);
ok(Math.abs(ratio([mine]) - ratio(rest)) < 0.25, 'both sides earn assists the same way in live games');
console.log(errors ? `${errors} errors` : 'PASS');
process.exit(errors ? 1 : 0);
