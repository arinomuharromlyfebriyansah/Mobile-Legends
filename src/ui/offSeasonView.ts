import { estOvr, estPa } from '../engine/scouting';
import { scoutOvrCell, scoutPaCell } from './components/scoutDisplay';
import type { Player, SquadRoleType, TransferNegotiationState } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { fmtDay } from '../engine/calendar';
import { getSeasonCalendar } from '../engine/seasonCalendar';
import { openClubInfo } from '../engine/clubInfoEngine';
import {
  calcCurrentMonthlyWageBillJt,
  calcMarketValueJt,
  ensureClubFinances,
  fmtJt,
  getPlayerMonthlyWageJt
} from '../engine/financeEngine';
import { checkImportQuota, natFlag } from '../engine/ovr';
import {
  acceptIncomingOffer,
  cancelTransferNegotiation,
  counterIncomingOffer,
  nextMarketDay,
  rejectIncomingOffer,
  returnLoanPlayer,
  setOffSeasonFilter,
  skipOffSeasonTo,
  startTransferNegotiation,
  submitClubOffer,
  submitContractOffer,
  submitLoanOffer,
  triggerLoanBuyout,
  triggerReleaseClause
} from '../engine/transferEngine';
import {
  nextSortState,
  renderDataTable,
  type DataTableColumn,
  type SortDir,
  type TableSortState
} from './components/dataTable';
import { ratingValue, roleTag } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { openRenewContractModal } from './financesView';
import { icon, stripEmoji } from './icons';
import { openWorldPlayerModal } from './modals';

let offSeasonMarketSort: TableSortState = { key: 'ovr', dir: 'desc' };
let offSeasonBindingsReady = false;

export function handleOffSeasonTableSort(col: string, defDir: SortDir): void {
  offSeasonMarketSort = nextSortState(offSeasonMarketSort, col, defDir);
  requestRender();
}

export function initOffSeasonBindings(): void {
  if (offSeasonBindingsReady) return;
  offSeasonBindingsReady = true;

  registerActions({
    'off-skip': (el) => {
      skipOffSeasonTo(Number(el.dataset.day));
      void autoSaveCareer();
    },
    'off-loan-buyout': (el) => {
      const pid = el.dataset.playerId;
      if (pid) triggerLoanBuyout(pid);
    },
    'off-loan-return': (el) => {
      const pid = el.dataset.playerId;
      if (pid) returnLoanPlayer(pid);
    },
    'off-neg-cancel': () => {
      cancelTransferNegotiation();
    },
    'off-neg-club-submit': () => {
      submitClubOfferFromForm();
    },
    'off-neg-clause': () => {
      triggerReleaseClause();
    },
    'off-neg-contract-submit': () => {
      submitContractOfferFromForm();
    },
    'off-neg-loan-submit': () => {
      submitLoanOfferFromForm();
    },
    'off-filter': (el) => {
      const key = el.dataset.key as 'tier' | 'role' | 'nat' | undefined;
      const val = el.dataset.val;
      if (key && val !== undefined) setOffSeasonFilter(key, val);
    },
    'off-open-player': (el) => {
      const pid = el.dataset.playerId;
      if (pid) openWorldPlayerModal(pid);
    },
    'off-open-club': (el) => {
      const cid = el.dataset.club;
      if (cid) openClubInfo(cid);
    },
    'off-start-neg': (el) => {
      const pid = el.dataset.playerId;
      const mode = (el.dataset.mode as 'PERMANENT' | 'LOAN' | undefined) || 'PERMANENT';
      if (pid) startTransferNegotiation(pid, mode);
    },
    'off-inc-accept': (el) => {
      const oid = el.dataset.offerId;
      if (oid) acceptIncomingOffer(oid);
    },
    'off-inc-counter': (el) => {
      const oid = el.dataset.offerId;
      if (oid) counterIncomingOffer(oid);
    },
    'off-inc-reject': (el) => {
      const oid = el.dataset.offerId;
      if (oid) rejectIncomingOffer(oid);
    },
    'off-renew-contract': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) openRenewContractModal(slot);
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.dataset?.offseasonSearch !== '1') return;
      const pos = el.selectionStart ?? el.value.length;
      setOffSeasonFilter('query', el.value);
      const refreshed = document.getElementById('offSeasonSearchInput') as HTMLInputElement | null;
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

function renderNegotiationPanel(neg: TransferNegotiationState): string {
  const fin = ensureClubFinances();
  const swapCandidates = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && STATE.roster.length > 5));
  const stageTitle =
    neg.mode === 'LOAN'
      ? L('NEGOSIASI PINJAMAN (1 MUSIM)', 'LOAN NEGOTIATION (1 SEASON)')
      : `TRANSFER NEGOTIATION · ${neg.stage === 'CLUB' ? 'STAGE 1: CLUB' : neg.stage === 'CONTRACT' ? 'STAGE 2: CONTRACT' : neg.stage}`;
  const statusCls = neg.stage === 'FAILED' ? 'callout-loss' : neg.stage === 'DONE' ? 'callout-win' : 'callout-info';

  return renderTile({
    title: stageTitle,
    iconName: neg.mode === 'LOAN' ? 'swap' : 'wallet',
    size: 'full',
    accent: neg.stage === 'FAILED' ? 'loss' : 'club',
    action: `<button type="button" class="btn-icon" data-action="off-neg-cancel" aria-label="${L('Tutup Negosiasi', 'Close Negotiation')}">${icon('x', 16)}</button>`,
    body: `
      <div class="neg-head-row">
        <h2 class="neg-player-title">${neg.playerName}</h2>
        <span class="txt-sec">(${neg.sellingClubName})</span>
      </div>

      <div class="match-callout ${statusCls}">
        <span class="txt-bold">${stripEmoji(L(neg.statusMsgId, neg.statusMsgEn))}</span>
      </div>

      ${
        neg.stage === 'CLUB'
          ? `
        <div class="stat-row">
          <div class="stat-pill"><div class="lbl">${L('Nilai Pasar', 'Market Value')}</div><div class="val">${fmtJt(neg.marketValueJt)}</div></div>
          <div class="stat-pill"><div class="lbl">${L('Permintaan Klub', 'Club Asking')}</div><div class="val txt-warn">${fmtJt(neg.askingPriceJt)}</div></div>
          <div class="stat-pill"><div class="lbl">Release Clause</div><div class="val txt-info">${fmtJt(neg.releaseClauseJt)}</div></div>
          <div class="stat-pill"><div class="lbl">${L('Ronde', 'Round')}</div><div class="val">${neg.round} / 3</div></div>
        </div>
        <div class="grid-2 mb-10">
          <div class="form-field">
            <label class="lbl-sm" for="negCashInput">${L('Tawaran Tunai (Rp Jt)', 'Cash Transfer Fee (IDR Jt)')}</label>
            <input id="negCashInput" class="form-input" type="number" min="0" max="${fin.transferBudgetJt}" value="${Math.min(fin.transferBudgetJt, neg.cashOfferJt)}" />
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negSwapSelect">${L('Tukar Tambah Pemain (Swap Deal)', 'Include Player Swap (Optional)')}</label>
            <select id="negSwapSelect" class="form-input">
              <option value="">— ${L('Tanpa Tukar Pemain (Tunai Saja)', 'No Swap (Cash Only)')} —</option>
              ${swapCandidates
                .map(
                  (sp) =>
                    `<option value="${sp.id}" ${neg.swapPlayerId === sp.id ? 'selected' : ''}>${sp.baseName} (${sp.role}, OVR ${sp.rating} · Credit ~${fmtJt(Math.round(calcMarketValueJt(sp) * 0.85))})</option>`
                )
                .join('')}
            </select>
          </div>
        </div>
        <div class="nm-actions">
          <button type="button" class="btn-primary" data-action="off-neg-club-submit">${icon('wallet', 14)} ${L('Kirim Tawaran ke Klub', 'Submit Club Bid')}</button>
          <button
            type="button"
            class="btn-sm"
            data-action="off-neg-clause"
            ${fin.transferBudgetJt < neg.releaseClauseJt ? `disabled title="${L('Budget transfer tidak mencukupi untuk menebus Release Clause', 'Insufficient transfer budget to trigger Release Clause')}"` : ''}
          >${icon('zap', 14)} ${L(`Tebus Release Clause (${fmtJt(neg.releaseClauseJt)})`, `Trigger Release Clause (${fmtJt(neg.releaseClauseJt)})`)}</button>
        </div>
      `
          : neg.stage === 'CONTRACT'
            ? `
        ${
          neg.rivalBid
            ? `
          <div class="match-callout callout-loss">
            <span class="txt-loss txt-bold">${icon('flame', 13)} AI BIDDING WAR</span>
            <span class="txt-sec">
              <span class="txt-bold">${neg.rivalBid.clubName}</span> (Prestige ${neg.rivalBid.prestige}) ${L('ikut menawar', 'is bidding')} <span class="txt-bold num">${fmtJt(neg.rivalBid.wageJt)}/bln</span> (${neg.rivalBid.rolePromise}). ${L('Kalahkan paket mereka agar pemain memilih klubmu.', 'Beat their offer to win the signature.')}
            </span>
          </div>
        `
            : ''
        }
        <div class="grid-2 mb-10">
          <div class="form-field">
            <label class="lbl-sm" for="negWageInput">${L('Gaji Bulanan (Rp Jt) · Ekspektasi', 'Monthly Wage (Jt) · Expected')} ~${fmtJt(neg.expectedWageJt)}</label>
            <input id="negWageInput" class="form-input" type="number" min="10" max="260" value="${neg.rivalBid ? Math.max(neg.wageOfferJt, neg.rivalBid.wageJt + 8) : neg.wageOfferJt}" />
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negBonusInput">${L('Signing Bonus (Rp Jt)', 'Signing Bonus (IDR Jt)')}</label>
            <input id="negBonusInput" class="form-input" type="number" min="0" max="1500" value="${neg.signingBonusJt}" />
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negSeasonsSelect">${L('Durasi Kontrak (1–4 Musim)', 'Contract Length (1–4 Seasons)')}</label>
            <select id="negSeasonsSelect" class="form-input">
              ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${neg.seasonsOffer === n ? 'selected' : ''}>${n} ${L('Musim', 'Seasons')}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negRoleSelect">${L('Janji Peran Skuad', 'Squad Role Promise')}</label>
            <select id="negRoleSelect" class="form-input">
              <option value="STARTER" ${neg.rolePromise === 'STARTER' ? 'selected' : ''}>Star Player / Regular Starter</option>
              <option value="ROTATION" ${neg.rolePromise === 'ROTATION' ? 'selected' : ''}>Rotation</option>
              <option value="SUB" ${neg.rolePromise === 'SUB' ? 'selected' : ''}>Prospect / Sub</option>
            </select>
          </div>
        </div>
        <button type="button" class="btn-primary btn-full" data-action="off-neg-contract-submit">
          ${icon('check', 14)} ${L(`Tanda Tangani Kontrak (${fmtJt(neg.cashOfferJt)} Fee + Bonus)`, `Submit Contract Offer (${fmtJt(neg.cashOfferJt)} Fee + Bonus)`)}
        </button>
      `
            : neg.stage === 'LOAN_TERMS'
              ? `
        <div class="grid-3 mb-10">
          <div class="form-field">
            <label class="lbl-sm" for="negLoanFeeInput">${L('Loan Fee (Rp Jt)', 'Loan Fee (IDR Jt)')}</label>
            <input id="negLoanFeeInput" class="form-input" type="number" min="0" max="${fin.transferBudgetJt}" value="${neg.loanFeeJt}" />
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negLoanSplitSelect">${L('Wage Split %', 'Wage Split %')}</label>
            <select id="negLoanSplitSelect" class="form-input">
              <option value="50" ${neg.wageSplitPct === 50 ? 'selected' : ''}>50% (${L('Patungan', 'Split')})</option>
              <option value="75" ${neg.wageSplitPct === 75 ? 'selected' : ''}>75%</option>
              <option value="100" ${neg.wageSplitPct === 100 ? 'selected' : ''}>100% (${L('Penuh', 'Full')})</option>
            </select>
          </div>
          <div class="form-field">
            <label class="lbl-sm" for="negLoanOptInput">${L('Option-to-Buy (0 = Tanpa)', 'Option-to-Buy (0 = None)')}</label>
            <input id="negLoanOptInput" class="form-input" type="number" min="0" max="6000" value="${neg.optionToBuyJt}" />
          </div>
        </div>
        <button type="button" class="btn-primary btn-full" data-action="off-neg-loan-submit">
          ${icon('swap', 14)} ${L('Ajukan Peminjaman 1 Musim', 'Submit 1-Season Loan Offer')}
        </button>
      `
              : `<button type="button" class="btn-sm" data-action="off-neg-cancel">${icon('check', 14)} ${L('Kembali ke Bursa Transfer', 'Back to Transfer Market')}</button>`
      }
    `
  });
}

export function submitClubOfferFromForm(): void {
  const cashEl = document.getElementById('negCashInput') as HTMLInputElement | null;
  const swapEl = document.getElementById('negSwapSelect') as HTMLSelectElement | null;
  const cash = parseInt(cashEl?.value || '0', 10) || 0;
  const swapId = swapEl?.value || null;
  submitClubOffer(cash, swapId);
}

export function submitContractOfferFromForm(): void {
  const wageEl = document.getElementById('negWageInput') as HTMLInputElement | null;
  const seasEl = document.getElementById('negSeasonsSelect') as HTMLSelectElement | null;
  const bonEl = document.getElementById('negBonusInput') as HTMLInputElement | null;
  const roleEl = document.getElementById('negRoleSelect') as HTMLSelectElement | null;
  const wage = parseInt(wageEl?.value || '40', 10) || 40;
  const seasons = parseInt(seasEl?.value || '2', 10) || 2;
  const bonus = parseInt(bonEl?.value || '0', 10) || 0;
  const role = (roleEl?.value || 'STARTER') as SquadRoleType;
  submitContractOffer(wage, seasons, bonus, role);
}

export function submitLoanOfferFromForm(): void {
  const feeEl = document.getElementById('negLoanFeeInput') as HTMLInputElement | null;
  const splitEl = document.getElementById('negLoanSplitSelect') as HTMLSelectElement | null;
  const optEl = document.getElementById('negLoanOptInput') as HTMLInputElement | null;
  const fee = parseInt(feeEl?.value || '50', 10) || 50;
  const split = parseInt(splitEl?.value || '75', 10) || 75;
  const opt = parseInt(optEl?.value || '0', 10) || 0;
  submitLoanOffer(fee, split, opt);
}

export function renderOffSeasonScreen(): string {
  const os = STATE.offSeason;
  if (!os) return '';
  const fin = ensureClubFinances();
  const quota = checkImportQuota(STATE.roster);
  const wageBill = calcCurrentMonthlyWageBillJt(STATE.roster);
  const f = os.marketFilter;
  const q = f.query.trim().toLowerCase();
  const myIds = new Set(STATE.roster.filter((p): p is Player => p !== null).map((p) => p.id));

  const marketList = STATE.worldPlayers.filter((p) => {
    if (myIds.has(p.id)) return false;
    if (f.tier === 'WONDERKID' && !p.isWonderkid) return false;
    else if (f.tier === 'EXPIRING' && (p.contract?.seasonsLeft ?? 2) > 1) return false;
    else if (
      f.tier === 'LOANABLE' &&
      (p.tier === 'LFT' || (p.tier === 'MPL' && p.contract?.squadRole === 'STARTER' && p.rating > 83 && !p.transferListed))
    )
      return false;
    else if (!['ALL', 'WONDERKID', 'EXPIRING', 'LOANABLE'].includes(f.tier) && p.tier !== f.tier) return false;
    if (f.role !== 'ALL' && p.role !== f.role) return false;
    if (f.nat !== 'ALL' && (p.nationality ?? 'ID') !== f.nat) return false;
    if (q && !p.baseName.toLowerCase().includes(q) && !p.orgName.toLowerCase().includes(q)) return false;
    return true;
  });

  const pendingLoans = os.loanReviews.filter((r) => !r.resolved);
  const pendingIncoming = os.incomingOffers.filter((o) => o.status === 'PENDING');

  const dateOf = (day: number): number => STATE.calDay - os.day + day;
  const market = nextMarketDay();
  const cal = getSeasonCalendar(os.toSeason);
  const heroTile = renderTile({
    title: L(`Bursa transfer Season ${os.toSeason}`, `Season ${os.toSeason} transfer window`),
    iconName: 'swap',
    size: 'full',
    accent: 'club',
    action: `
      <div class="nm-actions">
        ${
          market && market > os.day + 1 && market < os.maxDays
            ? `<button type="button" class="btn-sm" data-action="off-skip" data-day="${market}">${icon('skipForward', 14)} ${L('Lompat ke kabar berikutnya', 'Skip to the next news')}, ${fmtDay(dateOf(market))}</button>`
            : ''
        }
        ${
          os.day < os.maxDays
            ? `<button type="button" class="btn-sm" data-action="off-skip" data-day="${os.maxDays}">${icon('skipForward', 14)} ${L('Lompat ke hari terakhir', 'Skip to deadline day')}, ${fmtDay(dateOf(os.maxDays))}</button>`
            : ''
        }
      </div>
    `,
    body: `
      <h1 class="page-title">${STATE.config.teamName} — ${L('Bursa Transfer & Perpanjangan Kontrak', 'Transfer Market & Contract Hub')}</h1>
      <p class="page-subtitle off-hero-sub">
        ${
          os.day < os.maxDays
            ? L(`Ditutup ${fmtDay(dateOf(os.maxDays), true)}, ${os.maxDays - os.day} hari lagi.`, `Closes ${fmtDay(dateOf(os.maxDays), true)}, in ${os.maxDays - os.day} days.`)
            : L('Hari terakhir bursa. Setelah hari ini roster dikunci.', 'Deadline day. Rosters are locked after today.')
        }
        ${L(`Pramusim dimulai ${fmtDay(0, true)}, musim reguler ${fmtDay(cal.regularStart, true)}.`, `Pre-season starts ${fmtDay(0, true)}, the regular season ${fmtDay(cal.regularStart, true)}.`)}
      </p>

      <div class="stat-row off-kpi-row">
        <div class="stat-pill"><div class="lbl">Transfer Budget</div><div class="val txt-warn">${fmtJt(fin.transferBudgetJt)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Gaji Bulanan', 'Monthly Wages')}</div><div class="val">${fmtJt(wageBill)} / ${fmtJt(fin.wageBudgetMonthlyJt)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Kuota Impor', 'Import Quota')}</div><div class="val ${quota.ok ? 'txt-win' : 'txt-loss'}">${quota.starterForeign}/2 Starter · ${quota.totalForeign}/3</div></div>
        <div class="stat-pill"><div class="lbl">${L('Skuad Utama', 'First Team')}</div><div class="val">${STATE.roster.length} / 8</div></div>
        <div class="stat-pill"><div class="lbl">${L('Prestise', 'Prestige')}</div><div class="val">${fin.prestige}</div></div>
      </div>
    `
  });

  const loanReviewTile =
    pendingLoans.length > 0
      ? renderTile({
          title: L('Keputusan Option-to-Buy Pemain Pinjaman', 'Loaned Players Option-to-Buy Decisions'),
          iconName: 'swap',
          size: 'full',
          accent: 'warn',
          body: `
            <div class="match-react-list">
              ${pendingLoans
                .map(
                  (lr) => `
                <div class="react">
                  <span class="match-row-identity">
                    ${roleTag(lr.role)}
                    <span class="txt-bold">${lr.playerName}</span>
                    <span class="txt-sec num">(OVR ${ratingValue(lr.ovr)}) · ${L('Klub Asal:', 'Parent:')} ${lr.parentClubName}</span>
                  </span>
                  <div class="nm-actions">
                    ${
                      lr.optionToBuyJt > 0
                        ? `<button type="button" class="btn-primary btn-compact" data-action="off-loan-buyout" data-player-id="${lr.playerId}">${L(`Permanenkan (${fmtJt(lr.optionToBuyJt)})`, `Buyout (${fmtJt(lr.optionToBuyJt)})`)}</button>`
                        : ''
                    }
                    <button type="button" class="btn-sm" data-action="off-loan-return" data-player-id="${lr.playerId}">${L('Kembalikan', 'Return')}</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          `
        })
      : '';

  const marketCols: DataTableColumn<Player>[] = [
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => ROLES.indexOf(p.role),
      render: (p) => roleTag(p.role)
    },
    {
      key: 'name',
      label: L('Pemain', 'Player'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => p.baseName,
      render: (p) => `
        <span class="off-player-cell">
          ${natFlag(p.nationality)}
          <button type="button" class="link-btn" data-action="off-open-player" data-player-id="${p.id}">${p.baseName}</button>
          <span class="txt-muted num">(${p.age ?? 20}y)</span>
          ${p.isWonderkid ? '<span class="tag gold">WK</span>' : p.transferListed ? '<span class="tag red">LISTED</span>' : ''}
        </span>
      `
    },
    {
      key: 'club',
      label: L('Klub', 'Club'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => p.orgShort,
      render: (p) => {
        const clubTarget = p.clubId || (p.orgId && p.orgId !== 'LFT' && p.orgId !== 'IMP' ? p.orgId : null);
        return `
          <span class="txt-sec off-club-cell">
            ${clubTarget ? `<button type="button" class="link-btn off-club-link" data-action="off-open-club" data-club="${clubTarget}">${p.orgShort}</button>` : p.orgShort}
            <span class="txt-muted">· ${p.tier}</span>
          </span>
        `;
      }
    },
    {
      key: 'ovr',
      label: 'OVR/PA',
      numeric: true,
      sortable: true,
      sortValue: (p) => estOvr(p) * 100 + estPa(p),
      render: (p) => `${scoutOvrCell(p)}<span class="txt-muted">/</span>${scoutPaCell(p)}`
    },
    {
      key: 'value',
      label: L('Nilai', 'Value'),
      numeric: true,
      sortable: true,
      sortValue: (p) => (p.tier === 'LFT' ? 0 : calcMarketValueJt(p)),
      render: (p) => (p.tier === 'LFT' ? '<span class="txt-win txt-bold">FREE</span>' : fmtJt(calcMarketValueJt(p)))
    },
    {
      key: 'ctr',
      label: 'Ctr',
      numeric: true,
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => (p.tier === 'LFT' ? 0 : p.contract?.seasonsLeft ?? 1),
      render: (p) => `<span class="txt-sec">${p.tier === 'LFT' ? '–' : `${p.contract?.seasonsLeft ?? 1}y`}</span>`
    },
    {
      key: 'actions',
      label: L('Aksi', 'Action'),
      align: 'right',
      render: (p) => {
        const isLft = p.tier === 'LFT';
        const canLoan =
          !isLft && (p.tier === 'MDL' || p.transferListed || p.contract?.squadRole !== 'STARTER' || p.rating <= 83);
        return `
          <span class="off-row-actions">
            <button type="button" class="btn-primary off-act-btn" data-action="off-start-neg" data-player-id="${p.id}" data-mode="PERMANENT">
              ${isLft ? L('Rekrut', 'Sign') : 'Bid'}
            </button>
            ${
              canLoan
                ? `<button type="button" class="btn-sm off-act-btn" data-action="off-start-neg" data-player-id="${p.id}" data-mode="LOAN">Loan</button>`
                : ''
            }
          </span>
        `;
      }
    }
  ];

  const marketTile = renderTile({
    title: `${L(`Pasar Transfer S${os.toSeason}`, `S${os.toSeason} Transfer Market`)} (${marketList.length})`,
    iconName: 'globe',
    action: `
      <input
        type="text"
        id="offSeasonSearchInput"
        class="off-search-input"
        data-offseason-search="1"
        placeholder="${L('Cari pemain / klub...', 'Search player / club...')}"
        aria-label="${L('Cari pemain atau klub di bursa transfer', 'Search player or club in transfer market')}"
        value="${f.query.replace(/"/g, '&quot;')}"
      />
    `,
    body: `
      <div class="opt-group opt-group-tight" role="group" aria-label="${L('Filter kategori transfer', 'Filter transfer category')}">
        ${(
          [
            ['ALL', L('Semua', 'All')],
            ['LFT', 'Bosman / LFT'],
            ['MPL', 'MPL'],
            ['MDL', 'MDL'],
            ['IMPORT', 'PH / MY'],
            ['WONDERKID', 'Wonderkid'],
            ['EXPIRING', '≤1 Yr'],
            ['LOANABLE', 'Loanable']
          ] as const
        )
          .map(
            ([id, lbl]) =>
              `<button type="button" class="btn-sm ${f.tier === id ? 'speed-btn active' : ''}" aria-pressed="${f.tier === id ? 'true' : 'false'}" data-action="off-filter" data-key="tier" data-val="${id}">${lbl}</button>`
          )
          .join('')}
      </div>

      <div class="opt-group opt-group-tight" role="group" aria-label="${L('Filter role dan negara', 'Filter role and nationality')}">
        ${(['ALL', ...ROLES] as const)
          .map(
            (r) =>
              `<button type="button" class="btn-sm ${f.role === r ? 'speed-btn active' : ''}" aria-pressed="${f.role === r ? 'true' : 'false'}" data-action="off-filter" data-key="role" data-val="${r}">${r}</button>`
          )
          .join('')}
        ${(['ALL', 'ID', 'PH', 'MY'] as const)
          .map(
            (n) =>
              `<button type="button" class="btn-sm ${f.nat === n ? 'speed-btn active' : ''}" aria-pressed="${f.nat === n ? 'true' : 'false'}" data-action="off-filter" data-key="nat" data-val="${n}">${n}</button>`
          )
          .join('')}
      </div>

      <div class="off-market-scroll">
        ${renderDataTable<Player>({
          tableId: 'offseason_market',
          columns: marketCols,
          rows: marketList.slice(0, 60),
          rowKey: (p) => p.id,
          sort: offSeasonMarketSort,
          ariaLabel: L('Daftar Pemain Bursa Transfer', 'Transfer Market Player List'),
          emptyText: L('Tidak ada pemain yang cocok dengan filter bursa.', 'No players match your market filters.'),
          emptySub: L('Coba pilih kategori lain atau hapus kata kunci pencarian.', 'Try another category or clear your search query.')
        })}
      </div>
    `
  });

  const incomingTile = renderTile({
    title: L('Tawaran Masuk', 'Incoming Bids'),
    iconName: 'inbox',
    accent: pendingIncoming.length > 0 ? 'warn' : 'none',
    action: `<span class="num txt-warn txt-bold">${pendingIncoming.length} ${L('aktif', 'pending')}</span>`,
    body:
      os.incomingOffers.length === 0
        ? renderTileEmpty(
            L('Belum ada tawaran masuk.', 'No incoming offers yet.'),
            L('Lanjut ke hari transfer berikutnya untuk melihat tawaran klub AI.', 'Advance to the next transfer day to receive AI club bids.')
          )
        : `
        <div class="off-incoming-list">
          ${os.incomingOffers
            .slice(0, 8)
            .map((o) => {
              const stCls = o.status === 'ACCEPTED' ? 'txt-win' : o.status === 'PENDING' ? 'txt-warn' : 'txt-loss';
              return `
                <div class="off-offer-row ${o.status !== 'PENDING' ? 'offer-resolved' : ''}">
                  <div class="off-offer-top">
                    <div class="off-offer-desc">
                      <button type="button" class="link-btn" data-action="off-open-club" data-club="${o.buyerClubId}">${o.buyerClubName}</button>
                      <span class="txt-sec">${L('menawar', 'bids for')}</span>
                      <span class="txt-info txt-bold">${o.playerName}</span>
                      <span class="txt-muted num">(${o.playerRole}, ${o.playerOvr})</span>
                    </div>
                    <span class="num txt-bold ${stCls}">${fmtJt(o.feeJt)} · ${o.status}</span>
                  </div>
                  ${
                    o.status === 'PENDING'
                      ? `
                    <div class="nm-actions off-offer-actions">
                      <button type="button" class="btn-primary off-act-btn" data-action="off-inc-accept" data-offer-id="${o.id}">${icon('check', 12)} ${L('Terima', 'Accept')}</button>
                      ${!o.countered ? `<button type="button" class="btn-sm off-act-btn" data-action="off-inc-counter" data-offer-id="${o.id}">Counter +20%</button>` : ''}
                      <button type="button" class="btn-danger off-act-btn" data-action="off-inc-reject" data-offer-id="${o.id}">${icon('x', 12)} ${L('Tolak', 'Reject')}</button>
                    </div>
                  `
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      `
  });

  const squadTile = renderTile({
    title: L('Skuad Saat Ini & Kontrak', 'Current Squad & Contracts'),
    iconName: 'users',
    action: `<span class="txt-muted num">${STATE.roster.filter(Boolean).length}/8</span>`,
    body: `
      <div class="match-react-list">
        ${STATE.roster
          .map((p, i) => {
            if (!p) return '';
            const left = p.contract?.seasonsLeft ?? 1;
            const isLoan = Boolean(p.contract?.isLoan);
            return `
              <div class="react">
                <span class="match-row-identity">
                  ${roleTag(i < 5 ? ROLES[i] : 'SUB', i >= 5)}
                  ${natFlag(p.nationality)}
                  <span class="txt-bold">${p.baseName}</span>
                  ${ratingValue(p.rating)}
                  ${isLoan ? '<span class="tag purple">LOAN</span>' : ''}
                </span>
                <span class="off-squad-right num">
                  <span class="${left <= 1 ? 'txt-loss txt-bold' : 'txt-sec'}">${left}y · ${fmtJt(getPlayerMonthlyWageJt(p))}/m</span>
                  ${
                    !isLoan
                      ? `<button type="button" class="btn-icon pick-swap-btn" title="${L('Perpanjang Kontrak', 'Renew Contract')}" aria-label="${L(`Perpanjang kontrak ${p.baseName}`, `Renew ${p.baseName} contract`)}" data-action="off-renew-contract" data-slot="${i}">${icon('edit', 13)}</button>`
                      : ''
                  }
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
    `
  });

  const newsTile = renderTile({
    title: L('Transfer News & Rumor Mill', 'Transfer News & Rumor Mill'),
    iconName: 'activity',
    body:
      os.newsFeed.length > 0
        ? `
        <div class="match-log off-news-log">
          ${os.newsFeed
            .map(
              (n) => `
            <div class="log-entry ${n.kind === 'OFFICIAL' ? 'win' : n.kind === 'BIDDING_WAR' ? 'coach' : 'info'}">
              <span class="txt-muted num">${fmtDay(dateOf(n.day))}</span> ${stripEmoji(L(n.textId, n.textEn))}
            </div>
          `
            )
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Belum ada berita transfer.', 'No transfer news yet.'))
  });

  return `
    <div class="match-stack">
      <div class="tile-grid">
        ${heroTile}
        ${loanReviewTile}
        ${os.activeNegotiation ? renderNegotiationPanel(os.activeNegotiation) : ''}
      </div>
      <div class="grid-season">
        <div class="match-col-stack">
          ${marketTile}
        </div>
        <div class="match-col-stack">
          ${incomingTile}
          ${squadTile}
          ${newsTile}
        </div>
      </div>
    </div>
  `;
}
