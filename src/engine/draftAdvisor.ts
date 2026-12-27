import type { ActiveMatchState, DraftPickSlot, HeroDef, HeroDraftState, Role, TacticalStyle } from '../types';
import { L } from '../core/i18n';
import { hashSeed } from '../core/rng';
import { STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroById, HEROES } from '../data/heroes';
import { ROLES } from '../data/rosters';
import {
  assignBestRoleForHero,
  buildDraftSequence,
  calcPairCounterSwing,
  ensureSeasonalPatch,
  evaluateHeroDraft,
  getCurrentDraftStep,
  getOpenRoles,
  getOppDraftPlayers,
  getUsedHeroIds,
  getUserDraftPlayers,
  knownOppPlayers,
  scoreHeroForBan,
  scoreHeroForPick,
  unfamiliarPts,
  type DraftPlayerInfo
} from './heroDraft';
import { EMPTY_POST, staffOf, staffSkill } from './staff';
import { staffInfo } from './staffCareer';

/**
 * What the assistant coach and the analyst say at every ban and pick.
 *
 * They play the rest of the draft to its end in their heads: for every hero worth a thought, both clubs
 * go on choosing several times, and the line-ups that come out are valued by the rules of the game itself.
 * So an answer already counts what the opponent may still ban, take or counter.
 *
 * The assistant looks at our side (plan, lanes, hero pools, synergy), the analyst at theirs (favourites,
 * counters, what they will do next). Both only know the opponent as far as he has been scouted, and both
 * misjudge a hero now and then, less so the better they are.
 */

export type ReasonKind = 'META' | 'POOL' | 'COUNTER' | 'SYNERGY' | 'PLAN' | 'NEED' | 'DENY' | 'RISK';

export interface DraftReason {
  kind: ReasonKind;
  good: boolean;
  text: string;
}

export interface DraftTip {
  heroId: string;
  /** Lane and player he is meant for; for a ban the lane of the opponent. */
  role: Role;
  player: string;
  reasons: DraftReason[];
  /** Who puts this hero first. */
  by: ('ASSISTANT' | 'ANALYST')[];
}

export interface DraftAdvice {
  action: 'BAN' | 'PICK';
  phase: 1 | 2;
  /** One sentence each: what this step is for, and what to expect from them. */
  assistant: { name: string; text: string };
  analyst: { name: string; text: string };
  tips: DraftTip[];
  /** Heroes they are likely to take or ban next, most likely first. */
  expected: { action: 'BAN' | 'PICK'; heroes: string[] } | null;
  /** What our line-up still needs. */
  needs: { text: string; done: boolean }[];
  /** A style that suits the heroes better than the chosen one. */
  style: { id: TacticalStyle; gain: number } | null;
}

interface Board {
  stepIdx: number;
  firstPickSide: 'U' | 'O';
  used: Set<string>;
  userPicks: DraftPickSlot[];
  oppPicks: DraftPickSlot[];
}

interface Knowledge {
  m: ActiveMatchState;
  users: DraftPlayerInfo[];
  opps: DraftPlayerInfo[];
  target: string | null;
}

/** Heroes looked at closely, and how often each draft is played to its end. */
const CLOSE_LOOK = 12;
const PLAYOUTS = 5;

/** The analyst knows their style only when the opponent has been prepared well. */
const styleOf = (m: ActiveMatchState): TacticalStyle => (m.scoutLevel >= 50 ? m.enemyPlan.stance : 'BALANCED');

function put(b: Board, side: 'U' | 'O', action: 'BAN' | 'PICK', hero: HeroDef, k: Knowledge): void {
  b.used.add(hero.id);
  if (action === 'PICK') {
    const mine = side === 'U' ? b.userPicks : b.oppPicks;
    mine.push({ heroId: hero.id, ...assignBestRoleForHero(hero, mine, side === 'U' ? k.users : k.opps) });
  }
  b.stepIdx++;
}

function rate(hero: HeroDef, b: Board, side: 'U' | 'O', action: 'BAN' | 'PICK', k: Knowledge): number {
  const patch = ensureSeasonalPatch();
  const [mine, theirs] = side === 'U' ? [b.userPicks, b.oppPicks] : [b.oppPicks, b.userPicks];
  const [me, them] = side === 'U' ? [k.users, k.opps] : [k.opps, k.users];
  return action === 'BAN' ? scoreHeroForBan(hero, theirs, them, patch, side === 'U' ? k.target : null) : scoreHeroForPick(hero, mine, theirs, me, side === 'U' ? STATE.stance : styleOf(k.m), patch);
}

/** Heroes by how much a side wants them now. */
function wanted(b: Board, side: 'U' | 'O', action: 'BAN' | 'PICK', k: Knowledge): { hero: HeroDef; score: number }[] {
  return HEROES.filter((h) => !b.used.has(h.id))
    .map((hero) => ({ hero, score: rate(hero, b, side, action, k) }))
    .sort((x, y) => y.score - x.score);
}

const copy = (b: Board): Board => ({ ...b, used: new Set(b.used), userPicks: b.userPicks.map((p) => ({ ...p })), oppPicks: b.oppPicks.map((p) => ({ ...p })) });

/** Both clubs go on choosing by themselves; the value is what the finished draft is worth to us. */
function playOut(start: Board, k: Knowledge, seed: string): number {
  const b = copy(start);
  const rng = hashSeed(seed);
  const seq = buildDraftSequence(b.firstPickSide);
  while (b.stepIdx < seq.length) {
    const step = seq[b.stepIdx];
    let best: HeroDef | null = null;
    let top = -Infinity;
    for (const h of HEROES) {
      if (b.used.has(h.id)) continue;
      const v = rate(h, b, step.side, step.action, k) + (rng() - 0.5) * 3;
      if (v > top) {
        top = v;
        best = h;
      }
    }
    put(b, step.side, step.action, best!, k);
  }
  return evaluateHeroDraft(k.m, b, { opp: k.opps, oppStance: styleOf(k.m) }).advantage;
}

/** Points by which somebody misjudges a hero: nearly none for the best, two or three for a poor one. */
const blur = (skill: number): number => (20 - skill) * 0.2;

function skillOf(who: 'ASSISTANT' | 'ANALYST'): number {
  if (who === 'ANALYST') return (staffSkill('ANALYST', 0) + staffSkill('ANALYST', 1)) / 2;
  const a = staffOf('ASSISTANT').map((x) => {
    const attrs = staffInfo(x.id)?.attrs;
    return attrs ? (attrs.drafting + attrs.tactical) / 2 : x.ability;
  });
  return a.length ? Math.max(...a) : EMPTY_POST;
}

const nameOf = (id: string): string => getHeroById(id)?.name ?? id;
const listed = (names: string[]): string => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} ${L('dan', 'and')} ${names[names.length - 1]}`);
const beats = (a: HeroDef, b: HeroDef): boolean => calcPairCounterSwing(a, b).swing >= 3.5;
const pairsUp = (a: HeroDef, b: HeroDef): boolean => a.synergizesWith.includes(b.id) || b.synergizesWith.includes(a.id);
const STYLE_FIT: Partial<Record<TacticalStyle, (h: HeroDef) => boolean>> = {
  AGGRO: (h) => h.archetype === 'AGGRO' || h.powerCurve.early >= 86,
  SCALE: (h) => h.archetype === 'SCALE' || h.powerCurve.late >= 90,
  OBJ: (h) => h.archetype === 'OBJ' || (h.isFrontline && h.ccScore >= 3)
};
export const STYLE_NAME: Record<TacticalStyle, [string, string]> = {
  AGGRO: ['Agresif sejak awal', 'Early aggression'],
  OBJ: ['Kejar objektif', 'Objectives'],
  SCALE: ['Kuat di akhir', 'Late game'],
  BALANCED: ['Seimbang', 'Balanced']
};

// ===== Why =====

function pickReasons(h: HeroDef, role: Role, b: Board, k: Knowledge, expected: HeroDef[]): DraftReason[] {
  const patch = ensureSeasonalPatch();
  const out: DraftReason[] = [];
  const add = (kind: ReasonKind, good: boolean, text: string): void => void out.push({ kind, good, text });
  const mine = b.userPicks.map((p) => getHeroById(p.heroId)!);
  const theirs = b.oppPicks.map((p) => getHeroById(p.heroId)!);
  const player = k.users.find((x) => x.role === role)!;

  const wins = theirs.filter((e) => beats(h, e)).map((e) => e.name);
  if (wins.length) add('COUNTER', true, L(`Counter ${listed(wins)}`, `Counters ${listed(wins)}`));
  const combos = mine.filter((a) => pairsUp(h, a)).map((a) => a.name);
  if (combos.length) add('SYNERGY', true, L(`Kombo dengan ${listed(combos)}`, `Combines with ${listed(combos)}`));
  if (player.sigIds.includes(h.id)) add('POOL', true, L(`Hero andalan ${player.name}`, `${player.name}'s favourite`));
  const rival = k.opps.find((o) => o.sigIds.includes(h.id) && getOpenRoles(b.oppPicks).includes(o.role));
  if (rival) add('DENY', true, L(`Direbut dari ${rival.name}, ini hero andalannya`, `Taken from ${rival.name}, whose favourite it is`));
  const tier = getEffectiveMetaTier(h, patch);
  if (tier === 'S' || patch.buffedIds.includes(h.id)) add('META', true, patch.buffedIds.includes(h.id) ? L(`Tier ${tier}, baru diperkuat patch ini`, `Tier ${tier}, just buffed`) : L('Tier S di patch ini', 'Tier S in this patch'));
  if (mine.length >= 1) {
    if (h.isFrontline && !mine.some((x) => x.isFrontline)) add('NEED', true, L('Mengisi frontline yang masih kosong', 'Gives us a front line'));
    const magic = mine.some((x) => x.damageType === 'MAGIC' || x.damageType === 'HYBRID');
    if (!magic && mine.length >= 2 && (h.damageType === 'MAGIC' || h.damageType === 'HYBRID')) add('NEED', true, L('Menambah damage magic', 'Adds magic damage'));
    if (h.ccScore >= 4 && mine.reduce((a, x) => a + x.ccScore, 0) < 9) add('NEED', true, L('Menambah crowd control', 'Adds crowd control'));
  }
  if (STYLE_FIT[STATE.stance]?.(h)) add('PLAN', true, L(`Cocok dengan rencana ${STYLE_NAME[STATE.stance][0]}`, `Fits the plan: ${STYLE_NAME[STATE.stance][1]}`));
  const later = expected.filter((e) => beats(h, e)).map((e) => e.name).slice(0, 2);
  if (later.length) add('COUNTER', true, L(`Siap menghadapi ${listed(later)}, yang mungkin mereka ambil`, `Ready for ${listed(later)}, which they may take`));

  const loses = theirs.filter((e) => beats(e, h)).map((e) => e.name);
  if (loses.length) add('RISK', false, L(`Lemah melawan ${listed(loses)}`, `Weak against ${listed(loses)}`));
  const threat = expected.filter((e) => beats(e, h)).map((e) => e.name).slice(0, 2);
  if (threat.length) add('RISK', false, L(`Bisa di-counter ${listed(threat)}`, `Can be countered by ${listed(threat)}`));
  if (!player.sigIds.includes(h.id) && unfamiliarPts(player.heroPool) >= 0.5) add('POOL', false, L(`${player.name} belum terbiasa memakainya`, `${player.name} is not used to it`));
  return out;
}

function banReasons(h: HeroDef, b: Board, k: Knowledge): DraftReason[] {
  const patch = ensureSeasonalPatch();
  const out: DraftReason[] = [];
  const add = (kind: ReasonKind, text: string): void => void out.push({ kind, good: true, text });
  const open = getOpenRoles(b.oppPicks);
  if (k.target === h.id) add('DENY', L('Hero terbaik mereka di game lalu', 'Their best hero last game'));
  const owner = k.opps.find((o) => open.includes(o.role) && o.sigIds.includes(h.id));
  if (owner) add('DENY', L(`Hero andalan ${owner.name}`, `${owner.name}'s favourite`));
  const hurt = b.userPicks.map((p) => getHeroById(p.heroId)!).filter((x) => beats(h, x)).map((x) => x.name);
  if (hurt.length) add('COUNTER', L(`Counter untuk ${listed(hurt)}`, `Counters our ${listed(hurt)}`));
  const combos = b.oppPicks.map((p) => getHeroById(p.heroId)!).filter((x) => pairsUp(h, x)).map((x) => x.name);
  if (combos.length) add('SYNERGY', L(`Kombo dengan ${listed(combos)} milik mereka`, `Combines with their ${listed(combos)}`));
  if (!b.userPicks.length) {
    const ours = k.users.flatMap((u) => u.sigIds.map((id) => getHeroById(id)!)).filter((x) => x && !b.used.has(x.id) && beats(h, x)).map((x) => x.name);
    if (ours.length) add('COUNTER', L(`Counter hero andalan kita: ${listed(ours.slice(0, 2))}`, `Counters our favourites: ${listed(ours.slice(0, 2))}`));
  }
  const tier = getEffectiveMetaTier(h, patch);
  if (tier === 'S') add('META', patch.buffedIds.includes(h.id) ? L('Tier S, baru diperkuat patch ini', 'Tier S, just buffed') : L('Tier S di patch ini', 'Tier S in this patch'));
  return out;
}

// ===== What the step is for =====

function assistantLine(action: 'BAN' | 'PICK', phase: 1 | 2, b: Board, k: Knowledge): string {
  const open = getOpenRoles(b.userPicks);
  const plan = L(STYLE_NAME[STATE.stance][0], STYLE_NAME[STATE.stance][1]);
  const lanes = listed(open);
  if (action === 'BAN') {
    return phase === 1
      ? L(`Rencana kita ${plan}. Tutup dulu hero yang paling merusak rencana itu.`, `Our plan is ${plan}. First close what hurts it most.`)
      : L(`Kita masih butuh hero ${lanes}. Ban hero yang bisa menekan susunan kita.`, `We still need ${lanes}. Ban what can pressure our line-up.`);
  }
  if (!b.userPicks.length) return L(`Rencana kita ${plan}. Ambil hero kuat yang tidak mudah di-counter.`, `Our plan is ${plan}. Take a strong hero that is hard to counter.`);
  const narrow = open.map((r) => k.users.find((u) => u.role === r)!).filter((u) => unfamiliarPts(u.heroPool) >= 0.5).map((u) => u.name);
  if (open.length === 1) return L(`Tinggal ${lanes}. Lengkapi apa yang belum dimiliki susunan ini.`, `Only ${lanes} is left. Fill what this line-up still lacks.`);
  if (narrow.length) return L(`Lane yang kosong: ${lanes}. Hero pool ${listed(narrow)} sempit, jadi andalannya bernilai lebih.`, `Open lanes: ${lanes}. ${listed(narrow)} have small hero pools, so their favourites are worth more.`);
  return L(`Lane yang kosong: ${lanes}. Cari hero yang menyambung dengan pilihan sebelumnya.`, `Open lanes: ${lanes}. Look for heroes that connect with the earlier picks.`);
}

function analystLine(action: 'BAN' | 'PICK', b: Board, k: Knowledge, expected: DraftAdvice['expected']): string {
  const open = getOpenRoles(b.oppPicks);
  const short = k.m.opp.short;
  const seq = buildDraftSequence(b.firstPickSide);
  const answers = seq.slice(b.stepIdx + 1).filter((s) => s.side === 'O' && s.action === 'PICK').length;
  if (action === 'PICK' && !answers) return L(`${short} sudah selesai memilih. Ini kesempatan kita untuk counter tanpa bisa dibalas.`, `${short} have finished picking. We can counter without an answer.`);
  if (!expected?.heroes.length) return L(`Data tentang ${short} masih sedikit.`, `We know little about ${short}.`);
  const names = listed(expected.heroes.map(nameOf));
  if (expected.action === 'BAN') return L(`${short} kemungkinan akan mem-ban ${names}.`, `${short} will probably ban ${names}.`);
  return b.oppPicks.length
    ? L(`${short} masih mencari hero ${listed(open)}. Yang paling mungkin: ${names}.`, `${short} still need ${listed(open)}. Most likely: ${names}.`)
    : L(`${short} kemungkinan mengincar ${names}.`, `${short} probably want ${names}.`);
}

function needsOf(b: Board): DraftAdvice['needs'] {
  const mine = b.userPicks.map((p) => getHeroById(p.heroId)!);
  const cc = mine.reduce((a, x) => a + x.ccScore, 0);
  return [
    { text: 'Frontline', done: mine.some((x) => x.isFrontline) },
    { text: 'Physical', done: mine.some((x) => x.damageType !== 'MAGIC') },
    { text: 'Magic', done: mine.some((x) => x.damageType === 'MAGIC' || x.damageType === 'HYBRID') },
    { text: `CC ${cc}/12`, done: cc >= 12 }
  ];
}

// ===== All together =====

let cache: { key: string; advice: DraftAdvice | null } = { key: '', advice: null };

export function draftAdvice(m: ActiveMatchState, draft: HeroDraftState): DraftAdvice | null {
  const step = getCurrentDraftStep(draft);
  if (!step || draft.completed || step.side !== 'U') return null;
  const seed = `${STATE.seasonNum}:${STATE.calDay}:${m.opp.id}:${m.gameNum}`;
  const key = [seed, draft.stepIdx, STATE.stance, STATE.focusRole, L('id', 'en'), STATE.roster.slice(0, 5).map((p) => p?.id).join(), ...getUsedHeroIds(draft)].join('|');
  if (cache.key !== key) cache = { key, advice: think(m, draft, step.action, step.phase, `${seed}:${draft.stepIdx}`) };
  return cache.advice;
}

function think(m: ActiveMatchState, draft: HeroDraftState, action: 'BAN' | 'PICK', phase: 1 | 2, seed: string): DraftAdvice {
  const k: Knowledge = { m, users: getUserDraftPlayers(), opps: knownOppPlayers(m), target: draft.enemyCarryTargetBan };
  const b: Board = { stepIdx: draft.stepIdx, firstPickSide: draft.firstPickSide, used: getUsedHeroIds(draft), userPicks: draft.userPicks, oppPicks: draft.oppPicks };
  const seq = buildDraftSequence(b.firstPickSide);

  // What they do next, and which heroes they may still pick
  const next = seq.slice(b.stepIdx + 1).find((s) => s.side === 'O');
  const expected: DraftAdvice['expected'] = next ? { action: next.action, heroes: wanted(b, 'O', next.action, k).slice(0, 3).map((x) => x.hero.id) } : null;
  const picksLeft = seq.slice(b.stepIdx + 1).some((s) => s.side === 'O' && s.action === 'PICK');
  const likely = picksLeft ? wanted(b, 'O', 'PICK', k).slice(0, 6).map((x) => x.hero) : [];

  // The heroes worth a thought: what we want, and at a ban also what they want
  const open = getOpenRoles(b.userPicks);
  const short = new Set(wanted(b, 'U', action, k).slice(0, CLOSE_LOOK).map((x) => x.hero));
  if (action === 'BAN') likely.forEach((h) => short.add(h));
  else open.forEach((r) => {
    const sig = wanted(b, 'U', 'PICK', k).find((x) => x.hero.roles.includes(r) && k.users.find((u) => u.role === r)!.sigIds.includes(x.hero.id));
    if (sig) short.add(sig.hero);
  });

  const assistant = blur(skillOf('ASSISTANT'));
  const analyst = blur(skillOf('ANALYST'));
  const slip = (who: string, h: HeroDef): number => (hashSeed(`${seed}:${who}:${h.id}`)() * 2 - 1) * (who === 'A' ? assistant : analyst);
  const rated = [...short].map((h) => {
    const after = copy(b);
    put(after, 'U', action, h, k);
    // The same luck for every hero, so that only the hero makes the difference
    let v = 0;
    for (let i = 0; i < PLAYOUTS; i++) v += playOut(after, k, `${seed}:${i}`) / PLAYOUTS;
    const role = action === 'PICK' ? after.userPicks[after.userPicks.length - 1].role : getOpenRoles(b.oppPicks).find((r) => h.primaryRoles.includes(r)) ?? getOpenRoles(b.oppPicks).find((r) => h.roles.includes(r)) ?? h.primaryRoles[0];
    const reasons = action === 'PICK' ? pickReasons(h, role, b, k, likely) : banReasons(h, b, k);
    const weigh = (kinds: ReasonKind[]): number => reasons.reduce((a, r) => a + (kinds.includes(r.kind) ? (r.good ? 0.5 : -0.5) : 0), 0);
    return {
      h,
      role,
      reasons,
      a: v + weigh(['SYNERGY', 'PLAN', 'NEED', 'POOL']) + slip('A', h),
      n: v + weigh(['COUNTER', 'DENY', 'META', 'RISK']) + slip('N', h)
    };
  });
  const both = [...rated].sort((x, y) => y.a + y.n - x.a - x.n);
  const favA = [...rated].sort((x, y) => y.a - x.a)[0];
  const favN = [...rated].sort((x, y) => y.n - x.n)[0];
  // Three heroes: what they agree on most, and the favourite of each
  const chosen = [...new Set([both[0], favA, favN, both[1], both[2]])].filter(Boolean).slice(0, 3).sort((x, y) => y.a + y.n - x.a - x.n);
  const players = action === 'PICK' ? k.users : k.opps;

  const now = b.userPicks.length >= 3 ? bestStyle(m, b, k) : null;
  return {
    action,
    phase,
    assistant: { name: staffOf('ASSISTANT')[0]?.name ?? '', text: assistantLine(action, phase, b, k) },
    analyst: { name: staffOf('ANALYST')[0]?.name ?? '', text: analystLine(action, b, k, expected) },
    tips: chosen.map((x) => ({
      heroId: x.h.id,
      role: x.role,
      player: players.find((p) => p.role === x.role)?.name ?? '',
      reasons: tidy(x.reasons),
      by: [...(x === favA ? (['ASSISTANT'] as const) : []), ...(x === favN ? (['ANALYST'] as const) : [])]
    })),
    expected,
    needs: needsOf(b),
    style: now
  };
}

/** The strongest arguments first, and never without the main objection. */
function tidy(list: DraftReason[]): DraftReason[] {
  const good = list.filter((r) => r.good).slice(0, 3);
  const bad = list.filter((r) => !r.good).slice(0, 1);
  if (!good.length) good.push({ kind: 'PLAN', good: true, text: L('Hasilnya bagus saat sisa draft diperkirakan', 'Works out well when the rest of the draft is thought through') });
  return [...good, ...bad];
}

/** The style that would make the most of the heroes we have. */
function bestStyle(m: ActiveMatchState, b: Board, k: Knowledge): DraftAdvice['style'] {
  const sight = { opp: k.opps, oppStance: styleOf(m) };
  const mine = STATE.stance;
  const fit = (s: TacticalStyle): number => evaluateHeroDraft(m, copy(b), { ...sight, stance: s }).userComp.strategyAlignmentDelta;
  const now = fit(mine);
  const best = (['AGGRO', 'OBJ', 'SCALE', 'BALANCED'] as TacticalStyle[]).map((id) => ({ id, gain: +(fit(id) - now).toFixed(1) })).sort((x, y) => y.gain - x.gain)[0];
  return best.gain >= 2 ? best : null;
}

/** Share of their turns in which a rival's staff think the draft through to its end as well. */
const RIVAL_CARE = 0.5;

/** The opponent's own homework: a shorter look than our staff take, and only now and then. */
export function rivalChoice(m: ActiveMatchState, draft: HeroDraftState): string | null {
  const step = getCurrentDraftStep(draft);
  const seed = `R:${STATE.seasonNum}:${STATE.calDay}:${m.opp.id}:${m.gameNum}:${draft.stepIdx}`;
  if (!step || step.side !== 'O' || hashSeed(seed)() >= RIVAL_CARE) return null;
  const k: Knowledge = { m, users: getUserDraftPlayers(), opps: getOppDraftPlayers(m), target: null };
  const b: Board = { stepIdx: draft.stepIdx, firstPickSide: draft.firstPickSide, used: getUsedHeroIds(draft), userPicks: draft.userPicks, oppPicks: draft.oppPicks };
  return wanted(b, 'O', step.action, k)
    .slice(0, 6)
    .map(({ hero }) => {
      const after = copy(b);
      put(after, 'O', step.action, hero, k);
      return { id: hero.id, v: playOut(after, k, `${seed}:0`) + playOut(after, k, `${seed}:1`) };
    })
    .sort((x, y) => x.v - y.v)[0].id;
}

/** The hero the staff would take themselves. */
export const staffChoice = (m: ActiveMatchState, draft: HeroDraftState): string | null => draftAdvice(m, draft)?.tips[0]?.heroId ?? null;
export const poolWarning = (h: HeroDef, draft: HeroDraftState, users: DraftPlayerInfo[]): string | null => {
  const open = getOpenRoles(draft.userPicks);
  const role = ROLES.find((r) => open.includes(r) && h.primaryRoles.includes(r)) ?? ROLES.find((r) => open.includes(r) && h.flexRoles.includes(r));
  const p = users.find((u) => u.role === role);
  return p && !p.sigIds.includes(h.id) && unfamiliarPts(p.heroPool) >= 0.5 ? p.name : null;
};
