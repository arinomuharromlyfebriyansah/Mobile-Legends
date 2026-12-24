import type { ActiveMatchState, GoldPoint } from '../../types';
import { stripEmoji } from '../icons';

// 9 User (Blue Side, bottom-left) Turrets: Top(outer,inner,base), Mid(outer,inner,base), Bot(outer,inner,base)
const USER_TURRET_COORDS: [number, number][] = [
  [0.11, 0.36],
  [0.11, 0.56],
  [0.11, 0.74],
  [0.39, 0.61],
  [0.29, 0.71],
  [0.21, 0.79],
  [0.64, 0.89],
  [0.44, 0.89],
  [0.26, 0.89]
];

// 9 Opponent (Red Side, top-right) Turrets: Top(outer,inner,base), Mid(outer,inner,base), Bot(outer,inner,base)
const OPP_TURRET_COORDS: [number, number][] = [
  [0.36, 0.11],
  [0.56, 0.11],
  [0.74, 0.11],
  [0.61, 0.39],
  [0.71, 0.29],
  [0.79, 0.21],
  [0.89, 0.64],
  [0.89, 0.44],
  [0.89, 0.26]
];

function cssToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export function drawLandOfDawnMinimap(canvas: HTMLCanvasElement, m: ActiveMatchState): void {
  const live = m.live;
  if (!live) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = canvas.width || 310;
  const p = (v: number): number => v * size;
  /** Smallest lettering that stays readable at the size the map is shown. */
  const least = size * 0.029;

  const colCanvas = cssToken('--bg-canvas', 'rgb(9, 10, 12)');
  const colSidebar = cssToken('--bg-sidebar', 'rgb(14, 16, 20)');
  const colSurface = cssToken('--bg-surface', 'rgb(20, 23, 29)');
  const colText = cssToken('--text-primary', 'rgb(243, 244, 246)');
  const colSec = cssToken('--text-secondary', 'rgb(176, 183, 195)');
  const colMuted = cssToken('--text-muted', 'rgb(142, 152, 168)');
  const colInfo = cssToken('--status-info', 'rgb(56, 189, 248)');
  const colLoss = cssToken('--status-loss', 'rgb(245, 91, 91)');
  const colWarn = cssToken('--status-warn', 'rgb(245, 158, 11)');
  const colWarnText = cssToken('--status-warn-text', 'rgb(252, 211, 77)');

  ctx.clearRect(0, 0, size, size);

  // 1. Matte Charcoal Tactical Terrain (zero neon)
  ctx.fillStyle = colCanvas;
  ctx.fillRect(0, 0, size, size);

  // Subtle Jungle Quadrants
  ctx.fillStyle = colSidebar;
  const quads: [number, number, number, number][] = [
    [0.19, 0.20, 0.23, 0.23],
    [0.58, 0.20, 0.23, 0.23],
    [0.19, 0.57, 0.23, 0.23],
    [0.58, 0.57, 0.23, 0.23]
  ];
  quads.forEach(([x, y, w, h]) => {
    ctx.fillRect(p(x), p(y), p(w), p(h));
  });

  // 2. Diagonal River (muted tactical slate-blue)
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = size * 0.082;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p(0.18), p(0.18));
  ctx.lineTo(p(0.82), p(0.82));
  ctx.stroke();
  ctx.restore();

  // 3. Three Lanes (Top/EXP, Mid, Bot/Gold)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = size * 0.044;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p(0.11), p(0.89));
  ctx.lineTo(p(0.11), p(0.11));
  ctx.lineTo(p(0.89), p(0.11));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p(0.11), p(0.89));
  ctx.lineTo(p(0.89), p(0.89));
  ctx.lineTo(p(0.89), p(0.11));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p(0.11), p(0.89));
  ctx.lineTo(p(0.89), p(0.11));
  ctx.stroke();
  ctx.restore();

  // Lane Labels
  ctx.fillStyle = colMuted;
  ctx.font = `700 ${Math.max(least, Math.round(size * 0.03))}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXP', p(0.18), p(0.065));
  ctx.fillText('GOLD', p(0.82), p(0.955));

  // 4. Turtle Pit (0.34, 0.36) & Lord Pit (0.66, 0.64) — crisp vector monograms (zero emoji)
  const drawPit = (x: number, y: number, code: string, isActive: boolean, label?: string) => {
    const cx = p(x);
    const cy = p(y);
    ctx.beginPath();
    ctx.arc(cx, cy, size * (isActive ? 0.064 : 0.044), 0, Math.PI * 2);
    ctx.fillStyle = isActive ? 'rgba(245, 158, 11, 0.18)' : colSurface;
    ctx.fill();
    ctx.strokeStyle = isActive ? colWarn : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = isActive ? 2 : 1;
    ctx.stroke();

    ctx.fillStyle = isActive ? colWarnText : colSec;
    ctx.font = `800 ${Math.max(least, Math.round(size * 0.032))}px Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, cx, cy + 0.5);
    if (label) {
      ctx.font = `700 ${Math.max(least, Math.round(size * 0.026))}px Inter, sans-serif`;
      ctx.fillStyle = colWarn;
      ctx.fillText(label, cx, cy - size * 0.078);
    }
  };

  const turtleActive = live.pitState?.type === 'TURTLE';
  const lordActive = live.pitState?.type === 'LORD';
  drawPit(
    0.34,
    0.36,
    'T',
    turtleActive,
    turtleActive ? (live.pitState?.status === 'UPCOMING' ? 'SOON' : live.pitState?.status) : undefined
  );
  drawPit(
    0.66,
    0.64,
    'L',
    lordActive,
    lordActive ? (live.pitState?.status === 'UPCOMING' ? 'SOON' : live.pitState?.status) : undefined
  );

  // 5. Turrets (9 User Blue + 9 Opp Red)
  const drawTurret = (x: number, y: number, alive: boolean, color: string) => {
    const cx = p(x);
    const cy = p(y);
    const r = size * 0.017;
    if (alive) {
      ctx.fillStyle = color;
      ctx.strokeStyle = colCanvas;
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.8, cy - r * 0.8);
      ctx.lineTo(cx + r * 0.8, cy + r * 0.8);
      ctx.moveTo(cx + r * 0.8, cy - r * 0.8);
      ctx.lineTo(cx - r * 0.8, cy + r * 0.8);
      ctx.stroke();
    }
  };

  USER_TURRET_COORDS.forEach(([x, y], i) => {
    drawTurret(x, y, live.turretStatesU?.[i] ?? true, colInfo);
  });
  OPP_TURRET_COORDS.forEach(([x, y], i) => {
    drawTurret(x, y, live.turretStatesO?.[i] ?? true, colLoss);
  });

  // 6. Base Crystals + HP Ring
  const drawBase = (x: number, y: number, hp: number, color: string, short: string) => {
    const cx = p(x);
    const cy = p(y);
    const rad = size * 0.062;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = colSidebar;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0, hp)) / 100);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = colText;
    ctx.font = `800 ${Math.max(least, Math.round(size * 0.029))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(short.slice(0, 4), cx, cy - size * 0.012);
    ctx.fillStyle = color;
    ctx.font = `700 ${Math.max(least, Math.round(size * 0.025))}px Consolas, monospace`;
    ctx.fillText(`${hp}%`, cx, cy + size * 0.022);
  };

  drawBase(0.11, 0.89, live.baseHpU, colInfo, m.uTeam.short);
  drawBase(0.89, 0.11, live.baseHpO, colLoss, m.opp.short);

  // 7. Lord March Marker on Mid Lane (vector diamond)
  if (live.lordMarch) {
    const lm = live.lordMarch;
    const lx = lm.team === 'U' ? (lm.ticksLeft === 2 ? 0.64 : 0.78) : lm.ticksLeft === 2 ? 0.36 : 0.22;
    const ly = 1 - lx;
    const cx = p(lx);
    const cy = p(ly);
    const r = size * 0.048;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = lm.team === 'U' ? 'rgba(56, 189, 248, 0.25)' : 'rgba(239, 68, 68, 0.25)';
    ctx.fill();
    ctx.strokeStyle = colWarn;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colWarnText;
    ctx.font = `800 ${Math.max(least, Math.round(size * 0.028))}px Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LRD', cx, cy + 0.5);
  }

  // 8. 10 Moving Hero Dots
  const drawHeroDot = (
    x: number,
    y: number,
    heroName: string,
    alive: boolean,
    fill: string,
    ring: string
  ) => {
    const cx = p(x);
    const cy = p(y);
    const r = size * 0.034;
    ctx.save();
    if (!alive) ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = ring;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = colCanvas;
    ctx.font = `800 ${Math.max(least, Math.round(size * 0.026))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const abbr = heroName.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'H';
    ctx.fillText(alive ? abbr : 'X', cx, cy + 0.5);
    ctx.restore();
  };

  (live.heroPosO || []).forEach((hp) => {
    drawHeroDot(hp.x, hp.y, hp.heroName, hp.alive, colLoss, colText);
  });
  (live.heroPosU || []).forEach((hp) => {
    drawHeroDot(hp.x, hp.y, hp.heroName, hp.alive, colInfo, colText);
  });

  // 9. Teamfight / Objective Flash (clean broadcast callout)
  if (live.lastFlash && live.sec - live.lastFlash.sec <= 30) {
    const fx = p(live.lastFlash.x);
    const fy = p(live.lastFlash.y);
    const cleanLabel = stripEmoji(live.lastFlash.label) || 'FIGHT';
    const rawCol = (live.lastFlash.color || '').toLowerCase();
    const flashCol = rawCol.includes('00e5ff') ? colInfo : rawCol.includes('f43f5e') ? colLoss : colWarn;

    ctx.save();
    ctx.beginPath();
    ctx.arc(fx, fy, size * 0.08, 0, Math.PI * 2);
    ctx.strokeStyle = flashCol;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.85;
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = colSurface;
    const pillW = size * 0.22;
    const pillH = size * 0.06;
    const px = Math.max(4, Math.min(size - pillW - 4, fx - pillW / 2));
    const py = Math.max(4, fy - size * 0.125);
    ctx.fillRect(px, py, pillW, pillH);
    ctx.strokeStyle = flashCol;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px, py, pillW, pillH);
    ctx.fillStyle = colText;
    ctx.font = `700 ${Math.max(least, Math.round(size * 0.028))}px Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanLabel.slice(0, 8), px + pillW / 2, py + pillH / 2);
    ctx.restore();
  }
}

export function renderGoldDiffChart(goldHistory: GoldPoint[], uShort: string, oShort: string, W = 320): string {
  const pts = goldHistory.length ? goldHistory : [{ sec: 0, diff: 0 }];
  const H = 110;
  const padL = 46;
  const padR = 10;
  const padT = 12;
  const padB = 20;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const midY = padT + innerH / 2;

  const maxSec = Math.max(300, pts[pts.length - 1].sec);
  const maxAbs = Math.max(2500, ...pts.map((p) => Math.abs(p.diff)));

  const toX = (sec: number): number => +(padL + (sec / maxSec) * innerW).toFixed(1);
  const toY = (diff: number): number => +(midY - (diff / maxAbs) * (innerH / 2 - 2)).toFixed(1);

  const lineCoords = pts.map((pt) => `${toX(pt.sec)},${toY(pt.diff)}`).join(' ');
  const last = pts[pts.length - 1];
  const lastColor = last.diff >= 0 ? 'var(--status-info)' : 'var(--status-loss)';
  const areaFill = last.diff >= 0 ? 'var(--status-info-soft)' : 'var(--status-loss-soft)';
  const areaCoords = `${toX(pts[0].sec)},${midY} ${lineCoords} ${toX(last.sec)},${midY}`;

  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="gold-diff-svg" role="img" aria-label="Live Gold Difference Chart">
      <line x1="${padL}" y1="${midY}" x2="${W - padR}" y2="${midY}" stroke="var(--border-strong)" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="4" y="${padT + 6}" fill="var(--status-info)" font-size="12" font-weight="700" font-family="var(--font-mono)">+${(maxAbs / 1000).toFixed(1)}k</text>
      <text x="4" y="${midY + 3}" fill="var(--text-muted)" font-size="12" font-weight="600">0</text>
      <text x="4" y="${H - padB}" fill="var(--status-loss)" font-size="12" font-weight="700" font-family="var(--font-mono)">-${(maxAbs / 1000).toFixed(1)}k</text>
      <polygon points="${areaCoords}" fill="${areaFill}" />
      <polyline points="${lineCoords}" fill="none" stroke="${lastColor}" stroke-width="1.8" stroke-linejoin="round" />
      <circle cx="${toX(last.sec)}" cy="${toY(last.diff)}" r="3" fill="${lastColor}" stroke="var(--text-primary)" stroke-width="1" />
      <text x="${padL}" y="${H - 4}" fill="var(--text-muted)" font-size="12">0m</text>
      <text x="${W - padR}" y="${H - 4}" text-anchor="end" fill="var(--text-secondary)" font-size="12" font-weight="700" font-family="var(--font-mono)">${Math.floor(last.sec / 60)}m · ${last.diff >= 0 ? uShort : oShort} ${last.diff >= 0 ? '+' : ''}${(last.diff / 1000).toFixed(1)}k</text>
    </svg>
  `;
}
