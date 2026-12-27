import type { AdvertFocus, ClubStaffState, FacilityType, StaffAdvert, StaffMember, StaffOffer, StaffRole } from '../types';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { KEY_ATTRS } from '../data/staff/attributes';
import { REAL_S18_STAFF, realStaffId } from '../data/staff/realStaff';
import { abilityAs, canWorkAs, type StaffInfo } from '../data/staff/staffDatabase';
import { headCoachIds } from './coachCarousel';
import { aiTransferFee } from './aiBudget';
import { getLoreFacilitiesRating } from './clubInfoEngine';
import { ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { careerLetters, hasRetired, lastSeason, staffInfo, staffPool } from './staffCareer';
import { bidFor, bidsTick, UPSET_LOSS } from './staffBids';

/**
 * Backroom staff & facilities of the user's club.
 *
 * Every effect is centred on an "average" club (staff ability 10, facility level 3), so
 * hiring and building are investments, not free buffs. The other clubs have staff of their own,
 * who can be hired away; their assistant coach counts for the growth of their players by the same
 * rule as ours. Everything else about them rests on coach reputation and static facilities
 * (see development.ts / aiClubs.ts).
 */

export const STAFF_ROLES: StaffRole[] = ['ASSISTANT', 'ANALYST', 'SCOUT', 'PHYSIO', 'PSYCH'];
export const STAFF_MAX: Record<StaffRole, number> = { ASSISTANT: 1, ANALYST: 1, SCOUT: 2, PHYSIO: 1, PSYCH: 1 };
export const FACILITIES: FacilityType[] = ['TRAINING', 'RECOVERY', 'ANALYTICS'];
export const FACILITY_UPGRADE_DAYS = 21;
const FACILITY_UPKEEP_PER_LEVEL_JT = 15; // per season

export function staffRoleLabel(role: StaffRole): string {
  switch (role) {
    case 'ASSISTANT':
      return L('Asisten Pelatih', 'Assistant Coach');
    case 'ANALYST':
      return L('Analis Performa', 'Performance Analyst');
    case 'SCOUT':
      return L('Scout', 'Scout');
    case 'PHYSIO':
      return L('Fisioterapis', 'Physio');
    default:
      return L('Psikolog Tim', 'Team Psychologist');
  }
}

export function facilityLabel(f: FacilityType): string {
  if (f === 'TRAINING') return L('Fasilitas Latihan & Gaming House', 'Training Facility & Gaming House');
  if (f === 'RECOVERY') return L('Pusat Pemulihan & Kebugaran', 'Recovery & Fitness Center');
  return L('Lab Analitik & Video', 'Analytics & Video Lab');
}

/** Monthly wage (Jt) a staff member of this ability asks for. */
export function staffWageJt(ability: number): number {
  return Math.round(1.5 + 0.06 * ability * ability);
}

/** Best ability that still agrees to join: club prestige + manager reputation. */
export function staffAbilityCap(): number {
  const fin = ensureClubFinances();
  const rep = STATE.managerCareer?.reputation ?? 50;
  return Math.round(clamp(8 + fin.prestige / 10 + (rep - 50) / 10, 9, 20));
}

function toMember(x: StaffInfo, role: StaffRole): StaffMember {
  const ability = abilityAs(x, role);
  const [a, b] = KEY_ATTRS[role];
  return { id: x.id, name: x.name, role, ability, skills: [x.attrs[a], x.attrs[b]], wageJt: staffWageJt(ability), joinedSeason: STATE.seasonNum || 18 };
}

const employed = (st: ClubStaffState): StaffMember[] => Object.values(st.league ?? {}).flat();

/** People of a post who work nowhere and do not stand on the market either. */
function free(st: ClubStaffState, role: StaffRole): StaffInfo[] {
  const taken = new Set([...[...st.members, ...st.candidates, ...employed(st)].map((x) => x.id), ...unavailable()]);
  const all = staffPool().filter((x) => canWorkAs(x, role) && !taken.has(x.id));
  // Those who do this work come first; head coaches and others only help out when nearly nobody is left
  const own = all.filter((x) => x.role === role);
  return own.length >= 12 ? own : all;
}

/** Head coaches of an MPL or MDL club, and the few who still play. */
function unavailable(): Set<string> {
  const out = headCoachIds();
  STILL_PLAYING.forEach((name) => {
    if (STATE.worldPlayers.some((p) => p.baseName === name)) out.add(realStaffId(name));
  });
  return out;
}
/** On the staff list and in the player database: he is one person, so he works only once he has stopped playing. */
const STILL_PLAYING = ['Watt', 'Yecs', 'Daiki'];

const draw = (st: ClubStaffState): (() => number) => {
  st.draws = (st.draws ?? 0) + 1;
  return hashSeed(`STAFFMKT_${STATE.seed || 'X'}_${st.orgId}_${st.draws}`);
};

/** People who were there before us, and staff from older saves, have between one and three seasons left. */
function giveContracts(st: ClubStaffState): void {
  st.members.forEach((m) => (m.until ??= staffSeason() + Math.floor(hashSeed(`STAFFYEARS_${m.id}_${STATE.seed || 'X'}`)() * 3)));
}

/** Club staff state for the user's current club (created on first use / after a club change). */
export function ensureClubStaff(): ClubStaffState {
  const org = STATE.config.franchiseId || 'EVOS';
  if (STATE.clubStaff && STATE.clubStaff.orgId === org) {
    // Older saves have a list of unnamed skills that changed once a season
    if (STATE.clubStaff.candidates.some((c) => c.daysLeft === undefined)) refreshStaffCandidates(true);
    giveContracts(STATE.clubStaff);
    staffTheLeague(STATE.clubStaff);
    retireInvented(STATE.clubStaff);
    return STATE.clubStaff;
  }
  // A manager who changes clubs leaves his staff behind and finds the staff of the new club
  const before = STATE.clubStaff;
  const league = before?.league;
  if (before && league) league[before.orgId] = before.members.map((m) => ({ ...m, clubId: before.orgId, talk: undefined, coldDays: undefined, upsetDays: undefined, heldBack: undefined }));
  const found = league?.[org]?.map((m) => ({ ...m, clubId: undefined, talk: undefined, coldDays: undefined }));
  if (league) delete league[org];
  const club = getS18ClubProfile(org);
  const lore = getLoreFacilitiesRating(org);
  STATE.clubStaff = {
    orgId: org,
    members: found ?? firstStaff(org, new Set([...unavailable(), ...promised(org)]), 0),
    candidates: before && league ? before.candidates.map((c) => ({ ...c, applied: undefined, talk: undefined, coldDays: undefined })) : [],
    candidatesSeason: 0,
    facilities: { TRAINING: lore, RECOVERY: clamp(lore - (club.tier === 1 ? 0 : 1), 1, 5), ANALYTICS: clamp(lore - 1, 1, 5) },
    upgrade: null,
    draws: before?.draws,
    league
  };
  giveContracts(STATE.clubStaff);
  staffTheLeague(STATE.clubStaff);
  refreshStaffCandidates();
  return STATE.clubStaff;
}

/** What a post is worth at a club of this standing. */
const tierLevel = (org: string): number => {
  const { tier } = getS18ClubProfile(org);
  return tier === 1 ? 12 : tier === 2 ? 10 : 8;
};
/** The best a club can hold: the same scale as our own pull, without a manager's reputation. */
export const clubPull = (org: string): number => Math.round(clamp(8 + getS18ClubProfile(org).prestige / 10, 9, 20));

/** The staff a club starts with. `stars`: how many posts are held by the best the club can attract. */
function firstStaff(org: string, taken: Set<string>, stars: number): StaffMember[] {
  const { tier } = getS18ClubProfile(org);
  const rng = hashSeed(`STAFF_${org}_${STATE.seed || 'X'}`);
  // In Season 18 the real people sit in their real chairs
  const s18 = staffSeason() === 18 ? (REAL_S18_STAFF[org] ?? {}) : {};
  const real: Partial<Record<StaffRole, string>> = { ASSISTANT: s18.ASSISTANT && realStaffId(s18.ASSISTANT), ANALYST: s18.ANALYST && realStaffId(s18.ANALYST) };
  const best = new Set<StaffRole>();
  while (best.size < stars) best.add(STAFF_ROLES[Math.floor(rng() * STAFF_ROLES.length)]);
  const members: StaffMember[] = [];
  STAFF_ROLES.forEach((role) => {
    const n = role === 'SCOUT' ? (tier === 3 ? 1 : 2) : 1;
    for (let i = 0; i < n; i++) {
      const goal = best.has(role) && !i ? clubPull(org) : tierLevel(org) + Math.round((rng() - 0.5) * 4);
      const fits = staffPool().filter((x) => canWorkAs(x, role) && !taken.has(x.id))
        .map((x) => toMember(x, role))
        .sort((a, b) => Math.abs(a.ability - goal) - Math.abs(b.ability - goal));
      const known = real[role] && !taken.has(real[role]!) && !hasRetired(real[role]!) ? staffInfo(real[role]!) : undefined;
      const pick = known ? toMember(known, role) : fits[Math.floor(rng() * Math.min(3, fits.length))];
      taken.add(pick.id);
      members.push(pick);
    }
  });
  return members;
}

/** Saves from before the real list: the invented assistants and analysts leave the market and the other clubs. Ours stay. */
/** Everybody without a club who is not looking for work: with the candidates, all the people we can approach. */
export function idleStaff(role?: StaffRole): StaffMember[] {
  const st = ensureClubStaff();
  return (role ? [role] : STAFF_ROLES).flatMap((r) => free(st, r).filter((x) => x.role === r && lastSeason(x.id) === undefined).map((x) => ({ ...toMember(x, r), idle: true })));
}

function retireInvented(st: ClubStaffState): void {
  const old = (m: StaffMember): boolean => /^SF_(ASSISTANT|ANALYST)_/.test(m.id);
  // Older saves also list head coaches as assistants and analysts, where they are weak
  const gone = (m: StaffMember): boolean => old(m) || (!m.applied && !m.talk && staffInfo(m.id)?.role === 'HEAD');
  if (st.candidates.some(gone)) {
    st.candidates = st.candidates.filter((m) => !gone(m));
    fillMarket(st);
  }
  Object.entries(st.league ?? {}).forEach(([org, list]) => {
    if (!list.some(old)) return;
    st.league![org] = list.map((m) => {
      if (!old(m)) return m;
      const real = REAL_S18_STAFF[org]?.[m.role as 'ASSISTANT' | 'ANALYST'];
      const pool = free(st, m.role).filter((x) => !promised(org).includes(x.id));
      const named = real ? pool.find((x) => x.id === realStaffId(real)) : undefined;
      const next = toMember(named ?? pool.sort((a, b) => Math.abs(abilityAs(a, m.role) - m.ability) - Math.abs(abilityAs(b, m.role) - m.ability))[0], m.role);
      st.league![org] = [...st.league![org], next];
      return { ...next, clubId: org, until: m.until };
    });
  });
}

/** Every other club gets its own staff once, also in older saves. */
function staffTheLeague(st: ClubStaffState): void {
  if (st.league) return;
  const taken = new Set([...[...st.members, ...st.candidates].map((x) => x.id), ...unavailable()]);
  st.league = {};
  S18_CLUBS.filter((c) => c.orgId !== st.orgId).forEach(({ orgId }) => {
    const others = new Set([...taken, ...promised(orgId)]);
    st.league![orgId] = firstStaff(orgId, others, 1).map((m) => ({ ...m, clubId: orgId, until: staffSeason() + Math.floor(hashSeed(`STAFFYEARS_${m.id}_${STATE.seed || 'X'}`)() * 3) }));
    st.league![orgId].forEach((m) => taken.add(m.id));
  });
}

/** People whose real chair is at another club: nobody else takes them when the staffs are first put together. */
function promised(org: string): string[] {
  if (staffSeason() !== 18) return [];
  return Object.entries(REAL_S18_STAFF).flatMap(([o, x]) => (o === org ? [] : Object.values(x).map(realStaffId)));
}

/** How many people of a post look for work: more once the season is over and contracts end. */
const marketSize = (): number => (STATE.offSeason ? 8 : 6);

/** Fills the market up to its size. At least half of a post can always be persuaded. */
function fillMarket(st: ClubStaffState): void {
  const cap = staffAbilityCap();
  STAFF_ROLES.forEach((role) => {
    const here = (): StaffMember[] => st.candidates.filter((c) => c.role === role && !c.applied && !c.idle);
    while (here().length < marketSize()) {
      const rng = draw(st);
      const pool = free(st, role);
      const reach = pool.filter((x) => abilityAs(x, role) <= cap);
      const list = reach.length && here().filter((c) => c.ability <= cap).length < marketSize() / 2 ? reach : pool;
      if (!list.length) break;
      st.candidates.push({ ...toMember(list[Math.floor(rng() * list.length)], role), daysLeft: 10 + Math.floor(rng() * 29) });
    }
  });
}

export function refreshStaffCandidates(force = false): void {
  const st = STATE.clubStaff;
  if (!st) return;
  if (force) st.candidates = [];
  fillMarket(st);
  st.candidatesSeason = STATE.seasonNum;
}

// ===== Job adverts =====

export const ADVERT_DAYS = 10;
export const ADVERT_COST_JT = 5;
const APPLICANT_DAYS = 21;

export const advertFor = (role: StaffRole): StaffAdvert | undefined => ensureClubStaff().adverts?.find((a) => a.role === role);

export function placeAdvert(role: StaffRole, focus: AdvertFocus): { ok: boolean; reason?: string } {
  const st = ensureClubStaff();
  if (advertFor(role)) return { ok: false, reason: L('Lowongan untuk posisi ini masih terbuka.', 'This post is already advertised.') };
  if (ensureClubFinances().transferBudgetJt < ADVERT_COST_JT) return { ok: false, reason: L(`Anggaran kurang, butuh ${fmtJt(ADVERT_COST_JT)}.`, `Not enough budget, ${fmtJt(ADVERT_COST_JT)} needed.`) };
  recordFinanceEntry('EXPENSE', ADVERT_COST_JT, `Iklan lowongan: ${staffRoleLabel(role)}`, `Job advert: ${staffRoleLabel(role)}`, true);
  (st.adverts ??= []).push({ role, focus, daysLeft: ADVERT_DAYS });
  requestRender();
  return { ok: true };
}

/** Everybody who applies is ready to sign. */
function closeAdvert(st: ClubStaffState, ad: StaffAdvert): void {
  const rng = draw(st);
  const cap = staffAbilityCap();
  const pool = free(st, ad.role)
    .map((x) => toMember(x, ad.role))
    .filter((x) => x.ability <= cap)
    // Cheap means the most skill for a modest wage, not the weakest of all
    .sort((a, b) => (ad.focus === 'BEST' ? b.ability - a.ability : Math.abs(a.ability - 11) - Math.abs(b.ability - 11)))
    .slice(0, ad.focus === 'BEST' ? 6 : 9);
  const count = Math.min(pool.length, 3 + Math.floor(rng() * 3));
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    // The first on the list always applies, the others by chance
    const [x] = pool.splice(i ? Math.floor(rng() * pool.length) : 0, 1);
    st.candidates.push({ ...x, daysLeft: APPLICANT_DAYS, applied: true });
    names.push(`${x.name} ${x.ability}/20`);
  }
  if (!count) return;
  sendLetter('staff_applicants', {
    category: 'BOARD',
    key: ad.role,
    staffRole: ad.role,
    slots: { posisi: staffRoleLabel(ad.role).toLowerCase() },
    chips: names,
    titleEn: `Applicants: ${staffRoleLabel(ad.role)}`,
    bodyEn: 'Your job advert has closed. Everybody on this list is ready to join, but they will not wait forever.'
  });
}

function marketTick(st: ClubStaffState, days: number): void {
  st.candidates.forEach((c) => (c.daysLeft = (c.daysLeft ?? 14) - days));
  [...st.members, ...st.candidates, ...employed(st)].forEach((m) => (m.coldDays = Math.max(0, (m.coldDays ?? 0) - days) || undefined));
  st.candidates = st.candidates.filter((c) => c.daysLeft! > 0);
  const ads = st.adverts ?? [];
  ads.forEach((a) => (a.daysLeft -= days));
  st.adverts = ads.filter((a) => a.daysLeft > 0);
  ads.filter((a) => a.daysLeft <= 0).forEach((a) => closeAdvert(st, a));
  rivalsHire(st, days);
  fillMarket(st);
}

// ===== The staff of the other clubs =====

/** Chance per day that a club fills an empty post. */
const RIVAL_HIRES = 0.12;

/** A club without somebody in a post looks for a replacement, first among those looking for work. */
function rivalsHire(st: ClubStaffState, days: number): void {
  Object.entries(st.league ?? {}).forEach(([org, list]) => {
    STAFF_ROLES.filter((role) => !list.some((m) => m.role === role)).forEach((role) => {
      const rng = draw(st);
      if (rng() > 1 - (1 - RIVAL_HIRES) ** days) return;
      const pull = clubPull(org);
      const suits = (x: { role: StaffRole; ability: number }): boolean => x.role === role && x.ability <= pull && x.ability >= tierLevel(org) - 3;
      // Applicants answered our advert, and somebody we are talking to stays available
      const open = st.candidates.filter((c) => suits(c) && !c.applied && !c.talk).sort((a, b) => b.ability - a.ability);
      const rest = free(st, role).map((x) => toMember(x, role)).sort((a, b) => Math.abs(a.ability - tierLevel(org)) - Math.abs(b.ability - tierLevel(org)));
      const pick = open[0] ?? (rest.length ? rest[Math.floor(rng() * Math.min(4, rest.length))] : null);
      if (!pick) return;
      st.candidates = st.candidates.filter((c) => c.id !== pick.id);
      list.push({ ...pick, wageJt: staffWageJt(pick.ability), daysLeft: undefined, talk: undefined, coldDays: undefined, clubId: org, joinedSeason: STATE.seasonNum || 18, until: staffSeason() + Math.floor(rng() * 3) });
    });
  });
}

/** Contracts at the other clubs that ended with last season: most stay, some leave and their post is filled later. */
function settleRivals(st: ClubStaffState): void {
  Object.entries(st.league ?? {}).forEach(([org, list]) => {
    st.league![org] = list.filter((m) => {
      if ((m.until ?? 99) >= STATE.seasonNum) return true;
      const r = hashSeed(`STAFFSTAY_${m.id}_${STATE.seasonNum}_${STATE.seed || 'X'}`)();
      m.until = STATE.seasonNum + Math.floor(r * 40) % 3;
      return r > 0.3;
    });
  });
}

/** Assistants and analysts who may become a head coach: those of the other clubs and those without a job. Ours are left alone. */
export function headCoachHopefuls(): { id: string; clubId: string | null }[] {
  const st = ensureClubStaff();
  const at = (m: StaffMember): boolean => (m.role === 'ASSISTANT' || m.role === 'ANALYST') && Boolean(staffInfo(m.id)?.real);
  const busy = new Set([...st.members.map((m) => m.id), ...employed(st).map((m) => m.id), ...unavailable()]);
  // Somebody who answered our advert or is in talks with us stays available
  st.candidates.filter((c) => c.applied || c.talk).forEach((c) => busy.add(c.id));
  // Whoever stops after this season is not given a team any more
  return [...employed(st).filter((m) => at(m) && lastSeason(m.id) === undefined).map((m) => ({ id: m.id, clubId: m.clubId! })), ...staffPool().filter((x) => x.real && !busy.has(x.id)).map((x) => ({ id: x.id, clubId: null }))];
}
/** Assistant and analyst of a club, ours included. */
export const deputiesOf = (org: string): StaffMember[] => {
  const st = ensureClubStaff();
  return (org === st.orgId ? st.members : (st.league?.[org] ?? [])).filter((m) => m.role === 'ASSISTANT' || m.role === 'ANALYST');
};
/** Ratings follow the attributes, which grow between seasons. Wages stay as agreed. */
export function updateStaffNumbers(): void {
  const st = ensureClubStaff();
  [...st.members, ...st.candidates, ...employed(st)].forEach((m) => {
    const x = staffInfo(m.id);
    if (!x) return;
    const now = toMember(x, m.role);
    m.ability = now.ability;
    m.skills = now.skills;
    if (m.daysLeft !== undefined) m.wageJt = now.wageJt;
  });
}
export const worksAsStaff = (id: string): boolean => Boolean(STATE.clubStaff && [...STATE.clubStaff.members, ...employed(STATE.clubStaff)].some((m) => m.id === id));
/** He takes a job as head coach: his chair is empty and he is off the market. */
export function leaveStaffJob(id: string): void {
  const st = STATE.clubStaff;
  if (!st) return;
  st.candidates = st.candidates.filter((m) => m.id !== id);
  st.members = st.members.filter((m) => m.id !== id);
  Object.keys(st.league ?? {}).forEach((o) => (st.league![o] = st.league![o].filter((m) => m.id !== id)));
}

/** Everybody who works for another club, as a list. */
export const rivalStaff = (): StaffMember[] => employed(ensureClubStaff());

/** The assistant coach of another club, for the growth of its players. */
export function rivalCoachingShare(org: string, age: number): number {
  const m = ensureClubStaff().league?.[org]?.find((x) => x.role === 'ASSISTANT');
  return ((m ? (m.skills?.[age <= YOUNG_AGE ? 1 : 0] ?? m.ability) : EMPTY_POST) - 10) * 0.012;
}

/** A club lets this many people go to us in one season. */
export const POACH_LIMIT = 2;
const takenFrom = (org: string): number => {
  const p = ensureClubStaff().poached;
  return p?.season === staffSeason() ? (p.count[org] ?? 0) : 0;
};

/** What his club wants for tearing up the contract: twice as much as releasing him would cost it. Nothing once it is over. */
export const buyoutFor = (m: StaffMember): number => severanceJt(m) * 2;
export const buyoutJt = (m: StaffMember): number => (m.clubId ? buyoutFor(m) : 0);

/** Leaving a job takes more than finding one: at least a point of our pull, more if his club stands higher than ours. */
function pullOn(m: StaffMember): number {
  if (!m.clubId) return staffAbilityCap();
  const above = (getS18ClubProfile(m.clubId).prestige - ensureClubFinances().prestige) / 10;
  return staffAbilityCap() - 1 - clamp(Math.round(above), 0, 3);
}
/** Points by which he is above what we can offer without persuading. */
export const staffGap = (m: StaffMember): number => m.ability - pullOn(m);


export function staffOf(role: StaffRole): StaffMember[] {
  return ensureClubStaff().members.filter((m) => m.role === role);
}

/** Nobody in the post: the manager covers it poorly. */
export const EMPTY_POST = 6;

/** One of the two skills of a post. Of two scouts the better one counts. */
export function staffSkill(role: StaffRole, which: 0 | 1): number {
  const list = staffOf(role).map((m) => Math.max(1, (m.skills?.[which] ?? m.ability) - (m.upsetDays ? UPSET_LOSS : 0)));
  return list.length ? Math.max(...list) : EMPTY_POST;
}

export function facilityLevel(f: FacilityType): number {
  return ensureClubStaff().facilities[f];
}

// ===== Contracts and talks =====

/** The season a contract is judged against: during the transfer window that is the one to come. */
export const staffSeason = (): number => STATE.offSeason?.toSeason ?? (STATE.seasonNum || 18);

export const seasonsLeft = (m: StaffMember): number => Math.max(0, (m.until ?? staffSeason()) - staffSeason() + 1);
/** In the last season, and until the window closes after it, a contract can be renewed. */
export const canRenew = (m: StaffMember): boolean => !bidFor(m.id) && lastSeason(m.id) === undefined && seasonsLeft(m) <= 1 && m.signedIn !== staffSeason();

/** Three months' wage in the last season, two more for each season after it. */
export const severanceJt = (m: StaffMember): number => (seasonsLeft(m) ? m.wageJt * (1 + 2 * seasonsLeft(m)) : 0);

/** Signing bonus, plus the severance of the one who makes room and what his present club asks for. */
export const hireCostJt = (wageJt: number, out?: StaffMember, from?: StaffMember): number => wageJt + (out ? severanceJt(out) : 0) + (from ? buyoutJt(from) : 0);

/** How far above the pull of our club somebody may be and still listen. */
export const PERSUADE_REACH = 3;
const EXTRA_PER_POINT = 0.15;
const MAX_TRIES = 3;
const COLD_DAYS = 10;
/** Whoever is not looking for work wants more for coming. */
export const IDLE_EXTRA = 1.15;
/** Whoever was kept against his will asks for more. */
const HELD_EXTRA = 1.2;

export type StaffWish = 'WAGE' | 'SECURE' | 'FREE';
/** What matters most to him: the wage, a long contract, or a short one. */
export function staffWish(m: StaffMember): StaffWish {
  const r = hashSeed(`STAFFWISH_${m.id}`)();
  return r < 0.34 ? 'WAGE' : r < 0.68 ? 'SECURE' : 'FREE';
}
const YEAR_FACTOR: Record<StaffWish, [number, number, number]> = { WAGE: [1, 1, 1], SECURE: [1.15, 1, 0.92], FREE: [0.9, 1, 1.15] };

export type StaffMood = 'KEEN' | 'OPEN' | 'DOUBT' | 'NO';
export function staffMood(c: StaffMember): StaffMood {
  const gap = staffGap(c);
  return gap > PERSUADE_REACH ? 'NO' : gap > 0 ? 'DOUBT' : c.applied || (gap <= -4 && !c.idle) ? 'KEEN' : 'OPEN';
}

const isMember = (m: StaffMember): boolean => ensureClubStaff().members.some((x) => x.id === m.id);

function wageRange(m: StaffMember, years: number): { full: number; floor: number } {
  const wish = staffWish(m);
  const gap = clamp(staffGap(m), 0, PERSUADE_REACH);
  const full = staffWageJt(m.ability) * (1 + gap * EXTRA_PER_POINT) * YEAR_FACTOR[wish][clamp(years, 1, 3) - 1] * (m.applied ? 0.95 : m.idle ? IDLE_EXTRA : 1) * (m.heldBack ? HELD_EXTRA : 1);
  const r = hashSeed(`STAFFFLOOR_${m.id}_${staffSeason()}`)();
  return { full, floor: full * (wish === 'WAGE' ? 0.93 + r * 0.05 : 0.84 + r * 0.1) };
}

/** The monthly wage he asks for right now for a contract of so many seasons. */
export function askingWageJt(m: StaffMember, years: number): number {
  const { full, floor } = wageRange(m, years);
  return Math.max(1, Math.ceil(full - (full - floor) * (m.talk?.eased ?? 0) - 0.01));
}

export const triesLeft = (m: StaffMember): number => MAX_TRIES - (m.talk?.tries ?? 0);

/** Why there is nothing to talk about with this person, or null. */
export function talkProblem(m: StaffMember): string | null {
  if (m.clubId) {
    const club = getS18ClubProfile(m.clubId).name;
    if (takenFrom(m.clubId) >= POACH_LIMIT) return L(`${club} sudah kehilangan ${POACH_LIMIT} staf ke klub kita musim ini dan menutup pintu.`, `${club} already lost ${POACH_LIMIT} people to us this season and will not talk.`);
    if (staffMood(m) === 'NO') return L(`Betah di ${club}. Klub kita belum cukup besar untuk membuatnya pindah.`, `Settled at ${club}. Our club is not big enough to tempt anybody away from there.`);
  } else if (!isMember(m) && staffMood(m) === 'NO') return L('Menolak bergabung. Klub kita masih terlalu kecil untuknya, berapa pun gajinya.', 'Declines. Our club is still too small, whatever the wage.');
  if (m.coldDays) return L(`Tidak mau berunding lagi. Coba ${m.coldDays} hari lagi.`, `No more talks for now. Try again in ${m.coldDays} days.`);
  return null;
}

export type OfferAnswer = { status: 'YES' | 'COUNTER' | 'WALK' } | { status: 'BLOCKED'; reason: string };

/** Puts an offer to a candidate, or to one of our own people whose contract ends. A yes is carried out at once. */
export function offerStaff(id: string, offer: StaffOffer, replaceId?: string): OfferAnswer {
  const st = ensureClubStaff();
  const own = st.members.find((x) => x.id === id);
  const listed = own ?? st.candidates.find((x) => x.id === id) ?? employed(st).find((x) => x.id === id);
  const idle = listed ? undefined : idleStaff().find((x) => x.id === id);
  const m = listed ?? idle;
  const blocked = (reason: string): OfferAnswer => ({ status: 'BLOCKED', reason });
  if (!m) return blocked(L('Dia sudah menerima pekerjaan lain.', 'Already took another job.'));
  const wageJt = Math.round(offer.wageJt);
  const years = clamp(Math.round(offer.years), 1, 3);
  const closed = talkProblem(m);
  if (closed) return blocked(closed);
  if (own && !canRenew(own)) return blocked(L('Kontraknya belum perlu dibicarakan.', 'The contract does not need talks yet.'));
  const out = !own && replaceId ? st.members.find((x) => x.id === replaceId && x.role === m.role) : undefined;
  if (!own) {
    if (!out && staffOf(m.role).length >= STAFF_MAX[m.role]) return blocked(L('Posisi ini penuh. Pilih siapa yang digantikan.', 'This post is full. Choose who makes room.'));
    const cost = hireCostJt(wageJt, out, m);
    if (ensureClubFinances().transferBudgetJt < cost) return blocked(L(`Anggaran kurang, butuh ${fmtJt(cost)}.`, `Not enough budget, ${fmtJt(cost)} needed.`));
  }
  // He remembers the talks from now on
  if (idle) st.candidates.push(Object.assign(idle, { daysLeft: APPLICANT_DAYS }));
  const { full, floor } = wageRange(m, years);
  // What he names himself he also takes, whatever the rounding does
  if (wageJt < floor && wageJt < askingWageJt(m, years)) {
    const talk = m.talk ?? { tries: 0, eased: 0 };
    // Far too little costs more patience and brings him no closer
    const insult = wageJt < full * 0.7;
    m.talk = { tries: talk.tries + (insult ? 2 : 1), eased: insult ? talk.eased : Math.min(1, talk.eased + 0.4) };
    if (m.talk.tries < MAX_TRIES) return { status: 'COUNTER' };
    m.talk = undefined;
    m.coldDays = COLD_DAYS;
    return { status: 'WALK' };
  }
  const contract = { wageJt, until: staffSeason() + years - 1, signedIn: staffSeason(), talk: undefined, coldDays: undefined, upsetDays: undefined, heldBack: undefined };
  if (own) {
    // A renewal in the last season starts when the old contract ends
    Object.assign(own, contract, { until: Math.max(own.until ?? 0, staffSeason() - 1) + years });
  } else {
    if (out) letGo(st, out);
    if (m.clubId) leaveClub(st, m);
    st.candidates = st.candidates.filter((x) => x.id !== m.id);
    st.members.push({ ...m, ...contract, clubId: undefined, daysLeft: undefined, applied: undefined, idle: undefined, joinedSeason: STATE.seasonNum || 18 });
    recordFinanceEntry('EXPENSE', wageJt, `Bonus tanda tangan staf: ${m.name}`, `Staff signing bonus: ${m.name}`, true);
  }
  requestRender();
  return { status: 'YES' };
}

/** His old club is paid and has a post to fill. */
function leaveClub(st: ClubStaffState, m: StaffMember): void {
  const org = m.clubId!;
  const fee = buyoutJt(m);
  if (fee) recordFinanceEntry('EXPENSE', fee, `Tebusan staf untuk ${getS18ClubProfile(org).name}: ${m.name}`, `Staff compensation to ${getS18ClubProfile(org).name}: ${m.name}`, true);
  aiTransferFee(null, org, fee);
  st.league![org] = st.league![org].filter((x) => x.id !== m.id);
  if (st.poached?.season !== staffSeason()) st.poached = { season: staffSeason(), count: {} };
  st.poached.count[org] = (st.poached.count[org] ?? 0) + 1;
}

/** Whoever leaves looks for work again, so a mistake can be put right for a price. */
function letGo(st: ClubStaffState, m: StaffMember): void {
  const cost = severanceJt(m);
  st.members = st.members.filter((x) => x.id !== m.id);
  st.candidates.push({ ...m, wageJt: staffWageJt(m.ability), daysLeft: 21, until: undefined, talk: undefined, coldDays: undefined, upsetDays: undefined, heldBack: undefined });
  if (cost) recordFinanceEntry('EXPENSE', cost, `Kompensasi pemutusan staf: ${m.name}`, `Staff severance: ${m.name}`, true);
}

export function releaseStaff(memberId: string): void {
  const st = ensureClubStaff();
  const m = st.members.find((x) => x.id === memberId);
  if (!m) return;
  letGo(st, m);
  requestRender();
}

/** The new season begins: contracts nobody dealt with run on for a year, unless he has outgrown the club or was kept against his will. */
function settleContracts(st: ClubStaffState): void {
  const over = st.members.filter((m) => (m.until ?? 99) < STATE.seasonNum);
  if (!over.length) return;
  const gone = over.filter((m) => lastSeason(m.id) === undefined && (m.ability > staffAbilityCap() || m.heldBack));
  const stayed = over.filter((m) => !gone.includes(m));
  stayed.forEach((m) => {
    m.talk = undefined;
    m.wageJt = askingWageJt(m, 1);
    m.until = STATE.seasonNum;
  });
  st.members = st.members.filter((m) => !gone.includes(m));
  st.ended = { stayed: stayed.map((m) => m.name), gone: gone.map((m) => m.name) };
}

function contractLetters(st: ClubStaffState): void {
  const os = STATE.offSeason;
  const over = st.members.filter((m) => seasonsLeft(m) === 0 && lastSeason(m.id) === undefined);
  if (os && os.day === 2 && over.length)
    sendLetter('staff_contracts', {
      category: 'BOARD',
      staffContracts: true,
      chips: over.map((m) => `${m.name}, ${staffRoleLabel(m.role).toLowerCase()}`),
      titleEn: 'Staff Contracts Are Ending',
      bodyEn: 'These contracts ended with the season. They keep working until the window closes.'
    });
  if (!st.ended) return;
  const { stayed, gone } = st.ended;
  st.ended = undefined;
  sendLetter('staff_contracts_done', {
    category: 'BOARD',
    staffContracts: true,
    facts: { gone: gone.length > 0 },
    chips: [...gone.map((n) => `Pergi: ${n}`), ...stayed.map((n) => `Bertahan: ${n}`)],
    titleEn: gone.length ? 'Some Staff Have Left' : 'Staff Contracts Extended by a Season',
    bodyEn: 'Contracts you did not discuss were extended by one season at the wage they asked for, unless somebody preferred to go.'
  });
}

/** Runs `read` as if `c` already worked here in the place of `out`, to show what would change. */
export function withStaff<T>(c: StaffMember, out: StaffMember | undefined, read: () => T): T {
  const st = ensureClubStaff();
  const before = st.members;
  st.members = [...before.filter((m) => m.id !== out?.id), c];
  try {
    return read();
  } finally {
    st.members = before;
  }
}

export function facilityUpgradeCostJt(f: FacilityType): number {
  return 250 * facilityLevel(f);
}

export function startFacilityUpgrade(f: FacilityType): { ok: boolean; reason?: string } {
  const st = ensureClubStaff();
  if (st.upgrade) return { ok: false, reason: L('Masih ada pembangunan berjalan.', 'Another upgrade is in progress.') };
  if (st.facilities[f] >= 5) return { ok: false, reason: L('Sudah level maksimum.', 'Already at max level.') };
  const cost = facilityUpgradeCostJt(f);
  const fin = ensureClubFinances();
  if (fin.transferBudgetJt < cost) return { ok: false, reason: L(`Anggaran kurang (butuh ${fmtJt(cost)}).`, `Not enough budget (needs ${fmtJt(cost)}).`) };
  recordFinanceEntry(
    'EXPENSE',
    cost,
    `Upgrade ${facilityLabel(f)} → Lv ${st.facilities[f] + 1}`,
    `Upgrade ${facilityLabel(f)} → Lv ${st.facilities[f] + 1}`,
    true
  );
  st.upgrade = { facility: f, daysLeft: FACILITY_UPGRADE_DAYS };
  requestRender();
  return { ok: true };
}

/** Every day, in the season and in the transfer window: the staff market moves and builders build. */
export function staffDailyTick(days = 1): void {
  const st = STATE.clubStaff;
  if (!st) return;
  marketTick(ensureClubStaff(), days);
  bidsTick(st, days);
  careerLetters();
  contractLetters(st);
  if (!st.upgrade) return;
  st.upgrade.daysLeft -= days;
  if (st.upgrade.daysLeft <= 0) {
    const f = st.upgrade.facility;
    st.facilities[f] = Math.min(5, st.facilities[f] + 1);
    st.upgrade = null;
    sendLetter('facility_done', {
      category: 'BOARD',
      key: f,
      slots: { fasilitas: facilityLabel(f) },
      chips: [`Level ${st.facilities[f]}`],
      titleEn: `${facilityLabel(f)} upgraded to Level ${st.facilities[f]}!`,
      bodyEn: 'Construction finished. Its effect applies immediately to training, recovery and analysis.'
    });
  }
}

/** Season wages + facility upkeep (replaces the old flat staff/gaming-house upkeep). */
export function seasonStaffAndFacilityCostJt(): { staffJt: number; facilityJt: number } {
  const st = ensureClubStaff();
  const staffJt = st.members.reduce((a, m) => a + m.wageJt, 0) * 6;
  const facilityJt = FACILITIES.reduce((a, f) => a + st.facilities[f], 0) * FACILITY_UPKEEP_PER_LEVEL_JT;
  return { staffJt, facilityJt };
}

// ---------------------------------------------------------------------------
// Effects (centred on ability 10 / level 3)
// ---------------------------------------------------------------------------

/** Up to this age somebody counts as a young player for the assistant coach. */
export const YOUNG_AGE = 20;

/** Share the assistant coach adds to the growth of a player of this age. */
export function staffCoachingShare(age: number): number {
  return (staffSkill('ASSISTANT', age <= YOUNG_AGE ? 1 : 0) - 10) * 0.012;
}

/** Scout slots: one per hired scout + the manager's own. */
export function staffScoutSlots(): number {
  return 1 + staffOf('SCOUT').length;
}

/** Scouting speed: of one scout by his skill, or of the department (the best one, a second helps a little). The analyst and the lab speed it up. */
export function staffScoutingRate(kind: 'PLAYER' | 'POOL', skill?: number): number {
  const helper = skill === undefined && staffOf('SCOUT').length > 1 ? 0.05 : 0;
  return clamp((0.6 + ((skill ?? staffSkill('SCOUT', kind === 'PLAYER' ? 0 : 1)) / 20) * 0.8 + helper) * (1 + (facilityLevel('ANALYTICS') - 3) * 0.08 + (staffSkill('ANALYST', 1) - 10) * 0.01), 0.5, 1.7);
}

/** Opponent preparation added to the match scouting level (never negative). */
export function staffMatchPrepBonus(): number {
  return Math.max(0, Math.round((staffSkill('ANALYST', 0) - 10) * 1.5 + (facilityLevel('ANALYTICS') - 3) * 5));
}

/** Extra stamina recovered per night. */
export function staffRecoveryBonus(): number {
  return (staffSkill('PHYSIO', 0) - 10) * 0.25 + (facilityLevel('RECOVERY') - 3) * 0.75;
}

/** Burnout risk multiplier. */
export function staffBurnoutRiskMult(): number {
  return clamp(1 - (staffSkill('PHYSIO', 1) - 10) * 0.03 - (facilityLevel('RECOVERY') - 3) * 0.05, 0.6, 1.3);
}

/** Below this morale a player is down and needs lifting. */
export const LOW_MORALE = 60;

/** Shift of the morale baseline; somebody who is down also depends on how well the psychologist lifts players. */
export function staffMoraleBaseShift(morale = 100): number {
  return (staffSkill('PSYCH', 0) - 10) * 0.6 + (morale < LOW_MORALE ? (staffSkill('PSYCH', 1) - 10) * 1.2 : 0);
}

/** Season start: refresh the staff market and note anything that changed. */
export function startSeasonStaff(): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  settleContracts(ensureClubStaff());
  settleRivals(ensureClubStaff());
  refreshStaffCandidates();
}
