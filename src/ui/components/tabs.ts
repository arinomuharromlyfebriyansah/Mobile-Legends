import { onGlobalKeydown } from '../events';
import { icon, type IconName } from '../icons';

export interface SubTabItem {
  id: string;
  label: string;
  count?: string | number;
  iconName?: IconName;
}

export interface SubTabsOptions {
  groupId: string;
  tabs: SubTabItem[];
  activeId: string;
  action?: string;
  ariaLabel?: string;
}

let tabsKeyBound = false;

/**
 * Enables WCAG keyboard Left/Right/Home/End navigation across any [role="tablist"].
 */
export function initSubTabsKeyboard(): void {
  if (tabsKeyBound) return;
  tabsKeyBound = true;

  onGlobalKeydown((event) => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active.getAttribute('role') !== 'tab') return;
    const list = active.closest<HTMLElement>('[role="tablist"]');
    if (!list) return;

    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
    if (tabs.length < 2) return;
    const idx = tabs.indexOf(active as HTMLButtonElement);
    if (idx < 0) return;

    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx >= 0) {
      event.preventDefault();
      const target = tabs[nextIdx];
      target.focus();
      target.click();
      return true;
    }
  });
}

/**
 * Rule 04 §3 & §4 Horizontal Sub-Tab Bar (2px club accent underline, ARIA tablist).
 */
export function renderSubTabs(opts: SubTabsOptions): string {
  const action = opts.action || 'subtab-select';
  const ariaAttr = opts.ariaLabel ? ` aria-label="${opts.ariaLabel.replace(/"/g, '&quot;')}"` : '';

  return `
    <div class="subtabs" role="tablist" data-tab-group="${opts.groupId}"${ariaAttr}>
      ${opts.tabs
        .map((tab) => {
          const isActive = tab.id === opts.activeId;
          return `
            <button
              type="button"
              class="subtab-btn ${isActive ? 'active' : ''}"
              role="tab"
              aria-selected="${isActive ? 'true' : 'false'}"
              tabindex="${isActive ? '0' : '-1'}"
              data-action="${action}"
              data-group="${opts.groupId}"
              data-tab-id="${tab.id}"
            >
              ${tab.iconName ? icon(tab.iconName, 14) : ''}
              <span>${tab.label}</span>
              ${tab.count !== undefined ? `<span class="subtab-count num">${tab.count}</span>` : ''}
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}
