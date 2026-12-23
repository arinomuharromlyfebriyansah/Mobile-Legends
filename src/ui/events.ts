/**
 * Rule 04 §1: Delegated UI Event Router.
 * Single document-level click listener for [data-action] attributes,
 * eliminating new window.* globals and inline onclick handlers.
 */

export type ActionHandler = (el: HTMLElement, event: MouseEvent) => void;

const actionRegistry = new Map<string, ActionHandler>();
const outsideClickListeners = new Set<(target: HTMLElement | null) => void>();
const keydownListeners = new Set<(event: KeyboardEvent) => boolean | void>();

let initialized = false;

export function registerAction(name: string, handler: ActionHandler): void {
  actionRegistry.set(name, handler);
}

export function registerActions(map: Record<string, ActionHandler>): void {
  for (const [name, handler] of Object.entries(map)) {
    actionRegistry.set(name, handler);
  }
}

export function onOutsideClick(listener: (target: HTMLElement | null) => void): void {
  outsideClickListeners.add(listener);
}

export function onGlobalKeydown(listener: (event: KeyboardEvent) => boolean | void): void {
  keydownListeners.add(listener);
}

export function initUiEvents(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  document.addEventListener('click', (event: MouseEvent) => {
    const rawTarget = event.target as HTMLElement | null;

    for (const listener of outsideClickListeners) {
      listener(rawTarget);
    }

    const actionEl = rawTarget?.closest?.<HTMLElement>('[data-action]') ?? null;
    if (!actionEl) return;
    if ((actionEl as HTMLButtonElement).disabled || actionEl.getAttribute('aria-disabled') === 'true') {
      return;
    }

    const actionName = actionEl.dataset.action;
    if (!actionName) return;

    const handler = actionRegistry.get(actionName);
    if (handler) {
      handler(actionEl, event);
    }
  });

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    for (const listener of keydownListeners) {
      const handled = listener(event);
      if (handled === true) return;
    }
  });
}
