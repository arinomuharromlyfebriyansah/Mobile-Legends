import type { PlayerAttributes } from '../../types';
import { ATTR_META } from '../../engine/ovr';

/**
 * Renders a crisp 6-axis SVG Radar Chart styled for Rule 04 Tactical Matte Esports Pro
 * (MEC, MAC, TF, HPL, CLU, CON) using design system CSS tokens only.
 */
/** `values`: write the number under every label. Leave them out where a list beside the chart has them. */
export function renderRadarChart(attrs: PlayerAttributes, size = 228, compare?: PlayerAttributes, values = true): string {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * (values ? 0.34 : 0.38);
  const n = ATTR_META.length;

  const pointAt = (idx: number, radius: number): [number, number] => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / n;
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
  };

  const rings = [0.33, 0.66, 1.0].map((frac) => {
    const pts = ATTR_META.map((_, i) => pointAt(i, maxR * frac).map((v) => v.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="var(--border-subtle)" stroke-width="1" />`;
  });

  const axes = ATTR_META.map((_, i) => {
    const [x, y] = pointAt(i, maxR);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border-subtle)" stroke-width="1" />`;
  });

  const dataCoords = ATTR_META.map((m, i) => {
    const val = attrs[m.key];
    const norm = Math.max(0.12, Math.min(1, (val - 45) / 55));
    return pointAt(i, maxR * norm);
  });

  const comparePts = compare
    ? ATTR_META.map((m, i) => pointAt(i, maxR * Math.max(0.12, Math.min(1, (compare[m.key] - 45) / 55))).map((v) => v.toFixed(1)).join(',')).join(' ')
    : '';
  const polyPts = dataCoords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const dots = dataCoords.map(
    ([x, y]) =>
      `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="var(--accent-club)" stroke="var(--bg-surface)" stroke-width="1.5" />`
  );

  const labels = ATTR_META.map((m, i) => {
    const [lx, ly] = pointAt(i, maxR + (values ? 22 : 16));
    const val = Math.round(attrs[m.key]);
    const color = val >= 89 ? 'var(--rating-5)' : val >= 82 ? 'var(--rating-4)' : val >= 75 ? 'var(--rating-3)' : val >= 65 ? 'var(--rating-2)' : 'var(--rating-1)';
    return `
      <text x="${lx.toFixed(1)}" y="${(ly + (values ? -2 : 4)).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="12" font-weight="700" letter-spacing="0.04em">${m.short}</text>
      ${values ? `<text x="${lx.toFixed(1)}" y="${(ly + 12).toFixed(1)}" text-anchor="middle" fill="${color}" font-size="13" font-weight="700" font-family="var(--font-mono)">${val}</text>` : ''}
    `;
  });

  return `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="radar-svg" role="img" aria-label="Player Attributes Radar Chart">
      ${rings.join('')}
      ${axes.join('')}
      <polygon points="${polyPts}" fill="var(--accent-club-soft)" stroke="var(--accent-club)" stroke-width="1.8" />
      ${comparePts ? `<polygon points="${comparePts}" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" stroke-dasharray="4 3" />` : ''}
      ${dots.join('')}
      ${labels.join('')}
    </svg>
  `;
}
