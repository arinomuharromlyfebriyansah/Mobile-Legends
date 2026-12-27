import type { Player, SquadRoleType } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { answerComplaints } from './complaints';
import { ensurePersonality, getRapport } from './playerChat';
import { wantsOut } from './playerFuture';
import { today } from './payments';
import { addMorale } from './team';

/**
 * The role a player was promised is what he expects. A reserve or a prospect knows that he watches and never complains
 * about minutes, however good or ambitious he is. Somebody promised a rotation or a place in the five does.
 */

export type PromisedRole = 'STARTER' | 'ROTATION' | 'SUB';
export const PROMISED_ROLES: PromisedRole[] = ['STARTER', 'ROTATION', 'SUB'];

export const roleOf = (p: Player): PromisedRole => {
  const r: SquadRoleType | undefined = p.contract?.squadRole;
  return r === 'STARTER' || r === 'ROTATION' ? r : 'SUB';
};

/** Knows that he may not play at all this season. */
export const contentOnBench = (p: Player): boolean => roleOf(p) === 'SUB';

/** Series in a row he accepts without playing before he says something. */
export function benchPatience(p: Player): number {
  const role = roleOf(p);
  if (role === 'SUB') return Infinity;
  const t = ensurePersonality(p);
  const nature = t === 'PROFESSIONAL' || t === 'LOYAL' || t === 'EASYGOING' ? 2 : t === 'ARROGANT' || t === 'TEMPERAMENTAL' || t === 'AMBITIOUS' ? -1 : 0;
  return (role === 'STARTER' ? 5 : 10) + nature;
}

const RANK: Record<PromisedRole, number> = { STARTER: 2, ROTATION: 1, SUB: 0 };
/** How hard a smaller role hits him: once, and then he knows where he stands. */
export function demotionCost(p: Player, to: PromisedRole): { morale: number; rapport: number } {
  const steps = RANK[roleOf(p)] - RANK[to];
  if (steps <= 0) return { morale: 0, rapport: 0 };
  const rival = STATE.roster.slice(0, 5).find((x) => x && x.id !== p.id && x.role === p.role);
  const unfair = !rival || rival.rating <= p.rating;
  const size = steps * 3 + ((p.ambition ?? 6) >= 8 ? 2 : 0) + (unfair ? 4 : 0);
  return { morale: -size, rapport: -Math.round(size / 2) };
}

/** Give one of our players another role. A bigger one is only a promise; a smaller one costs something once. */
export function setSquadRole(playerId: string, to: PromisedRole): void {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (!p?.contract || p.contract.isLoan || roleOf(p) === to) return;
  const cost = demotionCost(p, to);
  p.contract.squadRole = to;
  p.roleSince = today();
  p.morale = addMorale(p.morale ?? 74, cost.morale);
  p.rapport = clamp(getRapport(p) + cost.rapport, 0, 100);
  p.benchedStreak = 0;
  // He has his answer
  if (to === 'SUB' && p.unhappy && !wantsOut(p)) {
    p.unhappy = false;
    p.unhappyReason = undefined;
    answerComplaints(p.id);
  }
  requestRender();
}

export const roleExpectation = (r: PromisedRole): string =>
  r === 'STARTER'
    ? L('Mengharapkan tempat utama. Mengeluh setelah sekitar 5 seri di cadangan.', 'Expects to start. Complains after about 5 series on the bench.')
    : r === 'ROTATION'
      ? L('Mengharapkan sesekali bermain. Mengeluh setelah sekitar 10 seri tanpa main.', 'Expects to play now and then. Complains after about 10 series without a game.')
      : L('Tahu dirinya pelapis atau proyek masa depan. Tidak menuntut bermain.', 'Knows he is cover or one for the future. Never demands to play.');
