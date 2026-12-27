import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { liveFraction, STATE } from '../core/state';
import { fmtClock } from '../engine/liveMatch';
import type { ActiveMatchState, LiveGameState } from '../types';
import { drawMap, flashLabel, lanePoint, type MapActor, type MapScene, type Side } from './components/minimap2d';

/**
 * The moving part of a live game.
 *
 * The engine decides in steps of 15 seconds. This module fills the time between two steps on every
 * frame: the clock counts each second, gold runs up, waves march and the players walk to where the
 * engine wants them. It only shows things and never changes the game.
 *
 * It owns every element with `data-live`; `ui/morph.ts` leaves those alone.
 */

const STEP = 15;
/** Map widths per second of the game. A player crosses the whole map in about 25 seconds. */
const WALK = 0.045;
/** Seconds of the game a fallen player lies there, and until he starts again from his base. */
const FALL = 5;
const RESPAWN = 11;
const HOME: Record<Side, [number, number]> = { U: [0.13, 0.87], O: [0.87, 0.13] };
const BASE: Record<Side, [number, number]> = { U: [0.11, 0.89], O: [0.89, 0.11] };
/** Two players this close push each other apart, so that every name can be read. */
const ROOM = 0.056;
const RANGE = 0.17;

interface Actor extends MapActor {
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  /** Second he went down, or null. */
  downAt: number | null;
  turn: number;
}

interface Stage {
  live: LiveGameState;
  sec: number;
  actors: Actor[];
  deaths: number[];
  gold: Record<Side, number>;
  hp: Record<Side, number>;
  fronts: number[];
  lord: { s: number; side: Side } | null;
  last: number;
  lastNow: number;
}

let stage: Stage | null = null;
let canvas: HTMLCanvasElement | null = null;
let frame = 0;
let dirty = false;

/** The clock with the seconds since the last step. It stands still once a base has fallen. */
export function liveNow(live: LiveGameState): number {
  if (fallen(live)) return live.sec;
  return live.sec + Math.min(STEP - 0.01, liveFraction() * STEP);
}

/** Seconds until something, counted down while the clock runs. */
export const secondsTo = (live: LiveGameState, sec: number): number => Math.max(0, Math.ceil(sec - liveNow(live)));

const deathsOf = (live: LiveGameState): number[] => [...live.pStats, ...(live.oppPStats ?? [])].map((p) => p.d);

function build(live: LiveGameState): Stage {
  const make = (side: Side) => (h: LiveGameState['heroPosU'][number], i: number): Actor => ({
    side,
    code: h.heroName.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'H',
    // A new game starts at the bases, a loaded one where the players were
    x: live.sec ? h.x : HOME[side][0] + (i % 3) * 0.03,
    y: live.sec ? h.y : HOME[side][1] - (i % 2) * 0.03,
    tx: h.x,
    ty: h.y,
    vx: 0,
    vy: 0,
    dead: false,
    fade: 1,
    downAt: null,
    turn: i * 1.9 + (side === 'O' ? 1 : 0)
  });
  return {
    live,
    sec: live.sec,
    actors: [...live.heroPosU.map(make('U')), ...live.heroPosO.map(make('O'))],
    deaths: deathsOf(live),
    gold: { U: live.goldU, O: live.goldO },
    hp: { U: live.baseHpU, O: live.baseHpO },
    fronts: [0.5, 0.5, 0.5],
    lord: null,
    last: performance.now(),
    lastNow: liveNow(live)
  };
}

/** The side whose base is gone. */
const fallen = (live: LiveGameState): Side | null => (live.baseHpU <= 0 ? 'U' : live.baseHpO <= 0 ? 'O' : null);

/** After a step of the engine: new places to walk to, and who went down. */
function takeStep(s: Stage): void {
  const { live } = s;
  s.sec = live.sec;
  [...live.heroPosU, ...live.heroPosO].forEach((h, i) => {
    s.actors[i].tx = h.x;
    s.actors[i].ty = h.y;
  });
  const now = deathsOf(live);
  now.forEach((d, i) => {
    const a = s.actors[i];
    if (d > (s.deaths[i] ?? 0) && a && a.downAt === null) {
      a.downAt = live.sec;
      a.dead = true;
    }
  });
  s.deaths = now;
  const lost = fallen(live);
  if (!lost) return;
  // The winners finish it: all of them to the base that falls
  s.actors.forEach((a, i) => {
    if (a.side === lost) return;
    a.tx = BASE[lost][0] + Math.cos(i * 1.26) * 0.085;
    a.ty = BASE[lost][1] + Math.sin(i * 1.26) * 0.085;
  });
}

/** Where the waves meet: every fallen turret of a lane moves it. */
function frontOf(live: LiveGameState, lane: number): number {
  const lost = (list: boolean[]): number => list.slice(lane * 3, lane * 3 + 3).filter((x) => !x).length;
  return clamp(0.5 + (lost(live.turretStatesO) - lost(live.turretStatesU)) * 0.11, 0.18, 0.82);
}

function move(s: Stage, now: number, dt: number, calm: boolean): void {
  const { live, actors } = s;
  const lost = fallen(live);
  actors.forEach((a) => {
    if (a.downAt !== null) {
      const down = now - a.downAt;
      a.fade = clamp(1 - (down - FALL + 2) / 2, 0, 1);
      if (down < RESPAWN) return;
      [a.x, a.y] = HOME[a.side];
      a.vx = a.vy = 0;
      a.dead = false;
      a.downAt = null;
    }
    a.fade = Math.min(1, a.fade + dt / 2);
    if (calm) {
      a.x = a.tx;
      a.y = a.ty;
      return;
    }
    // Nobody stands still: small steps around his place, quicker in a fight
    const fight = live.brawl && Math.hypot(a.x - live.brawl.x, a.y - live.brawl.y) < 0.12;
    const beat = now * (fight ? 0.9 : 0.42) + a.turn;
    const gx = a.tx + Math.sin(beat) * 0.02 - a.x;
    const gy = a.ty + Math.cos(beat * 0.8 + a.turn) * 0.02 - a.y;
    const far = Math.hypot(gx, gy) || 1;
    const speed = Math.min(lost && lost !== a.side ? WALK * 1.6 : WALK, far * 0.42);
    const ease = 1 - Math.exp(-dt / 0.9);
    a.vx += ((gx / far) * speed - a.vx) * ease;
    a.vy += ((gy / far) * speed - a.vy) * ease;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
  });
  const push = Math.min(1, dt * 0.6);
  for (let i = 0; i < actors.length; i++) {
    for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i];
      const b = actors[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x || 0.001;
      const dy = b.y - a.y || 0.001;
      const d = Math.hypot(dx, dy);
      if (d >= ROOM) continue;
      const by = ((ROOM - d) / d / 2) * push;
      a.x -= dx * by;
      a.y -= dy * by;
      b.x += dx * by;
      b.y += dy * by;
    }
  }
  actors.forEach((a) => {
    a.x = clamp(a.x, 0.06, 0.94);
    a.y = clamp(a.y, 0.06, 0.94);
  });

  const soft = 1 - Math.exp(-dt / 4);
  s.fronts = s.fronts.map((f, i) => f + (frontOf(live, i) - f) * soft);
  s.gold.U += (live.goldU - s.gold.U) * soft;
  s.gold.O += (live.goldO - s.gold.O) * soft;
  s.hp.U += (live.baseHpU - s.hp.U) * (1 - Math.exp(-dt / 1.5));
  s.hp.O += (live.baseHpO - s.hp.O) * (1 - Math.exp(-dt / 1.5));

  const march = live.lordMarch;
  if (!march) s.lord = null;
  else {
    // He leaves his pit side of the middle and walks down the mid lane
    if (s.lord?.side !== march.team) s.lord = { s: 0.5, side: march.team };
    s.lord.s = Math.min(march.ticksLeft >= 2 ? 0.66 : 0.8, s.lord.s + dt * 0.012);
  }
}

/** Shots between opponents who can reach each other. In real time, so that they stay visible at every speed. */
function shots(s: Stage, clock: number): MapScene['shots'] {
  const out: MapScene['shots'] = [];
  s.actors.forEach((a, i) => {
    if (a.dead || a.fade < 1) return;
    const foe = s.actors
      .filter((b) => b.side !== a.side && !b.dead && b.fade >= 1)
      .map((b) => ({ b, d: Math.hypot(b.x - a.x, b.y - a.y) }))
      .sort((x, y) => x.d - y.d)[0];
    if (!foe || foe.d > RANGE) return;
    const t = (clock / 620 + i * 0.37) % 1;
    if (t > 0.6) return;
    const f = 0.2 + (t / 0.6) * 0.65;
    out.push({ x: a.x + (foe.b.x - a.x) * f, y: a.y + (foe.b.y - a.y) * f, side: a.side });
  });
  return out;
}

function scene(m: ActiveMatchState, s: Stage, now: number, calm: boolean): MapScene {
  const { live } = s;
  const pit = live.pitState;
  const fl = live.lastFlash;
  const raw = (fl?.color ?? '').toLowerCase();
  const lost = fallen(live);
  return {
    now,
    actors: s.actors,
    shots: calm || STATE.livePaused ? [] : shots(s, performance.now()),
    fronts: s.fronts,
    turrets: { U: live.turretStatesU ?? [], O: live.turretStatesO ?? [] },
    hp: s.hp,
    short: { U: m.uTeam.short, O: m.opp.short },
    pit: pit ? { type: pit.type, busy: pit.status !== 'UPCOMING', label: pit.status === 'UPCOMING' ? L(`${secondsTo(live, pit.spawnSec)} dtk`, `${secondsTo(live, pit.spawnSec)}s`) : '' } : null,
    lord: s.lord ? { side: s.lord.side, x: lanePoint(1, s.lord.side === 'U' ? s.lord.s : 1 - s.lord.s)[0], y: lanePoint(1, s.lord.side === 'U' ? s.lord.s : 1 - s.lord.s)[1] } : null,
    flash: lost ? { x: BASE[lost][0], y: BASE[lost][1], age: 3, label: L('Base hancur', 'Base destroyed'), tone: lost === 'U' ? 'O' : 'U' } : fl ? { x: fl.x, y: fl.y, age: now - fl.sec, label: flashLabel(fl.label), tone: raw.includes('00e5ff') ? 'U' : raw.includes('f43f5e') ? 'O' : 'N' } : null
  };
}

const kilo = (v: number): string => `${(v / 1000).toFixed(1)}k`;

/** What the gold line under the clock says, and in whose colour. */
export function goldLead(m: ActiveMatchState, u: number, o: number): { text: string; tone: string } {
  const diff = u - o;
  if (Math.abs(diff) < 100) return { text: L('Gold imbang', 'Gold level'), tone: 'txt-sec' };
  return { text: `${diff > 0 ? m.uTeam.short : m.opp.short} +${kilo(Math.abs(diff))}`, tone: diff > 0 ? 'tU' : 'tO' };
}

/** The end of the time line: a normal game, or a minute more than what has been played. */
export const timelineEnd = (live: LiveGameState): number => Math.max(1260, live.sec + 60);

let texts: (() => Record<string, string>) | null = null;

function writeNumbers(m: ActiveMatchState, s: Stage, now: number): void {
  const root = document.getElementById('app');
  if (!root) return;
  const put = (id: string, html: string): void => {
    const el = root.querySelector<HTMLElement>(`[data-live="${id}"]`);
    if (el && el.dataset.shown !== html) {
      el.dataset.shown = html;
      el.innerHTML = html;
    }
  };
  put('clock', fmtClock(Math.floor(now)));
  put('goldU', kilo(s.gold.U));
  put('goldO', kilo(s.gold.O));
  const lead = goldLead(m, s.gold.U, s.gold.O);
  put('lead', `<span class="${lead.tone}">${lead.text}</span>`);
  Object.entries(texts?.() ?? {}).forEach(([id, html]) => put(id, html));
  const at = `${((now / timelineEnd(s.live)) * 100).toFixed(3)}%`;
  root.querySelector('[data-live="progress"]')?.setAttribute('width', at);
  const head = root.querySelector('[data-live="playhead"]');
  head?.setAttribute('x1', at);
  head?.setAttribute('x2', at);
}

function loop(): void {
  frame = 0;
  const m = STATE.match;
  const live = m?.live;
  if (!m || !live || m.phase !== 'LIVE' || STATE.screen !== 'MATCH' || !canvas?.isConnected) {
    stage = null;
    canvas = null;
    return;
  }
  if (stage?.live !== live) stage = build(live);
  if (stage.sec !== live.sec) {
    takeStep(stage);
    dirty = true;
  }
  // Nothing moves during a pause, so nothing has to be drawn
  if (!STATE.livePaused || dirty) {
    const now = liveNow(live);
    const real = performance.now();
    // The last moment of a game keeps moving although its clock has stopped
    const dt = STATE.livePaused ? 0 : fallen(live) ? ((real - stage.last) / 1000) * 7 : now - stage.lastNow;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Small steps keep the walking stable at high speed and after a pause of the browser tab
    let left = clamp(dt, 0, 2 * STEP);
    do {
      const part = Math.min(left, 0.5);
      move(stage, now, part, calm);
      left -= part;
    } while (left > 0.001);
    stage.last = real;
    stage.lastNow = now;
    drawMap(canvas, scene(m, stage, now, calm));
    writeNumbers(m, stage, now);
    dirty = false;
  }
  frame = requestAnimationFrame(loop);
}

/** Called after every render of a live game. `lines` gives the texts that count seconds, by `data-live` name. */
export function startLiveStage(lines: () => Record<string, string>): void {
  texts = lines;
  const cvs = document.getElementById('liveMinimapCanvas') as HTMLCanvasElement | null;
  if (!cvs) return;
  canvas = cvs;
  // As sharp as the screen allows
  const size = Math.round(clamp((cvs.clientWidth || 640) * (window.devicePixelRatio || 1), 480, 1400));
  if (Math.abs(cvs.width - size) > 2) cvs.width = cvs.height = size;
  dirty = true;
  if (!frame) frame = requestAnimationFrame(loop);
}
