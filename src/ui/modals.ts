import { professionalismHint } from '../engine/development';
import { freeScoutSlots, getScoutAssignments, isOwnPlayer, looksLikeWonderkid, scoutView, visibleTrait } from '../engine/scouting';
import { scoutRangeValue } from './components/scoutDisplay';
import type { IndivFocusId, MatchModalResult, OffSeasonReport, Player } from '../types';
import { PERSONALITY_INFO } from '../data/chatLines';
import { ensurePersonality } from '../engine/playerChat';
import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { getCareer, getTierName, updateEloBadge } from '../core/storage';
import { ROLES, TEAM_SEASON_POOL } from '../data/rosters';
import { INDIV_FOCUSES } from '../data/tactics';
import { getAllSearchableClubs, openClubInfo } from '../engine/clubInfoEngine';
import { ATTR_META, calcRoleOvr, fmtIDR, natFlag } from '../engine/ovr';
import { signWorldPlayer } from '../engine/season';
import { playerPhoto } from './components/packImage';
import { avgForm, effRating, initPlayerDyn, moraleBadge } from '../engine/team';
import { ratingValue, roleTag, statBar } from './components/primitives';
import { renderRadarChart } from './components/radarChart';
import { renderTileEmpty } from './components/tile';
import { onGlobalKeydown, registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { renderFactorLine } from './analysisView';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function trapFocusInContainer(container: HTMLElement | null, event: KeyboardEvent): boolean {
  if (!container || event.key !== 'Tab') return false;
  const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0
  );
  if (focusables.length === 0) {
    event.preventDefault();
    return true;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (event.shiftKey) {
    if (!active || active === first || !container.contains(active)) {
      event.preventDefault();
      last.focus();
      return true;
    }
  } else if (!active || active === last || !container.contains(active)) {
    event.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

let activeDrawerPlayerId: string | null = null;
let drawerReturnFocus: HTMLElement | null = null;
let modalReturnFocus: HTMLElement | null = null;
let drawerBindingsReady = false;

export function getSelectedPlayerId(): string | null {
  return activeDrawerPlayerId;
}

function syncTableSelectedRows(playerId: string | null): void {
  if (typeof document === 'undefined') return;
  const rows = document.querySelectorAll<HTMLTableRowElement>('tr[data-row-key]');
  rows.forEach((tr) => {
    const match = playerId !== null && tr.dataset.rowKey === playerId;
    tr.classList.toggle('dt-selected', match);
  });
}

export function initDrawerBindings(): void {
  if (drawerBindingsReady) return;
  drawerBindingsReady = true;

  registerActions({
    'drawer-close': () => {
      closeDrawer();
    },
    'modal-close': () => {
      closeModal();
    },
    'modal-open-club': (el) => {
      const clubId = el.dataset.club;
      if (clubId) {
        closeModal();
        openClubInfo(clubId);
      }
    },
    'modal-reset-hof': () => {
      resetCareerData();
    },
    'drawer-set-focus': (el) => {
      const slot = Number(el.dataset.slot);
      const focus = el.dataset.focus as IndivFocusId | undefined;
      if (Number.isNaN(slot) || !focus) return;
      const p = STATE.roster[slot];
      if (!p) return;
      p.indivFocus = focus;
      requestRender();
      openPlayerProfileModal(slot);
    },
    'drawer-sign-player': (el) => {
      const playerId = el.dataset.playerId;
      if (!playerId) return;
      signWorldPlayer(playerId);
      closeDrawer();
    }
  });

  onGlobalKeydown((event) => {
    if (event.key !== 'Tab') return;
    const modalBackdrop = document.getElementById('modalBackdrop');
    if (modalBackdrop?.classList.contains('open')) {
      return trapFocusInContainer(document.getElementById('modalContent'), event);
    }
    const drawer = document.getElementById('playerDrawer');
    if (drawer?.classList.contains('open')) {
      return trapFocusInContainer(drawer, event);
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.dataset?.dbSearch !== '1') return;
      const pos = el.selectionStart ?? el.value.length;
      openDatabaseModal(el.value);
      const refreshed = document.getElementById('dbSearchInput') as HTMLInputElement | null;
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

export function openModal(html: string): void {
  closeDrawer();
  const backdrop = document.getElementById('modalBackdrop');
  const wasOpen = Boolean(backdrop?.classList.contains('open'));
  if (!wasOpen && typeof document !== 'undefined') {
    modalReturnFocus = document.activeElement as HTMLElement | null;
  }
  const content = document.getElementById('modalContent');
  if (content) content.innerHTML = html;
  if (backdrop) {
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }
  if (!wasOpen && content) {
    const firstFocus = content.querySelector<HTMLElement>('input, button, select, [tabindex]');
    firstFocus?.focus?.();
  }
}

export function closeModal(): void {
  const backdrop = document.getElementById('modalBackdrop');
  const wasOpen = Boolean(backdrop?.classList.contains('open'));
  if (backdrop) {
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }
  closeDrawer();
  if (wasOpen && modalReturnFocus && typeof modalReturnFocus.focus === 'function' && document.contains(modalReturnFocus)) {
    modalReturnFocus.focus();
  }
  modalReturnFocus = null;
}

export function openDrawer(html: string, playerId: string | null = null): void {
  if (typeof document === 'undefined') return;
  if (!activeDrawerPlayerId) {
    drawerReturnFocus = document.activeElement as HTMLElement | null;
  }
  activeDrawerPlayerId = playerId;
  const drawer = document.getElementById('playerDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  if (drawer) {
    drawer.innerHTML = html;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    const closeBtn = drawer.querySelector<HTMLElement>('[data-action="drawer-close"]');
    closeBtn?.focus?.();
  }
  if (backdrop) backdrop.classList.add('open');
  syncTableSelectedRows(playerId);
}

export function closeDrawer(): void {
  if (typeof document === 'undefined') return;
  const wasOpen = activeDrawerPlayerId !== null || Boolean(document.getElementById('playerDrawer')?.classList.contains('open'));
  activeDrawerPlayerId = null;
  const drawer = document.getElementById('playerDrawer');
  const backdrop = document.getElementById('drawerBackdrop');
  if (drawer) {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }
  if (backdrop) backdrop.classList.remove('open');
  syncTableSelectedRows(null);
  if (wasOpen && drawerReturnFocus && typeof drawerReturnFocus.focus === 'function' && document.contains(drawerReturnFocus)) {
    drawerReturnFocus.focus();
  }
  drawerReturnFocus = null;
}

export function openDatabaseModal(query = ''): void {
  const q = query.trim().toLowerCase();
  const clubsMatched = getAllSearchableClubs().filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.short.toLowerCase().includes(q) || c.league.toLowerCase().includes(q)
  );
  const filtered = TEAM_SEASON_POOL.filter((ts) => {
    if (!q) return true;
    return (
      ts.orgName.toLowerCase().includes(q) ||
      `s${ts.season}`.includes(q) ||
      ts.players.some((p) => p.baseName.toLowerCase().includes(q) || p.trait.toLowerCase().includes(q))
    );
  });

  const html = `
    <div class="modal-head">
      <h2 class="modal-title">${icon('database', 16)} ${L('Pencarian Global Klub & Database S1–S18', 'Global Club Search & S1–S18 Database')}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <input
      type="text"
      id="dbSearchInput"
      class="form-input modal-search-input"
      data-db-search="1"
      placeholder="${L('Cari klub, pemain, atau season (contoh: ONIC, BTR, Kairi, Kagendra, S18)...', 'Search club, player, or season (e.g. ONIC, BTR, Kairi, Kagendra, S18)...')}"
      aria-label="${L('Cari klub, pemain, atau season', 'Search club, player, or season')}"
      value="${query.replace(/"/g, '&quot;')}"
    />
    ${
      STATE.teams.length > 0 && clubsMatched.length > 0
        ? `
      <div class="modal-section">
        <div class="lbl-sm">${L('Dossier Klub Aktif (Klik untuk Info Klub)', 'Active Club Dossiers (Click to Open Team Info)')}</div>
        <div class="modal-club-grid">
          ${clubsMatched
            .slice(0, 14)
            .map(
              (c) => `
            <button type="button" class="btn-sm modal-club-chip" data-action="modal-open-club" data-club="${c.id}">
              <span class="txt-bold">${c.name}</span>
              <span class="txt-muted modal-club-lg">${c.league}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }
    <div class="modal-scroll-list">
      ${
        filtered.length > 0
          ? filtered
              .map(
                (ts) => `
          <div class="modal-db-row">
            <div class="flex-between">
              <div class="modal-db-title">
                <span class="txt-bold">${ts.orgName} — Season ${ts.season}</span>
                <span class="txt-warn modal-db-badge">${stripEmoji(ts.badge)}</span>
              </div>
              <span class="txt-muted modal-db-era">${ts.era}</span>
            </div>
            <div class="modal-db-roster num">
              ${ts.players
                .map(
                  (p) =>
                    `<span class="modal-db-player"><span class="txt-muted">${p.role}</span> <span class="txt-bold">${p.baseName}</span> ${ratingValue(p.rating)}</span>`
                )
                .join('')}
            </div>
          </div>
        `
              )
              .join('')
          : renderTileEmpty(L('Tidak ditemukan hasil di database S1–S18.', 'No matching entries in S1–S18 database.'))
      }
    </div>
  `;
  openModal(html);
  const inp = document.getElementById('dbSearchInput') as HTMLInputElement | null;
  if (inp) {
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }
}

export function showMatchModal(title: string, results: MatchModalResult[]): void {
  const html = `
    <div class="modal-head">
      <h2 class="modal-title">${icon('activity', 16)} Match Report — ${title}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <div class="modal-match-list">
      ${results
        .map(
          (m) => `
        <div class="modal-match-block">
          <div class="flex-between mb-10">
            <div class="match-row-identity">
              <span class="tag ${m.won ? 'green' : 'red'}">${m.won ? 'VICTORY' : 'DEFEAT'}</span>
              <span class="txt-bold num">${STATE.config.teamName} ${m.uScore} – ${m.oScore} ${m.opp.name}</span>
            </div>
            ${m.label ? `<span class="txt-warn num modal-db-badge">${m.label}</span>` : ''}
          </div>
          <div class="series-games-list">
            ${m.games
              .map(
                (g) => `
              <div class="log-entry ${g.winner === 'USER' ? 'win' : 'loss'} series-game-entry">
                <div class="series-game-head num">
                  <span><b>Game ${g.g}</b> (${g.mins}m) — <b>${g.winnerName} WIN</b></span>
                  <span class="txt-sec">Kills ${g.killsA}–${g.killsB} · MVP: <span class="txt-warn txt-bold">${stripEmoji(g.mvp)}</span></span>
                </div>
                <div class="series-game-moment">${stripEmoji(g.moment)}</div>
                ${g.triggers.length ? `<div class="series-game-triggers">${g.triggers.map(stripEmoji).join(' · ')}</div>` : ''}
                ${renderFactorLine(g.factors)}
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
        )
        .join('')}
    </div>
    <div class="modal-footer-actions">
      <button type="button" class="btn-primary btn-full" data-action="modal-close">${t('close')}</button>
    </div>
  `;
  openModal(html);
}

export function resetCareerData(): void {
  if (confirm(L('Reset semua data Hall of Fame?', 'Reset all Hall of Fame data?'))) {
    localStorage.removeItem('mpl16_career');
    updateEloBadge();
    openHallOfFame();
  }
}

export function openHallOfFame(): void {
  const c = getCareer();
  const mc = STATE.managerCareer;
  const html = `
    <div class="modal-head">
      <h2 class="modal-title">${icon('trophy', 16)} ${t('hofTitle')}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <div class="stat-row">
      <div class="stat-pill"><div class="lbl">Career Tier</div><div class="val txt-warn">${getTierName(c.elo)} (${c.elo})</div></div>
      <div class="stat-pill"><div class="lbl">16-0 Perfect</div><div class="val txt-info">${c.perfects}</div></div>
      <div class="stat-pill"><div class="lbl">MPL ID</div><div class="val">${c.domesticTitles}</div></div>
      <div class="stat-pill"><div class="lbl">World</div><div class="val txt-win">${c.worldTitles}</div></div>
    </div>
    ${
      mc && (mc.seasonsManaged > 0 || mc.recordFeeJt > 0)
        ? `
      <div class="match-callout">
        <span class="txt-bold num">
          ${L('Karir Manajer Aktif:', 'Active Dynasty Manager:')} Rep ${mc.reputation}/100 · ${mc.seasonsManaged} ${L('Musim', 'Seasons')} (${mc.totalWins}W–${mc.totalLosses}L) · ${mc.mplTitles} MPL · ${mc.intlTitles} Global
        </span>
        ${mc.recordFeeJt > 0 ? `<span class="txt-sec">${L('Rekor Transfer:', 'Transfer Record:')} ${stripEmoji(mc.recordTransferTxt)}</span>` : ''}
      </div>
    `
        : ''
    }
    ${
      c.records.length === 0
        ? renderTileEmpty(t('noRecords'))
        : `
      <div class="modal-table-wrap">
        <table class="dt-table">
          <thead><tr><th>Date</th><th>Team</th><th>Mode</th><th>Record</th><th>Seed</th><th>Title</th></tr></thead>
          <tbody>
            ${c.records
              .map(
                (r) => `
              <tr>
                <td class="num txt-sec">${r.date}</td>
                <td><span class="txt-bold">${r.team}</span></td>
                <td><span class="tag">${r.mode}</span></td>
                <td class="num ${r.perfect ? 'txt-info' : ''}"><span class="txt-bold">${r.rec}</span> <span class="txt-muted">(#${r.rank})</span></td>
                <td><code>${r.seed}</code></td>
                <td>${r.worldChamp ? '<span class="tag green">World</span>' : r.domChamp ? '<span class="tag gold">MPL ID</span>' : '<span class="txt-muted">–</span>'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
    }
    <div class="modal-footer-actions">
      <button type="button" class="btn-danger" data-action="modal-reset-hof">${L('Reset Data', 'Reset Data')}</button>
      <button type="button" class="btn-primary" data-action="modal-close">${t('close')}</button>
    </div>
  `;
  openModal(html);
}

export function copyShareCard(): void {
  const s = STATE.summary;
  if (!s) return;
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const rosterTxt = starters.map((p, i) => `${ROLES[i]}: ${p.name}`).join(' | ');
  const txt = [
    `MPL ID ESPORTS MANAGER (SEASON ${STATE.seasonNum})`,
    `Team: ${s.userTeam.name} (${STATE.config.mode})`,
    `Regular Season: ${s.userTeam.wins}-${s.userTeam.losses} (#${s.userRank})`,
    `Result: ${s.badges.map(stripEmoji).join(' | ') || 'Completed Season'}`,
    `Coach: ${STATE.coach?.name ?? '-'} | ${rosterTxt}`,
    `Seed: ${STATE.seed}`
  ].join('\n');
  navigator.clipboard?.writeText(txt);
  const btn = document.getElementById('shareBtn');
  if (btn) btn.textContent = t('copied');
}

function drawerMoraleCls(cls: string): string {
  if (cls === 'green' || cls === 'cyan') return 'txt-win';
  if (cls === 'red') return 'txt-loss';
  if (cls === 'gold') return 'txt-warn';
  return 'txt-sec';
}

function drawerAttrTone(val: number): 'win' | 'info' | 'warn' | 'loss' {
  if (val >= 82) return 'win';
  if (val >= 75) return 'info';
  if (val >= 65) return 'warn';
  return 'loss';
}

/**
 * Rule 04: Right-Side Slide-Over Player Inspector Drawer (420px desktop, full-screen sheet on mobile).
 */
function renderPlayerDrawerHtml(p: Player, rosterSlotIdx: number | null): string {
  initPlayerDyn(p);
  const attrs = p.attrs!;
  const roleOvr = calcRoleOvr(attrs, p.role);
  const eff = effRating(p);
  const stam = p.stamina ?? 92;
  const mor = p.morale ?? 74;
  const sharp = p.sharpness ?? 62;
  const mb = moraleBadge(mor);
  const slotLbl = rosterSlotIdx !== null ? (rosterSlotIdx < 5 ? ROLES[rosterSlotIdx] : `SUB ${rosterSlotIdx - 4}`) : p.tier || 'PLAYER';
  const contract = p.contract;
  const isOwned = rosterSlotIdx !== null;
  const canSignNow = !isOwned && (p.tier === 'LFT' || p.transferListed);
  const windowLocked =
    STATE.config.gameType === 'CAREER_S18' &&
    STATE.screen === 'SEASON' &&
    STATE.calDay >= 7 &&
    !(STATE.roster.length < 5 && p.tier === 'LFT');
  const rosterFull = STATE.roster.length >= 8;
  const signBlockedReason = windowLocked
    ? L('Bursa transfer ditutup selama Regular Season — buka kembali di Off-Season', 'Transfer window closed during Regular Season — opens in Off-Season')
    : rosterFull
      ? L('Slot roster penuh (8/8) — turunkan 1 cadangan ke Academy dulu', 'First team full (8/8) — demote a sub to Academy first')
      : '';
  const secRoleTxt = p.secondaryRoles && p.secondaryRoles.length ? `${p.role} / ${p.secondaryRoles.join(', ')}` : p.role;
  // Fog of war: other clubs' players are seen through our scouts' estimates
  const own = isOwned || isOwnPlayer(p);
  const sv = scoutView(p);
  const showPersona = own || sv.showsPersonality;
  const radarAttrs = own ? attrs : sv.estAttrs;
  const scoutAssign = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === p.id);

  return `
    <div class="drawer-header">
      ${playerPhoto(p.baseName, 72)}
      <div class="drawer-head-info">
        <div class="drawer-head-meta">
          ${roleTag(slotLbl, rosterSlotIdx !== null && rosterSlotIdx >= 5)}
          ${natFlag(p.nationality)}
          ${looksLikeWonderkid(p) ? '<span class="tag gold">WK</span>' : p.transferListed ? '<span class="tag red">LISTED</span>' : ''}
          ${showPersona ? `<span class="tag purple">${L(PERSONALITY_INFO[ensurePersonality(p)].id, PERSONALITY_INFO[ensurePersonality(p)].en)}</span>` : `<span class="tag">${L('Kepribadian ?', 'Personality ?')}</span>`}
        </div>
        <h2 class="drawer-player-name">${p.baseName}</h2>
        <div class="drawer-player-sub">
          ${p.orgName} · ${secRoleTxt} · ${L('Usia', 'Age')} <span class="txt-bold num">${p.age ?? 20}</span> · ${stripEmoji(own ? p.trait : visibleTrait(p))}
        </div>
      </div>
      <button type="button" class="btn-icon" data-action="drawer-close" aria-label="${L('Tutup Inspektor Pemain', 'Close Player Inspector')}">${icon('x', 16)}</button>
    </div>

    <div class="drawer-body">
      <div class="stat-row">
        <div class="stat-pill"><div class="lbl">OVR</div><div class="val">${own ? ratingValue(roleOvr) : scoutRangeValue(sv.ovr, sv.knowledge)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Kondisi hari ini', 'Form today')}</div><div class="val">${own ? ratingValue(eff) : '<span class="txt-muted">?</span>'}</div></div>
        <div class="stat-pill"><div class="lbl">Potential</div><div class="val">${own ? ratingValue(p.potential ?? Math.round(roleOvr)) : scoutRangeValue(sv.pa, sv.knowledge)}</div></div>
      </div>
      ${
        own
          ? ''
          : `
      <div class="drawer-section">
        <div class="lbl-sm">${L('Pengetahuan Scout', 'Scout Knowledge')}</div>
        ${statBar(sv.knowledge, sv.knowledge >= 60 ? 'info' : 'warn', `${L('Pengetahuan', 'Knowledge')} ${sv.knowledge}%`)}
        <div class="kv-list">
          <div class="kv-row">
            <span class="kv-lbl">${sv.knowledge}% · ${sv.known ? L('Data lengkap', 'Fully known') : L('Nilai miring = perkiraan', 'Italic = estimate')}</span>
            <span class="kv-val">${
              sv.known
                ? ''
                : scoutAssign
                  ? `<button type="button" class="btn-sm" data-action="scout-cancel" data-assign-id="${scoutAssign.id}">${L('Batalkan Pantauan', 'Stop Scouting')}</button>`
                  : `<button type="button" class="btn-sm" data-action="scout-assign-player" data-player-id="${p.id}" ${freeScoutSlots() <= 0 ? `disabled title="${L('Semua scout sedang bertugas', 'All scouts are busy')}"` : ''}>${L('Tugaskan Scout', 'Assign Scout')}</button>`
            }</span>
          </div>
        </div>
      </div>`
      }

      <div class="drawer-radar-box">
        <div class="lbl-sm">${L('Radar 6 Atribut', '6-Axis Attribute Radar')}</div>
        ${renderRadarChart(radarAttrs, 224)}
      </div>

      <div class="drawer-section">
        <div class="lbl-sm">${L('Rincian 6 Atribut Inti', '6 Core Attributes')}</div>
        <div class="drawer-attr-list">
          ${ATTR_META.map((m) => {
            const val = Math.round(radarAttrs[m.key]);
            return `
              <div class="drawer-attr-row">
                <div class="drawer-attr-top">
                  <span><span class="txt-bold">${m.short}</span> <span class="txt-muted">${L(m.idName, m.enName)}</span></span>
                  ${own ? ratingValue(val, 'attr-num') : scoutRangeValue(sv.attrs[m.key], sv.knowledge, 'attr-num')}
                </div>
                ${statBar(val, drawerAttrTone(val), `${m.short} ${val}`)}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      ${
        p.signatureHeroes && p.signatureHeroes.length
          ? `
        <div class="drawer-section">
          <div class="lbl-sm">${L('Signature Heroes', 'Signature Heroes')}</div>
          <div class="drawer-hero-list">${p.signatureHeroes.join(' · ')}</div>
        </div>
      `
          : ''
      }

      <div class="drawer-section">
        <div class="lbl-sm">${L('Kondisi, Mental & Kepribadian', 'Condition, Morale & Personality')}</div>
        ${
          own
            ? `<div class="stat-row">
          <div class="stat-pill"><div class="lbl">Stamina</div><div class="val num">${stam}%</div></div>
          <div class="stat-pill"><div class="lbl">Sharp</div><div class="val num">${sharp}%</div></div>
          <div class="stat-pill"><div class="lbl">Morale</div><div class="val ${drawerMoraleCls(mb.cls)}">${mb.txt}</div></div>
        </div>`
            : ''
        }
        <div class="kv-list">
          <div class="kv-row">
            <span class="kv-lbl">${L('Ambisi / Loyalitas', 'Ambition / Loyalty')}</span>
            <span class="kv-val">${showPersona ? `${p.ambition ?? 6} / ${p.loyalty ?? 6}` : '? / ?'}</span>
          </div>
          ${
            showPersona
              ? `<div class="kv-row"><span class="kv-lbl">${L('Sikap Latihan', 'Training Attitude')}</span><span class="kv-val">${professionalismHint(p)}</span></div>`
              : ''
          }
          <div class="kv-row">
            <span class="kv-lbl">${L('Form Terakhir', 'Recent Form')}</span>
            <span class="kv-val">${avgForm(p)} (${p.gamesPlayed ?? 0}G)</span>
          </div>
          ${
            (p.burnoutDays ?? 0) > 0
              ? `<div class="kv-row"><span class="txt-loss">Burnout / Wrist Strain</span><span class="kv-val txt-loss">${p.burnoutDays}d</span></div>`
              : ''
          }
        </div>
      </div>

      <div class="drawer-section">
        <div class="lbl-sm">${L('Kontrak & Valuasi', 'Contract & Valuation')}</div>
        <div class="kv-list">
          <div class="kv-row">
            <span class="kv-lbl">${L('Gaji Bulanan', 'Monthly Wage')}</span>
            <span class="kv-val">${contract ? fmtIDR(contract.wageMonthlyIDR) : `Rp ${p.salary ?? 50} jt`}/${L('bln', 'mo')}</span>
          </div>
          <div class="kv-row">
            <span class="kv-lbl">${L('Sisa Kontrak', 'Contract Left')}</span>
            <span class="kv-val">${contract ? `${contract.seasonsLeft} ${L('musim', 'yr')}` : `S${p.contractEnd ?? 19}`}</span>
          </div>
          ${
            contract
              ? `<div class="kv-row"><span class="kv-lbl">Release Clause</span><span class="kv-val">${fmtIDR(contract.releaseClauseIDR)}</span></div>`
              : ''
          }
          ${
            p.statsS18
              ? `<div class="kv-row"><span class="kv-lbl">S18 Stats</span><span class="kv-val">${p.statsS18.games}G · ${p.statsS18.wins}W · ${p.statsS18.mvps} MVP · ${p.statsS18.uniqueHeroes}H</span></div>`
              : ''
          }
        </div>
      </div>

      ${
        isOwned
          ? `
        <div class="drawer-section">
          <div class="lbl-sm">${L('Fokus Latihan Individu', 'Individual Training Focus')}</div>
          <div class="focus-seg-grid" role="group" aria-label="${L('Fokus Latihan Individu', 'Individual Training Focus')}">
            ${INDIV_FOCUSES.map(
              (f) => `
              <button
                type="button"
                class="focus-seg-btn ${(p.indivFocus || 'NONE') === f.id ? 'active' : ''}"
                aria-pressed="${(p.indivFocus || 'NONE') === f.id ? 'true' : 'false'}"
                data-action="drawer-set-focus"
                data-slot="${rosterSlotIdx}"
                data-focus="${f.id}"
              >${stripEmoji(L(f.idName, f.enName))}</button>
            `
            ).join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="drawer-actions">
        ${
          canSignNow
            ? `<button
                type="button"
                class="btn-primary drawer-action-grow"
                data-action="drawer-sign-player"
                data-player-id="${p.id}"
                ${signBlockedReason ? `disabled title="${signBlockedReason}"` : ''}
              >${signBlockedReason ? icon('lock', 14) : icon('check', 14)} ${
                windowLocked
                  ? L('Bursa Ditutup', 'Window Closed')
                  : rosterFull
                    ? L('Skuad Penuh (8/8)', 'Squad Full (8/8)')
                    : L('Rekrut ke Skuad', 'Sign to Squad')
              }</button>`
            : ''
        }
        <button type="button" class="btn-sm ${canSignNow ? '' : 'drawer-action-full'}" data-action="drawer-close">${t('close')}</button>
      </div>
    </div>
  `;
}

export function openPlayerProfileModal(slotIdx: number): void {
  const p = STATE.roster[slotIdx];
  if (!p) return;
  openDrawer(renderPlayerDrawerHtml(p, slotIdx), p.id);
}

export function openWorldPlayerModal(playerId: string): void {
  const rosterIdx = STATE.roster.findIndex((r) => r && r.id === playerId);
  const p = rosterIdx >= 0 ? STATE.roster[rosterIdx] : STATE.worldPlayers.find((x) => x.id === playerId);
  if (!p) return;
  openDrawer(renderPlayerDrawerHtml(p, rosterIdx >= 0 ? rosterIdx : null), p.id);
}

export function showOffSeasonReportModal(rep: OffSeasonReport): void {
  const html = `
    <div class="modal-head">
      <div>
        <div class="lbl-sm">OFF-SEASON EVOLUTION · S${rep.fromSeason} → S${rep.toSeason}</div>
        <h2 class="modal-title">${L(`Laporan Perkembangan Skuad & Newgen S${rep.toSeason}`, `Season ${rep.toSeason} Evolution & Newgen Report`)}</h2>
      </div>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>

    <div class="stat-row">
      <div class="stat-pill"><div class="lbl">${L('Newgen Lahir', 'Newgens Spawned')}</div><div class="val txt-info">+${rep.newgensCount}</div></div>
      <div class="stat-pill"><div class="lbl">Wonderkids (PA 90+)</div><div class="val txt-warn">${rep.wonderkids.length}</div></div>
      <div class="stat-pill"><div class="lbl">${L('Pensiun', 'Retired')}</div><div class="val txt-loss">${rep.retired.length}</div></div>
      <div class="stat-pill"><div class="lbl">${L('Coach Baru', 'New Coaches')}</div><div class="val txt-win">+${rep.newCoaches.length}</div></div>
    </div>

    <div class="modal-section">
      <div class="lbl-sm">${L('Perkembangan Skuad Kamu (Age Curve)', 'Your Squad Progression (Age Curve)')}</div>
      <div class="modal-table-wrap">
        <table class="dt-table">
          <thead><tr><th>Role</th><th>Player</th><th class="dt-num">${L('Usia', 'Age')}</th><th class="dt-num">OVR</th><th>Status</th></tr></thead>
          <tbody>
            ${rep.userGrowth
              .map((g) => {
                const diff = +(g.newOvr - g.oldOvr).toFixed(1);
                return `
                  <tr>
                    <td>${roleTag(g.role)}</td>
                    <td><span class="txt-bold">${g.name}</span></td>
                    <td class="dt-num">${g.age}</td>
                    <td class="dt-num">${ratingValue(g.newOvr)} <span class="${diff >= 0 ? 'txt-win' : 'txt-loss'}">(${diff >= 0 ? '+' : ''}${diff})</span></td>
                    <td class="txt-sec">${stripEmoji(g.note)}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    ${
      rep.wonderkids.length > 0
        ? `
      <div class="modal-section">
        <div class="lbl-sm">${L('Laporan Scout: Generational & Elite Wonderkids Baru', 'Scout Alert: New Wonderkids Spawned')}</div>
        <div class="match-react-list">
          ${rep.wonderkids
            .map(
              (w) => `
            <div class="react">
              <span class="match-row-identity">${natFlag(w.nationality)} ${roleTag(w.role)} <span class="txt-bold">${w.name}</span> <span class="txt-muted num">(${w.age}y) — ${w.clubName}</span></span>
              <span class="num txt-warn txt-bold">${(() => {
                const wp = STATE.worldPlayers.find((x) => x.baseName === w.name && x.orgName === w.clubName) ?? STATE.worldPlayers.find((x) => x.baseName === w.name);
                if (!wp) return `OVR ${w.ovr} / PA ${w.potential}`;
                const v = scoutView(wp);
                return `OVR ${scoutRangeValue(v.ovr, v.knowledge)} / PA ${scoutRangeValue(v.pa, v.knowledge)}`;
              })()}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }

    ${
      rep.retired.length > 0
        ? `
      <div class="modal-section">
        <div class="lbl-sm">${L('Pemain Pensiun & Transisi ke Pelatih', 'Retirements & New Coaches')}</div>
        <div class="match-react-list">
          ${rep.retired
            .map(
              (r) => `
            <div class="react">
              <span class="num"><span class="txt-bold">${r.name}</span> <span class="txt-muted">(${r.age}y, ${r.club}, OVR ${r.oldOvr})</span></span>
              <span class="txt-bold ${r.becameCoach ? 'txt-win' : 'txt-muted'}">${r.becameCoach ? L('Menjadi Coach Baru', 'Became Coach') : L('Pensiun', 'Retired')}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }

    <div class="modal-footer-actions">
      <button type="button" class="btn-primary btn-full" data-action="modal-close">
        ${icon('check', 15)} ${L(`Lanjut ke Season ${rep.toSeason}`, `Continue to Season ${rep.toSeason}`)}
      </button>
    </div>
  `;
  openModal(html);
}
