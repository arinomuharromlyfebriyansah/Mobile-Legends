import type {
  PlanCategory,
  ActiveMatchState,
  ClubInfoSubTab,
  GameResultRecord,
  LiveGameState,
  Player,
  TalkCategory
} from '../types';
import { L, t } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { talkQuote } from '../engine/teamTalk';
import { GAMEPLAN_OPTS, INDIV_TALKS, INTER_TALKS, optLabel, PRE_TALKS, SHOUTS } from '../data/tactics';
import { openClubInfo } from '../engine/clubInfoEngine';
import { applyStaffAdvice, counterOption, getStaffAdvice, VOD_REVEAL_LEVEL, type AdviceChange } from '../engine/gameplanAdvice';
import { ensureSeasonalPatch } from '../engine/heroDraft';
import {
  callTacticalTimeout,
  deliverIndivTalk,
  deliverInterTalk,
  deliverPreTalk,
  enterHeroDraft,
  finishMatchSeries,
  fmtClock,
  getCurrentPhase,
  liveChangePlan,
  liveSkipToEnd,
  proceedToNextGame,
  proceedToNextGameAuto,
  quickDraftAndStartLive,
  setLiveSpeed,
  swapStarterInMatch,
  toggleLivePause,
  triggerShout
} from '../engine/liveMatch';
import { checkImportQuota, natFlag } from '../engine/ovr';
import { calcUserTeamStats, effRating, getTacticalMatchup, moraleBadge } from '../engine/team';
import { renderGoldDiffChart } from './components/minimap2d';
import { ratingValue, roleTag, statBar, type StatBarTone } from './components/primitives';
import { heroImage, playerPhoto } from './components/packImage';
import { teamPlate } from './components/scoreboard';
import { renderTile, renderTileEmpty } from './components/tile';
import { renderHeroDraftView } from './draftView';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { renderGameplanEditor } from './seasonHub';
import { exPlayerNote } from './dramaView';
import { renderFactorList } from './analysisView';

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
    'match-pre-talk': (el) => {
      const talkId = el.dataset.talkId;
      if (talkId) deliverPreTalk(talkId);
    },
    'match-inter-talk': (el) => {
      const talkId = el.dataset.talkId;
      if (talkId) deliverInterTalk(talkId);
    },
    'match-indiv-talk': (el) => {
      const talkId = el.dataset.talkId;
      const isInter = el.dataset.isInter === '1';
      if (!talkId || typeof document === 'undefined') return;
      const sel = document.getElementById(isInter ? 'interIndivSlot' : 'preIndivSlot') as HTMLSelectElement | null;
      const slot = sel ? parseInt(sel.value, 10) : 0;
      if (!Number.isNaN(slot)) {
        deliverIndivTalk(slot, talkId, isInter);
      }
    },
    'match-swap-starter': (el) => {
      const starter = Number(el.dataset.starter);
      const sub = Number(el.dataset.sub);
      if (!Number.isNaN(starter) && !Number.isNaN(sub)) {
        swapStarterInMatch(starter, sub);
      }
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
    'match-toggle-detail': (el) => {
      const key = el.dataset.detail as DetailKey | undefined;
      if (!key) return;
      if (openDetails.has(key)) openDetails.delete(key);
      else openDetails.add(key);
      requestRender();
      document.querySelector<HTMLElement>(`[data-action="match-toggle-detail"][data-detail="${key}"]`)?.focus({ preventScroll: true });
    },
    'match-apply-advice': () => {
      if (!STATE.match) return;
      applyStaffAdvice(getStaffAdvice(STATE.match));
      requestRender();
    },
    'match-speed': (el) => {
      const speed = Number(el.dataset.speed);
      if (speed === 1 || speed === 2 || speed === 4) {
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

type DetailKey = 'plan' | 'indiv';

/** Which optional sections are expanded; reset for every new series. */
const openDetails = new Set<DetailKey>();
let detailsFor: ActiveMatchState | null = null;
let lastPauseKey = '';
/** Kill score at the previous render, to animate only the side that just scored. */
let lastKills = { key: '', u: 0, o: 0 };

/** When the live game pauses for a decision, make sure the choices are on screen. */
export function revealPausePrompt(): void {
  const m = STATE.match;
  const live = m?.phase === 'LIVE' ? m.live : null;
  if (!m || !live?.pauseNotice) return;
  const key = `${m.gameNum}:${live.sec}`;
  if (key === lastPauseKey) return;
  lastPauseKey = key;
  const el = document.getElementById('livePausePrompt');
  if (!el) return;
  const box = el.getBoundingClientRect();
  if (box.top < 60 || box.bottom > window.innerHeight) window.scrollBy({ top: box.top - 68 });
}

/** The plan category the current automatic pause is asking about, if any. */
function pauseCategory(live: LiveGameState): PlanCategory | null {
  if (!live.pauseNotice) return null;
  if (live.pitState?.status === 'UPCOMING') return live.pitState.type === 'LORD' ? 'lord' : 'turtle';
  return live.sec === 720 ? 'late' : null;
}

function renderPausePrompt(m: ActiveMatchState, live: LiveGameState): string {
  if (!live.pauseNotice) return '';
  const cat = pauseCategory(live);
  if (!cat) {
    return `
      <div class="live-pause-banner" id="livePausePrompt">
        <span class="txt-warn txt-bold">${icon('alert', 14)} ${stripEmoji(live.pauseNotice)}</span>
        <button type="button" class="btn-primary btn-compact" data-action="match-toggle-pause">
          ${icon('play', 13)} ${L('Lanjutkan Match', 'Resume Match')}
        </button>
      </div>
    `;
  }

  const title =
    cat === 'turtle'
      ? L(`Turtle ke-${live.nextTurtleIdx + 1} muncul 30 detik lagi`, `Turtle ${live.nextTurtleIdx + 1} spawns in 30 seconds`)
      : cat === 'lord'
        ? L('Lord muncul 30 detik lagi', 'Lord spawns in 30 seconds')
        : L('Masuk late game', 'Entering late game');
  const counter = cat === 'late' && m.scoutLevel >= VOD_REVEAL_LEVEL && m.gameNum === 1 ? counterOption('late', m.enemyPlan.late) : null;

  return `
    <section class="live-decision" id="livePausePrompt" aria-labelledby="liveDecisionTitle">
      <div class="live-decision-head">
        <h3 id="liveDecisionTitle">${icon('alert', 16)} ${title}</h3>
        <span class="txt-sec">${L('Pilih satu, match langsung lanjut.', 'Pick one and the match resumes.')}</span>
      </div>
      <div class="live-decision-opts">
        ${GAMEPLAN_OPTS[cat]
          .map((o) => {
            const isCurrent = STATE.plan[cat] === o.id;
            const note = isCurrent
              ? L('Rencana sekarang', 'Current plan')
              : o.id === counter
                ? L('Unggul lawan rencana mereka', 'Beats their plan')
                : '';
            return `
          <button type="button" class="opt-btn live-decision-btn ${isCurrent ? 'active' : ''}" data-action="match-decide" data-cat="${cat}" data-opt="${o.id}">
            <b>${stripEmoji(L(o.idName, o.enName))}</b>
            <small>${stripEmoji(L(o.idDesc, o.enDesc))}</small>
            ${note ? `<span class="live-decision-note ${isCurrent ? 'txt-info' : 'txt-win'}">${note}</span>` : ''}
          </button>`;
          })
          .join('')}
      </div>
    </section>
  `;
}

function detailToggle(key: DetailKey, closedLabel: string, openLabel: string): string {
  const open = openDetails.has(key);
  return `<button type="button" class="btn-sm" data-action="match-toggle-detail" data-detail="${key}" aria-expanded="${open}">
    ${open ? openLabel : closedLabel} ${icon(open ? 'x' : 'chevronDown', 13)}
  </button>`;
}

function planName(cat: PlanCategory, id: string): string {
  return stripEmoji(optLabel(cat, id));
}

function adviceText(c: AdviceChange): { label: string; change: string; why: string } {
  if (c.kind === 'stance') {
    return {
      label: L('Gaya main', 'Stance'),
      change: t('styles')[c.to].name,
      why: L(`unggul lawan ${t('styles')[c.vs].name}`, `beats ${t('styles')[c.vs].name}`)
    };
  }
  if (c.kind === 'focus') {
    const pts = Math.abs(c.lead).toFixed(1);
    return {
      label: L('Fokus lane', 'Focus lane'),
      change: c.to,
      why:
        c.lead >= 0
          ? L(`lane ini unggul ${pts} poin dari lawan`, `we lead this lane by ${pts}`)
          : L(`selisih terkecil dari lawan (${pts} poin)`, `smallest gap to them (${pts})`)
    };
  }
  return {
    label: c.kind === 'early' ? L('Fase awal', 'Early') : c.kind === 'mid' ? L('Fase tengah', 'Mid') : L('Fase akhir', 'Late'),
    change: planName(c.kind, c.to),
    why: L(`unggul lawan ${planName(c.kind, c.vs)}`, `beats ${planName(c.kind, c.vs)}`)
  };
}

/** One-glance gameplan: current choices, optional staff suggestion, full editor on demand. */
function renderPlanTile(title: string, advice: AdviceChange[] | null, helper = ''): string {
  const rows: [string, string][] = [
    [L('Gaya main', 'Stance'), t('styles')[STATE.stance].name],
    [L('Fokus lane', 'Focus lane'), STATE.focusRole],
    [L('Fase awal', 'Early'), planName('early', STATE.plan.early)],
    [L('Fase tengah', 'Mid'), planName('mid', STATE.plan.mid)],
    [L('Fase akhir', 'Late'), planName('late', STATE.plan.late)],
    ['Turtle', planName('turtle', STATE.plan.turtle)],
    ['Lord', planName('lord', STATE.plan.lord)]
  ];
  const adviceHtml =
    advice === null
      ? ''
      : advice.length === 0
        ? `<p class="plan-advice-ok">${icon('check', 14)} ${L('Staf setuju dengan rencana ini.', 'Your staff agree with this plan.')}</p>`
        : `
      <div class="plan-advice">
        <div class="plan-advice-head">
          <h3>${L('Saran staf', 'Staff suggestion')}</h3>
          <button type="button" class="btn-sm" data-action="match-apply-advice">${icon('check', 13)} ${L('Pakai saran', 'Use suggestion')}</button>
        </div>
        <ul>
          ${advice
            .map((c) => {
              const a = adviceText(c);
              return `<li><span class="txt-sec">${a.label}:</span> <b>${a.change}</b>, ${a.why}</li>`;
            })
            .join('')}
        </ul>
      </div>`;

  return renderTile({
    title,
    iconName: 'map',
    action: detailToggle('plan', L('Ubah rencana', 'Change plan'), L('Tutup detail', 'Close details')),
    body: `
      ${helper ? `<p class="match-helper-text">${helper}</p>` : ''}
      <dl class="plan-summary">
        ${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
      </dl>
      ${adviceHtml}
      ${openDetails.has('plan') ? `<div class="plan-detail">${renderGameplanEditor(false)}</div>` : ''}
    `
  });
}

function renderStickyCta(main: string, quick: string): string {
  return `<div class="match-sticky-cta"><div class="match-cta-bar">${main}${quick}</div></div>`;
}

export function renderMatch(): string {
  const m = STATE.match;
  if (!m) return '';
  if (detailsFor !== m) {
    detailsFor = m;
    openDetails.clear();
    lastPauseKey = '';
  }
  if (m.phase === 'PREMATCH') return renderPreMatch(m);
  if (m.phase === 'HERO_DRAFT') return renderHeroDraftView(m);
  if (m.phase === 'LIVE') return renderLiveMatch(m);
  if (m.phase === 'INTERMISSION') return renderIntermission(m);
  return renderSeriesEnd(m);
}

function markerCode(raw: string): string {
  if (raw.includes('\u{1F422}')) return 'T';
  if (raw.includes('\u{1F409}')) return 'L';
  if (raw.includes('\u{1F3F0}')) return 'TW';
  if (raw.includes('\u{1F480}')) return 'WP';
  return stripEmoji(raw).slice(0, 2) || 'EV';
}

function stamTextClass(stam: number): string {
  if (stam >= 75) return 'txt-win';
  if (stam >= 55) return 'txt-warn';
  return 'txt-loss';
}

function moraleTextClass(cls: string): string {
  if (cls === 'green') return 'txt-win';
  if (cls === 'red') return 'txt-loss';
  if (cls === 'gold') return 'txt-warn';
  if (cls === 'cyan') return 'txt-info';
  return 'txt-sec';
}

function liveRatingClass(rating: number): string {
  if (rating >= 7.8) return 'txt-win';
  if (rating < 6.4) return 'txt-loss';
  return 'txt-info';
}

function renderLiveTimelineSvg(live: LiveGameState, maxClock: number): string {
  const progPct = clamp((live.sec / maxClock) * 100, 0, 100);
  const div5Pct = clamp((300 / maxClock) * 100, 0, 100);
  const div12Pct = clamp((720 / maxClock) * 100, 0, 100);
  const markers = live.markers.slice(-14);

  return `
    <div class="live-timeline-wrap" aria-label="${L('Linimasa Pertandingan', 'Match Timeline')}">
      <svg class="live-timeline-svg" width="100%" height="24" role="img" aria-label="${L(`Waktu pertandingan ${fmtClock(live.sec)}`, `Match time ${fmtClock(live.sec)}`)}">
        <rect class="tl-bg" x="0" y="0" width="100%" height="24" rx="4" />
        <rect class="tl-prog" x="0" y="0" width="${progPct.toFixed(2)}%" height="24" />
        <line class="tl-div" x1="${div5Pct.toFixed(2)}%" y1="0" x2="${div5Pct.toFixed(2)}%" y2="24" />
        <line class="tl-div" x1="${div12Pct.toFixed(2)}%" y1="0" x2="${div12Pct.toFixed(2)}%" y2="24" />
        <line class="tl-playhead" x1="${progPct.toFixed(2)}%" y1="0" x2="${progPct.toFixed(2)}%" y2="24" />
        ${markers
          .map((mk) => {
            const xPct = clamp((mk.sec / maxClock) * 100, 3, 97).toFixed(2);
            const cls = mk.team === 'U' ? 'tl-mk-u' : 'tl-mk-o';
            return `<text class="tl-mk ${cls}" x="${xPct}%" y="15.5" text-anchor="middle">${markerCode(mk.icon)}</text>`;
          })
          .join('')}
      </svg>
    </div>
  `;
}

function renderPreMatch(m: ActiveMatchState): string {
  const uStats = calcUserTeamStats();
  const ep = m.enemyPlan;
  const tac = getTacticalMatchup(STATE.stance, ep.stance);
  const scoutOk = m.scoutLevel >= 40;
  const patch = ensureSeasonalPatch();
  const subs = STATE.roster.slice(5).filter((p): p is Player => p !== null);
  const quota = checkImportQuota(STATE.roster);

  const heroTile = renderTile({
    title: `${L('Persiapan laga', 'PRE-MATCH BRIEFING')} · ${m.label} (Bo${m.bestOf})`,
    iconName: 'megaphone',
    size: 'full',
    accent: 'club',
    action: `<span class="txt-sec match-coach-meta">Coach: <span class="txt-bold">${STATE.coach?.name ?? '–'}</span>${STATE.coach?.tag ? ` (${STATE.coach.tag})` : ''}</span>`,
    body: `
      <div class="po-meta-strip">
        <span>${icon('map', 12)} <span class="txt-bold">${L(m.mapMechanic.nameId, m.mapMechanic.nameEn)}</span></span>
        <span class="txt-muted">·</span>
        <span>${icon('flask', 12)} ${patch.version}</span>
        <span class="txt-muted">·</span>
        <span class="tag ${tac.bonus > 0 ? 'green' : tac.bonus < 0 ? 'red' : ''}">${stripEmoji(tac.note)}</span>
      </div>

      <div class="scoreboard-big match-pre-scoreboard">
        <div class="sb-side">
          ${teamPlate({ teamId: 'USER', nameHtml: m.uTeam.name, side: 'u' })}
          <div class="sb-sub num">${t('power')} ${ratingValue(uStats.total)} · ${t('styles')[STATE.stance].name}</div>
        </div>
        <div class="score-num sb-vs">VS</div>
        <div class="sb-side sb-side-right">
          ${teamPlate({
            teamId: m.opp.id,
            nameHtml: `<button type="button" class="link-btn match-opp-link" data-action="match-open-club" data-club="${m.opp.id}" data-subtab="TACTICS">${m.opp.name}</button>`,
            side: 'o'
          })}
          <div class="sb-sub num">${t('power')} ${ratingValue(m.opp.power)} · ${t('styles')[ep.stance].name}</div>
        </div>
      </div>

      <div class="match-vod-strip ${scoutOk ? 'vod-open' : ''}">
        ${icon('eye', 13)}
        ${
          scoutOk
            ? `<span><span class="txt-win txt-bold">${L('VOD Terbuka:', 'VOD Revealed:')}</span> ${L('Awal', 'Early')}: ${stripEmoji(optLabel('early', ep.early))} · ${L('Tengah', 'Mid')}: ${stripEmoji(optLabel('mid', ep.mid))} · ${L('Akhir', 'Late')}: ${stripEmoji(optLabel('late', ep.late))} · Lord: ${stripEmoji(optLabel('lord', ep.lord))}</span>`
            : `<span class="txt-sec">Scouting <span class="num txt-bold">${m.scoutLevel}%</span> — ${L('Pola lawan masih samar (butuh ≥40% untuk membuka VOD)', 'Enemy calls hidden (requires ≥40% to reveal VOD)')}</span>`
        }
      </div>
      ${exPlayerNote(m.opp)}
    `
  });

  const talkTile = renderTile({
    title: L('Arahan sebelum laga (opsional)', 'Team talk (optional)'),
    iconName: 'message',
    body: `
      ${
        !m.preTalkDone
          ? `
        <div class="talk-grid prematch-talks">
          ${PRE_TALKS.map(
            (tk) => `
            <button type="button" class="opt-btn" data-action="match-pre-talk" data-talk-id="${tk.id}">
              <b>${L(tk.idName, tk.enName)}</b>
              <small>${talkQuote(m, tk)}</small>
            </button>
          `
          ).join('')}
        </div>
      `
          : `
        <div class="match-callout callout-win">
          <span class="txt-bold">${L('Arahan tersampaikan', 'Team Talk Delivered')}</span>
          <span class="txt-sec">${L('Yang terlihat di ruang ganti:', 'Locker room player reactions:')}</span>
        </div>
        <div class="match-react-list">
          ${m.preTalkReactions
            .map(
              (r) => `
            <div class="react react-note">
              <span class="match-row-identity">${roleTag(r.slot)} <span class="txt-bold">${r.name}</span></span>
              ${r.moodTxt ? `<span class="react-text">${r.moodTxt}</span>` : ''}
              <span class="num match-react-val ${moraleTextClass(r.cls)}">Morale ${r.delta >= 0 ? '+' : ''}${r.delta}${r.extra ? ` · ${r.extra}` : ''}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
      }

      ${
        !m.indivTalkUsed
          ? `
        <div class="prematch-indiv-toggle">${detailToggle('indiv', L('Bicara ke satu pemain', 'Talk to one player'), L('Tutup', 'Close'))}</div>
      `
          : ''
      }
      ${
        !m.indivTalkUsed && openDetails.has('indiv')
          ? `
        <div class="indiv-talk-bar">
          <select id="preIndivSlot" class="indiv-talk-select" aria-label="${L('Pilih pemain untuk bicara berdua', 'Select player for individual talk')}">
            ${STATE.roster.map((p, i) => `<option value="${i}">${i < 5 ? ROLES[i] : 'SUB'}: ${p?.baseName ?? ''} (Morale ${p?.morale ?? 74})</option>`).join('')}
          </select>
          <div class="indiv-talk-btns">
            ${INDIV_TALKS.map(
              (tk) =>
                `<button type="button" class="btn-sm" data-action="match-indiv-talk" data-talk-id="${tk.id}" data-is-inter="0">${stripEmoji(L(tk.idName, tk.enName))}</button>`
            ).join('')}
          </div>
        </div>
      `
          : ''
      }
    `
  });

  const lineupTile = renderTile({
    title: L('Susunan pemain', 'Starting Lineup & Bench'),
    iconName: 'users',
    action: `<span class="tag ${quota.ok ? 'cyan' : 'red'} num">${quota.starterForeign}/2 Imports</span>`,
    body: `
      <div class="match-bench-strip">
        <span class="txt-muted">${L('Cadangan:', 'Bench:')}</span>
        ${
          subs.length
            ? subs
                .map(
                  (s, si) =>
                    `<span class="match-bench-item num"><span class="txt-bold">S${si + 1}:</span> ${natFlag(s.nationality)} <span class="txt-bold">${s.baseName}</span> <span class="txt-sec">(${s.role} · ${L('Kondisi', 'Form')} ${Math.round(effRating(s))} · <span class="${stamTextClass(s.stamina ?? 92)}">${s.stamina ?? 92}%</span>)</span></span>`
                )
                .join('')
            : `<span class="txt-sec">${L('Kosong (promosikan dari MDL Academy di halaman Taktik)', 'None (promote from MDL Academy on the Tactics page)')}</span>`
        }
      </div>

      <div class="match-lineup-list">
        ${STATE.roster
          .slice(0, 5)
          .map((p, i) => {
            if (!p) return '';
            const stam = p.stamina ?? 92;
            const mb = moraleBadge(p.morale ?? 74);
            return `
              <div class="match-lineup-row">
                <div class="match-row-identity">
                  ${roleTag(ROLES[i])}
                  ${natFlag(p.nationality)}
                  ${playerPhoto(p.baseName)}
                  <span class="txt-bold">${p.baseName}</span>
                </div>
                <div class="match-lineup-stats num">
                  <span>${L('Kondisi', 'Form')} ${ratingValue(effRating(p))}</span>
                  <span class="match-stam-cell">
                    ${statBar(stam, 'auto', `Stamina ${p.baseName}`)}
                    <span class="${stamTextClass(stam)}">${stam}%</span>
                  </span>
                  <span class="match-morale-txt ${moraleTextClass(mb.cls)}">${mb.txt}</span>
                </div>
                <div class="match-sub-actions">
                  ${subs
                    .map(
                      (s, si) => `
                    <button
                      type="button"
                      class="btn-sm match-sub-btn ${s.role === ROLES[i] ? 'match-sub-fit' : ''}"
                      data-action="match-swap-starter"
                      data-starter="${i}"
                      data-sub="${5 + si}"
                      title="${L(`Tukar ${p.baseName} dengan ${s.baseName}`, `Swap ${p.baseName} with ${s.baseName}`)}"
                    >${icon('swap', 11)} S${si + 1}</button>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
  });

  const planTile = renderPlanTile(L('Rencana main', 'Gameplan'), getStaffAdvice(m));

  return `
    <div class="match-stack has-sticky-cta">
      <div class="tile-grid">
        ${heroTile}
      </div>
      <div class="grid-prematch">
        <div class="match-col-stack">
          ${planTile}
        </div>
        <div class="match-col-stack">
          ${talkTile}
          ${lineupTile}
        </div>
      </div>
      ${renderStickyCta(
        `<button type="button" class="btn-primary match-cta-main" data-action="match-enter-draft">${icon('target', 15)} ${L('Lanjut ke draft hero', 'Go to hero draft')}</button>`,
        `<button type="button" class="btn-sm match-cta-sec" data-action="match-quick-draft">${icon('zap', 14)} ${L('Draft otomatis & main', 'Auto-draft & play')}</button>`
      )}
    </div>
  `;
}

function renderLiveMatch(m: ActiveMatchState): string {
  const live = m.live!;
  const phase = getCurrentPhase(live.sec);
  const killsKey = `${m.gameNum}`;
  const popU = lastKills.key === killsKey && live.killsU > lastKills.u;
  const popO = lastKills.key === killsKey && live.killsO > lastKills.o;
  lastKills = { key: killsKey, u: live.killsU, o: live.killsO };
  const goldDiff = live.goldU - live.goldO;
  const goldPct = clamp(50 + goldDiff / 240, 10, 90);
  const maxClock = Math.max(1260, live.sec + 60);
  const phaseLabel =
    phase === 'early'
      ? L('EARLY GAME', 'EARLY GAME')
      : phase === 'mid'
        ? L('MID GAME', 'MID GAME')
        : L('LATE GAME', 'LATE GAME');

  const pitBox = (() => {
    if (live.pitState) {
      const ps = live.pitState;
      const isLord = ps.type === 'LORD';
      const stTxt =
        ps.status === 'UPCOMING'
          ? L(`SPAWN ${ps.spawnSec - live.sec}s`, `SPAWNS IN ${ps.spawnSec - live.sec}s`)
          : ps.status === 'DANCE1'
            ? 'DANCE: ZONING'
            : ps.status === 'DANCE2'
              ? 'RESET & AMBUSH'
              : 'ACTIVE IN PIT';
      return `
        <div class="obj-cell live-obj-cell obj-cell-warn">
          <div class="lbl">${isLord ? 'LORD PIT' : 'TURTLE PIT'}</div>
          <div class="val num txt-warn live-obj-single">${stTxt}</div>
        </div>
      `;
    }
    if (live.lordMarch) {
      const marchCls = live.lordMarch.team === 'U' ? 'obj-cell-info' : 'obj-cell-loss';
      const teamCls = live.lordMarch.team === 'U' ? 'tU' : 'tO';
      return `
        <div class="obj-cell live-obj-cell ${marchCls}">
          <div class="lbl">LORD MARCH</div>
          <div class="val live-obj-single ${teamCls}">${live.lordMarch.team === 'U' ? m.uTeam.short : m.opp.short} SIEGE</div>
        </div>
      `;
    }
    const nextT = live.nextTurtleIdx < 3 ? [120, 240, 360][live.nextTurtleIdx] : null;
    const nextSec = nextT && nextT > live.sec ? nextT : live.nextLordSec;
    const nextName = nextT && nextT > live.sec ? L('Turtle Berikutnya', 'Next Turtle') : L('Lord Berikutnya', 'Next Lord');
    return `
      <div class="obj-cell live-obj-cell">
        <div class="lbl">${nextName}</div>
        <div class="val num live-obj-single">${fmtClock(nextSec)}</div>
      </div>
    `;
  })();

  const timeoutTitle = m.timeoutUsed
    ? L('Timeout sudah dipakai di seri ini', 'Tactical Timeout already used this series (max 1x per series)')
    : L('Panggil timeout: morale +6, stamina +4, jeda teriakan berkurang 60 detik', 'Call Tactical Timeout (+6 Morale, +4% Stamina, Shout CD -60s)');

  const liveControls = `
    <div class="live-controls" role="toolbar" aria-label="${L('Kontrol Simulasi Match', 'Match Simulation Controls')}">
      <button
        type="button"
        class="btn-sm ${STATE.livePaused ? 'speed-btn active' : ''}"
        aria-pressed="${STATE.livePaused ? 'true' : 'false'}"
        data-action="match-toggle-pause"
      >
        ${STATE.livePaused ? `${icon('play', 13)} ${L('Lanjut', 'Resume')}` : `${icon('pause', 13)} ${L('Jeda', 'Pause')}`}
      </button>
      <div class="live-speed-group" role="group" aria-label="${L('Kecepatan Simulasi', 'Simulation Speed')}">
        ${([1, 2, 4] as const)
          .map(
            (sp) => `
          <button
            type="button"
            class="btn-sm speed-btn num ${STATE.liveSpeed === sp ? 'active' : ''}"
            aria-pressed="${STATE.liveSpeed === sp ? 'true' : 'false'}"
            data-action="match-speed"
            data-speed="${sp}"
          >${sp}x</button>
        `
          )
          .join('')}
      </div>
      <button
        type="button"
        class="btn-sm ${STATE.autoPause ? 'speed-btn active' : ''}"
        aria-pressed="${STATE.autoPause ? 'true' : 'false'}"
        data-action="match-toggle-autopause"
        title="${L('Otomatis jeda saat momen objektif penting', 'Auto-pause on major objective moments')}"
      >
        ${STATE.autoPause ? icon('bell', 13) : icon('bellOff', 13)} Auto-Pause
      </button>
      <button
        type="button"
        class="btn-sm"
        data-action="match-timeout"
        title="${timeoutTitle}"
        ${m.timeoutUsed ? 'disabled' : ''}
      >
        ${icon('clock', 13)} ${m.timeoutUsed ? L('Timeout Terpakai', 'Timeout Used') : L('Timeout (1x)', 'Timeout (1x)')}
      </button>
      <button type="button" class="btn-sm" data-action="match-skip">
        ${icon('skipForward', 13)} ${L('Skip', 'Skip')}
      </button>
    </div>
  `;

  const hudTile = renderTile({
    title: `LIVE · ${m.label} · G${m.gameNum} (Bo${m.bestOf})`,
    iconName: 'activity',
    size: 'full',
    accent: 'club',
    cls: 'live-hud-tile',
    action: liveControls,
    body: `
      <div class="live-meta-bar">
        <span class="live-status-pill">
          <span class="live-dot" aria-hidden="true"></span>
          <span>${L(live.mapMechanic.nameId, live.mapMechanic.nameEn)}</span>
        </span>
        <span class="txt-muted">·</span>
        <span class="num ${live.draftAdvantage >= 0.4 ? 'txt-win' : live.draftAdvantage <= -0.4 ? 'txt-loss' : 'txt-sec'}">
          Draft ${live.draftAdvantage >= 0 ? '+' : ''}${live.draftAdvantage.toFixed(1)}
        </span>
        <span class="txt-muted">·</span>
        <span class="txt-sec num">${L('Seri', 'Series')} ${m.uTeam.short} ${m.uScore} – ${m.oScore} ${m.opp.short}</span>
      </div>

      ${renderPausePrompt(m, live)}

      <div class="live-scoreboard">
        <div class="live-sb-team">
          ${teamPlate({ teamId: 'USER', nameHtml: m.uTeam.name, side: 'u', series: { won: m.uScore, needed: m.winsNeeded } })}
          <div class="live-sb-metrics num">
            <span class="live-metric-fixed">Base HP <span class="txt-bold ${live.baseHpU > 50 ? 'txt-win' : 'txt-loss'}">${live.baseHpU}%</span></span>
            <span class="txt-muted">·</span>
            <span class="live-metric-fixed">Gold <span class="txt-bold">${(live.goldU / 1000).toFixed(1)}k</span></span>
          </div>
          ${statBar(live.baseHpU, 'info', `${m.uTeam.short} base HP`)}
        </div>

        <div class="live-sb-center">
          <div class="live-clock-box num">
            <span class="live-phase-lbl">${phaseLabel}</span>
            <span class="live-clock-val">${fmtClock(live.sec)}</span>
          </div>
          <div class="live-kills-row num" aria-label="${L('Skor Kill', 'Kill Score')}">
            <span class="live-kill-num live-kill-u ${popU ? 'score-pop' : ''}">${live.killsU}</span>
            <span class="live-kill-sep">–</span>
            <span class="live-kill-num live-kill-o ${popO ? 'score-pop' : ''}">${live.killsO}</span>
          </div>
          <div class="live-gold-diff num ${goldDiff >= 0 ? 'tU' : 'tO'}">
            Gold ${goldDiff >= 0 ? '+' : ''}${(goldDiff / 1000).toFixed(1)}k
          </div>
        </div>

        <div class="live-sb-team live-sb-team-right">
          ${teamPlate({ teamId: m.opp.id, nameHtml: m.opp.name, side: 'o', series: { won: m.oScore, needed: m.winsNeeded } })}
          <div class="live-sb-metrics live-sb-metrics-right num">
            <span class="live-metric-fixed">Base HP <span class="txt-bold ${live.baseHpO > 50 ? 'tO' : 'txt-win'}">${live.baseHpO}%</span></span>
            <span class="txt-muted">·</span>
            <span class="live-metric-fixed">Gold <span class="txt-bold">${(live.goldO / 1000).toFixed(1)}k</span></span>
          </div>
          ${statBar(live.baseHpO, 'loss', `${m.opp.short} base HP`)}
        </div>
      </div>

      <div class="obj-grid live-obj-grid">
        <div class="obj-cell live-obj-cell">
          <div class="lbl num">${L('Turret', 'Turrets')} (${live.turretsU} – ${live.turretsO})</div>
          <div class="tower-dots" aria-label="${m.uTeam.short} turrets ${live.turretsU}">
            ${Array.from({ length: 9 }, (_, i) => `<span class="${i < live.turretsU ? 'u' : ''}"></span>`).join('')}
          </div>
          <div class="tower-dots tower-dots-second" aria-label="${m.opp.short} turrets ${live.turretsO}">
            ${Array.from({ length: 9 }, (_, i) => `<span class="${i < live.turretsO ? 'o' : ''}"></span>`).join('')}
          </div>
        </div>
        <div class="obj-cell live-obj-cell">
          <div class="lbl">Turtle / Lord</div>
          <div class="val num live-obj-single">
            T <span class="tU">${live.turtlesU}</span>–<span class="tO">${live.turtlesO}</span>
            <span class="txt-muted"> | </span>
            L <span class="tU">${live.lordsU}</span>–<span class="tO">${live.lordsO}</span>
          </div>
        </div>
        ${pitBox}
        <div class="obj-cell live-obj-cell">
          <div class="lbl">${L('Momentum & Gold', 'Momentum & Gold')}</div>
          <div class="live-mom-bar">${statBar(goldPct, goldDiff >= 0 ? 'info' : 'loss', 'Gold share')}</div>
          <div class="live-mom-sub num live-obj-single">
            ${live.activeShout ? `Shout: ${stripEmoji(live.activeShout.name)}` : `Mom ${live.momentum >= 0 ? '+' : ''}${live.momentum.toFixed(1)}`}
          </div>
        </div>
      </div>

      ${renderLiveTimelineSvg(live, maxClock)}
    `
  });

  const mapAndFeedTile = renderTile({
    title: L('Peta dan jalannya game', 'Land of Dawn 2D & Telemetry'),
    iconName: 'map',
    action: `<span class="txt-sec live-map-legend"><span class="tU">■ ${m.uTeam.short}</span> · <span class="tO">■ ${m.opp.short}</span> · T Turtle · L Lord</span>`,
    body: `
      <div class="minimap-panel">
        <div class="live-minimap-col">
          <canvas id="liveMinimapCanvas" class="minimap-canvas" width="310" height="310"></canvas>
        </div>
        <div class="live-telemetry-col">
          <div class="lbl-sm">${L('Grafik Gold Lead', 'Live Gold Lead')}</div>
          <div class="live-gold-chart-wrap">
            ${renderGoldDiffChart(live.goldHistory || [], m.uTeam.short, m.opp.short)}
          </div>
          <div class="lbl-sm live-feed-lbl">${L('Komentar pertandingan', 'Live commentary')}</div>
          <div class="live-feed live-feed-compact">
            ${
              live.feed.length > 0
                ? live.feed
                    .map(
                      (ev) => `
                    <div class="ev ${ev.team} ${ev.big ? 'big' : ''}">
                      <span class="ev-t">${fmtClock(ev.sec)}</span>${stripEmoji(ev.text)}${ev.chips?.length ? `<span class="ev-chips num">${ev.chips.map((c) => `<span>${c}</span>`).join('')}</span>` : ''}
                    </div>
                  `
                    )
                    .join('')
                : renderTileEmpty(L('Menunggu aksi pertama', 'Waiting for opening action...'))
            }
          </div>
        </div>
      </div>
    `
  });

  const ratingsTile = renderTile({
    title: L('Performa Live & Hero Matchup', 'Live Player Ratings & Hero Matchups'),
    iconName: 'barChart',
    body: `
      <div class="tile-table-wrap">
        <table class="dt-table live-stats-table">
          <thead>
            <tr>
              <th>Role</th>
              <th>${m.uTeam.short} (${L('Hero', 'Hero')})</th>
              <th class="num-col">K/D/A</th>
              <th class="num-col">Rating</th>
              <th>${m.opp.short} (${L('Hero', 'Hero')})</th>
              <th class="num-col">${L('KDA Lawan', 'Opp KDA')}</th>
            </tr>
          </thead>
          <tbody>
            ${live.pStats
              .map((ps, i) => {
                const ops = live.oppPStats?.[i];
                return `
                  <tr>
                    <td>${roleTag(ps.role)}</td>
                    <td class="live-hero-cell">
                      ${heroImage(ps.heroName ?? '', 32)}
                      <span class="txt-bold">${ps.name}</span>
                      <span class="live-hero-sub ${ps.isSig ? 'txt-warn' : 'tU'}">${ps.heroName || '–'}${ps.isSig ? ' · SIG' : ''}</span>
                    </td>
                    <td class="num-col live-kda-col">${ps.k}/${ps.d}/${ps.a}</td>
                    <td class="num-col live-rtg-col"><span class="txt-bold ${liveRatingClass(ps.rating)}">${ps.rating.toFixed(1)}</span></td>
                    <td class="live-hero-cell">
                      ${heroImage(ops?.heroName ?? '', 32)}
                      <span class="txt-sec">${ops?.name ?? '–'}</span>
                      <span class="live-hero-sub tO">${ops?.heroName || '–'}</span>
                    </td>
                    <td class="num-col txt-sec live-opp-kda-col">${ops ? `${ops.k}/${ops.d}/${ops.a} (${ops.rating.toFixed(1)})` : '–'}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
  });

  const shoutDisabled = live.shoutCd > 0 || live.shoutsLeft <= 0;
  const shoutDisabledReason =
    live.shoutsLeft <= 0
      ? L('Jatah teriakan di game ini sudah habis', 'No Touchline Shouts remaining this game')
      : live.shoutCd > 0
        ? L(`Tunggu ${live.shoutCd} detik lagi`, `On cooldown (${live.shoutCd}s remaining)`)
        : '';

  const shoutsTile = renderTile({
    title: L('Teriakan pelatih', 'Touchline shouts'),
    iconName: 'megaphone',
    action: `<span class="num live-shout-status ${live.shoutCd > 0 ? 'txt-warn' : live.shoutsLeft > 0 ? 'txt-sec' : 'txt-muted'}">${
      live.shoutCd > 0 ? `CD ${live.shoutCd}s · ` : ''
    }${live.shoutsLeft} ${L('tersisa', 'left')}</span>`,
    body: `
      <div class="live-shouts-list">
        ${SHOUTS.map(
          (sh) => `
          <button
            type="button"
            class="opt-btn mini shout-btn"
            data-action="match-shout"
            data-shout-id="${sh.id}"
            ${shoutDisabled ? `disabled title="${shoutDisabledReason}"` : ''}
          >
            <b>${L(sh.idName, sh.enName)}</b>
            <small>${L(sh.idDesc, sh.enDesc)}</small>
          </button>
        `
        ).join('')}
      </div>
    `
  });

  const liveTacticsTile = renderTile({
    title: L('Ubah rencana', 'Live Real-Time Tactics'),
    iconName: 'sliders',
    body: `
      <p class="match-helper-text">${L('Semua perubahan langsung diterapkan pada tick berikutnya.', 'Every change takes effect immediately on the next tick.')}</p>
      ${renderGameplanEditor(true, phase)}
    `
  });

  return `
    <div class="match-stack">
      <div class="tile-grid">
        ${hudTile}
      </div>
      <div class="live-grid">
        <div class="match-col-stack">
          ${mapAndFeedTile}
          ${ratingsTile}
        </div>
        <div class="match-col-stack">
          ${shoutsTile}
          ${liveTacticsTile}
        </div>
      </div>
    </div>
  `;
}

function renderTacticalBreakdownPanel(g: GameResultRecord): string {
  const items = g.tacticalBreakdown || [];
  if (!items.length) return '';
  const pw = g.phaseWinners;
  const phText = (w: 'U' | 'O' | 'EVEN') =>
    w === 'U'
      ? `<span class="txt-win txt-bold">${L('KAMU', 'YOU')}</span>`
      : w === 'O'
        ? `<span class="txt-loss txt-bold">${L('LAWAN', 'OPP')}</span>`
        : `<span class="txt-sec txt-bold">${L('SEIMBANG', 'EVEN')}</span>`;

  const actionMeta = `
    <div class="num tb-header-meta">
      ${g.userCompGrade ? `<span class="txt-sec">Draft <span class="txt-bold">${g.userCompGrade}</span> vs <span class="txt-bold">${g.oppCompGrade ?? '–'}</span></span>` : ''}
      ${
        typeof g.draftAdvantage === 'number'
          ? `<span class="${g.draftAdvantage >= 0 ? 'txt-win' : 'txt-loss'} txt-bold">Edge ${g.draftAdvantage >= 0 ? '+' : ''}${g.draftAdvantage.toFixed(1)}</span>`
          : ''
      }
    </div>
  `;

  return renderTile({
    title: L(`Laporan analis, Game ${g.g}`, `Post-Match Tactical Breakdown — Game ${g.g}`),
    iconName: 'barChart',
    action: actionMeta,
    body: `
      ${
        pw
          ? `
        <div class="stat-row">
          <div class="stat-pill">
            <div class="lbl">${L('Awal (0–6m)', 'Early (0–6m)')}</div>
            <div class="val">${phText(pw.early)}</div>
          </div>
          <div class="stat-pill">
            <div class="lbl">${L('Tengah (6–12m)', 'Mid (6–12m)')}</div>
            <div class="val">${phText(pw.mid)}</div>
          </div>
          <div class="stat-pill">
            <div class="lbl">${L('Akhir (12m+)', 'Late (12m+)')}</div>
            <div class="val">${phText(pw.late)}</div>
          </div>
        </div>
      `
          : ''
      }

      <div class="tb-list">
        ${items
          .map((it, idx) => {
            const neutral = Math.abs(it.impact) < 0.4;
            const pos = it.impact >= 0;
            const barW = Math.min(100, Math.round((Math.abs(it.impact) / 14) * 100));
            const tone: StatBarTone = neutral ? 'info' : pos ? 'win' : 'loss';
            const cls = neutral ? 'tb-neutral' : pos ? 'tb-win' : 'tb-loss';
            const txtCls = neutral ? 'txt-sec' : pos ? 'txt-win' : 'txt-loss';
            return `
              <div class="tb-item ${cls}">
                <div class="tb-item-head">
                  <span><span class="num txt-muted tb-rank">#${idx + 1}</span><span class="txt-bold">${L(it.labelId, it.labelEn)}</span></span>
                  <span class="num txt-bold ${txtCls}">${it.impact >= 0 ? '+' : ''}${it.impact.toFixed(1)}</span>
                </div>
                <div class="tb-item-detail">${stripEmoji(L(it.detailId, it.detailEn))}</div>
                ${statBar(barW, tone, L(it.labelId, it.labelEn))}
              </div>
            `;
          })
          .join('')}
      </div>
      ${
        g.factors
          ? `<div class="drawer-section"><div class="lbl-sm">${L('Faktor penentu (positif berarti menguntungkan kita)', 'Deciding-Factor Model (edge points, + = for us)')}</div>${renderFactorList(g.factors)}</div>`
          : ''
      }
    `
  });
}

function renderSeriesScore(m: ActiveMatchState, final = false): string {
  const won = m.uScore > m.oScore;
  return `
    <div class="series-score ${final ? 'series-score-final' : ''}">
      ${teamPlate({ teamId: 'USER', nameHtml: m.uTeam.name, side: 'u', muted: final && !won })}
      <div class="series-score-num num"><span class="${m.uScore >= m.oScore ? '' : 'is-behind'}">${m.uScore}</span><span class="series-score-sep">–</span><span class="${m.oScore >= m.uScore ? '' : 'is-behind'}">${m.oScore}</span></div>
      ${teamPlate({ teamId: m.opp.id, nameHtml: m.opp.name, side: 'o', muted: final && won })}
    </div>
  `;
}

function renderIntermission(m: ActiveMatchState): string {
  const g = m.lastGame!;
  const cat: TalkCategory = m.uScore > m.oScore ? 'LEADING' : m.uScore < m.oScore ? 'TRAILING' : 'TIED';
  const talks = INTER_TALKS[cat];
  const isDecider = m.uScore === m.winsNeeded - 1 && m.oScore === m.winsNeeded - 1;
  const sitBadge = isDecider
    ? L('GAME PENENTUAN BERIKUTNYA', 'DECIDER GAME UP NEXT')
    : cat === 'LEADING'
      ? L('UNGGUL', 'SERIES LEAD — STAY SHARP')
      : L('TERTINGGAL', 'TRAILING — ADAPT & REVERSE SWEEP');
  const gd = g.goldDiff ?? 0;
  const subs = STATE.roster.slice(5).filter((p): p is Player => p !== null);
  const quota = checkImportQuota(STATE.roster);

  const timeoutBtnLabel = m.timeoutUsed
    ? m.timeoutActiveForGame
      ? L('Timeout Aktif (+2.2)', 'Timeout Active (+2.2)')
      : L('Timeout Terpakai', 'Timeout Used')
    : L('Timeout (sekali per seri)', 'Tactical Timeout (1x)');

  const heroTile = renderTile({
    title: `${L('Jeda antar game', 'INTERMISSION REST BOOTH')} · ${m.label}`,
    iconName: 'pause',
    size: 'full',
    accent: 'club',
    action: `<span class="tag ${cat === 'LEADING' ? 'green' : cat === 'TRAILING' ? 'red' : 'cyan'}">${sitBadge}</span>`,
    footer: `
      <span class="match-rest-note">
        ${L('Stamina pulih sedikit saat jeda: pemain inti +4, cadangan +6.', 'Brief rest between games (+4% Starter Stamina, +6% Bench). Use this break for Timeout, Team Talk, Subs & Strategy.')}
      </span>
      <button
        type="button"
        class="btn-sm"
        data-action="match-timeout"
        ${m.timeoutUsed ? `disabled title="${L('Kuota Timeout 1x per seri sudah digunakan', 'Series timeout (1x) already used')}"` : ''}
      >
        ${icon('clock', 13)} ${timeoutBtnLabel}
      </button>
    `,
    body: `
      ${renderSeriesScore(m)}

      <div class="result-banner match-inter-banner ${g.winner === 'USER' ? 'win' : 'loss'} num">
        Game ${g.g} (${g.mins}m): ${g.winner === 'USER' ? 'VICTORY' : 'DEFEAT'} · Kills ${g.killsU ?? g.killsA}–${g.killsO ?? g.killsB} · Gold ${gd >= 0 ? '+' : ''}${(gd / 1000).toFixed(1)}k · T ${g.uTurtles ?? 0}–${g.oTurtles ?? 0} · L ${g.uLords ?? 0}–${g.oLords ?? 0} · MVP: ${stripEmoji(g.mvp)}
      </div>

      ${
        g.userHeroes || g.oppHeroes || g.enemyMvpHero
          ? `
        <div class="po-meta-strip match-recap-strip">
          ${g.userHeroes ? `<span><span class="tU txt-bold">${m.uTeam.short}:</span> ${g.userHeroes.join(', ')}</span>` : ''}
          ${g.oppHeroes ? `<span class="txt-muted">·</span><span><span class="tO txt-bold">${m.opp.short}:</span> ${g.oppHeroes.join(', ')}</span>` : ''}
          ${g.enemyMvpHero ? `<span class="txt-muted">·</span><span class="txt-warn txt-bold">${L('Target Ban:', 'Target Ban:')} ${g.enemyMvpHero}</span>` : ''}
        </div>
      `
          : ''
      }
    `
  });

  const coachTipsTile = renderTile({
    title: L(`Catatan Evaluasi Coach (Game ${g.g})`, `Coach Analysis (Game ${g.g})`),
    iconName: 'fileText',
    body:
      (g.tips || []).length > 0
        ? `<div class="match-tips-list">${(g.tips || []).map((tp) => `<div class="tip ${tp.cls}">${stripEmoji(tp.txt)}</div>`).join('')}</div>`
        : renderTileEmpty(L('Tidak ada catatan khusus untuk game ini.', 'No special notes for this game.'))
  });

  const interTalkTile = renderTile({
    title: L('Arahan saat jeda (opsional)', 'Intermission talk (optional)'),
    iconName: 'message',
    body: `
      ${
        !m.interTalkDone
          ? `
        <p class="match-helper-text">${L(`Pilih apa yang ingin disampaikan sebelum Game ${m.gameNum + 1}.`, `Deliver your between-games talk before Game ${m.gameNum + 1}:`)}</p>
        <div class="talk-grid">
          ${talks
            .map(
              (tk) => `
            <button type="button" class="opt-btn" data-action="match-inter-talk" data-talk-id="${tk.id}">
              <b>${L(tk.idName, tk.enName)}</b>
              <small>${talkQuote(m, tk)}</small>
            </button>
          `
            )
            .join('')}
        </div>
      `
          : `
        <div class="match-callout callout-win">
          <span class="txt-bold">${L('Arahan tersampaikan', 'Intermission Talk Delivered')}</span>
        </div>
        <div class="match-react-list">
          ${m.interTalkReactions
            .map(
              (r) => `
            <div class="react react-note">
              <span class="match-row-identity">${roleTag(r.slot)} <span class="txt-bold">${r.name}</span></span>
              ${r.moodTxt ? `<span class="react-text">${r.moodTxt}</span>` : ''}
              <span class="num match-react-val ${moraleTextClass(r.cls)}">Morale ${r.delta >= 0 ? '+' : ''}${r.delta}${r.extra ? ` · ${r.extra}` : ''}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
      }

      ${
        !m.interIndivUsed
          ? `
        <div class="tile-divider"></div>
        <div class="lbl-sm">${L('Bicara ke satu pemain', '1-on-1 Individual Talk')}</div>
        <div class="indiv-talk-bar">
          <select id="interIndivSlot" class="indiv-talk-select" aria-label="${L('Pilih pemain untuk bicara berdua', 'Select player for 1-on-1 talk')}">
            ${STATE.roster.map((p, i) => `<option value="${i}">${i < 5 ? ROLES[i] : 'SUB'}: ${p?.baseName ?? ''} (Morale ${p?.morale ?? 74}, ${p?.stamina ?? 92}%)</option>`).join('')}
          </select>
          <div class="indiv-talk-btns">
            ${INDIV_TALKS.map(
              (tk) =>
                `<button type="button" class="btn-sm" data-action="match-indiv-talk" data-talk-id="${tk.id}" data-is-inter="1">${stripEmoji(L(tk.idName, tk.enName))}</button>`
            ).join('')}
          </div>
        </div>
      `
          : ''
      }
    `
  });

  const subsTile = renderTile({
    title: L('Pergantian pemain', 'Substitutions (Starter ↔ Bench)'),
    iconName: 'swap',
    action: `<span class="tag ${quota.ok ? 'cyan' : 'red'} num">${quota.starterForeign}/2 Imports</span>`,
    body: `
      <div class="match-bench-strip">
        <span class="txt-muted">${L('Cadangan:', 'Bench:')}</span>
        ${
          subs.length
            ? subs
                .map(
                  (s, si) =>
                    `<span class="match-bench-item num"><span class="txt-bold">SUB ${si + 1}:</span> ${natFlag(s.nationality)} <span class="txt-bold">${s.baseName}</span> (${s.role}) · ${L('Kondisi', 'Form')} <span class="txt-bold">${Math.round(effRating(s))}</span> · <span class="${stamTextClass(s.stamina ?? 92)} txt-bold">${s.stamina ?? 92}%</span></span>`
                )
                .join('')
            : `<span class="txt-sec">${L('Tidak ada cadangan di bangku saat ini.', 'No bench subs currently registered.')}</span>`
        }
      </div>

      <div class="match-lineup-list">
        ${STATE.roster
          .slice(0, 5)
          .map((p, i) => {
            if (!p) return '';
            const ps = g.pStats?.[i];
            const stam = p.stamina ?? 92;
            const mb = moraleBadge(p.morale ?? 74);
            return `
              <div class="match-lineup-row">
                <div class="match-row-identity">
                  ${roleTag(ROLES[i])}
                  ${natFlag(p.nationality)}
                  ${playerPhoto(p.baseName)}
                  <span class="txt-bold">${p.baseName}</span>
                </div>
                <div class="match-lineup-stats num">
                  <span class="txt-sec">G${g.g} ${ps ? `${ps.k}/${ps.d}/${ps.a} (${ps.rating})` : '–'}</span>
                  <span class="match-stam-cell">
                    ${statBar(stam, 'auto', `Stamina ${p.baseName}`)}
                    <span class="${stamTextClass(stam)}">${stam}%</span>
                  </span>
                  <span class="match-morale-txt ${moraleTextClass(mb.cls)}">${mb.txt}</span>
                </div>
                <div class="match-sub-actions">
                  ${subs
                    .map(
                      (s, si) => `
                    <button
                      type="button"
                      class="btn-sm match-sub-btn ${s.role === ROLES[i] ? 'match-sub-fit' : ''}"
                      data-action="match-swap-starter"
                      data-starter="${i}"
                      data-sub="${5 + si}"
                      title="${L(`Tukar ${p.baseName} dengan ${s.baseName}`, `Swap ${p.baseName} with ${s.baseName}`)}"
                    >${icon('swap', 11)} S${si + 1}</button>
                  `
                    )
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
  });

  const planTile = renderPlanTile(
    L(`Rencana main Game ${m.gameNum + 1}`, `Gameplan for Game ${m.gameNum + 1}`),
    null,
    L('Rencana Game sebelumnya tetap dipakai. Lawan mungkin sudah beradaptasi.', 'Your last plan carries over. The opponent may have adapted.')
  );

  return `
    <div class="match-stack has-sticky-cta">
      <div class="tile-grid">
        ${heroTile}
      </div>
      <div class="grid-season">
        <div class="match-col-stack">
          ${renderTacticalBreakdownPanel(g)}
          ${coachTipsTile}
        </div>
        <div class="match-col-stack">
          ${planTile}
          ${interTalkTile}
          ${subsTile}
        </div>
      </div>
      ${renderStickyCta(
        `<button type="button" class="btn-primary match-cta-main" data-action="match-next-game">${icon('target', 15)} ${L(`Lanjut ke draft Game ${m.gameNum + 1}`, `Go to Game ${m.gameNum + 1} draft`)}</button>`,
        `<button type="button" class="btn-sm match-cta-sec" data-action="match-next-game-auto">${icon('zap', 14)} ${L('Draft otomatis & main', 'Auto-draft & play')}</button>`
      )}
    </div>
  `;
}

function renderSeriesEnd(m: ActiveMatchState): string {
  const won = m.uScore > m.oScore;

  const summaryTile = renderTile({
    title: `${L('HASIL AKHIR SERI', 'SERIES FULL TIME')} · ${m.label}`,
    iconName: 'trophy',
    accent: won ? 'club' : 'loss',
    action: `<span class="tag ${won ? 'green' : 'red'}">${won ? L('MENANG SERI', 'SERIES VICTORY') : L('KALAH SERI', 'SERIES DEFEAT')}</span>`,
    footer: `
      <button type="button" class="btn-primary btn-full" data-action="match-finish-series">
        ${icon('check', 15)} ${L('Simpan Hasil & Kembali ke Hub', 'Confirm Result & Continue')}
      </button>
    `,
    body: `
      ${renderSeriesScore(m, true)}

      <div class="result-banner ${won ? 'win' : 'loss'}">
        ${won ? `${m.uTeam.name} ${L('MEMENANGKAN SERI', 'WINS THE SERIES')}` : `${m.opp.name} ${L('MEMENANGKAN SERI', 'TAKES THE SERIES')}`}
      </div>

      <div class="series-games-list">
        ${m.games
          .map(
            (g) => `
          <div class="log-entry ${g.winner === 'USER' ? 'win' : 'loss'} series-game-entry">
            <div class="series-game-head num">
              <span><b>Game ${g.g}</b> (${g.mins}m) — <b>${g.winnerName} WIN</b></span>
              <span class="txt-sec">Kills ${g.killsU ?? g.killsA}–${g.killsO ?? g.killsB} · T ${g.uTurtles ?? 0}–${g.oTurtles ?? 0} · L ${g.uLords ?? 0}–${g.oLords ?? 0} · MVP: <span class="txt-warn txt-bold">${stripEmoji(g.mvp)}</span></span>
            </div>
            ${
              g.userHeroes
                ? `<div class="series-game-sub">${g.userHeroes.join(', ')} vs ${(g.oppHeroes || []).join(', ')}${g.mapMechanic ? ` · ${stripEmoji(g.mapMechanic)}` : ''}${g.userCompGrade ? ` · Grade ${g.userCompGrade} vs ${g.oppCompGrade ?? '–'}` : ''}</div>`
                : ''
            }
            <div class="series-game-moment">${stripEmoji(g.moment)}</div>
            ${g.triggers.length ? `<div class="series-game-triggers">${g.triggers.map(stripEmoji).join(' · ')}</div>` : ''}
          </div>
        `
          )
          .join('')}
      </div>
    `
  });

  return `
    <div class="series-summary-shell match-stack">
      ${summaryTile}
      ${m.lastGame ? renderTacticalBreakdownPanel(m.lastGame) : ''}
    </div>
  `;
}
