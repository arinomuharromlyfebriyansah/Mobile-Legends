import type { AddOnKind, DealTerms, InboxMessage, Player, SquadRoleType, TransferDeal } from '../types';
import { squadCount } from '../engine/lineup';
import { MOVE_VIEWS } from '../data/text/inbox';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { STATE } from '../core/state';
import { fmtDay } from '../engine/calendar';
import {
  acceptBid,
  acceptCounter,
  activeDeals,
  agentFeeJt,
  approachFreeAgent,
  askingRangeJt,
  askPlayer,
  blockedReason,
  canLoan,
  checkTerms,
  counterBid,
  dealFor,
  debtJt,
  debtLimitJt,
  defaultContract,
  defaultLoan,
  endTalks,
  findPlayer,
  freeBudgetJt,
  getDeal,
  isOpen,
  needsAnswer,
  offerContract,
  payReleaseClause,
  sendLoanOffer,
  sendOffer,
  startAuction,
  type DealResult
} from '../engine/deals';
import { addOnChance, addOnLabel, AGENT_FEE_SHARE, cashTerms, cleanTerms, dealValueJt, INSTALMENT_DAYS, laterPayments, MAX_INSTALMENTS, swapCreditJt, upfrontJt } from '../engine/dealTerms';
import { calcCurrentMonthlyWageBillJt, payroll, calcMarketValueJt, ensureClubFinances, fmtJt, getPlayerMonthlyWageJt } from '../engine/financeEngine';
import { checkImportQuota } from '../engine/ovr';
import { futureLevel } from '../engine/playerFuture';
import { paymentDate, payments, pendingAddOns } from '../engine/payments';
import { getPlayerReleaseClauseJt, returnLoanPlayer, triggerLoanBuyout } from '../engine/transferEngine';
import { scoutOvrText } from './components/scoutDisplay';
import { renderOfferLetter, renderRumourLetter, renderRumourList, renderSquadQuestion } from './dramaView';
import { renderContractLetter, renderExpiredList } from './contractView';
import { listButton, roleButton } from './listingView';
import { bidFeelings, renderFutureLetter, renderPromiseList } from './futureView';
import { roleTag } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { renderScoutLetter } from './scoutingView';
import { renderOppReport, renderStaffNotes } from './staffNotesView';
import { renderBidLetter } from './staffBidView';
import { icon, stripEmoji } from './icons';
import { skipButton } from './knockoutView';
import { closeModal, openModal, openWorldPlayerModal } from './modals';

/** Transfer talks on the normal club pages: inbox letters, scouting, player profile and finances. */

const ADDON_KINDS: AddOnKind[] = ['APPS', 'PLAYOFF', 'TITLE'];
const userClub = (): string => STATE.config.franchiseId;

// ===== PAYMENT PLAN =====

/** What is paid when. The bar shows how much of the package is certain and how soon it comes. */
function paymentPlan(t: DealTerms, p: Player, sellerId: string, buyerId: string): string {
  const first = upfrontJt(t);
  const later = laterPayments(t);
  const parts = [
    { cls: 'now', jt: first },
    ...later.map((jt) => ({ cls: 'later', jt })),
    ...t.addOns.map((a) => ({ cls: 'maybe', jt: a.amountJt }))
  ].filter((x) => x.jt > 0);
  const total = Math.max(1, parts.reduce((a, x) => a + x.jt, 0));
  let x = 0;
  const bar = parts
    .map((part) => {
      const w = (part.jt / total) * 100;
      const rect = `<rect class="pay-${part.cls}" x="${x.toFixed(2)}" y="0" width="${Math.max(0.5, w - 0.6).toFixed(2)}" height="6" />`;
      x += w;
      return rect;
    })
    .join('');
  const sp = t.swapPlayerId ? findPlayer(t.swapPlayerId) : null;
  const row = (label: string, value: string, cls = ''): string => `<div class="kv-row"><span class="kv-lbl">${label}</span><span class="kv-val num ${cls}">${value}</span></div>`;
  return `
    <svg class="pay-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">${bar}</svg>
    <div class="kv-list pay-list">
      ${row(L('Saat pindah', 'On the day'), fmtJt(first), 'txt-bold')}
      ${later.map((jt, i) => row(L(`Cicilan ${i + 1}, setelah ${INSTALMENT_DAYS * (i + 1)} hari`, `Instalment ${i + 1}, after ${INSTALMENT_DAYS * (i + 1)} days`), fmtJt(jt))).join('')}
      ${t.addOns.map((a) => row(`${addOnLabel(a.kind)} <span class="txt-muted">(${L('peluang', 'chance')} ${Math.round(addOnChance(a.kind, buyerId, p) * 100)}%)</span>`, `+${fmtJt(a.amountJt)}`, 'txt-sec')).join('')}
      ${t.sellOnPct ? row(L('Bagian laba penjualan berikutnya', 'Share of the next sale\'s profit'), `${t.sellOnPct}%`) : ''}
      ${sp ? row(L('Ditukar dengan', 'In exchange'), `${sp.baseName} (${L('dihargai', 'valued at')} ${fmtJt(swapCreditJt(sp, sellerId))})`) : ''}
    </div>`;
}

// ===== STATUS =====

function statusText(d: TransferDeal): string {
  if (d.stage === 'CLUB_WAIT') return L(`Menunggu jawaban ${d.clubName}, paling lambat ${fmtDay(d.dueDay)}`, `Waiting for ${d.clubName}, by ${fmtDay(d.dueDay)}`);
  if (d.stage === 'PLAYER_WAIT') return L(`Pemain sedang menimbang kontraknya, paling lambat ${fmtDay(d.dueDay)}`, `The player is considering the contract, by ${fmtDay(d.dueDay)}`);
  if (d.stage === 'PLAYER_TERMS') return L(`Kontrak pemain perlu disepakati sebelum ${fmtDay(d.dueDay)}`, `Agree a contract by ${fmtDay(d.dueDay)}`);
  if (d.stage === 'CLUB_REPLY') return d.dir === 'OUT' ? L(`Tawaran berlaku sampai ${fmtDay(d.dueDay)}`, `Offer stands until ${fmtDay(d.dueDay)}`) : L(`Balasan kita ditunggu sampai ${fmtDay(d.dueDay)}`, `Our answer is due by ${fmtDay(d.dueDay)}`);
  return L(d.noteId, d.noteEn);
}

function stageTag(d: TransferDeal): string {
  if (d.stage === 'DONE') return `<span class="tag green">${L('Selesai', 'Done')}</span>`;
  if (d.stage === 'FAILED') return `<span class="tag">${L('Berakhir', 'Ended')}</span>`;
  return needsAnswer(d) ? `<span class="tag gold">${L('Perlu jawabanmu', 'Needs your answer')}</span>` : `<span class="tag">${L('Menunggu', 'Waiting')}</span>`;
}

function moveViewLine(d: TransferDeal): string {
  if (!d.playerView) return '';
  const lines = MOVE_VIEWS[d.playerView as keyof typeof MOVE_VIEWS];
  const n = [...d.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const en = { WANTS: 'He wants to go.', OPEN: 'He is open to either.', STAY: 'He would rather stay.', REFUSES: 'He will not join them.' }[d.playerView as keyof typeof MOVE_VIEWS];
  return `<blockquote class="deal-quote">${L(lines[n % lines.length].replace('{klub}', d.clubName), en)}<cite>${d.playerName}</cite></blockquote>`;
}

// ===== DEAL CARD =====

/** The current state of a deal with everything needed to answer it. */
export function renderDealCard(d: TransferDeal): string {
  const p = findPlayer(d.playerId);
  if (!p) return '';
  const out = d.dir === 'OUT';
  const seller = out ? userClub() : d.clubId;
  const buyer = out ? d.clubId : userClub();
  const shown = d.counter ?? d.terms;
  const mv = calcMarketValueJt(p);
  const note = L(d.noteId, d.noteEn);
  const btn = (action: string, label: string, primary = false, ic: Parameters<typeof icon>[0] = 'check'): string =>
    `<button type="button" class="${primary ? 'btn-primary' : 'btn-sm'}" data-action="${action}" data-deal="${d.id}">${icon(ic, 13)} ${label}</button>`;

  let actions = '';
  if (isOpen(d)) {
    const stop = btn('deal-end', d.rivalClub && !out ? L('Mundur dari perebutan', 'Drop out') : out ? L('Tolak', 'Refuse') : L('Akhiri pembicaraan', 'End the talks'), false, 'x');
    if (out && d.stage === 'CLUB_REPLY') {
      actions = `${btn('deal-accept-bid', L('Terima', 'Accept'), true)}
        ${d.rivalClub && !d.auction ? btn('deal-auction', L('Adu penawaran', 'Ask both for their best'), false, 'swap') : ''}
        ${d.patience > 0 ? btn('deal-open-counter', L('Tawar balik', 'Counter'), false, 'edit') : ''}
        ${d.playerView ? '' : btn('deal-ask', L('Tanya pemainnya', 'Ask the player'), false, 'message')}
        ${stop}`;
    } else if (d.stage === 'CLUB_REPLY') {
      actions = `${d.counter ? btn('deal-accept-counter', d.rivalClub ? L(`Naikkan ke ${fmtJt(d.counter.feeJt)}`, `Raise to ${fmtJt(d.counter.feeJt)}`) : L('Setujui syarat mereka', 'Agree to their terms'), true) : ''}
        ${btn('deal-revise', L('Ubah tawaran', 'Change the offer'), !d.counter, 'edit')} ${stop}`;
    } else if (d.stage === 'PLAYER_TERMS') {
      actions = `${btn('deal-contract', L('Tawarkan kontrak', 'Offer a contract'), true, 'fileText')} ${stop}`;
    } else if (!out) actions = stop;
  }

  const value = dealValueJt(shown, p, seller, buyer);
  const squadAfter = squadCount() - 1;
  return `
    <section class="deal-card" aria-label="${L('Rincian transfer', 'Transfer details')}">
      <div class="deal-head">
        <span class="match-row-identity">
          ${roleTag(d.role)}
          <button type="button" class="link-btn" data-action="deal-player" data-player-id="${d.playerId}">${d.playerName}</button>
          <span class="txt-sec">${out ? L('ke', 'to') : L('dari', 'from')} ${d.clubName}</span>
        </span>
        ${stageTag(d)}
      </div>
      <p class="deal-status">${isOpen(d) ? statusText(d) : note}</p>
      ${isOpen(d) && note ? `<p class="deal-note">${note}</p>` : ''}
      ${
        d.mode === 'LOAN' && d.loan
          ? `<div class="kv-list">
              <div class="kv-row"><span class="kv-lbl">${L('Biaya pinjaman', 'Loan fee')}</span><span class="kv-val num">${fmtJt(d.loan.feeJt)}</span></div>
              <div class="kv-row"><span class="kv-lbl">${L('Gaji yang kita bayar', 'Share of his wage')}</span><span class="kv-val num">${d.loan.wageSplitPct}%</span></div>
              ${d.loan.optionToBuyJt ? `<div class="kv-row"><span class="kv-lbl">${L('Opsi beli', 'Option to buy')}</span><span class="kv-val num">${fmtJt(d.loan.optionToBuyJt)}</span></div>` : ''}
            </div>`
          : d.clubId === 'LFT'
            ? ''
            : `<h3 class="lbl-sm">${out ? (d.stage === 'CLUB_WAIT' ? L('Syarat yang kita minta', 'What we asked for') : L('Tawaran mereka', 'Their offer')) : d.counter && d.stage === 'CLUB_REPLY' ? (d.rivalClub ? L('Yang dibutuhkan untuk unggul', 'What it takes to lead') : L('Syarat yang mereka minta', 'What they ask for')) : L('Tawaran kita', 'Our offer')}</h3>
              ${paymentPlan(shown, p, seller, buyer)}`
      }
      ${
        d.mode === 'PERMANENT' && d.clubId !== 'LFT'
          ? `<div class="kv-list deal-sums">
              <div class="kv-row"><span class="kv-lbl">${L('Nilai paket bila dihitung hari ini', 'Package in today\'s money')}</span><span class="kv-val num txt-bold">${fmtJt(value)}</span></div>
              <div class="kv-row"><span class="kv-lbl">${L('Nilai pasar pemain', 'Market value')}</span><span class="kv-val num">${fmtJt(mv)}</span></div>
              ${out && isOpen(d) ? `<div class="kv-row"><span class="kv-lbl">${L('Skuad setelah dijual', 'Squad after the sale')}</span><span class="kv-val num ${squadAfter < 6 ? 'txt-warn' : ''}">${squadAfter} ${L('pemain', 'players')}</span></div>` : ''}
              ${out && p.sellOn && p.sellOn.clubId !== userClub() && isOpen(d) ? `<div class="kv-row"><span class="kv-lbl">${L(`Bagian ${p.sellOn.clubName}`, `${p.sellOn.clubName}'s share`)}</span><span class="kv-val num">${p.sellOn.pct}% ${L('dari laba', 'of the profit')}</span></div>` : ''}
            </div>`
          : ''
      }
      ${
        d.stage === 'PLAYER_TERMS' && d.rivalBid
          ? `<p class="deal-note">${L(`${d.rivalBid.clubName} menawarinya gaji ${fmtJt(d.rivalBid.wageJt)} per bulan.`, `${d.rivalBid.clubName} offer him ${fmtJt(d.rivalBid.wageJt)} a month.`)}</p>`
          : ''
      }
      ${out && d.rivalClub && isOpen(d) ? `<p class="deal-note">${L(`${d.rivalClub.clubName} juga berminat. Adu penawaran biasanya menaikkan harga, tetapi salah satu bisa mundur.`, `${d.rivalClub.clubName} are interested too. Asking both for their best usually raises the price, but one may walk away.`)}</p>` : ''}
      ${moveViewLine(d)}
      ${bidFeelings(d)}
      ${actions ? `<div class="nm-actions deal-actions">${actions}</div>` : ''}
    </section>`;
}

/** Decision on a loaned player whose season is over. */
function renderLoanCard(playerId: string): string {
  const r = STATE.offSeason?.loanReviews.find((x) => x.playerId === playerId);
  if (!r) return '';
  if (r.resolved) return `<p class="deal-status">${L('Keputusan sudah diambil.', 'This has been decided.')}</p>`;
  return `
    <div class="nm-actions deal-actions">
      ${r.optionToBuyJt > 0 ? `<button type="button" class="btn-primary" data-action="loan-buy" data-player-id="${r.playerId}">${L('Beli', 'Buy')} ${fmtJt(r.optionToBuyJt)}</button>` : ''}
      <button type="button" class="btn-sm" data-action="loan-return" data-player-id="${r.playerId}">${L('Kembalikan', 'Send back')}</button>
    </div>`;
}

/** What belongs under a letter: a deal to answer or a loan to decide on. */
export function renderLetterActions(m: InboxMessage): string {
  if (m.loanPlayerId) return renderLoanCard(m.loanPlayerId);
  if (m.contractIds?.length) return renderContractLetter(m.contractIds);
  if (m.squadQuestionId) return renderSquadQuestion(m.squadQuestionId);
  if (m.staffBidId) return renderBidLetter(m.staffBidId);
  if (m.staffNotesId) return renderStaffNotes(m.staffNotesId);
  if (m.reportOppId) return renderOppReport(m.reportOppId);
  if (m.scoutIds?.length) return renderScoutLetter(m.scoutIds);
  if (m.dataHub) return `<div class="nm-actions deal-actions"><button type="button" class="btn-primary" data-action="dh-open">${L('Buka Data Hub', 'Open the Data Hub')}</button></div>`;
  if (m.staffPage) return `<div class="nm-actions deal-actions"><button type="button" class="btn-primary" data-action="sf-home">${L('Lihat staf', 'See the staff')}</button></div>`;
  if (m.staffContracts) return `<div class="nm-actions deal-actions"><button type="button" class="btn-primary" data-action="sf-contracts">${L('Lihat kontrak staf', 'See staff contracts')}</button></div>`;
  if (m.staffRole) return `<div class="nm-actions deal-actions"><button type="button" class="btn-primary" data-action="sf-applicants" data-role="${m.staffRole}">${L('Lihat pelamar', 'See the applicants')}</button></div>`;
  if (m.rumourId) return renderRumourLetter(m.rumourId);
  if (m.offerPlayerId) return renderOfferLetter(m.offerPlayerId);
  if (m.futurePlayerId) return renderFutureLetter(m.futurePlayerId);
  const d = getDeal(m.dealId);
  return d ? renderDealCard(d) : '';
}

// ===== FORMS =====

const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value) || 0;
const val = (id: string): string => (document.getElementById(id) as HTMLSelectElement | null)?.value ?? '';

function modalShell(title: string, body: string, footer: string): void {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${title}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    ${body}
    <div id="dealError" class="modal-feedback" role="alert" hidden></div>
    <div class="modal-footer-actions">${footer}</div>`);
}

function showError(msg: string): void {
  const el = document.getElementById('dealError');
  if (!el) {
    alert(msg);
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function select(id: string, label: string, options: [string | number, string][], current: string | number): string {
  return `
    <div class="form-field">
      <label class="lbl-sm" for="${id}">${label}</label>
      <select id="${id}" class="form-input">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(current) ? 'selected' : ''}>${t}</option>`).join('')}</select>
    </div>`;
}

function numberField(id: string, label: string, value: number, max = 20000): string {
  return `
    <div class="form-field">
      <label class="lbl-sm" for="${id}">${label}</label>
      <input id="${id}" class="form-input num" type="number" inputmode="numeric" min="0" max="${max}" step="10" value="${value}" />
    </div>`;
}

function termsForm(t: DealTerms, withSwap: boolean): string {
  const swaps = STATE.roster.filter((x): x is Player => Boolean(x && !x.contract?.isLoan));
  const amount = (k: AddOnKind): number => t.addOns.find((a) => a.kind === k)?.amountJt ?? 0;
  return `
    <div class="grid-2">
      ${numberField('dealFee', L('Biaya transfer (Rp juta)', 'Transfer fee (Rp million)'), t.feeJt)}
      ${select('dealInstalments', L('Cara bayar', 'Payment'), [[0, L('Lunas saat pindah', 'All on the day')], ...Array.from({ length: MAX_INSTALMENTS }, (_, i): [number, string] => [i + 1, L(`${i + 1} cicilan bulanan`, `${i + 1} monthly instalment${i ? 's' : ''}`)])], t.instalments)}
      ${select('dealUpfront', L('Uang muka', 'Paid on the day'), [30, 40, 50, 60, 70, 80, 90].map((n): [number, string] => [n, `${n}%`]), t.instalments ? Math.round(t.upfrontPct / 10) * 10 : 50)}
      ${select('dealSellOn', L('Bagian laba penjualan berikutnya', 'Share of the next sale\'s profit'), [0, 5, 10, 15, 20, 25, 30].map((n): [number, string] => [n, n ? `${n}%` : L('Tidak ada', 'None')]), t.sellOnPct)}
      ${withSwap ? select('dealSwap', L('Tukar pemain', 'Player in exchange'), [['', L('Tidak ada', 'None')], ...swaps.map((x): [string, string] => [x.id, `${x.baseName} (${x.role}, ${x.rating})`])], t.swapPlayerId ?? '') : ''}
    </div>
    <fieldset class="deal-addons">
      <legend class="lbl-sm">${L('Add-on, dibayar di akhir musim bila tercapai (Rp juta)', 'Add-ons, paid at the end of the season if met (Rp million)')}</legend>
      <div class="grid-3">${ADDON_KINDS.map((k) => numberField(`dealAdd${k}`, addOnLabel(k), amount(k))).join('')}</div>
    </fieldset>`;
}

function readTerms(): DealTerms {
  return cleanTerms({
    feeJt: num('dealFee'),
    instalments: num('dealInstalments'),
    upfrontPct: num('dealUpfront'),
    sellOnPct: num('dealSellOn'),
    swapPlayerId: val('dealSwap') || null,
    addOns: ADDON_KINDS.map((k) => ({ kind: k, amountJt: num(`dealAdd${k}`) }))
  });
}

/** Under the form: what the current numbers mean, updated while typing. */
function preview(): string {
  const box = document.getElementById('dealPreview');
  const p = findPlayer(box?.dataset.playerId ?? '');
  if (!box || !p) return '';
  const t = readTerms();
  const out = box.dataset.dir === 'OUT';
  const clubId = box.dataset.club ?? '';
  const seller = out ? userClub() : clubId;
  const buyer = out ? clubId : userClub();
  const value = dealValueJt(t, p, seller, buyer);
  const check = out ? null : checkTerms(t, p, box.dataset.deal || undefined);
  return `
    ${paymentPlan(t, p, seller, buyer)}
    <div class="kv-list deal-sums">
      <div class="kv-row"><span class="kv-lbl">${out ? L('Nilai paket bila dihitung hari ini', 'Package in today\'s money') : L('Nilainya bagi klub penjual', 'Worth to the selling club')}</span><span class="kv-val num txt-bold">${fmtJt(value)}</span></div>
      <div class="kv-row"><span class="kv-lbl">${box.dataset.refLabel}</span><span class="kv-val num">${box.dataset.ref}</span></div>
      ${out ? '' : `<div class="kv-row"><span class="kv-lbl">${L('Keluar hari itu, termasuk agen', 'Leaves the club that day, incl. agent')}</span><span class="kv-val num">${fmtJt(upfrontJt(t) + Math.round(t.feeJt * AGENT_FEE_SHARE))} ${L('dari', 'of')} ${fmtJt(freeBudgetJt(box.dataset.deal || undefined))}</span></div>`}
    </div>
    ${check && !check.ok ? `<p class="deal-warn">${icon('alert', 13)} ${check.msg}</p>` : ''}`;
}

function refreshPreview(): void {
  const up = document.getElementById('dealUpfront') as HTMLSelectElement | null;
  if (up) up.disabled = num('dealInstalments') === 0;
  const box = document.getElementById('dealPreview');
  if (box) box.innerHTML = preview();
}

function previewBox(p: Player, dir: 'IN' | 'OUT', clubId: string, refLabel: string, ref: string, dealId = ''): string {
  return `<div id="dealPreview" class="modal-form-box" data-player-id="${p.id}" data-dir="${dir}" data-club="${clubId}" data-deal="${dealId}" data-ref-label="${refLabel}" data-ref="${ref}"></div>`;
}

function openOfferForm(playerId: string): void {
  const p = findPlayer(playerId);
  if (!p) return;
  const d = dealFor(playerId);
  if (d && !needsAnswer(d)) return openDealModal(d.id);
  const clubId = d?.clubId ?? (p.clubId || p.orgId);
  const [lo, hi] = askingRangeJt(p);
  const start = d?.counter ?? d?.terms ?? cashTerms(Math.round((lo * 0.95) / 10) * 10);
  const clause = getPlayerReleaseClauseJt(p);
  const [refLabel, ref] = d?.counter
    ? [L('Nilai yang mereka minta', 'Value they ask for'), fmtJt(dealValueJt(d.counter, p, clubId, userClub()))]
    : [L('Kisaran harga menurut agen', 'Price range according to agents'), `${fmtJt(lo)} – ${fmtJt(hi)}`];
  modalShell(
    L(`Tawaran untuk ${p.baseName}`, `Offer for ${p.baseName}`),
    `<p class="modal-subline num">${p.role}, OVR ${scoutOvrText(p)}, ${L('usia', 'age')} ${p.age ?? 20}, ${p.orgName}. ${L('Nilai pasar', 'Market value')} ${fmtJt(calcMarketValueJt(p))}.</p>
     ${termsForm(start, true)}
     ${previewBox(p, 'IN', clubId, refLabel, ref, d?.id)}
     <p class="txt-sec deal-hint">${L(`Total cicilan klub sekarang ${fmtJt(debtJt(d?.id))} dari batas ${fmtJt(debtLimitJt())}.`, `The club owes ${fmtJt(debtJt(d?.id))} of a limit of ${fmtJt(debtLimitJt())}.`)}</p>`,
    `<button type="button" class="btn-sm" data-action="deal-clause" data-player-id="${p.id}">${icon('zap', 13)} ${L('Bayar klausul pelepasan', 'Pay the release clause')}, ${fmtJt(clause)}</button>
     <button type="button" class="btn-primary" data-action="deal-send" data-player-id="${p.id}">${L('Kirim tawaran', 'Send offer')}</button>`
  );
  refreshPreview();
}

function openCounterForm(dealId: string): void {
  const d = getDeal(dealId);
  const p = d && findPlayer(d.playerId);
  if (!d || !p) return;
  modalShell(
    L(`Tawar balik ${d.clubName}`, `Counter ${d.clubName}`),
    `<p class="modal-subline num">${p.baseName}, ${p.role}, OVR ${p.rating}. ${L('Nilai pasar', 'Market value')} ${fmtJt(calcMarketValueJt(p))}.</p>
     ${termsForm({ ...d.terms, feeJt: Math.round((d.terms.feeJt * 1.15) / 10) * 10 }, false)}
     ${previewBox(p, 'OUT', d.clubId, L('Tawaran mereka sekarang', 'Their offer now'), fmtJt(dealValueJt(d.terms, p, userClub(), d.clubId)), d.id)}
     <p class="txt-sec deal-hint">${L('Permintaan yang terlalu tinggi bisa membuat mereka mundur.', 'Ask for too much and they may pull out.')}</p>`,
    `<button type="button" class="btn-primary" data-action="deal-send-counter" data-deal="${d.id}">${L('Kirim permintaan', 'Send')}</button>`
  );
  refreshPreview();
}

function openContractForm(dealId: string): void {
  const d = getDeal(dealId);
  const p = d && findPlayer(d.playerId);
  if (!d || !p) return;
  const c = d.contract ?? defaultContract(p);
  const fin = ensureClubFinances();
  const bill = calcCurrentMonthlyWageBillJt(payroll());
  const roles: [SquadRoleType, string][] = [
    ['STARTER', L('Inti: berharap jadi pilihan utama', 'Starter: expects to play')],
    ['ROTATION', L('Rotasi: berharap sesekali bermain', 'Rotation: expects to play now and then')],
    ['SUB', L('Cadangan atau prospek: tidak menuntut main', 'Reserve or prospect: demands nothing')]
  ];
  modalShell(
    L(`Kontrak untuk ${p.baseName}`, `Contract for ${p.baseName}`),
    `<p class="modal-subline">${L(d.noteId, d.noteEn)}</p>
     ${d.rivalBid ? `<p class="deal-warn">${icon('alert', 13)} ${L(`${d.rivalBid.clubName} menawarinya ${fmtJt(d.rivalBid.wageJt)} per bulan. Tawaranmu harus lebih menarik.`, `${d.rivalBid.clubName} offer ${fmtJt(d.rivalBid.wageJt)} a month. Yours has to be better.`)}</p>` : ''}
     <div class="grid-2">
       ${numberField('conWage', L(`Gaji per bulan (Rp juta), harapannya sekitar ${d.expectedWageJt}`, `Monthly wage (Rp million), he expects about ${d.expectedWageJt}`), c.wageJt, 300)}
       ${numberField('conBonus', L('Bonus tanda tangan (Rp juta)', 'Signing bonus (Rp million)'), c.bonusJt, 3000)}
       ${select('conSeasons', L('Lama kontrak', 'Contract length'), [1, 2, 3, 4].map((n): [number, string] => [n, L(`${n} musim`, `${n} season${n > 1 ? 's' : ''}`)]), c.seasons)}
       ${select('conRole', L('Peran yang dijanjikan', 'Promised role'), roles, c.role)}
     </div>
     <div class="kv-list deal-sums">
       <div class="kv-row"><span class="kv-lbl">${L('Dibayar saat pindah', 'Paid on the day')}</span><span class="kv-val num">${fmtJt(upfrontJt(d.terms) + agentFeeJt(d))} + ${L('bonus', 'bonus')}</span></div>
       <div class="kv-row"><span class="kv-lbl">${L('Anggaran yang tersisa', 'Budget left')}</span><span class="kv-val num">${fmtJt(freeBudgetJt(d.id))}</span></div>
       <div class="kv-row"><span class="kv-lbl">${L('Gaji skuad sekarang', 'Wage bill now')}</span><span class="kv-val num ${bill > fin.wageBudgetMonthlyJt ? 'txt-loss' : ''}">${fmtJt(bill)} ${L('dari', 'of')} ${fmtJt(fin.wageBudgetMonthlyJt)}</span></div>
     </div>`,
    `<button type="button" class="btn-primary" data-action="deal-send-contract" data-deal="${d.id}">${L('Kirim kontrak', 'Send contract')}</button>`
  );
}

function openLoanForm(playerId: string): void {
  const p = findPlayer(playerId);
  if (!p) return;
  const d = dealFor(playerId);
  const loan = d?.loan ?? defaultLoan(p);
  modalShell(
    L(`Pinjam ${p.baseName}`, `Loan ${p.baseName}`),
    `<p class="modal-subline num">${p.orgName}, ${L('satu musim. Gajinya', 'one season. His wage is')} ${fmtJt(getPlayerMonthlyWageJt(p))} ${L('per bulan', 'a month')}.</p>
     ${d?.noteId ? `<p class="deal-note">${L(d.noteId, d.noteEn)}</p>` : ''}
     <div class="grid-3">
       ${numberField('loanFee', L('Biaya pinjaman (Rp juta)', 'Loan fee (Rp million)'), loan.feeJt)}
       ${select('loanSplit', L('Gaji yang kita bayar', 'Share of his wage'), [50, 75, 100].map((n): [number, string] => [n, `${n}%`]), loan.wageSplitPct)}
       ${numberField('loanOption', L('Opsi beli (Rp juta), nol bila tanpa opsi', 'Option to buy (Rp million), zero for none'), loan.optionToBuyJt)}
     </div>`,
    `<button type="button" class="btn-primary" data-action="deal-send-loan" data-player-id="${p.id}">${L('Kirim tawaran', 'Send offer')}</button>`
  );
}

function openDealModal(dealId: string): void {
  const d = getDeal(dealId);
  if (!d) return;
  modalShell(d.dir === 'OUT' ? L('Tawaran masuk', 'Incoming bid') : L('Pembicaraan transfer', 'Transfer talks'), renderDealCard(d), `<button type="button" class="btn-sm" data-action="modal-close">${L('Tutup', 'Close')}</button>`);
}

// ===== ENTRY POINTS ON OTHER PAGES =====

/** Button for a player of another club in the scouting table. */
export function dealButton(p: Player): string {
  const d = dealFor(p.id);
  if (d) return `<button type="button" class="btn-sm dt-act-btn ${needsAnswer(d) ? 'deal-due' : ''}" data-action="deal-open" data-deal="${d.id}">${needsAnswer(d) ? L('Jawab', 'Answer') : L('Menunggu', 'Waiting')}</button>`;
  const blocked = blockedReason(p);
  return `<button type="button" class="btn-sm dt-act-btn" data-action="deal-offer" data-player-id="${p.id}" ${blocked ? `disabled title="${blocked}"` : ''}>${blocked ? `${icon('lock', 11)} ` : ''}${p.tier === 'LFT' ? L('Rekrut', 'Sign') : L('Tawar', 'Bid')}</button>`;
}

/** Transfer buttons in the player profile. */
export function profileDealActions(p: Player, slot: number | null): string {
  const d = dealFor(p.id);
  const open = d ? `<button type="button" class="btn-primary drawer-action-grow" data-action="deal-open" data-deal="${d.id}">${needsAnswer(d) ? L('Jawab pembicaraan transfer', 'Answer transfer talks') : L('Lihat pembicaraan transfer', 'View transfer talks')}</button>` : '';
  if (slot !== null) {
    if (p.contract?.isLoan || STATE.config.gameType !== 'CAREER_S18') return open;
    return `${open}
      <button type="button" class="btn-sm" data-action="fin-renew" data-slot="${slot}">${icon('edit', 13)} ${L('Perpanjang kontrak', 'Renew contract')}</button>
      ${roleButton(p)}
      ${listButton(p)}`;
  }
  if (d) return open;
  const blocked = blockedReason(p);
  const free = p.tier === 'LFT';
  return `
    <button type="button" class="btn-primary drawer-action-grow" data-action="deal-offer" data-player-id="${p.id}" ${blocked ? 'disabled' : ''}>${icon(blocked ? 'lock' : 'wallet', 14)} ${free ? L('Tawarkan kontrak', 'Offer a contract') : L('Ajukan tawaran', 'Make an offer')}</button>
    ${free || !canLoan(p) ? '' : `<button type="button" class="btn-sm" data-action="deal-loan" data-player-id="${p.id}" ${blocked ? 'disabled' : ''}>${icon('swap', 13)} ${L('Pinjam', 'Loan')}</button>`}
    ${blocked ? `<p class="deal-blocked">${blocked}</p>` : ''}`;
}

/** All open talks, shown on the scouting page and the dashboard. */
export function renderTalksList(limit = 20): string {
  const list = activeDeals().sort((a, b) => Number(needsAnswer(b)) - Number(needsAnswer(a)) || a.dueDay - b.dueDay);
  if (!list.length) return '';
  return `
    <ul class="talks-list">
      ${list
        .slice(0, limit)
        .map(
          (d) => `
        <li>
          <span class="talks-who">${roleTag(d.role)} <span class="txt-bold">${d.playerName}</span> <span class="txt-sec">${d.dir === 'OUT' ? L('ke', 'to') : L('dari', 'from')} ${d.clubName}</span></span>
          <span class="talks-status">${statusText(d)}</span>
          <button type="button" class="btn-sm ${needsAnswer(d) ? 'deal-due' : ''}" data-action="deal-open" data-deal="${d.id}">${needsAnswer(d) ? L('Jawab', 'Answer') : L('Lihat', 'View')}</button>
        </li>`
        )
        .join('')}
    </ul>`;
}

export function renderScoutingTalks(): string {
  const list = renderTalksList();
  return list ? `<div class="scout-talks"><h2 class="lbl-sm">${L('Pembicaraan transfer', 'Transfer talks')}</h2>${list}</div>` : '';
}

/** The state of the window at a glance, for the dashboard. */
export function renderWindowTile(size: 'l' | 'full'): string {
  const os = STATE.offSeason;
  if (!os) return '';
  const fin = ensureClubFinances();
  const quota = checkImportQuota(STATE.roster);
  const left = os.maxDays - os.day;
  const cell = (label: string, value: string, cls = ''): string => `<div class="stat-pill"><div class="lbl">${label}</div><div class="val num ${cls}">${value}</div></div>`;
  const news = os.newsFeed.slice(0, 4);
  return renderTile({
    title: L('Bursa transfer', 'Transfer window'),
    iconName: 'swap',
    size,
    footer: size === 'l' && skipButton() ? `<div class="nm-actions">${skipButton()}</div>` : undefined,
    accent: left === 0 ? 'warn' : 'none',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="SCOUTING">${L('Cari pemain', 'Find players')} ${icon('chevronRight', 13)}</button>`,
    body: `
      <p class="window-line">${
        left > 0
          ? L(`Ditutup ${fmtDay(STATE.calDay + left, true)}, ${left} hari lagi.`, `Closes ${fmtDay(STATE.calDay + left, true)}, in ${left} days.`)
          : L('Hari terakhir. Klub lain menjawab pada hari yang sama, dan bursa ditutup malam ini.', 'Deadline day. Clubs answer the same day, and the window closes tonight.')
      }</p>
      <div class="stat-row">
        ${cell(L('Anggaran tersedia', 'Budget available'), fmtJt(freeBudgetJt()))}
        ${cell(L('Cicilan klub', 'Owed to clubs'), fmtJt(debtJt()))}
        ${cell(L('Skuad', 'Squad'), `${squadCount()} ${L('pemain', 'players')}`)}
        ${cell(L('Pemain asing', 'Imports'), `${quota.totalForeign}`)}
      </div>
      ${fin.banSeason === os.toSeason ? `<p class="deal-warn">${icon('alert', 13)} ${L('Klub dilarang merekrut pemain pada bursa ini.', 'The club may not sign players in this window.')}</p>` : ''}
      ${renderTalksList(5) || `<p class="txt-sec">${L('Belum ada pembicaraan yang berjalan.', 'No talks are running.')}</p>`}
      ${renderExpiredList()}
      ${renderPromiseList()}
      ${news.length ? `<h3 class="lbl-sm window-news-head">${L('Kabar terbaru', 'Latest news')}</h3>${newsList(news)}` : ''}
    `
  });
}

function newsList(items: { day: number; textId: string; textEn: string }[]): string {
  const os = STATE.offSeason!;
  return `<ul class="window-news">${items.map((n) => `<li><span class="num txt-muted">${fmtDay(STATE.calDay - os.day + n.day)}</span> ${stripEmoji(L(n.textId, n.textEn))}</li>`).join('')}</ul>`;
}

/** Every move of the window, for the media page. */
export function renderWindowNews(): string {
  const os = STATE.offSeason;
  if (!os) return '';
  return renderTile({
    title: L('Kabar bursa transfer', 'Transfer news'),
    iconName: 'swap',
    size: 'full',
    body: os.newsFeed.length || os.rumours?.length ? `${renderRumourList()}${os.newsFeed.length ? `<h3 class="lbl-sm window-news-head">${L('Perpindahan dan tawaran', 'Moves and bids')}</h3>${newsList(os.newsFeed)}` : ''}` : renderTileEmpty(L('Belum ada perpindahan pemain.', 'No moves yet.'))
  });
}

/** Instalments and bonuses to and from other clubs, for the finance page. */
export function renderPaymentsTile(): string {
  const fin = ensureClubFinances();
  const list = [...payments(fin)].sort((a, b) => a.date - b.date);
  const open = pendingAddOns(fin);
  if (!list.length && !open.length) return '';
  const amount = (dir: 'PAY' | 'RECEIVE', jt: number): string => `<span class="num ${dir === 'PAY' ? 'txt-loss' : 'txt-win'}">${dir === 'PAY' ? '−' : '+'}${fmtJt(jt)}</span>`;
  return renderTile({
    title: L('Cicilan dan add-on transfer', 'Transfer instalments and add-ons'),
    iconName: 'calendar',
    size: 'full',
    accent: list.some((x) => x.late > 0) ? 'loss' : 'none',
    body: `
      <ul class="pay-schedule">
        ${list
          .map(
            (x) => `<li class="${x.late ? 'late' : ''}">
              <span class="num pay-when">${paymentDate(x.date, true)}</span>
              <span>${x.playerName}, ${x.clubName}. ${L(x.labelId, x.labelEn)}${x.late ? ` <span class="tag red">${L('Tertunggak', 'Overdue')}</span>` : ''}</span>
              ${amount(x.dir, x.amountJt)}
            </li>`
          )
          .join('')}
        ${open
          .map(
            (a) => `<li>
              <span class="pay-when txt-sec">${L(`Akhir Season ${a.season}`, `End of Season ${a.season}`)}</span>
              <span>${a.playerName}, ${a.otherClubName}. ${L('Bila', 'If')} ${addOnLabel(a.kind).replace(/^./, (c) => c.toLowerCase())}</span>
              ${amount(a.dir, a.amountJt)}
            </li>`
          )
          .join('')}
      </ul>`
  });
}

// ===== BINDINGS =====

let bound = false;

export function initTransferBindings(): void {
  if (bound) return;
  bound = true;

  /** Show what came of it: an error, or the deal as it stands now. */
  const settle = (r: DealResult, playerId?: string): void => {
    if (!r.ok) return showError(r.msg);
    void autoSaveCareer();
    const d = playerId ? STATE.offSeason?.deals.find((x) => x.playerId === playerId) : null;
    if (d) openDealModal(d.id);
    else closeModal();
  };
  const inModal = (el: HTMLElement): boolean => Boolean(el.closest('#modalContent'));
  const afterCard = (el: HTMLElement, r: DealResult, dealId: string): void => {
    if (!r.ok) {
      if (inModal(el)) showError(r.msg);
      else alert(r.msg);
      return;
    }
    void autoSaveCareer();
    if (inModal(el)) openDealModal(dealId);
  };
  const id = (el: HTMLElement): string => el.dataset.deal ?? '';
  const pid = (el: HTMLElement): string => el.dataset.playerId ?? '';

  registerActions({
    'deal-open': (el) => openDealModal(id(el)),
    'deal-player': (el) => {
      closeModal();
      openWorldPlayerModal(pid(el));
    },
    'deal-offer': (el) => {
      const p = findPlayer(pid(el));
      if (p?.tier !== 'LFT') return openOfferForm(pid(el));
      const r = approachFreeAgent(p.id);
      const d = dealFor(p.id);
      if (!r.ok) alert(r.msg);
      else if (d) openContractForm(d.id);
    },
    'deal-loan': (el) => openLoanForm(pid(el)),
    'deal-revise': (el) => {
      const d = getDeal(id(el));
      if (d) (d.mode === 'LOAN' ? openLoanForm : openOfferForm)(d.playerId);
    },
    'deal-contract': (el) => openContractForm(id(el)),
    'deal-open-counter': (el) => openCounterForm(id(el)),
    'deal-send': (el) => settle(sendOffer(pid(el), readTerms()), pid(el)),
    'deal-clause': (el) => {
      const p = findPlayer(pid(el));
      if (!p || !confirm(L(`Bayar klausul pelepasan ${fmtJt(getPlayerReleaseClauseJt(p))} untuk ${p.baseName} sekaligus?`, `Pay ${p.baseName}'s release clause of ${fmtJt(getPlayerReleaseClauseJt(p))} in one go?`))) return;
      settle(payReleaseClause(p.id), p.id);
    },
    'deal-send-loan': (el) => settle(sendLoanOffer(pid(el), { feeJt: num('loanFee'), wageSplitPct: num('loanSplit'), optionToBuyJt: num('loanOption') }), pid(el)),
    'deal-send-contract': (el) => settle(offerContract(id(el), { wageJt: num('conWage'), bonusJt: num('conBonus'), seasons: num('conSeasons'), role: val('conRole') as SquadRoleType }), getDeal(id(el))?.playerId),
    'deal-send-counter': (el) => settle(counterBid(id(el), readTerms()), getDeal(id(el))?.playerId),
    'deal-accept-counter': (el) => afterCard(el, acceptCounter(id(el)), id(el)),
    'deal-accept-bid': (el) => {
      const d = getDeal(id(el));
      if (!d || !confirm(L(`Jual ${d.playerName} ke ${d.clubName} dengan biaya ${fmtJt(d.terms.feeJt)}?`, `Sell ${d.playerName} to ${d.clubName} for ${fmtJt(d.terms.feeJt)}?`))) return;
      afterCard(el, acceptBid(d.id), d.id);
    },
    'deal-auction': (el) => {
      startAuction(id(el));
      afterCard(el, { ok: true, msg: '' }, id(el));
    },
    'deal-ask': (el) => {
      askPlayer(id(el));
      if (inModal(el)) openDealModal(id(el));
    },
    'deal-end': (el) => {
      endTalks(id(el));
      afterCard(el, { ok: true, msg: '' }, id(el));
    },
    'loan-buy': (el) => {
      triggerLoanBuyout(pid(el));
      void autoSaveCareer();
    },
    'loan-return': (el) => {
      returnLoanPlayer(pid(el));
      void autoSaveCareer();
    }
  });

  if (typeof document === 'undefined') return;
  document.addEventListener('input', (ev) => {
    const el = ev.target as HTMLElement | null;
    if (el?.id?.startsWith('deal') && el.closest('#modalContent')) refreshPreview();
  });
}
