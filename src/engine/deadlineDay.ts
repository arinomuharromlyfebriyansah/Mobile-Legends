import type { Player } from '../types';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { S18_CLUBS } from '../data/clubs';
import { bidFrom, blockedReason, dealFor, interestedClub, MAX_ROSTER } from './deals';
import { cashTerms, round10 } from './dealTerms';
import { calcMarketValueJt, fmtJt } from './financeEngine';
import { squadCount } from './lineup';
import { sendLetter } from './inboxVoice';
import { validateRosterAddImportQuota } from './ovr';
import { calcClubAskingPriceJt, justMoved } from './transferEngine';

/** The last day of a window: panic bids, bargains, and afterwards the balance. */

export function runDeadlineDay(): void {
  const os = STATE.offSeason;
  if (!os || os.seasonReady) return;
  if (STATE.rng() < 0.45 && squadCount() > 5) panicBid();
  if (STATE.rng() < 0.6 && squadCount() < MAX_ROSTER) bargain();
}

/** A club that found nobody pays too much, in cash, today only. */
function panicBid(): void {
  const targets = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && !justMoved(p) && !dealFor(p.id))).sort((a, b) => b.rating - a.rating);
  const p = targets[Math.floor(STATE.rng() * Math.min(4, targets.length))];
  const club = p && interestedClub(p);
  if (!p || !club) return;
  const fee = round10(calcMarketValueJt(p) * (1.3 + STATE.rng() * 0.25));
  bidFrom(p, club, { terms: cashTerms(fee), limitJt: fee, topic: 'deadline_bid' });
}

/** A club with too many players lets one go cheaply. */
function bargain(): void {
  const depth = (role: string): number => Math.max(0, ...STATE.roster.slice(5).filter((x) => x?.role === role).map((x) => x!.rating));
  const spare = S18_CLUBS.filter((c) => c.orgId !== STATE.config.franchiseId)
    .flatMap((c) => getClubRosterFromWorld(STATE.worldPlayers, c.orgId).slice(5))
    .filter((p) => p.rating >= 74 && p.rating > depth(p.role) && !p.transferListed && !blockedReason(p) && validateRosterAddImportQuota(STATE.roster, p, null).ok)
    .sort((a, b) => b.rating - a.rating);
  const p = spare[Math.floor(STATE.rng() * Math.min(4, spare.length))];
  if (!p) return;
  p.transferListed = true;
  (STATE.offSeason!.bargains ??= []).push(p.id);
  sendLetter('deadline_bargain', {
    category: 'TRANSFER',
    urgent: true,
    key: p.id,
    offerPlayerId: p.id,
    slots: { pemain: p.baseName, klub: p.orgName },
    chips: [`${p.role}, OVR ${p.rating}`, `Harga sekitar ${fmtJt(calcClubAskingPriceJt(p, STATE.config.franchiseId))}`, 'Hanya hari ini'],
    titleEn: `${p.orgName} Want to Sell ${p.baseName} Today`,
    bodyEn: `The price has dropped to about ${fmtJt(calcClubAskingPriceJt(p, STATE.config.franchiseId))}. The offer ends tonight.`
  });
}

/** Sent when the window has closed: who came, who left, and what the others did. */
export function windowReport(): void {
  const os = STATE.offSeason;
  if (!os) return;
  const done = os.deals.filter((d) => d.stage === 'DONE');
  const ins = done.filter((d) => d.dir === 'IN');
  const outs = done.filter((d) => d.dir === 'OUT');
  const fees = (ds: typeof done): number => ds.reduce((a, d) => a + (d.mode === 'LOAN' ? (d.loan?.feeJt ?? 0) : d.terms.feeJt), 0);
  const others = os.newsFeed.filter((n) => n.kind === 'OFFICIAL' && !n.textId.includes(STATE.config.teamName)).slice(0, 5);
  os.bargains?.forEach((id) => {
    const p = STATE.worldPlayers.find((x) => x.id === id);
    if (p) p.transferListed = false;
  });
  const free = os.leftFree ?? [];
  if (!done.length && !others.length && !free.length) return;
  const row = (d: (typeof done)[number]): string => `${d.playerName}, ${d.clubName}, ${d.mode === 'LOAN' ? 'pinjaman' : d.terms.feeJt ? fmtJt(d.terms.feeJt) : 'bebas transfer'}`;
  sendLetter('window_closed', {
    category: 'TRANSFER',
    facts: { quiet: !done.length && !free.length, sold: outs.length + free.length > ins.length, bought: ins.length > outs.length + free.length },
    chips: [`Datang ${ins.length}`, `Pergi ${outs.length + free.length}`, `Belanja ${fmtJt(fees(ins))}`, `Penjualan ${fmtJt(fees(outs))}`],
    details: [...(ins.length ? ['Datang:', ...ins.map(row)] : []), ...(outs.length ? ['Pergi:', ...outs.map(row)] : []), ...(free.length ? ['Kontrak habis:', ...free.map((x) => (x.clubName ? `${x.name}, ke ${x.clubName}` : `${x.name}, tanpa klub`))] : []), ...(others.length ? ['Klub lain:', ...others.map((n) => n.textId)] : [])],
    titleEn: 'The Transfer Window Has Closed',
    bodyEn: `In: ${ins.map((d) => d.playerName).join(', ') || 'nobody'}. Out: ${[...outs.map((d) => d.playerName), ...free.map((x) => x.name)].join(', ') || 'nobody'}.`
  });
}
