// Run: npx tsx scripts/development-audit.mts   (SEASONS=4)
// Player development audit: OVR change per season by age bucket (in-season vs off-season), PA overshoot, peak ages.
import { register } from './lib/register.mts';
import { playOut } from './lib/play-out.mts';
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const SEASONS = Number(process.env.SEASONS || 4);
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const transfer = await import(SRC + '/engine/transferEngine.ts');
const finance = await import(SRC + '/engine/financeEngine.ts');
const { renewExpired } = await import('./lib/renew.mts');
const { calcRoleOvr } = await import(SRC + '/engine/ovr.ts');
const ovr = (p: any) => (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating);
const buckets: Record<string, { ins: number[]; off: number[]; start: number[]; pa: number[]; overPA: number; n: number }> = {};
const bk = (age: number) => (age <= 18 ? '16-18' : age <= 20 ? '19-20' : age <= 22 ? '21-22' : age <= 24 ? '23-24' : age <= 26 ? '25-26' : '27+');
const tierOf: Record<string, string> = {};
let s = 777; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
season.startCareerS18(process.env.CLUB || 'EVOS'); STATE.screen = 'SEASON';
const userIds = () => new Set(STATE.roster.filter(Boolean).map((p: any) => p.id));
const groups: Record<string, number[]> = {};
for (let sn = 0; sn < SEASONS; sn++) {
  const start = new Map<string, { o: number; age: number; pa: number; tier: string; user: boolean }>();
  const uid = userIds();
  STATE.worldPlayers.forEach((p: any) => start.set(p.id, { o: ovr(p), age: p.age ?? 20, pa: p.potential ?? 80, tier: p.tier, user: uid.has(p.id) }));
  let guard = 0; while (!STATE.playoffs && guard++ < 100) { register(); season.quickSimRegular(); }
  const mid = new Map<string, number>(); STATE.worldPlayers.forEach((p: any) => mid.set(p.id, ovr(p)));
  playOut(STATE, season);
  season.enterOffSeasonWindow();
  STATE.worldPlayers.forEach((p: any) => {
    const st = start.get(p.id); if (!st) return;
    const b = (buckets[bk(st.age)] ||= { ins: [], off: [], start: [], pa: [], overPA: 0, n: 0 });
    b.ins.push(mid.get(p.id)! - st.o); b.off.push(ovr(p) - mid.get(p.id)!); b.start.push(st.o); b.pa.push(st.pa); b.n++;
    if (ovr(p) > st.pa + 0.5) b.overPA++;
    const grp = `${st.user ? 'user' : st.tier === 'MPL' ? 'AI MPL' : st.tier}`;
    (groups[grp] ||= []).push(ovr(p) - st.o);
  });
  transfer.skipOffSeasonTo(999);
  renewExpired(STATE, finance);
  season.finishOffSeasonAndStartSeason(); STATE.screen = 'SEASON';
}
const avg = (a: number[]) => (a.reduce((x, y) => x + y, 0) / Math.max(1, a.length));
console.log('age    n    startOVR  PA    inSeasonΔ  offSeasonΔ  total/season  over-PA%');
for (const k of ['16-18','19-20','21-22','23-24','25-26','27+']) { const b = buckets[k]; if (!b) continue;
  console.log(`${k.padEnd(6)} ${String(b.n).padStart(4)}  ${avg(b.start).toFixed(1).padStart(7)}  ${avg(b.pa).toFixed(1)}  ${avg(b.ins).toFixed(2).padStart(8)}  ${avg(b.off).toFixed(2).padStart(9)}  ${(avg(b.ins) + avg(b.off)).toFixed(2).padStart(10)}   ${(b.overPA / b.n * 100).toFixed(0)}%`); }
console.log('avg OVR change per season by group: ' + Object.entries(groups).map(([k, v]) => `${k} ${avg(v).toFixed(2)} (n=${v.length})`).join(' | '));
// final snapshot: top players
const top = [...STATE.worldPlayers].sort((a: any, b: any) => ovr(b) - ovr(a)).slice(0, 8).map((p: any) => `${p.baseName}(${p.age},${ovr(p).toFixed(0)}/PA${p.potential})`).join(' ');
console.log('top players after ' + SEASONS + ' seasons: ' + top);
const all = STATE.worldPlayers.filter((p: any) => p.tier === 'MPL').map(ovr); console.log(`MPL players: n=${all.length} avg ${avg(all).toFixed(1)}, ≥95: ${all.filter((x: number) => x >= 95).length}, ≥90: ${all.filter((x: number) => x >= 90).length}`);
