import { clamp } from '../../core/rng';

export type StatBarTone = 'accent' | 'win' | 'warn' | 'loss' | 'info' | 'spec' | 'auto';

/**
 * Maps a 1–99 attribute/OVR score to the Rule 04 §2 rating color class (--rating-1..5).
 */
export function ratingColorClass(value: number): string {
  if (value >= 89) return 'rating-5';
  if (value >= 82) return 'rating-4';
  if (value >= 75) return 'rating-3';
  if (value >= 65) return 'rating-2';
  return 'rating-1';
}

/**
 * Renders an attribute or OVR number with semantic rating text color and tabular numerals.
 */
export function ratingValue(value: number, extraCls = ''): string {
  const rounded = Math.round(value);
  const cls = ['rating-val', ratingColorClass(rounded), 'num', extraCls].filter(Boolean).join(' ');
  return `<span class="${cls}">${rounded}</span>`;
}

/**
 * Neutral role tag (EXP/JGL/MID/GOLD/ROAM/SUB) following Rule 04 §4.
 */
export function roleTag(role: string, isSub = false): string {
  const cls = isSub ? 'role-tag role-tag-sub' : 'role-tag';
  return `<span class="${cls}">${role}</span>`;
}

/**
 * Thin 4px progress bar using native <progress> (zero inline styles, accessible).
 */
export function statBar(value: number, tone: StatBarTone = 'accent', ariaLabel = ''): string {
  const pct = clamp(Math.round(value), 0, 100);
  const resolvedTone =
    tone === 'auto'
      ? pct >= 75
        ? 'win'
        : pct >= 50
          ? 'warn'
          : 'loss'
      : tone;
  const labelAttr = ariaLabel ? ` aria-label="${ariaLabel.replace(/"/g, '&quot;')}"` : '';
  return `<progress class="stat-bar tone-${resolvedTone}" value="${pct}" max="100"${labelAttr}>${pct}%</progress>`;
}

/**
 * Last 5 match results strip (W/L squares + empty placeholders).
 */
export function formStrip(results: ('W' | 'L')[], slots = 5): string {
  const recent = results.slice(-slots);
  const padCount = Math.max(0, slots - recent.length);
  const cells: string[] = [];

  for (let i = 0; i < padCount; i += 1) {
    cells.push('<span class="form-sq form-empty" aria-hidden="true">–</span>');
  }
  for (const res of recent) {
    const cls = res === 'W' ? 'form-win' : 'form-loss';
    cells.push(`<span class="form-sq ${cls}" aria-label="${res === 'W' ? 'Win' : 'Loss'}">${res}</span>`);
  }

  return `<div class="form-strip" role="group" aria-label="Recent form">${cells.join('')}</div>`;
}
