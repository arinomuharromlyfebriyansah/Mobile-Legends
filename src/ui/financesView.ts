import { squadCount } from '../engine/lineup';
import { LIST_SIZE } from '../engine/mplList';
import { promiseDeadline, promiseOf } from '../engine/playerFuture';
import { autoSaveCareer } from '../core/persistence';
import type { Player, SquadRoleType } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import {
  calcCurrentMonthlyWageBillJt, payroll,
  bonusCreditJt,
  calcExpectedWageJt, renewalAskJt,
  calcMarketValueJt,
  ensureClubFinances,
  fmtJt,
  getPlayerMonthlyWageJt,
  renewPlayerContract
} from '../engine/financeEngine';
import { natFlag } from '../engine/ovr';
import {
  nextSortState,
  renderDataTable,
  type DataTableColumn,
  type SortDir,
  type TableSortState
} from './components/dataTable';
import { ratingValue, roleTag, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { squadRoleName } from './listingView';
import { contractLeft, expiryNote } from './contractView';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { renderPaymentsTile } from './transferView';
import { closeModal, getSelectedPlayerId, openModal, openPlayerProfileModal } from './modals';

interface FinanceContractRow {
  player: Player;
  slotIdx: number;
  slotLabel: string;
  wageJt: number;
  seasonsLeft: number;
  isLoan: boolean;
  marketValJt: number;
  squadRole: string;
}

let financeContractSort: TableSortState = { key: 'seasons', dir: 'asc' };
let financesBindingsReady = false;

export function initFinancesBindings(): void {
  if (financesBindingsReady) return;
  financesBindingsReady = true;

  registerActions({
    'fin-open-player': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) openPlayerProfileModal(slot);
    },
    'fin-renew': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) openRenewContractModal(slot);
    },
    'fin-modal-close': () => {
      closeModal();
    },
    'fin-renew-submit': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) confirmRenewContractForm(slot);
    },
    'fin-sort': (el) => {
      const col = el.dataset.col;
      const defDir = (el.dataset.defaultDir as SortDir | undefined) || 'desc';
      if (!col) return;
      financeContractSort = nextSortState(financeContractSort, col, defDir);
      requestRender();
    }
  });
}

export function handleFinanceTableSort(col: string, defDir: SortDir): void {
  financeContractSort = nextSortState(financeContractSort, col, defDir);
  requestRender();
}

export function renderFinancesTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `
      <section class="page-panel">
        ${renderTileEmpty(
          L('Sistem Keuangan IDR lengkap tersedia di Mode Career MPL ID S18+.', 'Full IDR Club Finances are available in Career Mode MPL ID S18+.')
        )}
      </section>
    `;
  }

  const fin = ensureClubFinances();
  const wageBill = calcCurrentMonthlyWageBillJt(payroll());
  const wagePct = clamp(Math.round((wageBill / Math.max(1, fin.wageBudgetMonthlyJt)) * 100), 0, 100);
  const wageOver = wageBill > fin.wageBudgetMonthlyJt;
  const selectedId = getSelectedPlayerId();

  const rows: FinanceContractRow[] = [];
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    rows.push({
      player: p,
      slotIdx: idx,
      slotLabel: idx < 5 ? ROLES[idx] : `SUB ${idx - 4}`,
      wageJt: getPlayerMonthlyWageJt(p),
      seasonsLeft: p.contract?.seasonsLeft ?? 1,
      isLoan: Boolean(p.contract?.isLoan),
      marketValJt: calcMarketValueJt(p),
      squadRole: squadRoleName(p.contract?.squadRole, idx)
    });
  });

  const contractCols: DataTableColumn<FinanceContractRow>[] = [
    {
      key: 'slot',
      label: 'Slot',
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (r) => r.slotIdx,
      render: (r) => roleTag(r.slotLabel, r.slotIdx >= 5)
    },
    {
      key: 'name',
      label: L('Pemain', 'Player'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (r) => r.player.baseName,
      render: (r) => `
        <div class="dt-player-cell">
          ${natFlag(r.player.nationality)}
          <button type="button" class="link-btn dt-player-name" data-action="fin-open-player" data-slot="${r.slotIdx}">${r.player.baseName}</button>
          ${r.isLoan ? `<span class="tag purple">LOAN ${r.player.contract?.wageSplitPct ?? 75}%</span>` : ''}
        </div>
      `
    },
    {
      key: 'ovr',
      label: 'OVR',
      numeric: true,
      sortable: true,
      sortValue: (r) => r.player.rating,
      render: (r) => ratingValue(r.player.rating)
    },
    {
      key: 'marketVal',
      label: L('Nilai Pasar', 'Market Val'),
      numeric: true,
      sortable: true,
      sortValue: (r) => r.marketValJt,
      render: (r) => `<span class="txt-sec">${fmtJt(r.marketValJt)}</span>`
    },
    {
      key: 'wage',
      label: L('Gaji/Bln', 'Wage/Mo'),
      numeric: true,
      sortable: true,
      sortValue: (r) => r.wageJt,
      render: (r) => `<span class="txt-bold">${fmtJt(r.wageJt)}</span>`
    },
    {
      key: 'seasons',
      label: L('Sisa', 'Left'),
      numeric: true,
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (r) => r.seasonsLeft,
      render: (r) => {
        return contractLeft(r.seasonsLeft);
      }
    },
    {
      key: 'role',
      label: L('Peran', 'Role'),
      sortable: true,
      sortValue: (r) => r.squadRole,
      render: (r) => `<span class="txt-sec">${r.squadRole}</span>`
    },
    {
      key: 'actions',
      label: L('Aksi', 'Action'),
      align: 'right',
      render: (r) =>
        r.isLoan
          ? `<span class="txt-muted num">${r.player.contract?.optionToBuyIDR ? `Opt: ${fmtJt(Math.round(r.player.contract.optionToBuyIDR / 1_000_000))}` : 'Loan'}</span>`
          : `<button type="button" class="btn-sm dt-act-btn" data-action="fin-renew" data-slot="${r.slotIdx}">${icon('edit', 12)} ${L('Perpanjang', 'Renew')}</button>`
    }
  ];

  const balanceTile = renderTile({
    title: L('Saldo Kas Klub', 'Club Cash Balance'),
    iconName: 'wallet',
    size: 's',
    body: `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main ${fin.balanceJt >= 0 ? 'txt-win' : 'txt-loss'}">${fmtJt(fin.balanceJt)}</div>
      </div>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-lbl">${L('Pemasukan Musim', 'Season Income')}</span>
          <span class="kv-val txt-win">+${fmtJt(fin.seasonIncomeJt)}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Pengeluaran Musim', 'Season Expense')}</span>
          <span class="kv-val txt-loss">-${fmtJt(fin.seasonExpenseJt)}</span>
        </div>
      </div>
    `
  });

  const transferTile = renderTile({
    title: L('Transfer & Profil Klub', 'Transfer & Club Profile'),
    iconName: 'briefcase',
    size: 's',
    body: `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main txt-warn">${fmtJt(fin.transferBudgetJt)}</div>
        <div class="tile-kpi-sub">${L('Budget', 'Budget')}</div>
      </div>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-lbl">${L('Prestise / Fanbase', 'Prestige / Fanbase')}</span>
          <span class="kv-val">${fin.prestige} / ${fin.fanbase}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Terdaftar di MPL', 'MPL list')}</span>
          <span class="kv-val">${squadCount()}/${LIST_SIZE}</span>
        </div>
      </div>
    `
  });

  const wageTile = renderTile({
    title: L('Anggaran Gaji & Prize Pool', 'Wage Cap & Prize Pool'),
    iconName: 'barChart',
    size: 'm6',
    accent: wageOver ? 'loss' : 'none',
    body: `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main ${wageOver ? 'txt-loss' : ''}">${fmtJt(wageBill)} <span class="tile-kpi-sub">/ ${fmtJt(fin.wageBudgetMonthlyJt)}</span></div>
        <div class="tile-kpi-sub ${wageOver ? 'txt-loss' : 'txt-win'}">${L('6 Bln:', '6-Mo:')} ${fmtJt(wageBill * 6)}</div>
      </div>
      <div class="tile-bar-block">
        ${statBar(wagePct, wageOver ? 'loss' : 'accent', L('Pemakaian batas gaji', 'Wage cap usage'))}
      </div>
      <div class="fin-prize-line num">
        <span class="txt-bold">${L('Hadiah MPL ID (Total Rp 4,86 M):', 'MPL ID Prize Pool (Rp 4.86M):')}</span>
        1st Rp 1,30 M · 2nd Rp 917 Jt · 3rd Rp 651 Jt · 4th Rp 490 Jt · 5–6th Rp 350 Jt · 7–9th Rp 231–238 Jt
      </div>
    `
  });

  const contractsTile = renderTile({
    title: L('Pelacak Kontrak & Perpanjangan Skuad', 'Squad Contracts & Renewal Tracker'),
    iconName: 'fileText',
    size: 'full',
    action: `<span class="txt-muted num">${L('Kontrak habis: pergi gratis saat bursa ditutup', 'Expired: leaves for free when the window closes')}</span>`,
    body: renderDataTable<FinanceContractRow>({
      tableId: 'fin_contracts',
      columns: contractCols,
      rows,
      rowKey: (r) => r.player.id,
      sort: financeContractSort,
      selectedKey: selectedId,
      ariaLabel: L('Tabel Kontrak Keuangan Skuad', 'Squad Financial Contracts Table'),
      emptyText: L('Belum ada pemain dalam kontrak.', 'No players under contract.')
    })
  });

  const ledgerTile = renderTile({
    title: L('Buku Besar Transaksi Klub (IDR)', 'Club Financial Ledger (IDR)'),
    iconName: 'activity',
    size: 'full',
    action: `
      <div class="inline-row num">
        <span class="txt-win">+${fmtJt(fin.seasonIncomeJt)}</span>
        <span class="txt-muted">·</span>
        <span class="txt-loss">-${fmtJt(fin.seasonExpenseJt)}</span>
      </div>
    `,
    body:
      fin.ledger.length === 0
        ? renderTileEmpty(L('Belum ada transaksi tercatat.', 'No transactions logged yet.'))
        : `
        <div class="ledger-list">
          ${fin.ledger
            .map(
              (e) => `
            <div class="ledger-row ${e.type === 'INCOME' ? 'ledger-in' : 'ledger-out'}">
              <span class="ledger-desc">
                <span class="ledger-day num">${e.dayLabel}</span>
                <span>${stripEmoji(L(e.labelId, e.labelEn))}</span>
              </span>
              <span class="ledger-amt num ${e.type === 'INCOME' ? 'txt-win' : 'txt-loss'}">
                ${e.type === 'INCOME' ? '+' : '-'}${fmtJt(e.amountJt)}
              </span>
            </div>
          `
            )
            .join('')}
        </div>
      `
  });

  return `
    <div class="tile-grid">
      ${balanceTile}
      ${transferTile}
      ${wageTile}
      ${renderPaymentsTile()}
      ${contractsTile}
      ${ledgerTile}
    </div>
  `;
}

export function openRenewContractModal(rosterIdx: number, feedbackMsg = ''): void {
  const p = STATE.roster[rosterIdx];
  if (!p) return;
  const curWage = getPlayerMonthlyWageJt(p);
  const curRole: SquadRoleType = p.contract?.squadRole || (rosterIdx < 5 ? 'STARTER' : 'ROTATION');
  const ask = renewalAskJt(p, curRole);
  const suggestWage = Math.max(curWage, ask);
  const note = expiryNote(p);
  const open = promiseOf(p.id);
  const promise = open?.kind === 'CONTRACT' ? open : null;
  const credit = bonusCreditJt(p);

  const html = `
    <div class="modal-head">
      <h2 class="modal-title">${icon('edit', 16)} <span>${L(`Perpanjangan kontrak ${p.baseName}`, `Contract Renewal — ${p.baseName}`)}</span></h2>
      <button type="button" class="btn-icon" data-action="fin-modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="modal-subline num">
      ${p.role} · OVR ${ratingValue(p.rating)} (PA ${p.potential ?? p.rating}) · ${L('Usia', 'Age')} ${p.age ?? 20} ·
      ${promise ? L('Kamu janjikan minimal', 'You promised at least') : L('Meminta sekitar', 'Asks about')} <span class="txt-info txt-bold">${fmtJt(ask)}/${L('bln', 'mo')}</span>
    </p>
    ${promise ? `<p class="deal-warn">${icon('alert', 13)} ${L(`Kamu menjanjikan kontrak baru dengan gaji minimal ${fmtJt(promise.need)}/bln ${promiseDeadline(promise)}. Tawaran di bawah itu pasti ditolak.`, `You promised a new contract worth at least ${fmtJt(promise.need)}/mo ${promiseDeadline(promise)}. He turns down anything lower.`)}</p>` : ''}
    ${note ? `<p class="deal-warn">${icon('alert', 13)} ${note}</p>` : ''}
    ${feedbackMsg ? `<div class="modal-feedback">${stripEmoji(feedbackMsg)}</div>` : ''}
    <div class="modal-form-box">
      <div class="grid-2">
        <div class="form-field">
          <label class="lbl-sm" for="renewWageInput">${L('Tawaran Gaji Bulanan (Rp Jt)', 'Monthly Wage Offer (IDR Jt)')}</label>
          <input id="renewWageInput" name="renewWage" type="number" min="10" max="999" value="${suggestWage}" class="form-input" />
        </div>
        <div class="form-field">
          <label class="lbl-sm" for="renewSeasonsSelect">${L('Durasi Kontrak (1–4 Musim)', 'Contract Length (1–4 Seasons)')}</label>
          <select id="renewSeasonsSelect" name="renewSeasons" class="form-input">
            <option value="1">1 ${L('Musim', 'Season')}</option>
            <option value="2" selected>2 ${L('Musim', 'Seasons')}</option>
            <option value="3">3 ${L('Musim', 'Seasons')}</option>
            <option value="4">4 ${L('Musim', 'Seasons')}</option>
          </select>
        </div>
      </div>
      <div class="form-field mt-12">
        <label class="lbl-sm" for="renewRoleSelect">${L('Janji Peran Skuad', 'Squad Role Promise')}</label>
        <select id="renewRoleSelect" name="renewRole" class="form-input">
          <option value="STARTER" ${curRole === 'STARTER' ? 'selected' : ''}>${L('Inti: berharap jadi pilihan utama', 'Starter: expects to play')}</option>
          <option value="ROTATION" ${curRole === 'ROTATION' ? 'selected' : ''}>${L('Rotasi: berharap sesekali bermain', 'Rotation: expects to play now and then')}</option>
          <option value="SUB" ${curRole === 'SUB' ? 'selected' : ''}>${L('Cadangan atau prospek: tidak menuntut main', 'Reserve or prospect: demands nothing')}</option>
        </select>
      </div>
    </div>
    <p class="deal-hint">${L('Bonus tanda tangan sebesar 1,1 kali gaji bulanan dibayar saat dia setuju.', 'A signing bonus of 1.1 monthly wages is paid when he agrees.')}${credit ? ` ${L(`${fmtJt(credit)} yang sudah kamu bayar untuk kontrak di bawah janji dipotong dari bonus ini.`, `The ${fmtJt(credit)} you already paid for a contract below the promise is taken off this bonus.`)}` : ''}${STATE.offSeason ? '' : ` ${L('Musim yang sedang berjalan ikut dihitung.', 'The current season counts as the first one.')}`}</p>
    <div class="modal-footer-actions">
      <button type="button" class="btn-sm" data-action="fin-modal-close">${L('Batal', 'Cancel')}</button>
      <button type="button" class="btn-primary" data-action="fin-renew-submit" data-slot="${rosterIdx}">${icon('check', 14)} ${L('Ajukan Kontrak Baru', 'Submit Renewal Offer')}</button>
    </div>
  `;
  openModal(html);
}

export function confirmRenewContractForm(rosterIdx: number): void {
  const wageEl = document.getElementById('renewWageInput') as HTMLInputElement | null;
  const seasEl = document.getElementById('renewSeasonsSelect') as HTMLSelectElement | null;
  const roleEl = document.getElementById('renewRoleSelect') as HTMLSelectElement | null;
  const wage = parseInt(wageEl?.value || '40', 10) || 40;
  const seasons = parseInt(seasEl?.value || '2', 10) || 2;
  const role = (roleEl?.value || 'STARTER') as SquadRoleType;

  const res = renewPlayerContract(rosterIdx, wage, seasons, role);
  if (res.ok) {
    void autoSaveCareer();
    openModal(`
      <div class="modal-head">
        <h2 class="modal-title">${L('Kontrak ditandatangani', 'Contract signed')}</h2>
        <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
      </div>
      <p class="cont-text">${stripEmoji(res.msg)}</p>
      <div class="modal-footer-actions"><button type="button" class="btn-primary" data-action="modal-close">${L('Selesai', 'Done')}</button></div>`);
  } else {
    openRenewContractModal(rosterIdx, res.msg);
  }
}
