import { isInvented, traitText } from './playerAbout';
import type { AttrKey, Player, PlayerAttributes, Role, ScoutAssignment, ScoutBrief, ScoutPool, ScoutReport, StaffMember, Team } from '../types';
import { sendLetter } from './inboxVoice';
import { getLang, L } from '../core/i18n';
import { clamp } from '../core/rng';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { calcRoleOvr } from './ovr';
import { getProfessionalism, professionalismHint } from './development';
import { EMPTY_POST, staffOf, staffScoutingRate, staffScoutSlots } from './staff';
import { today } from './payments';

/**
 * Scouting & fog of war.
 *
 * The user only knows players partially: every player has a knowledge level (0–100).
 * Own players are always 100. Others start from fame (MPL stars are well known, MDL kids
 * and newgens barely) and grow by watching the league, playing against them, and scout
 * assignments. Below 95 the UI shows ranges instead of numbers. What is known from
 * watching the league always contains the true value, but its centre is biased per player, so shortlists can mislead.
 * Once a scout has written about somebody, his skill decides how narrow the range can get and how far off it may be:
 * a poor scout is sometimes simply wrong (ScoutReport). AI clubs are part of the world and see everything.
 */

const KEYS: AttrKey[] = ['mechanics', 'macro', 'teamfight', 'heroPool', 'clutch', 'consistency'];
const EXACT_AT = 95;
/** Scouting never makes a player of another club an open book. */
const SCOUTED_MAX = 94;
/** Watched to the end. */
const REPORT_AT = 90;
const WIDTH = { ovr: 14, pa: 20, attr: 18 };
const PLAYER_RATE = 6; // progress per day on one player
/** A search: games watched a day, and what one of them tells about a player. */
const VISITS = 3;
const VISIT_GAIN = 7;

function store(): Record<string, number> {
  if (!STATE.scoutKnowledge || typeof STATE.scoutKnowledge !== 'object') STATE.scoutKnowledge = {};
  return STATE.scoutKnowledge;
}

function assignments(): ScoutAssignment[] {
  if (!Array.isArray(STATE.scoutAssignments)) STATE.scoutAssignments = [];
  return STATE.scoutAssignments;
}

/** Own first-team and own academy players are fully known. */
export function isOwnPlayer(p: Player): boolean {
  if (STATE.roster.some((x) => x && x.id === p.id)) return true;
  const academy = MDL_CLUBS.find((m) => m.parentOrgId === STATE.config.franchiseId)?.id;
  return Boolean(academy && p.clubId === academy && p.tier === 'MDL');
}

function trueOvr(p: Player): number {
  return p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
}

/** What the scene "knows" about a player without any scouting. */
function fameKnowledge(p: Player): number {
  if (p.isNewgen) return 5;
  if (p.tier === 'MPL') return clamp(50 + (p.rating - 78) * 2, 45, 80);
  if (p.tier === 'IMPORT') return clamp(30 + (p.rating - 80) * 2, 20, 60);
  // Amateurs nobody has heard of
  if (p.tier === 'LFT') return isInvented(p) ? 12 : 35;
  return 15; // MDL & academies
}

export function scoutKnowledge(p: Player): number {
  if (STATE.config.gameType !== 'CAREER_S18' || isOwnPlayer(p)) return 100;
  return Math.max(fameKnowledge(p), store()[p.id] ?? 0);
}

export function addKnowledge(playerId: string, amount: number): void {
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  const cur = scoutKnowledge(p);
  if (cur < SCOUTED_MAX) store()[playerId] = +clamp(cur + amount, 0, SCOUTED_MAX).toFixed(1);
}

/** What everybody can see: counts for the report's base as well. */
function addPublic(p: Player, amount: number, max: number): void {
  const cur = scoutKnowledge(p);
  if (cur < max) store()[p.id] = +Math.min(max, cur + amount).toFixed(1);
  const r = STATE.scoutReports?.[p.id];
  if (r && r.base < max) r.base = +Math.min(max, r.base + amount).toFixed(1);
}

export const scoutReport = (id: string): ScoutReport | undefined => STATE.scoutReports?.[id];

function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export interface ScoutRange {
  est: number;
  lo: number;
  hi: number;
  exact: boolean;
}

/** How wide the range of a finished report stays, and how far its middle may be off, by the skill behind it. */
const FLOOR = 0.22;
const MISS = 0.95;
/** A report gets old: every season adds this many points of width. */
const AGEING = 2;

function range(trueVal: number, k: number, width: number, seed: string, r?: ScoutReport, skill = 0): ScoutRange {
  if (k >= EXACT_AT) return { est: trueVal, lo: Math.round(trueVal), hi: Math.round(trueVal), exact: true };
  const open = ((100 - (r ? r.base : k)) / 100) * width;
  let band = open;
  let bias = (hash01(seed) - 0.5) * 0.9 * band; // |bias| < band/2: what the league shows always contains the truth
  if (r) {
    const scale = width / WIDTH.ovr;
    const old = Math.max(0, (STATE.seasonNum || 18) - r.season) * AGEING * scale;
    const his = Math.max(((100 - k) / 100) * width, 1 + (20 - skill) * FLOOR * scale) + old;
    if (his < open) {
      band = his;
      bias = (hash01(`${seed}:${r.by}`) - 0.5) * 2 * ((20 - skill) / 20) * width * MISS * 0.5 + (hash01(seed) - 0.5) * 0.4 * band;
    }
  }
  const est = clamp(trueVal + bias, 40, 99);
  const lo = Math.max(40, Math.floor(est - band / 2));
  const hi = Math.min(99, Math.ceil(est + band / 2));
  return { est: +est.toFixed(1), lo, hi, exact: false };
}

export interface ScoutView {
  knowledge: number;
  known: boolean;
  ovr: ScoutRange;
  pa: ScoutRange;
  attrs: Record<AttrKey, ScoutRange>;
  /** Estimated attributes (centre of each range) for charts. */
  estAttrs: PlayerAttributes;
  /** Personality, ambition & professionalism hints are revealed from 60% knowledge. */
  showsPersonality: boolean;
}

export function scoutView(p: Player): ScoutView {
  const k = scoutKnowledge(p);
  const r = k >= EXACT_AT ? undefined : scoutReport(p.id);
  const [judging, talent] = r?.skills ?? [0, 0];
  const ovrTrue = trueOvr(p);
  const paTrue = Math.max(ovrTrue, p.potential ?? ovrTrue);
  const attrs = {} as Record<AttrKey, ScoutRange>;
  const estAttrs = {} as PlayerAttributes;
  KEYS.forEach((key) => {
    const v = range(p.attrs?.[key] ?? ovrTrue, k, WIDTH.attr, `${p.id}:${key}`, r, judging);
    attrs[key] = v;
    estAttrs[key] = v.est;
  });
  return {
    knowledge: Math.round(k),
    known: k >= EXACT_AT,
    ovr: range(ovrTrue, k, WIDTH.ovr, `${p.id}:ovr`, r, judging),
    pa: range(paTrue, k, WIDTH.pa, `${p.id}:pa`, r, talent),
    attrs,
    estAttrs,
    showsPersonality: k >= 60
  };
}

/** A player's descriptive trait as our staff would phrase it (no leaked "wonderkid" labels). */
export function visibleTrait(p: Player): string {
  if (isInvented(p) && scoutKnowledge(p) < 40) return L('Pemain amatir', 'Amateur');
  const t = traitText(p) || '';
  if (scoutView(p).known || !/wonderkid|generational/i.test(t)) return t;
  return L('Prospek muda', 'Young prospect');
}

/** Text for a range: "84" when exact, "81–87" otherwise. */
export function fmtScoutRange(r: ScoutRange): string {
  return r.exact ? `${Math.round(r.est)}` : `${r.lo}–${r.hi}`;
}

/** Estimated OVR / PA for sorting & filtering (never the hidden truth). */
export function estOvr(p: Player): number {
  return scoutView(p).ovr.est;
}
export function estPa(p: Player): number {
  return scoutView(p).pa.est;
}

/** Looks like a wonderkid to our staff (young + estimated PA ≥ 88), or is a known one. */
export function looksLikeWonderkid(p: Player): boolean {
  const v = scoutView(p);
  if (v.known) return Boolean(p.isWonderkid);
  return (p.age ?? 20) <= 19 && v.pa.est >= 88;
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export function getScoutAssignments(): ScoutAssignment[] {
  return assignments();
}

export function freeScoutSlots(): number {
  return staffScoutSlots() - assignments().length;
}

export function isPlayerScouted(playerId: string): boolean {
  return assignments().some((a) => a.kind === 'PLAYER' && a.playerId === playerId);
}

export interface ScoutWorker {
  /** Null is the manager: he can do one task himself, poorly. */
  id: string | null;
  name: string;
  skills: [number, number];
}
const asWorker = (m: StaffMember): ScoutWorker => ({ id: m.id, name: m.name, skills: [m.skills?.[0] ?? m.ability, m.skills?.[1] ?? m.ability] });
const manager = (): ScoutWorker => ({ id: null, name: L('Kamu sendiri', 'You'), skills: [EMPTY_POST, EMPTY_POST] });

export const scoutWorkers = (): ScoutWorker[] => [...staffOf('SCOUT').map(asWorker), manager()];
export const workerOf = (a: ScoutAssignment): ScoutWorker | undefined => scoutWorkers().find((w) => w.id === (a.by ?? null));
export const freeWorkers = (): ScoutWorker[] => scoutWorkers().filter((w) => !assignments().some((a) => a.by !== undefined && a.by === w.id));
/** Whoever is free and best at it. */
const bestFree = (kind: 'PLAYER' | 'POOL'): ScoutWorker | undefined => freeWorkers().sort((x, y) => y.skills[kind === 'PLAYER' ? 0 : 1] - x.skills[kind === 'PLAYER' ? 0 : 1])[0];

/** Whether watching him (again) would tell us more: he is not known well, or a clearly better scout is free. */
export function worthScouting(p: Player): boolean {
  if (isOwnPlayer(p) || scoutKnowledge(p) >= EXACT_AT) return false;
  const r = scoutReport(p.id);
  if (!r?.full) return true;
  return r.season < (STATE.seasonNum || 18) || (bestFree('PLAYER')?.skills[0] ?? 0) >= r.skills[0] + 3;
}

const newId = (): string => `SA_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

export function assignScoutToPlayer(playerId: string, by?: string | null): boolean {
  if (freeScoutSlots() <= 0 || isPlayerScouted(playerId)) return false;
  const p = STATE.worldPlayers.find((x) => x.id === playerId);
  const w = by === undefined ? bestFree('PLAYER') : freeWorkers().find((x) => x.id === by);
  if (!p || !w) return false;
  assignments().push({ id: newId(), kind: 'PLAYER', playerId, startedDay: STATE.calDay, by: w.id, progress: Math.min(60, scoutKnowledge(p)) });
  requestRender();
  return true;
}

export const DEFAULT_BRIEF: ScoutBrief = { pool: 'MDL', role: 'ALL', age: 'ALL', want: 'FUTURE', days: 30 };

export function assignScoutSearch(brief: ScoutBrief, by?: string | null): boolean {
  const w = by === undefined ? bestFree('POOL') : freeWorkers().find((x) => x.id === by);
  if (freeScoutSlots() <= 0 || !w) return false;
  assignments().push({ id: newId(), kind: 'POOL', startedDay: STATE.calDay, by: w.id, brief: { ...brief }, left: brief.days, seen: {} });
  requestRender();
  return true;
}
export const assignScoutToPool = (pool: ScoutPool): boolean => assignScoutSearch({ ...DEFAULT_BRIEF, pool });

export function cancelScoutAssignment(id: string): void {
  STATE.scoutAssignments = assignments().filter((a) => a.id !== id);
  requestRender();
}

export const ageFits = (age: number, range: ScoutBrief['age']): boolean => range === 'ALL' || (range === 'U19' ? age <= 19 : range === '20_23' ? age >= 20 && age <= 23 : age >= 24);

/** Everybody a search could turn up. */
export function searchField(b: ScoutBrief): Player[] {
  return STATE.worldPlayers.filter((p) => {
    if (isOwnPlayer(p) || (b.role !== 'ALL' && p.role !== b.role) || !ageFits(p.age ?? 20, b.age)) return false;
    if (b.pool === 'MDL' || b.pool === 'MPL') return p.tier === b.pool;
    if (b.pool === 'LFT') return p.tier === 'LFT' || Boolean(p.transferListed);
    return p.tier === 'IMPORT' || (p.nationality ?? 'ID') !== 'ID';
  });
}

const POOL_NAME: Record<ScoutBrief['pool'], [string, string]> = { MPL: ['MPL', 'the MPL'], MDL: ['MDL', 'the MDL'], LFT: ['pemain bebas dan dijual', 'free and listed players'], IMPORT: ['pemain asing', 'imports'] };
const AGE_NAME: Record<ScoutBrief['age'], [string, string]> = { ALL: ['', ''], U19: ['19 tahun ke bawah', 'aged 19 or less'], '20_23': ['20 sampai 23 tahun', 'aged 20 to 23'], '24P': ['24 tahun ke atas', 'aged 24 or more'] };
/** "JGL dari MDL, 19 tahun ke bawah" */
export function briefText(b: ScoutBrief, id = getLang() === 'id'): string {
  const i = id ? 0 : 1;
  const who = b.role === 'ALL' ? (id ? 'semua lane' : 'any lane') : b.role;
  return `${who} ${id ? 'dari' : 'from'} ${POOL_NAME[b.pool][i]}${b.age === 'ALL' ? '' : `, ${AGE_NAME[b.age][i]}`}`;
}

/** Keep the better of two opinions. The first contact already colours what we think of him. */
function writeReport(p: Player, w: ScoutWorker, full: boolean): void {
  const all = (STATE.scoutReports ??= {});
  const old = all[p.id];
  const season = STATE.seasonNum || 18;
  const better = !old || (full && !old.full) || (full === old.full && (old.season < season || w.skills[0] >= old.skills[0]));
  if (!better) return;
  all[p.id] = { by: w.name, skills: [...w.skills], day: today(), season, base: old?.base ?? Math.min(scoutKnowledge(p), 90), full };
}

/** What a report says about him for our team; only from estimates. */
export interface ScoutVerdict {
  grade: 'A' | 'B' | 'C' | 'D' | 'E';
  /** Our starter in his lane, if there is one. */
  rival: Player | null;
  now: number;
  later: number;
  kind: 'READY' | 'FUTURE' | 'COVER' | 'NO' | 'EMPTY';
}
export function scoutVerdict(p: Player): ScoutVerdict {
  const v = scoutView(p);
  const rival = STATE.roster[ROLES.indexOf(p.role as Role)] ?? null;
  const mine = rival ? trueOvr(rival) : 60;
  const now = v.ovr.est - mine;
  const later = v.pa.est - mine;
  const young = (p.age ?? 20) <= 21;
  const score = now + (young ? Math.max(0, later) * 0.45 : 0);
  const grade = score >= 4 ? 'A' : score >= 1 ? 'B' : score >= -2.5 ? 'C' : score >= -7 ? 'D' : 'E';
  return { grade, rival, now, later, kind: !rival ? 'EMPTY' : now >= 1 ? 'READY' : young && later >= 2 ? 'FUTURE' : now >= -3 ? 'COVER' : 'NO' };
}

function postScoutReport(p: Player): void {
  const v = scoutView(p);
  const k = scoutVerdict(p).kind;
  sendLetter('scout_report', {
    category: 'SCOUT',
    key: p.id,
    facts: { verdict: v.pa.est >= 90 ? 'STAR' : k === 'READY' || k === 'EMPTY' || v.ovr.est >= 85 ? 'READY' : k === 'FUTURE' || k === 'COVER' ? 'PROSPECT' : 'NO' },
    slots: { pemain: p.baseName },
    scoutIds: [p.id],
    chips: [
      `${p.role}, ${p.orgName}`,
      `Usia ${p.age ?? 20}`,
      `OVR ${fmtScoutRange(v.ovr)}`,
      `Potensi ${fmtScoutRange(v.pa)}`,
      `Sikap: ${professionalismHint(p)}`
    ],
    titleEn: `Scout report: ${p.baseName} (${p.role}, ${p.orgName})`,
    bodyEn: `Estimated OVR ${fmtScoutRange(v.ovr)}, potential ${fmtScoutRange(v.pa)}, age ${p.age ?? 20}. Attitude: ${professionalismHint(p)}.`
  });
}

/** The names a search has come up with so far, best first. */
export function searchFinds(a: ScoutAssignment, top = 4): Player[] {
  const b = a.brief ?? DEFAULT_BRIEF;
  return Object.entries(a.seen ?? {})
    .filter(([, n]) => n >= 2)
    .map(([id]) => STATE.worldPlayers.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p && !isOwnPlayer(p)))
    .sort((x, y) => worth(y, b) - worth(x, b))
    .slice(0, top);
}
const worth = (p: Player, b: ScoutBrief): number => (b.want === 'NOW' ? estOvr(p) + estPa(p) * 0.1 : estPa(p) - Math.max(0, (p.age ?? 20) - 19) * 0.8);

function postSearchReport(a: ScoutAssignment): void {
  const b = a.brief ?? DEFAULT_BRIEF;
  const list = searchFinds(a);
  sendLetter('scout_search', {
    category: 'SCOUT',
    key: a.id,
    facts: { found: list.length > 0 },
    slots: { cari: briefText(b, true), pemain: list[0]?.baseName ?? '' },
    scoutIds: list.map((p) => p.id),
    chips: [`${Object.keys(a.seen ?? {}).length} pemain ditonton`, `${b.days} hari`],
    titleEn: `Search finished: ${briefText(b, false)}`,
    bodyEn: list.length ? `The search is done. ${list[0].baseName} stood out; the other names are below. A full judgement needs watching each of them.` : 'The search is done, but nobody fits what you asked for. Perhaps ask for less.'
  });
}

/** Watch a player for a day; true when the report is finished. */
function watchPlayer(a: ScoutAssignment, w: ScoutWorker, p: Player, days: number): boolean {
  getProfessionalism(p);
  a.progress = (a.progress ?? scoutKnowledge(p)) + PLAYER_RATE * days * staffScoutingRate('PLAYER', w.skills[0]);
  if (!scoutReport(p.id)) writeReport(p, w, false);
  addKnowledge(p.id, Math.max(0, Math.min(SCOUTED_MAX, a.progress) - scoutKnowledge(p)));
  if (a.progress < REPORT_AT) return false;
  writeReport(p, w, true);
  postScoutReport(p);
  return true;
}

/** A day of searching: he goes back to those he likes, the better his eye the more they deserve it. */
function searchDay(a: ScoutAssignment, w: ScoutWorker, field: Player[], rng: () => number): void {
  const b = a.brief!;
  const seen = (a.seen ??= {});
  const blur = (20 - w.skills[1]) * 0.45;
  const gain = VISIT_GAIN * staffScoutingRate('POOL', w.skills[1]);
  for (let i = 0; i < VISITS && field.length; i++) {
    const pick = Array.from({ length: Math.min(field.length, 5 + Math.round(w.skills[1] / 4)) }, () => field[Math.floor(rng() * field.length)])
      .map((p) => ({ p, w: worth(p, b) + (rng() - 0.5) * 2 * blur - (seen[p.id] ?? 0) * 1.2 }))
      .reduce((x, y) => (y.w > x.w ? y : x)).p;
    seen[pick.id] = (seen[pick.id] ?? 0) + 1;
    writeReport(pick, w, false);
    if (scoutKnowledge(pick) < 75) addKnowledge(pick.id, Math.min(gain, 75 - scoutKnowledge(pick)));
  }
}

/** Advance scouting by `days` (daily in season, a week per off-season transfer day). */
export function scoutTick(days = 1): void {
  if (STATE.config.gameType !== 'CAREER_S18' || !STATE.worldPlayers.length) return;
  // Own players are fully known and stay known after they leave
  STATE.roster.forEach((p) => {
    if (p) store()[p.id] = 100;
  });
  // Watching the league: MPL players become a bit better known every day
  STATE.worldPlayers.forEach((p) => {
    if (p.tier === 'MPL' && !isOwnPlayer(p)) addPublic(p, 0.15 * days, 85);
  });
  const rng = STATE.rng;
  const done: string[] = [];
  assignments().forEach((a) => {
    // Older saves, and tasks of a scout who has left
    if (a.by === undefined || !workerOf(a)) {
      a.by = undefined;
      a.by = bestFree(a.kind)?.id;
    }
    const w = a.by === undefined ? undefined : workerOf(a);
    if (!w) {
      done.push(a.id);
      return;
    }
    if (a.kind === 'PLAYER') {
      const p = STATE.worldPlayers.find((x) => x.id === a.playerId);
      if (!p || isOwnPlayer(p) || watchPlayer(a, w, p, days)) done.push(a.id);
      return;
    }
    a.brief ??= { ...DEFAULT_BRIEF, pool: a.pool ?? 'MDL' };
    a.left ??= a.brief.days;
    const field = searchField(a.brief);
    for (let d = 0; d < Math.min(days, a.left); d++) searchDay(a, w, field, rng);
    a.left -= days;
    if (a.left <= 0) {
      postSearchReport(a);
      done.push(a.id);
    }
  });
  if (done.length) STATE.scoutAssignments = assignments().filter((a) => !done.includes(a.id));
  shortlistNews();
  if (STATE.scoutAuto) watchShortlist();
}

// ---------------------------------------------------------------------------
// Shortlist
// ---------------------------------------------------------------------------

export const isShortlisted = (id: string): boolean => Boolean(STATE.shortlist?.some((x) => x.id === id));
export const shortlisted = (): Player[] => (STATE.shortlist ?? []).map((e) => STATE.worldPlayers.find((p) => p.id === e.id)).filter((p): p is Player => Boolean(p && !isOwnPlayer(p)));
const lastSeason = (p: Player): number => p.contract?.seasonsLeft ?? 9;

export function toggleShortlist(id: string): void {
  const p = STATE.worldPlayers.find((x) => x.id === id);
  const list = (STATE.shortlist ??= []);
  STATE.shortlist = isShortlisted(id) || !p ? list.filter((x) => x.id !== id) : [...list, { id, day: today(), club: p.orgName, listed: Boolean(p.transferListed), seasonsLeft: lastSeason(p) }];
  void autoSaveCareer();
  requestRender();
}

export function toggleScoutAuto(): void {
  STATE.scoutAuto = !STATE.scoutAuto;
  if (STATE.scoutAuto) watchShortlist();
  requestRender();
}

/** Free scouts (never the manager himself) take the next name of the shortlist. */
function watchShortlist(): void {
  shortlisted()
    .filter((p) => !isPlayerScouted(p.id) && !(scoutReport(p.id)?.full && scoutReport(p.id)?.season === (STATE.seasonNum || 18)))
    .forEach((p) => {
      const w = bestFree('PLAYER');
      if (w?.id) assignScoutToPlayer(p.id, w.id);
    });
}

/** Tell the manager when something changes for a player he follows. */
function shortlistNews(): void {
  if (!STATE.shortlist?.length) return;
  STATE.shortlist = STATE.shortlist.filter((e) => {
    const p = STATE.worldPlayers.find((x) => x.id === e.id);
    // Ours now, or no longer a player
    if (!p || isOwnPlayer(p)) return false;
    const what = p.orgName !== e.club ? (p.tier === 'LFT' ? 'FREE' : 'MOVED') : p.transferListed && !e.listed ? 'LISTED' : lastSeason(p) <= 1 && e.seasonsLeft > 1 ? 'EXPIRING' : '';
    if (what)
      sendLetter('shortlist_news', {
        category: 'SCOUT',
        key: p.id,
        facts: { what },
        slots: { pemain: p.baseName, klub: p.orgName },
        scoutIds: [p.id],
        titleEn: { FREE: `${p.baseName} is without a club`, MOVED: `${p.baseName} has moved`, LISTED: `${p.baseName} is up for sale`, EXPIRING: `${p.baseName}'s contract is running out` }[what]!,
        bodyEn: { FREE: `${p.baseName} from our shortlist can be signed for free.`, MOVED: `${p.baseName} from our shortlist has joined ${p.orgName}.`, LISTED: `${p.baseName} from our shortlist is on the transfer list.`, EXPIRING: `The contract of ${p.baseName} is in its last season.` }[what]!
      });
    Object.assign(e, { club: p.orgName, listed: Boolean(p.transferListed), seasonsLeft: lastSeason(p) });
    return true;
  });
}

/** Facing a team reveals a lot about its starters. */
export function scoutMatchExposure(opp: Team): void {
  if (STATE.config.gameType !== 'CAREER_S18' || opp.isUser) return;
  getClubRosterFromWorld(STATE.worldPlayers, opp.id)
    .slice(0, 5)
    .forEach((p) => addPublic(p, 12, 90));
}

export function scoutStatusText(): string {
  const slots = staffScoutSlots();
  return L(`${assignments().length}/${slots} scout bertugas`, `${assignments().length}/${slots} scouts assigned`);
}
