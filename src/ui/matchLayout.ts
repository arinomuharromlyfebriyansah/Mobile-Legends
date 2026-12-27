import type { ActiveMatchState } from '../types';
import { requestRender } from '../core/state';
import { renderSubTabs } from './components/tabs';
import { registerActions } from './events';

/**
 * Every step of a match (preparation, draft, game, break, result) fills exactly one screen on a computer:
 * a tile with both clubs on top, columns below, the way on at the bottom right. Phones show one column at a time.
 */

const shown: Record<string, string> = {};
const shownFor: Record<string, string> = {};

/** Forget the open part when another game or series starts. */
export function startPanes(group: string, key: string, first: string): void {
  if (shownFor[group] === key) return;
  shownFor[group] = key;
  shown[group] = first;
}

export const paneOf = (group: string): string => shown[group];
export const setPane = (group: string, id: string): void => void (shown[group] = id);
export const paneCls = (group: string, id: string): string => (shown[group] === id ? 'pm-shown' : '');

export function paneTabs(group: string, ariaLabel: string, tabs: { id: string; label: string; count?: string }[]): string {
  return renderSubTabs({ groupId: group, activeId: shown[group], action: 'mx-pane', ariaLabel, tabs });
}

/** Small switch in a tile header between parts that share one place on a computer. */
export function headSwitch(group: string, active: string, label: string, parts: [string, string][]): string {
  return `<div class="pm-segs mx-switch" role="group" data-tab-group="${group}" aria-label="${label}">${parts
    .map(([id, name]) => `<button type="button" class="btn-sm pm-seg ${active === id ? 'active' : ''}" data-action="mx-pane" data-tab-id="${id}" aria-pressed="${active === id}">${name}</button>`)
    .join('')}</div>`;
}

/** Club names without the season the league adds to them. */
export const clubName = (name: string): string => name.replace(/ \(S\d+\)$/, '');
export const seriesTitle = (m: ActiveMatchState): string => `${m.label.replace(/ \(Bo\d\)$/, '')} (Bo${m.bestOf})`;

let ready = false;
export function initMatchLayout(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'mx-pane': (el) => {
      const group = el.closest<HTMLElement>('[data-tab-group]')?.dataset.tabGroup;
      if (!group || !el.dataset.tabId) return;
      shown[group] = el.dataset.tabId;
      requestRender();
      document.querySelector<HTMLElement>(`[data-tab-group="${group}"] [data-tab-id="${el.dataset.tabId}"]`)?.focus({ preventScroll: true });
    }
  });
}
