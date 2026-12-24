import type { Player, Role } from '../types';
import { addLog } from '../core/activityLog';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { validateSwapImportQuota } from './ovr';
import { effRating, offRolePenalty } from './team';

/**
 * The user's line-up. STATE.roster[0..4] are the lanes EXP, JGL, MID, GOLD, ROAM and may hold null (nobody plays there);
 * from index 5 on come the reserves, without gaps. Every change of the squad goes through this file, so nobody ever
 * slides into a lane that is not his because someone else left.
 */

export const LANES = 5;

const career = (): boolean => STATE.config.gameType === 'CAREER_S18';
const foreign = (p: Player | null | undefined): boolean => Boolean(p && (p.nationality ?? 'ID') !== 'ID');

/** Players in the first team, empty lanes not counted. */
export const squadCount = (): number => STATE.roster.filter(Boolean).length;

export const slotOf = (id: string): number => STATE.roster.findIndex((p) => p?.id === id);

/** Lanes nobody plays in. */
export const emptyLanes = (): Role[] => (career() ? ROLES.filter((_, i) => !STATE.roster[i]) : []);

/** Five lane slots, then the reserves without gaps. */
export function tidyLineup(): void {
  const lanes = Array.from({ length: LANES }, (_, i) => STATE.roster[i] ?? null);
  STATE.roster = [...lanes, ...STATE.roster.slice(LANES).filter(Boolean)];
}

export type LaneFit = 'NATURAL' | 'SECOND' | 'OFF';

/** How well a player suits a lane and what it costs him. */
export function laneFit(p: Player, role: Role): { fit: LaneFit; penalty: number } {
  const penalty = offRolePenalty(p, role);
  return { fit: p.role === role ? 'NATURAL' : p.secondaryRoles?.includes(role) ? 'SECOND' : 'OFF', penalty };
}

/** The reserve of the same role who takes over, or null. */
function replacementFor(slot: number): Player | null {
  const role = ROLES[slot];
  const abroad = STATE.roster.slice(0, LANES).filter((p, i) => i !== slot && foreign(p)).length;
  return (
    STATE.roster
      .slice(LANES)
      .filter((p): p is Player => Boolean(p && p.role === role && (abroad < 2 || !foreign(p))))
      .sort((a, b) => Number((a.burnoutDays ?? 0) > 0) - Number((b.burnoutDays ?? 0) > 0) || b.rating - a.rating)[0] ?? null
  );
}

export interface Departure {
  /** Lane he played in, or null for a reserve */
  role: Role | null;
  /** Reserve who took over. Null with a role means the lane is empty now. */
  by: Player | null;
}

/** Take a player out of the squad. His lane goes to a reserve of the same role, otherwise it stays empty. */
export function removeFromSquad(id: string): Departure {
  const slot = slotOf(id);
  if (slot < 0) return { role: null, by: null };
  const left = STATE.roster[slot]!;
  STATE.roster[slot] = null;
  if (slot >= LANES || !career()) {
    tidyLineup();
    return { role: null, by: null };
  }
  const by = replacementFor(slot);
  if (by) {
    STATE.roster[slotOf(by.id)] = null;
    STATE.roster[slot] = by;
  }
  tidyLineup();
  const role = ROLES[slot];
  addLog('info', () =>
    by
      ? L(`${by.baseName} menggantikan ${left.baseName} sebagai starter ${role}.`, `${by.baseName} takes over from ${left.baseName} as ${role} starter.`)
      : L(`${left.baseName} pergi dan tidak ada cadangan ${role}. Lane ini kosong, atur di Taktik.`, `${left.baseName} left and there is no reserve ${role}. The lane is empty, set it in Tactics.`)
  );
  return { role, by };
}

/** What a departure did to the line-up, for the chip of a letter. */
export function departureChip(d: Departure): string | false {
  if (!d.role) return false;
  return d.by ? `${d.by.baseName} masuk sebagai starter ${d.role}` : `Lane ${d.role} kosong`;
}

/** A new player takes the empty lane of his own role, otherwise he joins the reserves. */
export function addToSquad(p: Player): void {
  tidyLineup();
  const slot = ROLES.indexOf(p.role);
  const abroad = STATE.roster.slice(0, LANES).filter(foreign).length;
  const holder = STATE.roster[slot];
  const free = !holder || Boolean(holder.standIn);
  if (career() && slot >= 0 && free && (!foreign(p) || abroad - Number(foreign(holder)) < 2)) {
    STATE.roster[slot] = p;
    if (holder) STATE.roster.push(holder);
    clearStandIns();
  } else STATE.roster.push(p);
}

export interface MoveResult {
  ok: boolean;
  reason?: string;
}

/** Put the player of one slot on another; whoever is there comes back the other way. `to` past the reserves means the bench. */
export function movePlayer(from: number, to: number): MoveResult {
  tidyLineup();
  const p = STATE.roster[from];
  if (!p || from === to || from < 0 || to < 0) return { ok: false };
  if (from >= LANES && to >= LANES) return { ok: false };
  const target = Math.min(to, STATE.roster.length);
  if (career()) {
    const check = validateSwapImportQuota([...STATE.roster, null], from, target);
    if (!check.ok) return { ok: false, reason: check.reason };
  }
  const other = STATE.roster[target] ?? null;
  STATE.roster[target] = p;
  STATE.roster[from] = other;
  // The manager decided: nobody he placed himself is a stand-in
  p.standIn = undefined;
  if (other) other.standIn = undefined;
  tidyLineup();
  return { ok: true };
}

/** What a player is worth in a lane today. Someone burnt out is only used when nobody else is left. */
const worth = (p: Player, role: Role): number => effRating(p) - offRolePenalty(p, role) - ((p.burnoutDays ?? 0) > 0 ? 12 : 0);

/** The strongest legal five. With `keep`, lanes that are taken stay as they are and only the empty ones are filled. */
function bestFive(keep: boolean): (Player | null)[] {
  const fixed = STATE.roster.slice(0, LANES);
  const everyone = STATE.roster.filter((p): p is Player => Boolean(p && !(keep && fixed.includes(p))));
  // A large squad: only those who are among the best somewhere can make the strongest five
  const pool = everyone.length <= 12 ? everyone : [...new Set(ROLES.flatMap((r) => [...everyone].sort((a, b) => worth(b, r) - worth(a, r)).filter((p, i, xs) => i < 3 || (!foreign(p) && xs.slice(0, i).filter((x) => !foreign(x)).length < 2))))];
  let best: { value: number; five: (Player | null)[] } | null = null;
  const five: (Player | null)[] = [];
  const search = (i: number, used: Set<string>, abroad: number, value: number): void => {
    if (i === LANES) {
      if (!best || value > best.value) best = { value, five: [...five] };
      return;
    }
    const held = keep ? fixed[i] : null;
    if (held) {
      five[i] = held;
      return search(i + 1, used, abroad, value);
    }
    for (const p of pool) {
      if (used.has(p.id) || (foreign(p) && abroad >= 2)) continue;
      used.add(p.id);
      five[i] = p;
      search(i + 1, used, abroad + Number(foreign(p)), value + worth(p, ROLES[i]));
      used.delete(p.id);
    }
    // An empty lane costs more than any wrong one, so it only stays empty when nobody may play there
    five[i] = null;
    search(i + 1, used, abroad, value - 60);
  };
  search(0, new Set(), keep ? fixed.filter(foreign).length : 0, 0);
  return (best as { five: (Player | null)[] } | null)?.five ?? fixed;
}

/** Only someone who really covers a strange lane is a stand-in. */
function clearStandIns(): void {
  STATE.roster.forEach((p, i) => {
    if (p?.standIn && (i >= LANES || p.role === ROLES[i])) p.standIn = undefined;
  });
}

function apply(five: (Player | null)[]): void {
  const ids = new Set(five.map((p) => p?.id));
  STATE.roster = [...five, ...STATE.roster.filter((p) => p && !ids.has(p.id))];
}

/** Button in Tactics: the strongest line-up for today. */
export function autoLineup(): void {
  tidyLineup();
  apply(bestFive(false));
  STATE.roster.forEach((p) => p && (p.standIn = undefined));
}

/** Safety net before a match: somebody plays in every lane, even out of position. */
export function fillEmptyLanes(): void {
  tidyLineup();
  const empty = ROLES.map((_, i) => i).filter((i) => !STATE.roster[i]);
  if (!empty.length || !career()) return;
  apply(bestFive(true));
  empty.forEach((i) => {
    const p = STATE.roster[i];
    if (p && p.role !== ROLES[i]) p.standIn = true;
  });
}
