import { looksLikeWonderkid } from '../engine/scouting';
import { scoutOvrCell, scoutOvrText, scoutPaCell } from './components/scoutDisplay';
import type { ClubInfoSubTab, Player } from '../types';
import { L, t } from '../core/i18n';
import { STATE } from '../core/state';
import { ensureBoardState } from '../engine/boardEngine';
import {
  buildClubDossier,
  type ClubDossier,
  getAllSearchableClubs,
  navigateToHubTab,
  openClubInfo,
  resolveClubOrgId,
  setClubInfoTab
} from '../engine/clubInfoEngine';
import { calcCurrentMonthlyWageBillJt, payroll, ensureClubFinances, fmtJt } from '../engine/financeEngine';
import { calcRoleOvr, fmtIDR, natFlag } from '../engine/ovr';
import { clubEmblem } from './components/emblem';
import { formStrip, ratingValue, roleTag, statBar, type StatBarTone } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { renderTile, renderTileEmpty } from './components/tile';
import { knownSignatures } from '../engine/oppScout';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { openPlayerProfileModal, openWorldPlayerModal } from './modals';

let clubInfoBindingsReady = false;

/** His favourites as far as our staff know them. */
function signatureCell(p: Player): string {
  const s = knownSignatures(p);
  const more = s.hidden ? `<span class="txt-muted">${L(`${s.hidden} belum terbaca`, `${s.hidden} unknown`)}</span>` : '';
  return [s.heroes.slice(0, 3).join(', '), more].filter(Boolean).join(', ') || '–';
}

export function initClubInfoBindings(): void {
  if (clubInfoBindingsReady) return;
  clubInfoBindingsReady = true;

  registerActions({
    'club-open': (el) => {
      const clubId = el.dataset.club;
      if (clubId) openClubInfo(clubId);
    },
    'club-open-player': (el) => {
      const slot = el.dataset.slot !== undefined ? Number(el.dataset.slot) : NaN;
      const pid = el.dataset.playerId;
      if (!Number.isNaN(slot) && slot >= 0) {
        openPlayerProfileModal(slot);
      } else if (pid) {
        openWorldPlayerModal(pid);
      }
    },
    'club-nav-tab': (el) => {
      const tab = el.dataset.tab as 'FINANCES' | 'BOARD' | undefined;
      if (tab) navigateToHubTab(tab);
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('change', (ev) => {
      const el = ev.target as HTMLSelectElement | null;
      if (!el || el.dataset?.clubJump !== '1') return;
      if (el.value) openClubInfo(el.value);
    });
  }
}

export function handleClubInfoSubTab(tabId: string): void {
  setClubInfoTab(tabId as ClubInfoSubTab);
}

/** Same measure as rival clubs: plain starter average, without chemistry or playstyle bonuses. */
function userStarterOvr(): number {
  const ps = STATE.roster.slice(0, 5).filter((p) => p !== null);
  return ps.length ? ps.reduce((a, p) => a + (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating), 0) / ps.length : 0;
}

function renderStarBar(rating: number, max = 5): string {
  return `<span class="star-bar" aria-label="${rating} / ${max}">${Array.from({ length: max }, (_, idx) => {
    const active = idx < rating;
    return `<span class="star-icon ${active ? 'star-on' : 'star-off'}">${icon('star', 13)}</span>`;
  }).join('')}</span>`;
}

function renderPlayerClick(p: Player, isUser: boolean, rosterIdx?: number): string {
  if (isUser && typeof rosterIdx === 'number' && rosterIdx >= 0) {
    return `<button type="button" class="link-btn" data-action="club-open-player" data-slot="${rosterIdx}">${p.baseName}</button>`;
  }
  return `<button type="button" class="link-btn" data-action="club-open-player" data-player-id="${p.id}">${p.baseName}</button>`;
}

function renderOverviewTab(d: ClubDossier): string {
  const profileTile = renderTile({
    title: L('Profil & Identitas Klub', 'Club Profile & Identity'),
    iconName: 'landmark',
    body: `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-lbl">${L('Kota & Negara', 'City & Country')}</span><span class="kv-val">${d.city}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Markas / Arena', 'Home Arena / HQ')}</span><span class="kv-val">${d.arena}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Tahun Berdiri', 'Founded')}</span><span class="kv-val num">${d.founded}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Kompetisi', 'Competition')}</span><span class="kv-val">${d.leagueLabel}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Tier Finansial', 'Financial Tier')}</span><span class="kv-val"><span class="tag ${d.tier === 1 ? 'gold' : d.tier === 2 ? 'cyan' : ''}">Tier ${d.tier}</span></span></div>
        ${
          d.academyName && d.academyId
            ? `<div class="kv-row"><span class="kv-lbl">${L('Tim Akademi (MDL)', 'Academy Team (MDL)')}</span><span class="kv-val"><button type="button" class="link-btn" data-action="club-open" data-club="${d.academyId}">${d.academyName}</button></span></div>`
            : ''
        }
        ${
          d.parentOrgId && d.parentOrgName
            ? `<div class="kv-row"><span class="kv-lbl">${L('Klub Induk (MPL)', 'Parent Club (MPL)')}</span><span class="kv-val"><button type="button" class="link-btn" data-action="club-open" data-club="${d.parentOrgId}">${d.parentOrgName}</button></span></div>`
            : ''
        }
      </div>
    `
  });

  const rivalsTile = renderTile({
    title: L('Filosofi Permainan & Rivalitas', 'Club Philosophy & Fierce Rivals'),
    iconName: 'compass',
    body: `
      <p class="match-helper-text">${L(d.philosophyId, d.philosophyEn)}</p>
      <div class="lbl-sm">${L('Rival Sengit (Klik untuk Scouting)', 'Fierce Rivals (Click to Scout)')}</div>
      <div class="nm-actions">
        ${
          d.rivals.length
            ? d.rivals
                .map(
                  (r) => `
                <button type="button" class="btn-sm" data-action="club-open" data-club="${r.id}">
                  ${icon('swords', 12)} ${r.name} (${r.short})
                </button>
              `
                )
                .join('')
            : `<span class="txt-muted">${L('Tidak ada rival domestik terdaftar.', 'No domestic rivalries listed.')}</span>`
        }
      </div>
    `
  });

  const coachTile = renderTile({
    title: L('Pelatih kepala', 'Head Coach & Tactical Perk'),
    iconName: 'shield',
    action: `<span class="tag gold">${d.coach?.perkId || 'PRO'}</span>`,
    body: `
      <div class="club-coach-name">${d.coachName}</div>
      <p class="setup-coach-desc">${stripEmoji(d.coachPerkDesc)}</p>
    `
  });

  const trophyTile = renderTile({
    title: L('Lemari Trofi & Prestasi', 'Trophy Cabinet & Honours'),
    iconName: 'trophy',
    body:
      d.historicalTitles.length > 0
        ? `
        <div class="match-react-list">
          ${d.historicalTitles
            .map(
              (tr) => `
            <div class="react">
              <span class="match-row-identity">${icon('award', 14)} <span class="txt-bold">${tr.label}</span></span>
              <span class="txt-warn txt-bold num">${tr.years}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Belum ada gelar utama tercatat.', 'No major honours recorded yet.'))
  });

  return `
    <div class="grid-season">
      <div class="match-col-stack">
        ${profileTile}
        ${rivalsTile}
      </div>
      <div class="match-col-stack">
        ${coachTile}
        ${trophyTile}
      </div>
    </div>
  `;
}

function renderSquadTab(d: ClubDossier): string {
  const allMain = [...d.starters, ...d.subs];

  const mainSquadTile = renderTile({
    title: L('Skuad Utama (klik pemain untuk profilnya)', 'First Team Squad (Click Player to Inspect)'),
    iconName: 'users',
    action: `<span class="txt-sec num">${allMain.length} ${L('Pemain', 'Players')}</span>`,
    body:
      allMain.length > 0
        ? `
        <div class="tile-table-wrap">
          <table class="dt-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>${L('Pemain', 'Player')}</th>
                <th class="dt-num">${L('Usia', 'Age')}</th>
                <th class="dt-num">OVR</th>
                <th class="dt-num">POT</th>
                <th>${L('Signature Heroes', 'Signature Heroes')}</th>
                <th class="dt-num">${L('Kontrak', 'Contract')}</th>
              </tr>
            </thead>
            <tbody>
              ${allMain
                .map((p, idx) => {
                  const rosterIdx = d.isUser ? STATE.roster.findIndex((x) => x && x.id === p.id) : -1;
                  const isStarter = idx < 5;
                  return `
                    <tr>
                      <td>${roleTag(p.role, !isStarter)}</td>
                      <td>
                        <span class="off-player-cell">
                          ${natFlag(p.nationality)}
                          ${renderPlayerClick(p, d.isUser, rosterIdx)}
                          <span class="txt-muted club-slot-code">${isStarter ? 'XI' : 'SUB'}</span>
                        </span>
                      </td>
                      <td class="dt-num">${p.age ?? 20}</td>
                      <td class="dt-num">${scoutOvrCell(p)}</td>
                      <td class="dt-num txt-sec">${scoutPaCell(p)}</td>
                      <td class="txt-sec club-sig-cell">${signatureCell(p)}</td>
                      <td class="dt-num txt-sec">${p.contract ? `${fmtIDR(p.contract.wageMonthlyIDR)}/m · ${p.contract.seasonsLeft}S` : '–'}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `
        : `
        <div class="grid-2">
          ${d.laneStrengths
            .map(
              (ls) => `
            <div class="club-lane-mini">
              <span class="match-row-identity">${roleTag(ls.role)} <span class="txt-bold">${ls.playerName}</span></span>
              <span class="num">OVR ${ratingValue(ls.ovr)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
  });

  const academyTile = d.academyName
    ? renderTile({
        title: `${L('Kedalaman Akademi MDL', 'MDL Academy Depth')}: ${d.academyName}`,
        iconName: 'award',
        action: d.academyId
          ? `<button type="button" class="btn-sm" data-action="club-open" data-club="${d.academyId}">${L('Buka profil MDL', 'Open MDL Dossier')} ${icon('chevronRight', 13)}</button>`
          : undefined,
        body:
          d.academyPlayers.length > 0
            ? `
            <div class="tile-table-wrap">
              <table class="dt-table">
                <thead>
                  <tr><th>Role</th><th>${L('Pemain', 'Player')}</th><th class="dt-num">${L('Usia', 'Age')}</th><th class="dt-num">OVR</th><th class="dt-num">POT</th><th>${L('Signature Heroes', 'Signatures')}</th></tr>
                </thead>
                <tbody>
                  ${d.academyPlayers
                    .map(
                      (p) => `
                    <tr>
                      <td>${roleTag(p.role)}</td>
                      <td>
                        <span class="off-player-cell">
                          ${natFlag(p.nationality)}
                          <button type="button" class="link-btn" data-action="club-open-player" data-player-id="${p.id}">${p.baseName}</button>
                          ${looksLikeWonderkid(p) ? '<span class="tag gold">WK</span>' : ''}
                        </span>
                      </td>
                      <td class="dt-num">${p.age ?? 18}</td>
                      <td class="dt-num">${scoutOvrCell(p)}</td>
                      <td class="dt-num txt-info">${scoutPaCell(p)}</td>
                      <td class="txt-sec club-sig-cell">${signatureCell(p)}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
            : renderTileEmpty(L('Tidak ada pemain akademi aktif tercatat.', 'No active academy players listed.'))
      })
    : '';

  return `
    <div class="match-stack">
      <div class="stat-row">
        <div class="stat-pill"><div class="lbl">${L('Rata-rata OVR', 'Avg Starter OVR')}</div><div class="val">${ratingValue(d.isUser ? userStarterOvr() : d.avgOvr)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Rata-rata Usia', 'Avg Age')}</div><div class="val">${d.avgAge} ${L('th', 'yo')}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Chemistry Skuad', 'Squad Chemistry')}</div><div class="val">${d.chemistry}%</div></div>
        <div class="stat-pill"><div class="lbl">${L('Kuota Import', 'Import Quota')}</div><div class="val ${d.importStarterCount > 2 ? 'txt-loss' : 'txt-info'}">${d.importStarterCount}/2 (${d.importClubCount}/3)</div></div>
      </div>
      ${mainSquadTile}
      ${academyTile}
    </div>
  `;
}

function renderTacticsTab(d: ClubDossier): string {
  const styles = t('styles');
  const styleInfo = styles[d.preferredStyle] || styles.BALANCED;
  const h2hTotal = d.h2h.wins + d.h2h.losses;

  const curveTile = renderTile({
    title: L('Gaya main dan kekuatan setiap fase', 'Tactical Identity & Phase Power Curve'),
    iconName: 'sliders',
    action: `<span class="tag gold">${styleInfo.name}</span>`,
    body: `
      <p class="match-helper-text">${styleInfo.desc}</p>
      <div class="match-col-stack">
        ${(
          [
            { lbl: L('Fase awal (0–6m)', 'Early Game (0–6m)'), val: d.powerCurve.early, tone: 'warn' as StatBarTone },
            { lbl: L('Fase tengah (6–12m)', 'Mid Game (6–12m)'), val: d.powerCurve.mid, tone: 'info' as StatBarTone },
            { lbl: L('Fase akhir (12m+)', 'Late Game (12m+)'), val: d.powerCurve.late, tone: 'win' as StatBarTone }
          ] as const
        )
          .map(
            (ph) => `
          <div class="draft-metric-block">
            <div class="draft-metric-head">
              <span class="txt-sec">${ph.lbl}</span>
              <span class="txt-bold num">${ph.val} / 100</span>
            </div>
            ${statBar(ph.val, ph.tone, ph.lbl)}
          </div>
        `
          )
          .join('')}
      </div>
    `
  });

  const lanesTile = renderTile({
    title: L('Analisis Kekuatan 5 Lane (Carry vs Titik Lemah)', '5-Lane Strength Breakdown (Carry vs Exploitable)'),
    iconName: 'target',
    body: `
      <div class="tb-list">
        ${d.laneStrengths
          .map((ls) => {
            const barW = Math.min(100, Math.max(25, (ls.ovr - 60) * 2.7));
            const tone: StatBarTone = ls.tag === 'CARRY' ? 'warn' : ls.tag === 'WEAK' ? 'loss' : 'info';
            const cls = ls.tag === 'CARRY' ? 'tb-neutral club-lane-carry' : ls.tag === 'WEAK' ? 'tb-loss' : 'tb-neutral';
            const slotIdx = d.isUser && ls.playerId ? STATE.roster.findIndex((x) => x?.id === ls.playerId) : -1;
            return `
              <div class="tb-item ${cls}">
                <div class="tb-item-head">
                  <span class="match-row-identity">
                    ${roleTag(ls.role)}
                    ${
                      ls.playerId
                        ? `<button type="button" class="link-btn" data-action="club-open-player" ${slotIdx >= 0 ? `data-slot="${slotIdx}"` : `data-player-id="${ls.playerId}"`}>${ls.playerName}</button>`
                        : `<span class="txt-bold">${ls.playerName}</span>`
                    }
                    ${ls.tag === 'CARRY' ? `<span class="tag gold">${L('CARRY', 'CARRY')}</span>` : ''}
                    ${ls.tag === 'WEAK' ? `<span class="tag red">${L('LEMAH', 'WEAK')}</span>` : ''}
                  </span>
                  <span class="num">OVR ${ratingValue(ls.ovr)}</span>
                </div>
                ${statBar(barW, tone, `${ls.role} strength`)}
              </div>
            `;
          })
          .join('')}
      </div>
    `
  });

  const mustBanTile = renderTile({
    title: L('Prioritas Must-Ban Signature Heroes', 'Top Must-Ban Signature Heroes'),
    iconName: 'ban',
    body:
      d.mustBanHeroes.length > 0
        ? `
        <div class="match-react-list">
          ${d.mustBanHeroes
            .map(
              (mb) => `
            <div class="react">
              <span class="match-row-identity">
                ${roleTag(mb.role)}
                <span class="txt-bold">${mb.heroName}</span>
                <span class="txt-muted">(${mb.ownerName})</span>
              </span>
              <span class="txt-loss txt-bold num">BAN · Tier ${mb.tier}</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Belum ada data signature hero.', 'No signature hero data available.'))
  });

  const formTile = renderTile({
    title: L('Performa 5 Laga Terakhir & H2H', 'Last 5 Matches Form & H2H'),
    iconName: 'activity',
    body: `
      <div class="club-form-wrap">
        ${d.form.length > 0 ? formStrip(d.form) : `<span class="txt-muted">${L('Belum ada pertandingan selesai musim ini.', 'No completed matches yet this season.')}</span>`}
      </div>
      <div class="tile-divider"></div>
      ${
        !d.isUser
          ? `
        <div class="lbl-sm">${L(`Rekor All-Time H2H vs ${STATE.config.teamName}`, `All-Time H2H vs ${STATE.config.teamName}`)}</div>
        ${
          h2hTotal > 0
            ? `
          <div class="flex-between">
            <span class="num club-h2h-score">
              <span class="txt-win">${d.h2h.wins}W</span> – <span class="txt-loss">${d.h2h.losses}L</span>
            </span>
            <span class="txt-sec num">Games ${d.h2h.gameW}–${d.h2h.gameL} · Last: ${d.h2h.lastResult || '–'}</span>
          </div>
        `
            : `<div class="txt-muted">${L('Belum pernah bertemu di karier ini.', 'No head-to-head meetings yet in this career.')}</div>`
        }
      `
          : `
        <div class="lbl-sm">${L('Rekor Karier Manajer', 'Manager Career Record')}</div>
        <div class="num txt-bold">
          ${STATE.managerCareer?.totalWins ?? d.wins}W – ${STATE.managerCareer?.totalLosses ?? d.losses}L · ${STATE.managerCareer?.mplTitles ?? 0} MPL · ${STATE.managerCareer?.intlTitles ?? 0} Intl
        </div>
      `
      }
    `
  });

  return `
    <div class="grid-season">
      <div class="match-col-stack">
        ${curveTile}
        ${lanesTile}
      </div>
      <div class="match-col-stack">
        ${mustBanTile}
        ${formTile}
      </div>
    </div>
  `;
}

function renderFinancesTab(d: ClubDossier): string {
  const isCareer = STATE.config.gameType === 'CAREER_S18';
  const userFin = d.isUser && isCareer ? ensureClubFinances() : null;
  const userBoard = d.isUser && isCareer ? ensureBoardState() : null;
  const monthlyWage = d.isUser && isCareer ? calcCurrentMonthlyWageBillJt(payroll()) : 0;

  const summaryTile = renderTile({
    title: d.isUser ? L('Ringkasan Finansial & Board Klub', 'Club Financial & Board Summary') : L('Estimasi Scouting Finansial Klub', 'Scouted Club Financial Estimate'),
    iconName: 'wallet',
    body: userFin
      ? `
        <div class="stat-row">
          <div class="stat-pill"><div class="lbl">${L('Budget Transfer', 'Transfer Budget')}</div><div class="val txt-win">${fmtJt(userFin.transferBudgetJt)}</div></div>
          <div class="stat-pill"><div class="lbl">${L('Saldo Kas', 'Club Balance')}</div><div class="val">${fmtJt(userFin.balanceJt)}</div></div>
          <div class="stat-pill"><div class="lbl">${L('Gaji / Bulan', 'Monthly Wages')}</div><div class="val">${fmtJt(monthlyWage)}</div></div>
        </div>
        ${userBoard ? `<div class="kv-row"><span class="kv-lbl">${L('Kepercayaan Direksi', 'Board Confidence')}</span><span class="kv-val num">${userBoard.confidence}/100</span></div>` : ''}
        <div class="nm-actions mt-12">
          <button type="button" class="btn-sm" data-action="club-nav-tab" data-tab="FINANCES">${icon('wallet', 13)} ${L('Buka Ledger Lengkap', 'Open Full Ledger')}</button>
          <button type="button" class="btn-sm" data-action="club-nav-tab" data-tab="BOARD">${icon('landmark', 13)} ${L('Buka Board & Tujuan', 'Open Board & Goals')}</button>
        </div>
      `
      : `
        <div class="kv-list">
          <div class="kv-row"><span class="kv-lbl">${L('Status Finansial', 'Financial Status')}</span><span class="kv-val"><span class="tag ${d.tier === 1 ? 'green' : d.tier === 2 ? 'cyan' : 'gold'}">${L(d.financialStatusId, d.financialStatusEn)}</span></span></div>
          <div class="kv-row"><span class="kv-lbl">${L('Estimasi Budget Transfer', 'Est. Transfer Budget')}</span><span class="kv-val num">${d.estBudgetRange}</span></div>
          <div class="kv-row"><span class="kv-lbl">${L('Kebijakan Transfer', 'Transfer Policy')}</span><span class="kv-val">${L(d.transferPolicyId, d.transferPolicyEn)}</span></div>
        </div>
      `
  });

  const facilitiesTile = renderTile({
    title: L('Fasilitas & Rating Akademi', 'Facilities & Youth Setup'),
    iconName: 'building',
    body: `
      <div class="match-react-list">
        <div class="react">
          <span class="txt-sec">${L('Rating Pembinaan Muda (Youth)', 'Youth Recruitment Rating')}</span>
          <span class="match-row-identity">${renderStarBar(d.youthRating)} <span class="txt-bold num">${d.youthRating}/5</span></span>
        </div>
        <div class="react">
          <span class="txt-sec">${L('Fasilitas Gaming House & Scrim', 'Gaming House & Training Facilities')}</span>
          <span class="match-row-identity">${renderStarBar(d.facilitiesRating)} <span class="txt-bold num">${d.facilitiesRating}/5</span></span>
        </div>
        <div class="react">
          <span class="txt-sec">${L('Kebijakan Rekrutmen', 'Recruitment Policy')}</span>
          <span class="txt-sec club-policy-txt">${L(d.transferPolicyId, d.transferPolicyEn)}</span>
        </div>
      </div>
    `
  });

  const expiringTile = renderTile({
    title: L('Kontrak Segera Habis (≤ 1 Musim)', 'Expiring Contracts (≤ 1 Season)'),
    iconName: 'fileText',
    action: `<span class="num ${d.expiringPlayers.length ? 'txt-warn txt-bold' : 'txt-muted'}">${d.expiringPlayers.length}</span>`,
    body:
      d.expiringPlayers.length > 0
        ? `
        <div class="match-react-list">
          ${d.expiringPlayers
            .map((p) => {
              const slotIdx = d.isUser ? STATE.roster.findIndex((x) => x?.id === p.id) : -1;
              return `
                <div class="react">
                  <span class="match-row-identity">
                    ${roleTag(p.role)} ${natFlag(p.nationality)}
                    <button type="button" class="link-btn" data-action="club-open-player" ${slotIdx >= 0 ? `data-slot="${slotIdx}"` : `data-player-id="${p.id}"`}>${p.baseName}</button>
                    <span class="txt-muted num">OVR ${scoutOvrText(p)} · ${p.age ?? 20}y</span>
                  </span>
                  <span class="txt-loss txt-bold num">${p.contract?.seasonsLeft ?? 1}S · ${p.contract ? fmtIDR(p.contract.wageMonthlyIDR) : '–'}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : renderTileEmpty(L('Tidak ada pemain utama yang kontraknya habis akhir musim ini.', 'No first-team players expiring at season end.'))
  });

  return `
    <div class="grid-season">
      <div class="match-col-stack">
        ${summaryTile}
        ${facilitiesTile}
      </div>
      <div class="match-col-stack">
        ${expiringTile}
      </div>
    </div>
  `;
}

function renderHistoryTab(d: ClubDossier): string {
  const historyTile = renderTile({
    title: L('Riwayat Musim ke Musim', 'Season-by-Season Record'),
    iconName: 'barChart',
    body:
      d.seasonHistory.length > 0
        ? `
        <div class="tile-table-wrap">
          <table class="dt-table">
            <thead>
              <tr><th>Season</th><th class="dt-num">Rank</th><th class="dt-num">W–L</th><th>Finish</th><th>MVP</th></tr>
            </thead>
            <tbody>
              ${d.seasonHistory
                .map(
                  (h) => `
                <tr>
                  <td class="num txt-bold">S${h.season}</td>
                  <td class="dt-num">#${h.rank}</td>
                  <td class="dt-num">${h.wins}–${h.losses}</td>
                  <td><span class="tag ${h.playoffFinish === 'Champion' ? 'gold' : h.playoffFinish === 'Runner-Up' ? 'cyan' : ''}">${h.playoffFinish}</span></td>
                  <td class="txt-sec">${h.mvpName || '–'}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
        : renderTileEmpty(
            L(`Riwayat musim karier akan tercatat otomatis setelah musim S${STATE.seasonNum} selesai.`, `Career season history will be logged automatically once Season ${STATE.seasonNum} concludes.`)
          )
  });

  const recordsTile = renderTile({
    title: L('Rekor Klub & Legenda MVP', 'Club Records & All-Time MVPs'),
    iconName: 'award',
    body: `
      <div class="kv-list">
        <div class="kv-row">
          <span class="kv-lbl">${L('Rekor Transfer / Akuisisi', 'Record Transfer / Signing')}</span>
          <span class="kv-val">${d.isUser && STATE.managerCareer?.recordFeeJt > 0 ? stripEmoji(STATE.managerCareer.recordTransferTxt) : d.recordTransfer}</span>
        </div>
      </div>
      <div class="tile-divider"></div>
      <div class="lbl-sm">${L('Pemain Bintang & MVP Sepanjang Masa', 'All-Time Club MVPs')}</div>
      <div class="club-mvp-list">${d.allTimeMvps.join(' · ')}</div>
    `
  });

  return `
    <div class="grid-season">
      ${historyTile}
      ${recordsTile}
    </div>
  `;
}

export function renderClubInfoView(): string {
  const targetId = STATE.selectedClubId || resolveClubOrgId('USER');
  const d = buildClubDossier(targetId);
  const activeTab: ClubInfoSubTab = STATE.clubInfoTab || 'OVERVIEW';
  const allClubs = getAllSearchableClubs();

  const subTabsHtml = renderSubTabs({
    groupId: 'clubinfo',
    activeId: activeTab,
    ariaLabel: L('Bagian Info Klub', 'Club Info Sections'),
    tabs: [
      { id: 'OVERVIEW', label: 'Overview', iconName: 'landmark' },
      { id: 'SQUAD', label: L('Skuad & Kedalaman', 'Squad & Depth'), iconName: 'users' },
      { id: 'TACTICS', label: 'Tactical Dossier', iconName: 'sliders' },
      { id: 'FINANCES', label: L('Finansial & Fasilitas', 'Finances & Facilities'), iconName: 'wallet' },
      { id: 'HISTORY', label: L('Sejarah & Rekor', 'History & Records'), iconName: 'trophy' }
    ]
  });

  let body = '';
  if (activeTab === 'OVERVIEW') body = renderOverviewTab(d);
  else if (activeTab === 'SQUAD') body = renderSquadTab(d);
  else if (activeTab === 'TACTICS') body = renderTacticsTab(d);
  else if (activeTab === 'FINANCES') body = renderFinancesTab(d);
  else body = renderHistoryTab(d);

  const headerTile = renderTile({
    title: `${d.leagueLabel} · ${d.city}`,
    iconName: 'shield',
    size: 'full',
    accent: d.isUser ? 'club' : 'none',
    action: `
      <div class="nm-actions">
        <select class="club-jump-select" data-club-jump="1" aria-label="${L('Pilih Klub Lain', 'Jump to Club')}">
          ${allClubs
            .map(
              (c) => `<option value="${c.id}" ${c.id === d.id ? 'selected' : ''}>[${c.league}] ${c.name}</option>`
            )
            .join('')}
        </select>
        ${!d.isUser ? `<button type="button" class="btn-sm" data-action="club-open" data-club="USER">${icon('home', 13)} ${L('Klub Saya', 'My Club')}</button>` : ''}
      </div>
    `,
    body: `
      <div class="club-header-identity">
        ${clubEmblem(d.id, 44)}
        <h1 class="page-title">${d.name}</h1>
        ${d.isUser ? `<span class="tag green">${L('KLUB KAMU', 'YOUR CLUB')}</span>` : `<span class="tag">${d.kind === 'MDL' ? 'MDL' : d.kind === 'INTL' ? 'INTL' : 'MPL RIVAL'}</span>`}
      </div>

      <div class="stat-row off-kpi-row">
        <div class="stat-pill"><div class="lbl">${L('Peringkat', 'Standing')}</div><div class="val">${d.rank ? `#${d.rank}` : '–'}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Rekor', 'Record')}</div><div class="val">${d.wins}W–${d.losses}L</div></div>
        <div class="stat-pill"><div class="lbl">${L('Rata-rata OVR', 'Average OVR')}</div><div class="val">${ratingValue(d.isUser ? userStarterOvr() : d.avgOvr)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Prestise', 'Prestige')}</div><div class="val">${d.prestige}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Fanbase', 'Fanbase')}</div><div class="val">${d.fanbase}</div></div>
        <div class="stat-pill"><div class="lbl">Chemistry</div><div class="val">${d.chemistry}%</div></div>
      </div>
    `
  });

  return `
    <div class="match-stack">
      <div class="tile-grid">
        ${headerTile}
      </div>
      ${subTabsHtml}
      ${body}
    </div>
  `;
}
