import type { Coach, CoachMoveEvent, CoachMoveKind, ManagerAttrKey } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { MDL_CLUBS } from '../data/activeDatabase';
import { COACH_CAREERS } from '../data/staff/realStaff';
import { lastGrowth, staffInfo } from '../engine/staffCareer';
import { headCoachHopefuls } from '../engine/staff';
import { S18_CLUBS } from '../data/clubs';
import {
  asHeadCoach,
  BACKGROUND_INFO,
  clubName,
  coachAttrs,
  coachRating,
  coachRep,
  ensureCoachCarousel,
  getChainEvents,
  getMdlHeadCoach,
  headCoachIds,
  getClubHeadCoach,
  getFreeAgentCoaches,
  getPhilosophyInfo,
  managerFullName,
  USER_COACH_ID
} from '../engine/coachCarousel';
import { natFlag } from '../engine/ovr';
import { statBar } from './components/primitives';
import { attributeSheet, attrTone, postFits, staffFlag, stageLine } from './components/staffAttributes';
import { renderSubTabs } from './components/tabs';
import { renderTileEmpty } from './components/tile';
import { icon } from './icons';
import { navigateToHubTab } from '../engine/clubInfoEngine';
import { registerActions } from './events';
import { closeModal, openModal } from './modals';

type Tab = 'MPL' | 'MDL' | 'NEXT' | 'HISTORY';
let tab: Tab = 'MPL';
let picked = '';
let query = '';
/** Which of the possible head coaches are on show. */
let post: 'ALL' | 'HEAD' | 'ASSISTANT' | 'ANALYST' = 'ALL';

let carouselBindingsReady = false;

export function initCoachCarouselBindings(): void {
  if (carouselBindingsReady) return;
  carouselBindingsReady = true;
  registerActions({
    'cc-tab': (el) => {
      tab = (el.dataset.tabId as Tab) ?? 'MPL';
      picked = '';
      requestRender();
      document.querySelector<HTMLElement>(`[data-tab-group="coaches"] [data-tab-id="${tab}"]`)?.focus({ preventScroll: true });
    },
    'cc-open': (el) => {
      picked = el.dataset.coachId ?? '';
      requestRender();
    },
    'cc-post': (el) => {
      post = (el.dataset.post as typeof post) ?? 'ALL';
      picked = '';
      requestRender();
    },
    'domino-open-tab': () => {
      closeModal();
      navigateToHubTab('COACHES');
    },
    'domino-show-last': () => {
      showDominoModal(null);
    }
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (el?.id !== 'coachSearch') return;
      const pos = el.selectionStart ?? el.value.length;
      query = el.value;
      requestRender();
      const again = document.getElementById('coachSearch') as HTMLInputElement | null;
      again?.focus();
      again?.setSelectionRange(pos, pos);
    });
  }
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
  USER_LEFT: { cls: 'gold', id: 'PERGI', en: 'LEFT' },
  STEPPED_UP: { cls: 'gold', id: 'NAIK JABATAN', en: 'STEPS UP' },
  FROM_MDL: { cls: 'gold', id: 'NAIK DARI MDL', en: 'UP FROM MDL' },
  MDL_HIRED: { cls: 'cyan', id: 'PELATIH MDL', en: 'MDL COACH' },
  MDL_SACKED: { cls: 'red', id: 'BERPISAH', en: 'PARTED' },
  RETIRED: { cls: '', id: 'PENSIUN', en: 'RETIRED' }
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
  const wrap = (x: string): string => `<span class="txt-muted">${x}</span>`;
  if (e.kind === 'DISPLACED_BY_USER' || e.kind === 'SACKED' || e.kind === 'MDL_SACKED' || e.kind === 'RETIRED') return e.fromOrgId ? wrap(`${L('keluar dari', 'leaves')} ${clubName(e.fromOrgId)}`) : '';
  if (e.kind === 'PROMOTED_ASSISTANT') return e.toOrgId ? wrap(clubName(e.toOrgId)) : '';
  const none = L('Tanpa klub', 'No club');
  return wrap(`${e.fromOrgId ? `${clubName(e.fromOrgId)} ${icon('chevronRight', 11)} ` : ''}${e.toOrgId ? clubName(e.toOrgId) : none}`);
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

/** One line of a list: somebody who leads a club, or might one day. */
interface Line {
  coach: Coach | null;
  id: string;
  /** Club he leads or works for */
  clubId: string | null;
  /** What he does now */
  job: string;
  user?: boolean;
}

const plainName = (c: Coach): string => c.name.replace(/^Coach /, '');

function mplLines(): Line[] {
  const cc = ensureCoachCarousel();
  return S18_CLUBS.map((c) => {
    const coach = getClubHeadCoach(c.orgId);
    const user = cc.assignments[c.orgId] === USER_COACH_ID;
    return { coach, id: user ? USER_COACH_ID : (coach?.id ?? `seat_${c.orgId}`), clubId: c.orgId, job: `${L('Sejak', 'Since')} S${cc.since[c.orgId] ?? 18}`, user };
  });
}

function mdlLines(): Line[] {
  return MDL_CLUBS.map((c) => {
    const coach = getMdlHeadCoach(c.id);
    return { coach, id: coach?.id ?? `seat_${c.id}`, clubId: c.id, job: c.parentOrgId ? L(`Akademi ${clubName(c.parentOrgId)}`, `Academy of ${clubName(c.parentOrgId)}`) : L('Tim mandiri', 'Independent') };
  });
}

/** Everybody without a head coach job who could get one: free coaches, assistants and analysts. */
function nextLines(): Line[] {
  const free = getFreeAgentCoaches();
  const known = new Set(free.map((c) => c.id));
  const jobOf = (id: string): string => L(...(staffInfo(id)?.trait ?? ['Pelatih', 'Coach']));
  const lines: Line[] = [
    ...free.map((coach) => ({ coach, id: coach.id, clubId: null, job: jobOf(coach.id) })),
    ...(STATE.config.gameType === 'CAREER_S18' ? headCoachHopefuls() : []).filter((x) => !known.has(x.id)).map((x) => ({ coach: asHeadCoach(x.id), id: x.id, clubId: x.clubId, job: jobOf(x.id) }))
  ];
  const q = query.trim().toLowerCase();
  const mine = (x: Line): boolean => post === 'ALL' || (staffInfo(x.id)?.role ?? 'HEAD') === post;
  return lines.filter((x) => x.coach && mine(x) && (!q || x.coach.name.toLowerCase().includes(q))).sort((a, b) => coachRep(b.coach) - coachRep(a.coach));
}

function lineRow(x: Line): string {
  if (!x.coach) return `<div class="cc-row cc-empty"><span class="cc-club">${clubName(x.clubId)}</span><span class="txt-warn">${L('Kursi kosong', 'Vacant')}</span></div>`;
  const rating = x.user ? null : coachRating(x.coach);
  return `
    <button type="button" class="cc-row ${picked === x.id ? 'active' : ''}" data-action="cc-open" data-coach-id="${x.id}" aria-pressed="${picked === x.id}">
      <span class="cc-club">${x.clubId ? clubName(x.clubId) : L('Tanpa klub', 'No club')}</span>
      <span class="cc-name"><b>${plainName(x.coach)}</b>${x.user ? ` <span class="tag cyan">${L('Kamu', 'You')}</span>` : ''}</span>
      <span class="cc-job">${x.job}</span>
      <b class="cc-rate num ${rating ? `txt-${attrTone(rating)}` : ''}">${rating ?? '–'}</b>
      <span class="cc-rep num">${coachRep(x.coach)}</span>
      <span class="cc-style">${x.coach.tag}</span>
    </button>`;
}

function coachPanel(x: Line | undefined): string {
  if (!x?.coach) return `<aside class="sf-panel sf-idle"><div class="sf-panel-body"><p>${icon('users', 22)}</p><p>${L('Pilih satu nama untuk melihat atribut dan riwayatnya.', 'Pick a name to see attributes and career.')}</p></div></aside>`;
  if (x.user) return `<aside class="sf-panel"><div class="sf-panel-body">${renderManagerCard(false)}</div></aside>`;
  const c = x.coach;
  const info = staffInfo(c.id);
  const record = info ? { realName: info.realName ?? '', nat: info.nat, career: info.story[0] } : COACH_CAREERS[c.id];
  const attrs = coachAttrs(c);
  const now = info && !headCoachIds().has(c.id) ? info.role : 'HEAD';
  const rating = coachRating(c);
  const doing = x.clubId ? `${x.job}, ${clubName(x.clubId)}` : `${x.job}, ${L('tanpa klub', 'no club')}`;
  return `
    <aside class="sf-panel" aria-label="${c.name}">
      <div class="sf-panel-body">
        <header class="sf-face">
          <span class="sf-plate sf-plate-big" aria-hidden="true">${plainName(c).slice(0, 2).toUpperCase()}</span>
          <div class="sf-id"><h2>${plainName(c)}</h2><small>${record?.realName ? `${record.realName} ` : ''}${staffFlag(record?.nat)}</small></div>
          <span class="sf-big num txt-${attrTone(rating)}" aria-label="${L('Nilai pelatih kepala', 'Head coach rating')} ${rating}/20">${rating}<small>/20</small></span>
          <button type="button" class="btn-icon" data-action="cc-open" data-coach-id="" aria-label="${L('Tutup profil', 'Close profile')}">${icon('x', 15)}</button>
        </header>
        <p class="sf-at">${doing}. ${L('Reputasi', 'Reputation')} <b class="num">${coachRep(c)}</b>.</p>
        <p class="sf-story"><b>${L('Riwayat', 'Career')}:</b> ${record?.career || c.team}</p>
        ${stageLine(c.id)}
        ${attributeSheet(attrs, now, lastGrowth(c.id))}
        <h3>${L('Nilai di setiap posisi', 'Rating in every post')}</h3>
        ${postFits(attrs, now)}
        <h3>${L('Ciri khas', 'Speciality')}: ${c.tag}</h3>
        <p class="sf-story">${L(c.desc_id, c.desc_en)}</p>
      </div>
    </aside>`;
}

function historyPage(): string {
  const cc = ensureCoachCarousel();
  const chains: string[] = [];
  cc.history.forEach((e) => {
    if (!chains.includes(e.chainId)) chains.push(e.chainId);
  });
  if (!chains.length) return `<div class="cc-history">${renderTileEmpty(L('Belum ada pergerakan pelatih.', 'No coach moves yet.'))}</div>`;
  return `<div class="cc-history">${chains
    .slice(0, 8)
    .map((cid) => {
      const evs = getChainEvents(cid);
      const label = evs.some((e) => e.kind === 'USER_APPOINTED') ? L('Dipicu penunjukanmu', 'Triggered by your appointment') : L('Akhir musim', 'End of the season');
      return `<div class="domino-chain"><h3>Season ${evs[0]?.season ?? STATE.seasonNum}, ${label.toLowerCase()} (${evs.length})</h3>${renderDominoSteps(evs)}</div>`;
    })
    .join('')}</div>`;
}

export function renderCoachesTab(): string {
  const lines = tab === 'MPL' ? mplLines() : tab === 'MDL' ? mdlLines() : tab === 'NEXT' ? nextLines() : [];
  const chosen = lines.find((x) => x.id === picked);
  const next = headCoachIds().size;
  const intro: Record<Tab, string> = {
    MPL: L('Reputasi pelatih ikut menentukan kekuatan tim lawan dan perkembangan pemainnya.', 'The reputation of a coach counts for the strength of rival teams and the growth of their players.'),
    MDL: L('Pelatih MDL yang sukses naik reputasinya dan bisa diambil klub MPL.', 'Successful MDL coaches gain reputation and may be taken by MPL clubs.'),
    NEXT: L('Asisten, analis, dan pelatih yang bisa dipilih klub MPL atau MDL sebagai pelatih kepala berikutnya.', 'Assistants, analysts and coaches whom MPL or MDL clubs may choose as their next head coach.'),
    HISTORY: L('Semua pergantian pelatih, yang terbaru di atas.', 'Every change of coach, the latest on top.')
  };
  return `
    <section class="sf cc">
      <header class="sf-head"><h1 class="page-title">${L('Bursa Pelatih', 'Coach Market')}</h1><p class="sf-story">${intro[tab]}</p></header>
      <div class="sf-nav">${renderSubTabs({
        groupId: 'coaches',
        activeId: tab,
        action: 'cc-tab',
        ariaLabel: L('Bagian bursa pelatih', 'Parts of the coach market'),
        tabs: [
          { id: 'MPL', label: 'MPL ID', count: String(S18_CLUBS.length) },
          { id: 'MDL', label: 'MDL', count: String(MDL_CLUBS.length) },
          { id: 'NEXT', label: L('Calon pelatih kepala', 'Possible head coaches') },
          { id: 'HISTORY', label: L('Riwayat', 'History') }
        ]
      })}<span class="txt-sec sf-note num">${L(`${next} pelatih kepala bekerja`, `${next} head coaches at work`)}</span></div>
      ${
        tab === 'HISTORY'
          ? historyPage()
          : `<div class="sf-market ${chosen ? 'sf-has-side' : ''}">
        <section class="sf-list" aria-label="${L('Daftar pelatih', 'List of coaches')}">
          ${
            tab === 'NEXT'
              ? `<div class="sf-filters"><div class="pm-segs" role="group" aria-label="${L('Pekerjaan utama', 'Main job')}">${([['ALL', L('Semua', 'All')], ['HEAD', L('Pelatih', 'Coaches')], ['ASSISTANT', L('Asisten pelatih', 'Assistants')], ['ANALYST', L('Analis', 'Analysts')]] as const).map(([id, name]) => `<button type="button" class="btn-sm pm-seg ${post === id ? 'active' : ''}" aria-pressed="${post === id}" data-action="cc-post" data-post="${id}">${name}</button>`).join('')}</div>
            <div class="sf-filter-more"><span class="txt-sec num">${lines.length} ${L('orang', 'people')}</span><input type="text" id="coachSearch" class="draft-search-input" placeholder="${L('Cari nama', 'Search name')}" aria-label="${L('Cari nama pelatih', 'Search coach by name')}" value="${query.replace(/"/g, '&quot;')}" /></div></div>`
              : ''
          }
          <div class="cc-row cc-head" aria-hidden="true"><span>${L('Klub', 'Club')}</span><span>${L('Nama', 'Name')}</span><span class="cc-job">${tab === 'NEXT' ? L('Pekerjaan', 'Job') : L('Keterangan', 'Note')}</span><span title="${L('Nilai sebagai pelatih kepala, 1 sampai 20', 'Rating as head coach, 1 to 20')}">${L('Nilai', 'Rating')}</span><span>${L('Reputasi', 'Rep')}</span><span class="cc-style">${L('Ciri khas', 'Speciality')}</span></div>
          <div class="sf-cands">${lines.length ? lines.map(lineRow).join('') : renderTileEmpty(L('Tidak ada nama yang cocok.', 'No names match.'))}</div>
        </section>
        ${coachPanel(chosen)}
      </div>`
      }
    </section>`;
}
