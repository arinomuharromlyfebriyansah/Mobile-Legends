import type { Player, StaffAttr, StaffAttrs, StaffCareerState, StaffMember, StaffPost } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { STATE } from '../core/state';
import { ALL_ATTRS, buildAttrs, POST_WEIGHTS } from '../data/staff/attributes';
import { realStaffId } from '../data/staff/realStaff';
import { inventNewcomer, STAFF_DATABASE, staffInfo as onRecord, type StaffInfo } from '../data/staff/staffDatabase';
import { growCoaches, headCoachIds, retireHeadCoaches } from './coachCarousel';
import { sendLetter } from './inboxVoice';
import { ensureClubStaff, rivalStaff, updateStaffNumbers } from './staff';

/**
 * What the years do to everybody beside the players: head coaches, assistants, analysts, scouts, physios and
 * psychologists. The young get better, nobody gets worse, and the old may stop. Newcomers take their place, so the
 * market never runs dry. The database itself never changes; the career keeps what was added to it.
 */

/** People on the market or without any job grow at half the pace. */
const IDLE = 0.5;
/** Attribute points somebody can still gain at most, from the first year on. */
const ROOM = 26;
/** Real people on the list when a career starts; retired players of the league keep the number up. */
const REAL_COUNT = STAFF_DATABASE.filter((x) => x.real).length;

const blank = (): StaffCareerState => ({ grown: {}, last: {}, leaving: {}, retired: [], newcomers: [] });
const career = (): StaffCareerState => (STATE.staffCareer ??= blank());
const passed = (): number => Math.max(0, (STATE.seasonNum || 18) - 18);

// ===== People, with what the career added =====

const seen = new Map<string, { base: StaffInfo; grown: unknown; info: StaffInfo }>();
export const withGrowth = (id: string, attrs: StaffAttrs): StaffAttrs => {
  const g = STATE.staffCareer?.grown[id];
  if (!g) return attrs;
  const out = { ...attrs };
  (Object.keys(g) as StaffAttr[]).forEach((k) => (out[k] = clamp(out[k] + g[k]!, 1, 20)));
  return out;
};

function current(base: StaffInfo): StaffInfo {
  const grown = STATE.staffCareer?.grown[base.id];
  if (!grown) return base;
  const known = seen.get(base.id);
  if (known?.grown === grown && known.base === base) return known.info;
  const info = { ...base, attrs: withGrowth(base.id, base.attrs) };
  seen.set(base.id, { base, grown, info });
  return info;
}

export function staffInfo(id: string): StaffInfo | undefined {
  const base = onRecord(id) ?? STATE.staffCareer?.newcomers.find((x) => x.id === id);
  return base && current(base);
}

export const hasRetired = (id: string): boolean => Boolean(STATE.staffCareer?.retired.includes(id));
/** Everybody who may be offered or hired in this career. */
export function staffPool(): StaffInfo[] {
  const c = STATE.staffCareer;
  if (!c) return STAFF_DATABASE;
  const gone = new Set(c.retired);
  return [...STAFF_DATABASE, ...c.newcomers].filter((x) => !gone.has(x.id)).map(current);
}

/** His last season, once he has said that he will stop. */
export const lastSeason = (id: string): number | undefined => STATE.staffCareer?.leaving[id];
/** What he gained when the last season ended. */
export const lastGrowth = (id: string): Partial<StaffAttrs> => STATE.staffCareer?.last[id] ?? {};

// ===== How far along he is =====

/** Years in the trade in Season 18. Real people have no known age, so their career counts. */
function startYears(id: string): number {
  const ex = /^c_ret_.*_s(\d+)$/.exec(id);
  // The head coaches the league began with had all been around for a while
  return ex ? 19 - Number(ex[1]) : (staffInfo(id)?.years ?? 6);
}
const ageNow = (x: StaffInfo | undefined): number | null => (x && !x.real && x.age !== null ? x.age + passed() : null);

/** How fast somebody at this point still learns, 1 to 0. */
function pace(id: string, at = passed()): number {
  const x = staffInfo(id);
  if (x && !x.real && x.age !== null) {
    const age = x.age + at;
    return age < 27 ? 1 : age < 32 ? 0.7 : age < 37 ? 0.35 : 0;
  }
  const years = startYears(id) + at;
  return years <= 3 ? 1 : years <= 5 ? 0.6 : years <= 8 ? 0.3 : 0;
}

/** Few have the talent to become much better than they are. */
function room(id: string): number {
  const joined = STATE.staffCareer?.newcomers.some((x) => x.id === id) || id.startsWith('c_ret_');
  const talent = hashSeed(`STAFFTALENT_${id}_${STATE.seed || 'X'}`)();
  const all = Math.round((joined ? 1 : pace(id, 0)) * talent * talent * ROOM);
  return Math.max(0, all - Object.values(STATE.staffCareer?.grown[id] ?? {}).reduce((a, b) => a + (b ?? 0), 0));
}

export type StaffStage = 'FAST' | 'SLOW' | 'DONE' | 'LAST';
export function staffStage(id: string): StaffStage {
  if (lastSeason(id) !== undefined) return 'LAST';
  const p = pace(id);
  return !p || !room(id) ? 'DONE' : p >= 0.6 ? 'FAST' : 'SLOW';
}

/** Chance that he stops, once a season. */
export function retireChance(id: string): number {
  const age = ageNow(staffInfo(id));
  if (age !== null) return age < 53 ? 0 : Math.min(0.5, 0.08 + (age - 53) * 0.04);
  const years = startYears(id) + passed();
  return years < 14 ? 0 : Math.min(0.35, 0.05 + (years - 14) * 0.025);
}

// ===== Once a season, when the window opens =====

function learn(id: string, post: StaffPost, working: boolean): void {
  const c = career();
  const left = room(id);
  const speed = pace(id) * (working ? 1 : IDLE);
  if (!left || !speed) return;
  const rng = hashSeed(`STAFFGROW_${id}_${STATE.seasonNum}_${STATE.seed || 'X'}`);
  const points = Math.min(left, Math.floor((1 + rng() * 5) * speed + rng() * 0.6));
  if (!points) return;
  const attrs = staffInfo(id)?.attrs;
  const grown = { ...c.grown[id] };
  const gain: Partial<StaffAttrs> = {};
  // He learns what his work asks of him, and a little of everything around it
  const weight = (k: StaffAttr): number => (attrs && attrs[k] + (gain[k] ?? 0) >= 20 ? 0 : (POST_WEIGHTS[post][k] ?? (k === 'recovery' || k === 'prevention' ? 0 : 0.2)));
  for (let i = 0; i < points; i++) {
    let r = rng() * ALL_ATTRS.reduce((a, k) => a + weight(k), 0);
    const k = ALL_ATTRS.find((x) => (r -= weight(x)) < 0);
    if (!k) break;
    gain[k] = (gain[k] ?? 0) + 1;
    grown[k] = (grown[k] ?? 0) + 1;
  }
  c.grown[id] = grown;
  c.last[id] = gain;
}

/** `players`: those who stopped playing and did not become a head coach at once. */
export function runStaffTurnover(players: Player[]): void {
  const st = ensureClubStaff();
  const c = career();
  const season = STATE.seasonNum;
  const ours = (): StaffMember[] => STATE.clubStaff!.members;
  const before = new Map(ours().map((m) => [m.id, m.ability]));
  const heads = headCoachIds();
  const work = new Map<string, StaffPost>([...[...ours(), ...rivalStaff()].map((m): [string, StaffPost] => [m.id, m.role]), ...[...heads].map((id): [string, StaffPost] => [id, 'HEAD'])]);
  const stop = new Set<string>();
  Object.entries(c.leaving).forEach(([id, last]) => {
    if (last >= season) return;
    stop.add(id);
    delete c.leaving[id];
  });
  const everybody = [...new Set([...staffPool().map((x) => x.id), ...STATE.coachesPool.filter((x) => !x.isUser).map((x) => x.id), ...work.keys()])].filter((id) => !stop.has(id) && !hasRetired(id));
  c.last = {};
  growCoaches(() => everybody.forEach((id) => learn(id, work.get(id) ?? staffInfo(id)?.role ?? 'HEAD', work.has(id))));
  everybody.forEach((id) => {
    const p = retireChance(id);
    if (!p || c.leaving[id] !== undefined || hashSeed(`STAFFSTOP_${id}_${season}_${STATE.seed || 'X'}`)() >= p) return;
    // Whoever has a job finishes the season to come; the others simply stop looking
    if (work.has(id)) c.leaving[id] = season;
    else stop.add(id);
  });
  c.retired.push(...stop);
  const gone = ours().filter((m) => stop.has(m.id)).map((m) => m.name);
  st.members = st.members.filter((m) => !stop.has(m.id));
  st.candidates = st.candidates.filter((m) => !stop.has(m.id));
  Object.keys(st.league ?? {}).forEach((o) => (st.league![o] = st.league![o].filter((m) => !stop.has(m.id))));
  welcome(players);
  retireHeadCoaches([...stop].filter((id) => heads.has(id)));
  updateStaffNumbers();
  c.news = {
    gone,
    last: ours().filter((m) => c.leaving[m.id] === season).map((m) => m.name),
    better: ours().filter((m) => c.last[m.id]).map((m) => ({ id: m.id, name: m.name, from: before.get(m.id) ?? m.ability, to: m.ability }))
  };
}

/** Newcomers for those who stopped: retired players behind the bench, graduates for the invented trades. */
function welcome(players: Player[]): void {
  const c = career();
  const season = STATE.seasonNum;
  const pool = staffPool();
  const want = Math.max(2, REAL_COUNT - pool.filter((x) => x.real).length);
  players
    .filter((p) => !onRecord(realStaffId(p.baseName)) && !STATE.coachesPool.some((x) => x.name === `Coach ${p.baseName}`) && !pool.some((x) => x.name === p.baseName))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, want)
    .forEach((p) => {
      const id = `RP_${p.canon}`;
      if (c.newcomers.some((x) => x.id === id)) return;
      const rng = hashSeed(`STAFFNEW_${id}`);
      const role = rng() < 0.5 ? 'ASSISTANT' : 'ANALYST';
      const level = clamp(7 + (p.rating - 76) / 4 + rng() * 2, 6, 12);
      const club = p.orgName.replace(/ \(S\d+\)$/, '');
      c.newcomers.push({
        id,
        name: p.baseName,
        role,
        posts: [role],
        nat: p.nationality ?? 'ID',
        age: null,
        years: 18 - season + 1,
        attrs: buildAttrs(id, level, [role]),
        trait: ['Mantan pemain', 'Former player'],
        story: [`Pensiun sebagai pemain sebelum Season ${season}, terakhir di ${club}`, `Retired as a player before Season ${season}, last at ${club}`],
        real: true
      });
    });
  (['SCOUT', 'PHYSIO', 'PSYCH'] as const).forEach((role) => {
    const full = STAFF_DATABASE.filter((x) => x.role === role).length;
    for (let i = pool.filter((x) => x.role === role).length; i < full; i++) c.newcomers.push(inventNewcomer(role, season, i, new Set([...pool, ...c.newcomers].map((x) => x.name))));
  });
}

/** Our own staff's news, told on the first day after it happened. */
export function careerLetters(): void {
  const c = STATE.staffCareer;
  if (!c?.news) return;
  const { gone, last, better } = c.news;
  c.news = undefined;
  if (!gone.length && !last.length && !better.length) return;
  sendLetter('staff_years', {
    category: 'BOARD',
    staffPage: true,
    facts: { gone: gone.length > 0, last: last.length > 0, better: better.length > 0 },
    chips: [...gone.map((n) => `Pensiun: ${n}`), ...last.map((n) => `Musim terakhir: ${n}`), ...better.map((b) => (b.to > b.from ? `${b.name} ${b.from} → ${b.to}` : `${b.name} berkembang`))],
    titleEn: gone.length ? 'Farewell to One of Our Staff' : last.length ? 'One Last Season' : 'Our Staff Are Getting Better',
    bodyEn: [gone.length && 'Somebody on the staff has retired and the post is open.', last.length && 'Somebody will stop after the season to come, so there is time to look for a successor.', better.length && 'The younger people on the staff learned something last season.'].filter(Boolean).join(' ')
  });
}
