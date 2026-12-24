import type { Player, RivalClub, TransferDeal } from '../types';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { S18_CLUBS } from '../data/clubs';
import { aiCanPay, aiFreeJt, aiTransferFee } from './aiBudget';
import { clubAppeal, coverDeparture, MAX_SQUAD } from './aiWorld';
import { round10 } from './dealTerms';
import { calcExpectedWageJt, fmtJt } from './financeEngine';
import { collectSellOn } from './payments';
import { rumouredBuyer } from './rumours';
import { addTransferNews, clubMoves, getClubNameById, movePlayerToAiClub, moveLimits } from './transferEngine';

/** Other clubs that want the same player: who joins, how far they go, and what happens if they win. */

const foreign = (p: Player): boolean => (p.nationality ?? 'ID') !== 'ID';

/** Can this club still sign him in the current window? */
export function canSign(orgId: string, p: Player): boolean {
  if (orgId === STATE.config.franchiseId || orgId === p.clubId || clubMoves(orgId).in >= moveLimits(orgId).in) return false;
  const squad = getClubRosterFromWorld(STATE.worldPlayers, orgId);
  if (squad.length >= MAX_SQUAD || (foreign(p) && squad.filter(foreign).length >= 3)) return false;
  // Nobody fights over a player who would sit on the bench
  return p.rating >= Math.max(60, ...squad.filter((x) => x.role === p.role).map((x) => x.rating)) - 1;
}

/** A rival for a player of another club, or null. Decided once per deal. */
export function rivalFor(d: TransferDeal, p: Player, valueJt: number): RivalClub | null {
  if (d.raced || STATE.offSeason?.seasonReady) return null;
  d.raced = true;
  const opening = round10(Math.max(valueJt, d.limitJt) * (1.03 + STATE.rng() * 0.05));
  const known = rumouredBuyer(p.id);
  const id = known && canSign(known, p) && aiCanPay(known, opening) ? known : null;
  if (!id && STATE.rng() > (p.rating >= 85 ? 0.35 : p.rating >= 80 || p.isWonderkid ? 0.22 : 0.06)) return null;
  const clubs = S18_CLUBS.filter((c) => canSign(c.orgId, p) && aiCanPay(c.orgId, opening));
  const pick = id ?? clubs.map((c) => ({ id: c.orgId, w: STATE.rng() * (20 + clubAppeal(c.orgId)) })).sort((a, b) => b.w - a.w)[0]?.id;
  if (!pick) return null;
  const rival = { clubId: pick, clubName: getClubNameById(pick), valueJt: opening, limitJt: Math.max(opening, Math.min(aiFreeJt(pick), round10(d.limitJt * (1.05 + STATE.rng() * 0.35)))), raises: 0 };
  addTransferNews('BIDDING_WAR', `${rival.clubName} ikut menawar ${p.baseName}, incaran ${STATE.config.teamName}.`, `${rival.clubName} bid against ${STATE.config.teamName} for ${p.baseName}.`);
  return rival;
}

/** We offered more. Does the rival answer? */
export function rivalRaises(r: RivalClub, valueJt: number): boolean {
  if (r.raises >= 2 || r.limitJt < valueJt * 1.03) return false;
  r.raises++;
  r.valueJt = round10(Math.min(r.limitJt, valueJt * (1.04 + STATE.rng() * 0.05)));
  return true;
}

/** The rival signs the player we were after. False if he cannot any more. */
export function rivalSigns(d: TransferDeal, p: Player): boolean {
  const r = d.rivalClub;
  if (!r || p.clubId !== d.clubId || !canSign(r.clubId, p)) return false;
  if (p.clubId && p.tier === 'MPL') clubMoves(p.clubId).out++;
  collectSellOn(p, r.valueJt);
  aiTransferFee(r.clubId, p.clubId, r.valueJt);
  const seller = p.clubId;
  movePlayerToAiClub(p, r.clubId, calcExpectedWageJt(p), 'STARTER');
  coverDeparture(seller, p);
  clubMoves(r.clubId).in++;
  STATE.offSeason!.racesLost = (STATE.offSeason!.racesLost ?? 0) + 1;
  addTransferNews('OFFICIAL', `${r.clubName} memenangkan perebutan ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${d.clubName}, ${fmtJt(r.valueJt)}.`, `${r.clubName} win the race for ${p.baseName} (${p.role}, OVR ${p.rating}) from ${d.clubName}, ${fmtJt(r.valueJt)}.`);
  return true;
}
