import { listDue } from '../engine/mplList';
import type { HubTab } from '../types';
import { emptyLanes } from '../engine/lineup';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getSidebarCollapsed, setSidebarCollapsed } from '../core/storage';
import { getS18ClubProfile } from '../data/clubs';
import { ensureBoardState } from '../engine/boardEngine';
import { todayUserMatch } from '../engine/seasonFlow';
import { navigateToHubTab, openClubInfo } from '../engine/clubInfoEngine';
import { ensureClubFinances, fmtJt } from '../engine/financeEngine';
import { getUnreadInboxCount } from '../engine/lockerRoom';
import { calcUserTeamStats } from '../engine/team';
import { clubColor, clubEmblem } from './components/emblem';
import { onGlobalKeydown, registerActions } from './events';
import { icon, type IconName } from './icons';

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3 && /^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16)
    ];
  }
  if (clean.length === 6 && /^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }
  return null;
}

function srgbChannelToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/**
 * Sets --accent-club, --accent-club-soft, and a WCAG luminance-based --accent-on
 * on :root so primary buttons and active markers stay AA-readable for every club.
 */
/** Black or white ink, whichever reads better on the color. */
function inkFor([r, g, b]: [number, number, number]): string {
  const lum = 0.2126 * srgbChannelToLinear(r) + 0.7152 * srgbChannelToLinear(g) + 0.0722 * srgbChannelToLinear(b);
  return (lum + 0.05) / 0.0518 > 1.05 / (lum + 0.05) ? 'var(--ink-dark)' : 'var(--ink-light)';
}

export function applyClubAccent(color: string): void {
  if (typeof document === 'undefined' || !document.documentElement?.style) return;
  setAccent(document.documentElement.style, color);
}

export function setAccent(rootStyle: CSSStyleDeclaration, color: string): void {
  const rgb = parseHexRgb(color);
  if (!rgb) return;
  const [r, g, b] = rgb;
  const onToken = inkFor(rgb);

  rootStyle.setProperty('--accent-club', color);
  rootStyle.setProperty('--accent-club-soft', `rgba(${r}, ${g}, ${b}, 0.14)`);
  rootStyle.setProperty('--accent-on', onToken);
}

/** Opponent color for match screens, exposed as --accent-opp / --accent-opp-on. */
function applyOpponentAccent(): void {
  const rootStyle = document.documentElement.style;
  const color = STATE.match ? clubColor(STATE.match.opp.id) : null;
  const rgb = color ? parseHexRgb(color) : null;
  if (!color || !rgb) {
    rootStyle.removeProperty('--accent-opp');
    rootStyle.removeProperty('--accent-opp-on');
    return;
  }
  rootStyle.setProperty('--accent-opp', color);
  rootStyle.setProperty('--accent-opp-on', inkFor(rgb));
}

export function applyClubThemeAccent(): void {
  if (typeof document === 'undefined' || !document.documentElement?.style) return;
  const club = getS18ClubProfile(STATE.config.franchiseId || 'EVOS');
  applyClubAccent(club.color);
  applyOpponentAccent();

  const hasSidebar = STATE.screen === 'SEASON';
  document.body?.classList?.toggle?.('has-fm-sidebar', hasSidebar);
  document.body?.classList?.toggle?.('sidebar-collapsed', hasSidebar && getSidebarCollapsed());
}

let mobileMoreOpen = false;
let sidebarBindingsReady = false;

export function closeMobileMoreDrawer(): void {
  mobileMoreOpen = false;
  if (typeof document === 'undefined') return;
  document.getElementById('mobileMoreDrawer')?.classList.remove('open');
  document.getElementById('mobileMoreBackdrop')?.classList.remove('open');
  document.getElementById('mobileMoreBtn')?.setAttribute('aria-expanded', 'false');
}

export function toggleMobileMoreDrawer(): void {
  mobileMoreOpen = !mobileMoreOpen;
  if (typeof document === 'undefined') return;
  document.getElementById('mobileMoreDrawer')?.classList.toggle('open', mobileMoreOpen);
  document.getElementById('mobileMoreBackdrop')?.classList.toggle('open', mobileMoreOpen);
  document.getElementById('mobileMoreBtn')?.setAttribute('aria-expanded', mobileMoreOpen ? 'true' : 'false');
}

export function toggleSidebarCollapse(): void {
  const next = !getSidebarCollapsed();
  setSidebarCollapsed(next);
  if (typeof document !== 'undefined') {
    document.body?.classList?.toggle?.('sidebar-collapsed', next);
    const btn = document.getElementById('sidebarCollapseBtn');
    if (btn) {
      btn.setAttribute('aria-expanded', next ? 'false' : 'true');
      btn.setAttribute('title', next ? L('Perluas sidebar', 'Expand sidebar') : L('Ciutkan sidebar', 'Collapse sidebar'));
      btn.setAttribute('aria-label', next ? L('Perluas sidebar', 'Expand sidebar') : L('Ciutkan sidebar', 'Collapse sidebar'));
    }
  }
}

export function initSidebarBindings(): void {
  if (sidebarBindingsReady) return;
  sidebarBindingsReady = true;

  registerActions({
    'nav-tab': (el) => {
      const tab = el.dataset.tab as HubTab | undefined;
      if (!tab) return;
      closeMobileMoreDrawer();
      if (tab === 'CLUB_INFO') openClubInfo('USER');
      else navigateToHubTab(tab);
    },
    'open-club-info': (el) => {
      const clubId = el.dataset.club || 'USER';
      closeMobileMoreDrawer();
      openClubInfo(clubId);
    },
    'toggle-sidebar': () => {
      toggleSidebarCollapse();
    },
    'toggle-mobile-more': () => {
      toggleMobileMoreDrawer();
    },
    'close-mobile-more': () => {
      closeMobileMoreDrawer();
    }
  });

  onGlobalKeydown((event) => {
    if (event.key === 'Escape' && mobileMoreOpen) {
      event.preventDefault();
      closeMobileMoreDrawer();
      return true;
    }
  });
}

interface NavItem {
  id: HubTab;
  ic: IconName;
  idLbl: string;
  enLbl: string;
  count?: string;
  urgentDot?: boolean;
  liveDot?: boolean;
}

interface NavGroup {
  labelId: string;
  labelEn: string;
  items: NavItem[];
}

const MOBILE_PRIMARY_TABS: HubTab[] = ['OVERVIEW', 'SQUAD', 'INBOX', 'LEAGUE'];

export function renderFMShell(mainContent: string): string {
  const club = getS18ClubProfile(STATE.config.franchiseId);
  const uTeam = STATE.teams.find((x) => x.isUser);
  const uStats = calcUserTeamStats();
  const todayMatch = STATE.screen === 'SEASON' ? todayUserMatch() : null;
  const unreadInbox = getUnreadInboxCount();
  const hasUrgent = (STATE.inbox || []).some((m) => !m.read && m.urgent);
  const isCareer = STATE.config.gameType === 'CAREER_S18';
  const fin = isCareer ? ensureClubFinances() : null;
  const board = isCareer ? ensureBoardState() : null;
  const collapsed = getSidebarCollapsed();
  const recordStr = uTeam ? `${uTeam.wins}W–${uTeam.losses}L` : '0W–0L';

  // Reset mobile drawer state on fresh render
  mobileMoreOpen = false;

  const groups: NavGroup[] = [
    {
      labelId: 'Klub',
      labelEn: 'Club',
      items: [
        { id: 'OVERVIEW', ic: 'dashboard', idLbl: 'Dashboard', enLbl: 'Dashboard', liveDot: Boolean(todayMatch) },
        { id: 'CLUB_INFO', ic: 'shield', idLbl: 'Info Klub', enLbl: 'Club Info' },
        { id: 'INBOX', ic: 'inbox', idLbl: 'Inbox', enLbl: 'Inbox', count: unreadInbox > 0 ? `${unreadInbox}` : undefined, urgentDot: hasUrgent },
        { id: 'SQUAD', ic: 'users', idLbl: 'Skuad', enLbl: 'Squad' },
        { id: 'CHAT', ic: 'message', idLbl: 'Obrolan Pemain', enLbl: 'Player Chat' },
        { id: 'TACTICS', ic: 'map', idLbl: 'Taktik', enLbl: 'Tactics', urgentDot: emptyLanes().length > 0 },
        { id: 'REGISTER', ic: 'fileText', idLbl: 'Roster MPL', enLbl: 'MPL Roster', urgentDot: listDue() },
        { id: 'STAFF', ic: 'graduationCap', idLbl: 'Staf & Fasilitas', enLbl: 'Staff & Facilities' },
        { id: 'MEDIA', ic: 'megaphone', idLbl: 'Media & Fans', enLbl: 'Media & Fans', urgentDot: Boolean(STATE.media?.press && !STATE.media.press.done) }
      ]
    },
    {
      labelId: 'Kompetisi',
      labelEn: 'Competition',
      items: [
        { id: 'CALENDAR', ic: 'calendar', idLbl: 'Kalender', enLbl: 'Calendar' },
        { id: 'LEAGUE', ic: 'trophy', idLbl: 'Kompetisi', enLbl: 'Competitions' },
        { id: 'KNOCKOUT', ic: 'swords', idLbl: 'Playoff & Internasional', enLbl: 'Playoffs & International', liveDot: Boolean(todayMatch?.knockout) },
        { id: 'ANALYSIS', ic: 'activity', idLbl: 'Analisis Tim', enLbl: 'Team Analysis' },
        { id: 'COACHES', ic: 'briefcase', idLbl: 'Bursa Pelatih', enLbl: 'Coach Carousel' }
      ]
    },
    {
      labelId: 'Operasional',
      labelEn: 'Operations',
      items: [
        { id: 'SCOUTING', ic: 'search', idLbl: 'Scouting', enLbl: 'Scouting', count: STATE.worldPlayers.length ? `${STATE.worldPlayers.length}` : undefined },
        { id: 'FINANCES', ic: 'wallet', idLbl: 'Keuangan', enLbl: 'Finances', count: fin ? fmtJt(fin.transferBudgetJt) : undefined },
        { id: 'BOARD', ic: 'building', idLbl: 'Board', enLbl: 'Board', count: board ? `${board.confidence}%` : undefined }
      ]
    },
    {
      labelId: 'Sistem',
      labelEn: 'System',
      items: [
        { id: 'SAVES', ic: 'save', idLbl: 'Save / Load', enLbl: 'Save / Load' }
      ]
    }
  ];

  const isMoreActive = !MOBILE_PRIMARY_TABS.includes(STATE.hubTab);
  const mobileMoreGroups = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) => !MOBILE_PRIMARY_TABS.includes(it.id))
    }))
    .filter((g) => g.items.length > 0);

  return `
    <aside class="fm-sidebar" aria-label="${L('Navigasi Klub', 'Club Navigation')}">
      <button
        type="button"
        class="fm-club-header"
        title="${STATE.config.teamName} · ${recordStr} · Power ${Math.round(uStats.total)}${STATE.managerProfile && STATE.coach ? ` · ${STATE.coach.name}` : ''}"
        aria-label="${L('Buka Info Klub', 'Open Club Info')}: ${STATE.config.teamName}"
        data-action="open-club-info"
        data-club="USER"
      >
        ${clubEmblem('USER', 28)}
        <div class="fm-club-info">
          <div class="fm-club-name">${STATE.config.teamName}</div>
          <div class="fm-club-sub num">
            <span>${recordStr}</span>
            <span class="fm-club-dot" aria-hidden="true"></span>
            <span>Power ${Math.round(uStats.total)}</span>
          </div>
        </div>
      </button>

      <nav class="fm-nav" aria-label="${L('Menu Utama Klub', 'Club Main Menu')}">
        ${groups
          .map(
            (g) => `
          <div class="fm-nav-group">
            <div class="fm-nav-group-lbl">${L(g.labelId, g.labelEn)}</div>
            ${g.items
              .map((item) => {
                const active = STATE.screen === 'SEASON' && STATE.hubTab === item.id;
                const lbl = L(item.idLbl, item.enLbl);
                return `
                  <button
                    type="button"
                    class="fm-nav-btn ${active ? 'active' : ''}"
                    title="${lbl}"
                    aria-current="${active ? 'page' : 'false'}"
                    data-action="nav-tab"
                    data-tab="${item.id}"
                  >
                    <span class="fm-nav-btn-left">
                      <span class="fm-nav-icon-wrap">
                        ${icon(item.ic, 16)}
                        ${item.urgentDot ? '<span class="urgent-dot fm-nav-dot" aria-hidden="true"></span>' : ''}
                        ${item.liveDot ? '<span class="live-dot fm-nav-dot" aria-hidden="true"></span>' : ''}
                      </span>
                      <span class="fm-nav-label">${lbl}</span>
                    </span>
                    <span class="fm-nav-right">
                      ${item.urgentDot ? '<span class="urgent-dot" aria-hidden="true"></span>' : ''}
                      ${item.liveDot ? '<span class="live-dot" aria-hidden="true"></span>' : ''}
                      ${item.count ? `<span class="fm-nav-count num">${item.count}</span>` : ''}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
          )
          .join('')}
      </nav>

      <div class="fm-sidebar-footer">
        <button
          type="button"
          id="sidebarCollapseBtn"
          class="fm-collapse-btn"
          title="${collapsed ? L('Perluas sidebar', 'Expand sidebar') : L('Ciutkan sidebar', 'Collapse sidebar')}"
          aria-label="${collapsed ? L('Perluas sidebar', 'Expand sidebar') : L('Ciutkan sidebar', 'Collapse sidebar')}"
          aria-expanded="${collapsed ? 'false' : 'true'}"
          data-action="toggle-sidebar"
        >
          <span class="fm-collapse-icon">${icon('chevronLeft', 15)}</span>
          <span class="fm-collapse-label">${L('Ciutkan', 'Collapse')}</span>
        </button>
      </div>
    </aside>

    <div class="fm-main">${mainContent}</div>

    <div id="mobileMoreBackdrop" class="mobile-more-backdrop" data-action="close-mobile-more"></div>
    <aside
      id="mobileMoreDrawer"
      class="mobile-more-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="${L('Navigasi Lainnya', 'More Navigation')}"
    >
      <div class="mobile-more-header">
        <div class="mobile-more-club">
          <div class="fm-club-name">${STATE.config.teamName}</div>
          <div class="fm-club-sub num">${recordStr} · Power ${Math.round(uStats.total)}</div>
        </div>
        <button
          type="button"
          class="btn-icon"
          aria-label="${L('Tutup menu', 'Close menu')}"
          data-action="close-mobile-more"
        >${icon('x', 16)}</button>
      </div>
      <div class="mobile-more-body">
        ${mobileMoreGroups
          .map(
            (g) => `
          <div class="fm-nav-group">
            <div class="fm-nav-group-lbl">${L(g.labelId, g.labelEn)}</div>
            ${g.items
              .map((item) => {
                const active = STATE.hubTab === item.id;
                const lbl = L(item.idLbl, item.enLbl);
                return `
                  <button
                    type="button"
                    class="fm-nav-btn ${active ? 'active' : ''}"
                    aria-current="${active ? 'page' : 'false'}"
                    data-action="nav-tab"
                    data-tab="${item.id}"
                  >
                    <span class="fm-nav-btn-left">
                      ${icon(item.ic, 16)}
                      <span class="fm-nav-label">${lbl}</span>
                    </span>
                    <span class="fm-nav-right">
                      ${item.count ? `<span class="fm-nav-count num">${item.count}</span>` : ''}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
          )
          .join('')}
      </div>
    </aside>

    <nav class="mobile-bottom-nav" aria-label="${L('Navigasi Bawah', 'Bottom Navigation')}">
      <button
        type="button"
        class="mobile-tab-btn ${STATE.hubTab === 'OVERVIEW' ? 'active' : ''}"
        aria-current="${STATE.hubTab === 'OVERVIEW' ? 'page' : 'false'}"
        data-action="nav-tab"
        data-tab="OVERVIEW"
      >
        <span class="mobile-tab-icon">
          ${icon('dashboard', 18)}
          ${todayMatch ? '<span class="live-dot mobile-tab-dot" aria-hidden="true"></span>' : ''}
        </span>
        <span>${L('Beranda', 'Dashboard')}</span>
      </button>

      <button
        type="button"
        class="mobile-tab-btn ${STATE.hubTab === 'SQUAD' ? 'active' : ''}"
        aria-current="${STATE.hubTab === 'SQUAD' ? 'page' : 'false'}"
        data-action="nav-tab"
        data-tab="SQUAD"
      >
        <span class="mobile-tab-icon">${icon('users', 18)}</span>
        <span>${L('Skuad', 'Squad')}</span>
      </button>

      <button
        type="button"
        class="mobile-tab-btn ${STATE.hubTab === 'INBOX' ? 'active' : ''}"
        aria-current="${STATE.hubTab === 'INBOX' ? 'page' : 'false'}"
        data-action="nav-tab"
        data-tab="INBOX"
      >
        <span class="mobile-tab-icon">
          ${icon('inbox', 18)}
          ${unreadInbox > 0 ? `<span class="mobile-tab-count num">${unreadInbox > 9 ? '9+' : unreadInbox}</span>` : ''}
          ${hasUrgent ? '<span class="urgent-dot mobile-tab-dot" aria-hidden="true"></span>' : ''}
        </span>
        <span>${L('Inbox', 'Inbox')}</span>
      </button>

      <button
        type="button"
        class="mobile-tab-btn ${STATE.hubTab === 'LEAGUE' ? 'active' : ''}"
        aria-current="${STATE.hubTab === 'LEAGUE' ? 'page' : 'false'}"
        data-action="nav-tab"
        data-tab="LEAGUE"
      >
        <span class="mobile-tab-icon">${icon('trophy', 18)}</span>
        <span>${L('Liga', 'Competitions')}</span>
      </button>

      <button
        type="button"
        id="mobileMoreBtn"
        class="mobile-tab-btn ${isMoreActive ? 'active' : ''}"
        aria-expanded="false"
        aria-controls="mobileMoreDrawer"
        data-action="toggle-mobile-more"
      >
        <span class="mobile-tab-icon">${icon('more', 18)}</span>
        <span>${L('Lainnya', 'More')}</span>
      </button>
    </nav>
  `;
}
