import type { ClubStaffState, FacilityType, StaffMember, StaffRole } from '../types';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile } from '../data/clubs';
import { getLoreFacilitiesRating } from './clubInfoEngine';
import { ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { pushInboxMessage } from './lockerRoom';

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
const CANDIDATES_PER_ROLE = 3;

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

const FIRST = [
  'Andi',
  'Bima',
  'Citra',
  'Dimas',
  'Eka',
  'Fajar',
  'Gita',
  'Hendra',
  'Indra',
  'Joko',
  'Kirana',
  'Lukas',
  'Maya',
  'Nanda',
  'Oki',
  'Putri',
  'Rangga',
  'Sari',
  'Tio',
  'Yuda',
  'Rafael',
  'Mikee',
  'Jomar',
  'Aiman'
];
const LAST = ['Pratama', 'Santoso', 'Wijaya', 'Saputra', 'Halim', 'Nugroho', 'Kusuma', 'Siregar', 'Lim', 'Tan', 'Reyes', 'Cruz', 'Rahman', 'Hakim'];

function makeStaff(role: StaffRole, ability: number, rng: () => number, seq: number): StaffMember {
  const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`;
  const ab = Math.round(clamp(ability, 4, 20));
  return {
    id: `STF_${STATE.seasonNum}_${role}_${seq}_${Math.floor(rng() * 1e6)}`,
    name,
    role,
    ability: ab,
    wageJt: staffWageJt(ab),
    joinedSeason: STATE.seasonNum || 18
  };
}

/** Club staff state for the user's current club (created on first use / after a club change). */
export function ensureClubStaff(): ClubStaffState {
  const org = STATE.config.franchiseId || 'EVOS';
  if (STATE.clubStaff && STATE.clubStaff.orgId === org) return STATE.clubStaff;
  const club = getS18ClubProfile(org);
  const rng = hashSeed(`STAFF_${org}_${STATE.seed || 'X'}`);
  const base = club.tier === 1 ? 12 : club.tier === 2 ? 10 : 8;
  const members: StaffMember[] = [];
  let seq = 0;
  STAFF_ROLES.forEach((role) => {
    const n = role === 'SCOUT' ? (club.tier === 3 ? 1 : 2) : 1;
    for (let i = 0; i < n; i++) members.push(makeStaff(role, base + Math.round((rng() - 0.5) * 4), rng, seq++));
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

/** New staff market each season (or on demand). */
export function refreshStaffCandidates(force = false): void {
  const st = STATE.clubStaff;
  if (!st) return;
  if (!force && st.candidatesSeason === STATE.seasonNum) return;
  const rng = hashSeed(`STAFFMKT_${STATE.seasonNum}_${STATE.seed || 'X'}_${st.orgId}`);
  const cap = staffAbilityCap();
  const list: StaffMember[] = [];
  let seq = 100;
  STAFF_ROLES.forEach((role) => {
    for (let i = 0; i < CANDIDATES_PER_ROLE; i++) {
      // A spread from journeymen to elite names (elite ones may be out of reach)
      const ab = 6 + Math.round(rng() * 14);
      list.push(makeStaff(role, ab, rng, seq++));
    }
  });
  st.candidates = list.sort((a, b) => a.role.localeCompare(b.role) || b.ability - a.ability);
  st.candidatesSeason = STATE.seasonNum;
  void cap;
}

export function staffOf(role: StaffRole): StaffMember[] {
  return ensureClubStaff().members.filter((m) => m.role === role);
}

/** Average ability for a role (10 = league average when the post is empty-handed by the manager). */
export function staffAbility(role: StaffRole): number {
  const list = staffOf(role);
  if (!list.length) return 6; // nobody in the post: the manager covers it poorly
  return list.reduce((a, m) => a + m.ability, 0) / list.length;
}

export function facilityLevel(f: FacilityType): number {
  return ensureClubStaff().facilities[f];
}

export function hireStaff(candidateId: string): { ok: boolean; reason?: string } {
  const st = ensureClubStaff();
  const c = st.candidates.find((x) => x.id === candidateId);
  if (!c) return { ok: false };
  if (staffOf(c.role).length >= STAFF_MAX[c.role])
    return { ok: false, reason: L('Posisi ini sudah penuh. Lepas staf lama lebih dulu.', 'This post is full — release the current staff first.') };
  if (c.ability > staffAbilityCap())
    return {
      ok: false,
      reason: L('Kandidat menolak: gengsi klub / reputasi manajer belum cukup.', 'Candidate declined: club prestige / manager reputation too low.')
    };
  st.members.push({ ...c, joinedSeason: STATE.seasonNum || 18 });
  st.candidates = st.candidates.filter((x) => x.id !== c.id);
  recordFinanceEntry('EXPENSE', c.wageJt, `Bonus tanda tangan staf: ${c.name}`, `Staff signing bonus: ${c.name}`, true);
  requestRender();
  return { ok: true };
}

export function releaseStaff(memberId: string): void {
  const st = ensureClubStaff();
  const m = st.members.find((x) => x.id === memberId);
  if (!m) return;
  st.members = st.members.filter((x) => x.id !== memberId);
  recordFinanceEntry('EXPENSE', m.wageJt * 3, `Kompensasi pemutusan staf: ${m.name}`, `Staff severance: ${m.name}`, true);
  requestRender();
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

/** Daily construction progress (season days; each off-season transfer day counts as a week). */
export function staffDailyTick(days = 1): void {
  const st = STATE.clubStaff;
  if (!st?.upgrade) return;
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

/** Development environment bonus for the user's players (assistant coach + training facility). */
export function staffDevelopmentBonus(): number {
  return (staffAbility('ASSISTANT') - 10) * 0.012 + (facilityLevel('TRAINING') - 3) * 0.05;
}

/** Scout slots: one per hired scout + the manager's own. */
export function staffScoutSlots(): number {
  return 1 + staffOf('SCOUT').length;
}

/** Scouting speed multiplier (scout ability + analytics lab). */
export function staffScoutingRate(): number {
  return clamp((0.6 + (staffAbility('SCOUT') / 20) * 0.8) * (1 + (facilityLevel('ANALYTICS') - 3) * 0.08), 0.5, 1.6);
}

/** Opponent preparation added to the match scouting level (never negative). */
export function staffMatchPrepBonus(): number {
  return Math.max(0, Math.round((staffAbility('ANALYST') - 10) * 1.5 + (facilityLevel('ANALYTICS') - 3) * 5));
}

/** Extra stamina recovered per night. */
export function staffRecoveryBonus(): number {
  return (staffAbility('PHYSIO') - 10) * 0.25 + (facilityLevel('RECOVERY') - 3) * 0.75;
}

/** Burnout risk multiplier. */
export function staffBurnoutRiskMult(): number {
  return clamp(1 - (staffAbility('PHYSIO') - 10) * 0.03 - (facilityLevel('RECOVERY') - 3) * 0.05, 0.6, 1.3);
}

/** Shift of the squad's morale baseline. */
export function staffMoraleBaseShift(): number {
  return (staffAbility('PSYCH') - 10) * 0.6;
}

/** Season start: refresh the staff market and note anything that changed. */
export function startSeasonStaff(): void {
  if (STATE.config.gameType !== 'CAREER_S18') return;
  ensureClubStaff();
  refreshStaffCandidates();
}
