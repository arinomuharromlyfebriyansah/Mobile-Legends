import type { CareerData } from '../types';

export function getCareer(): CareerData {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('mpl16_career') : null;
  if (raw) {
    try {
      return JSON.parse(raw) as CareerData;
    } catch {
      // ignore corrupted storage
    }
  }
  return { elo: 1000, seasons: 0, perfects: 0, domesticTitles: 0, worldTitles: 0, records: [] };
}

export function saveCareer(c: CareerData): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('mpl16_career', JSON.stringify(c));
  }
  updateEloBadge();
}

export function getTierName(elo: number): string {
  if (elo >= 1600) return 'GOAT';
  if (elo >= 1450) return 'Mythic';
  if (elo >= 1320) return 'Legend';
  if (elo >= 1200) return 'Master';
  if (elo >= 1100) return 'Pro';
  if (elo >= 1030) return 'Contender';
  return 'Rookie';
}

export function updateEloBadge(): void {
  const badge = typeof document !== 'undefined' ? document.getElementById('eloBadge') : null;
  if (!badge) return;
  const c = getCareer();
  badge.textContent = `${getTierName(c.elo)} • ${c.elo} Elo`;
}

const SIDEBAR_COLLAPSED_KEY = 'mpl_ui_sidebar_collapsed';

export function getSidebarCollapsed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSidebarCollapsed(collapsed: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // ignore storage quota / private mode errors
  }
}
