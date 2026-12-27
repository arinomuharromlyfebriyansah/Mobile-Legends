import { L } from '../core/i18n';
import { getHeroById } from '../data/heroes';
import { heroImage } from './components/packImage';
import { statBar } from './components/primitives';

/** Small pieces every part of the Data Hub is built from. */

export const heroName = (id: string): string => getHeroById(id)?.name ?? '–';
export const hero = (id: string): string => `<span class="dh-hero">${heroImage(heroName(id), 22)}<span>${heroName(id)}</span></span>`;
export const share = (v: number): string => `${Math.round(v * 100)}%`;
export const empty = (title: string, text: string): string => `<div class="dh-empty"><b>${title}</b><p>${text}</p></div>`;
export const block = (title: string, body: string, extra = '', cls = ''): string => `<section class="dh-block ${cls}"><header><h3>${title}</h3>${extra}</header>${body}</section>`;
export const fact = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

export function heroList(list: { heroId: string; g: number; w?: number }[], of: number): string {
  if (!list.length) return `<p class="dh-note">${L('Belum ada catatan.', 'Nothing on record yet.')}</p>`;
  return `<ol class="dh-heroes">${list
    .slice(0, 7)
    .map((x) => `<li>${hero(x.heroId)}${statBar((x.g / Math.max(1, of)) * 100, 'info', heroName(x.heroId))}<span class="num">${x.w === undefined ? L(`${x.g}x`, `${x.g}x`) : `${x.w}/${x.g}`}</span></li>`)
    .join('')}</ol>`;
}
