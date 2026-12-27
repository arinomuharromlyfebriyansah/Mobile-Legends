import type { ActiveMatchState, ClubInfoSubTab, GameResultRecord, LiveGameState, PlanCategory } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { GAMEPLAN_OPTS, SHOUTS } from '../data/tactics';
import { openClubInfo } from '../engine/clubInfoEngine';
import { applyStaffAdvice, counterOption, getStaffAdvice } from '../engine/gameplanAdvice';
import {
  callTacticalTimeout,
  enterHeroDraft,
  finishMatchSeries,
  fmtClock,
  liveChangePlan,
  liveSkipToEnd,
  proceedToNextGame,
  proceedToNextGameAuto,
  quickDraftAndStartLive,
  setLiveSpeed,
  toggleLivePause,
  triggerShout
} from '../engine/liveMatch';
import { renderFactorList } from './analysisView';
import { renderGoldDiffChart } from './components/minimap2d';
import { heroImage } from './components/packImage';
import { roleTag, statBar } from './components/primitives';
import { teamPlate } from './components/scoreboard';
import { renderTile, renderTileEmpty } from './components/tile';
import { renderHeroDraftView } from './draftView';
import { guessFor, opponentReport } from '../engine/oppReport';
import { registerActions } from './events';
import { goldLead, liveNow, secondsTo, timelineEnd } from './liveStage';
import { icon, stripEmoji } from './icons';
import { clubName, paneCls, paneOf, paneTabs, seriesTitle, startPanes } from './matchLayout';
import { lineup, plan, renderPreMatch, resetPanels, talk, type Panel } from './prematchView';

let matchBindingsReady = false;

export function initMatchBindings(): void {
  if (matchBindingsReady) return;
  matchBindingsReady = true;

  registerActions({
    'match-open-club': (el) => {
      const clubId = el.dataset.club;
      const subTab = el.dataset.subtab as ClubInfoSubTab | undefined;
      if (clubId) openClubInfo(clubId, subTab);
    },
    'match-enter-draft': () => {
      enterHeroDraft();
    },
    'match-quick-draft': () => {
      quickDraftAndStartLive();
    },
    'match-toggle-pause': () => {
      toggleLivePause();
    },
    'match-decide': (el) => {
      const cat = el.dataset.cat as PlanCategory | undefined;
      const opt = el.dataset.opt;
      if (!cat || !opt || !STATE.livePaused) return;
      liveChangePlan(cat, opt);
      toggleLivePause();
    },
    'match-apply-advice': () => {
      if (!STATE.match) return;
      applyStaffAdvice(getStaffAdvice(STATE.match));
      requestRender();
    },
    'match-speed': (el) => {
      const speed = Number(el.dataset.speed);
      if (speed === 1 || speed === 2 || speed === 4 || speed === 8) {
        setLiveSpeed(speed);
      }
    },
    'match-toggle-autopause': () => {
      STATE.autoPause = !STATE.autoPause;
      requestRender();
    },
    'match-timeout': () => {
      callTacticalTimeout();
    },
    'match-skip': () => {
      liveSkipToEnd();
    },
    'match-shout': (el) => {
      const shoutId = el.dataset.shoutId;
      if (shoutId) triggerShout(shoutId);
    },
    'match-next-game': () => {
      proceedToNextGame();
    },
    'match-next-game-auto': () => {
      proceedToNextGameAuto();
    },
    'match-finish-series': () => {
      finishMatchSeries();
    }
  });
}

const gold = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${(Math.abs(v) / 1000).toFixed(1)}k`;

export function renderMatch(): string {
  const m = STATE.match;
  if (!m) return '';
  if (m.phase === 'PREMATCH') return renderPreMatch(m);
  if (m.phase === 'HERO_DRAFT') return renderHeroDraftView(m);
  resetPanels(m);
  if (m.phase === 'LIVE') return renderLiveMatch(m);
  if (m.phase === 'INTERMISSION') return renderIntermission(m);
  return renderSeriesEnd(m);
}

/** Small switch in a tile header between parts that share one place on a computer. */
function headSwitch(group: string, active: string, label: string, parts: [string, string][]): string {
  return `<div class="pm-segs mx-switch" role="group" data-tab-group="${group}" aria-label="${label}">${parts
    .map(([id, name]) => `<button type="button" class="btn-sm pm-seg ${active === id ? 'active' : ''}" data-action="mx-pane" data-tab-id="${id}" aria-pressed="${active === id}">${name}</button>`)
    .join('')}</div>`;
}

// ===== The game itself =====

function markerCode(raw: string): string {
  if (raw.includes('\u{1F422}')) return 'T';
  if (raw.includes('\u{1F409}')) return 'L';
  if (raw.includes('\u{1F3F0}')) return 'TW';
  if (raw.includes('\u{1F480}')) return 'WP';
  return stripEmoji(raw).slice(0, 2) || 'EV';
}

function liveRatingClass(rating: number): string {
  if (rating >= 7.8) return 'txt-win';
  if (rating < 6.4) return 'txt-loss';
  return 'txt-info';
}

function renderLiveTimelineSvg(live: LiveGameState, maxClock: number): string {
  const progPct = clamp((liveNow(live) / maxClock) * 100, 0, 100);
  const div6Pct = clamp((360 / maxClock) * 100, 0, 100);
  const div12Pct = clamp((720 / maxClock) * 100, 0, 100);
  const markers = live.markers.slice(-14);

  return `
    <div class="live-timeline-wrap" aria-label="${L('Linimasa Pertandingan', 'Match Timeline')}">
      <svg class="live-timeline-svg" width="100%" height="20" role="img" aria-label="${L(`Waktu pertandingan ${fmtClock(live.sec)}`, `Match time ${fmtClock(live.sec)}`)}">
        <rect class="tl-bg" x="0" y="0" width="100%" height="20" rx="4" />
        <rect class="tl-prog" data-live="progress" x="0" y="0" width="${progPct.toFixed(2)}%" height="20" />
        <line class="tl-div" x1="${div6Pct.toFixed(2)}%" y1="0" x2="${div6Pct.toFixed(2)}%" y2="20" />
        <line class="tl-div" x1="${div12Pct.toFixed(2)}%" y1="0" x2="${div12Pct.toFixed(2)}%" y2="20" />
        <line class="tl-playhead" data-live="playhead" x1="${progPct.toFixed(2)}%" y1="0" x2="${progPct.toFixed(2)}%" y2="20" />
        ${markers
          .map((mk) => {
            const xPct = clamp((mk.sec / maxClock) * 100, 3, 97).toFixed(2);
            const cls = mk.team === 'U' ? 'tl-mk-u' : 'tl-mk-o';
            return `<text class="tl-mk ${cls}" x="${xPct}%" y="14" text-anchor="middle">${markerCode(mk.icon)}</text>`;
          })
          .join('')}
      </svg>
    </div>
  `;
}

/** The plan category the current automatic pause is asking about, if any. */
const lateCounter = (m: ActiveMatchState): string | null => {
  const g = guessFor(opponentReport(m.opp), 'late');
  return g && g.sure !== 'LOW' ? counterOption('late', g.id) : null;
};

function pauseCategory(live: LiveGameState): PlanCategory | null {
  if (!live.pauseNotice) return null;
  if (live.pitState?.status === 'UPCOMING') return live.pitState.type === 'LORD' ? 'lord' : 'turtle';
  return live.sec === 720 ? 'late' : null;
}

/** The question at an automatic pause. It takes the place of the coach column, so nothing on screen moves. */
function decision(m: ActiveMatchState, live: LiveGameState, cat: PlanCategory): string {
  const title =
    cat === 'turtle'
      ? L(`Turtle ke-${live.nextTurtleIdx + 1} muncul 30 detik lagi`, `Turtle ${live.nextTurtleIdx + 1} spawns in 30 seconds`)
      : cat === 'lord'
        ? L('Lord muncul 30 detik lagi', 'Lord spawns in 30 seconds')
        : L('Masuk fase akhir', 'Entering the late game');
  const counter = cat === 'late' && m.gameNum === 1 ? lateCounter(m) : null;
  return renderTile({
    title,
    iconName: 'alert',
    size: 'full',
    accent: 'warn',
    cls: 'pm-col lv-act lv-ask pm-shown',
    body: `
      <p class="pm-note">${L('Pilih satu, pertandingan langsung lanjut.', 'Pick one and the game goes on.')}</p>
      <div class="pm-choices">
        ${GAMEPLAN_OPTS[cat]
          .map((o) => {
            const now = STATE.plan[cat] === o.id;
            const note = now ? `<em class="txt-info">${L('Rencana sekarang', 'Current plan')}</em>` : o.id === counter ? `<em class="txt-win">${L('Mengalahkan perkiraan analis', 'Beats what the analyst expects')}</em>` : '';
            return `
          <button type="button" class="opt-btn pm-choice ${now ? 'active' : ''}" data-action="match-decide" data-cat="${cat}" data-opt="${o.id}">
            <b>${stripEmoji(L(o.idName, o.enName))}${note}</b>
            <small>${stripEmoji(L(o.idDesc, o.enDesc))}</small>
          </button>`;
          })
          .join('')}
      </div>`
  });
}

/** What the objectives are doing right now, in a few words. */
function nextObjective(m: ActiveMatchState, live: LiveGameState): string {
  if (live.pitState) {
    const ps = live.pitState;
    const name = ps.type === 'LORD' ? 'Lord' : 'Turtle';
    const what =
      ps.status === 'UPCOMING'
        ? L(`muncul ${secondsTo(live, ps.spawnSec)} detik lagi`, `spawns in ${secondsTo(live, ps.spawnSec)}s`)
        : ps.status === 'DANCE1'
          ? L('sedang diperebutkan', 'is contested')
          : ps.status === 'DANCE2'
            ? L('mundur, siapkan sergapan', 'reset, ambush set')
            : L('sedang diserang', 'is under attack');
    return `<b class="txt-warn num">${name} ${what}</b>`;
  }
  if (live.lordMarch) {
    const ours = live.lordMarch.team === 'U';
    return `<b class="${ours ? 'tU' : 'tO'}">${L(`Lord ${ours ? m.uTeam.short : m.opp.short} menyerbu`, `${ours ? m.uTeam.short : m.opp.short} Lord push`)}</b>`;
  }
  const turtle = live.nextTurtleIdx < 3 ? [120, 240, 360][live.nextTurtleIdx] : 0;
  return turtle > live.sec
    ? `<span class="num">${L('Turtle berikutnya', 'Next Turtle')} <b>${fmtClock(turtle)}</b></span>`
    : `<span class="num">${L('Lord berikutnya', 'Next Lord')} <b>${fmtClock(live.nextLordSec)}</b></span>`;
}

function controls(m: ActiveMatchState): string {
  return `
    <div class="live-controls" role="toolbar" aria-label="${L('Kontrol pertandingan', 'Match controls')}">
      <button type="button" class="btn-sm lv-pause ${STATE.livePaused ? 'speed-btn active' : ''}" aria-pressed="${STATE.livePaused}" data-action="match-toggle-pause" aria-label="${STATE.livePaused ? L('Lanjut', 'Resume') : L('Jeda', 'Pause')}">${icon(STATE.livePaused ? 'play' : 'pause', 13)} <span class="lv-lbl">${STATE.livePaused ? L('Lanjut', 'Resume') : L('Jeda', 'Pause')}</span></button>
      <div class="live-speed-group" role="group" aria-label="${L('Kecepatan', 'Speed')}">
        ${([1, 2, 4, 8] as const).map((sp) => `<button type="button" class="btn-sm speed-btn num ${STATE.liveSpeed === sp ? 'active' : ''}" aria-pressed="${STATE.liveSpeed === sp}" data-action="match-speed" data-speed="${sp}">${sp}x</button>`).join('')}
      </div>
      <button type="button" class="btn-sm ${STATE.autoPause ? 'speed-btn active' : ''}" aria-pressed="${STATE.autoPause}" data-action="match-toggle-autopause" title="${L('Berhenti sendiri menjelang Turtle, Lord, dan fase akhir', 'Stops by itself before Turtle, Lord and the late game')}">${icon(STATE.autoPause ? 'bell' : 'bellOff', 13)} <span class="lv-lbl">${L('Jeda otomatis', 'Auto-pause')}</span></button>
      <button type="button" class="btn-sm" data-action="match-timeout" title="${m.timeoutUsed ? L('Timeout sudah dipakai di seri ini', 'The timeout of this series is used') : L('Sekali per seri: morale +6, stamina +4, tunggu teriakan berkurang 60 detik', 'Once per series: morale +6, stamina +4, shouts ready 60s sooner')}" ${m.timeoutUsed ? 'disabled' : ''}>${icon('clock', 13)} ${m.timeoutUsed ? `Timeout<span class="lv-lbl">${L(' terpakai', ' used')}</span>` : 'Timeout'}</button>
      <button type="button" class="btn-sm" data-action="match-skip">${icon('skipForward', 13)} <span class="lv-lbl">${L('Langsung ke hasil', 'Skip to result')}</span></button>
    </div>`;
}

function liveTop(m: ActiveMatchState, live: LiveGameState): string {
  const lead = goldLead(m, live.goldU, live.goldO);
  const facts = (who: 'u' | 'o'): string => {
    const u = who === 'u';
    const hp = u ? live.baseHpU : live.baseHpO;
    const f = (label: string, v: string | number): string => `<span>${label} <b>${v}</b></span>`;
    return `
      <div class="lv-facts lv-facts-${who} num">
        <span>Gold <b data-live="gold${u ? 'U' : 'O'}">${((u ? live.goldU : live.goldO) / 1000).toFixed(1)}k</b></span>
        ${f('Turret', u ? live.turretsU : live.turretsO)}
        ${f('Turtle', u ? live.turtlesU : live.turtlesO)}
        ${f('Lord', u ? live.lordsU : live.lordsO)}
        <span class="lv-base">Base ${statBar(hp, u ? 'info' : 'loss', `Base ${u ? m.uTeam.short : m.opp.short}`)}<b class="${hp <= 50 ? 'txt-warn' : ''}">${hp}%</b></span>
      </div>`;
  };
  return renderTile({
    title: `Game ${m.gameNum} · ${seriesTitle(m)}`,
    iconName: 'activity',
    size: 'full',
    accent: 'club',
    cls: 'pm-top',
    action: controls(m),
    body: `
      <div class="pm-board lv-board">
        <div>${teamPlate({ teamId: 'USER', nameHtml: clubName(m.uTeam.name), side: 'u', series: { won: m.uScore, needed: m.winsNeeded } })}</div>
        <div class="lv-score num" aria-label="${L('Skor kill', 'Kill score')}">
          <b class="tU"><i data-k="u${live.killsU}">${live.killsU}</i></b><span class="lv-clock" data-live="clock">${fmtClock(Math.floor(liveNow(live)))}</span><b class="tO"><i data-k="o${live.killsO}">${live.killsO}</i></b>
        </div>
        <div>${teamPlate({ teamId: m.opp.id, nameHtml: clubName(m.opp.name), side: 'o', series: { won: m.oScore, needed: m.winsNeeded } })}</div>
        ${facts('u')}
        <div class="lv-lead num" data-live="lead"><span class="${lead.tone}">${lead.text}</span></div>
        ${facts('o')}
      </div>
      ${renderLiveTimelineSvg(live, timelineEnd(live))}`
  });
}

function players(m: ActiveMatchState, live: LiveGameState): string {
  return `
    <ul class="lv-players">
      <li class="lv-player lv-player-head" aria-hidden="true"><span></span><span>${m.uTeam.short}</span><span>K/D/A</span><span>Rating</span><span>Rating</span><span>K/D/A</span><span>${m.opp.short}</span></li>
      ${live.pStats
        .map((p, i) => {
          const o = live.oppPStats?.[i];
          return `
        <li class="lv-player">
          ${roleTag(p.role)}
          <span class="lv-man">${heroImage(p.heroName ?? '', 30)}<span><b>${p.name}</b><small class="${p.isSig ? 'txt-warn' : ''}" ${p.isSig ? `title="${L('Hero andalan', 'Signature hero')}"` : ''}>${p.heroName || '–'}</small></span></span>
          <span class="num"><i data-k="${p.k}/${p.d}/${p.a}">${p.k}/${p.d}/${p.a}</i></span>
          <b class="num ${liveRatingClass(p.rating)}">${p.rating.toFixed(1)}</b>
          <b class="num txt-sec">${o ? o.rating.toFixed(1) : '–'}</b>
          <span class="num">${o ? `<i data-k="${o.k}/${o.d}/${o.a}">${o.k}/${o.d}/${o.a}</i>` : '–'}</span>
          <span class="lv-man lv-man-o"><span><b>${o?.name ?? '–'}</b><small>${o?.heroName || '–'}</small></span>${heroImage(o?.heroName ?? '', 30)}</span>
        </li>`;
        })
        .join('')}
    </ul>`;
}

function feed(live: LiveGameState): string {
  if (!live.feed.length) return renderTileEmpty(L('Menunggu aksi pertama.', 'Waiting for the first action.'));
  // Numbered from the oldest, so that a line keeps its name when a new one arrives above it
  const seen: Record<number, number> = {};
  const names = [...live.feed].reverse().map((ev) => `${ev.sec}-${(seen[ev.sec] = (seen[ev.sec] ?? 0) + 1)}`).reverse();
  return live.feed
    .map((ev, i) => `<div data-k="${names[i]}" class="ev ${ev.team} ${ev.big ? 'big' : ''}"><span class="ev-t">${fmtClock(ev.sec)}</span>${stripEmoji(ev.text)}${ev.chips?.length ? `<span class="ev-chips num">${ev.chips.map((c) => `<span>${c}</span>`).join('')}</span>` : ''}</div>`)
    .join('');
}

/** Why a shout is possible now, or when the next one is. */
function shoutWait(live: LiveGameState): string {
  const left = Math.ceil(live.shoutCd - (liveNow(live) - live.sec));
  return live.shoutsLeft <= 0 ? L('Jatah teriakan di game ini sudah habis.', 'No shouts left in this game.') : left > 0 ? L(`Bisa berteriak lagi ${left} detik lagi.`, `Next shout in ${left}s.`) : L('Pengaruhnya langsung terasa, tetapi hanya sebentar.', 'Works at once, but not for long.');
}

const shoutLine = (live: LiveGameState): string => `${shoutWait(live)} ${live.shoutsLeft > 0 ? L(`Sisa ${live.shoutsLeft}.`, `${live.shoutsLeft} left.`) : ''}`;

/** Texts that count seconds while the game runs, by their `data-live` name. */
export function liveLines(): Record<string, string> {
  const m = STATE.match;
  return m?.live ? { next: nextObjective(m, m.live), wait: shoutLine(m.live) } : {};
}

function shouts(live: LiveGameState): Panel {
  return {
    title: L('Teriakan pelatih', 'Touchline shouts'),
    iconName: 'megaphone',
    action: '',
    body: `
      <p class="pm-note num" data-live="wait">${shoutLine(live)}</p>
      <div class="pm-choices">
        ${SHOUTS.map((sh) => {
          const on = live.activeShout?.id === sh.id && live.sec <= live.activeShout.untilSec;
          return `<button type="button" class="opt-btn pm-choice ${on ? 'active' : ''}" data-action="match-shout" data-shout-id="${sh.id}" ${live.shoutCd > 0 || live.shoutsLeft <= 0 ? 'disabled' : ''}><b>${stripEmoji(L(sh.idName, sh.enName))}${on ? `<em class="txt-info">${L('Sedang berlaku', 'Working now')}</em>` : ''}</b><small>${stripEmoji(L(sh.idDesc, sh.enDesc))}</small></button>`;
        }).join('')}
      </div>`
  };
}

function coachColumn(m: ActiveMatchState, live: LiveGameState): string {
  const cat = pauseCategory(live);
  if (cat) return decision(m, live, cat);
  const pane = paneOf('live');
  const asked = Boolean(live.pauseNotice);
  const act = asked || pane === 'PLAN' ? 'PLAN' : 'SHOUT';
  const x = act === 'PLAN' ? plan(m, true) : shouts(live);
  return renderTile({
    ...x,
    size: 'full',
    cls: `pm-col lv-act ${asked ? 'lv-ask' : ''} ${asked || pane === act ? 'pm-shown' : ''}`,
    // Inside one plan row the way back matters more than the switch
    action: asked || x.action.includes('pm-edit') ? x.action : headSwitch('live', act, L('Arahan', 'Orders'), [['SHOUT', L('Teriakan', 'Shouts')], ['PLAN', L('Rencana', 'Plan')]]),
    body: asked
      ? `<div class="lv-notice"><span>${stripEmoji(live.pauseNotice!)}</span><button type="button" class="btn-primary btn-compact" data-action="match-toggle-pause">${icon('play', 13)} ${L('Lanjutkan', 'Resume')}</button></div>${x.body}`
      : x.body
  });
}

function renderLiveMatch(m: ActiveMatchState): string {
  const live = m.live!;
  startPanes('live', `${STATE.calDay}:${m.gameNum}`, 'MAP');
  startPanes('story', `${STATE.calDay}:${m.gameNum}`, 'FEED');
  const asked = Boolean(live.pauseNotice);
  const at = (id: string): string => (asked ? '' : paneCls('live', id));
  const story = paneOf('story');
  return `
    <div class="pm lv ${asked ? 'lv-asked' : ''}">
      ${liveTop(m, live)}
      <div class="pm-tabs">${paneTabs('live', L('Bagian pertandingan', 'Parts of the game'), [
        { id: 'MAP', label: L('Peta', 'Map') },
        { id: 'STATS', label: L('Pemain', 'Players') },
        { id: 'SHOUT', label: L('Teriakan', 'Shouts') },
        { id: 'PLAN', label: L('Rencana', 'Plan') }
      ])}</div>
      <div class="pm-cols lv-cols">
        ${renderTile({
          title: L('Peta', 'Map'),
          iconName: 'map',
          size: 'full',
          cls: `pm-col lv-map ${at('MAP')}`,
          action: `<span class="lv-next" data-live="next">${nextObjective(m, live)}</span>`,
          body: `<canvas id="liveMinimapCanvas" data-live="map" class="minimap-canvas" width="640" height="640" role="img" aria-label="${L('Peta pertandingan', 'Map of the game')}"></canvas>`
        })}
        <div class="lv-middle">
          ${renderTile({ title: L('Pemain', 'Players'), iconName: 'users', size: 'full', cls: `pm-col lv-stats ${at('STATS')}`, body: players(m, live) })}
          ${renderTile({
            title: story === 'GOLD' ? L('Selisih gold', 'Gold difference') : L('Jalannya game', 'Commentary'),
            iconName: story === 'GOLD' ? 'barChart' : 'message',
            size: 'full',
            cls: `pm-col lv-story ${at('MAP')}`,
            action: headSwitch('story', story, L('Jalannya game', 'Commentary'), [['FEED', L('Komentar', 'Feed')], ['GOLD', 'Gold']]),
            body: story === 'GOLD' ? `<div class="lv-gold">${renderGoldDiffChart(live.goldHistory || [], m.uTeam.short, m.opp.short, 580)}</div>` : `<div class="lv-feed">${feed(live)}</div>`
          })}
        </div>
        ${coachColumn(m, live)}
      </div>
    </div>`;
}

// ===== After a game =====

/** Why the last game went the way it did: the three phases, the biggest reasons, then what the coach noticed. */
function report(g: GameResultRecord, cls: string): string {
  const part = paneOf('report');
  const pw = g.phaseWinners;
  const phase = (label: string, w: 'U' | 'O' | 'EVEN'): string =>
    `<div class="rp-phase rp-${w.toLowerCase()}"><span>${label}</span><b>${w === 'U' ? L('Kita', 'Us') : w === 'O' ? L('Lawan', 'Them') : L('Seimbang', 'Even')}</b></div>`;
  const items = [...(g.tacticalBreakdown ?? [])].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)).slice(0, 5);
  const top = Math.max(1, ...items.map((x) => Math.abs(x.impact)));
  const why = `
    ${pw ? `<div class="rp-phases" aria-label="${L('Siapa unggul di tiap fase', 'Who led each phase')}">${phase(L('Awal', 'Early'), pw.early)}${phase(L('Tengah', 'Mid'), pw.mid)}${phase(L('Akhir', 'Late'), pw.late)}</div>` : ''}
    ${
      items.length
        ? `<ul class="rp-list">${items
            .map((it) => {
              const tone = Math.abs(it.impact) < 0.4 ? 'info' : it.impact > 0 ? 'win' : 'loss';
              return `<li title="${stripEmoji(L(it.detailId, it.detailEn)).replace(/"/g, '&quot;')}"><div><b>${stripEmoji(L(it.labelId, it.labelEn))}</b><span class="num ${tone === 'info' ? 'txt-sec' : `txt-${tone}`}">${it.impact > 0 ? '+' : it.impact < 0 ? '−' : ''}${Math.abs(it.impact).toFixed(1)}</span></div><small>${stripEmoji(L(it.detailId, it.detailEn))}</small>${statBar((Math.abs(it.impact) / top) * 100, tone, L(it.labelId, it.labelEn))}</li>`;
            })
            .join('')}</ul>`
        : renderTileEmpty(L('Belum ada laporan untuk game ini.', 'No report for this game.'))
    }`;
  const tips = g.tips ?? [];
  const notes = `
    ${tips.length ? `<div class="match-tips-list">${tips.map((tp) => `<div class="tip ${tp.cls}">${stripEmoji(tp.txt)}</div>`).join('')}</div>` : renderTileEmpty(L('Tidak ada catatan khusus untuk game ini.', 'No special notes for this game.'))}
    ${g.factors ? `<div class="lbl-sm rp-factors">${L('Semua faktor, plus berarti menguntungkan kita', 'All factors, plus means in our favour')}</div>${renderFactorList(g.factors)}` : ''}`;
  return renderTile({
    title: L(`Laporan Game ${g.g}`, `Game ${g.g} report`),
    iconName: 'barChart',
    size: 'full',
    cls: `pm-col rp ${cls}`,
    action: headSwitch('report', part, L('Isi laporan', 'Report'), [['WHY', L('Penyebab', 'Reasons')], ['NOTES', L('Catatan', 'Notes')]]),
    body: part === 'NOTES' ? notes : why
  });
}

function seriesBoard(m: ActiveMatchState, under: string, final = false): string {
  const won = m.uScore > m.oScore;
  return `
    <div class="pm-board">
      <div>${teamPlate({ teamId: 'USER', nameHtml: clubName(m.uTeam.name), side: 'u', muted: final && !won })}</div>
      <div class="mx-score num"><b class="${m.uScore >= m.oScore ? '' : 'is-behind'}">${m.uScore}</b><span>–</span><b class="${m.oScore >= m.uScore ? '' : 'is-behind'}">${m.oScore}</b></div>
      <div>${teamPlate({ teamId: m.opp.id, nameHtml: clubName(m.opp.name), side: 'o', muted: final && won })}</div>
    </div>
    <p class="mx-under num">${under}</p>`;
}

const gameFacts = (g: GameResultRecord): string =>
  [
    L(`${g.mins} menit`, `${g.mins} min`),
    `kill ${g.killsU ?? g.killsA}–${g.killsO ?? g.killsB}`,
    `gold ${gold(g.goldDiff ?? 0)}`,
    `Turtle ${g.uTurtles ?? 0}–${g.oTurtles ?? 0}`,
    `Lord ${g.uLords ?? 0}–${g.oLords ?? 0}`,
    `MVP ${stripEmoji(g.mvp)}`
  ].join(', ');

function renderIntermission(m: ActiveMatchState): string {
  const g = m.lastGame!;
  const key = `${STATE.calDay}:${m.gameNum}`;
  startPanes('break', key, 'REPORT');
  startPanes('report', `break:${key}`, 'WHY');
  const next = m.gameNum + 1;
  const decider = m.uScore === m.winsNeeded - 1 && m.oScore === m.winsNeeded - 1;
  const state = decider ? L('Game berikutnya penentuan', 'The next game decides it') : m.uScore > m.oScore ? L('Kita unggul', 'We lead') : m.uScore < m.oScore ? L('Kita tertinggal', 'We trail') : L('Seri imbang', 'Series level');
  const tone = decider ? 'gold' : m.uScore > m.oScore ? 'green' : m.uScore < m.oScore ? 'red' : 'cyan';
  const won = g.winner === 'USER';
  const mid = paneOf('break') === 'PLAN' ? 'PLAN' : 'LINEUP';
  const x = mid === 'PLAN' ? plan(m, true) : lineup(m, true);
  const switcher = headSwitch('break', mid, L('Persiapan game berikutnya', 'Preparing the next game'), [['LINEUP', L('Pemain', 'Players')], ['PLAN', L('Rencana', 'Plan')]]);
  return `
    <div class="pm br">
      ${renderTile({
        title: `${L('Jeda antar game', 'Between games')} · ${seriesTitle(m)}`,
        iconName: 'pause',
        size: 'full',
        accent: 'club',
        cls: 'pm-top',
        action: `
          <span class="pm-meta br-rest">${L('Stamina pulih: inti +4, cadangan +6', 'Stamina back: starters +4, bench +6')}</span>
          <span class="tag ${tone}">${state}</span>
          <button type="button" class="btn-sm" data-action="match-timeout" title="${L('Sekali per seri: morale +6, stamina +4', 'Once per series: morale +6, stamina +4')}" ${m.timeoutUsed ? 'disabled' : ''}>${icon('clock', 13)} ${m.timeoutUsed ? (m.timeoutActiveForGame ? L('Timeout berlaku', 'Timeout active') : L('Timeout terpakai', 'Timeout used')) : L('Pakai timeout', 'Use timeout')}</button>`,
        body: seriesBoard(m, `<b class="${won ? 'txt-win' : 'txt-loss'}">Game ${g.g} ${won ? L('menang', 'won') : L('kalah', 'lost')}</b>: ${gameFacts(g)}${g.enemyMvpHero ? `. <span class="txt-warn">${L(`Hero terbaik mereka ${g.enemyMvpHero}, layak di-ban`, `Their best hero was ${g.enemyMvpHero}, worth a ban`)}</span>` : ''}`)
      })}
      <div class="pm-tabs">${paneTabs('break', L('Bagian jeda', 'Parts of the break'), [
        { id: 'REPORT', label: L('Laporan', 'Report') },
        { id: 'LINEUP', label: L('Pemain', 'Players') },
        { id: 'PLAN', label: L('Rencana', 'Plan') },
        { id: 'TALK', label: L('Arahan', 'Talk') }
      ])}</div>
      <div class="pm-cols br-cols">
        ${report(g, paneCls('break', 'REPORT'))}
        ${renderTile({ ...x, title: x.title, action: x.action.includes('pm-edit') ? x.action : `${mid === 'LINEUP' ? x.action : ''}${switcher}`, size: 'full', cls: `pm-col ${paneCls('break', mid)}` })}
        ${renderTile({ ...talk(m, true), size: 'full', cls: `pm-col ${paneCls('break', 'TALK')}` })}
      </div>
      <div class="pm-go">
        <button type="button" class="btn-sm" data-action="match-next-game-auto">${icon('zap', 14)} ${L('Draft otomatis & main', 'Auto-draft & play')}</button>
        <button type="button" class="btn-primary" data-action="match-next-game">${icon('target', 15)} ${L(`Lanjut ke draft Game ${next}`, `Go to Game ${next} draft`)}</button>
      </div>
    </div>`;
}

function renderSeriesEnd(m: ActiveMatchState): string {
  const won = m.uScore > m.oScore;
  startPanes('end', `${STATE.calDay}`, 'GAMES');
  startPanes('report', `end:${STATE.calDay}`, 'WHY');
  const heroes = (list: string[] | undefined): string => (list ?? []).map((h) => `<span>${heroImage(h, 26)}${h}</span>`).join('');
  const games = m.games
    .map((g) => {
      const ours = g.winner === 'USER';
      return `
      <li class="se-game ${ours ? 'se-won' : 'se-lost'}">
        <div class="se-head"><b>Game ${g.g}</b><span class="tag ${ours ? 'green' : 'red'}">${ours ? L('Menang', 'Won') : L('Kalah', 'Lost')}</span><span class="num se-facts">${gameFacts(g)}</span></div>
        ${g.userHeroes?.length ? `<div class="se-heroes"><b class="tU">${m.uTeam.short}</b>${heroes(g.userHeroes)}</div><div class="se-heroes"><b class="tO">${m.opp.short}</b>${heroes(g.oppHeroes)}</div>` : ''}
        <p>${stripEmoji(g.moment)}</p>
      </li>`;
    })
    .join('');
  return `
    <div class="pm se">
      ${renderTile({
        title: `${L('Hasil akhir', 'Final result')} · ${seriesTitle(m)}`,
        iconName: 'trophy',
        size: 'full',
        accent: won ? 'club' : 'loss',
        cls: 'pm-top',
        action: `<span class="tag ${won ? 'green' : 'red'}">${won ? L('Menang', 'Won') : L('Kalah', 'Lost')}</span>`,
        body: seriesBoard(m, `<b class="${won ? 'txt-win' : 'txt-loss'}">${won ? L(`${clubName(m.uTeam.name)} memenangkan seri ini`, `${clubName(m.uTeam.name)} win the series`) : L(`${clubName(m.opp.name)} memenangkan seri ini`, `${clubName(m.opp.name)} win the series`)}</b>`, true)
      })}
      <div class="pm-tabs">${paneTabs('end', L('Bagian hasil', 'Parts of the result'), [
        { id: 'GAMES', label: L('Tiap game', 'Games') },
        { id: 'REPORT', label: L('Laporan', 'Report') }
      ])}</div>
      <div class="pm-cols se-cols">
        ${renderTile({ title: L('Tiap game', 'Game by game'), iconName: 'layers', size: 'full', cls: `pm-col ${paneCls('end', 'GAMES')}`, body: `<ul class="se-games">${games}</ul>` })}
        ${m.lastGame ? report(m.lastGame, paneCls('end', 'REPORT')) : ''}
      </div>
      <div class="pm-go">
        <button type="button" class="btn-primary" data-action="match-finish-series">${icon('check', 15)} ${L('Simpan hasil dan kembali', 'Save the result and go back')}</button>
      </div>
    </div>`;
}
