import type { Player } from '../types';
import { promisedWageJt } from '../engine/playerFuture';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { fmtDay } from '../engine/calendar';
import { contractSeasons, expiredPlayers, isExpired } from '../engine/contracts';
import { fmtJt, renewalAskJt } from '../engine/financeEngine';
import { windowDaysLeft } from '../engine/transferEngine';
import { icon } from './icons';
import { ratingValue, roleTag } from './components/primitives';

/** How long a contract still runs, and the way to renew it, wherever a player is shown. */

/** "Habis" when the player leaves at the end of the window, otherwise the seasons left. */
export function contractLeft(seasons: number): string {
  if (seasons <= 0) return `<span class="txt-loss txt-bold">${L('Habis', 'Expired')}</span>`;
  const cls = seasons === 1 ? 'txt-warn txt-bold' : 'txt-sec';
  return `<span class="${cls} num">${seasons} ${L('musim', 'yr')}</span>`;
}

export function renewButton(slot: number, primary = false): string {
  return `<button type="button" class="${primary ? 'btn-primary' : 'btn-sm dt-act-btn'}" data-action="fin-renew" data-slot="${slot}">${L('Perpanjang', 'Renew')}</button>`;
}

/** What happens to him without a new contract. Empty when nothing is urgent. */
export function expiryNote(p: Player): string {
  if (isExpired(p) && STATE.offSeason) {
    const day = fmtDay(STATE.calDay + windowDaysLeft(), true);
    return L(`Kontraknya sudah habis. Tanpa perpanjangan, dia pergi gratis setelah ${day}.`, `His contract is over. Without a new one he leaves for free after ${day}.`);
  }
  if (isExpired(p)) return L('Kontraknya sudah habis. Dia bisa pergi gratis pada bursa berikutnya.', 'His contract is over. He can leave for free in the next window.');
  if (!p.contract?.isLoan && contractSeasons(p) === 1) return L(`Kontraknya habis setelah Season ${STATE.seasonNum}.`, `His contract ends after Season ${STATE.seasonNum}.`);
  return '';
}

function row(id: string): string {
  const slot = STATE.roster.findIndex((p) => p?.id === id);
  const p = slot >= 0 ? STATE.roster[slot]! : STATE.worldPlayers.find((x) => x.id === id);
  if (!p) return '';
  const gone = slot < 0;
  const done = !gone && contractSeasons(p) > 1 && promisedWageJt(p) === null;
  return `
    <li class="today-item">
      <div class="today-text">
        <span>${roleTag(p.role)} <span class="txt-bold">${p.baseName}</span> <span class="num">${ratingValue(p.rating)}</span></span>
        <span class="txt-sec">${gone ? L('Sudah tidak di skuadmu', 'No longer in your squad') : `${contractLeft(contractSeasons(p))}, ${promisedWageJt(p) === null ? L('meminta sekitar', 'asks about') : L('kamu janjikan minimal', 'you promised at least')} ${fmtJt(renewalAskJt(p))}/${L('bulan', 'month')}`}</span>
      </div>
      ${gone ? '' : `<div class="today-actions">${done ? `<span class="tag green">${L('Aman', 'Settled')}</span>` : renewButton(slot, isExpired(p))}</div>`}
    </li>`;
}

/** Under a letter about contracts that run out. */
export function renderContractLetter(ids: string[]): string {
  return `<section class="deal-card"><ul class="today-list">${ids.map(row).join('')}</ul></section>`;
}

/** On the transfer tile while somebody can still leave for free. */
export function renderExpiredList(): string {
  const list = expiredPlayers();
  if (!list.length) return '';
  return `
    <h3 class="lbl-sm promise-head">${icon('alert', 13)} ${L('Kontrak habis, bisa pergi gratis', 'Out of contract, can leave for free')}</h3>
    <ul class="today-list">${list.map((p) => row(p.id)).join('')}</ul>`;
}
