// Run: npx tsx scripts/media-check.mts   (MODE=ANSWER or MODE=IGNORE: press conferences, fans, media, headlines)
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
const SRC = new URL("../src", import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const season = await import(SRC + '/engine/season.ts');
const cal = await import(SRC + '/engine/calendar.ts');
const media = await import(SRC + '/engine/media.ts');
const mode = process.env.MODE || 'ANSWER';
season.startCareerS18('EVOS'); STATE.screen = 'SEASON';
let presses = 0, pre = 0, answered = 0, mind = 0, expired = 0;
const morale0 = STATE.roster.slice(0, 5).reduce((a: number, p: any) => a + p.morale, 0) / 5;
let guard = 0;
while (STATE.calDay < 56 && guard++ < 200) {
  const m = media.ensureMedia();
  if (m.press && !m.press.done && !m.press.__seen) {
    m.press.__seen = true; presses++; if (m.press.kind === "PRE") { pre++; console.log("  PRE press vs", m.press.oppShort, "day", m.press.day, "| user match tomorrow:", cal.getUserMatchOnDay(STATE.calDay + 1)?.opp.short ?? cal.getUserMatchOnDay(STATE.calDay)?.opp.short); }
    if (mode === 'ANSWER') {
      for (const q of m.press.questions) {
        const a = q.answers.find((x: any) => x.eff.mindGames) ?? q.answers.find((x: any) => (x.eff.squad ?? 0) > 0) ?? q.answers[0];
        if (a.eff.mindGames) { mind++; const d = STATE.aiClubs[m.press.oppId]; const before = d?.morale; media.answerPress(q.id, a.id); console.log(`  mind games vs ${m.press.oppShort}: success=${m.mindGames?.success} AI morale ${before}→${STATE.aiClubs[m.press.oppId]?.morale}`); }
        else media.answerPress(q.id, a.id);
        answered++;
      }
    }
  }
  const before = m.press && !m.press.done;
  if (cal.getUserMatchOnDay(STATE.calDay)) season.quickSimMatchToday(true); else season.advanceDay(true);
  if (before && media.ensureMedia().press?.done && mode !== 'ANSWER') expired++;
}
const m = media.ensureMedia();
const morale1 = STATE.roster.slice(0, 5).reduce((a: number, p: any) => a + p.morale, 0) / 5;
const u = STATE.teams.find((t: any) => t.isUser);
console.log(`mode ${mode}: record ${u.wins}-${u.losses} | presses ${presses} (pre ${pre}) answered ${answered} | fanMood ${m.fanMood} mediaRel ${m.mediaRel} | board ${STATE.board?.confidence} | squad morale ${morale0.toFixed(0)}→${morale1.toFixed(0)}`);
console.log('headlines:'); m.headlines.slice(0, 6).forEach((h: any) => console.log('  ', h.tone, h.textId));
console.log('inbox MEDIA msgs', STATE.inbox.filter((x: any) => x.category === 'MEDIA').length);
