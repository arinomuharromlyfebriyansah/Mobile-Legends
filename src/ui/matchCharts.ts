import type { GameResultRecord, GoldPoint, LiveMarker, LivePlayerStat, Role } from '../types';
import { L } from '../core/i18n';
import { factorLabel, FACTOR_KEYS } from '../engine/matchAnalysis';
import { heroImage } from './components/packImage';
import { roleTag } from './components/primitives';
import { stripEmoji } from './icons';

/**
 * Pictures of a game, the same on the live screen, in the break and after the series.
 *
 * One rule everywhere: our club stands on the left (or above the line) in blue, the opponent on the
 * right (or below) in red, and both are called by their name. No number is shown by colour alone.
 */

/** Short names of both clubs. */
export interface Sides {
  u: string;
  o: string;
}

export const kilo = (v: number): string => `${(Math.abs(v) / 1000).toFixed(1)}k`;
const minute = (sec: number): number => Math.floor(sec / 60);

// ===== Gold over time =====

/** Splits the line where it crosses zero, so that each club gets its own colour. */
function crossings(points: GoldPoint[]): GoldPoint[] {
  const out: GoldPoint[] = [];
  points.forEach((p, i) => {
    const a = points[i - 1];
    if (a && a.diff * p.diff < 0) out.push({ sec: a.sec + ((p.sec - a.sec) * a.diff) / (a.diff - p.diff), diff: 0 });
    out.push(p);
  });
  return out;
}

const KINDS: Record<string, { code: string; id: string; en: string }> = {
  '\u{1F422}': { code: 'T', id: 'Turtle', en: 'Turtle' },
  '\u{1F409}': { code: 'L', id: 'Lord', en: 'Lord' },
  '\u{1F3F0}': { code: '', id: 'Turret', en: 'Turret' }
};

/** Turtle and Lord as letters, turrets as small squares, in the row of the club that took them. */
function marks(list: LiveMarker[], team: 'U' | 'O', end: number, s: Sides, y: string): string {
  return list
    .filter((m) => m.team === team && KINDS[m.icon])
    .sort((a, b) => Number(Boolean(KINDS[a.icon].code)) - Number(Boolean(KINDS[b.icon].code)))
    .map((m) => {
      const k = KINDS[m.icon];
      const x = `${Math.max(1.5, Math.min(98.5, (m.sec / end) * 100)).toFixed(2)}%`;
      const tip = `<title>${L(`Menit ${minute(m.sec)}: ${k.id} untuk ${team === 'U' ? s.u : s.o}`, `Minute ${minute(m.sec)}: ${k.en} for ${team === 'U' ? s.u : s.o}`)}</title>`;
      return k.code
        ? `<g class="gf-mk gf-mk-${team.toLowerCase()}">${tip}<circle cx="${x}" cy="${y}" r="7.5" /><text x="${x}" y="${y}" dy="4.3" text-anchor="middle">${k.code}</text></g>`
        : `<svg x="${x}" y="${y}" overflow="visible" class="gf-tw gf-mk-${team.toLowerCase()}">${tip}<rect x="-3.5" y="-3.5" width="7" height="7" /></svg>`;
    })
    .join('');
}

export interface FlowOptions {
  points: GoldPoint[];
  marks: LiveMarker[];
  sides: Sides;
  /** Last second of the time axis. */
  end: number;
  /** A strip without lettering, for the top of the live screen. */
  strip?: boolean;
  /** Extra shapes on top, across the whole height. */
  over?: string;
}

export function goldFlow(o: FlowOptions): string {
  const pts = crossings(o.points.length ? o.points : [{ sec: 0, diff: 0 }]);
  const most = Math.max(...pts.map((p) => p.diff));
  const least = Math.min(...pts.map((p) => p.diff));
  // The club that never led still gets enough room for its name
  const room = Math.max(1500, most, -least) * 0.3;
  const up = Math.max(room, most * 1.08);
  const down = Math.max(room, -least * 1.08);
  const x = (sec: number): number => (sec / o.end) * 100;
  const y = (v: number): number => ((up - v) / (up + down)) * 100;
  const zero = y(0).toFixed(2);
  const at = (p: GoldPoint, v: number): string => `${x(p.sec).toFixed(2)},${y(v).toFixed(2)}`;
  const last = pts[pts.length - 1];
  const half = (sign: 1 | -1): string => {
    const line = pts.map((p) => at(p, sign > 0 ? Math.max(0, p.diff) : Math.min(0, p.diff))).join(' ');
    const cls = sign > 0 ? 'gf-u' : 'gf-o';
    // The stroke leaves out the stretches where the other club leads
    const parts: string[] = [];
    let run: string[] = [];
    pts.forEach((p) => {
      if (p.diff * sign >= 0) run.push(at(p, p.diff));
      else {
        if (run.length > 1) parts.push(run.join(' '));
        run = [];
      }
    });
    if (run.length > 1) parts.push(run.join(' '));
    return `<polygon class="gf-area ${cls}" points="0,${zero} ${line} ${x(last.sec).toFixed(2)},${zero}" />${parts.map((d) => `<polyline class="gf-line ${cls}" points="${d}" />`).join('')}`;
  };
  const peak = (v: number, name: string): string => {
    if (Math.abs(v) < 1500) return '';
    const p = pts.find((q) => q.diff === v)!;
    const px = x(p.sec);
    return `<text class="gf-peak" x="${px.toFixed(2)}%" y="${y(v).toFixed(2)}%" dx="${px > 84 ? -16 : 0}" dy="${v > 0 ? 15 : -6}" text-anchor="${px < 14 ? 'start' : px > 84 ? 'end' : 'middle'}">${name} +${kilo(v)}</text>`;
  };
  const phaseLines = [360, 720].filter((s) => s < o.end).map((s) => `<line class="gf-phase" x1="${x(s).toFixed(2)}%" x2="${x(s).toFixed(2)}%" y1="0" y2="100%" />`).join('');
  // One invisible column per minute answers "how was it then"
  const hover = Array.from({ length: Math.ceil(last.sec / 60) }, (_, i) => {
    const p = o.points.find((q) => q.sec >= (i + 1) * 60) ?? o.points[o.points.length - 1];
    const who = Math.abs(p.diff) < 100 ? L('imbang', 'level') : `${p.diff > 0 ? o.sides.u : o.sides.o} +${kilo(p.diff)}`;
    return `<rect class="gf-hit" x="${x(i * 60).toFixed(2)}%" width="${x(60).toFixed(2)}%" y="0" height="100%"><title>${L('Menit', 'Minute')} ${minute(p.sec)}: ${who}</title></rect>`;
  }).join('');
  const now = Math.abs(last.diff) < 100 ? L('imbang', 'level') : `${last.diff > 0 ? o.sides.u : o.sides.o} +${kilo(last.diff)}`;
  const label = L(`Selisih gold sampai menit ${minute(last.sec)}: ${now}`, `Gold difference up to minute ${minute(last.sec)}: ${now}`);
  const plot = `
    <svg class="gf-plot" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${half(1)}${half(-1)}<line class="gf-zero" x1="0" x2="100" y1="${zero}" y2="${zero}" /></svg>`;
  if (o.strip) {
    return `<div class="gf gf-strip" role="img" aria-label="${label}">${plot}<svg class="gf-over">${phaseLines}${hover}${marks(o.marks, 'U', o.end, o.sides, '10')}<svg y="100%" overflow="visible">${marks(o.marks, 'O', o.end, o.sides, '-10')}</svg>${o.over ?? ''}</svg></div>`;
  }
  const ticks = Array.from({ length: Math.floor(o.end / 180) }, (_, i) => (i + 1) * 180)
    .filter((s) => x(s) < 97)
    .map((s) => `<text x="${x(s).toFixed(2)}%" y="11" text-anchor="middle">${s / 60}</text>`)
    .join('');
  return `
    <figure class="gf gf-full">
      <figcaption><b class="tU">${L(`${o.sides.u} unggul gold`, `${o.sides.u} ahead in gold`)}</b></figcaption>
      <svg class="gf-row">${marks(o.marks, 'U', o.end, o.sides, '9')}</svg>
      <div class="gf-box" role="img" aria-label="${label}">${plot}<svg class="gf-over">${phaseLines}${peak(most, o.sides.u)}${peak(least, o.sides.o)}${hover}</svg></div>
      <svg class="gf-row">${marks(o.marks, 'O', o.end, o.sides, '9')}</svg>
      <svg class="gf-ticks" aria-hidden="true"><text x="0" y="11">${L('Menit', 'Minute')}</text>${ticks}</svg>
      <div class="gf-foot"><b class="tO">${L(`${o.sides.o} unggul gold`, `${o.sides.o} ahead in gold`)}</b><span><b>T</b> Turtle <b>L</b> Lord <i></i> Turret</span></div>
    </figure>`;
}

// ===== One number against the other =====

/** Two bars that grow away from the label in the middle. The longer one is the better one. */
function duel(label: string, u: number, o: number, show: (v: number) => string = String): string {
  const top = Math.max(u, o, 1e-9);
  const w = (v: number): string => ((v / top) * 100).toFixed(1);
  return `
    <li>
      <b class="${u > o ? 'tU' : ''}">${show(u)}</b>
      <svg class="du-bar" aria-hidden="true"><rect class="du-bg" width="100%" height="100%" /><rect class="gf-u" x="${(100 - Number(w(u))).toFixed(1)}%" width="${w(u)}%" height="100%" /></svg>
      <span>${label}</span>
      <svg class="du-bar" aria-hidden="true"><rect class="du-bg" width="100%" height="100%" /><rect class="gf-o" width="${w(o)}%" height="100%" /></svg>
      <b class="${o > u ? 'tO' : ''}">${show(o)}</b>
    </li>`;
}

function totals(g: GameResultRecord): string {
  const gold = g.goldU !== undefined && g.goldO !== undefined ? duel('Gold', g.goldU, g.goldO, kilo) : '';
  return `<ul class="du num">${duel('Kill', g.killsU ?? g.killsA, g.killsO ?? g.killsB)}${gold}${duel('Turret', g.uTurrets ?? 0, g.oTurrets ?? 0)}${duel('Turtle', g.uTurtles ?? 0, g.oTurtles ?? 0)}${duel('Lord', g.uLords ?? 0, g.oLords ?? 0)}</ul>`;
}

/** Who won each phase, and how much gold changed hands in it. */
function phases(g: GameResultRecord, s: Sides): string {
  const pw = g.phaseWinners;
  if (!pw) return '';
  const flow = g.goldFlow ?? [];
  const at = (sec: number): number => (flow.find((p) => p.sec >= sec) ?? flow[flow.length - 1])?.diff ?? 0;
  const length = flow.length ? flow[flow.length - 1].sec : g.mins * 60;
  const cell = (label: string, w: 'U' | 'O' | 'EVEN', swing: number, from: number): string => {
    if (length <= from) return `<div class="rp-phase"><span>${label}</span><b class="txt-sec">${L('Sudah selesai', 'Already over')}</b></div>`;
    const fits = w !== 'EVEN' && swing * (w === 'U' ? 1 : -1) >= 100;
    return `<div class="rp-phase rp-${w.toLowerCase()}"><span>${label}</span><b>${w === 'U' ? s.u : w === 'O' ? s.o : L('Seimbang', 'Even')}</b>${fits ? `<small class="num">+${kilo(swing)} gold</small>` : ''}</div>`;
  };
  return `<div class="rp-phases" aria-label="${L('Siapa unggul di tiap fase', 'Who led each phase')}">${cell(L('Awal', 'Early'), pw.early, at(360), 0)}${cell(L('Tengah', 'Mid'), pw.mid, at(720) - at(360), 360)}${cell(L('Akhir', 'Late'), pw.late, at(1e9) - at(720), 720)}</div>`;
}

export const flowOf = (g: GameResultRecord, s: Sides): string =>
  g.goldFlow && g.goldFlow.length > 1 ? goldFlow({ points: g.goldFlow, marks: g.goldMarks ?? [], sides: s, end: g.goldFlow[g.goldFlow.length - 1].sec }) : '';

/** The game at a glance: gold, phases, totals. */
export const gameSummary = (g: GameResultRecord, s: Sides): string => `<div class="gs">${flowOf(g, s)}${phases(g, s)}${totals(g)}</div>`;

// ===== What decided it =====

interface Weight {
  label: string;
  detail?: string;
  impact: number;
}

/** Bars from the middle towards the club that profited. */
function scales(list: Weight[], s: Sides): string {
  const top = Math.max(1, ...list.map((x) => Math.abs(x.impact)));
  return `
    <div class="sc-head"><b class="tU">${s.u}</b><span>${L('Menguntungkan siapa', 'Who it helped')}</span><b class="tO">${s.o}</b></div>
    <ul class="rp-list">${list
      .map((it) => {
        const w = (Math.abs(it.impact) / top) * 50;
        const even = Math.abs(it.impact) < 0.05;
        return `
      <li ${it.detail ? `title="${it.detail.replace(/"/g, '&quot;')}"` : ''}>
        <div><b>${it.label}</b><span class="num ${even ? 'txt-sec' : it.impact > 0 ? 'tU' : 'tO'}">${even ? L('Imbang', 'Even') : `${it.impact > 0 ? s.u : s.o} +${Math.abs(it.impact).toFixed(1)}`}</span></div>
        <svg class="sc-bar" aria-hidden="true"><rect class="du-bg" width="100%" height="100%" /><rect class="${it.impact > 0 ? 'gf-u' : 'gf-o'}" x="${it.impact > 0 ? (50 - w).toFixed(1) : 50}%" width="${w.toFixed(1)}%" height="100%" /><line x1="50%" x2="50%" y1="0" y2="100%" /></svg>
        ${it.detail ? `<small>${it.detail}</small>` : ''}
      </li>`;
      })
      .join('')}</ul>`;
}

export function reasons(g: GameResultRecord, s: Sides): string {
  const items = [...(g.tacticalBreakdown ?? [])].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)).slice(0, 5);
  return items.length ? scales(items.map((it) => ({ label: stripEmoji(L(it.labelId, it.labelEn)), detail: stripEmoji(L(it.detailId, it.detailEn)), impact: it.impact })), s) : '';
}

export function factorScales(g: GameResultRecord, s: Sides): string {
  if (!g.factors) return '';
  return scales(FACTOR_KEYS.filter((k) => g.factors![k] !== undefined).map((k) => ({ label: factorLabel(k), impact: g.factors![k]! })), s);
}

// ===== Player against player =====

/** Towards the player with the better rating. Four points apart fill one half. */
export function ratingBar(u: number | undefined, o: number | undefined): string {
  const d = u === undefined || o === undefined ? 0 : u - o;
  const w = Math.min(50, (Math.abs(d) / 4) * 50);
  return `<svg class="sc-bar pd-bar" aria-hidden="true"><rect class="du-bg" width="100%" height="100%" /><rect class="${d > 0 ? 'gf-u' : 'gf-o'}" x="${d > 0 ? (50 - w).toFixed(1) : 50}%" width="${w.toFixed(1)}%" height="100%" /><line x1="50%" x2="50%" y1="0" y2="100%" /></svg>`;
}

export const ratingCls = (v: number): string => (v >= 7.8 ? 'txt-win' : v < 6.4 ? 'txt-loss' : '');

export const playerDuelHead = (s: Sides): string => `<div class="pd pd-head" aria-hidden="true"><span></span><b class="tU">${s.u}</b><span>K/D/A</span><span>Rating</span><span></span><span>Rating</span><span>K/D/A</span><b class="tO">${s.o}</b></div>`;

/** One lane: both players with hero, score and rating. `name` and `extra` belong to our man, who may have changed since. */
export function playerDuel(role: Role, name: string, me: LivePlayerStat | null | undefined, foe: LivePlayerStat | null | undefined, extra = ''): string {
  const score = (p: LivePlayerStat | null | undefined): string => (p ? `${p.k}/${p.d}/${p.a}` : '–');
  const rate = (p: LivePlayerStat | null | undefined): string => (p ? `<b class="${ratingCls(p.rating)}">${p.rating.toFixed(1)}</b>` : '–');
  const hero = (p: LivePlayerStat | null | undefined, none: string): string => (p ? `<em class="${p.isSig ? 'txt-warn' : ''}" ${p.isSig ? `title="${L('Hero andalan', 'Signature hero')}"` : ''}>${p.heroName || '–'}</em>` : none);
  return `
    ${roleTag(role)}
    <span class="pd-man">${heroImage(me?.heroName ?? '', 30)}<span><b>${name}</b><small>${hero(me, L('Belum main', 'Did not play'))}${extra}</small></span></span>
    <span class="num pd-kda">${score(me)}</span>
    <span class="num pd-rate">${rate(me)}</span>
    ${ratingBar(me?.rating, foe?.rating)}
    <span class="num pd-rate">${rate(foe)}</span>
    <span class="num pd-kda">${score(foe)}</span>
    <span class="pd-man pd-foe"><span><b>${foe?.name ?? '–'}</b><small>${hero(foe, '–')}</small></span>${heroImage(foe?.heroName ?? '', 30)}</span>`;
}

export const playerDuels = (g: GameResultRecord, s: Sides): string =>
  `${playerDuelHead(s)}<ul class="pm-duels">${(g.pStats ?? []).map((p, i) => `<li class="pd">${playerDuel(p.role, p.name, p, g.oppPStats?.[i])}</li>`).join('')}</ul>`;
