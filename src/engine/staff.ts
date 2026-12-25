import type { AdvertFocus, ClubStaffState, FacilityType, StaffAdvert, StaffMember, StaffRole } from '../types';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile } from '../data/clubs';
import { STAFF_DATABASE, type StaffInfo } from '../data/staff/staffDatabase';
import { getLoreFacilitiesRating } from './clubInfoEngine';
import { ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';

/**
 * Backroom staff & facilities of the user's club.
 *
 * Every effect is centred on an "average" club (staff ability 10, facility level 3), so
 * hiring and building are investments, not free buffs. AI clubs are modelled through their
 * coach reputation and static facilities (see development.ts / aiClubs.ts).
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

const toMember = (x: StaffInfo): StaffMember => ({ id: x.id, name: x.name, role: x.role, ability: x.ability, skills: x.skills, wageJt: staffWageJt(x.ability), joinedSeason: STATE.seasonNum || 18 });

/** People of a post who neither work for us nor stand on the market already. */
function free(st: ClubStaffState, role: StaffRole): StaffInfo[] {
  const taken = new Set([...st.members, ...st.candidates].map((x) => x.id));
  return STAFF_DATABASE.filter((x) => x.role === role && !taken.has(x.id));
}

const draw = (st: ClubStaffState): (() => number) => {
  st.draws = (st.draws ?? 0) + 1;
  return hashSeed(`STAFFMKT_${STATE.seed || 'X'}_${st.orgId}_${st.draws}`);
};

/** Club staff state for the user's current club (created on first use / after a club change). */
export function ensureClubStaff(): ClubStaffState {
  const org = STATE.config.franchiseId || 'EVOS';
  if (STATE.clubStaff && STATE.clubStaff.orgId === org) {
    // Older saves have a list of unnamed skills that changed once a season
    if (STATE.clubStaff.candidates.some((c) => c.daysLeft === undefined)) refreshStaffCandidates(true);
    return STATE.clubStaff;
  }
  const club = getS18ClubProfile(org);
  const rng = hashSeed(`STAFF_${org}_${STATE.seed || 'X'}`);
  const base = club.tier === 1 ? 12 : club.tier === 2 ? 10 : 8;
  const members: StaffMember[] = [];
  STAFF_ROLES.forEach((role) => {
    const n = role === 'SCOUT' ? (club.tier === 3 ? 1 : 2) : 1;
    for (let i = 0; i < n; i++) {
      const goal = base + Math.round((rng() - 0.5) * 4);
      const taken = new Set(members.map((m) => m.id));
      const fits = STAFF_DATABASE.filter((x) => x.role === role && !taken.has(x.id)).sort((a, b) => Math.abs(a.ability - goal) - Math.abs(b.ability - goal));
      members.push(toMember(fits[Math.floor(rng() * 3)]));
    }
  });
  const lore = getLoreFacilitiesRating(org);
  STATE.clubStaff = {
    orgId: org,
    members,
    candidates: [],
    candidatesSeason: 0,
    facilities: { TRAINING: lore, RECOVERY: clamp(lore - (club.tier === 1 ? 0 : 1), 1, 5), ANALYTICS: clamp(lore - 1, 1, 5) },
    upgrade: null
  };
  refreshStaffCandidates(true);
  return STATE.clubStaff;
}

/** How many people of a post look for work: more once the season is over and contracts end. */
const marketSize = (): number => (STATE.offSeason ? 8 : 6);

/** Fills the market up to its size. At least half of a post can always be persuaded. */
function fillMarket(st: ClubStaffState): void {
  const cap = staffAbilityCap();
  STAFF_ROLES.forEach((role) => {
    const here = (): StaffMember[] => st.candidates.filter((c) => c.role === role && !c.applied);
    while (here().length < marketSize()) {
      const rng = draw(st);
      const pool = free(st, role);
      const reach = pool.filter((x) => x.ability <= cap);
      const list = reach.length && here().filter((c) => c.ability <= cap).length < marketSize() / 2 ? reach : pool;
      if (!list.length) break;
      st.candidates.push({ ...toMember(list[Math.floor(rng() * list.length)]), daysLeft: 10 + Math.floor(rng() * 29) });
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
    .filter((x) => x.ability <= cap)
    // Cheap means the most skill for a modest wage, not the weakest of all
    .sort((a, b) => (ad.focus === 'BEST' ? b.ability - a.ability : Math.abs(a.ability - 11) - Math.abs(b.ability - 11)))
    .slice(0, ad.focus === 'BEST' ? 6 : 9);
  const count = Math.min(pool.length, 3 + Math.floor(rng() * 3));
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    // The first on the list always applies, the others by chance
    const [x] = pool.splice(i ? Math.floor(rng() * pool.length) : 0, 1);
    st.candidates.push({ ...toMember(x), daysLeft: APPLICANT_DAYS, applied: true });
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
  st.candidates = st.candidates.filter((c) => c.daysLeft! > 0);
  const ads = st.adverts ?? [];
  ads.forEach((a) => (a.daysLeft -= days));
  st.adverts = ads.filter((a) => a.daysLeft > 0);
  ads.filter((a) => a.daysLeft <= 0).forEach((a) => closeAdvert(st, a));
  fillMarket(st);
}

export function staffOf(role: StaffRole): StaffMember[] {
  return ensureClubStaff().members.filter((m) => m.role === role);
}

/** Nobody in the post: the manager covers it poorly. */
const EMPTY_POST = 6;

/** One of the two skills of a post. Of two scouts the better one counts. */
export function staffSkill(role: StaffRole, which: 0 | 1): number {
  const list = staffOf(role).map((m) => m.skills?.[which] ?? m.ability);
  return list.length ? Math.max(...list) : EMPTY_POST;
}

export function facilityLevel(f: FacilityType): number {
  return ensureClubStaff().facilities[f];
}

export const severanceJt = (m: StaffMember): number => m.wageJt * 3;

/** Signing bonus, plus the severance of the one who makes room. */
export const hireCostJt = (c: StaffMember, out?: StaffMember): number => c.wageJt + (out ? severanceJt(out) : 0);

/** Why this person cannot be hired right now, or null. */
export function hireProblem(c: StaffMember, out?: StaffMember): string | null {
  if (c.ability > staffAbilityCap()) return L('Menolak bergabung. Gengsi klub dan reputasimu belum cukup untuknya.', 'Declines. Club prestige and your reputation are not enough yet.');
  if (!out && staffOf(c.role).length >= STAFF_MAX[c.role]) return L('Posisi ini penuh. Pilih siapa yang digantikan.', 'This post is full. Choose who makes room.');
  const cost = hireCostJt(c, out);
  if (ensureClubFinances().transferBudgetJt < cost) return L(`Anggaran kurang, butuh ${fmtJt(cost)}.`, `Not enough budget, ${fmtJt(cost)} needed.`);
  return null;
}

/** Hire somebody, in the place of `replaceId` if the post is full. One step, so the post is never empty in between. */
export function hireStaff(candidateId: string, replaceId?: string): { ok: boolean; reason?: string } {
  const st = ensureClubStaff();
  const c = st.candidates.find((x) => x.id === candidateId);
  if (!c) return { ok: false, reason: L('Dia sudah menerima pekerjaan lain.', 'Already took another job.') };
  const out = replaceId ? st.members.find((m) => m.id === replaceId && m.role === c.role) : undefined;
  const problem = hireProblem(c, out);
  if (problem) return { ok: false, reason: problem };
  if (out) letGo(st, out);
  const { daysLeft: _d, applied: _a, ...person } = c;
  st.members.push({ ...person, joinedSeason: STATE.seasonNum || 18 });
  st.candidates = st.candidates.filter((x) => x.id !== c.id);
  recordFinanceEntry('EXPENSE', c.wageJt, `Bonus tanda tangan staf: ${c.name}`, `Staff signing bonus: ${c.name}`, true);
  requestRender();
  return { ok: true };
}

/** Whoever leaves looks for work again, so a mistake can be put right for a price. */
function letGo(st: ClubStaffState, m: StaffMember): void {
  st.members = st.members.filter((x) => x.id !== m.id);
  st.candidates.push({ ...m, daysLeft: 21 });
  recordFinanceEntry('EXPENSE', severanceJt(m), `Kompensasi pemutusan staf: ${m.name}`, `Staff severance: ${m.name}`, true);
}

export function releaseStaff(memberId: string): void {
  const st = ensureClubStaff();
  const m = st.members.find((x) => x.id === memberId);
  if (!m) return;
  letGo(st, m);
  requestRender();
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

/** Scouting speed: the best scout sets the pace, a second one helps a little, the analyst and the lab speed it up. */
export function staffScoutingRate(kind: 'PLAYER' | 'POOL'): number {
  const helper = staffOf('SCOUT').length > 1 ? 0.05 : 0;
  return clamp((0.6 + (staffSkill('SCOUT', kind === 'PLAYER' ? 0 : 1) / 20) * 0.8 + helper) * (1 + (facilityLevel('ANALYTICS') - 3) * 0.08 + (staffSkill('ANALYST', 1) - 10) * 0.01), 0.5, 1.7);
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
  ensureClubStaff();
  refreshStaffCandidates();
}
