// Run: npx tsx scripts/world-dynamics.mts   (RUNS=3 SEASONS=6, VERBOSE=1 prints each season)
// Multi-season world dynamics: champions, AI ranking churn, roster churn, OVR trajectories (user vs AI starters).
import { register } from './lib/register.mts';
import { playOut } from './lib/play-out.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.alert = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const SEASONS = Number(process.env.SEASONS || 6), RUNS = Number(process.env.RUNS || 3);
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const transfer = await import(SRC + '/engine/transferEngine.ts');
const finance = await import(SRC + '/engine/financeEngine.ts');
const { renewExpired } = await import('./lib/renew.mts');
const { calcRoleOvr } = await import(SRC + '/engine/ovr.ts');
const { getClubRosterFromWorld } = await import(SRC + '/data/activeDatabase.ts');
const { getSeasonCalendar } = await import(SRC + '/engine/seasonCalendar.ts');
const club = process.env.CLUB || 'EVOS';
const ovr = (p: any) => (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating);
const spearman = (a: string[], b: string[]) => { const n = a.length; let d = 0; a.forEach((x, i) => { const j = b.indexOf(x); if (j >= 0) d += (i - j) ** 2; }); return 1 - (6 * d) / (n * (n * n - 1)); };
const agg: Record<string, number[]> = {};
const push = (k: string, v: number) => (agg[k] ||= []).push(v);
const champs: Record<string, number> = {};
for (let run = 0; run < RUNS; run++) {
  let s = (run + 11) * 104729; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  season.startCareerS18(club); STATE.screen = 'SEASON';
  let prevOrder: string[] | null = null; let prevLineups: Record<string, string[]> = {};
  for (let sn = 0; sn < SEASONS; sn++) {
    const aiIds = STATE.teams.filter((t: any) => !t.isUser).map((t: any) => t.id);
    const lineups: Record<string, string[]> = {};
    aiIds.forEach((id: string) => { lineups[id] = getClubRosterFromWorld(STATE.worldPlayers, id).slice(0, 5).map((p: any) => p.id); });
    if (sn > 0) push('AI starters changed per club (off-season)', aiIds.reduce((a: number, id: string) => a + lineups[id].filter((x) => !(prevLineups[id] || []).includes(x)).length, 0) / aiIds.length);
    prevLineups = lineups;
    const userStart = STATE.roster.slice(0, 5).reduce((a: number, p: any) => a + ovr(p), 0) / 5;
    const aiStart = aiIds.reduce((a: number, id: string) => a + getClubRosterFromWorld(STATE.worldPlayers, id).slice(0, 5).reduce((x: number, p: any) => x + ovr(p), 0) / 5, 0) / aiIds.length;
    push(`S+${sn} user starters OVR`, userStart); push(`S+${sn} AI starters OVR`, aiStart);
    const midSnap: Record<string, string[]> = {};
    let guard = 0; const midSeason = getSeasonCalendar(STATE.seasonNum).matchDays[4][0] - 4;
    while (!STATE.playoffs && guard++ < 100) { register(); season.quickSimRegular(); if (STATE.calDay === midSeason) aiIds.forEach((id: string) => { midSnap[id] = getClubRosterFromWorld(STATE.worldPlayers, id).slice(0, 5).map((p: any) => p.id); }); }
    push('AI in-season lineup changes per club', aiIds.reduce((a: number, id: string) => a + getClubRosterFromWorld(STATE.worldPlayers, id).slice(0, 5).filter((p: any) => !lineups[id].includes(p.id)).length, 0) / aiIds.length);
    const order = season.getSortedStandings().filter((t: any) => !t.isUser).map((t: any) => t.id);
    if (prevOrder) push('AI rank correlation vs last season (1=frozen)', spearman(order, prevOrder));
    prevOrder = order;
    push('user rank', season.getSortedStandings().findIndex((t: any) => t.isUser) + 1);
    playOut(STATE, season);
    const ch = STATE.playoffs?.champion;
    if (process.env.VERBOSE) console.log(`S${STATE.seasonNum}: champ ${ch?.isUser ? 'USER' : ch?.id} | top4 ${season.getSortedStandings().slice(0,4).map((t:any)=>t.isUser?'USER':t.id).join(',')} | user rank ${season.getSortedStandings().findIndex((t:any)=>t.isUser)+1}`); champs[ch?.isUser ? 'USER' : ch?.id] = (champs[ch?.isUser ? 'USER' : ch?.id] || 0) + 1;
      season.enterOffSeasonWindow();
    transfer.skipOffSeasonTo(999);
    renewExpired(STATE, finance);
    season.finishOffSeasonAndStartSeason(); STATE.screen = 'SEASON';
  }
}
for (const [k, v] of Object.entries(agg)) console.log(k.padEnd(46), (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2));
console.log('champions:', Object.entries(champs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
