// Run: npx tsx scripts/text-check.mts   (style lint for src/data/text/** + repetition simulation over 3 seasons; exits 1 on failure)
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
const SRC = new URL('../src', import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const { PRESS_SITUATIONS } = await import(SRC + '/data/text/press.ts');
const { INBOX_TOPICS } = await import(SRC + '/data/text/inbox.ts');
const nar = await import(SRC + '/engine/narrative.ts');
const season = await import(SRC + '/engine/season.ts');
const cal = await import(SRC + '/engine/calendar.ts');
const media = await import(SRC + '/engine/media.ts');

// --- 1. Lint -----------------------------------------------------------------
const lines: { id: string; text: string }[] = [];
for (const s of PRESS_SITUATIONS) {
  nar.parseWhen(s.when);
  for (const tone of ['any', 'friendly', 'sharp']) (s[tone] ?? []).forEach((text: string, i: number) => lines.push({ id: `${s.id}.${tone}.${i}`, text }));
  for (const a of s.answers) a.text.forEach((text: string, i: number) => lines.push({ id: `${s.id}.${a.id}.${i}`, text }));
}
for (const [topic, def] of Object.entries<any>(INBOX_TOPICS))
  def.lines.forEach((l: any, i: number) => {
    if (l.when) nar.parseWhen(l.when);
    lines.push({ id: `${topic}.${i}.title`, text: l.title }, { id: `${topic}.${i}.body`, text: l.body });
  });

const RULES: [string, RegExp][] = [
  ['exclamation mark', /!/],
  ['digit in dialogue (use a chip)', /\d/],
  ['dash as punctuation', /[—–]/],
  ['pronoun other than "aku"', /\b(saya|gue|gua|gw|lo|lu|elo|anda)\b/i],
  ['non-standard spelling', /\b(nggak|gak|ga|enggak|kalo|udah|aja|banget|gitu|gini|kayak|bakal|bikin|ngomong|dong|sih|deh|nih|emang|cuma|pake|biar)\b/i],
  ['stock phrase', /tidak hanya [^.]*tetapi juga|bukan sekadar|perjalanan masih panjang|rendah hati|mental juara|kerja keras|merupakan|di era|mari kita|\bsegera\b|sangat penting|luar biasa hebat|dengan demikian|oleh karena itu/i],
  ['affix glued to a slot', /\w\{|\}\w/],
  ['emoji', /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u]
];
let bad = 0;
for (const l of lines) for (const [name, re] of RULES) if (re.test(l.text)) { bad++; console.log(`LINT ${l.id}: ${name}\n     ${l.text}`); }
const dup = new Map<string, string>();
for (const l of lines) { if (l.id.endsWith('.title')) continue; if (dup.has(l.text)) { bad++; console.log(`LINT duplicate: ${l.id} = ${dup.get(l.text)}`); } dup.set(l.text, l.id); }

// --- 2. Repetition ------------------------------------------------------------
const SEEDS = Number(process.env.SEEDS ?? 40);
const clubs = ['EVOS', 'RRQ', 'ONIC', 'GEEK', 'NAVI'];
const used = new Set<string>(); const sitCount: Record<string, number> = {};
let questions = 0, repeatNear = 0, repeatSeason = 0, letters = 0, letterRepeatNear = 0, broken = 0, perSeasonMail = 0, seasons = 0;
const problems = new Set<string>();
for (let seed = 0; seed < SEEDS; seed++) {
  season.startCareerS18(clubs[seed % clubs.length]);
  STATE.screen = 'SEASON';
  const qLog: { text: string; n: number }[] = []; const mail: string[] = [];
  let n = 0; let lastPress: any = null; const seenMail = new Set<string>();
  for (let guard = 0; guard < 140 && STATE.calDay < 70 && STATE.screen === 'SEASON'; guard++) {
    const p = media.ensureMedia().press;
    if (p && p !== lastPress) {
      lastPress = p; n++;
      for (const q of p.questions) {
        questions++; sitCount[q.id] = (sitCount[q.id] ?? 0) + 1;
        if (/[{}]|undefined|\s{2}/.test(q.textId + q.answers.map((a: any) => a.textId).join(' '))) { broken++; problems.add(q.id + ': ' + q.textId); }
        const prev = qLog.filter((x) => x.text === q.textId);
        if (prev.length) repeatSeason++;
        if (prev.some((x) => n - x.n < 8)) { repeatNear++; problems.add(`near repeat ${q.id}`); }
        qLog.push({ text: q.textId, n });
      }
      if (seed % 5 !== 4) for (const q of [...p.questions]) media.answerPress(q.id, q.answers[(seed + n) % q.answers.length].id);
    }
    for (const m of [...STATE.inbox].reverse()) {
      if (seenMail.has(m.id)) continue;
      seenMail.add(m.id); letters++; perSeasonMail++;
      if (/[{}]|undefined|null/.test(m.titleId + m.bodyId)) { broken++; problems.add('letter ' + m.titleId + ' | ' + m.bodyId); }
      if (m.from && mail.slice(-12).includes(m.bodyId)) { letterRepeatNear++; problems.add('letter repeat: ' + m.titleId); }
      mail.push(m.bodyId);
    }
    if (cal.getUserMatchOnDay(STATE.calDay)) season.quickSimMatchToday(true); else season.advanceDay(true);
  }
  seasons++;
  Object.keys(STATE.narrative.seen).forEach((k) => used.add(k));
}
const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
console.log(`\n${lines.length} texts, ${PRESS_SITUATIONS.length} press situations, ${Object.keys(INBOX_TOPICS).length} letter topics. Lint problems: ${bad}`);
console.log(`${seasons} seasons: ${questions} questions (${(questions / seasons).toFixed(1)}/season), letters ${(perSeasonMail / seasons).toFixed(1)}/season`);
console.log(`same question within a season ${pct(repeatSeason, questions)}, within 8 conferences ${pct(repeatNear, questions)}; same letter within 12 letters ${pct(letterRepeatNear, letters)}; broken slots ${broken}`);
console.log('situations:', Object.entries(sitCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / seasons).toFixed(1)}`).join(', '));
const never = PRESS_SITUATIONS.filter((s: any) => !sitCount[s.id]).map((s: any) => s.id);
console.log('never seen (live-only, knockout or rare):', never.join(', ') || '-');
if (process.env.SHOW) [...problems].slice(0, 25).forEach((x) => console.log('  !', x));
const ok = bad === 0 && broken === 0 && repeatNear / questions < 0.02 && letterRepeatNear / letters < 0.02;
console.log(ok ? '\nPASS' : '\nFAIL');
if (!ok) process.exit(1);
