import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { fmtDay, getNextUserMatch, getUserMatchOnDay } from '../engine/calendar';
import { playPreSeasonCupLive, simPreSeasonCup } from '../engine/mdlLeague';
import { advanceDay, openPreMatchForRegular } from '../engine/season';
import type { InboxMessage } from '../types';
import { registerActions } from './events';
import { icon, stripEmoji, type IconName } from './icons';
import { closeModal, openModal } from './modals';

/** Last pre-season day: advancing past it auto-simulates an unplayed cup. */
const CUP_LAST_DAY = 6;
const MAX_STEP = 14;
const MAX_NEWS = 4;

type StopReason = 'MATCH' | 'CUP' | 'URGENT' | 'NONE';

interface Snapshot {
  day: number;
  inboxIds: Set<string>;
  stamina: number;
  morale: number;
  chemistry: number;
  scout: number;
}

function cupPending(): boolean {
  return Boolean(STATE.preSeasonCup && STATE.preSeasonCup.status !== 'COMPLETED');
}

function atCupDeadline(): boolean {
  return cupPending() && STATE.calDay === CUP_LAST_DAY;
}

/** Days until the next planned stop, for the Continue button. Urgent messages can stop it earlier. */
export function getContinueTarget(): { days: number; kind: 'CUP' | 'MATCH' } | null {
  if (cupPending() && STATE.calDay <= CUP_LAST_DAY) return { days: CUP_LAST_DAY - STATE.calDay, kind: 'CUP' };
  const next = getNextUserMatch();
  return next ? { days: next.daysAway, kind: 'MATCH' } : null;
}

function snapshot(): Snapshot {
  const starters = STATE.roster.slice(0, 5).filter((p) => p !== null);
  const avg = (pick: (p: (typeof starters)[number]) => number): number =>
    starters.length ? Math.round(starters.reduce((a, p) => a + pick(p), 0) / starters.length) : 0;
  return {
    day: STATE.calDay,
    inboxIds: new Set((STATE.inbox || []).map((msg) => msg.id)),
    stamina: avg((p) => p?.stamina ?? 92),
    morale: avg((p) => p?.morale ?? 74),
    chemistry: Math.round(STATE.teamChemistry ?? 72),
    scout: Math.round(STATE.scout ?? 0)
  };
}

function newMessages(before: Snapshot): InboxMessage[] {
  return (STATE.inbox || []).filter((msg) => !before.inboxIds.has(msg.id));
}

/** Advance day by day, stopping at anything the manager should decide on. */
export function continueCareer(): void {
  if (STATE.screen !== 'SEASON') return;
  const before = snapshot();
  let reason: StopReason = 'NONE';

  for (let i = 0; i <= MAX_STEP; i++) {
    if (STATE.screen !== 'SEASON') break;
    if (getUserMatchOnDay(STATE.calDay)) {
      reason = 'MATCH';
      break;
    }
    if (atCupDeadline()) {
      reason = 'CUP';
      break;
    }
    if (i > 0 && newMessages(before).some((msg) => msg.urgent && !msg.read)) {
      reason = 'URGENT';
      break;
    }
    if (i === MAX_STEP || !advanceDay(true)) break;
  }

  requestRender();
  if (STATE.screen === 'SEASON') showSummary(before, reason);
}

/** Dashboard "+1 day": same guard, so the cup is never simulated by accident. */
export function advanceOneDay(): void {
  if (atCupDeadline()) {
    showSummary(snapshot(), 'CUP');
    return;
  }
  advanceDay(false);
}

function deltaRow(label: string, from: number, to: number, unit = '%'): string {
  const d = to - from;
  const cls = d > 0 ? 'txt-win' : d < 0 ? 'txt-loss' : 'txt-muted';
  const change = d === 0 ? L('tetap', 'no change') : `${d > 0 ? '+' : ''}${d}`;
  return `
    <div class="cont-stat">
      <span class="cont-stat-lbl">${label}</span>
      <span class="cont-stat-val num">${to}${unit}</span>
      <span class="cont-stat-delta num ${cls}">${change}</span>
    </div>
  `;
}

function stopCopy(reason: StopReason, news: InboxMessage[]): { ic: IconName; title: string; text: string } {
  if (reason === 'MATCH') {
    const um = getUserMatchOnDay(STATE.calDay);
    return {
      ic: 'swords',
      title: L(`Hari pertandingan: vs ${um?.opp.name ?? ''}`, `Match day: vs ${um?.opp.name ?? ''}`),
      text: um?.label ?? ''
    };
  }
  if (reason === 'CUP') {
    const isFinal = STATE.preSeasonCup?.status === 'SEMI_DONE';
    return {
      ic: 'trophy',
      title: isFinal
        ? L('Final Pre-Season Cup menunggu', 'The Pre-Season Cup final is waiting')
        : L('Pre-Season Cup belum dimainkan', 'The Pre-Season Cup has not been played'),
      text: L(
        'Ini hari terakhir sebelum Week 1. Mainkan sendiri, atau simulasikan hasilnya.',
        'This is the last day before Week 1. Play it yourself, or simulate the result.'
      )
    };
  }
  if (reason === 'URGENT') {
    const msg = news.find((x) => x.urgent && !x.read);
    return {
      ic: 'alert',
      title: msg ? stripEmoji(L(msg.titleId, msg.titleEn)) : L('Pesan penting', 'Urgent message'),
      text: L('Waktu dihentikan karena butuh keputusanmu.', 'Time stopped because this needs your decision.')
    };
  }
  return {
    ic: 'calendar',
    title: L('Waktu berjalan', 'Time has passed'),
    text: L('Tidak ada pertandingan dalam rentang ini.', 'No match in this period.')
  };
}

function footerFor(reason: StopReason, news: InboxMessage[]): string {
  const later = `<button type="button" class="btn-sm" data-action="modal-close">${L('Ke dashboard', 'Go to dashboard')}</button>`;
  if (reason === 'MATCH') {
    return `${later}<button type="button" class="btn-primary" data-action="continue-prematch" data-autofocus>${icon('swords', 14)} ${L('Siapkan pertandingan', 'Prepare for the match')}</button>`;
  }
  if (reason === 'CUP') {
    const isFinal = STATE.preSeasonCup?.status === 'SEMI_DONE';
    return `
      ${later}
      <div class="cont-actions">
        <button type="button" class="btn-sm" data-action="continue-cup-sim">${icon('fastForward', 13)} ${L('Simulasikan', 'Simulate')}</button>
        <button type="button" class="btn-primary" data-action="continue-cup-live" data-autofocus>${icon('play', 14)} ${isFinal ? L('Mainkan final', 'Play the final') : L('Mainkan semifinal', 'Play the semifinal')}</button>
      </div>`;
  }
  if (reason === 'URGENT') {
    const msg = news.find((x) => x.urgent && !x.read);
    if (msg) {
      return `${later}<button type="button" class="btn-primary" data-action="dash-open-inbox-msg" data-msg-id="${msg.id}" data-autofocus>${icon('inbox', 14)} ${L('Buka pesan', 'Open message')}</button>`;
    }
  }
  return `<span></span><button type="button" class="btn-primary" data-action="modal-close" data-autofocus>${L('Ke dashboard', 'Go to dashboard')}</button>`;
}

function showSummary(before: Snapshot, reason: StopReason): void {
  const now = snapshot();
  const days = now.day - before.day;
  const news = newMessages(before);
  const copy = stopCopy(reason, news);
  const listed = news.slice(0, MAX_NEWS);
  const hidden = news.length - listed.length;

  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${icon(copy.ic, 18)} ${copy.title}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="cont-text">${copy.text}</p>
    ${
      days > 0
        ? `
      <div class="modal-section">
        <h3 class="cont-heading">${L(`${days} hari berlalu`, days === 1 ? '1 day passed' : `${days} days passed`)}
          <span class="cont-range num">${fmtDay(before.day)} – ${fmtDay(now.day)}</span>
        </h3>
        <div class="cont-stats">
          ${deltaRow(L('Stamina starter', 'Starter stamina'), before.stamina, now.stamina)}
          ${deltaRow('Morale', before.morale, now.morale, '')}
          ${deltaRow('Chemistry', before.chemistry, now.chemistry)}
          ${deltaRow(L('Scouting lawan', 'Opponent scouting'), before.scout, now.scout)}
        </div>
      </div>`
        : ''
    }
    ${
      listed.length
        ? `
      <div class="modal-section">
        <h3 class="cont-heading">${L('Yang terjadi', 'What happened')}</h3>
        <ul class="cont-news">
          ${listed
            .map(
              (msg) => `
            <li><button type="button" class="cont-news-btn" data-action="dash-open-inbox-msg" data-msg-id="${msg.id}">
              <span>${stripEmoji(L(msg.titleId, msg.titleEn))}</span>${icon('chevronRight', 14)}
            </button></li>`
            )
            .join('')}
        </ul>
        ${hidden > 0 ? `<p class="cont-more">${L(`${hidden} pesan lain ada di Inbox.`, `${hidden} more in your Inbox.`)}</p>` : ''}
      </div>`
        : ''
    }
    <div class="modal-footer-actions">${footerFor(reason, news)}</div>
  `);
  document.querySelector<HTMLElement>('#modalContent [data-autofocus]')?.focus();
}

let bound = false;

export function initContinueBindings(): void {
  if (bound) return;
  bound = true;
  registerActions({
    'topbar-continue': () => continueCareer(),
    'continue-prematch': () => {
      closeModal();
      openPreMatchForRegular(getUserMatchOnDay(STATE.calDay));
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
