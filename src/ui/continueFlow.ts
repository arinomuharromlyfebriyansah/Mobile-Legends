import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { playPreSeasonCupLive, simPreSeasonCup } from '../engine/mdlLeague';
import { advanceDay, concludeSeason, finishOffSeasonAndStartSeason } from '../engine/season';
import { pendingScreen, seasonOver } from '../engine/seasonFlow';
import { advanceOffSeasonDay } from '../engine/transferEngine';
import type { InboxMessage } from '../types';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { closeModal, openModal } from './modals';

/** Last pre-season day: advancing past it auto-simulates an unplayed cup. */
const CUP_LAST_DAY = 6;

function atCupDeadline(): boolean {
  return STATE.calDay === CUP_LAST_DAY && Boolean(STATE.preSeasonCup && STATE.preSeasonCup.status !== 'COMPLETED');
}

/** The "Lanjut" button: one click is one day, except where the manager has to decide something first. */
export function continueCareer(): void {
  if (STATE.screen === 'OFFSEASON') {
    const os = STATE.offSeason;
    if (os && os.day < os.maxDays) advanceOffSeasonDay();
    else finishOffSeasonAndStartSeason();
    void autoSaveCareer();
    return;
  }
  if (STATE.screen !== 'SEASON') return;
  const pending = pendingScreen();
  if (pending) {
    STATE.screen = pending;
    requestRender();
    return;
  }
  if (seasonOver()) {
    concludeSeason();
    return;
  }
  if (atCupDeadline()) {
    showCupPrompt();
    return;
  }
  const seen = new Set((STATE.inbox || []).map((msg) => msg.id));
  advanceDay(false);
  if (STATE.screen !== 'SEASON') return;
  const urgent = (STATE.inbox || []).find((msg) => !seen.has(msg.id) && msg.urgent && !msg.read);
  if (urgent) showUrgentPrompt(urgent);
}

function openPrompt(title: string, text: string, actions: string): void {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${title}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="cont-text">${text}</p>
    <div class="modal-footer-actions">
      <button type="button" class="btn-sm" data-action="modal-close">${L('Nanti saja', 'Not now')}</button>
      <div class="cont-actions">${actions}</div>
    </div>
  `);
  document.querySelector<HTMLElement>('#modalContent .cont-actions .btn-primary')?.focus();
}

function showCupPrompt(): void {
  const isFinal = STATE.preSeasonCup?.status === 'SEMI_DONE';
  openPrompt(
    `${icon('trophy', 18)} ${
      isFinal
        ? L('Final Pre-Season Cup menunggu', 'The Pre-Season Cup final is waiting')
        : L('Pre-Season Cup belum dimainkan', 'The Pre-Season Cup has not been played')
    }`,
    L(
      'Ini hari terakhir turnamen pramusim. Mainkan sendiri, atau simulasikan hasilnya.',
      'This is the last day of the pre-season tournament. Play it yourself, or simulate the result.'
    ),
    `
      <button type="button" class="btn-sm" data-action="continue-cup-sim">${icon('fastForward', 13)} ${L('Simulasikan', 'Simulate')}</button>
      <button type="button" class="btn-primary" data-action="continue-cup-live">${icon('play', 14)} ${isFinal ? L('Mainkan final', 'Play the final') : L('Mainkan semifinal', 'Play the semifinal')}</button>
    `
  );
}

function showUrgentPrompt(msg: InboxMessage): void {
  openPrompt(
    `${icon('alert', 18)} ${stripEmoji(L(msg.titleId, msg.titleEn))}`,
    stripEmoji(L(msg.bodyId, msg.bodyEn)),
    `<button type="button" class="btn-primary" data-action="dash-open-inbox-msg" data-msg-id="${msg.id}">${icon('inbox', 14)} ${L('Buka pesan', 'Open message')}</button>`
  );
}

let bound = false;

export function initContinueBindings(): void {
  if (bound) return;
  bound = true;
  registerActions({
    'topbar-continue': () => continueCareer(),
    'continue-cup-live': () => {
      closeModal();
      playPreSeasonCupLive();
    },
    'continue-cup-sim': () => {
      closeModal();
      simPreSeasonCup(false);
    }
  });
}
