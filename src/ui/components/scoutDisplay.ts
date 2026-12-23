import type { Player } from '../../types';
import { L } from '../../core/i18n';
import { fmtScoutRange, scoutView, type ScoutRange } from '../../engine/scouting';
import { ratingColorClass, ratingValue } from './primitives';

/** A rating as the user's staff sees it: exact number, or an estimated range under fog of war. */
export function scoutRangeValue(r: ScoutRange, knowledge: number, extraCls = ''): string {
  if (r.exact) return ratingValue(r.est, extraCls);
  const cls = ['rating-val', 'rating-range', ratingColorClass(Math.round(r.est)), 'num', extraCls].filter(Boolean).join(' ');
  const tip = L(`Perkiraan scout · pengetahuan ${knowledge}%`, `Scout estimate · ${knowledge}% knowledge`);
  return `<span class="${cls}" title="${tip}">${fmtScoutRange(r)}</span>`;
}

export function scoutOvrCell(p: Player): string {
  const v = scoutView(p);
  return scoutRangeValue(v.ovr, v.knowledge);
}

export function scoutPaCell(p: Player): string {
  const v = scoutView(p);
  return scoutRangeValue(v.pa, v.knowledge);
}

/** Plain-text OVR for compact labels (e.g. "OVR 81–87"). */
export function scoutOvrText(p: Player): string {
  return fmtScoutRange(scoutView(p).ovr);
}

/** Small knowledge indicator (percentage) for tables. */
export function scoutKnowledgeCell(p: Player): string {
  const k = scoutView(p).knowledge;
  const tone = k >= 95 ? 'txt-win' : k >= 60 ? 'txt-info' : k >= 30 ? 'txt-warn' : 'txt-muted';
  return `<span class="num ${tone}" title="${L('Pengetahuan scout', 'Scout knowledge')}">${k}%</span>`;
}
