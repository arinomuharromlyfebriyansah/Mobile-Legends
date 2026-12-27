import type { Player } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { STATE } from '../core/state';
import { dealFor } from '../engine/deals';
import { calcMarketValueJt, fmtJt } from '../engine/financeEngine';
import { askingPriceJt, listingReaction, listPlayer, unlistPlayer } from '../engine/transferList';
import { ratingValue, roleTag } from './components/primitives';
import { registerActions } from './events';
import { icon } from './icons';
import { demotionCost, PROMISED_ROLES, roleExpectation, roleOf, setSquadRole, type PromisedRole } from '../engine/squadRole';
import { closeModal, openModal, refreshProfile } from './modals';

/** Putting our own players up for sale, by hand and with a price. */

export function listButton(p: Player, cls = 'btn-sm'): string {
  return `<button type="button" class="${cls}" data-action="list-open" data-player-id="${p.id}">${p.transferListed ? L('Ubah daftar jual', 'Edit listing') : L('Masukkan daftar jual', 'Put up for sale')}</button>`;
}

export function roleButton(p: Player, cls = 'btn-sm'): string {
  return p.contract && !p.contract.isLoan ? `<button type="button" class="${cls}" data-action="role-open" data-player-id="${p.id}">${L('Ubah peran', 'Change role')}</button>` : '';
}

function openRole(p: Player): void {
  const now = roleOf(p);
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${L(`Peran ${p.baseName}`, `Role of ${p.baseName}`)}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <div class="role-list">
      ${PROMISED_ROLES.map((r) => {
        const c = demotionCost(p, r);
        return `<button type="button" class="opt-btn role-opt ${r === now ? 'active' : ''}" data-action="role-set" data-player-id="${p.id}" data-role="${r}" aria-pressed="${r === now}"><b>${r === 'SUB' ? L('Cadangan atau prospek', 'Reserve or prospect') : squadRoleName(r, 0)}${r === now ? ` <em class="txt-sec">${L('sekarang', 'now')}</em>` : ''}</b><small>${roleExpectation(r)}${c.morale ? ` ${L(`Dia kecewa sekali saja: morale ${c.morale}, hubungan ${c.rapport}.`, `He is disappointed once: morale ${c.morale}, rapport ${c.rapport}.`)}` : ''}</small></button>`;
      }).join('')}
    </div>
    <p class="deal-hint">${L('Peran tidak mengubah susunan. Itu janji tentang seberapa sering dia bermain.', 'A role does not change the line-up. It is a promise about how often he plays.')}</p>`);
}

export function listedTag(p: Player): string {
  return p.transferListed ? `<span class="tag red">${L('Dijual', 'For sale')}</span>` : '';
}

const ROLE_NAMES: Record<string, [string, string]> = { STARTER: ['Inti', 'Starter'], ROTATION: ['Rotasi', 'Rotation'], SUB: ['Cadangan', 'Reserve'], ACADEMY: ['Akademi', 'Academy'] };

/** Role promised in the contract. Being for sale is shown separately. */
export function squadRoleName(role: string | undefined, slot: number): string {
  const [id, en] = ROLE_NAMES[role ?? ''] ?? ROLE_NAMES[slot < 5 ? 'STARTER' : 'SUB'];
  return L(id, en);
}

function openListing(p: Player): void {
  const value = calcMarketValueJt(p);
  const hurt = !p.transferListed && listingReaction(p) === 'HURT';
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${L(`Jual ${p.baseName}`, `Sell ${p.baseName}`)}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <div class="modal-form-box">
      <div class="form-field">
        <label class="lbl-sm" for="listAsk">${L('Harga yang kamu minta (Rp juta)', 'Asking price (Rp million)')}</label>
        <input id="listAsk" name="listAsk" type="number" inputmode="numeric" min="10" max="20000" value="${askingPriceJt(p)}" class="form-input" />
      </div>
    </div>
    <p class="deal-hint">${L(`Nilai pasarnya ${fmtJt(value)}. Harga di bawah itu menarik lebih banyak klub, harga jauh di atasnya membuat mereka diam.`, `His market value is ${fmtJt(value)}. A lower price draws more clubs, a much higher one keeps them away.`)}</p>
    ${
      hurt
        ? `<p class="deal-warn">${icon('alert', 13)} ${L('Dia tidak meminta dijual, jadi dia akan kecewa.', 'He did not ask to be sold and will be hurt.')}</p>`
        : p.transferListed
          ? ''
          : `<p class="deal-hint">${L('Dia memang ingin pergi, jadi dia akan lega.', 'He wants to leave, so he will be relieved.')}</p>`
    }
    ${STATE.offSeason ? '' : `<p class="deal-hint">${L('Bursa sedang tutup. Klub lain mulai menawar saat bursa dibuka.', 'The window is closed. Clubs can bid once it opens.')}</p>`}
    <div class="modal-footer-actions">
      ${p.transferListed ? `<button type="button" class="btn-sm" data-action="list-remove" data-player-id="${p.id}">${L('Keluarkan dari daftar jual', 'Take off the list')}</button>` : `<button type="button" class="btn-sm" data-action="modal-close">${L('Batal', 'Cancel')}</button>`}
      <button type="button" class="btn-primary" data-action="list-save" data-player-id="${p.id}">${p.transferListed ? L('Simpan harga', 'Save price') : L('Masukkan daftar jual', 'Put up for sale')}</button>
    </div>`);
}

/** Squad page, "Daftar jual": every player with his value. Listing is done in Tactics or on his profile. */
export function renderTransferList(): string {
  const rows = STATE.roster.filter((p): p is Player => Boolean(p)).map((p) => ({ p, slot: STATE.roster.indexOf(p) })).sort((a, b) => Number(Boolean(b.p.transferListed)) - Number(Boolean(a.p.transferListed)) || a.slot - b.slot);
  const listed = rows.filter((r) => r.p.transferListed).length;
  const line = ({ p, slot }: (typeof rows)[number]): string => {
    const d = dealFor(p.id);
    return `
      <li class="today-item listing-item">
        <div class="today-text">
          <span class="listing-name">${roleTag(p.role, slot >= 5)} <button type="button" class="link-btn" data-action="dash-open-player" data-slot="${slot}">${p.baseName}</button> ${ratingValue(p.rating)} ${listedTag(p)}</span>
          <span class="txt-sec num">${p.transferListed ? `${L('Kamu minta', 'You ask')} ${fmtJt(askingPriceJt(p))}, ${L('nilai pasar', 'value')} ${fmtJt(calcMarketValueJt(p))}` : `${L('Nilai pasar', 'Value')} ${fmtJt(calcMarketValueJt(p))}`}</span>
        </div>
        <span class="txt-sec">${p.contract?.isLoan ? L('Pinjaman', 'On loan') : d ? L(`Ada pembicaraan dengan ${d.clubName}`, `In talks with ${d.clubName}`) : ''}</span>
      </li>`;
  };
  return `
    <div class="subtab-info-bar"><span class="txt-sec">${
      listed
        ? L(`${listed} pemain ditawarkan ke klub lain. Ubah lewat kartu pemain di Taktik.`, `${listed} on offer. Change it on the player card in Tactics.`)
        : L('Belum ada pemain yang kamu tawarkan. Tawarkan lewat kartu pemain di Taktik.', 'Nobody is on offer. Offer someone on the player card in Tactics.')
    }</span></div>
    <ul class="today-list">${rows.map(line).join('')}</ul>`;
}

const player = (el: HTMLElement): Player | null => STATE.roster.find((x) => x?.id === el.dataset.playerId) ?? null;

registerActions({
  'role-open': (el) => {
    const p = player(el);
    if (p) openRole(p);
  },
  'role-set': (el) => {
    setSquadRole(el.dataset.playerId ?? '', el.dataset.role as PromisedRole);
    void autoSaveCareer();
    closeModal();
    refreshProfile('[data-action="role-open"]');
  },
  'list-open': (el) => {
    const p = player(el);
    if (p) openListing(p);
  },
  'list-save': (el) => {
    const p = player(el);
    const ask = Number((document.getElementById('listAsk') as HTMLInputElement | null)?.value) || 0;
    if (!p) return;
    closeModal();
    listPlayer(p.id, ask || undefined);
    void autoSaveCareer();
  },
  'list-remove': (el) => {
    const p = player(el);
    if (!p) return;
    closeModal();
    unlistPlayer(p.id);
    void autoSaveCareer();
  }
});
