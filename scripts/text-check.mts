// Run: npx tsx scripts/text-check.mts   (style lint for src/data/text/** + repetition simulation; SHOW=1 lists problems, DUMP=1 prints talks; exits 1 on failure)
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
g.document = mkEl(); g.window = g; g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; g.alert = () => {};
const SRC = new URL('../src', import.meta.url).pathname;
const { STATE } = await import(SRC + '/core/state.ts');
const { PRESS_SITUATIONS } = await import(SRC + '/data/text/press.ts');
const { INBOX_TOPICS } = await import(SRC + '/data/text/inbox.ts');
const chatText = await import(SRC + '/data/text/chat.ts');
const talkText = await import(SRC + '/data/text/talks.ts');
const { TRAINING_NOTES } = await import(SRC + '/data/text/training.ts');
const { LIVE_LINES, LIVE_PAIRS } = await import(SRC + '/data/text/live.ts');
const { CONVINCE_LINES, SQUAD_ANSWERS, RUMOUR_LINES } = await import(SRC + '/data/text/future.ts');
const newsText = await import(SRC + '/data/text/news.ts');
const tactics = await import(SRC + '/data/tactics.ts');
const chat = await import(SRC + '/engine/playerChat.ts');
const live = await import(SRC + '/engine/liveMatch.ts');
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

// Talks, chat and training: 'conditions :: text' lines
const OPP = new Set(['hasNext', 'bigNext', 'nextSoon', 'nextTomorrow']);
const addRaw = (id: string, raw: string[], oppNeedsFact: boolean): void => {
  for (const c of nar.lines(`lint.${id}`, raw)) {
    const conds = c.when ? nar.parseWhen(c.when) : [];
    lines.push({ id: c.id, text: c.item });
    if (oppNeedsFact && c.item.includes('{lawan}') && !conds.some((x: any) => OPP.has(x.fact) && !x.negate)) { console.log(`LINT ${c.id}: {lawan} without hasNext`); process.exitCode = 1; }
  }
};
const walk = (id: string, o: any, opp: boolean): void => { if (Array.isArray(o)) addRaw(id, o, opp); else for (const [k, v] of Object.entries(o)) walk(`${id}.${k}`, v, opp); };
walk('coach', chatText.COACH_LINES, true); walk('reply', chatText.PLAYER_REPLIES, true); walk('shared', chatText.SHARED_REPLIES, true);
walk('talk', talkText.TALK_LINES, false); walk('react', talkText.TALK_REACTIONS, false); walk('private', talkText.PRIVATE_REACTIONS, false);
addRaw('training', TRAINING_NOTES, true); walk('future', CONVINCE_LINES, false); walk('squad', SQUAD_ANSWERS, false); walk('rumour', RUMOUR_LINES, false);
walk('live', LIVE_LINES, false); walk('pair', LIVE_PAIRS, false); walk('news', newsText.NEWS, false); walk('fans', newsText.FAN_VOICES, false); walk('fansq', newsText.FAN_ON_QUOTES, false);
for (const l of lines) if (l.id.startsWith('lint.news.') && l.text.split(' | ').length !== 2) { console.log(`LINT ${l.id}: needs "judul | isi"`); process.exitCode = 1; }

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
for (const l of lines) { if (l.id.endsWith('.title') || l.id.startsWith('lint.pair.') || l.id.startsWith('lint.live.')) continue; if (dup.has(l.text)) { bad++; console.log(`LINT duplicate: ${l.id} = ${dup.get(l.text)}`); } dup.set(l.text, l.id); }

// Every topic, tone and personality needs a line that works with no special facts
for (const [trait, groups] of Object.entries<any>(chatText.PLAYER_REPLIES))
  for (const [topic, group] of Object.entries<string>((await import(SRC + '/data/chatLines.ts')).TOPIC_GROUP))
    for (const outcome of ['POSITIVE', 'NEUTRAL', 'NEGATIVE']) for (const starter of [true, false]) for (const tone of ['CALM', 'HARSH']) {
      const n = nar.lines(`rp.${trait}.${group}.${outcome}`, groups[group][outcome]).filter((c: any) => nar.matchScore(c.when, { topic, group, trait, starter, bench: !starter, tone, lossStreak: 1 }) >= 0).length;
      if (n < 1) { bad++; console.log(`LINT no reply: ${trait} ${topic} ${outcome} ${starter ? 'starter' : 'bench'} ${tone}`); }
    }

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
  for (let guard = 0; guard < 140 && !STATE.playoffs && STATE.screen === 'SEASON'; guard++) {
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

// --- 3. Chat, team talks and training over seasons played by hand --------------------
const TOPICS = Object.keys(chatText.COACH_LINES), TONES = ['CALM', 'FIRM', 'HARSH'];
const stat: Record<string, { n: number; rep: number }> = {};
const history: Record<string, string[]> = {};
const note = (kind: string, text: string, gap: number, who = ''): void => {
  const st = (stat[kind] ??= { n: 0, rep: 0 }); st.n++;
  if (!text || /[{}]|undefined|null|::/.test(text)) { broken++; problems.add(`${kind}: "${text}"`); }
  const h = (history[kind + who] ??= []);
  if (h.slice(-gap).includes(text)) { st.rep++; problems.add(`${kind} repeat: ${text}`); }
  h.push(text);
};
for (let seed = 0; seed < 12; seed++) {
  season.startCareerS18(clubs[seed % clubs.length]); STATE.screen = 'SEASON';
  for (const k of Object.keys(history)) delete history[k];
  let k = seed;
  for (let guard = 0; guard < 140 && !STATE.playoffs && STATE.screen === 'SEASON'; guard++) {
    // two or three talks a week, spread over players, topics and tones
    if (STATE.calDay % 3 === 0) {
      const idx = k % STATE.roster.filter(Boolean).length; const topic = TOPICS[(k * 5 + seed) % TOPICS.length] as any; const tone = TONES[(k * 2 + (k >> 2)) % 3] as any;
      const preview = chat.getDefaultManagerLine(STATE.roster[idx], topic, tone);
      const r = chat.sendPlayerChat(idx, topic, tone, ''); k++;
      if (r) { const log = chat.getPlayerChat(STATE.roster[idx].id); const said = log[log.length - 2].text; if (said !== preview) { broken++; problems.add('preview differs from what was sent'); } note('chat coach', said, 10); note('chat reply', r.reply, 15);
        if (process.env.DUMP) console.log(`[${STATE.roster[idx].personality} ${topic} ${tone} ${r.outcome}]\n  C: ${said}\n  P: ${r.reply}`); }
    }
    const um = cal.getUserMatchOnDay(STATE.calDay);
    if (um) {
      const keep = STATE.screen;
      live.startMatchExperience({ context: 'REGULAR', label: '', bestOf: 3, uTeam: STATE.teams.find((t: any) => t.isUser), opp: um.opp, isA: true, onFinish: 'REGULAR' } as any);
      for (const t of Object.values<string>(STATE.match.talkLines)) note('talk options', t, 10);
      live.deliverPreTalk(tactics.PRE_TALKS[(k + seed) % 5].id); live.deliverIndivTalk(k % 5, ['ENC', 'CHAL', 'RELAX'][k % 3], false);
      const rs = STATE.match.preTalkReactions.map((r: any) => r.moodTxt).filter(Boolean);
      if (new Set(rs).size !== rs.length) { broken++; problems.add('two players react identically'); }
      rs.forEach((t: string) => note('reactions', t, 12));
      STATE.match = null; STATE.screen = keep;
      season.quickSimMatchToday(true);
    } else { const d = STATE.calDay; season.advanceDay(true); const l = STATE.dayLog[d]; if (l?.note) { note('training notes', l.note, 12); if (process.env.DUMP) console.log(`  (day ${d} ${l.sess}) ${l.note}`); } }
  }
}
// --- 4. Live commentary, news and fans over seasons played live -----------------------
STATE.autoPause = false;
let games = 0, sameGame = 0, feedLines = 0;
for (let seed = 0; seed < 5; seed++) {
  season.startCareerS18(clubs[seed]); STATE.screen = 'SEASON'; STATE.autoPause = false;
  for (const k of Object.keys(history)) delete history[k];
  const newsSeen = new Set<any>(); let voiceRef: any = null;
  for (let guard = 0; guard < 900 && !STATE.playoffs; guard++) {
    if (STATE.screen === 'MATCH') {
      const m = STATE.match;
      if (m.phase === 'PREMATCH') live.quickDraftAndStartLive();
      else if (m.phase === 'LIVE') {
        for (let i = 0; i < 20; i++) live.tickLiveGame();
        if (m.phase === 'LIVE') live.triggerShout(tactics.SHOUTS[(guard + seed) % 5].id);
        const L = m.live; live.liveSkipToEnd(); games++;
        const texts = L.feed.map((e: any) => e.text).reverse(); feedLines += texts.length;
        sameGame += texts.length - new Set(texts).size;
        if (texts.length !== new Set(texts).size) problems.add('same game: ' + texts.find((t: string, i: number) => texts.indexOf(t) !== i));
        texts.forEach((t: string) => note('commentary', t, 40));
        if (process.env.DUMP && games % 9 === 1) { console.log(`\n=== ${m.uTeam.short} vs ${m.opp.short} game ${m.gameNum}`); [...L.feed].reverse().forEach((e: any) => console.log(`  ${live.fmtClock(e.sec)} ${e.team} ${e.text}  {${(e.chips ?? []).join(' | ')}}`)); }
      } else if (m.phase === 'INTERMISSION') live.proceedToNextGameAuto(); else live.finishMatchSeries();
      continue;
    }
    const md = media.ensureMedia();
    for (const h of [...md.headlines].reverse()) if (!newsSeen.has(h)) { newsSeen.add(h); note('news', h.textId, 12); if (!h.deckId) { broken++; problems.add('news without deck'); } if (process.env.DUMP) console.log(`NEWS d${h.day} [${h.outlet}] ${h.textId} | ${h.deckId}`); }
    if (md.voices && md.voices !== voiceRef) { voiceRef = md.voices; for (const v of md.voices.items) { note('fans', v.text, 12); if (process.env.DUMP) console.log(`   FAN ${v.name}: ${v.text}`); } }
    const p = md.press; if (p && !p.done) for (const q of [...p.questions]) media.answerPress(q.id, q.answers[(guard + seed) % q.answers.length].id);
    const um = cal.getUserMatchOnDay(STATE.calDay); if (um) season.advanceDay(false); else season.advanceDay(true);
  }
}
const pct = (a: number, b: number) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
console.log(`\n${lines.length} texts, ${PRESS_SITUATIONS.length} press situations, ${Object.keys(INBOX_TOPICS).length} letter topics. Lint problems: ${bad}`);
console.log(`${seasons} seasons: ${questions} questions (${(questions / seasons).toFixed(1)}/season), letters ${(perSeasonMail / seasons).toFixed(1)}/season`);
console.log(`same question within a season ${pct(repeatSeason, questions)}, within 8 conferences ${pct(repeatNear, questions)}; same letter within 12 letters ${pct(letterRepeatNear, letters)}; broken slots ${broken}`);
for (const [k, v] of Object.entries(stat)) console.log(`${k}: ${v.n} shown, repeated soon ${pct(v.rep, v.n)}`);
console.log(`live: ${games} games, ${(feedLines / games).toFixed(1)} lines/game, same line twice in one game ${pct(sameGame, feedLines)}`);
console.log('situations:', Object.entries(sitCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / seasons).toFixed(1)}`).join(', '));
const never = PRESS_SITUATIONS.filter((s: any) => !sitCount[s.id]).map((s: any) => s.id);
console.log('never seen (live-only, knockout or rare):', never.join(', ') || '-');
if (process.env.SHOW) [...problems].slice(0, 25).forEach((x) => console.log('  !', x));
const ok = bad === 0 && broken === 0 && repeatNear / questions < 0.02 && letterRepeatNear / letters < 0.02 && Object.values(stat).every((v) => v.rep / v.n < 0.05) && sameGame / feedLines < 0.01 && !process.exitCode;
console.log(ok ? '\nPASS' : '\nFAIL');
if (!ok) process.exit(1);
