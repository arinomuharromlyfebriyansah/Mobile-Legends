import type { ActiveMatchState, CompGrade, HeroMetaTier, Role, TacticalStyle, TeamCompAnalysis } from '../types';
import { heroImage } from './components/packImage';
import { getLang, L } from '../core/i18n';
import { STATE } from '../core/state';
import {
  getEffectiveMetaTier,
  getHeroArchetypeLabel,
  getHeroById,
  HEROES
} from '../data/heroes';
import { ROLES } from '../data/rosters';
import {
  delegateDraftToCoach,
  ensureSeasonalPatch,
  getCurrentDraftStep,
  getHeroDraftHints,
  getUsedHeroIds,
  selectHeroInDraft,
  setDraftRoleFilter,
  setDraftSearch,
  setDraftStance,
  swapDraftRoles
} from '../engine/heroDraft';
import { beginLiveGame } from '../engine/liveMatch';
import { roleTag, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';

let draftBindingsReady = false;

export function initDraftBindings(): void {
  if (draftBindingsReady) return;
  draftBindingsReady = true;

  registerActions({
    'draft-stance': (el) => {
      const stance = el.dataset.stance as TacticalStyle | undefined;
      if (stance) setDraftStance(stance);
    },
    'draft-swap-roles': (el) => {
      const a = Number(el.dataset.idxA);
      const b = Number(el.dataset.idxB);
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        swapDraftRoles(a, b);
      }
    },
    'draft-delegate': () => {
      delegateDraftToCoach();
    },
    'draft-begin-live': () => {
      beginLiveGame();
    },
    'draft-role-filter': (el) => {
      const role = el.dataset.role as 'ALL' | Role | undefined;
      if (role) setDraftRoleFilter(role);
    },
    'draft-select-hero': (el) => {
      const heroId = el.dataset.heroId;
      if (heroId) selectHeroInDraft(heroId);
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.dataset?.draftSearch !== '1') return;
      const pos = el.selectionStart ?? el.value.length;
      setDraftSearch(el.value);
      const refreshed = document.getElementById('draftHeroSearch') as HTMLInputElement | null;
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

function tierClass(tier: HeroMetaTier): string {
  if (tier === 'S') return 'tier-s';
  if (tier === 'A') return 'tier-a';
  if (tier === 'B') return 'tier-b';
  return 'tier-c';
}

function gradeClass(g: CompGrade): string {
  if (g === 'S') return 'grade-s';
  if (g === 'A') return 'grade-a';
  if (g === 'B') return 'grade-b';
  if (g === 'C') return 'grade-c';
  return 'grade-d';
}

function renderPhaseBar(label: string, uVal: number, oVal: number): string {
  const diff = uVal - oVal;
  const diffCls = diff >= 5 ? 'txt-win' : diff <= -5 ? 'txt-loss' : 'txt-sec';
  return `
    <div class="draft-phase-row">
      <div class="draft-phase-head">
        <span class="txt-sec">${label}</span>
        <span class="num draft-phase-nums">
          <span class="tU txt-bold">${uVal}</span>
          <span class="txt-muted">vs</span>
          <span class="tO txt-bold">${oVal}</span>
          <span class="draft-phase-diff ${diffCls}">(${diff >= 0 ? '+' : ''}${diff})</span>
        </span>
      </div>
      <div class="draft-phase-bars">
        ${statBar(Math.min(100, uVal), 'info', `${label} user`)}
        ${statBar(Math.min(100, oVal), 'loss', `${label} opponent`)}
      </div>
    </div>
  `;
}

function renderLiveAnalyzer(m: ActiveMatchState, uComp: TeamCompAnalysis, oComp: TeamCompAnalysis): string {
  const ev = m.heroDraft?.evaluation;
  const lang = getLang();
  const styles: { id: TacticalStyle; label: string }[] = [
    { id: 'AGGRO', label: L('Agresif sejak awal', 'Early Snowball') },
    { id: 'OBJ', label: L('Kejar objektif', 'Objective Control') },
    { id: 'SCALE', label: L('Kuat di akhir', 'Late Scaling') },
    { id: 'BALANCED', label: L('Seimbang', 'Balanced') }
  ];

  const ccPct = Math.min(100, Math.round((uComp.totalCC / 20) * 100));
  const wavePct = Math.min(100, Math.round((uComp.avgWaveClear / 5) * 100));
  const pushPct = Math.min(100, Math.round((uComp.avgPushPower / 5) * 100));
  const ccTone = uComp.totalCC >= 12 ? 'win' : uComp.totalCC >= 9 ? 'warn' : 'loss';
  const ccValCls = uComp.totalCC < 9 && (m.heroDraft?.userPicks.length ?? 0) >= 4 ? 'txt-loss' : 'txt-bold';
  const frontCls = uComp.frontlineCount === 0 && (m.heroDraft?.userPicks.length ?? 0) >= 3 ? 'txt-loss' : 'txt-win';
  const alignCls = uComp.strategyAlignmentDelta > 0 ? 'align-good' : uComp.strategyAlignmentDelta < 0 ? 'align-bad' : '';

  const headerGrades = `
    <div class="draft-grade-strip num">
      <span class="grade-chip ${gradeClass(uComp.grade)}">${m.uTeam.short} ${uComp.grade} (${uComp.compScore})</span>
      <span class="grade-chip ${gradeClass(oComp.grade)}">${m.opp.short} ${oComp.grade}</span>
      ${
        ev
          ? `<span class="draft-edge-val ${ev.advantage >= 2 ? 'txt-win' : ev.advantage <= -2 ? 'txt-loss' : 'txt-info'}">
               ${L('Selisih', 'Edge')} ${ev.advantage >= 0 ? '+' : ''}${ev.advantage.toFixed(1)}
             </span>`
          : ''
      }
    </div>
  `;

  const footerNotes =
    ev && (ev.counterAlerts.length > 0 || ev.synergyNotes.length > 0)
      ? `
        <div class="draft-notes-row">
          ${
            ev.counterAlerts.length
              ? `<div class="draft-note-group">
                  <span class="draft-note-lbl">${L('Matchup', 'Matchup')}:</span>
                  ${ev.counterAlerts
                    .slice(0, 4)
                    .map(
                      (c) =>
                        `<span class="draft-note-item ${c.startsWith('\u2705') ? 'txt-win' : 'txt-loss'}">${stripEmoji(c)}</span>`
                    )
                    .join('<span class="txt-muted">·</span>')}
                </div>`
              : ''
          }
          ${
            ev.synergyNotes.length
              ? `<div class="draft-note-group">
                  <span class="draft-note-lbl">${L('Sinergi', 'Synergy')}:</span>
                  ${ev.synergyNotes
                    .slice(0, 3)
                    .map((s) => `<span class="draft-note-item txt-info">${stripEmoji(s)}</span>`)
                    .join('<span class="txt-muted">·</span>')}
                </div>`
              : ''
          }
        </div>
      `
      : '';

  return renderTile({
    title: L('Analisis draft', 'Live Tactical Draft Analyzer'),
    iconName: 'activity',
    size: 'full',
    cls: 'draft-analyzer-tile',
    action: headerGrades,
    footer: footerNotes || undefined,
    body: `
      <div class="draft-analyzer-grid">
        <div class="draft-analyzer-col">
          <div class="lbl-sm">${L('Susunan tim', 'Composition Structure')}</div>
          <div class="kv-list draft-struct-kv">
            <div class="kv-row">
              <span class="kv-lbl">Phys / Mag</span>
              <span class="kv-val num">${uComp.physicalCount}P · ${uComp.magicCount}M${uComp.trueHybridCount ? ` · ${uComp.trueHybridCount}H` : ''}</span>
            </div>
            <div class="kv-row">
              <span class="kv-lbl">Frontline</span>
              <span class="kv-val num ${frontCls}">${uComp.frontlineCount}</span>
            </div>
          </div>

          <div class="draft-metric-block">
            <div class="draft-metric-head">
              <span class="txt-sec">Crowd Control (CC)</span>
              <span class="num ${ccValCls}">${uComp.totalCC} / 25</span>
            </div>
            ${statBar(ccPct, ccTone, 'Crowd Control')}
          </div>

          <div class="draft-metric-block">
            <div class="draft-metric-head">
              <span class="txt-sec">Wave Clear (High Ground)</span>
              <span class="num txt-bold">${uComp.avgWaveClear.toFixed(1)} / 5.0</span>
            </div>
            ${statBar(wavePct, 'info', 'Wave Clear')}
          </div>

          <div class="draft-metric-block">
            <div class="draft-metric-head">
              <span class="txt-sec">Turret Push Power</span>
              <span class="num txt-bold">${uComp.avgPushPower.toFixed(1)} / 5.0</span>
            </div>
            ${statBar(pushPct, 'warn', 'Turret Push Power')}
          </div>
        </div>

        <div class="draft-analyzer-col">
          <div class="lbl-sm">${L('Kekuatan setiap fase (kita dan lawan)', '3-Phase Power Curve (You vs Enemy)')}</div>
          ${renderPhaseBar(L('Fase awal (0–6m)', 'Early Game (0–6m)'), uComp.powerCurve.early, oComp.powerCurve.early)}
          ${renderPhaseBar(L('Fase tengah (6–12m)', 'Mid Game (6–12m)'), uComp.powerCurve.mid, oComp.powerCurve.mid)}
          ${renderPhaseBar(L('Fase akhir (12m+)', 'Late Game (12m+)'), uComp.powerCurve.late, oComp.powerCurve.late)}
          <div class="draft-identity-line">
            <span class="txt-muted">${L('Identitas:', 'Identity:')}</span>
            <span class="tU txt-bold">${stripEmoji(getHeroArchetypeLabel(uComp.dominantArchetype, lang))}</span>
            <span class="txt-muted">vs</span>
            <span class="tO txt-bold">${stripEmoji(getHeroArchetypeLabel(oComp.dominantArchetype, lang))}</span>
          </div>
        </div>

        <div class="draft-analyzer-col">
          <div class="lbl-sm">${L('Gaya main dan peringatan', 'Strategy Alignment & Warnings')}</div>
          <div class="draft-stance-row" role="group" aria-label="${L('Pilih gaya main', 'Select Draft Stance')}">
            ${styles
              .map(
                (st) => `
              <button
                type="button"
                class="btn-sm draft-stance-btn ${STATE.stance === st.id ? 'speed-btn active' : ''}"
                aria-pressed="${STATE.stance === st.id ? 'true' : 'false'}"
                data-action="draft-stance"
                data-stance="${st.id}"
              >
                ${st.label}
              </button>
            `
              )
              .join('')}
          </div>
          <div class="draft-align-box ${alignCls}">
            ${stripEmoji(L(uComp.strategyAlignmentLabelId, uComp.strategyAlignmentLabelEn))}
          </div>
          <div class="draft-alerts-list">
            ${
              uComp.warnings.length
                ? uComp.warnings
                    .slice(0, 4)
                    .map(
                      (w) => `
                    <div class="tip bad draft-tip-item">
                      ${icon('alert', 12)} <span>${stripEmoji(L(w.textId, w.textEn))}</span>
                    </div>
                  `
                    )
                    .join('')
                : uComp.strengths.length
                  ? uComp.strengths
                      .slice(0, 3)
                      .map(
                        (s) => `
                      <div class="tip good draft-tip-item">
                        ${icon('check', 12)} <span>${stripEmoji(s)}</span>
                      </div>
                    `
                      )
                      .join('')
                  : `<div class="draft-empty-note">${L('Peringatan muncul di sini setelah hero dipilih.', 'Pick heroes to monitor live structural warnings.')}</div>`
            }
          </div>
        </div>
      </div>
    `
  });
}

export function renderHeroDraftView(m: ActiveMatchState): string {
  const draft = m.heroDraft;
  if (!draft) return '';
  const patch = ensureSeasonalPatch();
  const step = getCurrentDraftStep(draft);
  const used = getUsedHeroIds(draft);
  const hints = !draft.completed ? getHeroDraftHints(m, draft) : {};
  const lang = getLang();

  const targetBanHero = draft.enemyCarryTargetBan ? getHeroById(draft.enemyCarryTargetBan) : null;
  const phaseTitle = draft.completed
    ? L('DRAFT SELESAI', 'DRAFT COMPLETE — READY FOR ARENA')
    : step
      ? `${step.action} PHASE ${step.phase} · ${L('Langkah', 'Step')} ${step.step}/20 · ${
          step.side === 'U' ? L(`GILIRANMU (${m.uTeam.short})`, `YOUR TURN (${m.uTeam.short})`) : `${m.opp.short} AI`
        }`
      : '';

  const renderBanRow = (bans: string[], side: 'U' | 'O') =>
    Array.from({ length: 5 }, (_, idx) => {
      const hid = bans[idx];
      const h = hid ? getHeroById(hid) : null;
      return `
        <div class="ban-slot ${h ? 'filled' : ''} ${side === 'U' ? 'u' : 'o'}">
          ${
            h
              ? `<span class="ban-x">X</span><span class="ban-name" title="${h.name}">${h.name}</span>`
              : `<span class="txt-muted num">B${idx + 1}</span>`
          }
        </div>
      `;
    }).join('');

  const renderPickColumn = (side: 'U' | 'O') => {
    const picks = side === 'U' ? draft.userPicks : draft.oppPicks;
    const isCurrentPickSide = !draft.completed && step?.action === 'PICK' && step.side === side;
    return Array.from({ length: 5 }, (_, idx) => {
      const pk = picks[idx];
      const h = pk ? getHeroById(pk.heroId) : null;
      const tier = h ? getEffectiveMetaTier(h, patch) : null;
      const isActiveSlot = isCurrentPickSide && idx === picks.length;
      const isOffRole = h && pk ? !h.primaryRoles.includes(pk.role) && !h.flexRoles.includes(pk.role) : false;
      return `
        <div class="pick-slot ${h ? 'filled' : ''} ${isActiveSlot ? 'active-turn' : ''} ${isOffRole ? 'off-role' : ''} ${side === 'U' ? 'u' : 'o'}">
          ${
            h && pk
              ? `
            <div class="pick-slot-top">
              <div class="pick-slot-main">
                ${roleTag(pk.role)}
                ${heroImage(h.name, 28)}<span class="pick-hero-name">${h.name}</span>
                ${tier ? `<span class="tier-badge ${tierClass(tier)}">${tier}</span>` : ''}
              </div>
              <div class="pick-slot-meta-right">
                ${isOffRole ? `<span class="pick-flag txt-loss">OFF</span>` : ''}
                ${pk.isSig ? `<span class="pick-flag txt-warn">SIG</span>` : ''}
                ${
                  draft.completed && side === 'U'
                    ? `<button
                        type="button"
                        class="btn-icon pick-swap-btn"
                        title="${L('Tukar hero antar role', 'Flex swap hero')}"
                        aria-label="${L(`Tukar hero ${h.name} dengan slot berikutnya`, `Flex swap ${h.name} with next slot`)}"
                        data-action="draft-swap-roles"
                        data-idx-a="${idx}"
                        data-idx-b="${(idx + 1) % 5}"
                      >${icon('swap', 12)}</button>`
                    : ''
                }
              </div>
            </div>
            <div class="pick-slot-sub num">
              <span>${pk.playerName}</span>
              <span class="txt-muted">· ${h.damageType.slice(0, 3)}${h.isFrontline ? ' · FRT' : ''} · CC ${h.ccScore} · ${h.powerCurve.early}/${h.powerCurve.mid}/${h.powerCurve.late}</span>
            </div>
          `
              : `
            <div class="pick-slot-empty">
              ${isActiveSlot ? L('Memilih Hero...', 'Selecting Hero...') : `Pick #${idx + 1}`}
            </div>
          `
          }
        </div>
      `;
    }).join('');
  };

  const q = draft.searchQuery.trim().toLowerCase();
  const filteredHeroes = HEROES.filter((h) => {
    if (draft.roleFilter !== 'ALL' && !h.roles.includes(draft.roleFilter)) return false;
    if (q && !h.name.toLowerCase().includes(q) && !h.roles.some((r) => r.toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => {
    const ua = used.has(a.id) ? 1 : 0;
    const ub = used.has(b.id) ? 1 : 0;
    if (ua !== ub) return ua - ub;
    const sa = hints[a.id]?.score ?? 0;
    const sb = hints[b.id]?.score ?? 0;
    return sb - sa;
  });

  const ev = draft.evaluation;

  const headerTile = renderTile({
    title: `10-BAN DRAFT · ${m.label} · GAME ${m.gameNum} (Bo${m.bestOf})`,
    iconName: 'target',
    size: 'full',
    accent: 'club',
    action: !draft.completed
      ? `<button type="button" class="btn-primary" data-action="draft-delegate">${icon('cpu', 14)} ${L('Serahkan draft ke staf', 'Delegate to Coach AI')}</button>`
      : `<button type="button" class="btn-primary" data-action="draft-begin-live">${icon('play', 14)} ${L(`Masuk arena, Game ${m.gameNum}`, `Enter Arena — Game ${m.gameNum}`)}</button>`,
    body: `
      <div class="po-meta-strip">
        <span>${icon('flask', 12)} ${patch.version}</span>
        <span class="txt-muted">·</span>
        <span>${icon('map', 12)} <span class="txt-bold">${L(m.mapMechanic.nameId, m.mapMechanic.nameEn)}</span></span>
        <span class="txt-muted">·</span>
        <span>${L('First Pick:', 'First Pick:')} <span class="txt-bold">${draft.firstPickSide === 'U' ? m.uTeam.short : m.opp.short}</span></span>
        <span class="txt-muted">·</span>
        <span class="txt-sec">${L(m.mapMechanic.descId, m.mapMechanic.descEn)}</span>
      </div>

      <div class="draft-turn-banner draft-turn-inline ${draft.completed ? 'done' : step?.action === 'BAN' ? 'ban' : 'pick'}">
        <span class="draft-turn-title num">${phaseTitle}</span>
        <span class="draft-turn-sub num">
          ${m.uTeam.short} ${m.uScore} – ${m.oScore} ${m.opp.short}
        </span>
      </div>

      ${
        targetBanHero && !draft.completed && !used.has(targetBanHero.id)
          ? `
        <div class="draft-alert-strip">
          ${icon('alert', 14)}
          <span>
            <span class="txt-bold">${L('Saran Target-Ban:', 'Target-Ban Alert:')}</span>
            ${L('Hero carry lawan di game sebelumnya adalah', 'Enemy carry hero in the previous game was')}
            <span class="txt-warn txt-bold">${targetBanHero.name}</span> — ${L('pertimbangkan untuk di-BAN.', 'consider banning it.')}
          </span>
        </div>
      `
          : ''
      }
    `
  });

  const userColTile = renderTile({
    title: `${m.uTeam.name}${draft.firstPickSide === 'U' ? ' · 1ST' : ''}`,
    cls: 'draft-col-tile draft-col-user',
    action: `<span class="draft-series-score num tU">${L('Seri', 'Series')} ${m.uScore}</span>`,
    body: `
      <div class="lbl-sm">BANS (${draft.userBans.length}/5)</div>
      <div class="ban-strip mb-10">${renderBanRow(draft.userBans, 'U')}</div>
      <div class="lbl-sm">PICKS (${draft.userPicks.length}/5)</div>
      <div class="pick-col-list">${renderPickColumn('U')}</div>
    `
  });

  const oppColTile = renderTile({
    title: `${m.opp.name}${draft.firstPickSide === 'O' ? ' · 1ST' : ''}`,
    cls: 'draft-col-tile draft-col-opp',
    action: `<span class="draft-series-score num tO">${L('Seri', 'Series')} ${m.oScore}</span>`,
    body: `
      <div class="lbl-sm">BANS (${draft.oppBans.length}/5)</div>
      <div class="ban-strip mb-10">${renderBanRow(draft.oppBans, 'O')}</div>
      <div class="lbl-sm">PICKS (${draft.oppPicks.length}/5)</div>
      <div class="pick-col-list">${renderPickColumn('O')}</div>
    `
  });

  const centerTile = !draft.completed
    ? renderTile({
        title: L('Pool Hero MLBB', 'MLBB Hero Pool'),
        iconName: 'layers',
        cls: 'draft-center-tile',
        action: `<span class="txt-muted num draft-pool-count">${filteredHeroes.filter((h) => !used.has(h.id)).length} ${L('tersedia', 'available')}</span>`,
        body: `
          <div class="draft-pool-toolbar">
            <div class="draft-role-filters" role="group" aria-label="${L('Filter role hero', 'Filter hero role')}">
              ${(['ALL', ...ROLES] as const)
                .map(
                  (r) => `
                <button
                  type="button"
                  class="btn-sm ${draft.roleFilter === r ? 'speed-btn active' : ''}"
                  aria-pressed="${draft.roleFilter === r ? 'true' : 'false'}"
                  data-action="draft-role-filter"
                  data-role="${r}"
                >${r}</button>
              `
                )
                .join('')}
            </div>
            <input
              type="text"
              id="draftHeroSearch"
              class="draft-search-input"
              data-draft-search="1"
              placeholder="${L('Cari hero...', 'Search hero...')}"
              aria-label="${L('Cari hero di draft', 'Search hero in draft')}"
              value="${draft.searchQuery.replace(/"/g, '&quot;')}"
            />
          </div>

          ${
            filteredHeroes.length > 0
              ? `
            <div class="hero-grid">
              ${filteredHeroes
                .map((h) => {
                  const isUsed = used.has(h.id);
                  const tier = getEffectiveMetaTier(h, patch);
                  const isBuffed = patch.buffedIds.includes(h.id);
                  const isNerfed = patch.nerfedIds.includes(h.id);
                  const hint = hints[h.id];
                  const isTopRec = !isUsed && hint && hint.score >= 10.5;
                  const dmgTag = h.damageType === 'PHYSICAL' ? 'PHY' : h.damageType === 'MAGIC' ? 'MAG' : h.damageType === 'TRUE' ? 'TRU' : 'HYB';
                  const usedTitle = isUsed ? L('Hero sudah di-ban atau dipilih', 'Hero already banned or picked') : `${h.name} (${h.primaryRoles.join('/')})`;
                  return `
                    <button
                      type="button"
                      class="hero-tile ${isUsed ? 'used' : ''} ${isTopRec ? 'rec' : ''} hero-edge-${tier.toLowerCase()}"
                      data-action="draft-select-hero"
                      data-hero-id="${h.id}"
                      title="${usedTitle}"
                      ${isUsed ? 'disabled' : ''}
                    >
                      <div class="hero-tile-head">
                        ${heroImage(h.name)}<span class="hero-tile-name">${h.name}</span>
                        <span class="tier-badge ${tierClass(tier)}">${tier}${isBuffed ? '+' : isNerfed ? '-' : ''}</span>
                      </div>
                      <div class="hero-tile-roles num">
                        ${h.primaryRoles.join('/')}${h.flexRoles.length ? ` (${h.flexRoles.join('/')})` : ''} · ${dmgTag}${h.isFrontline ? ' · FRT' : ''} · CC${h.ccScore}
                      </div>
                      ${
                        hint && hint.badges.length
                          ? `<div class="hero-tile-hints">${hint.badges.slice(0, 2).map((b) => `<span>${stripEmoji(b)}</span>`).join('')}</div>`
                          : ''
                      }
                    </button>
                  `;
                })
                .join('')}
            </div>
          `
              : renderTileEmpty(
                  L('Tidak ada hero yang cocok dengan filter.', 'No heroes match your filter.'),
                  L('Coba ubah role atau kata kunci pencarian.', 'Try another role or search term.')
                )
          }
        `
      })
    : renderTile({
        title: L('Ringkasan Akhir Draft', 'Final Draft Summary'),
        iconName: 'barChart',
        cls: 'draft-center-tile',
        footer: `
          <button type="button" class="btn-primary btn-full" data-action="draft-begin-live">
            ${icon('play', 14)} ${L(`Mulai Game ${m.gameNum}`, `Enter Arena — Start Game ${m.gameNum} (Live 2D)`)}
          </button>
        `,
        body: ev
          ? `
          <div class="result-banner draft-summary-banner ${ev.advantage >= 0.4 ? 'win' : ev.advantage <= -0.4 ? 'loss' : ''}">
            ${stripEmoji(L(ev.summaryId, ev.summaryEn))}
          </div>

          <div class="stat-row">
            <div class="stat-pill">
              <div class="lbl">${m.uTeam.short} Comp</div>
              <div class="val tU num">${ev.userComp.grade} (${ev.userScore})</div>
            </div>
            <div class="stat-pill">
              <div class="lbl">${m.opp.short} Comp</div>
              <div class="val tO num">${ev.oppComp.grade} (${ev.oppScore})</div>
            </div>
            <div class="stat-pill">
              <div class="lbl">Counter / Struct</div>
              <div class="val num ${ev.counterScore + ev.userComp.structuralPenalty >= 0 ? 'txt-win' : 'txt-loss'}">
                ${ev.counterScore >= 0 ? '+' : ''}${ev.counterScore} / ${ev.userComp.structuralPenalty}
              </div>
            </div>
          </div>

          <div class="kv-list">
            <div class="kv-row">
              <span class="kv-lbl">${L('Identitas', 'Identity')} (${m.uTeam.short})</span>
              <span class="kv-val tU">${stripEmoji(getHeroArchetypeLabel(ev.userArchetype, lang))}</span>
            </div>
            <div class="kv-row">
              <span class="kv-lbl">${L('Identitas', 'Identity')} (${m.opp.short})</span>
              <span class="kv-val tO">${stripEmoji(getHeroArchetypeLabel(ev.oppArchetype, lang))}</span>
            </div>
            <div class="kv-row">
              <span class="kv-lbl">${L('Signature Hero Aktif', 'Active Signature Heroes')}</span>
              <span class="kv-val ${ev.userSignatureHits.length ? 'txt-warn' : 'txt-muted'}">
                ${ev.userSignatureHits.length ? ev.userSignatureHits.join(', ') : L('Tidak ada', 'None')}
              </span>
            </div>
          </div>

          <div class="tile-divider"></div>
          <p class="draft-summary-tip">
            ${L('Hero yang cocok di beberapa peran bisa ditukar lewat tombol tukar di daftar pick kita. Gaya main juga masih bisa diubah.', 'Tip: Use the swap icon in your pick list to flex-swap heroes, or change Stance in the Analyzer before starting.')}
          </p>
        `
          : renderTileEmpty(L('Evaluasi draft tidak tersedia.', 'Draft evaluation unavailable.'))
      });

  // One column (narrow screens): the turn stays in view while the hero pool scrolls
  const turnCls = draft.completed ? 'done' : step?.action === 'BAN' ? 'ban' : 'pick';
  const dockRow = (short: string, side: 'U' | 'O'): string => {
    const picks = side === 'U' ? draft.userPicks : draft.oppPicks;
    return `
      <div class="draft-dock-row">
        <span class="txt-bold ${side === 'U' ? 'tU' : 'tO'}">${short} <span class="num">${picks.length}/5</span></span>
        <span class="draft-dock-picks">${picks.map((pk) => getHeroById(pk.heroId)?.name ?? '').filter(Boolean).join(', ') || L('Belum memilih', 'No picks yet')}</span>
      </div>`;
  };
  const dock = `
    <div class="draft-turn-banner draft-dock ${turnCls}">
      <span class="draft-turn-title num">${phaseTitle}</span>
      ${dockRow(m.uTeam.short, 'U')}
      ${dockRow(m.opp.short, 'O')}
    </div>`;

  return `
    <div class="match-stack draft-stack">
      ${dock}
      <div class="tile-grid">
        ${headerTile}
        ${ev ? renderLiveAnalyzer(m, ev.userComp, ev.oppComp) : ''}
      </div>
      <div class="draft-board">
        ${userColTile}
        ${centerTile}
        ${oppColTile}
      </div>
    </div>
  `;
}
