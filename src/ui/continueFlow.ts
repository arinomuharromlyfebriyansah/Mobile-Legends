import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { navigateToHubTab } from '../engine/clubInfoEngine';
import { markInboxRead } from '../engine/lockerRoom';
import { playPreSeasonCupLive, simPreSeasonCup } from '../engine/mdlLeague';
import { advanceDay, concludeSeason } from '../engine/season';
import { pendingScreen, seasonOver } from '../engine/seasonFlow';
import { fillSquad, passTask, todayTasks, type TodayTask } from '../engine/todayTasks';
import { openDelegation } from './delegationView';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { closeModal, openModal } from './modals';
import { isReading, openInboxMessage } from './seasonHub';

/** The "Lanjut" button: one click is one day, unless something ends today (engine/todayTasks.ts). */
export function continueCareer(): void {
  if (STATE.screen !== 'SEASON') return;
  const pending = pendingScreen();
  if (pending) {
    STATE.screen = pending;
    requestRender();
    return;
  }
  if (heldToday()) return;
  if (seasonOver()) {
    concludeSeason();
    return;
  }
  advanceDay(false);
}

/** Shows what holds the day. True when there is something, so the caller must not go on. */
export function heldToday(): boolean {
  const tasks = todayTasks();
  if (!tasks.length) return false;
  const only = tasks.length === 1 ? tasks[0] : null;
  // A single letter opens at once. Pressing again while reading it offers the way past it.
  if (only?.kind === 'REGISTER' && STATE.hubTab !== 'REGISTER') {
    openTask(only);
    return true;
  }
  if (only && (only.kind === 'PRESS' ? STATE.hubTab !== 'MEDIA' : only.msgId && !isReading(only.msgId))) {
    openTask(only);
    return true;
  }
  showToday(tasks);
  return true;
}

function openTask(t: TodayTask): void {
  // Reading the news of a rival bid is enough; the answer has its own deadline
  if (t.kind === 'RACE') passTask(t.id);
  closeModal();
  if (t.kind === 'REGISTER') {
    navigateToHubTab('REGISTER');
    return;
  }
  if (t.kind === 'PRESS') {
    if (t.msgId) markInboxRead(t.msgId);
    navigateToHubTab('MEDIA');
    return;
  }
  openInboxMessage(t.msgId);
}

function taskButtons(t: TodayTask): string {
  const pass = t.pass ? `<button type="button" class="btn-sm" data-action="today-pass" data-task="${t.id}">${t.pass}</button>` : '';
  switch (t.kind) {
    case 'SHORT_SQUAD':
      return `<button type="button" class="btn-sm" data-action="today-scout">${L('Cari sendiri', 'Look myself')}</button>
        <button type="button" class="btn-primary" data-action="today-fill">${L('Asisten carikan pemain', 'Let the assistant sign')}</button>`;
    case 'LINEUP':
      return `${pass}<button type="button" class="btn-primary" data-action="today-tactics">${L('Buka Taktik', 'Open Tactics')}</button>`;
    case 'REGISTER':
      return `<button type="button" class="btn-primary" data-action="today-open" data-task="${t.id}">${L('Pilih pemain', 'Pick players')}</button>`;
    case 'CUP':
      return `<button type="button" class="btn-sm" data-action="continue-cup-sim">${t.pass}</button>
        <button type="button" class="btn-primary" data-action="continue-cup-live">${L('Mainkan', 'Play')}</button>`;
    case 'CONTRACT':
    case 'PROMISE':
      return `${pass}<button type="button" class="btn-primary" data-action="fin-renew" data-slot="${t.slot}">${L('Tawarkan kontrak', 'Offer a contract')}</button>`;
    case 'PRESS':
      return `${pass}<button type="button" class="btn-primary" data-action="today-open" data-task="${t.id}">${L('Hadiri', 'Attend')}</button>`;
    default:
      return `${pass}${
        t.msgId
          ? `<button type="button" class="btn-primary" data-action="today-open" data-task="${t.id}">${L('Buka', 'Open')}</button>`
          : t.playerId
            ? `<button type="button" class="btn-primary" data-action="deal-player" data-player-id="${t.playerId}">${L('Lihat profil', 'View profile')}</button>`
            : ''
      }`;
  }
}

function showToday(tasks: TodayTask[]): void {
  // Losing players for good is decided one by one
  const canPassAll = tasks.length > 1 && tasks.every((t) => t.pass && t.kind !== 'CONTRACT');
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${L('Selesaikan hari ini', 'To settle today')}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <ul class="today-list">
      ${tasks
        .map(
          (t) => `<li class="today-item">
            <div class="today-text"><span class="txt-bold">${stripEmoji(t.title)}</span><span class="txt-sec">${t.detail}</span></div>
            <div class="today-actions">${taskButtons(t)}</div>
          </li>`
        )
        .join('')}
    </ul>
    <div class="modal-footer-actions">
      <button type="button" class="btn-sm" data-action="modal-close">${L('Tutup', 'Close')}</button>
      <button type="button" class="btn-sm" data-action="open-delegation">${L('Tugas asisten', 'Assistant duties')}</button>
      ${canPassAll ? `<button type="button" class="btn-sm" data-action="today-pass-all">${L('Lewati semua dan lanjut', 'Let all pass and continue')}</button>` : ''}
    </div>
  `);
}

/** After one decision: the rest of the list, or back to the page when nothing is left. */
function refreshToday(): void {
  void autoSaveCareer();
  const tasks = todayTasks();
  if (tasks.length) showToday(tasks);
  else closeModal();
  requestRender();
}

let bound = false;

export function initContinueBindings(): void {
  if (bound) return;
  bound = true;
  registerActions({
    'topbar-continue': () => continueCareer(),
    'open-delegation': () => openDelegation(),
    'today-open': (el) => {
      const t = todayTasks().find((x) => x.id === el.dataset.task);
      if (t) openTask(t);
    },
    'today-pass': (el) => {
      passTask(el.dataset.task ?? '');
      refreshToday();
    },
    'today-pass-all': () => {
      // Passing one can end another, so go by what was on the list
      todayTasks().forEach((t) => passTask(t.id));
      closeModal();
      if (!todayTasks().length) continueCareer();
      else refreshToday();
    },
    'today-fill': () => {
      fillSquad();
      refreshToday();
    },
    'today-scout': () => {
      closeModal();
      STATE.hubTab = 'SCOUTING';
      requestRender();
    },
    'today-tactics': () => {
      closeModal();
      navigateToHubTab('TACTICS');
    },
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
