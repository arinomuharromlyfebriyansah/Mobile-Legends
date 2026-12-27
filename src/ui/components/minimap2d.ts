import type { GoldPoint } from '../../types';
import { L } from '../../core/i18n';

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

export type Side = 'U' | 'O';

/** One player on the map. `fade` goes from 1 (alive) to 0 (gone, waiting at the base). */
export interface MapActor {
  side: Side;
  x: number;
  y: number;
  code: string;
  dead: boolean;
  fade: number;
}

/** Everything that moves, at one moment. Drawn again on every frame by `ui/liveStage.ts`. */
export interface MapScene {
  /** Game clock in seconds, with fractions. */
  now: number;
  actors: MapActor[];
  shots: { x: number; y: number; side: Side }[];
  /** Where the waves meet in the EXP, MID and GOLD lane, 0 = our base, 1 = theirs. */
  fronts: number[];
  turrets: Record<Side, boolean[]>;
  hp: Record<Side, number>;
  short: Record<Side, string>;
  pit: { type: 'TURTLE' | 'LORD'; label: string; busy: boolean } | null;
  lord: { x: number; y: number; side: Side } | null;
  flash: { x: number; y: number; tone: 'U' | 'O' | 'N'; label: string; age: number } | null;
}

interface Palette {
  canvas: string;
  sidebar: string;
  surface: string;
  text: string;
  sec: string;
  muted: string;
  info: string;
  loss: string;
  warn: string;
  warnText: string;
}

let palette: Palette | null = null;
let terrain: HTMLCanvasElement | null = null;

/** Ground, river and lanes never change, so they are drawn once per size. */
function ground(size: number, c: Palette): HTMLCanvasElement {
  if (terrain && terrain.width === size) return terrain;
  terrain = document.createElement('canvas');
  terrain.width = terrain.height = size;
  const ctx = terrain.getContext('2d')!;
  const p = (v: number): number => v * size;
  ctx.fillStyle = c.canvas;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = c.sidebar;
  [[0.19, 0.2], [0.58, 0.2], [0.19, 0.57], [0.58, 0.57]].forEach(([x, y]) => ctx.fillRect(p(x), p(y), p(0.23), p(0.23)));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = (pts: number[][]): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(p(x), p(y)) : ctx.moveTo(p(x), p(y))));
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = size * 0.082;
  path([[0.18, 0.18], [0.82, 0.82]]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = size * 0.044;
  LANES.forEach(path);
  ctx.fillStyle = c.muted;
  ctx.font = `700 ${Math.round(size * 0.03)}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXP', p(0.18), p(0.065));
  ctx.fillText('GOLD', p(0.82), p(0.955));
  return terrain;
}

/** EXP, MID and GOLD lane from our base to theirs. */
const LANES = [
  [[0.11, 0.89], [0.11, 0.11], [0.89, 0.11]],
  [[0.11, 0.89], [0.89, 0.11]],
  [[0.11, 0.89], [0.89, 0.89], [0.89, 0.11]]
];

/** The point at part `s` of a lane. Both halves of a side lane are equally long. */
export function lanePoint(lane: number, s: number): [number, number] {
  const pts = LANES[lane];
  const t = Math.max(0, Math.min(1, s)) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(t));
  const f = t - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
}

/** A wave leaves both bases every 30 seconds, needs 45 for a whole lane and dies where it meets the other one. */
const WAVE_EVERY = 30;
const WAVE_LANE = 45;
const WAVE_FIGHT = 9;

export function drawMap(canvas: HTMLCanvasElement, scene: MapScene): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = (palette ??= {
    canvas: cssToken('--bg-canvas', 'rgb(9, 10, 12)'),
    sidebar: cssToken('--bg-sidebar', 'rgb(14, 16, 20)'),
    surface: cssToken('--bg-surface', 'rgb(20, 23, 29)'),
    text: cssToken('--text-primary', 'rgb(243, 244, 246)'),
    sec: cssToken('--text-secondary', 'rgb(176, 183, 195)'),
    muted: cssToken('--text-muted', 'rgb(142, 152, 168)'),
    info: cssToken('--status-info', 'rgb(56, 189, 248)'),
    loss: cssToken('--status-loss', 'rgb(245, 91, 91)'),
    warn: cssToken('--status-warn', 'rgb(245, 158, 11)'),
    warnText: cssToken('--status-warn-text', 'rgb(252, 211, 77)')
  });
  const size = canvas.width;
  const p = (v: number): number => v * size;
  const px = size / 640;
  const tone = (s: Side | 'N'): string => (s === 'U' ? c.info : s === 'O' ? c.loss : c.warn);
  const text = (str: string, x: number, y: number, part: number, color: string, weight = 700): void => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${Math.round(size * Math.max(part, 0.029))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  };
  const ring = (x: number, y: number, r: number, color: string, w: number): void => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = w * px;
    ctx.stroke();
  };

  ctx.globalAlpha = 1;
  ctx.drawImage(ground(size, c), 0, 0);

  // Pits
  const pit = (x: number, y: number, code: string, on: MapScene['pit']): void => {
    ctx.beginPath();
    ctx.arc(p(x), p(y), size * (on ? 0.064 : 0.044), 0, Math.PI * 2);
    ctx.fillStyle = on ? 'rgba(245, 158, 11, 0.18)' : c.surface;
    ctx.fill();
    ctx.strokeStyle = on ? c.warn : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = (on ? 2 : 1) * px;
    ctx.stroke();
    text(code, p(x), p(y), 0.032, on ? c.warnText : c.sec, 800);
    if (on?.label) text(on.label, p(x), p(y) - size * 0.085, 0.03, c.warnText);
  };
  pit(0.34, 0.36, 'T', scene.pit?.type === 'TURTLE' ? scene.pit : null);
  pit(0.66, 0.64, 'L', scene.pit?.type === 'LORD' ? scene.pit : null);

  // Waves
  for (let k = Math.floor(scene.now / WAVE_EVERY); k >= 0 && scene.now - k * WAVE_EVERY < WAVE_LANE + WAVE_FIGHT; k--) {
    const age = scene.now - k * WAVE_EVERY;
    scene.fronts.forEach((front, lane) => {
      (['U', 'O'] as Side[]).forEach((side) => {
        const goal = (side === 'U' ? front : 1 - front) - 0.018;
        const over = age - goal * WAVE_LANE;
        if (over > WAVE_FIGHT) return;
        ctx.globalAlpha = 0.75 * Math.min(1, age / 3) * (over > 0 ? 1 - over / WAVE_FIGHT : 1);
        ctx.fillStyle = tone(side);
        for (let i = 0; i < 3; i++) {
          const s = Math.min(goal, age / WAVE_LANE) - i * 0.016;
          if (s <= 0.02) continue;
          const [x, y] = lanePoint(lane, side === 'U' ? s : 1 - s);
          ctx.beginPath();
          ctx.arc(p(x), p(y), size * 0.0065, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    });
  }
  ctx.globalAlpha = 1;

  // Turrets
  const turret = ([x, y]: [number, number], alive: boolean, color: string): void => {
    const r = size * 0.017;
    const cx = p(x);
    const cy = p(y);
    if (alive) {
      ctx.fillStyle = color;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.strokeStyle = c.canvas;
      ctx.lineWidth = 1.5 * px;
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      return;
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.2 * px;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.8, cy - r * 0.8);
    ctx.lineTo(cx + r * 0.8, cy + r * 0.8);
    ctx.moveTo(cx + r * 0.8, cy - r * 0.8);
    ctx.lineTo(cx - r * 0.8, cy + r * 0.8);
    ctx.stroke();
  };
  USER_TURRET_COORDS.forEach((at, i) => turret(at, scene.turrets.U[i] ?? true, c.info));
  OPP_TURRET_COORDS.forEach((at, i) => turret(at, scene.turrets.O[i] ?? true, c.loss));

  // Bases
  (['U', 'O'] as Side[]).forEach((side) => {
    const cx = p(side === 'U' ? 0.11 : 0.89);
    const cy = p(side === 'U' ? 0.89 : 0.11);
    const rad = size * 0.062;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = c.sidebar;
    ctx.fill();
    ring(cx, cy, rad, 'rgba(255,255,255,0.12)', 3);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(0, scene.hp[side])) / 100);
    ctx.strokeStyle = tone(side);
    ctx.lineWidth = 3 * px;
    ctx.stroke();
    text(scene.short[side].slice(0, 4), cx, cy - size * 0.013, 0.029, c.text, 800);
    text(`${Math.round(scene.hp[side])}%`, cx, cy + size * 0.023, 0.029, tone(side));
  });

  if (scene.lord) {
    const cx = p(scene.lord.x);
    const cy = p(scene.lord.y);
    const r = size * 0.05;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = c.surface;
    ctx.fill();
    ctx.strokeStyle = tone(scene.lord.side);
    ctx.lineWidth = 2.4 * px;
    ctx.stroke();
    text('L', cx, cy, 0.034, c.warnText, 800);
  }

  // Players: the fallen lie under the others
  [...scene.actors].sort((a, b) => Number(b.dead) - Number(a.dead)).forEach((a) => {
    if (a.fade <= 0) return;
    const cx = p(a.x);
    const cy = p(a.y);
    ctx.globalAlpha = a.dead ? a.fade * 0.6 : a.fade;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = a.dead ? c.surface : tone(a.side);
    ctx.fill();
    ctx.strokeStyle = a.dead ? tone(a.side) : c.text;
    ctx.lineWidth = 1.6 * px;
    ctx.stroke();
    text(a.dead ? 'X' : a.code, cx, cy + 0.5, 0.027, a.dead ? tone(a.side) : c.canvas, 800);
  });
  ctx.globalAlpha = 1;
  scene.shots.forEach((s) => {
    ctx.beginPath();
    ctx.arc(p(s.x), p(s.y), size * 0.006, 0, Math.PI * 2);
    ctx.fillStyle = s.side === 'U' ? c.info : c.loss;
    ctx.fill();
    ring(p(s.x), p(s.y), size * 0.006, c.text, 0.8);
  });

  // What just happened: a ring that opens and a label that leaves again
  const fl = scene.flash;
  if (fl && fl.age < FLASH_SECONDS) {
    const t = fl.age / FLASH_SECONDS;
    ctx.globalAlpha = 1 - t;
    ring(p(fl.x), p(fl.y), size * (0.05 + 0.07 * Math.sqrt(t)), tone(fl.tone), 2);
    ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    ctx.font = `700 ${Math.round(size * 0.03)}px Inter, sans-serif`;
    const w = ctx.measureText(fl.label).width + size * 0.04;
    const h = size * 0.056;
    const left = Math.max(4, Math.min(size - w - 4, p(fl.x) - w / 2));
    // Above the fight, or below it at the upper edge
    const top = p(fl.y) < size * 0.24 ? p(fl.y) + size * 0.15 : p(fl.y) - size * 0.2;
    ctx.fillStyle = c.surface;
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = tone(fl.tone);
    ctx.lineWidth = 1.2 * px;
    ctx.strokeRect(left, top, w, h);
    text(fl.label, left + w / 2, top + h / 2, 0.03, c.text);
    ctx.globalAlpha = 1;
  }
}

/** Seconds of the game a label stays on the map. */
const FLASH_SECONDS = 13;

/** Short words for the label of an event. */
export function flashLabel(raw: string): string {
  const clean = raw.replace(/[^\p{L}\p{N} ]/gu, '').trim().toUpperCase();
  const kills = /^(\d)K$/.exec(clean);
  if (kills) return `${kills[1]} kill`;
  const words: Record<string, string> = {
    TURTLE: 'Turtle',
    LORD: 'Lord',
    'OPP LORD': L('Lord direbut lawan', 'They take Lord'),
    OPP: L('Direbut lawan', 'Taken by them'),
    STEAL: L('Dicuri', 'Stolen'),
    TRADE: L('Tukar turret', 'Trade'),
    DANCE: 'Dance',
    SIEGE: L('Serbu base', 'Siege'),
    BASE: L('Base diserang', 'Base hit')
  };
  return words[clean] ?? (clean ? clean.charAt(0) + clean.slice(1).toLowerCase() : 'War');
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
