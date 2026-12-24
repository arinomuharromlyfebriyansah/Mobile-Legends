import { STATE } from '../core/state';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';

/**
 * What the AI clubs can spend in one transfer window. Every fee they pay leaves this budget and every fee they
 * receive (from us too) goes into it, so they live by the same rule as the user. Free agents cost no fee.
 */

/** Share of a club's yearly transfer money (data/clubs.ts) that is free in one window */
const WINDOW_SHARE = 0.6;

const isAiClub = (orgId: string | null | undefined): orgId is string => Boolean(orgId && orgId !== STATE.config.franchiseId && S18_CLUBS.some((c) => c.orgId === orgId));

function purse(): Record<string, number> {
  return STATE.offSeason ? (STATE.offSeason.aiBudget ??= {}) : {};
}

/** Money left, whatever is promised elsewhere. */
export function aiBudgetJt(orgId: string): number {
  return purse()[orgId] ?? Math.round(getS18ClubProfile(orgId).budgetJt * WINDOW_SHARE);
}

/** Money left for something new: open bids for our players and races against us are set aside. */
export function aiFreeJt(orgId: string): number {
  const open = (STATE.offSeason?.deals ?? []).filter((d) => d.stage !== 'DONE' && d.stage !== 'FAILED');
  const promised = open.reduce((a, d) => a + (d.dir === 'OUT' && d.clubId === orgId ? d.limitJt : 0) + (d.dir === 'IN' && d.rivalClub?.clubId === orgId ? d.rivalClub.limitJt : 0), 0);
  return Math.max(0, aiBudgetJt(orgId) - promised);
}

export const aiCanPay = (orgId: string, feeJt: number): boolean => feeJt <= 0 || aiFreeJt(orgId) >= feeJt;

/** Move a fee between clubs. The user's side of a deal is booked in his own finances. */
export function aiTransferFee(buyerId: string | null | undefined, sellerId: string | null | undefined, feeJt: number): void {
  if (feeJt <= 0 || !STATE.offSeason) return;
  if (isAiClub(buyerId)) purse()[buyerId] = Math.max(0, aiBudgetJt(buyerId) - feeJt);
  if (isAiClub(sellerId)) purse()[sellerId] = aiBudgetJt(sellerId) + feeJt;
}
