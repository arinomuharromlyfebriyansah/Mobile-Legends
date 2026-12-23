import { icon, type IconName } from '../icons';

export type TileSize = 's' | 'm' | 'm5' | 'm6' | 'l' | 'full';
export type TileAccent = 'none' | 'club' | 'warn' | 'loss';

export interface TileOptions {
  title: string;
  body: string;
  size?: TileSize;
  iconName?: IconName;
  action?: string;
  footer?: string;
  accent?: TileAccent;
  cls?: string;
  id?: string;
}

/**
 * Rule 04 §4 Dashboard Tile component:
 * Header (12px uppercase muted + optional right action) + hairline separator + body + optional footer.
 */
export function renderTile(opts: TileOptions): string {
  const sizeCls = `tile-${opts.size || 'm'}`;
  const accentCls = opts.accent && opts.accent !== 'none' ? `tile-accent-${opts.accent}` : '';
  const extraCls = opts.cls || '';
  const idAttr = opts.id ? ` id="${opts.id}"` : '';
  const classes = ['tile', sizeCls, accentCls, extraCls].filter(Boolean).join(' ');

  return `
    <section class="${classes}"${idAttr}>
      <header class="tile-header">
        <h2 class="tile-title">
          ${opts.iconName ? icon(opts.iconName, 14) : ''}
          <span>${opts.title}</span>
        </h2>
        ${opts.action ? `<div class="tile-header-action">${opts.action}</div>` : ''}
      </header>
      <div class="tile-body">${opts.body}</div>
      ${opts.footer ? `<footer class="tile-footer">${opts.footer}</footer>` : ''}
    </section>
  `;
}

export interface TileSkeletonOptions {
  title: string;
  size?: TileSize;
  lines?: number;
}

export function renderTileSkeleton(opts: TileSkeletonOptions): string {
  const count = Math.max(2, opts.lines ?? 4);
  const bars = Array.from({ length: count }, (_, idx) => {
    const wCls = idx === 0 ? 'skel-wide' : idx === count - 1 ? 'skel-short' : 'skel-mid';
    return `<div class="tile-skel-line ${wCls}"></div>`;
  }).join('');

  return renderTile({
    title: opts.title,
    size: opts.size || 'm',
    body: `<div class="tile-skeleton" aria-busy="true">${bars}</div>`
  });
}

export function renderTileEmpty(message: string, subMessage = ''): string {
  return `
    <div class="tile-empty">
      <div class="tile-empty-msg">${message}</div>
      ${subMessage ? `<div class="tile-empty-sub">${subMessage}</div>` : ''}
    </div>
  `;
}
