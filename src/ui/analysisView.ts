import type { MatchFactorKey, MatchLogEntry } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { analyzeSeason, buildInsights, FACTOR_KEYS, factorLabel, seasonLog, topFactorsText } from '../engine/matchAnalysis';
import { roleTag, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';

function signed(v: number | null): string {
  if (v === null) return '<span class="txt-muted">–</span>';
  const cls = v > 0.05 ? 'txt-win' : v < -0.05 ? 'txt-loss' : 'txt-muted';
  return `<span class="num ${cls}">${v > 0 ? '+' : ''}${v.toFixed(1)}</span>`;
}

/** Compact factor list for one game (used by match reports). */
export function renderFactorList(factors: Partial<Record<MatchFactorKey, number>> | undefined): string {
  if (!factors) return '';
  const rows = FACTOR_KEYS.filter((k) => factors[k] !== undefined)
    .map((k) => `<div class="kv-row"><span class="kv-lbl">${factorLabel(k)}</span><span class="kv-val">${signed(factors[k]!)}</span></div>`)
    .join('');
  return `<div class="kv-list">${rows}</div>`;
}

export function renderFactorLine(factors: Partial<Record<MatchFactorKey, number>> | undefined): string {
  const txt = topFactorsText(factors);
  return txt ? `<div class="series-game-triggers">${L('Faktor penentu', 'Key factors')}: ${txt}</div>` : '';
}
