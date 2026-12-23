import { L } from '../../core/i18n';
import { clubEmblem } from './emblem';

export interface PlateOptions {
  teamId: string;
  /** Name markup: plain text or a link button. */
  nameHtml: string;
  side: 'u' | 'o';
  /** Series wins and wins needed; omit to hide the pips. */
  series?: { won: number; needed: number };
  /** Drains the club color, for the side that lost. */
  muted?: boolean;
}

/** Broadcast-style name plate in the club's own color. */
export function teamPlate(o: PlateOptions): string {
  const pips = o.series
    ? `<span class="plate-pips" role="img" aria-label="${L(`${o.series.won} game dimenangkan`, `${o.series.won} games won`)}">${Array.from(
        { length: o.series.needed },
        (_, i) => `<span class="${i < o.series!.won ? 'on' : ''}"></span>`
      ).join('')}</span>`
    : '';
  return `
    <div class="team-plate plate-${o.side} ${o.muted ? 'plate-muted' : ''}">
      ${clubEmblem(o.teamId, 34)}
      <span class="plate-name">${o.nameHtml}</span>
      ${pips}
    </div>
  `;
}
