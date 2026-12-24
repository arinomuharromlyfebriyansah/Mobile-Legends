// Run: npx tsx scripts/save-check.mts
// Careers keep their own autosave, nothing leaks from one career into the next, and a match survives a reload.
// Also: activity log in both languages and wage caps above the starting wages.
const g: any = globalThis;
const mkEl = (): any => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => '' : mkEl()), apply: () => mkEl(), set: () => true });
const LS: Record<string, string> = {};
g.document = mkEl(); g.window = g; g.alert = () => {}; g.confirm = () => true;
g.localStorage = { getItem: (k: string) => LS[k] ?? null, setItem: (k: string, v: string) => { LS[k] = v; }, removeItem: (k: string) => { delete LS[k]; }, key: (i: number) => Object.keys(LS)[i] ?? null, get length() { return Object.keys(LS).length; } };
const at = (p: string): Promise<any> => import(new URL('../src', import.meta.url).pathname + p);
const { STATE, getSaveSlotsCache } = await at('/core/state.ts');
const [P, S, LM, F, T, LR] = await Promise.all(['/core/persistence.ts', '/engine/season.ts', '/engine/liveMatch.ts', '/engine/seasonFlow.ts', '/engine/todayTasks.ts', '/engine/lockerRoom.ts'].map(at));
let errors = 0;
const ok = (c: unknown, msg: string): void => { if (!c) { errors++; console.log('FAIL', msg); } };
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20));
const toMatch = (): void => { for (let i = 0; i < 90 && !F.todayUserMatch(); i++) { T.todayTasks().forEach((t: any) => T.passTask(t.id)); S.advanceDay(true); } };

// Career A plays on until it has a history
S.startCareerS18('ONIC'); const a = STATE.careerId;
for (let i = 0; i < 3; i++) { toMatch(); S.quickSimMatchToday(true); }
await P.autoSaveCareer(); const winsA = STATE.teams[0].wins + STATE.teams[0].losses;
ok(winsA === 3 && Object.keys(STATE.clubH2H).length > 0, 'career A has a history');

// The activity log follows the language; nobody starts over the wage cap
const { logText } = await at('/core/activityLog.ts'), { setLang } = await at('/core/i18n.ts'), Fin = await at('/engine/financeEngine.ts');
setLang('en'); ok(STATE.logs.length > 5 && !STATE.logs.some((l: any) => /\b(tidak|latihan|musim|juara|dimulai)\b/i.test(logText(l))), 'the log is English in English');
setLang('id'); ok(STATE.logs.some((l: any) => /latihan|musim/i.test(logText(l))), 'and Indonesian in Indonesian');
for (const c of ['BTR', 'NAVI', 'TLID', 'AE', 'ONIC', 'EVOS', 'DEWA', 'RRQ', 'GEEK']) { S.startCareerS18(c); ok(Fin.calcCurrentMonthlyWageBillJt(STATE.roster) <= STATE.finances.wageBudgetMonthlyJt, `${c} starts under its wage cap`); }
await settle(); Object.keys(LS).filter((k) => k !== `mpl_fm_save_autosave_${a}`).forEach((k) => delete LS[k]); await P.refreshSaveSlots(false);

// Career B starts clean and beside it
S.startCareerS18('RRQ'); await settle();
ok(STATE.careerId !== a, 'a new career has its own id');
for (const k of ['clubH2H', 'clubForm', 'userStanceLog', 'playerInstructions']) ok(!Object.keys(STATE[k] ?? {}).length, `${k} is empty in a new career`);
ok(!STATE.navHistory.length && !STATE.matchLog.length, 'no pages or games of the old career');
ok(STATE.worldPlayers.filter((p: any) => p.clubId === 'ONIC').every((p: any) => (STATE.scoutKnowledge[p.id] ?? 0) < 95), 'the squad of the old career is not fully known');
ok(getSaveSlotsCache().filter((m: any) => P.isAutoSlot(m.id)).length === 2, 'both careers are in the list');
ok(getSaveSlotsCache()[0].id === P.autoSlotId(), 'the latest save comes first');
await P.loadFromSlot(`autosave_${a}`);
ok(STATE.careerId === a && STATE.config.franchiseId === 'ONIC' && STATE.teams[0].wins + STATE.teams[0].losses === 3, 'career A can be continued');

// A series in the middle
toMatch(); S.openTodayMatch(); P.autoSaveMatch(); LM.quickDraftAndStartLive(); LM.liveSkipToEnd(); P.autoSaveMatch(); await settle();
const score = [STATE.match.uScore, STATE.match.oScore].join('-'), oppId = STATE.match.opp.id;
await P.loadFromSlot(P.autoSlotId());
ok(STATE.screen === 'MATCH' && [STATE.match.uScore, STATE.match.oScore].join('-') === score && score !== '0-0', `the score is kept (${score})`);
for (let i = 0; i < 5 && STATE.match.phase !== 'SERIES_END'; i++) { LM.proceedToNextGameAuto(); LM.liveSkipToEnd(); }
const opp = STATE.teams.find((t: any) => t.id === oppId), before = opp.wins + opp.losses;
LM.finishMatchSeries();
ok(STATE.teams[0].wins + STATE.teams[0].losses === 4 && opp.wins + opp.losses === before + 1, 'the result counts for both clubs');
ok(new Set(STATE.inbox.map((m: any) => m.id)).size === STATE.inbox.length, 'letters have their own ids');

// After a reload the counter starts at 1 again
const n = Number(LR.pushInboxMessage({ category: 'BOARD', from: '', titleId: '', titleEn: '', bodyId: '', bodyEn: '' }).id.split('_').pop());
STATE.inbox.unshift({ ...STATE.inbox[0], id: `MSG_${STATE.seasonNum}_${STATE.calDay}_${n + 1}` });
LR.pushInboxMessage({ category: 'BOARD', from: '', titleId: '', titleEn: '', bodyId: '', bodyEn: '' });
ok(new Set(STATE.inbox.map((m: any) => m.id)).size === STATE.inbox.length, 'a used letter id is skipped');

// Old saves: the shared autosave stays where it is, a manual slot gets a career of its own
const strip = (id: string): void => { const { rng, careerId, ...state } = STATE; LS[`mpl_fm_save_${id}`] = JSON.stringify({ id, version: 1, meta: { id }, state }); };
strip('autosave'); strip('slot_1');
await P.loadFromSlot('autosave'); ok(P.autoSlotId() === 'autosave', 'an old autosave keeps its slot');
await P.loadFromSlot('slot_1'); const own = STATE.careerId; await P.loadFromSlot('slot_1');
ok(own && STATE.careerId === own, 'an old manual save gets one lasting id');
console.log(errors ? `${errors} errors` : 'PASS');
process.exit(errors ? 1 : 0);
