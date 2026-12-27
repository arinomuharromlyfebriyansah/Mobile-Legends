import { getLang, L, setLang } from '../core/i18n';
import { autoSaveCareer, autoSaveMatch } from '../core/persistence';
import { STATE, stopLiveTimer } from '../core/state';
import { drawWheel } from '../engine/draft';
import { renderJobMarketScreen } from './boardView';
import { startLiveStage } from './liveStage';
import { liveLines, renderMatch } from './matchView';
import { closeDrawer } from './modals';
import { morph } from './morph';
import { renderSummary } from './postseason';
import { renderSeason } from './seasonHub';
import { renderDraft, renderSetup } from './setupDraft';
import { applyClubThemeAccent } from './sidebar';
import { renderTopBar } from './topbar';

export function toggleLang(): void {
  setLang(getLang() === 'id' ? 'en' : 'id');
  render();
}

/** Back to the main menu. A career is saved first, so it can be continued from there. */
export function confirmReset(): void {
  if (
    STATE.screen === 'DRAFT' &&
    !confirm(L('Kembali ke Menu Utama? Draft yang belum selesai tidak disimpan.', 'Return to Main Menu? An unfinished draft is not saved.'))
  ) {
    return;
  }
  stopLiveTimer();
  closeDrawer();
  const saved = autoSaveCareer();
  STATE.match = null;
  STATE.screen = 'SETUP';
  render();
  void saved.then(render);
}

type ScrollMark = { sel: string; idx: number; top: number; left: number };

let lastView = '';

function viewKey(): string {
  return `${STATE.screen}:${STATE.hubTab}:${STATE.match?.phase ?? ''}`;
}

/** Remembers inner scroll positions, unless the user just re-sorted or re-filtered the list. */
function readScroll(app: HTMLElement): ScrollMark[] {
  if (document.activeElement?.matches?.('[data-action="dt-sort"], [role="tab"], input, select')) return [];
  const marks: ScrollMark[] = [];
  app.querySelectorAll<HTMLElement>('[class]').forEach((el) => {
    if (!el.scrollTop && !el.scrollLeft) return;
    const sel = `.${[...el.classList].map((c) => CSS.escape(c)).join('.')}`;
    marks.push({ sel, idx: [...app.querySelectorAll(sel)].indexOf(el), top: el.scrollTop, left: el.scrollLeft });
  });
  return marks;
}

/** A selector that finds the same control again after its markup is rebuilt. */
function readFocus(): string | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el?.dataset?.action || !el.closest('#app, #topBar')) return null;
  return Object.entries(el.dataset)
    .map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(v ?? '')}"]`)
    .join('');
}

export function render(): void {
  const root = typeof document !== 'undefined' ? document.getElementById('app') : null;
  const view = viewKey();
  // A running game changes a few numbers at a time: the page stays and only those change
  const same = view === lastView && STATE.screen === 'MATCH' && STATE.match?.phase === 'LIVE';
  const marks = root && view === lastView && !same ? readScroll(root) : [];
  const focusSel = root && !same ? readFocus() : null;
  const viewChanged = lastView !== '' && view !== lastView;
  lastView = view;

  renderScreen(same);
  autoSaveMatch();

  if (!root) return;
  if (viewChanged) window.scrollTo(0, 0);
  for (const m of marks) {
    const el = root.querySelectorAll<HTMLElement>(m.sel)[m.idx];
    if (el) {
      el.scrollTop = m.top;
      el.scrollLeft = m.left;
    }
  }
  if (focusSel && document.activeElement === document.body) {
    document.querySelector<HTMLElement>(`#app ${focusSel}, #topBar ${focusSel}`)?.focus({ preventScroll: true });
  }
}

function renderScreen(same: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.lang = getLang();
  applyClubThemeAccent();
  const topBar = document.getElementById('topBar');
  if (topBar) {
    if (same) morph(topBar, renderTopBar());
    else topBar.innerHTML = renderTopBar();
  }

  const app = document.getElementById('app');
  if (!app) return;
  if (STATE.screen === 'SETUP') app.innerHTML = renderSetup();
  else if (STATE.screen === 'DRAFT') {
    app.innerHTML = renderDraft();
    drawWheel(STATE.wheelSlices, STATE.wheelAngle);
  } else if (STATE.screen === 'SEASON') app.innerHTML = renderSeason();
  else if (STATE.screen === 'MATCH') {
    if (same) morph(app, renderMatch());
    else app.innerHTML = renderMatch();
    if (STATE.match?.phase === 'LIVE') startLiveStage(liveLines);
  } else if (STATE.screen === 'SUMMARY') app.innerHTML = renderSummary();
  else if (STATE.screen === 'JOB_MARKET') app.innerHTML = renderJobMarketScreen();
}
