import type { CoachMoveEvent, CoachMoveKind, ManagerAttrKey } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { S18_CLUBS } from '../data/clubs';
import {
  BACKGROUND_INFO,
  coachRep,
  ensureCoachCarousel,
  getChainEvents,
  getClubAssistant,
  getClubHeadCoach,
  getFreeAgentCoaches,
  getPhilosophyInfo,
  managerFullName,
  USER_COACH_ID
} from '../engine/coachCarousel';
import { natFlag } from '../engine/ovr';
import { ratingValue, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { icon } from './icons';
import { navigateToHubTab } from '../engine/clubInfoEngine';
import { registerActions } from './events';
import { closeModal, openModal } from './modals';

let carouselBindingsReady = false;

export function initCoachCarouselBindings(): void {
  if (carouselBindingsReady) return;
  carouselBindingsReady = true;
  registerActions({
    'domino-open-tab': () => {
      closeModal();
      navigateToHubTab('COACHES');
    },
    'domino-show-last': () => {
      showDominoModal(null);
    }
  });
}

const KIND_TAG: Record<CoachMoveKind, { cls: string; id: string; en: string }> = {
  USER_APPOINTED: { cls: 'cyan', id: 'DITUNJUK', en: 'APPOINTED' },
  DISPLACED_BY_USER: { cls: 'red', id: 'TERGESER', en: 'REPLACED' },
  POACHED: { cls: 'purple', id: 'DIBAJAK', en: 'POACHED' },
  HIRED_VACANCY: { cls: 'green', id: 'MENGISI KURSI', en: 'FILLS SEAT' },
  HIRED_FREE_AGENT: { cls: 'green', id: 'DIREKRUT', en: 'HIRED' },
  PROMOTED_ASSISTANT: { cls: 'gold', id: 'PROMOSI', en: 'PROMOTED' },
  SACKED: { cls: 'red', id: 'DIPECAT', en: 'SACKED' },
  FREE_AGENT: { cls: '', id: 'TANPA KLUB', en: 'FREE AGENT' },
  USER_LEFT: { cls: 'gold', id: 'PERGI', en: 'LEFT' }
};

const ATTR_LABEL: Record<ManagerAttrKey, { id: string; en: string }> = {
  tactical: { id: 'Taktik & Draft', en: 'Tactics & Draft' },
  motivation: { id: 'Motivasi', en: 'Motivation' },
  manManagement: { id: 'Man-Management', en: 'Man-Management' },
  youth: { id: 'Pembinaan Muda', en: 'Youth Development' },
  discipline: { id: 'Disiplin', en: 'Discipline' }
};

export function attrLabel(k: ManagerAttrKey): string {
  return L(ATTR_LABEL[k].id, ATTR_LABEL[k].en);
}

function routeLabel(e: CoachMoveEvent): string {
  if (e.kind === 'DISPLACED_BY_USER' || e.kind === 'SACKED') {
    return e.fromOrgId ? `<span class="txt-muted num">${L('keluar dari', 'leaves')} ${e.fromOrgId}</span>` : '';
  }
  if (e.kind === 'PROMOTED_ASSISTANT') return e.toOrgId ? `<span class="txt-muted num">${e.toOrgId}</span>` : '';
  const from = e.fromOrgId ?? (e.kind === 'HIRED_FREE_AGENT' ? 'Free Agent' : '');
  const to = e.toOrgId ?? 'Free Agent';
  return `<span class="txt-muted num">${from ? `${from} ${icon('chevronRight', 11)} ` : ''}${to}</span>`;
}

export function renderDominoSteps(events: CoachMoveEvent[]): string {
  if (!events.length) return renderTileEmpty(L('Belum ada pergerakan pelatih.', 'No coach moves yet.'));
  return `
    <ol class="domino-list">
      ${events
        .map((e) => {
          const k = KIND_TAG[e.kind];
          return `
            <li class="domino-step">
              <span class="domino-idx num" aria-hidden="true">${e.step}</span>
              <div class="domino-body">
                <div class="domino-head">
                  <span class="tag ${k.cls}">${L(k.id, k.en)}</span>
                  <span class="txt-bold">${e.coachName}</span>
                  ${routeLabel(e)}
                </div>
                <p class="domino-text">${L(e.textId, e.textEn)}</p>
              </div>
            </li>
          `;
        })
        .join('')}
    </ol>
  `;
}

export function showDominoModal(chainId?: string | null): void {
  const cc = ensureCoachCarousel();
  const events = getChainEvents(chainId ?? cc.lastChainId);
  const moved = events.filter((e) => e.kind !== 'USER_APPOINTED' && e.kind !== 'USER_LEFT').length;
  openModal(`
    <div class="modal-head">
      <div>
        <div class="lbl-sm">${L('BURSA PELATIH MPL ID', 'MPL ID COACHING CAROUSEL')} · S${STATE.seasonNum}</div>
        <h2 class="modal-title">${L('Efek Domino Pergantian Pelatih', 'Coaching Domino Effect')}</h2>
      </div>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="match-helper-text">${L(
      `Penunjukanmu memicu ${moved} pergerakan pelatih di liga. Semua perubahan tercatat di menu Bursa Pelatih.`,
      `Your appointment triggered ${moved} coach moves across the league. Every change is logged in the Coaching Carousel tab.`
    )}</p>
    <div class="modal-section">${renderDominoSteps(events)}</div>
    <div class="modal-footer-actions">
      <button type="button" class="btn-sm" data-action="domino-open-tab">${icon('briefcase', 13)} ${L('Buka Bursa Pelatih', 'Open Coaching Carousel')}</button>
      <button type="button" class="btn-primary" data-action="modal-close">${icon('check', 14)} ${L('Lanjut', 'Continue')}</button>
    </div>
  `);
}

export function renderManagerCard(compact = false): string {
  const mp = STATE.managerProfile;
  if (!mp) {
    return renderTileEmpty(
      L('Save lama tanpa karakter manajer.', 'Older save without a manager character.'),
      L('Mulai karier baru untuk membuat karaktermu sendiri.', 'Start a new career to create your own character.')
    );
  }
  const bg = BACKGROUND_INFO[mp.background];
  const phil = getPhilosophyInfo(mp.philosophy);
  const initials = `${mp.firstName.charAt(0)}${mp.lastName.charAt(0) || mp.firstName.charAt(1) || ''}`.toUpperCase();
  return `
    <div class="mgr-card">
      <div class="mgr-avatar mgr-av-${mp.avatar % 6}" aria-hidden="true">${initials}</div>
      <div class="mgr-card-info">
        <div class="mgr-card-name">${managerFullName(mp)}</div>
        <div class="txt-sec mgr-card-sub">${natFlag(mp.nationality)} ${mp.age} ${L('thn', 'y/o')} · ${L(bg.id, bg.en)}</div>
        <div class="mgr-card-tags">
          <span class="tag cyan">${phil.tag}</span>
          <span class="tag">${L('Reputasi', 'Reputation')} <span class="num">${STATE.managerCareer?.reputation ?? bg.rep}</span></span>
        </div>
      </div>
    </div>
    ${
      compact
        ? ''
        : `<div class="mgr-attr-list">
            ${(Object.keys(mp.attrs) as ManagerAttrKey[])
              .map(
                (k) => `
                  <div class="mgr-attr-row">
                    <span class="kv-lbl">${attrLabel(k)}</span>
                    ${statBar((mp.attrs[k] / 20) * 100, 'auto', attrLabel(k))}
                    <span class="num txt-bold">${mp.attrs[k]}</span>
                  </div>
                `
              )
              .join('')}
          </div>`
    }
  `;
}

export function renderCoachesTab(): string {
  const cc = ensureCoachCarousel();
  const rows = S18_CLUBS.map((club) => {
    const coach = getClubHeadCoach(club.orgId);
    const isUser = cc.assignments[club.orgId] === USER_COACH_ID;
    return `
      <tr class="${isUser ? 'dt-row-user' : ''}">
        <td><button type="button" class="link-btn" data-action="open-club-info" data-club="${isUser ? 'USER' : club.orgId}">${club.short}</button></td>
        <td>
          <span class="txt-bold">${coach?.name ?? L('Kosong', 'Vacant')}</span>
          ${isUser ? `<span class="tag cyan">${L('KAMU', 'YOU')}</span>` : ''}
          ${coach?.isReal && !isUser ? `<span class="tag">${L('Asli', 'Real')}</span>` : ''}
        </td>
        <td class="dt-num">${coach ? ratingValue(coachRep(coach)) : '-'}</td>
        <td class="txt-sec">${coach?.tag ?? '-'}</td>
        <td class="txt-sec">${getClubAssistant(club.orgId)}</td>
        <td class="dt-num">S${cc.since[club.orgId] ?? 18}</td>
      </tr>
    `;
  }).join('');

  const tableTile = renderTile({
    title: L(`Pelatih Kepala MPL ID · Season ${STATE.seasonNum}`, `MPL ID Head Coaches · Season ${STATE.seasonNum}`),
    iconName: 'briefcase',
    size: 'full',
    body: `
      <p class="match-helper-text">${L(
        'Data awal sesuai pelatih kepala asli MPL ID Season 18 (2026). Reputasi pelatih AI sedikit memengaruhi kekuatan tim mereka.',
        'Starting data matches the real MPL ID Season 18 (2026) head coaches. AI coach reputation slightly affects their team power.'
      )}</p>
      <div class="modal-table-wrap">
        <table class="dt-table">
          <thead><tr>
            <th>${L('Klub', 'Club')}</th><th>${L('Pelatih Kepala', 'Head Coach')}</th><th class="dt-num">Rep</th>
            <th>${L('Spesialisasi', 'Speciality')}</th><th>${L('Asisten (S18)', 'Assistant (S18)')}</th><th class="dt-num">${L('Sejak', 'Since')}</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `
  });

  const chains: string[] = [];
  cc.history.forEach((e) => {
    if (!chains.includes(e.chainId)) chains.push(e.chainId);
  });
  const historyTile = renderTile({
    title: L('Riwayat Efek Domino', 'Domino Effect History'),
    iconName: 'activity',
    size: 'full',
    body: chains.length
      ? chains
          .slice(0, 6)
          .map((cid) => {
            const evs = getChainEvents(cid);
            const first = evs[0];
            const label = evs.some((e) => e.kind === 'USER_APPOINTED')
              ? L('Dipicu penunjukanmu', 'Triggered by your appointment')
              : L('Pemecatan akhir musim', 'End-of-season sackings');
            return `
              <div class="domino-chain">
                <div class="lbl-sm">S${first?.season ?? STATE.seasonNum} · ${label} · ${evs.length} ${L('langkah', 'steps')}</div>
                ${renderDominoSteps(evs)}
              </div>
            `;
          })
          .join('')
      : renderTileEmpty(L('Belum ada pergerakan pelatih.', 'No coach moves yet.'))
  });

  const fa = getFreeAgentCoaches();
  const faTile = renderTile({
    title: L('Pelatih Tanpa Klub (Free Agent)', 'Free Agent Coaches'),
    iconName: 'users',
    size: 'm6',
    action: `<span class="txt-sec num">${fa.length}</span>`,
    body: fa.length
      ? `<div class="kv-list">${fa
          .slice(0, 12)
          .map(
            (c) => `
              <div class="kv-row">
                <span class="kv-lbl">${c.name} <small class="txt-muted">${c.team}</small></span>
                <span class="kv-val num">${ratingValue(coachRep(c))}</span>
              </div>
            `
          )
          .join('')}</div>`
      : renderTileEmpty(L('Semua pelatih sedang bekerja.', 'Every coach is employed.'))
  });

  const mgrTile = renderTile({
    title: L('Profil Manajer', 'Manager Profile'),
    iconName: 'award',
    size: 'm6',
    accent: 'club',
    body: renderManagerCard(false)
  });

  return `
    <div class="tile-grid">
      ${tableTile}
      ${mgrTile}
      ${faTile}
      ${historyTile}
    </div>
  `;
}
