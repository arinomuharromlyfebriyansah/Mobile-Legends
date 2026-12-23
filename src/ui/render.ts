import { getLang, setLang } from '../core/i18n';
import { STATE, stopLiveTimer } from '../core/state';
import { drawWheel } from '../engine/draft';
import { renderJobMarketScreen } from './boardView';
import { drawLandOfDawnMinimap } from './components/minimap2d';
import { renderMatch, revealPausePrompt } from './matchView';
import { closeDrawer } from './modals';
import { renderOffSeasonScreen } from './offSeasonView';
import { renderIntl, renderPlayoffs, renderSummary } from './postseason';
import { renderSeason } from './seasonHub';
import { renderDraft, renderSetup } from './setupDraft';
import { applyClubThemeAccent } from './sidebar';
import { renderTopBar } from './topbar';

export function toggleLang(): void {
  setLang(getLang() === 'id' ? 'en' : 'id');
  render();
}

export function confirmReset(): void {
  if (
    STATE.screen !== 'SETUP' &&
    !confirm(
      getLang() === 'id'
        ? 'Kembali ke Menu Utama? Progres musim berjalan akan hilang.'
        : 'Return to Main Menu? Active progress will be lost.'
    )
  ) {
    return;
  }
  stopLiveTimer();
  closeDrawer();
  STATE.match = null;
  STATE.screen = 'SETUP';
  render();
}

export function render(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = getLang();
  applyClubThemeAccent();
  const topBar = document.getElementById('topBar');
  if (topBar) topBar.innerHTML = renderTopBar();

  const app = document.getElementById('app');
  if (!app) return;
  if (STATE.screen === 'SETUP') app.innerHTML = renderSetup();
  else if (STATE.screen === 'DRAFT') {
    app.innerHTML = renderDraft();
    drawWheel(STATE.wheelSlices, STATE.wheelAngle);
  } else if (STATE.screen === 'SEASON') app.innerHTML = renderSeason();
  else if (STATE.screen === 'MATCH') {
    app.innerHTML = renderMatch();
    if (STATE.match?.phase === 'LIVE') {
      const cvs = document.getElementById('liveMinimapCanvas') as HTMLCanvasElement | null;
      if (cvs) drawLandOfDawnMinimap(cvs, STATE.match);
      revealPausePrompt();
    }
  } else if (STATE.screen === 'PLAYOFFS') app.innerHTML = renderPlayoffs();
  else if (STATE.screen === 'INTL') app.innerHTML = renderIntl();
  else if (STATE.screen === 'SUMMARY') app.innerHTML = renderSummary();
  else if (STATE.screen === 'OFFSEASON') app.innerHTML = renderOffSeasonScreen();
  else if (STATE.screen === 'JOB_MARKET') app.innerHTML = renderJobMarketScreen();
}
