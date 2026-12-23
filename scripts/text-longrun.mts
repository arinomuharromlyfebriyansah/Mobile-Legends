// Run: npx tsx scripts/text-longrun.mts   (plays whole careers and reports which lines wear out and which never appear)
// CAREERS=3 SEASONS=5 TOP=40 can be overridden through the environment.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {}; g.confirm = () => true;
const SRC = new URL('../src', import.meta.url).pathname;
const at = (p: string): Promise<any> => import(SRC + p);
const { STATE } = await at('/core/state.ts');
const [S, T, cal, M, LM, chat, tac, nar] = await Promise.all(['/engine/season.ts', '/engine/transferEngine.ts', '/engine/calendar.ts', '/engine/media.ts', '/engine/liveMatch.ts', '/engine/playerChat.ts', '/data/tactics.ts', '/engine/narrative.ts'].map(at));
const CAREERS = Number(process.env.CAREERS ?? 3), SEASONS = Number(process.env.SEASONS ?? 5), TOP = Number(process.env.TOP ?? 40);
const clubs = ['EVOS', 'GEEK', 'ONIC', 'NAVI', 'RRQ'];
const topics = ['PRAISE', 'CRIT_PERF', 'CRIT_ATTITUDE', 'TRAINING', 'MOTIVATE', 'REASSURE'], tones = ['CALM', 'FIRM', 'HARSH'];

/** id -> number of showings, over all careers */
const shows = new Map<string, number>();
/** kind -> [showings, showings of a line already seen in the same season] */
const kinds = new Map<string, [number, number]>();
let seasonSeen = new Set<string>(); let prev: Record<string, number> = {};
const kindOf = (id: string): string => ({ lv: 'commentary', lp: 'commentary', tk: 'team talk', re: 'reactions', pr: 'private word', tr: 'training', co: 'chat coach', rp: 'chat reply', nw: 'news', fn: 'fans', in: 'inbox' })[id.split('.')[0]] ?? 'press';
const collect = (): void => {
  const seen = STATE.narrative?.seen ?? {};
  for (const [id, tick] of Object.entries<number>(seen)) {
    if (prev[id] === tick || /^(nw\.outlet|fn\.name)/.test(id)) continue;
    prev[id] = tick; shows.set(id, (shows.get(id) ?? 0) + 1);
    const k = kinds.get(kindOf(id)) ?? [0, 0]; k[0]++; if (seasonSeen.has(id)) k[1]++; kinds.set(kindOf(id), k); seasonSeen.add(id);
  }
};
let size = 0, ended = 0;
for (let c = 0; c < CAREERS; c++) {
  S.startCareerS18(clubs[c % clubs.length]); prev = {}; seasonSeen = new Set(); STATE.autoPause = false;
  const first = STATE.seasonNum; let cur = first; let n = c;
  for (let guard = 0; guard < 6000 && STATE.seasonNum < first + SEASONS; guard++) {
    if (STATE.seasonNum !== cur) { cur = STATE.seasonNum; seasonSeen = new Set(); }
    const p = STATE.media?.press;
    if (p && !p.done) { for (const q of [...p.questions]) M.answerPress(q.id, q.answers[(n++) % q.answers.length].id); collect(); }
    if (STATE.screen === 'SEASON') {
      if (STATE.calDay % 4 === 0) { const i = n % STATE.roster.filter(Boolean).length; if (STATE.roster[i]) chat.sendPlayerChat(i, topics[(n * 5) % 6], tones[(n * 2) % 3], ''); n++; collect(); }
      if (cal.getUserMatchOnDay(STATE.calDay)) S.advanceDay(false); else S.advanceDay(true);
    } else if (STATE.screen === 'PLAYOFFS') S.advancePlayoffs(false);
    else if (STATE.screen === 'INTL') S.advanceIntl(false);
    else if (STATE.screen === 'MATCH') {
      const m = STATE.match;
      if (m.phase === 'PREMATCH') { collect(); LM.deliverPreTalk(tac.PRE_TALKS[n++ % 5].id); collect(); LM.quickDraftAndStartLive(); }
      else if (m.phase === 'LIVE') { for (let i = 0; i < 120 && m.phase === 'LIVE'; i++) { LM.tickLiveGame(); if (i === 20 || i === 40) LM.triggerShout(tac.SHOUTS[n++ % 5].id); collect(); } if (m.phase === 'LIVE') LM.liveSkipToEnd(); }
      else if (m.phase === 'INTERMISSION') { collect(); const cat = m.uScore > m.oScore ? 'LEADING' : m.uScore < m.oScore ? 'TRAILING' : 'TIED'; LM.deliverInterTalk(tac.INTER_TALKS[cat][n++ % 3].id); collect(); LM.proceedToNextGameAuto(); }
      else LM.finishMatchSeries();
    } else if (STATE.screen === 'SUMMARY') S.enterOffSeasonWindow();
    else if (STATE.screen === 'OFFSEASON') { if (STATE.offSeason.day < STATE.offSeason.maxDays) T.advanceOffSeasonDay(); else S.finishOffSeasonAndStartSeason(); }
    else { console.log('stopped on screen', STATE.screen); break; }
    collect();
  }
  ended += STATE.seasonNum - first; size = Math.max(size, JSON.stringify(STATE.narrative).length);
}
const all: { id: string; when?: string; text: string }[] = [];
const { PRESS_SITUATIONS } = await at('/data/text/press.ts'); const { INBOX_TOPICS } = await at('/data/text/inbox.ts');
const add = (prefix: string, raw: string[]): void => { for (const l of nar.lines(prefix, raw)) all.push({ id: l.id, when: l.when, text: l.item }); };
const { LIVE_LINES, LIVE_PAIRS } = await at('/data/text/live.ts'), N = await at('/data/text/news.ts'), C = await at('/data/text/chat.ts'), K = await at('/data/text/talks.ts'), R = await at('/data/text/training.ts');
for (const [k, v] of Object.entries<string[]>(LIVE_LINES)) add(`lv.${k}`, v);
for (const [k, v] of Object.entries<any>(LIVE_PAIRS)) v.forEach((h: string[], i: number) => add(`lp.${k}.${i}`, h));
for (const [k, v] of Object.entries<string[]>(N.NEWS)) add(`nw.${k}`, v);
for (const k of ['win', 'loss']) add(`fn.${k}`, N.FAN_VOICES[k]);
for (const [k, v] of Object.entries<string[]>(N.FAN_ON_QUOTES)) add(`fn.q.${k}`, v);
for (const [t, o] of Object.entries<any>(C.COACH_LINES)) for (const [k, v] of Object.entries<string[]>(o)) add(`co.${t}.${k}`, v);
for (const [t, o] of Object.entries<any>(C.PLAYER_REPLIES)) for (const [gr, x] of Object.entries<any>(o)) for (const [k, v] of Object.entries<string[]>(x)) add(`rp.${t}.${gr}.${k}`, v);
for (const [k, v] of Object.entries<string[]>(C.SHARED_REPLIES)) add(`rp.ALL.${k}`, v);
for (const [k, v] of Object.entries<string[]>(K.TALK_LINES)) add(`tk.${k}`, v);
for (const [k, v] of Object.entries<string[]>(K.TALK_REACTIONS)) add(`re.${k}`, v);
add('tr', R.TRAINING_NOTES);
for (const [t, d] of Object.entries<any>(INBOX_TOPICS)) d.lines.forEach((l: any, i: number) => all.push({ id: `in.${t}.${i}`, when: l.when, text: l.title + ' | ' + l.body }));
const text = new Map(all.map((x) => [x.id, x]));
const seasons = Math.max(1, ended);
console.log(`${CAREERS} careers, ${seasons} seasons, narrative save size ${(size / 1024).toFixed(0)} KB\n`);
for (const [k, [a, b]] of [...kinds].sort((x, y) => y[1][0] - x[1][0])) console.log(`${k.padEnd(13)} ${(a / seasons).toFixed(0).padStart(5)}/season   already seen that season ${((100 * b) / a).toFixed(0).padStart(3)}%`);
// Pools (all wordings of one moment) that wear out: showings per wording per season
const pools = new Map<string, { n: number; size: number }>();
const poolId = (id: string): string => id.replace(/\.\d+$/, '');
for (const x of all) { const p = pools.get(poolId(x.id)) ?? { n: 0, size: 0 }; p.size++; p.n += shows.get(x.id) ?? 0; pools.set(poolId(x.id), p); }
for (const [id, n] of shows) if (!text.has(id)) { const p = pools.get(poolId(id)) ?? { n: 0, size: 0 }; p.size++; p.n += n; pools.set(poolId(id), p); }
console.log('\nMost worn pools (showings per wording per season):');
for (const [k, p] of [...pools].map(([k, p]) => [k, { ...p, w: p.n / p.size / seasons }] as const).sort((a, b) => b[1].w - a[1].w).slice(0, TOP)) console.log(`  ${p.w.toFixed(1).padStart(5)}  ${k}  (${p.size} wordings, ${(p.n / seasons).toFixed(1)}/season)`);
console.log('\nMost worn lines per season:');
for (const [id, n] of [...shows].sort((a, b) => b[1] - a[1]).slice(0, TOP)) console.log(`  ${(n / seasons).toFixed(1).padStart(5)}  ${id}  ${text.get(id)?.text.slice(0, 80) ?? ''}`);
const never = all.filter((x) => !shows.has(x.id));
console.log(`\nNever shown: ${never.length} of ${all.length} lines`);
if (process.env.SHOW) for (const x of never) console.log(`  ${x.id}  [${x.when ?? ''}]  ${x.text.slice(0, 90)}`);
