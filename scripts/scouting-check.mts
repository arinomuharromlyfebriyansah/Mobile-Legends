// Run: npx tsx scripts/scouting-check.mts   (fog-of-war ranges, knowledge growth, scout reports)
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const sc = await import(SRC + '/engine/scouting.ts');
const { calcRoleOvr } = await import(SRC + '/engine/ovr.ts');
season.startCareerS18('EVOS'); STATE.screen = 'SEASON';
const tiers = ['MPL', 'MDL', 'LFT', 'IMPORT'];
const snap = (label: string) => {
  const rows = tiers.map((t) => {
    const ps = STATE.worldPlayers.filter((p: any) => p.tier === t && !sc.isOwnPlayer(p));
    const avgK = ps.reduce((a: number, p: any) => a + sc.scoutKnowledge(p), 0) / Math.max(1, ps.length);
    const width = ps.reduce((a: number, p: any) => { const v = sc.scoutView(p); return a + (v.ovr.hi - v.ovr.lo); }, 0) / Math.max(1, ps.length);
    return `${t} k=${avgK.toFixed(0)}% ovrRange≈${width.toFixed(1)}`;
  });
  console.log(label.padEnd(16), rows.join(' | '));
};
// Truth containment check
let viol = 0, total = 0, biasAbs = 0;
STATE.worldPlayers.forEach((p: any) => { const v = sc.scoutView(p); const t = calcRoleOvr(p.attrs, p.role); total++; if (t < v.ovr.lo - 0.5 || t > v.ovr.hi + 0.5) viol++; biasAbs += Math.abs(v.ovr.est - t); const pa = Math.max(t, p.potential); if (pa < v.pa.lo - 0.5 || pa > v.pa.hi + 0.5) viol++; });
console.log(`truth outside range: ${viol} of ${total * 2} checks; avg |estimate - truth| OVR ${(biasAbs / total).toFixed(2)}`);
snap('Season start');
// assign: one MDL prospect + MDL pool
const target = STATE.worldPlayers.filter((p: any) => p.tier === 'MDL' && !sc.isOwnPlayer(p)).sort((a: any, b: any) => b.potential - a.potential)[0];
console.log('target', target.baseName, 'k', sc.scoutKnowledge(target), 'view OVR', sc.fmtScoutRange(sc.scoutView(target).ovr), 'PA', sc.fmtScoutRange(sc.scoutView(target).pa), '| truth', calcRoleOvr(target.attrs, target.role).toFixed(1), target.potential);
sc.assignScoutToPlayer(target.id); sc.assignScoutToPool('MDL');
let reportDay = -1;
while (STATE.calDay < 70) {
  const before = STATE.inbox.filter((m: any) => m.titleId.startsWith('🔎')).length;
  season.quickSimMatchToday?.(true); if (STATE.calDay < 70) season.advanceDay(true);
  if (reportDay < 0 && STATE.inbox.some((m: any) => m.titleId.startsWith('🔎'))) { reportDay = STATE.calDay; console.log('scout report day', reportDay, '→', STATE.inbox.find((m: any) => m.titleId.startsWith('🔎')).bodyId); }
  if (STATE.calDay === 35) snap('Mid-season');
}
snap('End of season');
console.log('target after: k', sc.scoutKnowledge(target), 'view OVR', sc.fmtScoutRange(sc.scoutView(target).ovr), 'PA', sc.fmtScoutRange(sc.scoutView(target).pa));
console.log('assignments left', JSON.stringify(sc.getScoutAssignments().map((a: any) => a.kind + ':' + (a.pool ?? a.playerId))));
