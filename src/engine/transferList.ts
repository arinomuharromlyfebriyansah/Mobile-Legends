import { answerComplaints } from './complaints';
import type { Player } from '../types';
import { requestRender, STATE } from '../core/state';
import { round10 } from './dealTerms';
import { calcMarketValueJt } from './financeEngine';
import { listedForSale, minds } from './playerFuture';

/**
 * The list of players we offer to other clubs. Only the manager puts someone on it or takes him
 * off: a player can ask to be sold (unhappy, unrest), but never lists himself.
 */

/** Price we ask, or his market value while none was set. */
export function askingPriceJt(p: Player): number {
  return p.askJt ?? round10(calcMarketValueJt(p));
}

/** How he would take it: relieved when he wants away, hurt when nobody asked him. */
export function listingReaction(p: Player): 'RELIEVED' | 'HURT' {
  return minds(p) ? 'HURT' : 'RELIEVED';
}

export function listPlayer(playerId: string, askJt?: number): void {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (!p || p.contract?.isLoan) return;
  if (askJt) p.askJt = Math.max(10, Math.round(askJt));
  // Letting him go is an answer too; being hurt by it writes a new letter
  answerComplaints(p.id);
  if (!p.transferListed) {
    p.transferListed = true;
    listedForSale(p, true);
  }
  requestRender();
}

export function unlistPlayer(playerId: string): void {
  const p = STATE.roster.find((x) => x?.id === playerId);
  if (!p?.transferListed) return;
  p.transferListed = false;
  p.askJt = undefined;
  listedForSale(p, false);
  requestRender();
}

/** A squad we take over: the list starts empty, whatever the data or the last manager said. */
export function clearTransferList(): void {
  STATE.roster.forEach((p) => {
    if (!p) return;
    p.transferListed = false;
    p.askJt = undefined;
    // The description in the data belongs to the market he came from
    if (/transfer-listed/i.test(p.trait)) p.trait = 'Star';
  });
}
