import type { AddOnKind, DealTerms, Player } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { S18_CLUBS } from '../data/clubs';
import { clubLastRank } from './aiWorld';
import { calcMarketValueJt } from './financeEngine';

/**
 * What a transfer package is worth to the selling club. Money today counts in full, money later
 * is discounted, and bonuses count for the chance that they are ever paid. No side effects.
 */

export const MIN_UPFRONT = 30;
export const MAX_INSTALMENTS = 4;
export const INSTALMENT_DAYS = 30;
/** Bonuses together may not exceed this share of the fee. */
export const MAX_ADDON_SHARE = 0.5;
/** Games in one season for the appearance bonus. */
export const APPS_TARGET = 20;
export const AGENT_FEE_SHARE = 0.05;

export const cashTerms = (feeJt: number): DealTerms => ({ feeJt, upfrontPct: 100, instalments: 0, addOns: [], sellOnPct: 0, swapPlayerId: null });

export const round10 = (n: number): number => Math.round(n / 10) * 10;

export function upfrontJt(t: DealTerms): number {
  return t.instalments > 0 ? Math.round((t.feeJt * t.upfrontPct) / 100) : t.feeJt;
}

/** Monthly payments after the first one; rounding ends up in the last payment. */
export function laterPayments(t: DealTerms): number[] {
  const rest = t.feeJt - upfrontJt(t);
  if (t.instalments <= 0 || rest <= 0) return [];
  const each = Math.floor(rest / t.instalments);
  return Array.from({ length: t.instalments }, (_, i) => (i === t.instalments - 1 ? rest - each * (t.instalments - 1) : each));
}

export function addOnTotalJt(t: DealTerms): number {
  return t.addOns.reduce((a, x) => a + x.amountJt, 0);
}

export function addOnLabel(kind: AddOnKind): string {
  if (kind === 'APPS') return L(`Main ${APPS_TARGET} game semusim`, `${APPS_TARGET} games in the season`);
  if (kind === 'PLAYOFF') return L('Klub lolos playoff', 'Club reaches the playoffs');
  return L('Klub juara MPL ID', 'Club wins MPL ID');
}

/** Chance, as both clubs see it, that a bonus will be paid. */
export function addOnChance(kind: AddOnKind, buyerClubId: string, p: Player): number {
  const rank = clubLastRank(buyerClubId);
  if (kind === 'PLAYOFF') return rank <= 2 ? 0.85 : rank <= 4 ? 0.7 : rank <= 6 ? 0.5 : 0.3;
  if (kind === 'TITLE') return rank <= 1 ? 0.35 : rank <= 3 ? 0.2 : rank <= 6 ? 0.08 : 0.03;
  const inRole = getClubRosterFromWorld(STATE.worldPlayers, buyerClubId).filter((x) => x.role === p.role && x.id !== p.id);
  return inRole.every((x) => x.rating <= p.rating) ? 0.75 : 0.4;
}

/** Monthly discount: small clubs need the money sooner. */
function monthlyDiscount(clubId: string): number {
  return (S18_CLUBS.find((c) => c.orgId === clubId)?.tier ?? 3) >= 3 ? 0.05 : 0.03;
}

export function swapCreditJt(sp: Player, sellerClubId: string): number {
  const cover = getClubRosterFromWorld(STATE.worldPlayers, sellerClubId).filter((x) => x.role === sp.role);
  const useful = cover.length < 2 || cover.every((x) => x.rating < sp.rating);
  return Math.round(calcMarketValueJt(sp) * (useful ? 0.85 : 0.6));
}

/** Value per rupiah of fee, given how the payment is spread. */
function feeFactor(t: DealTerms, sellerClubId: string): number {
  if (t.instalments <= 0) return 1;
  const up = t.upfrontPct / 100;
  const d = 1 - monthlyDiscount(sellerClubId);
  let later = 0;
  for (let i = 1; i <= t.instalments; i++) later += Math.pow(d, i) / t.instalments;
  return up + (1 - up) * later;
}

function extrasValueJt(t: DealTerms, p: Player, sellerClubId: string, buyerClubId: string): number {
  const bonus = t.addOns.reduce((a, x) => a + x.amountJt * addOnChance(x.kind, buyerClubId, p) * 0.85, 0);
  const age = p.age ?? 21;
  const resale = (t.sellOnPct / 100) * calcMarketValueJt(p) * (age <= 20 ? 0.5 : age <= 23 ? 0.3 : 0.12);
  const sp = t.swapPlayerId ? STATE.worldPlayers.find((x) => x.id === t.swapPlayerId) ?? STATE.roster.find((x) => x?.id === t.swapPlayerId) : null;
  return bonus + resale + (sp ? swapCreditJt(sp, sellerClubId) : 0);
}

/** The whole package in today's money, seen by the selling club. */
export function dealValueJt(t: DealTerms, p: Player, sellerClubId: string, buyerClubId: string): number {
  return Math.round(t.feeJt * feeFactor(t, sellerClubId) + extrasValueJt(t, p, sellerClubId, buyerClubId));
}

/** Fee that makes the package worth `targetJt` without touching the rest of it. */
export function feeForValueJt(targetJt: number, t: DealTerms, p: Player, sellerClubId: string, buyerClubId: string): number {
  return Math.max(0, Math.ceil((targetJt - extrasValueJt(t, p, sellerClubId, buyerClubId)) / feeFactor(t, sellerClubId) / 10) * 10);
}

/** Bring a form's raw numbers within the rules. */
export function cleanTerms(t: DealTerms): DealTerms {
  const feeJt = Math.max(0, Math.round(t.feeJt) || 0);
  const instalments = Math.min(MAX_INSTALMENTS, Math.max(0, Math.round(t.instalments) || 0));
  return {
    feeJt,
    instalments,
    upfrontPct: instalments ? Math.min(90, Math.max(MIN_UPFRONT, Math.round(t.upfrontPct) || 100)) : 100,
    addOns: t.addOns.map((a) => ({ kind: a.kind, amountJt: Math.max(0, Math.round(a.amountJt) || 0) })).filter((a) => a.amountJt > 0),
    sellOnPct: Math.min(30, Math.max(0, Math.round(t.sellOnPct) || 0)),
    swapPlayerId: t.swapPlayerId || null
  };
}
