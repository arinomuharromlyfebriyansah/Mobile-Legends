import { countPackImages, getPackImage } from '../../core/imagePack';

/** Player photo from the user's image pack. Players without one get an initial, but only once photos are in use. */
export function playerPhoto(name: string, size = 26): string {
  const src = getPackImage('player', name);
  if (src) return `<img class="pack-photo" src="${src}" width="${size}" height="${size}" alt="" decoding="sync" />`;
  if (!countPackImages('player')) return '';
  return `<svg class="pack-photo" width="${size}" height="${size}" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" fill="var(--bg-subtle)"/><text x="13" y="18" text-anchor="middle" font-size="13" font-weight="700" fill="var(--text-secondary)">${name.trim().charAt(0).toUpperCase()}</text></svg>`;
}

/** Hero art from the user's image pack, or nothing. */
export function heroImage(name: string, size = 36): string {
  const src = getPackImage('hero', name);
  return src ? `<img class="pack-hero" src="${src}" width="${size}" height="${size}" alt="" decoding="sync" />` : '';
}
