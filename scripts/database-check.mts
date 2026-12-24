/** Player database (AGENTS.md section 35): one person, one record. Run: npx tsx scripts/database-check.mts */
const g: any = globalThis; const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true }); g.document = mkEl(); g.window = g;
const D = await import('../src/data/activeDatabase.ts');
const { ALIASES, NOT_PLAYERS, NOT_THE_SAME } = await import('../src/data/players/realPlayers.ts');
const { FICTIONAL_PLAYERS } = await import('../src/data/players/fictionalPlayers.ts');
const { S18_CLUBS } = await import('../src/data/clubs.ts');
const { ROLES, TEAM_SEASON_POOL } = await import('../src/data/rosters.ts');
const { HEROES } = (await import('../src/data/heroes.ts')) as any;
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) { bad++; console.log('FAIL', m); } };
const world: any[] = D.buildActiveWorldPlayers();
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Doubled letters are the usual way to vary a nickname. */
const loose = (s: string) => key(s).replace(/^(king|super)/, '').replace(/(.)\1+/g, '$1');
const by = (f: (p: any) => string) => { const m = new Map<string, any[]>(); world.forEach((p) => m.set(f(p), [...(m.get(f(p)) ?? []), p])); return m; };

by((p) => p.id).forEach((l, k) => ok(l.length === 1, `id twice: ${k}`));
by((p) => p.canon).forEach((l, k) => ok(l.length === 1, `nickname twice: ${k} at ${l.map((p) => p.orgShort)}`));
by((p) => loose(p.baseName)).forEach((l) => ok(l.length === 1 || NOT_THE_SAME.some((pair: any) => l.every((p) => pair.includes(p.baseName))), `same nickname, other spelling: ${l.map((p) => `${p.baseName} (${p.orgShort})`).join(', ')}`));
by((p) => (p.fullName === p.baseName ? p.id : key(p.fullName))).forEach((l) => ok(l.length === 1, `same full name: ${l.map((p) => p.baseName).join(', ')}`));
const names = new Map(world.map((p) => [key(p.baseName), p]));
Object.entries(ALIASES).forEach(([ign, also]: any) => {
  ok(names.has(key(ign)), `alias of nobody: ${ign}`);
  also.forEach((n: string) => ok(!names.has(key(n)) || key(n) === key(ign), `${n} is ${ign} and has his own record`));
});
NOT_PLAYERS.forEach((n: string) => ok(!names.has(key(n)), `${n} must not be in the database`));
NOT_THE_SAME.forEach(([a, b]: any) => ok(names.has(key(a)) && names.has(key(b)), `${a} and ${b} are two people`));
const historic = new Set(TEAM_SEASON_POOL.flatMap((t: any) => t.players.map((p: any) => loose(p.baseName))));
FICTIONAL_PLAYERS.forEach((f: any) => ok(!historic.has(loose(f.ign)), `invented ${f.ign} is a real former player`));

S18_CLUBS.forEach((c: any) => { const five = D.getClubRosterFromWorld(world, c.orgId).slice(0, 5); ok(five.every((p: any, i: number) => p.role === ROLES[i]) && five.filter((p: any) => p.nationality !== 'ID').length <= 2, `${c.orgId} starts with a natural five`); ok(world.filter((p) => p.clubId === c.orgId).length <= 10, `${c.orgId} within ten`); });
ok(D.MDL_CLUBS.length === 16, 'sixteen MDL clubs');
D.MDL_CLUBS.forEach((c: any) => ROLES.forEach((r: any) => ok(world.some((p) => p.clubId === c.id && p.role === r), `${c.name} has a ${r}`)));
world.forEach((p) => ok(p.age >= 16 && p.rating >= 50 && p.potential >= p.rating && p.potential <= 97 && p.signatureHeroes.length > 0 && p.contract && p.attrs, `${p.baseName} incomplete: ${p.age} ${p.rating}/${p.potential}`));
const { STATS } = await import('../src/data/players/stats2026.ts');
ok(new Set(STATS.map((x: any) => x.ign)).size === STATS.length, 'one line of numbers per player');
STATS.forEach((x: any) => { const p = names.get(key(x.ign)); ok(p?.role === x.role, `numbers of ${x.ign} (${x.role}) belong to nobody: ${p?.role}`); });
/** The table must keep telling the truth about the season. */
const ovr = (n: string) => names.get(key(n)).rating; const five = (c: string) => D.getClubRosterFromWorld(world, c).slice(0, 5).reduce((a: number, p: any) => a + p.rating, 0);
ok(ovr('Kevin') >= ovr('Nnael') && ovr('Finn') > ovr('Idok') && ovr('Jiizee') > ovr('Rinz') && ovr('Aran') > ovr('Lynchh'), 'individual results show in the ratings');
ok(Math.min(five('BTR'), five('NAVI'), five('TLID')) > Math.max(five('RRQ'), five('GEEK'), five('DEWA')), 'top and bottom of the table are the right way round');
const heroNames = new Set(HEROES.map((h: any) => h.name));
world.forEach((p) => p.signatureHeroes.forEach((h: string) => ok(heroNames.has(h), `${p.baseName}: unknown hero ${h}`)));
ok(FICTIONAL_PLAYERS.length >= 100, 'at least 100 invented players');
ok(new Set(FICTIONAL_PLAYERS.map((f: any) => f.story[0] + f.habit[0])).size === FICTIONAL_PLAYERS.length, 'every invented player has his own story');
FICTIONAL_PLAYERS.forEach((f: any) => ok(!/[{}]/.test(f.story.join('')), `${f.ign}: open placeholder`));
const n = (f: (p: any) => boolean) => world.filter(f).length;
console.log({ total: world.length, mpl: n((p) => p.tier === 'MPL'), mdl: n((p) => p.tier === 'MDL'), free: n((p) => p.tier === 'LFT'), abroad: n((p) => p.tier === 'IMPORT'), invented: FICTIONAL_PLAYERS.length, inventedOvr: [Math.min(...world.filter((p) => D && FICTIONAL_PLAYERS.some((f: any) => f.ign === p.baseName)).map((p) => p.rating)), Math.max(...world.filter((p) => FICTIONAL_PLAYERS.some((f: any) => f.ign === p.baseName)).map((p) => p.rating))], wonder: n((p) => p.potential >= 90) });
console.log(bad ? `${bad} FAILED` : 'PASS'); process.exit(bad ? 1 : 0);
