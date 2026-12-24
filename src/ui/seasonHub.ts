import type {
  ClubInfoSubTab,
  Familiarity,
  GamePhase,
  InboxCategory,
  ScoutPool,
  IndivFocusId,
  MdlPlayerStat,
  MdlTeamStanding,
  PlanCategory,
  Player,
  Role,
  TacticalStyle,
  Team,
  TrainSessionId,
  TrainTemplateId
} from '../types';
import { knockoutOn, nextKnockoutDay } from '../engine/knockout';
import { getInternationalEventInfo } from '../engine/mdlLeague';
import { payments } from '../engine/payments';
import { absDay, dateParts, formatDate, fromAbsDay, getSeasonCalendar, isBreakWeek, leagueWeek, phaseOn } from '../engine/seasonCalendar';
import { INTL_ROUND_NAMES, knockoutLabel, nextEvent, PLAYOFF_ROUND_NAMES, registrationOpen, seasonOver, betweenSeasons, todayUserMatch } from '../engine/seasonFlow';
import { renderKnockoutTab, skipButton } from './knockoutView';
import { listedTag, renderTransferList, squadRoleName } from './listingView';
import { contractLeft } from './contractView';
import { heldToday } from './continueFlow';
import { futureTag, promisesOn } from './futureView';
import { futureLevel, levelLabel, talkBlocked, wantsOut } from '../engine/playerFuture';
import { dealButton, renderLetterActions, renderScoutingTalks, renderWindowTile } from './transferView';
import { renderCoachesTab } from './coachCarouselView';
import { renderChatTab } from './playerChatView';
import { getLang, L, t } from '../core/i18n';
import { logText } from '../core/activityLog';
import { autoSlotId, deleteSaveSlot, exportSaveJson, isAutoSlot, loadFromSlot, saveToSlot } from '../core/persistence';
import { clamp } from '../core/rng';
import { getSaveSlotsCache, requestRender, STATE } from '../core/state';
import { getAcademyRosterFromWorld } from '../data/activeDatabase';
import { getS18ClubProfile } from '../data/clubs';
import { getHeroById } from '../data/heroes';
import { ROLES, STYLES_ARR } from '../data/rosters';
import {
  assignScoutToPlayer,
  assignScoutToPool,
  cancelScoutAssignment,
  estOvr,
  estPa,
  freeScoutSlots,
  getScoutAssignments,
  looksLikeWonderkid,
  scoutStatusText,
  scoutView,
  visibleTrait
} from '../engine/scouting';
import { scoutKnowledgeCell, scoutOvrCell, scoutPaCell } from './components/scoutDisplay';
import { renderStaffTab } from './staffView';
import { renderAnalysisTab } from './analysisView';
import { renderMediaTab } from './mediaView';
import { renderInstructionsEditor } from './instructionsView';
import {
  DAY_SHORT_EN,
  DAY_SHORT_ID,
  GAMEPLAN_OPTS,
  INDIV_FOCUSES,
  optLabel,
  TRAIN_LIST,
  TRAIN_SESSIONS,
  TRAIN_TEMPLATES
} from '../data/tactics';
import { ensureBoardState, getDerbyInfo } from '../engine/boardEngine';
import {
  applyTrainTemplate,
  fmtDay,
  getDayPlan,
  getNextUserMatch,
  getRoundForDay,
  getUserMatchOnDay,
  getWeekOfDay,
  playedToday,
  setDayTraining
} from '../engine/calendar';
import { trainingEffects } from '../engine/trainingNotes';
import { navigateToHubTab, openClubInfo } from '../engine/clubInfoEngine';
import {
  calcCurrentMonthlyWageBillJt,
  calcMarketValueJt,
  ensureClubFinances,
  fmtJt,
  getPlayerMonthlyWageJt
} from '../engine/financeEngine';
import { ensureSeasonalPatch } from '../engine/heroDraft';
import { liveChangeFocus, liveChangePlan, liveChangeStance } from '../engine/liveMatch';
import { getUnreadInboxCount, markAllInboxRead, markInboxRead, resolvePlayerComplaint, setInboxFilter } from '../engine/lockerRoom';
import { getSortedMdlStandings, playPreSeasonCupLive, simPreSeasonCup } from '../engine/mdlLeague';
import { calcRoleOvr, checkImportQuota, fmtIDR, natFlag } from '../engine/ovr';
import {
  demoteToAcademy,
  getSortedStandings,
  openTodayMatch,
  openTransferMarket,
  promoteFromAcademy,
  quickSimMatchToday,
  quickSimRegular,
  signWorldPlayer,
  swapStarterWithSub
} from '../engine/season';
import {
  calcUserTeamStats,
  effRating,
  getEnemyPlan,
  getTacticalMatchup,
  initPlayerDyn,
  moraleBadge
} from '../engine/team';
import { handleBoardHistorySort, renderBoardTab } from './boardView';
import { handleClubInfoSubTab, renderClubInfoView } from './clubInfoView';
import {
  nextSortState,
  renderDataTable,
  type DataTableColumn,
  type SortDir,
  type TableSortState
} from './components/dataTable';
import { clubEmblem } from './components/emblem';
import { playerPhoto } from './components/packImage';
import { formStrip, ratingValue, roleTag, statBar } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { renderTile, renderTileEmpty } from './components/tile';
import { onGlobalKeydown, onOutsideClick, registerActions } from './events';
import { handleFinanceTableSort, openRenewContractModal, renderFinancesTab } from './financesView';
import { icon, stripEmoji } from './icons';
import { closeModal, getSelectedPlayerId, openPlayerProfileModal, openWorldPlayerModal, refreshProfile } from './modals';
import { renderFMShell } from './sidebar';

type SquadSubTabId = 'STARTERS' | 'SUBS' | 'ACADEMY' | 'CONTRACTS' | 'LISTING';
type ScoutAgeRange = 'ALL' | 'U19' | '20_23' | '24P';
type ScoutOvrRange = 'ALL' | '85P' | '80_84' | '75_79' | 'U75';
type LeagueMainSubTab = 'MPL' | 'SCHEDULE' | 'MDL';
type MdlSubTabId = 'STANDINGS' | 'PLAYERS' | 'PLAYOFFS';

let squadSubTab: SquadSubTabId = 'STARTERS';
let scoutAgeRange: ScoutAgeRange = 'ALL';
let scoutOvrRange: ScoutOvrRange = 'ALL';
let selectedInboxId: string | null = null;
let leagueScheduleOnlyUser = false;
let leagueMainTab: LeagueMainSubTab = 'MPL';
let mdlSubTab: MdlSubTabId = 'STANDINGS';

const tableSorts: Record<string, TableSortState> = {
  squad_starters: { key: 'slot', dir: 'asc' },
  squad_subs: { key: 'ovr', dir: 'desc' },
  squad_academy: { key: 'ovr', dir: 'desc' },
  squad_contracts: { key: 'seasons', dir: 'asc' },
  scouting_pool: { key: 'ovr', dir: 'desc' },
  league_standings: { key: 'rank', dir: 'asc' },
  mdl_standings: { key: 'rank', dir: 'asc' },
  mdl_players: { key: 'rating', dir: 'desc' }
};

let openFocusSlot: number | null = null;
let overviewBindingsReady = false;

function closeAllFocusMenus(): void {
  openFocusSlot = null;
  if (typeof document === 'undefined') return;
  document.querySelectorAll<HTMLElement>('.focus-menu.open').forEach((m) => m.classList.remove('open'));
  document.querySelectorAll<HTMLElement>('[data-action="focus-menu-toggle"][aria-expanded="true"]').forEach((b) => {
    b.setAttribute('aria-expanded', 'false');
  });
}

/** Place an open focus menu next to its trigger, outside any scrolling table (no clipping). */
function positionFloatingMenu(trigger: HTMLElement, menu: HTMLElement): void {
  const r = trigger.getBoundingClientRect();
  const h = menu.offsetHeight;
  const below = window.innerHeight - r.bottom;
  const top = below >= h + 8 || below >= r.top ? r.bottom + 4 : r.top - h - 4;
  menu.style.top = `${Math.max(8, top)}px`;
  menu.style.left = `${Math.max(8, r.right - menu.offsetWidth)}px`;
}

export function openInboxMessage(msgId: string | undefined): void {
  if (msgId) {
    selectedInboxId = msgId;
    markInboxRead(msgId);
  }
  navigateToHubTab('INBOX');
}

/** Is this letter on the screen right now? */
export function isReading(msgId: string): boolean {
  return STATE.hubTab === 'INBOX' && selectedInboxId === msgId;
}

export function initOverviewBindings(): void {
  if (overviewBindingsReady) return;
  overviewBindingsReady = true;
  // Floating focus menus are positioned once on open: close them when the page moves
  if (typeof window !== 'undefined') {
    window.addEventListener('scroll', () => openFocusSlot !== null && closeAllFocusMenus(), true);
    window.addEventListener('resize', () => openFocusSlot !== null && closeAllFocusMenus());
  }

  registerActions({
    'dash-prematch': () => {
      if (!heldToday()) openTodayMatch();
    },
    'dash-quick-sim-match': () => {
      if (!heldToday()) quickSimMatchToday(false);
    },
    'dash-quick-sim-reg': () => {
      if (!heldToday()) quickSimRegular();
    },
    'dash-open-transfer': () => {
      openTransferMarket();
    },
    'dash-cup-live': () => {
      playPreSeasonCupLive();
    },
    'dash-cup-sim': () => {
      simPreSeasonCup(false);
    },
    'dash-open-club': (el) => {
      const clubId = el.dataset.club || 'USER';
      const subTab = el.dataset.subtab as ClubInfoSubTab | undefined;
      openClubInfo(clubId, subTab);
    },
    'dash-open-player': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) openPlayerProfileModal(slot);
    },
    'dash-swap-starter': (el) => {
      const slot = Number(el.dataset.slot);
      const subSlot = el.dataset.subSlot !== undefined ? Number(el.dataset.subSlot) : undefined;
      if (!Number.isNaN(slot)) {
        swapStarterWithSub(slot, subSlot !== undefined && !Number.isNaN(subSlot) ? subSlot : undefined);
      }
    },
    'dash-open-inbox-msg': (el) => {
      closeModal();
      openInboxMessage(el.dataset.msgId);
    },
    'inbox-select': (el) => {
      const msgId = el.dataset.msgId;
      if (!msgId) return;
      selectedInboxId = msgId;
      markInboxRead(msgId);
      requestRender();
    },
    'inbox-mark-all': () => {
      markAllInboxRead();
    },
    'dt-sort': (el) => {
      const tableId = el.dataset.table;
      const col = el.dataset.col;
      const defDir = (el.dataset.defaultDir as SortDir | undefined) || 'desc';
      if (!tableId || !col) return;
      if (tableId === 'fin_contracts') {
        handleFinanceTableSort(col, defDir);
        return;
      }
      if (tableId === 'board_history') {
        handleBoardHistorySort(col, defDir);
        return;
      }
      tableSorts[tableId] = nextSortState(tableSorts[tableId], col, defDir);
      requestRender();
    },
    'subtab-select': (el) => {
      const group = el.dataset.group;
      const tabId = el.dataset.tabId;
      if (!group || !tabId) return;
      closeAllFocusMenus();
      if (group === 'squad') {
        squadSubTab = tabId as SquadSubTabId;
        requestRender();
      } else if (group === 'league') {
        leagueMainTab = tabId as LeagueMainSubTab;
        STATE.leagueSubTab = tabId === 'MDL' ? 'MDL' : 'MPL';
        requestRender();
      } else if (group === 'mdl') {
        mdlSubTab = tabId as MdlSubTabId;
        requestRender();
      } else if (group === 'inbox') {
        setInboxFilter(tabId as InboxCategory);
      } else if (group === 'clubinfo') {
        handleClubInfoSubTab(tabId);
      }
    },
    'save-export': () => {
      exportSaveJson();
    },
    'save-slot': (el) => {
      const id = el.dataset.slotId;
      const label = el.dataset.label;
      if (!id) return;
      const old = isAutoSlot(id) ? null : getSaveSlotsCache().find((x) => x.id === id);
      if (
        old &&
        !confirm(
          L(
            `${label ?? 'Slot'} berisi ${old.teamName}, S${old.seasonNum}, ${old.dayLabel} (${old.record}). Timpa dengan karier sekarang?`,
            `${label ?? 'This slot'} holds ${old.teamName}, S${old.seasonNum}, ${old.dayLabel} (${old.record}). Overwrite it with the current career?`
          )
        )
      )
        return;
      void saveToSlot(id, label);
    },
    'save-load': (el) => {
      const id = el.dataset.slotId;
      if (id) void loadFromSlot(id);
    },
    'save-delete': (el) => {
      const id = el.dataset.slotId;
      const s = getSaveSlotsCache().find((x) => x.id === id);
      if (!id || !confirm(L(`Hapus save ${s ? `${s.teamName} (${s.record})` : ''}? Tidak bisa dikembalikan.`, `Delete the save ${s ? `${s.teamName} (${s.record})` : ''}? This cannot be undone.`))) return;
      void deleteSaveSlot(id);
    },
    'tac-stance': (el) => {
      const st = el.dataset.stance as TacticalStyle | undefined;
      if (st) liveChangeStance(st);
    },
    'tac-focus': (el) => {
      const role = el.dataset.role as Role | undefined;
      if (role) liveChangeFocus(role);
    },
    'tac-plan': (el) => {
      const cat = el.dataset.cat as PlanCategory | undefined;
      const opt = el.dataset.opt;
      if (cat && opt) liveChangePlan(cat, opt);
    },
    'cal-week': (el) => {
      const dir = el.dataset.dir;
      if (dir === 'prev') STATE.calView = Math.max(calWeekRange()[0], STATE.calView - 1);
      else if (dir === 'next') STATE.calView = Math.min(calWeekRange()[1], STATE.calView + 1);
      else STATE.calView = getWeekOfDay(STATE.calDay);
      requestRender();
    },
    'cal-goto': (el) => {
      STATE.calView = getWeekOfDay(Number(el.dataset.day));
      requestRender();
      document.querySelector('.cal-subbar')?.scrollIntoView({ block: 'center' });
    },
    'cal-preset': (el) => {
      const preset = el.dataset.preset as TrainTemplateId | undefined;
      if (preset) applyTrainTemplate(preset, false);
    },
    'sched-filter': (el) => {
      leagueScheduleOnlyUser = el.dataset.onlyUser === '1';
      requestRender();
    },
    'focus-menu-toggle': (el, ev) => {
      ev.stopPropagation();
      const slot = Number(el.dataset.slot);
      if (Number.isNaN(slot)) return;
      const isSame = openFocusSlot === slot;
      closeAllFocusMenus();
      if (!isSame) {
        openFocusSlot = slot;
        const wrap = el.closest('.focus-ctrl');
        const menu = wrap?.querySelector<HTMLElement>('.focus-menu');
        if (menu) {
          menu.classList.add('open', 'floating');
          positionFloatingMenu(el, menu);
        }
        el.setAttribute('aria-expanded', 'true');
      }
    },
    'focus-select': (el) => {
      const slot = Number(el.dataset.slot);
      const focus = el.dataset.focus as IndivFocusId | undefined;
      closeAllFocusMenus();
      if (Number.isNaN(slot) || !focus) return;
      const p = STATE.roster[slot];
      if (!p) return;
      p.indivFocus = focus;
      requestRender();
    },
    'squad-talk': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) resolvePlayerComplaint(slot);
    },
    'squad-demote': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) demoteToAcademy(slot);
    },
    'squad-promote': (el) => {
      const playerId = el.dataset.playerId;
      if (playerId) promoteFromAcademy(playerId);
    },
    'squad-renew': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) openRenewContractModal(slot);
    },
    'scout-open-player': (el) => {
      const playerId = el.dataset.playerId;
      if (playerId) openWorldPlayerModal(playerId);
    },
    'scout-sign': (el) => {
      const playerId = el.dataset.playerId;
      if (playerId) signWorldPlayer(playerId);
    },
    'scout-assign-player': (el) => {
      const playerId = el.dataset.playerId;
      if (playerId) assignScoutToPlayer(playerId);
      refreshProfile('[data-action="scout-cancel"]');
    },
    'scout-assign-pool': (el) => {
      const pool = el.dataset.pool as ScoutPool | undefined;
      if (pool) assignScoutToPool(pool);
    },
    'scout-cancel': (el) => {
      const id = el.dataset.assignId;
      if (id) cancelScoutAssignment(id);
      refreshProfile('[data-action="scout-assign-player"]');
    },
    'scout-reset-filters': () => {
      STATE.scoutFilter = { query: '', tier: 'ALL', role: 'ALL', nat: 'ALL' };
      scoutAgeRange = 'ALL';
      scoutOvrRange = 'ALL';
      requestRender();
    }
  });

  onOutsideClick((target) => {
    if (openFocusSlot !== null && !target?.closest?.('.focus-ctrl')) {
      closeAllFocusMenus();
    }
  });

  onGlobalKeydown((event) => {
    if (event.key === 'Escape' && openFocusSlot !== null) {
      event.preventDefault();
      closeAllFocusMenus();
      return true;
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('change', (ev) => {
      const el = ev.target as HTMLSelectElement | null;
      if (!el) return;
      if (el.dataset?.calDay !== undefined && el.dataset?.calSlot !== undefined) {
        const d = Number(el.dataset.calDay);
        const slot = Number(el.dataset.calSlot) as 0 | 1;
        if (!Number.isNaN(d) && (slot === 0 || slot === 1)) {
          setDayTraining(d, slot, el.value as TrainSessionId);
        }
        return;
      }
      if (!el.dataset?.scoutFilter) return;
      const key = el.dataset.scoutFilter;
      if (key === 'tier') STATE.scoutFilter.tier = el.value as typeof STATE.scoutFilter.tier;
      else if (key === 'role') STATE.scoutFilter.role = el.value as typeof STATE.scoutFilter.role;
      else if (key === 'nat') STATE.scoutFilter.nat = el.value as typeof STATE.scoutFilter.nat;
      else if (key === 'age') scoutAgeRange = el.value as ScoutAgeRange;
      else if (key === 'ovr') scoutOvrRange = el.value as ScoutOvrRange;
      requestRender();
    });

    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.dataset?.scoutFilter !== 'query') return;
      const pos = el.selectionStart ?? el.value.length;
      STATE.scoutFilter.query = el.value;
      requestRender();
      const refreshed = document.getElementById('scoutSearchInput') as HTMLInputElement | null;
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

export function renderGameplanEditor(compact = false, activePhase: GamePhase | null = null): string {
  const uStats = calcUserTeamStats();
  const cats: { key: PlanCategory; title: string; famKey: keyof Familiarity }[] = [
    { key: 'early', title: L('Fase awal (00:00 – 05:00)', '1. Early Game (00:00 – 05:00)'), famKey: 'early' },
    { key: 'mid', title: L('Fase tengah (05:00 – 12:00)', '2. Mid Game (05:00 – 12:00)'), famKey: 'mid' },
    { key: 'late', title: L('Fase akhir (12:00+)', '3. Late Game (12:00+)'), famKey: 'late' },
    { key: 'turtle', title: L('Turtle (02:00, 04:00, 06:00)', '4. Turtle System (02:00 / 04:00 / 06:00)'), famKey: 'obj' },
    { key: 'lord', title: L('Lord (08:00+)', '5. Lord & Lord Dance System (08:00+)'), famKey: 'obj' }
  ];
  const btnFlexCls = compact ? 'opt-btn mini opt-flex-sm' : 'opt-btn opt-flex-md';
  const planFlexCls = compact ? 'opt-btn mini opt-flex-sm' : 'opt-btn opt-flex-lg';

  return `
    <div class="plan-sec">
      <div class="lbl">${L('Gaya main', 'Tactical Stance (Rock-Paper-Scissors)')}</div>
      <div class="opt-group opt-group-tight">
        ${STYLES_ARR.map(
          (st) => `
          <button
            type="button"
            class="${btnFlexCls} ${STATE.stance === st ? 'active' : ''}"
            aria-pressed="${STATE.stance === st ? 'true' : 'false'}"
            data-action="tac-stance"
            data-stance="${st}"
          >
            ${t('styles')[st].name}
            ${compact ? '' : `<small>${t('styles')[st].desc}</small>`}
          </button>
        `
        ).join('')}
      </div>
    </div>
    <div class="plan-sec">
      <div class="lbl">${L('Fokus lane', 'Target Focus Lane (Rotation Priority)')}</div>
      <div class="opt-group opt-group-tight">
        ${ROLES.map(
          (r) => `
          <button
            type="button"
            class="opt-btn mini ${STATE.focusRole === r ? 'active' : ''}"
            aria-pressed="${STATE.focusRole === r ? 'true' : 'false'}"
            data-action="tac-focus"
            data-role="${r}"
          >
            ${r} <span class="txt-muted num">(${uStats.roleRatings[r] ?? '–'})</span>
          </button>
        `
        ).join('')}
      </div>
    </div>
    ${cats
      .map((c) => {
        const famVal = STATE.fam[c.famKey];
        const famTone = famVal >= 75 ? 'win' : famVal >= 50 ? 'info' : 'warn';
        const isActive = activePhase === c.key;
        return `
          <div class="plan-sec ${isActive ? 'plan-sec-active' : ''}">
            <div class="plan-sec-head">
              <div class="lbl plan-sec-title ${isActive ? 'txt-bold' : ''}">${c.title}</div>
              <div class="plan-fam-inline">
                <span class="plan-fam-bar">${statBar(famVal, famTone, `${c.title} familiarity`)}</span>
                <span class="plan-fam-num num">${famVal}%</span>
              </div>
            </div>
            <div class="opt-group opt-group-xs">
              ${GAMEPLAN_OPTS[c.key]
                .map(
                  (o) => `
                <button
                  type="button"
                  class="${planFlexCls} ${STATE.plan[c.key] === o.id ? 'active' : ''}"
                  aria-pressed="${STATE.plan[c.key] === o.id ? 'true' : 'false'}"
                  data-action="tac-plan"
                  data-cat="${c.key}"
                  data-opt="${o.id}"
                >
                  ${stripEmoji(L(o.idName, o.enName))}
                  ${compact ? '' : `<small>${stripEmoji(L(o.idDesc, o.enDesc))}</small>`}
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `;
      })
      .join('')}
  `;
}

/** Latest training notes, newest first. They exist in Indonesian only. */
function trainingDiary(max: number): { day: number; note: string; sess: TrainSessionId[] }[] {
  // The notes of the finished season carry its day numbers, not the new one's
  if (betweenSeasons()) return [];
  if (getLang() !== 'id') return [];
  return Object.entries(STATE.dayLog)
    .map(([d, log]) => ({ day: Number(d), note: log.note ?? '', sess: log.sess ?? [] }))
    .filter((n) => n.note)
    .sort((a, b) => b.day - a.day)
    .slice(0, max);
}

/** First and last calendar week worth opening. */
function calWeekRange(): [number, number] {
  const cal = getSeasonCalendar(STATE.seasonNum || 18);
  return [Math.min(getWeekOfDay(cal.rosterLock), getWeekOfDay(STATE.calDay)), getWeekOfDay(cal.intlDays[2])];
}

interface Milestone {
  day: number;
  end?: number;
  label: string;
}

function seasonMilestones(): Milestone[] {
  const n = STATE.seasonNum || 18;
  const cal = getSeasonCalendar(n);
  const os = STATE.offSeason;
  const opened = os ? STATE.calDay - os.day + 1 : null;
  return [
    ...(opened !== null ? [{ day: opened, label: L('Bursa transfer dibuka', 'Transfer window opens') }] : []),
    { day: os ? opened! + os.maxDays - 1 : cal.rosterLock, label: L('Bursa ditutup, roster dikunci', 'Window closes, rosters locked') },
    { day: 0, label: L('Pramusim', 'Pre-season') },
    { day: cal.regularStart, end: cal.regularEnd, label: L('Musim reguler', 'Regular season') },
    { day: cal.playoffDays[0], end: cal.playoffDays[4], label: 'Playoff MPL ID' },
    { day: cal.intlDays[0], end: cal.intlDays[2], label: getInternationalEventInfo(n).eventName }
  ];
}

function renderSeasonTimeline(): string {
  const n = STATE.seasonNum || 18;
  const cal = getSeasonCalendar(n);
  const items = seasonMilestones();
  const nowIdx = items.reduce((found, m, i) => (m.day <= STATE.calDay ? i : found), -1);
  return renderTile({
    title: L(`Kalender Season ${n}`, `Season ${n} calendar`),
    iconName: 'calendar',
    size: 'full',
    body: `
      <ol class="season-line">
        ${items
          .map((m, i) => {
            const done = (m.end ?? m.day) < STATE.calDay;
            const live = i === nowIdx && !done;
            return `
          <li class="${done ? 'done' : live ? 'live' : ''}">
            <button type="button" data-action="cal-goto" data-day="${m.day}" ${m.day < calWeekRange()[0] * 7 ? 'disabled' : ''}>
              <span class="season-line-label">${m.label}</span>
              <span class="season-line-date num">${formatDate(n, m.day, true)}${m.end ? ` ${L('sampai', 'to')} ${formatDate(n, m.end)}` : ''}</span>
            </button>
          </li>`;
          })
          .join('')}
      </ol>
      <p class="season-line-note">${
        cal.official
          ? L('Mengikuti jadwal resmi MPL ID Season 18. Untuk M8, tanggal grand final resmi dan babak sebelumnya disederhanakan. Bursa berikutnya dibuka sehari setelah laga terakhirmu musim ini.', 'Follows the official MPL ID Season 18 schedule. For M8 the grand final date is official and the earlier rounds are simplified. The next window opens the day after your last event of the season.')
          : L('Tanggal musim ini belum diumumkan, jadi diperkirakan dari pola musim sebelumnya.', 'Dates for this season are not announced yet, so they are projected from earlier seasons.')
      }</p>
    `
  });
}

/** What a date holds besides training: league matchday, knockout round or a season milestone. */
function dayEvent(d: number): string {
  const cal = getSeasonCalendar(STATE.seasonNum || 18);
  const po = cal.playoffDays.indexOf(d);
  const intl = cal.intlDays.indexOf(d);
  if (po >= 0) return `Playoff: ${PLAYOFF_ROUND_NAMES[po + 1]}`;
  if (intl >= 0) return `${getInternationalEventInfo(STATE.seasonNum || 18).eventShort}: ${INTL_ROUND_NAMES()[intl + 1]}`;
  const os = STATE.offSeason;
  if (d === (os ? STATE.calDay - os.day + os.maxDays : cal.rosterLock)) return L('Bursa ditutup', 'Window closes');
  const due = STATE.finances ? payments().filter((x) => fromAbsDay(STATE.seasonNum || 18, x.date) === d) : [];
  if (due.length && !getRoundForDay(d)) return due[0].dir === 'PAY' ? L(`Bayar cicilan ${due[0].playerName}`, `Pay for ${due[0].playerName}`) : L(`Terima cicilan ${due[0].playerName}`, `Paid for ${due[0].playerName}`);
  const promise = promisesOn(absDay(STATE.seasonNum || 18, d));
  if (promise) return promise;
  const r = getRoundForDay(d);
  return r ? L(`${r.matches.length} laga MPL ID`, `${r.matches.length} MPL ID series`) : '';
}

export function renderCalendarTab(): string {
  const [firstWeek, lastWeek] = calWeekRange();
  const w = Math.min(lastWeek, Math.max(firstWeek, STATE.calView));
  const startDay = w * 7;
  const n = STATE.seasonNum || 18;
  const lw = leagueWeek(n, startDay);
  const phase = phaseOn(n, startDay + 6);
  const phaseNames: Record<typeof phase, string> = {
    WINDOW: L('Bursa transfer', 'Transfer window'),
    BREAK: L('Libur tim sebelum pramusim', 'Team break before pre-season'),
    PRESEASON: L('Pramusim', 'Pre-season'),
    REGULAR: isBreakWeek(n, startDay) ? L('Jeda kompetisi', 'League break') : lw ? `Week ${lw} / 9` : L('Pramusim', 'Pre-season'),
    BEFORE_PLAYOFFS: L('Jeda menuju playoff', 'Break before the playoffs'),
    PLAYOFFS: 'Playoff MPL ID',
    BEFORE_INTL: L(`Menuju ${getInternationalEventInfo(n).eventShort}`, `Before ${getInternationalEventInfo(n).eventShort}`),
    INTL: getInternationalEventInfo(n).eventName
  };
  const wTitle = `${formatDate(n, startDay)} – ${formatDate(n, startDay + 6)} ${dateParts(n, startDay + 6).year}, ${phaseNames[phase]}`;

  const calendarTile = renderTile({
    title: L('Kalender Latihan Mingguan', 'Weekly Training Calendar'),
    iconName: 'calendar',
    size: 'full',
    action: `
      <div class="inline-row">
        <button type="button" class="btn-sm" data-action="cal-week" data-dir="prev" ${w <= firstWeek ? 'disabled' : ''}>${icon('chevronLeft', 13)} ${L('Lalu', 'Prev')}</button>
        <button type="button" class="btn-sm" data-action="cal-week" data-dir="cur">${L('Minggu Ini', 'Current')}</button>
        <button type="button" class="btn-sm" data-action="cal-week" data-dir="next" ${w >= lastWeek ? 'disabled' : ''}>${L('Depan', 'Next')} ${icon('chevronRight', 13)}</button>
      </div>
    `,
    body: `
      <div class="cal-subbar">
        <span class="txt-sec">${wTitle}</span>
        <span class="txt-muted num">${L('Hari ini:', 'Today:')} <span class="txt-info txt-bold">${fmtDay(STATE.calDay, true)}</span></span>
      </div>

      <div class="cal-preset-bar">
        <span class="cal-preset-lbl">${L('Preset Mingguan:', 'Weekly Preset:')}</span>
        <div class="inline-row">
          ${Object.entries(TRAIN_TEMPLATES)
            .map(
              ([id, tp]) => `
            <button
              type="button"
              class="btn-sm ${STATE.trainTemplate === id ? 'speed-btn active' : ''}"
              aria-pressed="${STATE.trainTemplate === id ? 'true' : 'false'}"
              data-action="cal-preset"
              data-preset="${id}"
            >
              ${stripEmoji(L(tp.idName, tp.enName))}
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="cal-grid">
        ${Array.from({ length: 7 }, (_, dow) => {
          const d = startDay + dow;
          const isToday = d === STATE.calDay;
          const isPast = d < STATE.calDay;
          const league = getUserMatchOnDay(d);
          const ko = knockoutOn(d);
          const koOpp = ko?.user ? (ko.user.a.isUser ? ko.user.b : ko.user.a) : null;
          const um = league ? { opp: league.opp } : koOpp ? { opp: koOpp } : null;
          const event = dayEvent(d);
          const off = d < 0 || seasonOver() || betweenSeasons();
          const [am, pm] = getDayPlan(d);
          const log = STATE.dayLog[d];
          const dName = getLang() === 'id' ? DAY_SHORT_ID[dow] : DAY_SHORT_EN[dow];
          const headCls = isToday ? 'txt-info' : um ? 'txt-warn' : '';
          return `
            <div class="cal-day ${isToday ? 'today' : ''} ${isPast ? 'past' : ''} ${um ? 'match' : ''}">
              <div class="cal-head">
                <span class="${headCls}">${dName}${isToday ? `, ${L('hari ini', 'today')}` : ''}</span>
                <span class="cal-date num">${formatDate(n, d)}</span>
              </div>
              ${event ? `<div class="cal-event ${um ? 'txt-warn' : ''}">${event}</div>` : ''}

              ${
                um
                  ? `
                <div class="cal-opp-strip">
                  <div class="cal-opp-short">vs ${um.opp.short}</div>
                  <div class="cal-opp-meta">
                    <button type="button" class="link-btn cal-opp-link" data-action="dash-open-club" data-club="${um.opp.id}">${um.opp.name}</button>
                    <span class="txt-muted num">(${um.opp.power})</span>
                  </div>
                </div>
              `
                  : ''
              }

              ${
                isPast || (isToday && playedToday())
                  ? `
                <div class="sess-chip cal-past-chip">
                  ${
                    log
                      ? log.kind === 'match'
                        ? `<span class="${log.won ? 'txt-win' : 'txt-loss'} txt-bold">${stripEmoji(log.txt)}</span>`
                        : (log.sess ?? []).map((id) => `<div>${L(TRAIN_SESSIONS[id].idName, TRAIN_SESSIONS[id].enName)}</div>`).join('') || L('Selesai', 'Done')
                      : L('Selesai', 'Done')
                  }
                </div>
              `
                  : off
                    ? `<div class="sess-chip cal-past-chip txt-muted">${L('Tidak ada latihan', 'No training')}</div>`
                    : koOpp
                      ? `<div class="sess-chip cal-match-chip">MATCHDAY</div>`
                      : `
                <div class="cal-slot-field">
                  <label class="cal-slot-lbl" for="calAm_${d}">AM</label>
                  <select id="calAm_${d}" name="cal_am_${d}" data-cal-day="${d}" data-cal-slot="0" aria-label="${dName} AM">
                    ${TRAIN_LIST.map((s) => `<option value="${s.id}" ${am === s.id ? 'selected' : ''}>${stripEmoji(L(s.idName, s.enName))}</option>`).join('')}
                  </select>
                </div>
                ${
                  um
                    ? '<div class="sess-chip cal-match-chip">PM: MATCHDAY</div>'
                    : `
                  <div class="cal-slot-field">
                    <label class="cal-slot-lbl" for="calPm_${d}">PM</label>
                    <select id="calPm_${d}" name="cal_pm_${d}" data-cal-day="${d}" data-cal-slot="1" aria-label="${dName} PM">
                      ${TRAIN_LIST.map((s) => `<option value="${s.id}" ${pm === s.id ? 'selected' : ''}>${stripEmoji(L(s.idName, s.enName))}</option>`).join('')}
                    </select>
                  </div>
                `
                }
              `
              }
            </div>
          `;
        }).join('')}
      </div>
    `
  });

  const guideTile = renderTile({
    title: L('Isi setiap sesi latihan', 'What each session does'),
    iconName: 'fileText',
    size: 'full',
    body: `
      <div class="train-guide-grid">
        ${TRAIN_LIST.map(
          (s) => `
          <div class="train-guide-item">
            <div class="train-guide-name">${stripEmoji(L(s.idName, s.enName))}</div>
            ${getLang() === 'id' ? `<div class="train-guide-desc">${s.idDesc}</div>` : ''}
            <div class="train-guide-fx num">${trainingEffects(s.id).map((e) => `<span class="tag">${e}</span>`).join('')}</div>
          </div>
        `
        ).join('')}
      </div>
    `
  });

  const notes = trainingDiary(5);
  const diaryTile = notes.length
    ? renderTile({
        title: L('Catatan asisten pelatih', "Assistant's notes"),
        iconName: 'message',
        size: 'full',
        body: `
      <ul class="train-diary">
        ${notes
          .map(
            (n) => `
          <li>
            <div class="train-diary-day">${fmtDay(n.day)}<span class="txt-muted">${n.sess.map((id) => L(TRAIN_SESSIONS[id].idName, TRAIN_SESSIONS[id].enName)).join(', ')}</span></div>
            <p>${n.note}</p>
          </li>
        `
          )
          .join('')}
      </ul>
    `
      })
    : '';

  return `
    <div class="tile-grid">
      ${renderSeasonTimeline()}
      ${calendarTile}
      ${diaryTile}
      ${guideTile}
    </div>
  `;
}

const FOCUS_SHORT: Record<IndivFocusId, string> = {
  NONE: 'STD',
  MECH: 'MEC',
  MACRO: 'MAC',
  TEAMFIGHT: 'TF',
  OBJ: 'OBJ',
  RECOVERY: 'REC',
  MENTAL: 'MNT'
};

interface SquadRow {
  player: Player;
  slotIdx: number;
  slotLabel: string;
  roleOvr: number;
  eff: number;
  potential: number;
  stamina: number;
  morale: number;
  wageJt: number;
  seasonsLeft: number;
  clauseIDR: number;
  marketValueJt: number;
}

function buildSquadRow(p: Player, slotIdx: number): SquadRow {
  initPlayerDyn(p);
  const attrs = p.attrs!;
  const roleOvr = calcRoleOvr(attrs, p.role);
  return {
    player: p,
    slotIdx,
    slotLabel: slotIdx < 5 ? ROLES[slotIdx] : `SUB ${slotIdx - 4}`,
    roleOvr,
    eff: effRating(p),
    potential: p.potential ?? Math.round(roleOvr),
    stamina: p.stamina ?? 92,
    morale: p.morale ?? 74,
    wageJt: getPlayerMonthlyWageJt(p),
    seasonsLeft: p.contract?.seasonsLeft ?? Math.max(1, (p.contractEnd ?? STATE.seasonNum + 1) - STATE.seasonNum),
    clauseIDR: p.contract?.releaseClauseIDR ?? 0,
    marketValueJt: calcMarketValueJt(p)
  };
}

function renderFocusControl(row: SquadRow): string {
  const curFocus = (row.player.indivFocus || 'NONE') as IndivFocusId;
  const curDef = INDIV_FOCUSES.find((f) => f.id === curFocus) || INDIV_FOCUSES[0];
  const fullLabel = stripEmoji(L(curDef.idName, curDef.enName));
  return `
    <div class="focus-ctrl">
      <button
        type="button"
        class="focus-trigger ${curFocus !== 'NONE' ? 'has-focus' : ''}"
        title="${fullLabel}"
        aria-label="${L('Fokus Latihan', 'Training Focus')}: ${fullLabel}"
        aria-haspopup="menu"
        aria-expanded="false"
        data-action="focus-menu-toggle"
        data-slot="${row.slotIdx}"
      >
        <span class="focus-code">${FOCUS_SHORT[curFocus]}</span>
        ${icon('chevronDown', 11)}
      </button>
      <div class="focus-menu" role="menu">
        ${INDIV_FOCUSES.map((f) => {
          const active = curFocus === f.id;
          return `
            <button
              type="button"
              class="focus-option ${active ? 'active' : ''}"
              role="menuitemradio"
              aria-checked="${active ? 'true' : 'false'}"
              data-action="focus-select"
              data-slot="${row.slotIdx}"
              data-focus="${f.id}"
            >
              <span class="focus-opt-code">${FOCUS_SHORT[f.id]}</span>
              <span>${stripEmoji(L(f.idName, f.enName))}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function buildFirstTeamColumns(subsCount: number, isCareer: boolean, isSubsTable: boolean): DataTableColumn<SquadRow>[] {
  return [
    {
      key: 'slot',
      label: L('Role', 'Role'),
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
      render: (r) => {
        const p = r.player;
        const isPen = r.slotIdx < 5 && p.role !== ROLES[r.slotIdx];
        const isSec = isPen && (p.secondaryRoles?.includes(ROLES[r.slotIdx]) ?? false);
        const statusFlag =
          (p.burnoutDays ?? 0) > 0
            ? `<span class="tag red">Burnout ${p.burnoutDays}d</span>`
            : futureTag(p)
              ? futureTag(p)
              : p.unhappy
              ? `<span class="tag red">${L('Resah', 'Unhappy')}</span>`
              : isSec
                ? '<span class="tag gold">2nd</span>'
                : isPen
                  ? '<span class="tag red">OoR</span>'
                  : p.isWonderkid
                    ? '<span class="tag gold">WK</span>'
                    : '';
        return `
          <div class="dt-player-cell">
            ${natFlag(p.nationality)}
            ${playerPhoto(p.baseName)}<button type="button" class="link-btn dt-player-name" data-action="dash-open-player" data-slot="${r.slotIdx}">${p.baseName}</button>
            <span class="dt-player-meta num">${isSubsTable ? `${p.role} · ` : ''}${p.age ?? 20}y</span>
            ${statusFlag}${listedTag(p)}
          </div>
        `;
      }
    },
    {
      key: 'ovr',
      label: 'OVR / PA',
      numeric: true,
      sortable: true,
      sortValue: (r) => r.roleOvr * 100 + r.potential,
      render: (r) =>
        `${ratingValue(r.roleOvr)}<span class="dt-ovr-sub num">/${r.potential}</span>`
    },
    {
      key: 'mec',
      label: 'MEC',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.mechanics),
      render: (r) => ratingValue(r.player.attrs!.mechanics, 'attr-num')
    },
    {
      key: 'mac',
      label: 'MAC',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.macro),
      render: (r) => ratingValue(r.player.attrs!.macro, 'attr-num')
    },
    {
      key: 'tf',
      label: 'TF',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.teamfight),
      render: (r) => ratingValue(r.player.attrs!.teamfight, 'attr-num')
    },
    {
      key: 'hpl',
      label: 'HPL',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.heroPool),
      render: (r) => ratingValue(r.player.attrs!.heroPool, 'attr-num')
    },
    {
      key: 'clu',
      label: 'CLU',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.clutch),
      render: (r) => ratingValue(r.player.attrs!.clutch, 'attr-num')
    },
    {
      key: 'con',
      label: 'CON',
      numeric: true,
      sortable: true,
      sortValue: (r) => Math.round(r.player.attrs!.consistency),
      render: (r) => ratingValue(r.player.attrs!.consistency, 'attr-num')
    },
    {
      key: 'stamina',
      label: 'Stam',
      numeric: true,
      sortable: true,
      sortValue: (r) => r.stamina,
      render: (r) => `
        <div class="dt-stam-cell">
          <span class="dt-stam-val num">${r.stamina}%</span>
          ${statBar(r.stamina, 'auto', `Stamina ${r.player.baseName}`)}
        </div>
      `
    },
    {
      key: 'morale',
      label: 'Morale',
      sortable: true,
      sortValue: (r) => r.morale,
      render: (r) => {
        const mb = moraleBadge(r.morale);
        return `<span class="dt-morale ${moraleTextClass(mb.cls)}">${mb.txt}</span>`;
      }
    },
    {
      key: 'focus',
      label: L('Fokus', 'Focus'),
      render: (r) => renderFocusControl(r)
    },
    {
      key: 'actions',
      label: L('Aksi', 'Action'),
      align: 'right',
      render: (r) => {
        const p = r.player;
        const swapBtns =
          !isSubsTable && subsCount > 0
            ? Array.from({ length: subsCount }, (_, sIdx) =>
                `<button type="button" class="btn-sm dt-act-btn" data-action="dash-swap-starter" data-slot="${r.slotIdx}" data-sub-slot="${5 + sIdx}" title="${L('Tukar dengan Cadangan', 'Swap with Sub')} ${sIdx + 1}">S${sIdx + 1}</button>`
              ).join('')
            : '';

        const roleMatchIdx = isSubsTable ? ROLES.indexOf(p.role as Role) : -1;
        const promoteToStartBtn =
          isSubsTable && roleMatchIdx >= 0
            ? `<button type="button" class="btn-sm dt-act-btn" data-action="dash-swap-starter" data-slot="${roleMatchIdx}" data-sub-slot="${r.slotIdx}" title="${L(`Jadikan Starter ${p.role}`, `Start at ${p.role}`)}">${icon('swap', 11)} ${p.role}</button>`
            : '';

        const demoteBtn =
          isSubsTable && isCareer && STATE.roster.length > 5
            ? `<button type="button" class="btn-sm dt-act-btn" data-action="squad-demote" data-slot="${r.slotIdx}" title="${L('Turunkan ke Akademi MDL', 'Send to MDL Academy')}">${icon('arrowDown', 11)} MDL</button>`
            : '';

        // Restless players: the talk about their future takes the place of small talk
        const persuade = futureLevel(p) !== 'CALM' && !talkBlocked(p);
        const talkBtn = persuade
          ? `<button type="button" class="btn-sm dt-act-btn dt-act-warn" data-action="future-open" data-player-id="${p.id}" title="${L('Bicarakan masa depan', 'Discuss his future')}" aria-label="${L('Bicarakan masa depan', 'Discuss the future of')} ${p.baseName}">${L('Bujuk', 'Persuade')}</button>`
          : p.unhappy && !wantsOut(p)
          ? `<button type="button" class="btn-sm dt-act-btn dt-act-warn" data-action="squad-talk" data-slot="${r.slotIdx}" title="${L('Bicara 4 Mata', '1-on-1 Talk')}" aria-label="${L('Bicara 4 Mata', '1-on-1 Talk')}">${icon('message', 12)}</button>`
          : '';

        return `
          <div class="dt-actions">
            ${persuade ? '' : `<button type="button" class="btn-icon dt-icon-btn" data-action="chat-open-player" data-player-id="${p.id}" title="${L('Ajak Ngobrol', 'Chat')}" aria-label="${L('Ajak ngobrol', 'Chat with')} ${p.baseName}">${icon('message', 13)}</button>`}
            <button type="button" class="btn-icon dt-icon-btn" data-action="dash-open-player" data-slot="${r.slotIdx}" title="${L('Inspeksi Pemain', 'Inspect Player')}" aria-label="${L('Inspeksi', 'Inspect')} ${p.baseName}">${icon('barChart', 13)}</button>
            ${talkBtn}
            ${swapBtns}
            ${promoteToStartBtn}
            ${demoteBtn}
          </div>
        `;
      }
    }
  ];
}

export function renderSquadTab(): string {
  const uStats = calcUserTeamStats();
  const quota = checkImportQuota(STATE.roster);
  const isCareer = STATE.config.gameType === 'CAREER_S18';
  const club = getS18ClubProfile(STATE.config.franchiseId);
  const academy = isCareer ? getAcademyRosterFromWorld(STATE.worldPlayers, STATE.config.franchiseId) : [];
  const fin = isCareer ? ensureClubFinances() : null;
  const selectedId = getSelectedPlayerId();

  // Reset popover open state on re-render
  openFocusSlot = null;

  const starterRows: SquadRow[] = [];
  const subRows: SquadRow[] = [];
  STATE.roster.forEach((p, idx) => {
    if (!p) return;
    const row = buildSquadRow(p, idx);
    if (idx < 5) starterRows.push(row);
    else subRows.push(row);
  });
  const allRows = [...starterRows, ...subRows];

  const quotaWarn = !quota.ok;
  const quotaNear = quota.ok && (quota.starterForeign >= 2 || quota.totalForeign >= 3);
  const quotaCls = quotaWarn ? 'quota-pill quota-danger' : quotaNear ? 'quota-pill quota-warn' : 'quota-pill';

  const subTabsHtml = renderSubTabs({
    groupId: 'squad',
    activeId: squadSubTab,
    ariaLabel: L('Bagian Skuad', 'Squad Sections'),
    tabs: [
      { id: 'STARTERS', label: L('Starter', 'Starters'), count: starterRows.length },
      { id: 'SUBS', label: L('Cadangan', 'Substitutes'), count: subRows.length },
      { id: 'ACADEMY', label: L('Akademi (MDL)', 'Academy (MDL)'), count: academy.length },
      { id: 'CONTRACTS', label: L('Kontrak', 'Contracts'), count: allRows.length },
      ...(isCareer ? [{ id: 'LISTING', label: L('Daftar jual', 'Transfer list'), count: allRows.filter((r) => r.player.transferListed).length }] : [])
    ]
  });

  let activeTableHtml = '';

  if (squadSubTab === 'STARTERS') {
    activeTableHtml = renderDataTable<SquadRow>({
      tableId: 'squad_starters',
      columns: buildFirstTeamColumns(subRows.length, isCareer, false),
      rows: starterRows,
      rowKey: (r) => r.player.id,
      sort: tableSorts.squad_starters,
      selectedKey: selectedId,
      ariaLabel: L('Tabel Starter Tim Utama', 'First Team Starters Table'),
      emptyText: L('Belum ada starter terdaftar.', 'No starters assigned.')
    });
  } else if (squadSubTab === 'SUBS') {
    activeTableHtml = renderDataTable<SquadRow>({
      tableId: 'squad_subs',
      columns: buildFirstTeamColumns(subRows.length, isCareer, true),
      rows: subRows,
      rowKey: (r) => r.player.id,
      sort: tableSorts.squad_subs,
      selectedKey: selectedId,
      ariaLabel: L('Tabel Pemain Cadangan', 'Substitutes Table'),
      emptyText: L('Tidak ada pemain cadangan saat ini.', 'No substitutes on the bench.'),
      emptySub: L('Promosikan pemain dari Akademi MDL atau rekrut saat Off-Season.', 'Promote players from MDL Academy or sign new talent in Off-Season.')
    });
  } else if (squadSubTab === 'LISTING') {
    activeTableHtml = renderTransferList();
  } else if (squadSubTab === 'ACADEMY') {
    const callUpsLeft = fin ? Math.max(0, 2 - fin.academyCallUpsUsed) : 0;
    const academyCols: DataTableColumn<Player>[] = [
      {
        key: 'role',
        label: 'Role',
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (p) => ROLES.indexOf(p.role as Role),
        render: (p) => roleTag(p.role)
      },
      {
        key: 'name',
        label: L('Pemain', 'Player'),
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (p) => p.baseName,
        render: (p) => `
          <div class="dt-player-cell">
            ${natFlag(p.nationality)}
            ${playerPhoto(p.baseName)}<button type="button" class="link-btn dt-player-name" data-action="scout-open-player" data-player-id="${p.id}">${p.baseName}</button>
            ${looksLikeWonderkid(p) ? '<span class="tag gold">WK</span>' : ''}
          </div>
        `
      },
      {
        key: 'age',
        label: L('Usia', 'Age'),
        numeric: true,
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (p) => p.age ?? 18,
        render: (p) => `${p.age ?? 18}`
      },
      {
        key: 'ovr',
        label: 'OVR',
        numeric: true,
        sortable: true,
        sortValue: (p) => estOvr(p),
        render: (p) => scoutOvrCell(p)
      },
      {
        key: 'pa',
        label: 'PA',
        numeric: true,
        sortable: true,
        sortValue: (p) => estPa(p),
        render: (p) => scoutPaCell(p)
      },
      {
        key: 'trait',
        label: 'Trait',
        render: (p) => `<span class="txt-sec">${stripEmoji(p.trait)}</span>`
      },
      {
        key: 'wage',
        label: L('Gaji/Bln', 'Wage/Mo'),
        numeric: true,
        sortable: true,
        sortValue: (p) => p.contract?.wageMonthlyIDR ?? 0,
        render: (p) => `<span class="txt-sec">${p.contract ? fmtIDR(p.contract.wageMonthlyIDR) : '–'}</span>`
      },
      {
        key: 'actions',
        label: L('Aksi', 'Action'),
        align: 'right',
        render: (p) => `
          <div class="dt-actions">
            <button type="button" class="btn-icon dt-icon-btn" data-action="scout-open-player" data-player-id="${p.id}" title="${L('Inspeksi Pemain', 'Inspect Player')}" aria-label="${L('Inspeksi', 'Inspect')} ${p.baseName}">${icon('barChart', 13)}</button>
            <button
              type="button"
              class="btn-sm dt-act-btn"
              data-action="squad-promote"
              data-player-id="${p.id}"
              ${callUpsLeft <= 0 ? 'disabled' : ''}
              title="${callUpsLeft <= 0 ? L('Batas promosi MDL musim ini (2/2) sudah habis', 'Season MDL promotion limit (2/2) reached') : L('Promosikan ke Tim Utama', 'Promote to First Team')}"
            >${icon('arrowUp', 11)} ${L('Promosi', 'Promote')}</button>
          </div>
        `
      }
    ];

    activeTableHtml = `
      <div class="subtab-info-bar">
        <span class="txt-sec">${L(`Afiliasi Akademi: ${club.academyName}`, `Affiliated Academy: ${club.academyName}`)}</span>
        <span class="txt-muted num">${L('Sisa Promosi Musim Ini:', 'Season Call-Ups Left:')} <span class="txt-bold">${callUpsLeft}/2</span></span>
      </div>
      ${
        isCareer
          ? renderDataTable<Player>({
              tableId: 'squad_academy',
              columns: academyCols,
              rows: academy,
              rowKey: (p) => p.id,
              sort: tableSorts.squad_academy,
              selectedKey: selectedId,
              maxHeight: 'md',
              ariaLabel: L('Tabel Akademi MDL', 'MDL Academy Table'),
              emptyText: L('Belum ada pemain tersisa di Akademi.', 'No players left in Academy.'),
              emptySub: L('Pemain muda baru akan lahir di Off-Season berikutnya.', 'New youth prospects spawn during the next Off-Season.')
            })
          : renderTileEmpty(L('Akademi MDL hanya tersedia di Mode Career S18+.', 'MDL Academy is available in S18+ Career Mode.'))
      }
    `;
  } else {
    const contractCols: DataTableColumn<SquadRow>[] = [
      {
        key: 'slot',
        label: 'Role',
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
            ${playerPhoto(r.player.baseName)}<button type="button" class="link-btn dt-player-name" data-action="dash-open-player" data-slot="${r.slotIdx}">${r.player.baseName}</button>
            <span class="dt-player-meta num">${r.player.age ?? 20}y</span>
          </div>
        `
      },
      {
        key: 'ovr',
        label: 'OVR',
        numeric: true,
        sortable: true,
        sortValue: (r) => r.roleOvr,
        render: (r) => ratingValue(r.roleOvr)
      },
      {
        key: 'sqRole',
        label: L('Status Skuad', 'Squad Role'),
        sortable: true,
        sortValue: (r) => r.player.contract?.squadRole || 'STARTER',
        render: (r) => `<span class="txt-sec">${squadRoleName(r.player.contract?.squadRole, r.slotIdx)}</span>`
      },
      {
        key: 'wage',
        label: L('Gaji/Bln', 'Wage/Mo'),
        numeric: true,
        sortable: true,
        sortValue: (r) => r.wageJt,
        render: (r) => fmtJt(r.wageJt)
      },
      {
        key: 'seasons',
        label: L('Sisa', 'Left'),
        numeric: true,
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (r) => r.seasonsLeft,
        render: (r) =>
          contractLeft(r.seasonsLeft)
      },
      {
        key: 'clause',
        label: 'Clause',
        numeric: true,
        sortable: true,
        sortValue: (r) => r.clauseIDR,
        render: (r) => `<span class="txt-sec">${r.clauseIDR > 0 ? fmtJt(Math.round(r.clauseIDR / 1_000_000)) : '–'}</span>`
      },
      {
        key: 'value',
        label: L('Valuasi', 'Value'),
        numeric: true,
        sortable: true,
        sortValue: (r) => r.marketValueJt,
        render: (r) => fmtJt(r.marketValueJt)
      },
      {
        key: 'actions',
        label: L('Aksi', 'Action'),
        align: 'right',
        render: (r) => `
          <div class="dt-actions">
            <button type="button" class="btn-icon dt-icon-btn" data-action="dash-open-player" data-slot="${r.slotIdx}" title="${L('Inspeksi Pemain', 'Inspect Player')}" aria-label="${L('Inspeksi', 'Inspect')} ${r.player.baseName}">${icon('barChart', 13)}</button>
            ${
              isCareer
                ? `<button type="button" class="btn-sm dt-act-btn" data-action="squad-renew" data-slot="${r.slotIdx}">${L('Perpanjang', 'Renew')}</button>`
                : ''
            }
          </div>
        `
      }
    ];

    activeTableHtml = renderDataTable<SquadRow>({
      tableId: 'squad_contracts',
      columns: contractCols,
      rows: allRows,
      rowKey: (r) => r.player.id,
      sort: tableSorts.squad_contracts,
      selectedKey: selectedId,
      ariaLabel: L('Tabel Kontrak Skuad', 'Squad Contracts Table'),
      emptyText: L('Belum ada data kontrak.', 'No contract records.')
    });
  }

  return `
    <section class="page-panel">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Skuad & Akademi', 'Squad & Academy')}</h1>
          <div class="page-subtitle">
            ${L('Klik pemain untuk membuka profilnya. Klik judul kolom untuk mengurutkan. OVR = kemampuan asli, PA = potensi maksimal.', 'Click a player to open his profile. Click column headers to sort. OVR = true ability, PA = potential.')}
          </div>
        </div>
        <div class="page-head-metrics">
          <div class="${quotaCls}" role="status">
            ${quotaWarn ? icon('alert', 14) : icon('globe', 13)}
            <span class="num">${L('Impor', 'Imports')}: ${quota.starterForeign}/2 Starter · ${quota.totalForeign}/3 ${L('Total', 'Roster')}</span>
          </div>
          <div class="head-stat num">
            <span class="txt-muted">${t('power')}</span> ${ratingValue(uStats.total)}
            <span class="txt-muted">· Chem</span> <span class="txt-bold">${STATE.teamChemistry ?? 72}%</span>
          </div>
        </div>
      </div>

      ${
        quotaWarn
          ? `
        <div class="quota-alert" role="alert">
          ${icon('alert', 15)}
          <span>${L('Kuota pemain impor terlampaui. Maksimal dua di susunan utama dan tiga di skuad. Ubah susunan sebelum laga.', 'MPL ID Import Quota Exceeded! Maximum 2 non-ID players in Starting 5 and 3 on the roster. Adjust lineup before matchday.')}</span>
        </div>
      `
          : ''
      }

      ${subTabsHtml}
      ${activeTableHtml}
    </section>
  `;
}

function matchesAgeRange(age: number, range: ScoutAgeRange): boolean {
  if (range === 'ALL') return true;
  if (range === 'U19') return age <= 19;
  if (range === '20_23') return age >= 20 && age <= 23;
  return age >= 24;
}

function matchesOvrRange(ovr: number, range: ScoutOvrRange): boolean {
  if (range === 'ALL') return true;
  if (range === '85P') return ovr >= 85;
  if (range === '80_84') return ovr >= 80 && ovr <= 84;
  if (range === '75_79') return ovr >= 75 && ovr <= 79;
  return ovr < 75;
}

function renderScoutButton(p: Player): string {
  const v = scoutView(p);
  if (v.known) return '';
  const active = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === p.id);
  if (active) {
    return `<button type="button" class="btn-sm dt-act-btn" data-action="scout-cancel" data-assign-id="${active.id}" title="${L('Batalkan tugas scout', 'Cancel scout assignment')}">${icon('x', 11)} ${L('Dipantau', 'Scouting')}</button>`;
  }
  const full = freeScoutSlots() <= 0;
  return `<button type="button" class="btn-sm dt-act-btn" data-action="scout-assign-player" data-player-id="${p.id}" ${full ? `disabled title="${L('Semua scout sedang bertugas', 'All scouts are busy')}"` : `title="${L('Tugaskan scout untuk laporan lengkap', 'Assign a scout for a full report')}"`}>${icon('search', 11)} ${L('Pantau', 'Scout')}</button>`;
}

function renderScoutAssignmentBar(): string {
  const list = getScoutAssignments();
  const poolLabel: Record<ScoutPool, string> = {
    MDL: L('Kolam MDL / Akademi', 'MDL / Academy pool'),
    LFT: L('Free Agent & Listed', 'Free agents & listed'),
    IMPORT: L('Import PH/MY', 'PH/MY imports')
  };
  const chips = list
    .map((a) => {
      const p = a.playerId ? STATE.worldPlayers.find((x) => x.id === a.playerId) : null;
      const label = a.kind === 'PLAYER' ? `${p?.baseName ?? '?'} · ${p ? scoutView(p).knowledge : 0}%` : poolLabel[a.pool!];
      return `<span class="scout-assign-chip">${icon('search', 11)} ${label}<button type="button" class="btn-icon" data-action="scout-cancel" data-assign-id="${a.id}" aria-label="${L('Batalkan', 'Cancel')} ${label}">${icon('x', 11)}</button></span>`;
    })
    .join('');
  const full = freeScoutSlots() <= 0;
  const pools: ScoutPool[] = ['MDL', 'LFT', 'IMPORT'];
  const poolBtns = pools
    .filter((pool) => !list.some((a) => a.kind === 'POOL' && a.pool === pool))
    .map((pool) => `<button type="button" class="btn-sm" data-action="scout-assign-pool" data-pool="${pool}" ${full ? 'disabled' : ''}>${icon('search', 11)} ${poolLabel[pool]}</button>`)
    .join('');
  return `
    <div class="scout-assign-bar" aria-label="${L('Tugas Scout', 'Scout Assignments')}">
      <span class="lbl-sm">${scoutStatusText()}</span>
      ${chips}
      ${poolBtns}
      <span class="txt-muted">${L('Nilai miring = perkiraan scout (rentang menyempit seiring pengetahuan).', 'Italic values = scout estimates (ranges narrow as knowledge grows).')}</span>
    </div>
  `;
}

export function renderScoutingTab(): string {
  const f = STATE.scoutFilter;
  const world = STATE.worldPlayers;
  if (!world.length) {
    return `
      <section class="page-panel">
        ${renderTileEmpty(L('Scouting Pool Aktif 2026 tersedia penuh di Mode Career MPL ID S18+.', 'The Active 2026 Scouting Pool is available in Career Mode MPL ID S18+.'))}
      </section>
    `;
  }

  const q = f.query.trim().toLowerCase();
  const filtered = world.filter((p) => {
    if (f.tier === 'WONDERKID' && !looksLikeWonderkid(p)) return false;
    else if (f.tier === 'LISTED' && !p.transferListed && p.tier !== 'LFT') return false;
    else if (f.tier !== 'ALL' && f.tier !== 'WONDERKID' && f.tier !== 'LISTED' && p.tier !== f.tier) return false;
    if (f.role !== 'ALL' && p.role !== f.role) return false;
    if (f.nat !== 'ALL' && (p.nationality ?? 'ID') !== f.nat) return false;
    if (!matchesAgeRange(p.age ?? 20, scoutAgeRange)) return false;
    if (!matchesOvrRange(estOvr(p), scoutOvrRange)) return false;
    if (q && !p.baseName.toLowerCase().includes(q) && !p.orgName.toLowerCase().includes(q) && !visibleTrait(p).toLowerCase().includes(q)) return false;
    return true;
  });

  const quota = checkImportQuota(STATE.roster);
  const selectedId = getSelectedPlayerId();
  const hasFilters =
    q.length > 0 ||
    f.tier !== 'ALL' ||
    f.role !== 'ALL' ||
    f.nat !== 'ALL' ||
    scoutAgeRange !== 'ALL' ||
    scoutOvrRange !== 'ALL';

  const scoutingCols: DataTableColumn<Player>[] = [
    {
      key: 'name',
      label: L('Pemain', 'Player'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => p.baseName,
      render: (p) => {
        const flag = looksLikeWonderkid(p)
          ? '<span class="tag gold">WK</span>'
          : p.transferListed
            ? '<span class="tag red">LISTED</span>'
            : p.isNewgen
              ? '<span class="tag green">NEWGEN</span>'
              : '';
        return `
          <div class="dt-player-cell">
            ${natFlag(p.nationality)}
            ${playerPhoto(p.baseName)}<button type="button" class="link-btn dt-player-name" data-action="scout-open-player" data-player-id="${p.id}">${p.baseName}</button>
            ${flag}
          </div>
        `;
      }
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => ROLES.indexOf(p.role as Role),
      render: (p) => roleTag(p.role)
    },
    {
      key: 'club',
      label: L('Tier / Klub', 'Tier / Club'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => `${p.tier} ${p.orgName}`,
      render: (p) => {
        const clubTarget = p.clubId || (p.orgId && p.orgId !== 'LFT' && p.orgId !== 'IMP' ? p.orgId : null);
        return `
          <div class="dt-club-cell">
            <span class="dt-tier-txt">${p.tier}</span>
            ${
              clubTarget
                ? `<button type="button" class="link-btn" data-action="dash-open-club" data-club="${clubTarget}">${p.orgName}</button>`
                : `<span class="txt-muted">${p.orgName}</span>`
            }
          </div>
        `;
      }
    },
    {
      key: 'age',
      label: L('Usia', 'Age'),
      numeric: true,
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (p) => p.age ?? 20,
      render: (p) => `${p.age ?? 20}`
    },
    {
      key: 'ovr',
      label: 'OVR',
      numeric: true,
      sortable: true,
      // Fog of war: sort & show what our staff estimates, never the hidden truth
      sortValue: (p) => estOvr(p),
      render: (p) => scoutOvrCell(p)
    },
    {
      key: 'pa',
      label: 'PA',
      numeric: true,
      sortable: true,
      sortValue: (p) => estPa(p),
      render: (p) => scoutPaCell(p)
    },
    {
      key: 'info',
      label: 'Info',
      numeric: true,
      sortable: true,
      sortValue: (p) => scoutView(p).knowledge,
      render: (p) => scoutKnowledgeCell(p)
    },
    {
      key: 'wage',
      label: L('Gaji / Clause', 'Wage / Clause'),
      numeric: true,
      sortable: true,
      sortValue: (p) => p.contract?.wageMonthlyIDR ?? 0,
      render: (p) =>
        `<span class="txt-sec">${p.contract ? `${fmtIDR(p.contract.wageMonthlyIDR)} / ${fmtIDR(p.contract.releaseClauseIDR)}` : '–'}</span>`
    },
    {
      key: 'actions',
      label: L('Aksi', 'Action'),
      align: 'right',
      render: (p) => {
        const owned = STATE.roster.some((r) => r && r.id === p.id);
        const emergency = !registrationOpen() && STATE.roster.length < 5 && p.tier === 'LFT';
        return `
          <div class="dt-actions">
            <button type="button" class="btn-icon dt-icon-btn" data-action="scout-open-player" data-player-id="${p.id}" title="${L('Inspeksi Pemain', 'Inspect Player')}" aria-label="${L('Inspeksi', 'Inspect')} ${p.baseName}">${icon('barChart', 13)}</button>
            ${!owned ? renderScoutButton(p) : ''}
            ${
              owned
                ? `<span class="dt-owned-lbl">${L('Milikmu', 'Owned')}</span>`
                : emergency
                  ? `<button type="button" class="btn-sm dt-act-btn" data-action="scout-sign" data-player-id="${p.id}">${L('Rekrut', 'Sign')}</button>`
                  : dealButton(p)
            }
          </div>
        `;
      }
    }
  ];

  const quotaCls = !quota.ok ? 'quota-pill quota-danger' : 'quota-pill';
  const safeQuery = f.query.replace(/"/g, '&quot;');

  return `
    <section class="page-panel">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Scouting Pool Aktif', 'Active Scouting Pool')}</h1>
          <div class="page-subtitle num">
            ${L(`Menampilkan ${Math.min(filtered.length, 100)} dari ${filtered.length} hasil (${world.length} total pemain aktif 2026).`, `Showing ${Math.min(filtered.length, 100)} of ${filtered.length} matches (${world.length} active 2026 players).`)}
          </div>
        </div>
        <div class="${quotaCls}">
          ${icon('globe', 13)}
          <span class="num">${L('Impor', 'Imports')}: ${quota.starterForeign}/2 Starter · ${quota.totalForeign}/3</span>
        </div>
      </div>

      <div class="filter-bar" role="search" aria-label="${L('Filter Scouting', 'Scouting Filters')}">
        <input
          type="text"
          id="scoutSearchInput"
          name="scoutQuery"
          class="filter-search"
          data-scout-filter="query"
          placeholder="${L('Cari IGN, klub, atau trait...', 'Search IGN, club, or trait...')}"
          aria-label="${L('Cari pemain', 'Search players')}"
          value="${safeQuery}"
        />
        <select name="scoutTier" class="filter-select" data-scout-filter="tier" aria-label="${L('Filter Tier', 'Filter by Tier')}">
          <option value="ALL" ${f.tier === 'ALL' ? 'selected' : ''}>${L('Semua Tier', 'All Tiers')}</option>
          <option value="LISTED" ${f.tier === 'LISTED' ? 'selected' : ''}>${L('Bisa Direkrut (LFT/Listed)', 'Signable (LFT/Listed)')}</option>
          <option value="MPL" ${f.tier === 'MPL' ? 'selected' : ''}>MPL ID</option>
          <option value="MDL" ${f.tier === 'MDL' ? 'selected' : ''}>MDL / Academy</option>
          <option value="LFT" ${f.tier === 'LFT' ? 'selected' : ''}>Free Agents (LFT)</option>
          <option value="IMPORT" ${f.tier === 'IMPORT' ? 'selected' : ''}>Imports (PH/MY)</option>
          <option value="WONDERKID" ${f.tier === 'WONDERKID' ? 'selected' : ''}>Wonderkids (PA 90+)</option>
        </select>
        <select name="scoutRole" class="filter-select" data-scout-filter="role" aria-label="${L('Filter Role', 'Filter by Role')}">
          <option value="ALL" ${f.role === 'ALL' ? 'selected' : ''}>${L('Semua Role', 'All Roles')}</option>
          ${ROLES.map((r) => `<option value="${r}" ${f.role === r ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
        <select name="scoutNat" class="filter-select" data-scout-filter="nat" aria-label="${L('Filter Negara', 'Filter by Nation')}">
          <option value="ALL" ${f.nat === 'ALL' ? 'selected' : ''}>${L('Semua Negara', 'All Nations')}</option>
          <option value="ID" ${f.nat === 'ID' ? 'selected' : ''}>ID</option>
          <option value="PH" ${f.nat === 'PH' ? 'selected' : ''}>PH</option>
          <option value="MY" ${f.nat === 'MY' ? 'selected' : ''}>MY</option>
        </select>
        <select name="scoutAge" class="filter-select" data-scout-filter="age" aria-label="${L('Filter Rentang Usia', 'Filter by Age Range')}">
          <option value="ALL" ${scoutAgeRange === 'ALL' ? 'selected' : ''}>${L('Semua Usia', 'All Ages')}</option>
          <option value="U19" ${scoutAgeRange === 'U19' ? 'selected' : ''}>U-19 (≤19)</option>
          <option value="20_23" ${scoutAgeRange === '20_23' ? 'selected' : ''}>20–23</option>
          <option value="24P" ${scoutAgeRange === '24P' ? 'selected' : ''}>24+</option>
        </select>
        <select name="scoutOvr" class="filter-select" data-scout-filter="ovr" aria-label="${L('Filter Rentang OVR', 'Filter by OVR Range')}">
          <option value="ALL" ${scoutOvrRange === 'ALL' ? 'selected' : ''}>${L('Semua OVR', 'All OVR')}</option>
          <option value="85P" ${scoutOvrRange === '85P' ? 'selected' : ''}>OVR 85+</option>
          <option value="80_84" ${scoutOvrRange === '80_84' ? 'selected' : ''}>OVR 80–84</option>
          <option value="75_79" ${scoutOvrRange === '75_79' ? 'selected' : ''}>OVR 75–79</option>
          <option value="U75" ${scoutOvrRange === 'U75' ? 'selected' : ''}>OVR &lt; 75</option>
        </select>
        ${
          hasFilters
            ? `<button type="button" class="btn-sm" data-action="scout-reset-filters">${icon('x', 12)} ${L('Reset', 'Reset')}</button>`
            : ''
        }
      </div>

      ${renderScoutingTalks()}

      ${renderScoutAssignmentBar()}

      ${renderDataTable<Player>({
        tableId: 'scouting_pool',
        columns: scoutingCols,
        rows: filtered.slice(0, 100),
        rowKey: (p) => p.id,
        sort: tableSorts.scouting_pool,
        selectedKey: selectedId,
        maxHeight: 'lg',
        ariaLabel: L('Tabel Scouting Pemain', 'Player Scouting Table'),
        emptyText: L('Tidak ada pemain yang cocok dengan filter.', 'No players match your filters.'),
        emptySub: L('Coba longgarkan filter tier, role, usia, atau rentang OVR.', 'Try relaxing tier, role, age, or OVR filters.')
      })}
    </section>
  `;
}

export function renderSavesTab(): string {
  const slots = getSaveSlotsCache();
  const findSlot = (id: string) => slots.find((s) => s.id === id);
  const manualIds = [
    { id: 'slot_1', label: L('Slot Simpan 1', 'Save Slot 1') },
    { id: 'slot_2', label: L('Slot Simpan 2', 'Save Slot 2') },
    { id: 'slot_3', label: L('Slot Simpan 3', 'Save Slot 3') }
  ];
  const auto = findSlot(autoSlotId());
  const otherCareers = slots.filter((s) => isAutoSlot(s.id) && s.id !== autoSlotId());

  return `
    <div class="tile-grid">
      ${renderTile({
        title: L('Manajemen Save Karier (IndexedDB + JSON)', 'Career Save Manager (IndexedDB + JSON)'),
        iconName: 'save',
        size: 'full',
        accent: 'club',
        action: `
          <div class="nm-actions">
            <button type="button" class="btn-primary" data-action="save-export">${icon('download', 14)} ${L('Export (.json)', 'Export (.json)')}</button>
            <label class="btn-sm file-upload-btn">
              ${icon('upload', 14)} ${L('Import (.json)', 'Import (.json)')}
              <input type="file" class="sr-file-input" accept=".json" data-save-import="1" />
            </label>
          </div>
        `,
        body: `
          <p class="match-helper-text">${L('Progres tersimpan otomatis di browser (IndexedDB) setiap hari dan selama pertandingan. Tiap karier punya auto-save sendiri. Mendukung Export/Import file .json.', 'Progress auto-saves locally in IndexedDB every day and during matches. Each career has its own auto-save. Supports portable .json Export/Import.')}</p>

          <div class="save-slot-row save-slot-auto">
            <div class="save-slot-info">
              <div class="match-row-identity">
                <span class="tag cyan">AUTO-SAVE</span>
                <span class="txt-bold">${auto ? `${auto.teamName} — S${auto.seasonNum} (${auto.dayLabel})` : L('Belum ada Auto-Save', 'No Auto-Save yet')}</span>
              </div>
              <div class="save-slot-sub num">
                ${auto ? `Record <span class="txt-bold">${auto.record}</span> · ${L('Disimpan:', 'Saved:')} ${auto.savedAt}` : L('Otomatis tersimpan setiap hari.', 'Automatically written every day.')}
              </div>
            </div>
            <div class="nm-actions">
              <button type="button" class="btn-sm" data-action="save-slot" data-slot-id="${autoSlotId()}">${icon('save', 13)} ${L('Simpan', 'Save')}</button>
              ${auto ? `<button type="button" class="btn-primary btn-compact" data-action="save-load" data-slot-id="${auto.id}">Load</button>` : ''}
            </div>
          </div>

          ${manualIds
            .map((m) => {
              const rec = findSlot(m.id);
              return `
                <div class="save-slot-row">
                  <div class="save-slot-info">
                    <div class="match-row-identity">
                      <span class="tag gold">${m.label}</span>
                      <span class="txt-bold">${rec ? `${rec.teamName} — S${rec.seasonNum} (${rec.dayLabel})` : L('Slot Kosong', 'Empty Slot')}</span>
                    </div>
                    <div class="save-slot-sub num">
                      ${rec ? `Record <span class="txt-bold">${rec.record}</span> · ${rec.gameType === 'CAREER_S18' ? 'Career S18' : 'Wheel Draft'} · ${rec.savedAt}` : L('Klik Simpan untuk menyimpan progres musim di slot ini.', 'Click Save to store your current season in this slot.')}
                    </div>
                  </div>
                  <div class="nm-actions">
                    <button type="button" class="btn-sm" data-action="save-slot" data-slot-id="${m.id}" data-label="${m.label}">${icon('save', 13)} ${L('Simpan', 'Save')}</button>
                    ${rec ? `<button type="button" class="btn-primary btn-compact" data-action="save-load" data-slot-id="${m.id}">Load</button>` : ''}
                    ${rec ? `<button type="button" class="btn-icon" title="${L('Hapus Slot', 'Delete Slot')}" aria-label="${L(`Hapus ${m.label}`, `Delete ${m.label}`)}" data-action="save-delete" data-slot-id="${m.id}">${icon('trash', 13)}</button>` : ''}
                  </div>
                </div>
              `;
            })
            .join('')}
        `
      })}
      ${
        otherCareers.length
          ? renderTile({
              title: L('Karier lain', 'Other careers'),
              iconName: 'save',
              size: 'full',
              body: otherCareers
                .map(
                  (s) => `
                <div class="save-slot-row">
                  <div class="save-slot-info">
                    <span class="txt-bold">${s.teamName} — S${s.seasonNum} (${s.dayLabel})</span>
                    <div class="save-slot-sub num">Record <span class="txt-bold">${s.record}</span> · ${L('Disimpan:', 'Saved:')} ${s.savedAt}</div>
                  </div>
                  <div class="nm-actions">
                    <button type="button" class="btn-sm" data-action="save-load" data-slot-id="${s.id}">Load</button>
                    <button type="button" class="btn-icon" title="${L('Hapus karier', 'Delete career')}" aria-label="${L(`Hapus karier ${s.teamName}`, `Delete career ${s.teamName}`)}" data-action="save-delete" data-slot-id="${s.id}">${icon('trash', 13)}</button>
                  </div>
                </div>`
                )
                .join('')
            })
          : ''
      }
    </div>
  `;
}

const INBOX_CAT_LABELS: Record<Exclude<InboxCategory, 'ALL'>, [string, string]> = {
  BOARD: ['Board', 'Board'],
  TRANSFER: ['Transfer & Kas', 'Transfers'],
  COMPETITION: ['Kompetisi', 'Competitions'],
  PATCH: ['Patch', 'Patch'],
  SCOUT: ['Scout', 'Scout'],
  MORALE: ['Ruang Ganti', 'Locker Room'],
  BURNOUT: ['Medis', 'Medical'],
  MEDIA: ['Media', 'Media']
};

function inboxContextTarget(cat: Exclude<InboxCategory, 'ALL'>): { tab: string; label: string } | null {
  switch (cat) {
    case 'BOARD':
      return { tab: 'BOARD', label: L('Buka Boardroom', 'Open Boardroom') };
    case 'TRANSFER':
      return { tab: 'FINANCES', label: L('Buka Keuangan', 'Open Finances') };
    case 'COMPETITION':
      return { tab: 'LEAGUE', label: L('Buka Kompetisi', 'Open Competitions') };
    case 'SCOUT':
      return { tab: 'SCOUTING', label: L('Buka Scouting', 'Open Scouting') };
    case 'MORALE':
    case 'BURNOUT':
      return { tab: 'SQUAD', label: L('Kelola Skuad', 'Manage Squad') };
    case 'MEDIA':
      return { tab: 'MEDIA', label: L('Buka Media & Fans', 'Open Media & Fans') };
    default:
      return null;
  }
}

export function renderInboxTab(): string {
  const f = STATE.inboxFilter || 'ALL';
  const allMsgs = STATE.inbox || [];
  const list = allMsgs.filter((m) => f === 'ALL' || m.category === f);
  const unreadTotal = getUnreadInboxCount();

  const catIds: InboxCategory[] = ['ALL', 'BOARD', 'MEDIA', 'TRANSFER', 'COMPETITION', 'PATCH', 'SCOUT', 'MORALE', 'BURNOUT'];
  const tabsHtml = renderSubTabs({
    groupId: 'inbox',
    activeId: f,
    ariaLabel: L('Kategori Kotak Masuk', 'Inbox Categories'),
    tabs: catIds.map((id) => {
      const cnt = id === 'ALL' ? allMsgs.length : allMsgs.filter((m) => m.category === id).length;
      return {
        id,
        label: id === 'ALL' ? L('Semua', 'All') : L(INBOX_CAT_LABELS[id][0], INBOX_CAT_LABELS[id][1]),
        count: cnt > 0 ? cnt : undefined
      };
    })
  });

  const activeMsg = list.find((m) => m.id === selectedInboxId) || list[0] || null;
  if (activeMsg) selectedInboxId = activeMsg.id;

  const ctxLink = activeMsg ? inboxContextTarget(activeMsg.category) : null;

  return `
    <section class="page-panel">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Kotak Masuk Manajer', 'Manager Inbox')}</h1>
          <div class="page-subtitle num">
            ${
              unreadTotal > 0
                ? L(`${unreadTotal} pesan belum dibaca dari ${allMsgs.length} total pesan.`, `${unreadTotal} unread of ${allMsgs.length} total messages.`)
                : L(`Semua pesan (${allMsgs.length}) telah dibaca.`, `All ${allMsgs.length} messages read.`)
            }
          </div>
        </div>
        <button
          type="button"
          class="btn-sm"
          data-action="inbox-mark-all"
          ${unreadTotal === 0 ? 'disabled' : ''}
        >${icon('check', 13)} ${L('Tandai Semua Terbaca', 'Mark All Read')}</button>
      </div>

      ${tabsHtml}

      ${
        list.length === 0
          ? renderTileEmpty(
              L('Belum ada pesan di kategori ini.', 'No messages in this category yet.'),
              L('Pilih kategori "Semua" atau lanjutkan hari untuk menerima laporan terbaru.', 'Switch to "All" or advance the calendar to receive new reports.')
            )
          : `
        <div class="inbox-master-detail">
          <div class="inbox-list-pane" role="list" aria-label="${L('Daftar Pesan', 'Message List')}">
            ${list
              .map((msg) => {
                const isSelected = activeMsg?.id === msg.id;
                const dotCls = !msg.read ? (msg.urgent ? 'urgent' : 'unread') : '';
                const [catId, catEn] = INBOX_CAT_LABELS[msg.category];
                return `
                  <button
                    type="button"
                    class="inbox-list-row ${isSelected ? 'active' : ''} ${!msg.read ? 'unread' : ''}"
                    aria-current="${isSelected ? 'true' : 'false'}"
                    data-action="inbox-select"
                    data-msg-id="${msg.id}"
                  >
                    <span class="inbox-mini-dot ${dotCls}" aria-hidden="true"></span>
                    <span class="inbox-row-content">
                      <span class="inbox-row-top">
                        <span class="inbox-row-cat">${msg.from ?? L(catId, catEn)}</span>
                        <span class="inbox-row-day num">${msg.dayLabel}</span>
                      </span>
                      <span class="inbox-row-title">${stripEmoji(L(msg.titleId, msg.titleEn))}</span>
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <article class="inbox-detail-pane" aria-label="${L('Isi Pesan', 'Message Detail')}">
            ${
              activeMsg
                ? `
              <header class="inbox-detail-head">
                <div class="inbox-detail-meta">
                  <span class="tag">${L(INBOX_CAT_LABELS[activeMsg.category][0], INBOX_CAT_LABELS[activeMsg.category][1])}</span>
                  ${activeMsg.urgent ? '<span class="tag red">URGENT</span>' : ''}
                  <span class="inbox-detail-day num">${activeMsg.dayLabel}</span>
                </div>
                <h2 class="inbox-detail-title">${stripEmoji(L(activeMsg.titleId, activeMsg.titleEn))}</h2>
                ${activeMsg.from ? `<p class="inbox-detail-from">${L('Dari', 'From')} ${activeMsg.from}</p>` : ''}
              </header>
              <div class="inbox-detail-body">${L(activeMsg.bodyId, activeMsg.bodyEn).split(/\n{2,}/).map((x) => `<p>${stripEmoji(x)}</p>`).join('')}</div>
              ${activeMsg.chips?.length && getLang() === 'id' ? `<ul class="inbox-chips" aria-label="Data terkait">${activeMsg.chips.map((c) => `<li class="num">${c}</li>`).join('')}</ul>` : ''}
              ${renderLetterActions(activeMsg)}
              ${
                ctxLink && !activeMsg.dealId && !activeMsg.loanPlayerId
                  ? `
                <footer class="inbox-detail-footer">
                  <button type="button" class="btn-sm" data-action="nav-tab" data-tab="${ctxLink.tab}">
                    <span>${ctxLink.label}</span> ${icon('chevronRight', 13)}
                  </button>
                </footer>
              `
                  : ''
              }
            `
                : renderTileEmpty(L('Pilih pesan di sebelah kiri untuk membaca.', 'Select a message on the left to read.'))
            }
          </article>
        </div>
      `
      }
    </section>
  `;
}

function renderMdlCompetitionView(): string {
  const mdl = STATE.mdlLeague;
  if (!mdl) {
    return `
      <section class="page-panel">
        ${renderTileEmpty(L('Data MDL Indonesia belum diinisialisasi.', 'MDL Indonesia data not initialized yet.'))}
      </section>
    `;
  }

  const standings = getSortedMdlStandings(mdl);
  const topPlayers = [...mdl.playerStats]
    .sort((a, b) => b.avgRating - a.avgRating || b.mvps - a.mvps || b.ovr - a.ovr)
    .slice(0, 20);
  const userClub = getS18ClubProfile(STATE.config.franchiseId);
  const selectedId = getSelectedPlayerId();

  const phaseLabel =
    mdl.phase === 'COMPLETED'
      ? L(`Juara: ${mdl.championName}`, `Champion: ${mdl.championName}`)
      : mdl.phase === 'PLAYOFFS'
        ? L('Fase Playoff 8 Tim Sedang Berjalan', 'Top 8 Playoffs Underway')
        : L(`Swiss Stage, ronde ${mdl.swissRound}/5`, `Swiss Stage — Round ${mdl.swissRound}/5`);

  const mdlSubTabsHtml = renderSubTabs({
    groupId: 'mdl',
    activeId: mdlSubTab,
    ariaLabel: L('Bagian MDL Indonesia', 'MDL Indonesia Sections'),
    tabs: [
      { id: 'STANDINGS', label: L('Klasemen Swiss', 'Swiss Standings'), count: standings.length },
      { id: 'PLAYERS', label: L('Top Rating & MVP', 'Top Performers'), count: topPlayers.length },
      { id: 'PLAYOFFS', label: L('Playoff MDL', 'MDL Playoffs'), count: mdl.playoffMatches.length }
    ]
  });

  let activeBody = '';

  if (mdlSubTab === 'STANDINGS') {
    interface MdlStandingRow {
      tm: MdlTeamStanding;
      rank: number;
      diff: number;
      isMyAcad: boolean;
    }
    const rows: MdlStandingRow[] = standings.map((tm, idx) => ({
      tm,
      rank: idx + 1,
      diff: tm.gameW - tm.gameL,
      isMyAcad: tm.id === userClub.academyId
    }));
    const cols: DataTableColumn<MdlStandingRow>[] = [
      {
        key: 'rank',
        label: '#',
        numeric: true,
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (r) => r.rank,
        render: (r) => `${r.rank}`
      },
      {
        key: 'team',
        label: L('Tim MDL', 'MDL Team'),
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (r) => r.tm.name,
        render: (r) => `
          <div class="dt-player-cell">
            <button type="button" class="link-btn" data-action="dash-open-club" data-club="${r.tm.id}">${r.tm.name}</button>
            ${r.isMyAcad ? '<span class="tag cyan">ACADEMY</span>' : ''}
          </div>
        `
      },
      {
        key: 'wins',
        label: 'W–L',
        numeric: true,
        sortable: true,
        sortValue: (r) => r.tm.wins * 100 - r.tm.losses,
        render: (r) => `<span class="txt-bold">${r.tm.wins}–${r.tm.losses}</span>`
      },
      {
        key: 'diff',
        label: 'Diff',
        numeric: true,
        sortable: true,
        sortValue: (r) => r.diff,
        render: (r) =>
          `<span class="${r.diff > 0 ? 'txt-win' : r.diff < 0 ? 'txt-loss' : 'txt-muted'}">${r.diff >= 0 ? `+${r.diff}` : r.diff}</span>`
      },
      {
        key: 'status',
        label: 'Status',
        align: 'right',
        render: (r) =>
          r.tm.qualified
            ? '<span class="txt-win txt-bold">Playoff</span>'
            : r.tm.eliminated
              ? '<span class="txt-loss">Out</span>'
              : '<span class="txt-muted">Swiss</span>'
      }
    ];
    const isRankSort = tableSorts.mdl_standings?.key === 'rank' && tableSorts.mdl_standings?.dir === 'asc';
    activeBody = renderDataTable<MdlStandingRow>({
      tableId: 'mdl_standings',
      columns: cols,
      rows,
      rowKey: (r) => r.tm.id,
      sort: tableSorts.mdl_standings,
      rowClass: (r) => [r.isMyAcad ? 'user-row' : '', isRankSort && r.rank === 8 ? 'playoff-cut' : ''].filter(Boolean).join(' '),
      ariaLabel: L('Klasemen Swiss MDL Indonesia', 'MDL Indonesia Swiss Standings')
    });
  } else if (mdlSubTab === 'PLAYERS') {
    const pCols: DataTableColumn<MdlPlayerStat>[] = [
      {
        key: 'name',
        label: L('Pemain', 'Player'),
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (ps) => ps.name,
        render: (ps) => `
          <div class="dt-player-cell">
            <button type="button" class="link-btn dt-player-name" data-action="scout-open-player" data-player-id="${ps.playerId}">${ps.name}</button>
            ${(() => { const wp = STATE.worldPlayers.find((x) => x.id === ps.playerId); return wp && looksLikeWonderkid(wp) ? '<span class="tag gold">WK</span>' : ''; })()}
          </div>
        `
      },
      {
        key: 'club',
        label: L('Tim', 'Team'),
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (ps) => ps.clubShort,
        render: (ps) => `<span class="txt-sec">${ps.clubShort}</span>`
      },
      {
        key: 'role',
        label: 'Role',
        sortable: true,
        defaultSortDir: 'asc',
        sortValue: (ps) => ROLES.indexOf(ps.role as Role),
        render: (ps) => roleTag(ps.role)
      },
      {
        key: 'ovr',
        label: 'OVR / PA',
        numeric: true,
        sortable: true,
        sortValue: (ps) => ps.ovr * 100 + ps.potential,
        render: (ps) => `${ratingValue(ps.ovr)}<span class="dt-ovr-sub num">/${ps.potential}</span>`
      },
      {
        key: 'mvps',
        label: 'MVP',
        numeric: true,
        sortable: true,
        sortValue: (ps) => ps.mvps,
        render: (ps) => `${ps.mvps}`
      },
      {
        key: 'rating',
        label: 'Avg Rating',
        numeric: true,
        sortable: true,
        sortValue: (ps) => ps.avgRating,
        render: (ps) => `<span class="txt-info txt-bold">${ps.avgRating.toFixed(2)}</span>`
      }
    ];
    activeBody = renderDataTable<MdlPlayerStat>({
      tableId: 'mdl_players',
      columns: pCols,
      rows: topPlayers,
      rowKey: (ps) => ps.playerId,
      sort: tableSorts.mdl_players,
      selectedKey: selectedId,
      maxHeight: 'lg',
      ariaLabel: L('Top Pemain MDL Indonesia', 'MDL Indonesia Top Players'),
      emptyText: L('Belum ada statistik pemain MDL.', 'No MDL player stats logged yet.')
    });
  } else {
    activeBody =
      mdl.playoffMatches.length === 0
        ? renderTileEmpty(
            L('Babak Playoff MDL belum dimulai.', 'MDL Playoffs have not started yet.'),
            L('Top 8 tim dari Swiss Stage (5 ronde) akan melaju ke Playoff MDL Indonesia.', 'Top 8 teams from the 5-round Swiss Stage advance to MDL Playoffs.')
          )
        : `
          <div class="mdl-playoff-list">
            ${mdl.playoffMatches
              .map(
                (pm) => `
              <div class="ledger-row ledger-neutral">
                <span class="ledger-desc">
                  <span class="tag purple">${pm.label}</span>
                  <span><span class="txt-bold">${pm.teamA}</span> vs <span class="txt-bold">${pm.teamB}</span></span>
                </span>
                <span class="txt-win txt-bold num">${pm.scoreA}–${pm.scoreB} (${pm.winner})</span>
              </div>
            `
              )
              .join('')}
          </div>
        `;
  }

  return `
    <section class="page-panel">
      <div class="page-head">
        <div>
          <h1 class="page-title">MDL Indonesia S${mdl.seasonNum - 4}</h1>
          <div class="page-subtitle">${phaseLabel} · 16 ${L('Tim', 'Teams')}</div>
        </div>
        ${
          mdl.mvpPlayer
            ? `<div class="head-stat num"><span class="txt-muted">MVP MDL:</span> <span class="txt-warn txt-bold">${mdl.mvpPlayer.name}</span> <span class="txt-sec">(${mdl.mvpPlayer.clubShort} · ${mdl.mvpPlayer.avgRating.toFixed(2)})</span></div>`
            : ''
        }
      </div>
      ${mdlSubTabsHtml}
      ${activeBody}
    </section>
  `;
}

function renderMplScheduleView(teamMap: Record<string, Team>): string {
  interface ScheduleRow {
    id: string;
    week: number;
    dayIdx: number;
    roundLabel: string;
    teamA: Team;
    teamB: Team;
    involvesUser: boolean;
    played: boolean;
  }

  const rows: ScheduleRow[] = [];
  STATE.schedule.forEach((weekRounds, wIdx) => {
    const wNum = wIdx + 1;
    weekRounds.forEach((matches, rIdx) => {
      const dayIdx = getSeasonCalendar(STATE.seasonNum || 18).matchDays[wIdx][rIdx];
      matches.forEach(([aId, bId], mIdx) => {
        const teamA = teamMap[aId];
        const teamB = teamMap[bId];
        if (!teamA || !teamB) return;
        const involvesUser = teamA.isUser || teamB.isUser;
        if (leagueScheduleOnlyUser && !involvesUser) return;
        rows.push({
          id: `w${wNum}_r${rIdx}_m${mIdx}`,
          week: wNum,
          dayIdx,
          roundLabel: `W${wNum}, ${fmtDay(dayIdx)}`,
          teamA,
          teamB,
          involvesUser,
          played: dayIdx < STATE.calDay
        });
      });
    });
  });

  const cols: DataTableColumn<ScheduleRow>[] = [
    {
      key: 'round',
      label: L('Tanggal', 'Date'),
      render: (r) => `<span class="num ${r.dayIdx === STATE.calDay ? 'txt-warn txt-bold' : 'txt-sec'}">${r.roundLabel}</span>`
    },
    {
      key: 'matchup',
      label: L('Pertandingan', 'Fixture'),
      render: (r) => `
        <div class="dt-player-cell">
          <button type="button" class="link-btn ${r.teamA.isUser ? 'txt-bold' : ''}" data-action="dash-open-club" data-club="${r.teamA.isUser ? 'USER' : r.teamA.id}">${r.teamA.name}</button>
          <span class="txt-muted">vs</span>
          <button type="button" class="link-btn ${r.teamB.isUser ? 'txt-bold' : ''}" data-action="dash-open-club" data-club="${r.teamB.isUser ? 'USER' : r.teamB.id}">${r.teamB.name}</button>
        </div>
      `
    },
    {
      key: 'status',
      label: 'Status',
      align: 'right',
      render: (r) =>
        r.dayIdx === STATE.calDay
          ? '<span class="txt-warn txt-bold">TODAY</span>'
          : r.played
            ? `<span class="txt-muted">${L('Selesai', 'Played')}</span>`
            : `<span class="txt-sec">${L('Mendatang', 'Upcoming')}</span>`
    }
  ];

  return renderTile({
    title: L(`Jadwal Regular Season MPL ID S${STATE.seasonNum}`, `MPL ID S${STATE.seasonNum} Regular Season Schedule`),
    iconName: 'calendar',
    size: 'full',
    action: `
      <div class="inline-row">
        <button type="button" class="btn-sm ${!leagueScheduleOnlyUser ? 'speed-btn active' : ''}" data-action="sched-filter" data-only-user="0">${L('Semua', 'All')}</button>
        <button type="button" class="btn-sm ${leagueScheduleOnlyUser ? 'speed-btn active' : ''}" data-action="sched-filter" data-only-user="1">${L('Klub Saya', 'My Club')}</button>
      </div>
    `,
    body: renderDataTable<ScheduleRow>({
      tableId: 'mpl_schedule',
      columns: cols,
      rows,
      rowKey: (r) => r.id,
      rowClass: (r) => (r.involvesUser ? 'user-row' : ''),
      maxHeight: 'lg',
      ariaLabel: L('Jadwal Pertandingan MPL ID', 'MPL ID Schedule'),
      emptyText: L('Belum ada jadwal pertandingan.', 'No scheduled fixtures.')
    })
  });
}

/** Spells out how team power is built, so it is not mistaken for a player rating. */
function powerParts(s: ReturnType<typeof calcUserTeamStats>): string {
  const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;
  return `${L('Rata-rata starter', 'Starter average')} ${s.base.toFixed(1)}, chemistry ${signed(s.chem)}, ${L('gaya main', 'playstyle')} ${signed(s.styleBonus)}`;
}

/** Today's form as a difference from true ability: "+2" fresh and happy, "-3" tired. */
function conditionDelta(p: Player): string {
  const ovr = Math.round(p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating);
  const d = Math.round(effRating(p)) - ovr;
  if (d === 0) return '';
  const tip = L('Pengaruh stamina, morale, dan latihan hari ini', "Effect of today's stamina, morale and training");
  return `<span class="cond-delta num ${d > 0 ? 'txt-win' : 'txt-loss'}" title="${tip}">${d > 0 ? '+' : ''}${d}</span>`;
}

function renderPreSeasonCupTile(): string {
  const cup = STATE.preSeasonCup;
  if (!cup) return '';
  if (STATE.calDay < 0 || STATE.playoffs || (cup.status === 'COMPLETED' && STATE.calDay >= 7)) return '';

  const statusHeadline =
    cup.status === 'COMPLETED'
      ? L(`Selesai. Juara: ${cup.championName}`, `Completed — Champion: ${cup.championName}`)
      : cup.status === 'SEMI_DONE'
        ? L('Lolos ke Grand Final Pre-Season Cup', 'Advanced to Pre-Season Cup Grand Final')
        : L('Turnamen Pemanasan 4 Tim (+Chemistry & Morale)', '4-Team Pre-Season Warmup (+Chemistry & Morale)');

  const semi1Txt = cup.semi1
    ? `Semi 1: ${cup.semi1.aName} ${cup.semi1.scoreA}–${cup.semi1.scoreB} ${cup.semi1.bName}`
    : `Semi 1: ${cup.participants[0]?.name} vs ${cup.participants[3]?.name}`;
  const semi2Txt = cup.semi2
    ? `Semi 2: ${cup.semi2.aName} ${cup.semi2.scoreA}–${cup.semi2.scoreB} ${cup.semi2.bName}`
    : `Semi 2: ${cup.participants[1]?.name} vs ${cup.participants[2]?.name}`;
  const finalTxt = cup.final
    ? ` · Final: ${cup.final.aName} ${cup.final.scoreA}–${cup.final.scoreB} ${cup.final.bName}`
    : '';

  const actionsHtml =
    cup.status !== 'COMPLETED'
      ? `
        <div class="nm-actions">
          <button type="button" class="btn-sm" data-action="dash-cup-live">
            ${icon('play', 13)} ${cup.status === 'SEMI_DONE' ? L('Mainkan Final Live', 'Play Final Live') : L('Mainkan Semi Live', 'Play Semi Live')}
          </button>
          <button type="button" class="btn-sm" data-action="dash-cup-sim">
            ${icon('fastForward', 13)} ${L('Simulasi cepat', 'Quick Sim')}
          </button>
        </div>
      `
      : `<span class="tag green">${cup.userOutcome === 'CHAMPION' ? 'CHAMPION' : cup.userOutcome === 'RUNNER_UP' ? 'RUNNER-UP' : 'SEMIFINALIST'}</span>`;

  return renderTile({
    title: `Pre-Season Cup · S${cup.seasonNum}`,
    iconName: 'trophy',
    size: 'full',
    accent: 'warn',
    body: `
      <div class="cup-row">
        <div>
          <div class="cup-summary">${statusHeadline}</div>
          <div class="cup-bracket-line num">${semi1Txt} · ${semi2Txt}${finalTxt}</div>
        </div>
        ${actionsHtml}
      </div>
    `
  });
}

function moraleTextClass(cls: string): string {
  if (cls === 'green' || cls === 'cyan') return 'txt-win';
  if (cls === 'red') return 'txt-loss';
  if (cls === 'gold') return 'txt-warn';
  return 'txt-sec';
}

/** The user's next fixture that is already known, league or knockout. */
function nextUserFixture(): { opp: Team; day: number; label: string } | null {
  const league = getNextUserMatch(STATE.calDay);
  if (league && !STATE.playoffs) return league;
  const day = nextKnockoutDay();
  const ko = day === null ? null : knockoutOn(Math.max(day, STATE.calDay));
  if (day === null || !ko?.user) return null;
  return { opp: ko.user.a.isUser ? ko.user.b : ko.user.a, day, label: knockoutLabel(ko.user, ko.stage) };
}

/** What the club is doing when it has no fixture of its own coming up. */
function idleHeadline(): [string, string] {
  const ev = nextEvent();
  if (STATE.offSeason) return [L('Bursa transfer dibuka', 'The transfer window is open'), L('Musim baru dimulai setelah bursa ditutup.', 'The new season starts once the window closes.')];
  if (STATE.jobMarket) return [L('Mencari klub baru', 'Looking for a new club'), L('Pilih klub di halaman lowongan pelatih.', 'Pick a club on the job market page.')];
  if (!ev) return [L('Musim selesai', 'Season over'), L('Laporan musim sudah siap dibuka.', 'The season report is ready.')];
  const date = fmtDay(ev.day, true);
  if (!STATE.playoffs) return [L('Laga reguler tim sudah selesai', 'Your league fixtures are done'), L(`Berikutnya ${ev.label}, ${date}.`, `Next up: ${ev.label}, ${date}.`)];
  return [L('Tidak ada laga tim yang dijadwalkan', 'No fixture scheduled for your team'), L(`Berikutnya ${ev.label}, ${date}.`, `Next up: ${ev.label}, ${date}.`)];
}

function renderOverviewDashboard(
  standings: ReturnType<typeof getSortedStandings>,
  uStats: ReturnType<typeof calcUserTeamStats>,
  userRank: number,
  transferAvailable: boolean
): string {
  const isCareer = STATE.config.gameType === 'CAREER_S18';
  const todayMatch = todayUserMatch();
  const nextMatch = betweenSeasons() || STATE.summary ? null : nextUserFixture();
  const uTeam = STATE.teams.find((x) => x.isUser);
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const avgStam = Math.round(starters.reduce((a, p) => a + (p.stamina ?? 90), 0) / Math.max(1, starters.length));
  const avgMor = Math.round(starters.reduce((a, p) => a + (p.morale ?? 74), 0) / Math.max(1, starters.length));

  // 1. Next Match Tile (L — 8 col) — merges matchday/next opponent intel + training-day plan
  const targetOpp = todayMatch ? todayMatch.opp : nextMatch ? nextMatch.opp : null;
  const [amSess, pmSess] = getDayPlan(STATE.calDay);
  const yesterday = trainingDiary(1).find((n) => n.day === STATE.calDay - 1);
  const diaryLine = yesterday ? `<div class="nm-vod-note"><span class="txt-muted">${L('Catatan latihan kemarin:', '')}</span> ${yesterday.note}</div>` : '';
  const trainingLabel = STATE.calDay < 0 ? L('Libur, tidak ada latihan', 'Day off, no training') : `${L(TRAIN_SESSIONS[amSess].idName, TRAIN_SESSIONS[amSess].enName)} + ${L(TRAIN_SESSIONS[pmSess].idName, TRAIN_SESSIONS[pmSess].enName)}`;

  let nextMatchBody = '';
  let nextMatchFooter = '';

  if (targetOpp) {
    const derby = getDerbyInfo(STATE.config.franchiseId, targetOpp.id);
    const weakestRole = targetOpp.roleRatings
      ? Object.entries(targetOpp.roleRatings).sort((a, b) => a[1] - b[1])[0]
      : ['EXP', targetOpp.power];
    const tac = getTacticalMatchup(STATE.stance, targetOpp.style);
    const ep = getEnemyPlan(targetOpp, 1);
    const matchDateStr = todayMatch
      ? `${todayMatch.label} (Bo${todayMatch.bestOf}), ${fmtDay(STATE.calDay, true)}`
      : `${nextMatch!.label}, ${fmtDay(nextMatch!.day, true)} (${nextMatch!.day - STATE.calDay} ${L('hari lagi', 'days away')})`;

    nextMatchBody = `
      <div class="nm-head">
        <div>
          <div class="nm-matchup">
            ${clubEmblem('USER', 32)}
            <button type="button" class="link-btn" data-action="dash-open-club" data-club="USER">${STATE.config.teamName}</button>
            <span class="txt-muted">vs</span>
            ${clubEmblem(targetOpp.id, 32)}
            <button type="button" class="link-btn" data-action="dash-open-club" data-club="${targetOpp.id}">${targetOpp.name}</button>
          </div>
          <div class="nm-subline num">${matchDateStr}</div>
        </div>
        <div class="nm-tags">
          ${derby ? `<span class="tag red">${L(derby.nameId, derby.nameEn)}</span>` : todayMatch ? `<span class="tag gold">MATCHDAY</span>` : `<span class="tag">${t('styles')[targetOpp.style].name}</span>`}
          <span class="tag cyan num">Power ${targetOpp.power}</span>
        </div>
      </div>

      <div class="nm-grid">
        <div>
          <div class="nm-section-lbl">${L('Susunan lawan', 'Opponent Lineup')}</div>
          <div class="nm-lineup">${(targetOpp.rosterNames || []).join(' · ') || L('Data roster belum tersedia', 'Roster data unavailable')}</div>
          <div class="nm-intel-row">
            <span class="kv-lbl">${L('Lane Terlemah', 'Weak Lane')}</span>
            <span class="txt-loss num">${weakestRole[0]} (${weakestRole[1]})</span>
          </div>
          <div class="nm-intel-row">
            <span class="kv-lbl">${L('Gaya main', 'Tactical Matchup')}</span>
            <span class="${tac.bonus > 0 ? 'txt-win' : tac.bonus < 0 ? 'txt-loss' : 'txt-sec'}">${tac.note}</span>
          </div>
        </div>

        <div>
          <div class="nm-section-lbl">${todayMatch ? L('Persiapan laga', 'Matchday Readiness') : L('Rencana Latihan Hari Ini', "Today's Training Plan")}</div>
          <div class="nm-lineup">${todayMatch ? `${L('Gaya main lawan:', 'Enemy Style:')} ${t('styles')[targetOpp.style].name}` : trainingLabel}</div>
          <div class="nm-intel-row">
            <span class="kv-lbl">${L('Progres Scouting', 'Scouting Intel')}</span>
            <span class="${STATE.scout >= 40 ? 'txt-win' : 'txt-warn'} num">${STATE.scout}%</span>
          </div>
          <div class="nm-intel-row">
            <span class="kv-lbl">${L('Hari Ini', 'Today')}</span>
            <span class="txt-sec num">${fmtDay(STATE.calDay, true)}</span>
          </div>
        </div>
      </div>

      <div class="nm-vod-note">
        ${
          STATE.scout >= 40
            ? `<span class="txt-win">${L('Laporan VOD:', 'VOD Report:')}</span> ${L('Awal', 'Early')}: <span class="txt-bold">${stripEmoji(optLabel('early', ep.early))}</span> · ${L('Tengah', 'Mid')}: <span class="txt-bold">${stripEmoji(optLabel('mid', ep.mid))}</span> · ${L('Akhir', 'Late')}: <span class="txt-bold">${stripEmoji(optLabel('late', ep.late))}</span> · Lord: <span class="txt-bold">${stripEmoji(optLabel('lord', ep.lord))}</span>`
            : L('Jadwalkan sesi VOD & Scouting (≥40%) di Kalender Latihan untuk membuka rencana Early–Late & Lord lawan.', 'Schedule VOD & Scouting (≥40%) in Training Calendar to reveal enemy Early–Late & Lord plans.')
        }
      </div>
      ${diaryLine}
    `;

    nextMatchFooter = `
      <div class="nm-actions">
        ${
          todayMatch
            ? `
          <button type="button" class="btn-sm" data-action="dash-prematch">${icon('swords', 13)} ${L('Persiapan laga', 'Enter Pre-Match')}</button>
          <button type="button" class="btn-sm" data-action="dash-quick-sim-match">${icon('fastForward', 13)} ${L('Simulasi cepat', 'Quick Sim')}</button>
        `
            : `
          ${skipButton()}
          ${STATE.playoffs || STATE.calDay < 0 ? '' : `<button type="button" class="btn-sm" data-action="dash-quick-sim-reg">${icon('fastForward', 13)} ${t('quickSim')}</button>`}
          <button type="button" class="btn-sm" data-action="nav-tab" data-tab="CALENDAR">${icon('calendar', 13)} ${L('Atur Latihan', 'Edit Plan')}</button>
        `
        }
        ${
          transferAvailable
            ? `<button type="button" class="btn-sm" data-action="dash-open-transfer">${icon('swap', 13)} ${t('transferBtn')}</button>`
            : ''
        }
      </div>
      <button type="button" class="tile-link-btn" data-action="dash-open-club" data-club="${targetOpp.id}" data-subtab="TACTICS">
        ${icon('eye', 13)} ${L('Profil lawan', 'Opponent Dossier')}
      </button>
    `;
  } else {
    const ev = nextEvent();
    const [head, sub] = idleHeadline();
    nextMatchBody = `
      <div class="nm-head">
        <div>
          <div class="nm-matchup">${head}</div>
          <div class="nm-subline">${sub}</div>
        </div>
      </div>
      ${ev ? `<div class="nm-vod-note">${L('Jadwal latihan hari ini:', "Today's training:")} <span class="txt-bold">${trainingLabel}</span></div>` : ''}
    `;
    nextMatchFooter = `
      <div class="nm-actions">
        ${skipButton()}
        <button type="button" class="btn-sm" data-action="nav-tab" data-tab="KNOCKOUT">${icon('swords', 13)} ${L('Lihat bagan', 'View bracket')}</button>
      </div>
    `;
  }

  const nextMatchTile = renderTile({
    title: todayMatch ? L('Laga Hari Ini', 'Matchday Fixture') : L('Laga Berikutnya & Latihan', 'Next Match & Training'),
    iconName: todayMatch ? 'swords' : 'calendar',
    size: 'l',
    accent: todayMatch ? 'warn' : 'club',
    body: nextMatchBody,
    footer: nextMatchFooter
  });

  // 2. Standings Tile (M — 4 col)
  const standingsTile = renderTile({
    title: L('Klasemen MPL ID', 'MPL ID Standings'),
    iconName: 'barChart',
    size: 'm',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="LEAGUE">${L('Lengkap', 'Full')} ${icon('chevronRight', 13)}</button>`,
    body: `
      <div class="tile-table-wrap">
        <table class="compact-table">
          <thead>
            <tr>
              <th>#</th>
              <th>${L('Tim', 'Team')}</th>
              <th class="num-col">W–L</th>
              <th class="num-col">Diff</th>
              <th class="num-col">Strk</th>
            </tr>
          </thead>
          <tbody>
            ${standings
              .map((tm, idx) => {
                const diff = tm.gameW - tm.gameL;
                return `
                  <tr class="${tm.isUser ? 'user-row' : ''} ${idx === 5 ? 'playoff-cut' : ''}">
                    <td class="num">${idx + 1}</td>
                    <td class="team-cell">
                      ${clubEmblem(tm.id, 18)}
                      <button type="button" class="link-btn" data-action="dash-open-club" data-club="${tm.isUser ? 'USER' : tm.id}">${tm.short || tm.name}</button>
                    </td>
                    <td class="num-col txt-bold">${tm.wins}–${tm.losses}</td>
                    <td class="num-col ${diff > 0 ? 'txt-win' : diff < 0 ? 'txt-loss' : 'txt-muted'}">${diff >= 0 ? `+${diff}` : diff}</td>
                    <td class="num-col ${tm.streak > 1 ? 'txt-win' : 'txt-muted'}">${tm.streak > 1 ? `W${tm.streak}` : '–'}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
  });

  // 3. Form Tile (S — 3 col)
  const clubFormArr = STATE.clubForm?.[STATE.config.franchiseId] || [];
  const formTile = renderTile({
    title: L('Performa & Tim', 'Form & Pulse'),
    iconName: 'activity',
    size: 's',
    body: `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main">${uTeam ? `${uTeam.wins}W–${uTeam.losses}L` : '0W–0L'}</div>
        <div class="tile-kpi-sub">#${userRank} MPL ID</div>
      </div>
      <div class="tile-bar-block">
        ${formStrip(clubFormArr, 5)}
      </div>
      <div class="tile-divider"></div>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-lbl">${t('power')}</span>
          <span class="kv-val">${ratingValue(uStats.total)}</span>
        </div>
        <p class="power-parts num">${powerParts(uStats)}</p>
        <div class="kv-row">
          <span class="kv-lbl">Chemistry</span>
          <span class="kv-val">${STATE.teamChemistry ?? 72}%</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Rata Stamina / Morale', 'Avg Stam / Morale')}</span>
          <span class="kv-val">${avgStam}% / ${avgMor}%</span>
        </div>
      </div>
    `
  });

  // 4. Inbox Tile (S — 3 col)
  const latestInbox = (STATE.inbox || []).slice(0, 3);
  const inboxTile = renderTile({
    title: L('Kotak Masuk', 'Inbox'),
    iconName: 'inbox',
    size: 's',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="INBOX">${L('Buka', 'Open')} ${icon('chevronRight', 13)}</button>`,
    body:
      latestInbox.length > 0
        ? `
        <div class="inbox-mini-list">
          ${latestInbox
            .map((msg) => {
              const dotCls = !msg.read ? (msg.urgent ? 'urgent' : 'unread') : '';
              return `
                <button type="button" class="inbox-mini-item ${!msg.read ? 'unread' : ''}" data-action="dash-open-inbox-msg" data-msg-id="${msg.id}">
                  <span class="inbox-mini-dot ${dotCls}" aria-hidden="true"></span>
                  <span class="inbox-mini-text">
                    <span class="inbox-mini-title">${stripEmoji(L(msg.titleId, msg.titleEn))}</span>
                    <span class="inbox-mini-day num">${msg.dayLabel}</span>
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Belum ada pesan masuk.', 'No inbox messages yet.'))
  });

  // 5. Finances Tile (S — 3 col)
  let financesBody = '';
  if (isCareer) {
    const fin = ensureClubFinances();
    const wageBill = calcCurrentMonthlyWageBillJt(STATE.roster);
    const wagePct = clamp(Math.round((wageBill / Math.max(1, fin.wageBudgetMonthlyJt)) * 100), 0, 100);
    const wageOver = wageBill > fin.wageBudgetMonthlyJt;

    financesBody = `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main">${fmtJt(fin.transferBudgetJt)}</div>
        <div class="tile-kpi-sub">${L('Budget Transfer', 'Transfer')}</div>
      </div>
      <div class="tile-bar-block">
        <div class="kv-row">
          <span class="kv-lbl">${L('Gaji / Batas', 'Wages / Cap')}</span>
          <span class="kv-val ${wageOver ? 'txt-loss' : ''}">${fmtJt(wageBill)} / ${fmtJt(fin.wageBudgetMonthlyJt)}</span>
        </div>
        ${statBar(wagePct, wageOver ? 'loss' : 'accent', L('Pemakaian anggaran gaji', 'Wage budget usage'))}
        ${wageOver ? `<p class="wage-alert">${icon('alert', 14)} ${L(`Lewat batas ${fmtJt(wageBill - fin.wageBudgetMonthlyJt)}`, `${fmtJt(wageBill - fin.wageBudgetMonthlyJt)} over the cap`)}</p>` : ''}
      </div>
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-lbl">${L('Kas Klub', 'Cash Balance')}</span>
          <span class="kv-val ${fin.balanceJt >= 0 ? 'txt-win' : 'txt-loss'}">${fmtJt(fin.balanceJt)}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Promosi MDL', 'MDL Call-Ups')}</span>
          <span class="kv-val">${fin.academyCallUpsUsed}/2</span>
        </div>
      </div>
    `;
  } else {
    financesBody = renderTileEmpty(L('Tersedia di Career Mode S18+.', 'Available in S18+ Career Mode.'));
  }

  const financesTile = renderTile({
    title: L('Keuangan', 'Finances'),
    iconName: 'wallet',
    size: 's',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="FINANCES">${L('Detail', 'View')} ${icon('chevronRight', 13)}</button>`,
    body: financesBody
  });

  // 6. Board Tile (S — 3 col)
  let boardBody = '';
  if (isCareer) {
    const board = ensureBoardState();
    const mainObj = board.objectives.find((o) => o.mandatory) || board.objectives[0];
    const confTone = board.confidence >= 60 ? 'win' : board.confidence <= 30 ? 'loss' : 'warn';

    boardBody = `
      <div class="tile-kpi-row">
        <div class="tile-kpi-main">${board.confidence}<span class="tile-kpi-sub">/100</span></div>
        <div class="tile-kpi-sub">${L('Kepercayaan', 'Confidence')}</div>
      </div>
      <div class="tile-bar-block">
        ${statBar(board.confidence, confTone, L('Kepercayaan Board', 'Board Confidence'))}
      </div>
      <div class="board-obj-text">
        ${mainObj ? L(mainObj.labelId, mainObj.labelEn) : L('Jaga performa kompetitif di MPL ID.', 'Maintain competitive MPL ID performance.')}
      </div>
      <div class="tile-divider"></div>
      <div class="kv-row">
        <span class="kv-lbl">${L('Rekor Derby', 'Derby Record')}</span>
        <span class="kv-val">${board.derbyWins}W–${board.derbyLosses}L</span>
      </div>
    `;
  } else {
    boardBody = renderTileEmpty(L('Tersedia di Career Mode S18+.', 'Available in S18+ Career Mode.'));
  }

  const boardTile = renderTile({
    title: 'Board',
    iconName: 'building',
    size: 's',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="BOARD">${L('Detail', 'View')} ${icon('chevronRight', 13)}</button>`,
    body: boardBody
  });

  // 7. Squad Status Tile (M — 5 col)
  const squadRowsHtml = STATE.roster
    .map((p, i) => {
      if (!p) return '';
      initPlayerDyn(p);
      const stam = p.stamina ?? 92;
      const mb = moraleBadge(p.morale ?? 74);
      const isSub = i >= 5;
      const flagTxt = (p.burnoutDays ?? 0) > 0 ? `Burnout ${p.burnoutDays}d` : futureLevel(p) !== 'CALM' ? levelLabel(futureLevel(p)) : p.unhappy ? L('Resah', 'Unhappy') : '';

      return `
        <div class="squad-mini-row">
          <div>${roleTag(isSub ? 'SUB' : ROLES[i], isSub)}</div>
          <div class="squad-mini-player">
            ${playerPhoto(p.baseName)}<button type="button" class="link-btn squad-mini-name" data-action="dash-open-player" data-slot="${i}">${p.baseName}</button>
            ${flagTxt ? `<span class="squad-mini-flag">${flagTxt}</span>` : ''}
          </div>
          <div class="squad-mini-ovr">${ratingValue(p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating)}${conditionDelta(p)}</div>
          <div class="squad-mini-stam">
            <span class="squad-mini-stam-lbl">${stam}%</span>
            ${statBar(stam, 'auto', `Stamina ${p.baseName}`)}
          </div>
          <div class="squad-mini-morale ${moraleTextClass(mb.cls)}">${mb.txt}</div>
          <div>
            ${
              !isSub
                ? `<button type="button" class="btn-icon squad-mini-swap" data-action="dash-swap-starter" data-slot="${i}" title="${L('Tukar dengan cadangan', 'Swap with sub')}" aria-label="${L('Tukar', 'Swap')} ${p.baseName}">${icon('swap', 12)}</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  const squadTile = renderTile({
    title: L('Kondisi Skuad', 'Squad Status'),
    iconName: 'users',
    size: 'm5',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="SQUAD">${L('Kelola', 'Manage')} ${icon('chevronRight', 13)}</button>`,
    body: squadRowsHtml
      ? `<div class="squad-mini-list">${squadRowsHtml}</div>`
      : renderTileEmpty(L('Skuad belum terisi.', 'No active squad members.'))
  });

  // 8. Gameplan & Familiarity Tile (M — 4 col)
  const gameplanTile = renderTile({
    title: L('Rencana dan pemahaman tim', 'Gameplan & Familiarity'),
    iconName: 'target',
    size: 'm',
    action: `<button type="button" class="tile-link-btn" data-action="nav-tab" data-tab="TACTICS">${L('Ubah', 'Edit')} ${icon('chevronRight', 13)}</button>`,
    body: `
      <div class="nm-tags mb-10">
        <span class="tag cyan">${t('styles')[STATE.stance].name}</span>
        <span class="tag gold">${L('Fokus', 'Focus')}: ${STATE.focusRole}</span>
      </div>
      <div class="kv-grid-2">
        <div class="kv-row">
          <span class="kv-lbl">Early</span>
          <span class="kv-val">${stripEmoji(optLabel('early', STATE.plan.early))}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">Mid</span>
          <span class="kv-val">${stripEmoji(optLabel('mid', STATE.plan.mid))}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">Late</span>
          <span class="kv-val">${stripEmoji(optLabel('late', STATE.plan.late))}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">Lord</span>
          <span class="kv-val">${stripEmoji(optLabel('lord', STATE.plan.lord))}</span>
        </div>
      </div>
      <div class="tile-divider"></div>
      <div class="fam-list">
        <div class="fam-row">
          <span class="fam-lbl">${L('Fase awal', 'Early Fam')}</span>
          ${statBar(STATE.fam.early, 'info', 'Early familiarity')}
          <span class="fam-pct">${STATE.fam.early}%</span>
        </div>
        <div class="fam-row">
          <span class="fam-lbl">${L('Fase tengah', 'Mid Fam')}</span>
          ${statBar(STATE.fam.mid, 'accent', 'Mid familiarity')}
          <span class="fam-pct">${STATE.fam.mid}%</span>
        </div>
        <div class="fam-row">
          <span class="fam-lbl">${L('Fase akhir', 'Late Fam')}</span>
          ${statBar(STATE.fam.late, 'spec', 'Late familiarity')}
          <span class="fam-pct">${STATE.fam.late}%</span>
        </div>
        <div class="fam-row">
          <span class="fam-lbl">Turtle / Lord</span>
          ${statBar(STATE.fam.obj, 'warn', 'Objective familiarity')}
          <span class="fam-pct">${STATE.fam.obj}%</span>
        </div>
      </div>
    `
  });

  // 9. Meta Patch Tile (S — 3 col) — simple muted lists, zero pills
  const patch = ensureSeasonalPatch();
  const buffs = patch.buffedIds.map((id) => getHeroById(id)?.name || id).join(', ');
  const nerfs = patch.nerfedIds.map((id) => getHeroById(id)?.name || id).join(', ');

  const metaPatchTile = renderTile({
    title: `Meta Patch · ${patch.version}`,
    iconName: 'flask',
    size: 's',
    body: `
      <div class="patch-name">${L(patch.titleId, patch.titleEn)}</div>
      <div class="patch-summary">${L(patch.summaryId, patch.summaryEn)}</div>
      <div class="patch-list-block">
        <div class="patch-list-lbl txt-win">Buff</div>
        <div class="patch-list-items">${buffs || '–'}</div>
      </div>
      <div class="patch-list-block">
        <div class="patch-list-lbl txt-loss">Nerf</div>
        <div class="patch-list-items">${nerfs || '–'}</div>
      </div>
    `
  });

  // 10. Manager Feed Tile (Full — 12 col, preserves activity feed without losing info)
  const feedTile = renderTile({
    title: L('Aktivitas Manajer', 'Manager Feed'),
    iconName: 'fileText',
    size: 'full',
    body:
      STATE.logs.length > 0
        ? `
        <div class="tile-feed-list">
          ${STATE.logs
            .slice(0, 15)
            .map((l) => `<div class="log-entry ${l.type}">${stripEmoji(logText(l))}</div>`)
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Belum ada catatan aktivitas.', 'No recent activity logged.'))
  });

  return `
    <div class="tile-grid">
      ${renderPreSeasonCupTile()}
      ${betweenSeasons() && STATE.offSeason ? renderWindowTile('l') : `${renderWindowTile('full')}${nextMatchTile}`}
      ${standingsTile}
      ${formTile}
      ${inboxTile}
      ${financesTile}
      ${boardTile}
      ${squadTile}
      ${gameplanTile}
      ${metaPatchTile}
      ${feedTile}
    </div>
  `;
}

export function renderSeason(): string {
  const standings = getSortedStandings();
  const uStats = calcUserTeamStats();
  const teamMap = Object.fromEntries(STATE.teams.map((x) => [x.id, x]));
  const userRank = standings.findIndex((x) => x.isUser) + 1;
  const transferAvailable = STATE.config.gameType !== 'CAREER_S18' && !STATE.transferUsed && STATE.calDay >= 35;

  if (STATE.hubTab === 'OVERVIEW') {
    return renderFMShell(renderOverviewDashboard(standings, uStats, userRank, transferAvailable));
  }

  const content = `
    ${STATE.hubTab === 'CLUB_INFO' ? renderClubInfoView() : ''}
    ${STATE.hubTab === 'INBOX' ? renderInboxTab() : ''}
    ${STATE.hubTab === 'CALENDAR' ? renderCalendarTab() : ''}
    ${
      STATE.hubTab === 'TACTICS'
        ? `<div class="tile-grid">${renderTile({
            title: L('Rencana main', 'Master Gameplan (Early → Late + Turtle & Lord)'),
            iconName: 'map',
            size: 'full',
            body: renderGameplanEditor(false)
          })}${renderTile({
            title: L('Instruksi Pemain & Lawan', 'Player & Opposition Instructions'),
            iconName: 'users',
            size: 'full',
            body: renderInstructionsEditor()
          })}</div>`
        : ''
    }
    ${STATE.hubTab === 'KNOCKOUT' ? renderKnockoutTab() : ''}
    ${STATE.hubTab === 'SQUAD' ? renderSquadTab() : ''}
    ${STATE.hubTab === 'CHAT' ? renderChatTab() : ''}
    ${STATE.hubTab === 'COACHES' ? renderCoachesTab() : ''}
    ${STATE.hubTab === 'SCOUTING' ? `${!registrationOpen() && !STATE.offSeason ? `<div class="match-callout callout-warn mb-10"><span class="txt-bold">${icon('lock', 13)} ${L('Bursa transfer ditutup.', 'The transfer window is closed.')}</span> <span class="txt-sec">${L('Transfer dan peminjaman dibuka lagi setelah musim berakhir. Kamu tetap bisa memantau pemain atau mempromosikan pemain akademi (maksimal 2 per musim).', 'Transfers and loans reopen after the season. You can still scout players or call up from the academy (max 2 per season).')}</span></div>` : ''}${renderScoutingTab()}` : ''}
    ${STATE.hubTab === 'FINANCES' ? renderFinancesTab() : ''}
    ${STATE.hubTab === 'STAFF' ? renderStaffTab() : ''}
    ${STATE.hubTab === 'ANALYSIS' ? renderAnalysisTab() : ''}
    ${STATE.hubTab === 'MEDIA' ? renderMediaTab() : ''}
    ${STATE.hubTab === 'BOARD' ? renderBoardTab() : ''}
    ${STATE.hubTab === 'SAVES' ? renderSavesTab() : ''}
    ${
      STATE.hubTab === 'LEAGUE'
        ? (() => {
            interface StandingRow {
              team: Team;
              rank: number;
              diff: number;
            }
            const standingRows: StandingRow[] = standings.map((tm, idx) => ({
              team: tm,
              rank: idx + 1,
              diff: tm.gameW - tm.gameL
            }));
            const standingsCols: DataTableColumn<StandingRow>[] = [
              {
                key: 'rank',
                label: '#',
                numeric: true,
                sortable: true,
                defaultSortDir: 'asc',
                sortValue: (r) => r.rank,
                render: (r) => `${r.rank}`
              },
              {
                key: 'team',
                label: L('Tim', 'Team'),
                sortable: true,
                defaultSortDir: 'asc',
                sortValue: (r) => r.team.name,
                render: (r) =>
                  `<span class="team-cell">${clubEmblem(r.team.id, 20)}<button type="button" class="link-btn" data-action="dash-open-club" data-club="${r.team.isUser ? 'USER' : r.team.id}">${r.team.name.replace(' (S18)', '')}</button></span>`
              },
              {
                key: 'wins',
                label: 'W',
                numeric: true,
                sortable: true,
                sortValue: (r) => r.team.wins,
                render: (r) => `<span class="txt-bold">${r.team.wins}</span>`
              },
              {
                key: 'losses',
                label: 'L',
                numeric: true,
                sortable: true,
                defaultSortDir: 'asc',
                sortValue: (r) => r.team.losses,
                render: (r) => `${r.team.losses}`
              },
              {
                key: 'diff',
                label: 'Diff',
                numeric: true,
                sortable: true,
                sortValue: (r) => r.diff,
                render: (r) =>
                  `<span class="${r.diff > 0 ? 'txt-win' : r.diff < 0 ? 'txt-loss' : 'txt-muted'}">${r.diff >= 0 ? `+${r.diff}` : r.diff}</span>`
              },
              {
                key: 'streak',
                label: 'Streak',
                numeric: true,
                sortable: true,
                sortValue: (r) => r.team.streak,
                render: (r) =>
                  r.team.streak > 1
                    ? `<span class="txt-win txt-bold">W${r.team.streak}</span>`
                    : '<span class="txt-muted">–</span>'
              }
            ];

            const isRankSort = tableSorts.league_standings?.key === 'rank' && tableSorts.league_standings?.dir === 'asc';
            const activeLeagueTab: LeagueMainSubTab =
              STATE.leagueSubTab === 'MDL' ? 'MDL' : leagueMainTab === 'SCHEDULE' ? 'SCHEDULE' : 'MPL';
            const leagueSubTabs = renderSubTabs({
              groupId: 'league',
              activeId: activeLeagueTab,
              ariaLabel: L('Kompetisi', 'Competitions'),
              tabs: [
                { id: 'MPL', label: `MPL ID S${STATE.seasonNum}`, iconName: 'trophy' },
                { id: 'SCHEDULE', label: L('Jadwal', 'Schedule'), iconName: 'calendar' },
                { id: 'MDL', label: 'MDL Indonesia', count: 16, iconName: 'graduationCap' }
              ]
            });

            return `
              ${leagueSubTabs}
              ${
                activeLeagueTab === 'MDL'
                  ? renderMdlCompetitionView()
                  : activeLeagueTab === 'SCHEDULE'
                    ? `<div class="tile-grid">${renderMplScheduleView(teamMap)}</div>`
                    : `
                <div class="grid-2">
                  ${renderTile({
                    title: t('standings'),
                    iconName: 'barChart',
                    size: 'full',
                    body: renderDataTable<StandingRow>({
                      tableId: 'league_standings',
                      columns: standingsCols,
                      rows: standingRows,
                      rowKey: (r) => r.team.id,
                      sort: tableSorts.league_standings,
                      rowClass: (r) =>
                        [r.team.isUser ? 'user-row' : '', isRankSort && r.rank === 6 ? 'playoff-cut' : '']
                          .filter(Boolean)
                          .join(' '),
                      ariaLabel: L('Klasemen MPL ID', 'MPL ID Standings')
                    })
                  })}
                  ${renderTile({
                    title: L('Aktivitas Manajer', 'Manager Feed'),
                    iconName: 'activity',
                    size: 'full',
                    body:
                      STATE.logs.length > 0
                        ? `<div class="tile-feed-list tile-feed-tall">${STATE.logs.map((l) => `<div class="log-entry ${l.type}">${stripEmoji(logText(l))}</div>`).join('')}</div>`
                        : renderTileEmpty(L('Belum ada catatan aktivitas.', 'No activity yet.'))
                  })}
                </div>
              `
              }
            `;
          })()
        : ''
    }
  `;
  return renderFMShell(content);
}
