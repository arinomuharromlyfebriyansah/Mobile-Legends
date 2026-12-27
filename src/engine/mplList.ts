import { contentOnBench } from './squadRole';
import type { Player, Role } from '../types';
import { L } from '../core/i18n';
import { addLog } from '../core/activityLog';
import { STATE } from '../core/state';
import { getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { ROLES } from '../data/rosters';
import { absDay, getSeasonCalendar } from './seasonCalendar';
import { addToSquad, autoLineup, LANES, removeFromSquad, slotOf, squadCount, tidyLineup } from './lineup';
import { addMorale, initPlayerDyn } from './team';

/**
 * The MPL list. A club may own as many players as it can pay, but only ten are registered for the league.
 * Four days before the first match every club hands in its list; the others play in its MDL team. After that
 * players move between the two teams at any time, always within ten. The market stays closed until the season ends.
 * Then everyone who was sent down returns to the first team.
 */

export const LIST_SIZE = 10;
export const LIST_IMPORTS = 3;
const DAYS_BEFORE_OPENING = 4;

const career = (): boolean => STATE.config.gameType === 'CAREER_S18';
const foreign = (p: Player): boolean => (p.nationality ?? 'ID') !== 'ID';
const academyOf = (orgId: string): (typeof MDL_CLUBS)[number] | undefined => MDL_CLUBS.find((m) => m.parentOrgId === orgId);

/** Day the lists are handed in. */
export const listDay = (season = STATE.seasonNum || 18): number => getSeasonCalendar(season).regularStart - DAYS_BEFORE_OPENING;

const running = (): boolean => career() && !STATE.offSeason && !STATE.jobMarket && !STATE.summary;

/** Our list for this season has been handed in: from now on at most ten in the first team. */
export const listSent = (): boolean => running() && STATE.listSeason === (STATE.seasonNum || 18);

/** The day has come and our list is missing. Nothing goes on without it. */
export const listDue = (): boolean => running() && !listSent() && STATE.calDay >= listDay();

/** Everybody in our MDL team, players sent down included. */
export function mdlSide(): Player[] {
  const id = academyOf(STATE.config.franchiseId)?.id;
  return career() ? STATE.worldPlayers.filter((p) => p.clubId === id && p.tier === 'MDL' && slotOf(p.id) < 0).sort((a, b) => b.rating - a.rating) : [];
}

/** Would he take it badly to play in the MDL? */
export function resentsMdl(p: Player): boolean {
  if (p.fromAcademy || (p.tier === 'MDL' && !p.sentDown) || (p.age ?? 21) <= 18) return false;
  // A reserve or a prospect plays more there than with us
  if (contentOnBench(p)) return p.rating >= 82 && (p.age ?? 21) >= 21;
  return p.rating >= 78 || (p.ambition ?? 6) >= 8 || p.contract?.squadRole === 'STARTER';
}

// ===== MOVING ONE PLAYER =====

/** Into the MDL team of his club. A signed first-team player keeps his contract there and comes back after the season. */
export function toMdl(p: Player, orgId: string): void {
  const team = academyOf(orgId);
  if (!team) return;
  const hurt = resentsMdl(p);
  if (p.fromAcademy) {
    p.fromAcademy = undefined;
    if (p.contract) p.contract.squadRole = 'ACADEMY';
  } else {
    p.sentDown = orgId;
    p.sentDownOn = absDay(STATE.seasonNum || 18, STATE.calDay);
  }
  Object.assign(p, { clubId: team.id, orgId: team.id, orgName: team.name, orgShort: team.short, tier: 'MDL', aiBenched: false, benchedStreak: 0, standIn: undefined });
  if (hurt) p.morale = addMorale(p.morale ?? 74, (p.ambition ?? 6) >= 8 ? -14 : -9);
}

/** Into the first team of his club. */
export function toMpl(p: Player, orgId: string): void {
  const club = getS18ClubProfile(orgId);
  if (p.sentDown) {
    if (resentsMdl(p)) p.morale = addMorale(p.morale ?? 74, 8);
    p.sentDown = undefined;
    p.sentDownOn = undefined;
  } else {
    p.fromAcademy = true;
    if (p.contract) {
      p.contract.squadRole = 'SUB';
      p.contract.seasonsLeft = Math.max(1, p.contract.seasonsLeft);
    }
  }
  Object.assign(p, { clubId: club.orgId, orgId: club.orgId, orgName: orgId === STATE.config.franchiseId ? STATE.config.teamName : club.name, orgShort: club.short, orgColor: club.color, tier: 'MPL' });
}

// ===== OUR CLUB =====

export interface ListResult {
  ok: boolean;
  reason?: string;
}
const no = (id: string, en: string): ListResult => ({ ok: false, reason: L(id, en) });

/** What is wrong with these players as our list, or null. */
export function listProblem(list: Player[]): string | null {
  if (list.length < LANES) return L(`Pilih minimal ${LANES} pemain. Sekarang ${list.length}.`, `Pick at least ${LANES} players. Now ${list.length}.`);
  if (list.length > LIST_SIZE) return L(`Maksimal ${LIST_SIZE} pemain. Sekarang ${list.length}.`, `At most ${LIST_SIZE} players. Now ${list.length}.`);
  const abroad = list.filter(foreign).length;
  if (abroad > LIST_IMPORTS) return L(`Maksimal ${LIST_IMPORTS} pemain asing. Sekarang ${abroad}.`, `At most ${LIST_IMPORTS} imports. Now ${abroad}.`);
  if (list.length - abroad < LANES - 2) return L('Hanya dua pemain asing boleh bermain, jadi daftarkan minimal tiga pemain Indonesia.', 'Only two imports may play, so register at least three Indonesians.');
  return null;
}

/** Strongest ten: the best two of every lane, then the best of the rest. */
function bestTen(pool: Player[], first: Player[] = []): Player[] {
  const picked = [...first];
  const add = (p: Player | undefined): void => {
    if (p && picked.length < LIST_SIZE && !picked.includes(p) && (!foreign(p) || picked.filter(foreign).length < LIST_IMPORTS)) picked.push(p);
  };
  const sorted = [...pool].sort((a, b) => b.rating - a.rating);
  const lane = (r: Role, n: number): void => {
    if (picked.filter((p) => p.role === r).length < n) add(sorted.find((p) => p.role === r && !picked.includes(p)));
  };
  ROLES.forEach((r) => lane(r, 1));
  ROLES.forEach((r) => lane(r, 2));
  sorted.forEach(add);
  return picked;
}

/** The assistant's proposal. Academy players only fill lanes the first team cannot cover twice. */
export function suggestList(): Player[] {
  const own = STATE.roster.filter((p): p is Player => Boolean(p));
  const ten = bestTen(own);
  mdlSide().forEach((p) => {
    if (ten.length < LIST_SIZE && ten.filter((x) => x.role === p.role).length < 2 && (!foreign(p) || ten.filter(foreign).length < LIST_IMPORTS)) ten.push(p);
  });
  return ten;
}

/** Hand in the list: chosen players form the first team, all others go to the MDL. */
export function submitList(list: Player[]): ListResult {
  const problem = listProblem(list);
  if (problem) return { ok: false, reason: problem };
  const org = STATE.config.franchiseId;
  const ids = new Set(list.map((p) => p.id));
  const starters = STATE.roster.slice(0, LANES).filter((p) => p && ids.has(p.id)).length;
  STATE.roster.filter((p): p is Player => Boolean(p && !ids.has(p.id))).forEach((p) => {
    removeFromSquad(p.id);
    toMdl(p, org);
  });
  list.filter((p) => slotOf(p.id) < 0).forEach((p) => {
    toMpl(p, org);
    initPlayerDyn(p);
    addToSquad(p);
  });
  tidyLineup();
  // The coach's own five stay; only a changed one is set up again
  if (starters < LANES) autoLineup();
  STATE.listSeason = STATE.seasonNum || 18;
  addLog('info', () => L(`Roster MPL ID Season ${STATE.listSeason} didaftarkan: ${list.length} pemain.`, `MPL ID Season ${STATE.listSeason} roster registered: ${list.length} players.`));
  return { ok: true };
}

/** A player of our MDL team joins the first team. With ten registered someone has to make room. */
export function moveUp(playerId: string, outId?: string): ListResult {
  const p = mdlSide().find((x) => x.id === playerId);
  if (!p) return no('Pemain tidak ditemukan di tim MDL.', 'Player not found in the MDL team.');
  const out = outId ? STATE.roster.find((x) => x?.id === outId) ?? null : null;
  if (listSent()) {
    if (!out && squadCount() >= LIST_SIZE) return no(`Sudah ada ${LIST_SIZE} pemain terdaftar. Pilih siapa yang turun ke MDL.`, `${LIST_SIZE} players are registered. Choose who goes to the MDL.`);
    const abroad = STATE.roster.filter((x) => x && x !== out && foreign(x)).length;
    if (foreign(p) && abroad >= LIST_IMPORTS) return no(`Sudah ada ${LIST_IMPORTS} pemain asing terdaftar.`, `${LIST_IMPORTS} imports are already registered.`);
  }
  const lane = out ? slotOf(out.id) : -1;
  if (out) down(out);
  toMpl(p, STATE.config.franchiseId);
  initPlayerDyn(p);
  addToSquad(p);
  if (lane >= 0 && lane < LANES && p.role !== ROLES[lane]) tidyLineup();
  addLog('info', () => (out ? L(`${p.baseName} naik ke tim MPL, ${out.baseName} turun ke MDL.`, `${p.baseName} moves up to the MPL team, ${out.baseName} goes to the MDL.`) : L(`${p.baseName} naik ke tim MPL.`, `${p.baseName} moves up to the MPL team.`)));
  return { ok: true };
}

function down(p: Player): void {
  removeFromSquad(p.id);
  toMdl(p, STATE.config.franchiseId);
}

export function moveDown(playerId: string): ListResult {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (!p) return no('Pemain tidak ditemukan di skuad.', 'Player not found in the squad.');
  if (squadCount() <= LANES) return no('Tim MPL harus punya minimal lima pemain.', 'The MPL team needs at least five players.');
  down(p);
  addLog('info', () => L(`${p.baseName} turun ke tim MDL.`, `${p.baseName} goes to the MDL team.`));
  return { ok: true };
}

// ===== AI CLUBS =====

/** Send the weakest reserves of an AI club down until ten are left. */
export function trimAiClub(orgId: string): void {
  const squad = getClubRosterFromWorld(STATE.worldPlayers, orgId);
  if (squad.length <= LIST_SIZE && squad.filter(foreign).length <= LIST_IMPORTS) return;
  const keep = new Set(bestTen(squad, squad.slice(0, LANES)).map((p) => p.id));
  squad.filter((p) => !keep.has(p.id)).forEach((p) => toMdl(p, orgId));
}

/** The other eight clubs hand in their lists. */
export function registerAiClubs(): void {
  if (career()) S18_CLUBS.filter((c) => c.orgId !== STATE.config.franchiseId).forEach((c) => trimAiClub(c.orgId));
}

// ===== END OF THE SEASON =====

/** Everyone who was sent down is a first-team player again. A season in the MDL leaves its mark. */
export function recallAll(): void {
  if (!career()) return;
  const now = absDay(STATE.seasonNum || 18, STATE.calDay);
  STATE.worldPlayers.filter((p) => p.sentDown).forEach((p) => {
    const org = p.sentDown!;
    const long = now - (p.sentDownOn ?? now) >= 28;
    const hurt = resentsMdl(p);
    toMpl(p, org);
    if (org !== STATE.config.franchiseId) return;
    initPlayerDyn(p);
    addToSquad(p);
    if (long && hurt && !p.contract?.isLoan) {
      const score = Math.min(90, 20 + (p.ambition ?? 6) * 4 + Math.max(0, p.rating - 78) * 3);
      if (score > (p.unrest?.score ?? 0)) p.unrest = { ...p.unrest, score, cause: 'SENT_DOWN', pull: 0, since: now, fails: p.unrest?.fails ?? 0 };
    }
  });
}
