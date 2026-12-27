/**
 * Changes only what is different, instead of replacing a whole screen.
 *
 * Used where a screen is rendered many times a minute (a live game): buttons keep their hover and
 * press, lists keep their scroll position and nothing flickers.
 *  - `data-k` marks an element by name: a new name means a new element, which gets `is-new`.
 *  - `data-live` marks an element that somebody else keeps up to date (`ui/liveStage.ts`).
 */

const keyOf = (n: Node): string | null => (n instanceof Element ? n.getAttribute('data-k') : null);
const liveOf = (n: Node): string | null => (n instanceof Element ? n.getAttribute('data-live') : null);

const alike = (a: Node, b: Node): boolean => a.nodeName === b.nodeName && keyOf(a) === keyOf(b) && liveOf(a) === liveOf(b);

function patch(from: Node, to: Node): void {
  if (!(from instanceof Element) || !(to instanceof Element)) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  if (liveOf(from) !== null) return;
  if (from.isEqualNode(to)) return;
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
  for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  children(from, to);
}

function children(from: Element, to: Element): void {
  const named = new Map<string, Element>();
  for (const el of from.children) {
    const k = keyOf(el);
    if (k !== null) named.set(k, el);
  }
  let at: ChildNode | null = from.firstChild;
  for (const want of [...to.childNodes]) {
    const k = keyOf(want);
    const old = k !== null ? named.get(k) : undefined;
    if (old && alike(old, want)) {
      if (old === at) at = at.nextSibling;
      else from.insertBefore(old, at);
      patch(old, want);
    } else if (k === null && at && keyOf(at) === null && alike(at, want)) {
      const next: ChildNode | null = at.nextSibling;
      patch(at, want);
      at = next;
    } else {
      if (k !== null) (want as Element).classList.add('is-new');
      from.insertBefore(want, at);
    }
  }
  while (at) {
    const next: ChildNode | null = at.nextSibling;
    at.remove();
    at = next;
  }
}

export function morph(root: HTMLElement, html: string): void {
  const next = document.createElement(root.tagName);
  next.innerHTML = html;
  children(root, next);
}
