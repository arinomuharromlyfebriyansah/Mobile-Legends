import type { ConvinceOption, Player, TransferDeal } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { STATE } from '../core/state';
import { promisedExit } from '../engine/deals';
import {
  causeText,
  convince,
  convinceChances,
  convinceFactors,
  futureLevel,
  hasFutureTopic,
  isCalmed,
  levelLabel,
  promiseDeadline,
  promiseOf,
  promiseTitle,
  promises,
  talkBlocked,
  type ConvinceChance,
  type ConvinceResult
} from '../engine/playerFuture';
import { paymentDate } from '../engine/payments';
import { registerActions } from './events';
import { icon } from './icons';
import { listButton } from './listingView';
import { openModal } from './modals';

/** A player's wish to stay or leave: status, promises, and the talk that can change his mind. */

const ours = (id: string | undefined): Player | null => STATE.roster.find((x) => x?.id === id) ?? null;
const career = (): boolean => STATE.config.gameType === 'CAREER_S18';

/** Short flag for tables and lists; empty when he is settled. */
export function futureTag(p: Player): string {
  const level = futureLevel(p);
  if (level === 'CALM') return '';
  return `<span class="tag ${level === 'RESTLESS' ? 'gold' : 'red'}">${levelLabel(level)}</span>`;
}

export function talkButton(p: Player, cls = 'btn-sm'): string {
  const blocked = talkBlocked(p);
  return `<button type="button" class="${cls}" data-action="future-open" data-player-id="${p.id}" ${blocked ? `disabled title="${blocked}"` : ''}>${icon('message', 13)} ${L('Bicarakan masa depan', 'Discuss his future')}</button>`;
}

/** Status, reason and promise, for the profile and the chat page. */
export function futureStatus(p: Player, withButton = true): string {
  if (!career() || p.contract?.isLoan) return '';
  const level = futureLevel(p);
  const promise = promiseOf(p.id);
  const blocked = talkBlocked(p);
  const row = (label: string, value: string): string => `<div class="kv-row"><span class="kv-lbl">${label}</span><span class="kv-val">${value}</span></div>`;
  return `
    <div class="kv-list future-status">
      ${row(L('Keinginan bertahan', 'Wish to stay'), futureTag(p) || (isCalmed(p) ? L('Yakin untuk bertahan', 'Convinced to stay') : levelLabel(level)))}
      ${level === 'CALM' ? '' : row(L('Penyebab', 'Reason'), causeText(p))}
      ${promise ? row(L('Janjimu', 'Your promise'), `${promiseTitle(promise)}, ${promiseDeadline(promise)}`) : ''}
    </div>
    ${withButton && hasFutureTopic(p) ? `<div class="future-actions">${talkButton(p)}${blocked ? `<p class="deal-blocked">${blocked}</p>` : ''}</div>` : ''}`;
}

/** Under a letter about his feelings. */
export function renderFutureLetter(playerId: string): string {
  const p = ours(playerId);
  if (!p) return `<p class="deal-status">${L('Pemain ini sudah tidak ada di skuadmu.', 'He is no longer in your squad.')}</p>`;
  // Whether he is sold is our decision, so the choice belongs under his complaint
  const listing = p.unhappy || futureLevel(p) !== 'CALM' ? `<div class="future-actions">${listButton(p)}</div>` : '';
  // Minutes or a row: a word in private settles it, or a longer chat
  const slot = STATE.roster.indexOf(p);
  const minutes =
    p.unhappy && futureLevel(p) !== 'WANTS_OUT'
      ? `<div class="future-actions">
          <button type="button" class="btn-primary" data-action="squad-talk" data-slot="${slot}">${slot >= 5 ? L('Janjikan menit bermain', 'Promise him minutes') : L('Selesaikan berdua', 'Settle it in private')}</button>
          <button type="button" class="btn-sm" data-action="chat-open-player" data-player-id="${p.id}">${icon('message', 13)} ${L('Ajak bicara', 'Talk to him')}</button>
        </div>`
      : '';
  const owed = promiseOf(p.id)?.kind === 'CONTRACT' ? `<div class="future-actions"><button type="button" class="btn-primary" data-action="fin-renew" data-slot="${slot}">${L('Tawarkan kontrak yang dijanjikan', 'Offer the promised contract')}</button></div>` : '';
  return `<section class="deal-card">${futureStatus(p)}${owed}${minutes}${listing}</section>`;
}

/** What answering a bid would mean for him. */
export function bidFeelings(d: TransferDeal): string {
  const p = d.dir === 'OUT' && d.stage === 'CLUB_REPLY' ? ours(d.playerId) : null;
  if (!p) return '';
  const agreed = promisedExit(d, p);
  return `
    ${agreed ? `<p class="deal-warn">${icon('alert', 13)} ${L('Tawaran ini memenuhi janjimu. Menolaknya berarti melanggar janji itu.', 'This bid meets your promise. Turning it down breaks it.')}</p>` : ''}
    ${hasFutureTopic(p) && !talkBlocked(p) ? `<div class="future-actions">${talkButton(p)}</div>` : ''}`;
}

/** Deadlines and reminders for the calendar. */
export function promisesOn(absDate: number): string {
  const x = promises().find((y) => y.dueOn === absDate);
  return x ? L(`Batas janji ${x.playerName}`, `Promise to ${x.playerName} due`) : '';
}

/** Everything that is still owed to players, for the dashboard. */
export function renderPromiseList(): string {
  const list = promises();
  if (!list.length) return '';
  return `
    <h3 class="lbl-sm promise-head">${L('Janji kepada pemain', 'Promises to players')}</h3>
    <ul class="promise-list">
      ${list.map((x) => `<li><span class="txt-bold">${x.playerName}</span> <span>${promiseTitle(x)}, <span class="txt-sec">${promiseDeadline(x)}</span></span></li>`).join('')}
    </ul>`;
}

// ===== THE TALK =====

const OPTION_TEXT: Record<ConvinceOption, [string, string, string, string]> = {
  PROJECT: ['Jelaskan perannya', 'Explain his role', 'Lebih meyakinkan bila dia pemain utama.', 'More convincing if he is a starter.'],
  STRENGTHEN: ['Janjikan pemain baru', 'Promise a signing', '', ''],
  RESULT: ['Janjikan hasil musim ini', 'Promise a result', '', ''],
  CONTRACT: ['Janjikan kontrak baru', 'Promise a new contract', '', ''],
  SELL_IF: ['Izinkan pergi dengan harga tertentu', 'Let him go at a price', '', ''],
  LOYALTY: ['Ingatkan kebersamaan', 'Appeal to loyalty', 'Bergantung pada loyalitasnya.', 'Depends on how loyal he is.'],
  FIRM: ['Tahan dengan tegas', 'Hold him to his contract', 'Hubungan memburuk walaupun dia menurut, dan efeknya lebih singkat.', 'Costs rapport even if he obeys, and wears off sooner.']
};

function optionRow(p: Player, c: ConvinceChance): string {
  const [id, en, descId, descEn] = OPTION_TEXT[c.option];
  const desc = c.blocked ?? (c.promise ? `${promiseTitle({ ...c.promise, id: '' })}, ${promiseDeadline({ ...c.promise, id: '' })}.` : L(descId, descEn));
  return `
    <button type="button" class="talk-option" data-action="future-say" data-player-id="${p.id}" data-option="${c.option}" ${c.blocked ? 'disabled' : ''}>
      <span class="talk-option-text"><span class="txt-bold">${L(id, en)}</span><span class="txt-sec">${desc}</span></span>
      ${c.blocked ? '' : `<span class="talk-option-chance"><span class="num">${c.chance}%</span><span class="txt-sec">${L('peluang', 'chance')}</span></span>`}
    </button>`;
}

function shell(p: Player, body: string, footer: string): void {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${L(`Masa depan ${p.baseName}`, `${p.baseName}'s future`)}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    ${body}
    <div class="modal-footer-actions">${footer}</div>`);
}

const closeButton = (): string => `<button type="button" class="btn-sm" data-action="modal-close">${L('Tutup', 'Close')}</button>`;

function openTalk(p: Player): void {
  const factors = convinceFactors(p);
  shell(
    p,
    `${futureStatus(p, false)}
     ${
       factors.length
         ? `<details class="talk-factors"><summary>${L('Yang memengaruhi peluang', 'What shapes the chance')}</summary>
            <div class="kv-list">${factors.map((f) => `<div class="kv-row"><span class="kv-lbl">${f.label}</span><span class="kv-val num ${f.value > 0 ? 'txt-win' : 'txt-loss'}">${f.value > 0 ? '+' : '−'}${Math.abs(f.value)}</span></div>`).join('')}</div></details>`
         : ''
     }
     <div class="talk-options">${convinceChances(p).map((c) => optionRow(p, c)).join('')}</div>
     <p class="deal-hint">${L('Satu kali bicara, lalu tunggu sepekan. Janji yang dilanggar menurunkan kepercayaan semua pemain.', 'One talk, then a week\'s wait. A broken promise costs you every player\'s trust.')}</p>`,
    `${p.transferListed || !STATE.offSeason ? '' : `<button type="button" class="btn-sm" data-action="list-open" data-player-id="${p.id}">${L('Masukkan daftar jual', 'Put up for sale')}</button>`}${closeButton()}`
  );
}

function showResult(p: Player, r: ConvinceResult): void {
  const promise = promiseOf(p.id);
  const next = p.unrest?.nextTalk;
  shell(
    p,
    `<blockquote class="deal-quote">${r.coach}<cite>${L('Kamu', 'You')}</cite></blockquote>
     <blockquote class="deal-quote">${r.reply}<cite>${p.baseName}</cite></blockquote>
     <p class="talk-outcome ${r.ok ? 'txt-win' : 'txt-loss'}">${r.ok ? L('Dia memilih bertahan.', 'He chooses to stay.') : L('Dia belum yakin.', 'He is not convinced.')}</p>
     <ul class="inbox-chips talk-effects">${r.effects.map((e) => `<li class="num">${e}</li>`).join('')}</ul>
     ${r.ok && promise ? `<p class="deal-status">${L('Janjimu', 'Your promise')}: ${promiseTitle(promise)}, ${promiseDeadline(promise)}.</p>` : ''}
     ${!r.ok && next ? `<p class="deal-hint">${L(`Kamu bisa mencoba lagi mulai ${paymentDate(next, true)}.`, `You can try again from ${paymentDate(next, true)}.`)}</p>` : ''}`,
    closeButton()
  );
}

registerActions({
  'future-open': (el) => {
    const p = ours(el.dataset.playerId);
    if (p && !talkBlocked(p)) openTalk(p);
  },
  'future-say': (el) => {
    const p = ours(el.dataset.playerId);
    const r = p && convince(p.id, el.dataset.option as ConvinceOption);
    if (!p || !r) return;
    void autoSaveCareer();
    showResult(p, r);
  }
});
