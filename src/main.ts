import '@fontsource-variable/inter';
import '@fontsource/saira-condensed/latin-600.css';
import '@fontsource/saira-condensed/latin-700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';

import {
  autoSaveCareer,
  deleteSaveSlot,
  exportSaveJson,
  importSaveJsonFile,
  loadFromSlot,
  refreshSaveSlots,
  saveToSlot
} from './core/persistence';
import { setRenderer, STATE } from './core/state';
import { FRANCHISE_ORGS } from './data/rosters';
import {
  applyTrainTemplate,
  getUserMatchOnDay,
  getWeekOfDay,
  setDayTraining
} from './engine/calendar';
import {
  pickCoach,
  placeInSlot,
  selectCandidate,
  spinWheel,
  startDraft,
  useReroll
} from './engine/draft';
import {
  navBack,
  navForward,
  navigateToHubTab,
  openClubInfo,
  setClubInfoTab
} from './engine/clubInfoEngine';
import {
  delegateDraftToCoach,
  evaluateHeroDraft,
  selectHeroInDraft,
  setDraftRoleFilter,
  setDraftSearch,
  setDraftStance,
  swapDraftRoles
} from './engine/heroDraft';
import {
  beginLiveGame,
  callTacticalTimeout,
  deliverIndivTalk,
  deliverInterTalk,
  deliverPreTalk,
  enterHeroDraft,
  finishMatchSeries,
  liveChangeFocus,
  liveChangePlan,
  liveChangeStance,
  liveSkipToEnd,
  proceedToNextGame,
  proceedToNextGameAuto,
  quickDraftAndStartLive,
  setLiveSpeed,
  swapStarterInMatch,
  toggleLivePause,
  triggerShout
} from './engine/liveMatch';
import {
  markAllInboxRead,
  markInboxRead,
  resolvePlayerComplaint,
  setInboxFilter
} from './engine/lockerRoom';
import { playPreSeasonCupLive, simPreSeasonCup } from './engine/mdlLeague';
import {
  acceptManagerJob,
  advanceDay,
  confirmTransfer,
  continueToNextSeason,
  demoteToAcademy,
  enterOffSeasonWindow,
  launchSeason,
  openManagerJobMarket,
  openPreMatchForRegular,
  openTransferMarket,
  promoteFromAcademy,
  quickSimMatchToday,
  quickSimRegular,
  signWorldPlayer,
  startCareerS18,
  swapStarterWithSub
} from './engine/season';
import { initBoardBindings } from './ui/boardView';
import { initStaffBindings } from './ui/staffView';
import { initSeasonStatsBindings } from './ui/seasonStatsView';
import { initPrematchBindings } from './ui/prematchView';
import { initTacticsBindings } from './ui/tacticsView';
import { initRegisterBindings } from './ui/registerView';
import { initInstructionBindings } from './ui/instructionsView';
import { initMediaBindings } from './ui/mediaView';
import { initCoachCarouselBindings } from './ui/coachCarouselView';
import { initPlayerChatBindings } from './ui/playerChatView';
import { initClubInfoBindings } from './ui/clubInfoView';
import { initDraftBindings } from './ui/draftView';
import { confirmRenewContractForm, initFinancesBindings, openRenewContractModal } from './ui/financesView';
import { initMatchBindings } from './ui/matchView';
import { initMatchLayout } from './ui/matchLayout';
import {
  closeDrawer,
  closeModal,
  copyShareCard,
  initDrawerBindings,
  openDatabaseModal,
  openHallOfFame,
  openPlayerProfileModal,
  openWorldPlayerModal,
  resetCareerData
} from './ui/modals';
import { initTransferBindings } from './ui/transferView';
import { initKnockoutBindings } from './ui/knockoutView';
import { initPostseasonBindings } from './ui/postseason';
import { confirmReset, render, toggleLang } from './ui/render';
import { initSubTabsKeyboard } from './ui/components/tabs';
import { initUiEvents, onGlobalKeydown } from './ui/events';
import { initOverviewBindings } from './ui/seasonHub';
import { initSetupBindings } from './ui/setupDraft';
import { initSidebarBindings } from './ui/sidebar';
import { initTopBarBindings } from './ui/topbar';
import { initContinueBindings } from './ui/continueFlow';
import { initImagePackBindings } from './ui/imagePackView';

// Connect core renderer hook
setRenderer(render);

// Expose UI action handlers cleanly for declarative HTML event attributes
const globalBindings = {
  STATE,
  FRANCHISE_ORGS,
  render,
  toggleLang,
  confirmReset,
  openDatabaseModal,
  openHallOfFame,
  openPlayerProfileModal,
  openWorldPlayerModal,
  resetCareerData,
  closeModal,
  closeDrawer,
  copyShareCard,
  startCareerS18,
  enterOffSeasonWindow,
  openManagerJobMarket,
  acceptManagerJob,
  continueToNextSeason,
  promoteFromAcademy,
  demoteToAcademy,
  signWorldPlayer,
  openRenewContractModal,
  confirmRenewContractForm,
  startDraft,
  saveToSlot,
  loadFromSlot,
  deleteSaveSlot,
  exportSaveJson,
  importSaveJsonFile,
  spinWheel,
  useReroll,
  selectCandidate,
  placeInSlot,
  pickCoach,
  launchSeason,
  swapStarterWithSub,
  openTransferMarket,
  confirmTransfer,
  advanceDay,
  quickSimMatchToday,
  quickSimRegular,
  openPreMatchForRegular,
  getUserMatchOnDay,
  getWeekOfDay,
  setDayTraining,
  applyTrainTemplate,
  deliverPreTalk,
  deliverInterTalk,
  deliverIndivTalk,
  swapStarterInMatch,
  enterHeroDraft,
  quickDraftAndStartLive,
  callTacticalTimeout,
  selectHeroInDraft,
  delegateDraftToCoach,
  evaluateHeroDraft,
  swapDraftRoles,
  setDraftRoleFilter,
  setDraftSearch,
  setDraftStance,
  openClubInfo,
  setClubInfoTab,
  navigateToHubTab,
  navBack,
  navForward,
  beginLiveGame,
  toggleLivePause,
  setLiveSpeed,
  liveChangeStance,
  liveChangeFocus,
  liveChangePlan,
  triggerShout,
  liveSkipToEnd,
  proceedToNextGame,
  proceedToNextGameAuto,
  finishMatchSeries,
  markInboxRead,
  markAllInboxRead,
  setInboxFilter,
  resolvePlayerComplaint,
  simPreSeasonCup,
  playPreSeasonCupLive
};

Object.assign(window, globalBindings);

const backdrop = document.getElementById('modalBackdrop');
backdrop?.addEventListener('click', (e) => {
  if ((e.target as HTMLElement | null)?.id === 'modalBackdrop') {
    closeModal();
  }
});

const drawerBackdrop = document.getElementById('drawerBackdrop');
drawerBackdrop?.addEventListener('click', () => {
  closeDrawer();
});

// Initialize delegated shell events & shortcuts (no inline onclick for shell controls)
initContinueBindings();
initImagePackBindings();
initTopBarBindings({ toggleLang, confirmReset });
initSidebarBindings();
initOverviewBindings();
initFinancesBindings();
initStaffBindings();
initInstructionBindings();
initTacticsBindings();
initRegisterBindings();
initPrematchBindings();
initSeasonStatsBindings();
initMediaBindings();
initBoardBindings();
initPostseasonBindings();
initKnockoutBindings();
initDraftBindings();
initMatchBindings();
initMatchLayout();
initTransferBindings();
initSetupBindings();
initClubInfoBindings();
initCoachCarouselBindings();
initPlayerChatBindings();
initDrawerBindings();
initSubTabsKeyboard();
onGlobalKeydown((e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    closeModal();
    closeDrawer();
  }
});
initUiEvents();

// Leaving the tab in the middle of a match (typical on a phone) keeps the last moment
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && STATE.screen === 'MATCH') void autoSaveCareer();
});

render();
void refreshSaveSlots(true);
