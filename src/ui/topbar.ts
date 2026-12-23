import type { HubTab } from '../types';
import { getLang, L } from '../core/i18n';
import { STATE } from '../core/state';
import { fmtDay, getUserMatchOnDay, getWeekOfDay } from '../engine/calendar';
import { canNavBack, canNavForward, navBack, navForward, navigateToHubTab, openClubInfo } from '../engine/clubInfoEngine';
import { getUnreadInboxCount } from '../engine/lockerRoom';
import { calcRoleOvr } from '../engine/ovr';
import {
  finishOffSeasonAndStartSeason,
  openPreMatchForRegular
} from '../engine/season';
import { advanceOffSeasonDay } from '../engine/transferEngine';
import { onGlobalKeydown, onOutsideClick, registerActions } from './events';
import { getContinueTarget } from './continueFlow';
import { icon, type IconName } from './icons';
import { openDatabaseModal, openHallOfFame, openPlayerProfileModal, trapFocusInContainer } from './modals';

interface PaletteItem {
  id: string;
  group: 'TAB' | 'PLAYER' | 'ACTION';
  label: string;
  meta: string;
  ic: IconName;
  keywords: string;
  run: () => void;
}

const TAB_SEARCH_ITEMS: { tab: HubTab; ic: IconName; idLbl: string; enLbl: string; kw: string }[] = [
  { tab: 'OVERVIEW', ic: 'dashboard', idLbl: 'Dashboard', enLbl: 'Dashboard', kw: 'home overview beranda ringkasan' },
  { tab: 'CLUB_INFO', ic: 'shield', idLbl: 'Info Klub', enLbl: 'Club Info', kw: 'dossier club history rival profil' },
  { tab: 'INBOX', ic: 'inbox', idLbl: 'Kotak Masuk', enLbl: 'Inbox', kw: 'mail pesan berita locker room' },
  { tab: 'SQUAD', ic: 'users', idLbl: 'Skuad & Akademi MDL', enLbl: 'Squad & MDL Academy', kw: 'roster pemain lineup starter sub' },
  { tab: 'TACTICS', ic: 'map', idLbl: 'Taktik & Lord Dance', enLbl: 'Tactics & Lord Dance', kw: 'gameplan strategi stance lord' },
  { tab: 'CALENDAR', ic: 'calendar', idLbl: 'Kalender & Latihan', enLbl: 'Calendar & Training', kw: 'jadwal scrim schedule training' },
  { tab: 'LEAGUE', ic: 'trophy', idLbl: 'Kompetisi MPL & MDL', enLbl: 'Competitions MPL & MDL', kw: 'standings klasemen playoff bracket' },
  { tab: 'SCOUTING', ic: 'search', idLbl: 'Scouting & Bursa', enLbl: 'Scouting & Pool', kw: 'scout transfer market player pool' },
  { tab: 'MEDIA', ic: 'megaphone', idLbl: 'Media & Fans', enLbl: 'Media & Fans', kw: 'pers press konferensi fans berita headline' },
  { tab: 'ANALYSIS', ic: 'activity', idLbl: 'Analisis Tim', enLbl: 'Team Analysis', kw: 'analisis statistik faktor form insight report' },
  { tab: 'STAFF', ic: 'graduationCap', idLbl: 'Staf & Fasilitas', enLbl: 'Staff & Facilities', kw: 'staff coach analyst physio psychologist facility upgrade' },
  { tab: 'FINANCES', ic: 'wallet', idLbl: 'Keuangan & Kontrak', enLbl: 'Finances & Contracts', kw: 'budget gaji wage contract uang' },
  { tab: 'BOARD', ic: 'building', idLbl: 'Board & Karir', enLbl: 'Board & Career', kw: 'manajemen confidence target objektif' },
  { tab: 'SAVES', ic: 'save', idLbl: 'Save / Load', enLbl: 'Save / Load', kw: 'simpan muat export import json' }
];

let paletteOpen = false;
let paletteQuery = '';
let paletteIndex = 0;
let paletteReturnFocus: HTMLElement | null = null;
let paletteItemsCache: PaletteItem[] = [];

let overflowOpen = false;

let topbarActionsBound = false;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSeasonPhaseAndDate(): { phase: string; date: string } {
  const week = getWeekOfDay(STATE.calDay);
  const fullDay = fmtDay(STATE.calDay, true);
  if (week === 0) {
    const parts = fullDay.split('•');
    const dayName = parts[1]?.trim() || fullDay;
    return {
      phase: `S${STATE.seasonNum} · ${L('Pra-Musim', 'Pre-Season')}`,
      date: `${dayName} (${L(`Hari ${STATE.calDay + 1}`, `Day ${STATE.calDay + 1}`)})`
    };
  }
  return {
    phase: `S${STATE.seasonNum} · ${L('Musim Reguler', 'Regular Season')}`,
    date: fullDay
  };
}

function getScreenContextLabel(): string {
  switch (STATE.screen) {
    case 'SETUP':
      return L('Setup Karier Baru', 'New Career Setup');
    case 'MATCH':
      return STATE.match?.label || 'Matchday';
    case 'PLAYOFFS':
      return `MPL ID S${STATE.seasonNum} Playoffs`;
    case 'INTL':
      return STATE.intl?.eventName || 'International Stage';
    case 'OFFSEASON':
      return `Off-Season S${STATE.offSeason?.toSeason ?? STATE.seasonNum} · ${L('Hari', 'Day')} ${STATE.offSeason?.day ?? 1}/6`;
    case 'JOB_MARKET':
      return L('Bursa Lowongan Pelatih', 'Manager Job Market');
    case 'SUMMARY':
      return L('Laporan Akhir Musim', 'Season Summary');
    default:
      return L('Musim Berjalan', 'Active Season');
  }
}

export function closeOverflowMenu(): void {
  overflowOpen = false;
  if (typeof document === 'undefined') return;
  const menu = document.getElementById('topbarOverflowMenu');
  const trigger = document.getElementById('topbarOverflowBtn');
  if (menu) menu.classList.remove('open');
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

export function toggleOverflowMenu(): void {
  overflowOpen = !overflowOpen;
  if (typeof document === 'undefined') return;
  const menu = document.getElementById('topbarOverflowMenu');
  const trigger = document.getElementById('topbarOverflowBtn');
  if (menu) menu.classList.toggle('open', overflowOpen);
  if (trigger) trigger.setAttribute('aria-expanded', overflowOpen ? 'true' : 'false');
}

function buildPaletteItems(query: string): PaletteItem[] {
  const q = query.trim().toLowerCase();
  const items: PaletteItem[] = [];

  if (STATE.screen === 'SEASON' || STATE.teams.length > 0) {
    for (const t of TAB_SEARCH_ITEMS) {
      const label = L(t.idLbl, t.enLbl);
      const searchable = `${t.idLbl} ${t.enLbl} ${t.kw} ${t.tab}`.toLowerCase();
      if (!q || searchable.includes(q)) {
        items.push({
          id: `tab:${t.tab}`,
          group: 'TAB',
          label,
          meta: L('Tab Navigasi', 'Navigation'),
          ic: t.ic,
          keywords: searchable,
          run: () => {
            if (t.tab === 'CLUB_INFO') openClubInfo('USER');
            else navigateToHubTab(t.tab);
          }
        });
      }
    }

    const roster = STATE.roster || [];
    roster.forEach((p, idx) => {
      if (!p) return;
      const ovr = p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
      const slotLabel = idx < 5 ? p.role : `SUB · ${p.role}`;
      const searchable = `${p.baseName} ${p.fullName || ''} ${p.role} ${p.nationality || ''} ${slotLabel} ${(p.signatureHeroes || []).join(' ')}`.toLowerCase();
      if (!q || searchable.includes(q)) {
        items.push({
          id: `player:${idx}`,
          group: 'PLAYER',
          label: p.baseName,
          meta: `${slotLabel} · OVR ${ovr}`,
          ic: 'users',
          keywords: searchable,
          run: () => {
            openPlayerProfileModal(idx);
          }
        });
      }
    });
  }

  const quickActions: PaletteItem[] = [
    {
      id: 'act:db',
      group: 'ACTION',
      label: L('Database Pemain S1–S18', 'Player Database S1–S18'),
      meta: L('Sistem', 'System'),
      ic: 'database',
      keywords: 'database player sejarah history s1 s18',
      run: () => openDatabaseModal()
    },
    {
      id: 'act:hof',
      group: 'ACTION',
      label: 'Hall of Fame',
      meta: L('Sistem', 'System'),
      ic: 'trophy',
      keywords: 'hall of fame trophy juara record',
      run: () => openHallOfFame()
    }
  ];

  for (const act of quickActions) {
    if (!q || act.label.toLowerCase().includes(q) || act.keywords.includes(q)) {
      items.push(act);
    }
  }

  return items;
}

function renderPaletteResults(): void {
  const listEl = document.getElementById('paletteResults');
  if (!listEl) return;

  paletteItemsCache = buildPaletteItems(paletteQuery);
  if (paletteIndex >= paletteItemsCache.length) {
    paletteIndex = Math.max(0, paletteItemsCache.length - 1);
  }

  if (paletteItemsCache.length === 0) {
    listEl.innerHTML = `
      <div class="palette-empty">
        ${L('Tidak ada hasil untuk pencarian ini.', 'No matching tabs or players found.')}
      </div>
    `;
    return;
  }

  const groupLabels: Record<PaletteItem['group'], string> = {
    TAB: L('Navigasi', 'Navigation'),
    PLAYER: L('Skuad Klub', 'Club Squad'),
    ACTION: L('Aksi Cepat', 'Quick Actions')
  };

  let lastGroup: PaletteItem['group'] | null = null;
  const rows: string[] = [];

  paletteItemsCache.forEach((item, idx) => {
    if (item.group !== lastGroup) {
      rows.push(`<div class="palette-group-lbl">${groupLabels[item.group]}</div>`);
      lastGroup = item.group;
    }
    const isActive = idx === paletteIndex;
    rows.push(`
      <button
        type="button"
        class="palette-item ${isActive ? 'active' : ''}"
        role="option"
        aria-selected="${isActive ? 'true' : 'false'}"
        data-action="palette-select"
        data-index="${idx}"
      >
        <span class="palette-item-left">
          ${icon(item.ic, 15)}
          <span class="palette-item-label">${escapeHtml(item.label)}</span>
        </span>
        <span class="palette-item-meta num">${escapeHtml(item.meta)}</span>
      </button>
    `);
  });

  listEl.innerHTML = rows.join('');

  const activeBtn = listEl.querySelector<HTMLElement>('.palette-item.active');
  activeBtn?.scrollIntoView?.({ block: 'nearest' });
}

export function isCommandPaletteOpen(): boolean {
  return paletteOpen;
}

export function closeCommandPalette(restoreFocus = true): void {
  if (!paletteOpen) return;
  paletteOpen = false;
  paletteQuery = '';
  paletteIndex = 0;

  if (typeof document !== 'undefined') {
    const backdrop = document.getElementById('paletteBackdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '';
    }
  }

  if (restoreFocus && paletteReturnFocus && typeof paletteReturnFocus.focus === 'function') {
    paletteReturnFocus.focus();
  }
  paletteReturnFocus = null;
}

export function openCommandPalette(): void {
  if (typeof document === 'undefined') return;
  closeOverflowMenu();

  if (paletteOpen) {
    const input = document.getElementById('paletteInput') as HTMLInputElement | null;
    input?.focus();
    input?.select();
    return;
  }

  paletteReturnFocus = document.activeElement as HTMLElement | null;
  paletteOpen = true;
  paletteQuery = '';
  paletteIndex = 0;

  const backdrop = document.getElementById('paletteBackdrop');
  if (!backdrop) return;

  backdrop.innerHTML = `
    <div
      class="palette-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="${L('Pencarian Cepat', 'Command Palette')}"
    >
      <div class="palette-input-row">
        ${icon('search', 16)}
        <input
          type="text"
          id="paletteInput"
          class="palette-input"
          autocomplete="off"
          spellcheck="false"
          placeholder="${L('Cari tab navigasi atau pemain skuad...', 'Search navigation tabs or squad players...')}"
          aria-label="${L('Cari tab navigasi atau pemain skuad', 'Search navigation tabs or squad players')}"
        />
        <kbd class="topbar-kbd">ESC</kbd>
      </div>
      <div class="palette-results" id="paletteResults" role="listbox"></div>
      <div class="palette-footer">
        <span><kbd class="topbar-kbd">↑↓</kbd> ${L('Pilih', 'Navigate')}</span>
        <span><kbd class="topbar-kbd">Enter</kbd> ${L('Buka', 'Open')}</span>
        <span><kbd class="topbar-kbd">Esc</kbd> ${L('Tutup', 'Close')}</span>
      </div>
    </div>
  `;

  backdrop.classList.add('open');
  backdrop.setAttribute('aria-hidden', 'false');

  renderPaletteResults();

  const input = document.getElementById('paletteInput') as HTMLInputElement | null;
  if (input) {
    input.focus();
    input.addEventListener('input', () => {
      paletteQuery = input.value;
      paletteIndex = 0;
      renderPaletteResults();
    });
    input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (paletteItemsCache.length > 0) {
          paletteIndex = (paletteIndex + 1) % paletteItemsCache.length;
          renderPaletteResults();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (paletteItemsCache.length > 0) {
          paletteIndex = (paletteIndex - 1 + paletteItemsCache.length) % paletteItemsCache.length;
          renderPaletteResults();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executePaletteItem(paletteIndex);
      }
    });
  }
}

function executePaletteItem(index: number): void {
  const item = paletteItemsCache[index];
  if (!item) return;
  closeCommandPalette(false);
  item.run();
}

function renderContinueCta(): string {
  const target = getContinueTarget();
  const when = !target
    ? ''
    : target.days === 0
      ? L('ke Cup', 'to the Cup')
      : L(`${target.days} hari ke ${target.kind === 'CUP' ? 'Cup' : 'match'}`, `${target.days}d to ${target.kind === 'CUP' ? 'Cup' : 'match'}`);
  return `<button type="button" class="topbar-cta" data-action="topbar-continue">
           <span>${L('Lanjut', 'Continue')}</span>
           ${when ? `<span class="topbar-cta-when num">${when}</span>` : ''}
           ${icon('chevronRight', 15)}
         </button>`;
}

export function initTopBarBindings(deps: {
  toggleLang: () => void;
  confirmReset: () => void;
}): void {
  if (topbarActionsBound) return;
  topbarActionsBound = true;

  registerActions({
    'nav-back': () => {
      closeOverflowMenu();
      navBack();
    },
    'nav-forward': () => {
      closeOverflowMenu();
      navForward();
    },
    'open-palette': () => {
      openCommandPalette();
    },
    'palette-select': (el) => {
      const idx = Number(el.dataset.index);
      if (!Number.isNaN(idx)) executePaletteItem(idx);
    },
    'toggle-overflow': (_el, ev) => {
      ev.stopPropagation();
      toggleOverflowMenu();
    },
    'open-database': () => {
      closeOverflowMenu();
      openDatabaseModal();
    },
    'open-hof': () => {
      closeOverflowMenu();
      openHallOfFame();
    },
    'toggle-lang': () => {
      closeOverflowMenu();
      deps.toggleLang();
    },
    'main-menu': () => {
      closeOverflowMenu();
      deps.confirmReset();
    },
    'topbar-matchday': () => {
      closeOverflowMenu();
      const um = getUserMatchOnDay(STATE.calDay);
      if (um) openPreMatchForRegular(um);
    },
    'offseason-advance': () => {
      closeOverflowMenu();
      advanceOffSeasonDay();
    },
    'offseason-finish': () => {
      closeOverflowMenu();
      finishOffSeasonAndStartSeason();
    }
  });

  onOutsideClick((target) => {
    if (overflowOpen && !target?.closest?.('.topbar-overflow-wrap')) {
      closeOverflowMenu();
    }
    if (paletteOpen && target?.id === 'paletteBackdrop') {
      closeCommandPalette(true);
    }
  });

  onGlobalKeydown((event) => {
    const isCmdK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
    if (isCmdK) {
      event.preventDefault();
      if (paletteOpen) closeCommandPalette(true);
      else openCommandPalette();
      return true;
    }

    if (paletteOpen && event.key === 'Tab') {
      const dialog = document.querySelector<HTMLElement>('#paletteBackdrop .palette-dialog');
      return trapFocusInContainer(dialog, event);
    }

    if (event.key === 'Escape') {
      if (paletteOpen) {
        event.preventDefault();
        closeCommandPalette(true);
        return true;
      }
      if (overflowOpen) {
        event.preventDefault();
        closeOverflowMenu();
        return true;
      }
    }
  });
}

export function renderTopBar(): string {
  const isSeason = STATE.screen === 'SEASON';
  const lang = getLang().toUpperCase();
  const unreadInbox = isSeason ? getUnreadInboxCount() : 0;
  const hasUrgent = isSeason && (STATE.inbox || []).some((m) => !m.read && m.urgent);

  // Reset transient dropdown state when topbar re-renders
  overflowOpen = false;

  let leftHtml = '';
  let rightCta = '';

  if (isSeason) {
    const { phase, date } = getSeasonPhaseAndDate();
    const todayMatch = getUserMatchOnDay(STATE.calDay);
    const backOk = canNavBack();
    const fwdOk = canNavForward();

    leftHtml = `
      <div class="topbar-nav-history">
        <button
          type="button"
          class="btn-icon topbar-hist-btn"
          title="${L('Kembali', 'Back')}"
          aria-label="${L('Kembali', 'Back')}"
          data-action="nav-back"
          ${backOk ? '' : 'disabled'}
        >${icon('chevronLeft', 15)}</button>
        <button
          type="button"
          class="btn-icon topbar-hist-btn"
          title="${L('Maju', 'Forward')}"
          aria-label="${L('Maju', 'Forward')}"
          data-action="nav-forward"
          ${fwdOk ? '' : 'disabled'}
        >${icon('chevronRight', 15)}</button>
      </div>
      <span class="topbar-sep"></span>
      <div class="topbar-date-phase">
        <span class="topbar-phase">${phase}</span>
        <span class="topbar-date-dot" aria-hidden="true"></span>
        <span class="topbar-date num">${date}</span>
      </div>
    `;

    rightCta = todayMatch
      ? `<button type="button" class="topbar-cta matchday" data-action="topbar-matchday">
           ${icon('swords', 14)}
           <span>${L('Matchday', 'Matchday')}</span>
         </button>`
      : renderContinueCta();
  } else {
    leftHtml = `
      <div class="topbar-brand">
        <span class="topbar-brand-mark">MPL</span>
        <span class="topbar-brand-name">MPL ID Dynasty Manager</span>
      </div>
      <span class="topbar-sep"></span>
      <span class="topbar-phase">${getScreenContextLabel()}</span>
    `;

    if (STATE.screen === 'OFFSEASON' && STATE.offSeason) {
      rightCta =
        STATE.offSeason.day < STATE.offSeason.maxDays
          ? `<button type="button" class="topbar-cta" data-action="offseason-advance">
               <span>${L(`Hari ${STATE.offSeason.day + 1}/6`, `Day ${STATE.offSeason.day + 1}/6`)}</span>
               ${icon('chevronRight', 15)}
             </button>`
          : `<button type="button" class="topbar-cta" data-action="offseason-finish">
               <span>${L(`Mulai S${STATE.offSeason.toSeason}`, `Start S${STATE.offSeason.toSeason}`)}</span>
               ${icon('play', 14)}
             </button>`;
    }
  }

  return `
    <div class="topbar-left">${leftHtml}</div>

    <div class="topbar-center">
      <button
        type="button"
        class="topbar-search-btn"
        data-action="open-palette"
        aria-label="${L('Cari tab dan pemain (Ctrl+K)', 'Search tabs and players (Ctrl+K)')}"
      >
        ${icon('search', 14)}
        <span class="topbar-search-placeholder">${L('Cari tab & pemain...', 'Search tabs & players...')}</span>
        <kbd class="topbar-kbd">Ctrl K</kbd>
      </button>
    </div>

    <div class="topbar-right">
      ${
        isSeason
          ? `
        <button
          type="button"
          class="topbar-inbox-btn ${STATE.hubTab === 'INBOX' ? 'active' : ''}"
          title="${L('Kotak Masuk', 'Inbox')}"
          aria-label="${L(`Kotak Masuk (${unreadInbox} belum dibaca)`, `Inbox (${unreadInbox} unread)`)}"
          data-action="nav-tab"
          data-tab="INBOX"
        >
          ${icon('inbox', 16)}
          ${unreadInbox > 0 ? `<span class="topbar-inbox-count num">${unreadInbox}</span>` : ''}
          ${hasUrgent ? '<span class="urgent-dot" aria-hidden="true"></span>' : ''}
        </button>
      `
          : ''
      }

      <div class="topbar-overflow-wrap">
        <button
          type="button"
          id="topbarOverflowBtn"
          class="btn-icon"
          title="${L('Menu Lainnya', 'More Options')}"
          aria-label="${L('Menu Lainnya', 'More Options')}"
          aria-haspopup="menu"
          aria-expanded="false"
          aria-controls="topbarOverflowMenu"
          data-action="toggle-overflow"
        >${icon('more', 16)}</button>

        <div id="topbarOverflowMenu" class="topbar-overflow-menu" role="menu">
          <button type="button" class="overflow-item" role="menuitem" data-action="open-database">
            ${icon('database', 15)}
            <span>${L('Database Pemain', 'Player Database')}</span>
          </button>
          <button type="button" class="overflow-item" role="menuitem" data-action="open-hof">
            ${icon('trophy', 15)}
            <span>Hall of Fame</span>
          </button>
          <button type="button" class="overflow-item" role="menuitem" data-action="toggle-lang">
            ${icon('globe', 15)}
            <span>${L('Bahasa', 'Language')}</span>
            <span class="overflow-item-val">${lang}</span>
          </button>
          <div class="overflow-sep" role="separator"></div>
          <button type="button" class="overflow-item" role="menuitem" data-action="main-menu">
            ${icon('home', 15)}
            <span>${L('Menu Utama', 'Main Menu')}</span>
          </button>
        </div>
      </div>

      ${rightCta}
    </div>
  `;
}
