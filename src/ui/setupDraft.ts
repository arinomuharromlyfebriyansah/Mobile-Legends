import { getLang, L, t } from '../core/i18n';
import { clubTarget } from '../engine/boardEngine';
import { importSaveJsonFile, loadFromSlot } from '../core/persistence';
import { getSaveSlotsCache, requestRender, STATE } from '../core/state';
import { buildActiveWorldPlayers, getClubRosterFromWorld } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { COACHES, ROLES } from '../data/rosters';
import {
  canAffordPlayer,
  getEffectivePlayerCost,
  isPlayerAlreadyOwned,
  pickCoach,
  placeInSlot,
  selectCandidate,
  spinWheel,
  useReroll
} from '../engine/draft';
import { fmtJt } from '../engine/financeEngine';
import { calcRoleOvr, natFlag } from '../engine/ovr';
import {
  BACKGROUND_INFO,
  getPhilosophyInfo,
  MANAGER_ATTR_BONUS_POINTS,
  MANAGER_ATTR_MAX,
  MANAGER_ATTR_MIN,
  managerFullName,
  managerShortName
} from '../engine/coachCarousel';
import type { Coach, ManagerAttrKey, ManagerBackground, ManagerProfile, Nationality } from '../types';
import { attrLabel, showDominoModal } from './coachCarouselView';
import { launchSeason, startCareerS18 } from '../engine/season';
import { calcUserTeamStats } from '../engine/team';
import { clubEmblem } from './components/emblem';
import { ratingValue, roleTag, statBar } from './components/primitives';
import { renderTile } from './components/tile';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';

let cachedPreviewWorld: ReturnType<typeof buildActiveWorldPlayers> | null = null;
let setupStep: 'PROFILE' | 'CLUB' = 'PROFILE';

interface ManagerDraft {
  firstName: string;
  lastName: string;
  nickname: string;
  age: number;
  nationality: Nationality;
  background: ManagerBackground;
  philosophy: Coach['perkId'];
  avatar: number;
  alloc: Partial<Record<ManagerAttrKey, number>>;
}

const draft: ManagerDraft = {
  firstName: '',
  lastName: '',
  nickname: '',
  age: 32,
  nationality: 'ID',
  background: 'ANALYST',
  philosophy: 'CHEM',
  avatar: 0,
  alloc: {}
};
let setupBindingsReady = false;

function getPreviewWorld() {
  if (!cachedPreviewWorld) cachedPreviewWorld = buildActiveWorldPlayers();
  return cachedPreviewWorld;
}

export function initSetupBindings(): void {
  if (setupBindingsReady) return;
  setupBindingsReady = true;

  registerActions({
    'setup-load-slot': (el) => {
      const slotId = el.dataset.slotId;
      if (slotId) void loadFromSlot(slotId);
    },
    'setup-select-club': (el) => {
      const orgId = el.dataset.orgId;
      if (!orgId) return;
      const club = getS18ClubProfile(orgId);
      STATE.config.franchiseId = club.orgId;
      STATE.config.teamName = club.name;
      requestRender();
    },
    'setup-start-career': (el) => {
      const orgId = el.dataset.orgId || STATE.config.franchiseId;
      if (draft.firstName.trim().length < 2) {
        setupStep = 'PROFILE';
        requestRender();
        return;
      }
      startCareerS18(orgId, mgrDraftProfile());
      setupStep = 'PROFILE';
      showDominoModal(null);
    },
    'setup-step': (el) => {
      const step = el.dataset.step === 'CLUB' ? 'CLUB' : 'PROFILE';
      if (step === 'CLUB' && draft.firstName.trim().length < 2) return;
      setupStep = step;
      requestRender();
      if (typeof window !== 'undefined') window.scrollTo?.({ top: 0 });
    },
    'mgr-background': (el) => {
      const bg = el.dataset.bg as ManagerBackground | undefined;
      if (bg && BACKGROUND_INFO[bg]) draft.background = bg;
      requestRender();
    },
    'mgr-philosophy': (el) => {
      const pk = el.dataset.perk as Coach['perkId'] | undefined;
      if (pk) draft.philosophy = pk;
      requestRender();
    },
    'mgr-avatar': (el) => {
      draft.avatar = Number(el.dataset.idx) || 0;
      requestRender();
    },
    'mgr-attr': (el) => {
      const k = el.dataset.key as ManagerAttrKey | undefined;
      const dir = Number(el.dataset.dir);
      if (!k || !dir) return;
      const cur = draft.alloc[k] || 0;
      if (dir > 0 && pointsLeft() <= 0) return;
      if (dir < 0 && cur <= -2) return;
      draft.alloc[k] = cur + dir;
      requestRender();
    },
    'draft-wheel-spin': () => {
      spinWheel();
    },
    'draft-wheel-reroll': () => {
      useReroll();
    },
    'draft-wheel-launch': () => {
      launchSeason();
    },
    'draft-wheel-slot': (el) => {
      const idx = Number(el.dataset.slot);
      if (!Number.isNaN(idx)) placeInSlot(idx);
    },
    'draft-wheel-cand': (el) => {
      const pid = el.dataset.playerId;
      if (pid) selectCandidate(pid);
    },
    'draft-wheel-coach': (el) => {
      const cid = el.dataset.coachId;
      if (cid) pickCoach(cid);
    }
  });

  if (typeof document !== 'undefined') {
    const readField = (el: HTMLInputElement | HTMLSelectElement, rerender: boolean) => {
      const f = el.dataset?.mgrField;
      if (!f) return;
      if (f === 'firstName' || f === 'lastName' || f === 'nickname') {
        draft[f] = el.value.replace(/[<>"]/g, '');
      } else if (f === 'age') {
        draft.age = Number(el.value) || 32;
      } else if (f === 'nationality') {
        draft.nationality = (el.value as Nationality) || 'ID';
      }
      if (rerender) {
        requestRender();
        return;
      }
      // Text fields: patch the preview in place so the caret/focus is never lost.
      const valid = draft.firstName.trim().length >= 2;
      document.querySelectorAll<HTMLButtonElement>('[data-action="setup-step"][data-step="CLUB"]').forEach((b) => {
        b.disabled = !valid;
      });
      document.querySelectorAll<HTMLElement>('.mgr-hint').forEach((n) => {
        n.hidden = valid;
      });
      const prof = mgrDraftProfile();
      document.querySelectorAll<HTMLElement>('.mgr-card-name').forEach((n) => {
        n.textContent = managerFullName(prof);
      });
      const initials = `${prof.firstName.charAt(0)}${prof.lastName.charAt(0) || prof.firstName.charAt(1) || ''}`.toUpperCase();
      document.querySelectorAll<HTMLElement>('.mgr-avatar').forEach((n) => {
        n.textContent = initials || '?';
      });
    };
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (el?.dataset?.mgrField) readField(el, false);
    });
    document.addEventListener('change', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (el?.dataset?.mgrField) readField(el, el.dataset.mgrField === 'age' || el.dataset.mgrField === 'nationality');
    });
    document.addEventListener('change', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.type !== 'file' || el.dataset?.saveImport !== '1') return;
      importSaveJsonFile(el);
    });
  }
}

export function renderSetup(): string {
  const cfg = STATE.config;
  if (cfg.gameType !== 'CAREER_S18') cfg.gameType = 'CAREER_S18';
  const saves = getSaveSlotsCache();
  const club = getS18ClubProfile(cfg.franchiseId);
  const previewRoster = getClubRosterFromWorld(getPreviewWorld(), club.orgId);
  const previewCoach = COACHES.find((c) => c.id === club.coachId) || COACHES[0];
  const avgOvr =
    previewRoster.slice(0, 5).reduce((sum, p) => sum + (p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating), 0) / 5;

  const heroTile = renderTile({
    title: 'SEASON 18 · DYNASTY SIMULATOR',
    iconName: 'trophy',
    size: 'full',
    accent: 'club',
    action: `
      <div class="nm-actions">
        ${
          saves.length > 0
            ? `<button type="button" class="btn-primary" data-action="setup-load-slot" data-slot-id="${saves[0].id}">
                 ${icon('play', 14)} ${L('Lanjutkan', 'Continue')}: ${saves[0].teamName} (${saves[0].record})
               </button>`
            : ''
        }
        <label class="btn-sm file-upload-btn">
          ${icon('upload', 14)} ${L('Import Save (.json)', 'Import Save (.json)')}
          <input type="file" class="sr-file-input" accept=".json" data-save-import="1" />
        </label>
      </div>
    `,
    body: `
      <h1 class="page-title">MPL ID Dynasty Manager</h1>
      <p class="page-subtitle">${t('subtitle')}</p>
      <ol class="setup-steps" aria-label="${L('Langkah karier baru', 'New career steps')}">
        <li class="${setupStep === 'PROFILE' ? 'active' : 'done'}">${L('1. Buat Karakter Manajer', '1. Create Manager')}</li>
        <li class="${setupStep === 'CLUB' ? 'active' : ''}">${L('2. Pilih Klub & Gantikan Pelatih', '2. Pick Club & Replace Coach')}</li>
      </ol>
    `
  });

  const savedSlotsTile =
    saves.length > 1
      ? renderTile({
          title: L('Slot Karier Tersimpan (IndexedDB)', 'Saved Career Slots (IndexedDB)'),
          iconName: 'save',
          size: 'full',
          body: `
            <div class="opt-group opt-group-xs">
              ${saves
                .map(
                  (s) => `
                <button type="button" class="opt-btn mini" data-action="setup-load-slot" data-slot-id="${s.id}">
                  <span class="setup-save-head">
                    <b>${s.teamName}</b>
                    <span class="txt-info num">${s.record}</span>
                  </span>
                  <small>S${s.seasonNum} · ${s.dayLabel} · ${s.label}</small>
                </button>
              `
                )
                .join('')}
            </div>
          `
        })
      : '';

  if (setupStep === 'PROFILE') {
    return `
      <div class="match-stack">
        <div class="tile-grid">
          ${heroTile}
          ${savedSlotsTile}
        </div>
        ${renderManagerCreator()}
      </div>
    `;
  }

  const displaced = previewCoach;

  const clubPickerTile = renderTile({
    title: `2. ${L('Pilih Klub MPL ID Season 18 yang Akan Kamu Latih', 'Pick the MPL ID Season 18 Club You Will Coach')}`,
    iconName: 'landmark',
    action: `<button type="button" class="btn-sm" data-action="setup-step" data-step="PROFILE">${icon('chevronLeft', 13)} ${L('Ubah Karakter', 'Edit Manager')}</button>`,
    body: `
      <p class="match-helper-text">${L('Kamu menggantikan pelatih kepala klub pilihanmu. Pelatih yang tergeser mencari klub baru, dan bisa menggeser pelatih lain.', 'You will replace the real head coach of your chosen club. The displaced coach will look for a new job — and may push out another team\'s coach (domino effect).')}</p>
      <div class="club-grid" role="radiogroup" aria-label="${L('Pilih Franchise MPL ID S18', 'Select MPL ID S18 Franchise')}">
        ${S18_CLUBS.map((c) => {
          const isActive = cfg.franchiseId === c.orgId;
          const cc = COACHES.find((x) => x.id === c.coachId);
          return `
            <button
              type="button"
              class="club-card ${isActive ? 'active' : ''}"
              role="radio"
              aria-checked="${isActive ? 'true' : 'false'}"
              data-action="setup-select-club"
              data-org-id="${c.orgId}"
            >
              <div class="flex-between">
                <span class="club-card-short">${clubEmblem(c.orgId, 26)} ${c.short}</span>
                <span class="club-card-tier num">Tier ${c.tier}</span>
              </div>
              <div class="club-card-name">${c.name}</div>
              <div class="club-card-meta num">${cc ? cc.name : '-'} · Rep ${c.prestige}</div>
            </button>
          `;
        }).join('')}
      </div>
    `
  });

  const clubProfileTile = renderTile({
    title: `${L('Profil Klub & Roster S18', 'Club Profile & S18 Roster')} · ${club.name}`,
    iconName: 'users',
    accent: 'club',
    action: `<span class="txt-sec num">Tier ${club.tier}</span>`,
    footer: `
      <button type="button" class="btn-primary btn-full" data-action="setup-start-career" data-org-id="${club.orgId}">
        ${icon('play', 14)} ${L(`Gantikan ${displaced.name} & Mulai Karier di ${club.short}`, `Replace ${displaced.name} & Start at ${club.short}`)}
      </button>
    `,
    body: `
      <div class="match-callout callout-warn mb-10">
        <span class="txt-bold">${L('Pelatih yang akan kamu gantikan:', 'Coach you will replace:')}</span>
        <span class="txt-sec">${displaced.name} (${displaced.tag}, Rep ${displaced.rep ?? '-'}) · ${L('Asisten', 'Assistant')}: ${displaced.assistant ?? '-'}</span>
      </div>
      <div class="stat-row">
        <div class="stat-pill"><div class="lbl">${L('Rata-rata OVR', 'Average OVR')}</div><div class="val">${ratingValue(avgOvr)}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Budget', 'Budget')}</div><div class="val txt-warn">${fmtJt(club.budgetJt)}</div></div>
        <div class="stat-pill"><div class="lbl">Prestige</div><div class="val">${club.prestige}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Batas gaji/bln', 'Wage cap/mo')}</div><div class="val">${fmtJt(club.wageBudgetJt)}</div></div>
      </div>

      <div class="kv-list setup-club-meta">
        <div class="kv-row">
          <span class="kv-lbl">${L('Target Board', 'Board Goal')}</span>
          <span class="kv-val">${L(clubTarget(club.orgId).textId, clubTarget(club.orgId).textEn)}</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Pelatih Kepala Baru', 'New Head Coach')}</span>
          <span class="kv-val">Coach ${managerShortName(mgrDraftProfile())} (${getPhilosophyInfo(draft.philosophy).tag})</span>
        </div>
        <div class="kv-row">
          <span class="kv-lbl">${L('Akademi MDL', 'MDL Academy')}</span>
          <span class="kv-val">${club.academyName}</span>
        </div>
      </div>
      ${mgrRepWarning(club.prestige)}

      <div class="tile-divider"></div>

      <div class="match-react-list">
        ${previewRoster
          .map((p, i) => {
            const attrs = p.attrs!;
            const ovr = calcRoleOvr(attrs, p.role);
            return `
              <div class="react">
                <span class="match-row-identity">
                  ${roleTag(i < 5 ? ROLES[i] : `SUB ${i - 4}`, i >= 5)}
                  ${natFlag(p.nationality)}
                  <span class="txt-bold">${p.baseName}</span>
                  <span class="txt-muted num setup-player-age">(${p.age}y)</span>
                  <span class="txt-sec setup-player-trait">${stripEmoji(p.trait)}</span>
                  ${p.transferListed ? '<span class="tag red">LISTED</span>' : ''}
                </span>
                <span class="num setup-roster-ovr">
                  ${ratingValue(ovr)}
                  <span class="txt-muted">/</span>
                  <span class="txt-warn">PA ${p.potential}</span>
                </span>
              </div>
            `;
          })
          .join('')}
      </div>
    `
  });

  return `
    <div class="match-stack">
      <div class="tile-grid">
        ${heroTile}
      </div>
      <div class="grid-season">
        ${clubPickerTile}
        ${clubProfileTile}
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Manager character creator (FM-style)
// ---------------------------------------------------------------------------

const PHILOSOPHIES: Coach['perkId'][] = ['CHEM', 'FLEX', 'PLAYOFF', 'GAME3', 'AGGRO_BOOST', 'SCALE_BOOST', 'OBJ_BOOST', 'LANE_FOCUS', 'MONEYBALL', 'STREAK'];
const BACKGROUNDS: ManagerBackground[] = ['EX_PRO', 'ANALYST', 'CASTER', 'ACADEMY', 'AMATEUR'];
const ATTR_KEYS: ManagerAttrKey[] = ['tactical', 'motivation', 'manManagement', 'youth', 'discipline'];

function mgrAttrs(): Record<ManagerAttrKey, number> {
  const base = BACKGROUND_INFO[draft.background].base;
  const out = {} as Record<ManagerAttrKey, number>;
  ATTR_KEYS.forEach((k) => {
    out[k] = Math.max(MANAGER_ATTR_MIN, Math.min(MANAGER_ATTR_MAX, base[k] + (draft.alloc[k] || 0)));
  });
  return out;
}

function pointsLeft(): number {
  return MANAGER_ATTR_BONUS_POINTS - ATTR_KEYS.reduce((a, k) => a + (draft.alloc[k] || 0), 0);
}

function mgrDraftProfile(): ManagerProfile {
  return {
    firstName: draft.firstName.trim() || 'Manajer',
    lastName: draft.lastName.trim(),
    nickname: draft.nickname.trim(),
    age: Math.max(21, Math.min(65, Math.round(draft.age) || 32)),
    nationality: draft.nationality,
    background: draft.background,
    philosophy: draft.philosophy,
    avatar: draft.avatar,
    attrs: mgrAttrs(),
    createdSeason: 18
  };
}

function mgrRepWarning(prestige: number): string {
  const rep = BACKGROUND_INFO[draft.background].rep;
  if (prestige - rep < 25) return '';
  return `<div class="match-callout callout-info">${L(
    `Reputasimu (${rep}) jauh di bawah prestige klub (${prestige}). Board akan skeptis — hasil awal musim sangat menentukan.`,
    `Your reputation (${rep}) is far below the club's prestige (${prestige}). The board will be skeptical — early results matter.`
  )}</div>`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderManagerCreator(): string {
  const left = pointsLeft();
  const attrs = mgrAttrs();
  const valid = draft.firstName.trim().length >= 2;
  const prof = mgrDraftProfile();
  const initials = `${prof.firstName.charAt(0)}${prof.lastName.charAt(0) || prof.firstName.charAt(1) || ''}`.toUpperCase();

  const identityTile = renderTile({
    title: `1. ${L('Buat Karakter Manajer', 'Create Your Manager')}`,
    iconName: 'award',
    size: 'l',
    body: `
      <div class="mgr-form-grid">
        <label class="form-field"><span class="lbl-sm">${L('Nama Depan', 'First Name')} *</span>
          <input class="form-input" type="text" maxlength="18" data-mgr-field="firstName" value="${esc(draft.firstName)}" placeholder="${L('mis. Budi', 'e.g. Budi')}" /></label>
        <label class="form-field"><span class="lbl-sm">${L('Nama Belakang', 'Last Name')}</span>
          <input class="form-input" type="text" maxlength="18" data-mgr-field="lastName" value="${esc(draft.lastName)}" placeholder="${L('mis. Santoso', 'e.g. Santoso')}" /></label>
        <label class="form-field"><span class="lbl-sm">${L('Nickname (IGN)', 'Nickname (IGN)')}</span>
          <input class="form-input" type="text" maxlength="14" data-mgr-field="nickname" value="${esc(draft.nickname)}" placeholder="${L('mis. Mastermind', 'e.g. Mastermind')}" /></label>
        <label class="form-field"><span class="lbl-sm">${L('Usia', 'Age')}</span>
          <input class="form-input" type="number" min="21" max="65" data-mgr-field="age" value="${draft.age}" /></label>
        <label class="form-field"><span class="lbl-sm">${L('Kewarganegaraan', 'Nationality')}</span>
          <select class="form-input" data-mgr-field="nationality">
            ${(['ID', 'PH', 'MY'] as Nationality[]).map((n) => `<option value="${n}" ${draft.nationality === n ? 'selected' : ''}>${n === 'ID' ? 'Indonesia' : n === 'PH' ? 'Philippines' : 'Malaysia'}</option>`).join('')}
          </select></label>
        <div class="form-field"><span class="lbl-sm">${L('Avatar', 'Avatar')}</span>
          <div class="mgr-avatar-row" role="radiogroup" aria-label="${L('Warna avatar', 'Avatar colour')}">
            ${[0, 1, 2, 3, 4, 5].map((i) => `<button type="button" class="mgr-avatar mgr-avatar-sm mgr-av-${i} ${draft.avatar === i ? 'active' : ''}" role="radio" aria-checked="${draft.avatar === i}" aria-label="Avatar ${i + 1}" data-action="mgr-avatar" data-idx="${i}">${initials || '?'}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="lbl-sm mt-10">${L('Latar Belakang Karier', 'Career Background')}</div>
      <div class="opt-group" role="radiogroup" aria-label="${L('Latar belakang', 'Background')}">
        ${BACKGROUNDS.map((b) => {
          const info = BACKGROUND_INFO[b];
          return `<button type="button" class="opt-btn ${draft.background === b ? 'active' : ''}" role="radio" aria-checked="${draft.background === b}" data-action="mgr-background" data-bg="${b}">
            ${L(info.id, info.en)} <span class="txt-muted num">· Rep ${info.rep}</span>
            <small>${L(info.descId, info.descEn)}</small>
          </button>`;
        }).join('')}
      </div>

      <div class="lbl-sm">${L('Filosofi kepelatihan', 'Coaching Philosophy (Tactical Perk)')}</div>
      <div class="opt-group" role="radiogroup" aria-label="${L('Filosofi', 'Philosophy')}">
        ${PHILOSOPHIES.map((pk) => {
          const info = getPhilosophyInfo(pk);
          return `<button type="button" class="opt-btn mini ${draft.philosophy === pk ? 'active' : ''}" role="radio" aria-checked="${draft.philosophy === pk}" data-action="mgr-philosophy" data-perk="${pk}">
            ${info.tag}<small>${L(info.id, info.en)}</small>
          </button>`;
        }).join('')}
      </div>
    `
  });

  const attrTile = renderTile({
    title: L('Atribut Manajer', 'Manager Attributes'),
    iconName: 'sliders',
    size: 'm',
    accent: 'club',
    action: `<span class="tag ${left > 0 ? 'gold' : 'green'} num">${L('Sisa poin', 'Points left')}: ${left}</span>`,
    footer: `
      <button type="button" class="btn-primary btn-full" data-action="setup-step" data-step="CLUB" ${valid ? '' : 'disabled'}>
        ${L('Lanjut: Pilih Klub', 'Next: Pick a Club')} ${icon('chevronRight', 14)}
      </button>
      ${valid ? '' : `<p class="txt-muted mgr-hint">${L('Isi nama depan minimal 2 huruf.', 'Enter a first name of at least 2 letters.')}</p>`}
    `,
    body: `
      <div class="mgr-card">
        <div class="mgr-avatar mgr-av-${draft.avatar}" aria-hidden="true">${initials || '?'}</div>
        <div class="mgr-card-info">
          <div class="mgr-card-name">${esc(managerFullName(prof))}</div>
          <div class="txt-sec mgr-card-sub">${prof.age} ${L('thn', 'y/o')} · ${L(BACKGROUND_INFO[draft.background].id, BACKGROUND_INFO[draft.background].en)}</div>
        </div>
      </div>
      <p class="match-helper-text">${L('Bagikan poin bonus. Man-Management & Motivasi memengaruhi respons pemain saat diajak ngobrol; Disiplin membantu kritik soal sikap & latihan.', 'Spend bonus points. Man-Management & Motivation shape player reactions in chats; Discipline helps attitude & training talks.')}</p>
      <div class="mgr-attr-list">
        ${ATTR_KEYS.map((k) => `
          <div class="mgr-attr-row mgr-attr-edit">
            <span class="kv-lbl">${attrLabel(k)}</span>
            <button type="button" class="btn-icon" data-action="mgr-attr" data-key="${k}" data-dir="-1" aria-label="${L('Kurangi', 'Decrease')} ${attrLabel(k)}" ${(draft.alloc[k] || 0) <= -2 || attrs[k] <= MANAGER_ATTR_MIN ? 'disabled' : ''}>−</button>
            ${statBar((attrs[k] / 20) * 100, 'auto', attrLabel(k))}
            <button type="button" class="btn-icon" data-action="mgr-attr" data-key="${k}" data-dir="1" aria-label="${L('Tambah', 'Increase')} ${attrLabel(k)}" ${left <= 0 || attrs[k] >= MANAGER_ATTR_MAX ? 'disabled' : ''}>+</button>
            <span class="num txt-bold">${attrs[k]}</span>
          </div>
        `).join('')}
      </div>
    `
  });

  return `<div class="tile-grid">${identityTile}${attrTile}</div>`;
}

export function renderDraft(): string {
  const stats = calcUserTeamStats();
  const isCoachStep = STATE.draftStep === 6;
  const isReady = STATE.draftStep === 7;
  const showRating = STATE.config.mode !== 'NORMAL' || isReady;

  return `
    <div class="stat-row">
      <div class="stat-pill"><div class="lbl">Seed</div><div class="val txt-info">${STATE.seed}</div></div>
      <div class="stat-pill"><div class="lbl">Step</div><div class="val">${Math.min(7, STATE.draftStep + 1)} / 7 (${isReady ? 'READY' : isCoachStep ? 'COACH' : 'PLAYER'})</div></div>
      ${STATE.config.mode === 'HARD' ? `<div class="stat-pill"><div class="lbl">${t('budget')}</div><div class="val txt-warn">${STATE.budget} / 40 pt</div></div>` : ''}
      <div class="stat-pill"><div class="lbl">${t('power')}</div><div class="val txt-win">${showRating ? stats.total : '???'}</div></div>
      <div class="stat-pill"><div class="lbl">${t('chem')}</div><div class="val txt-info">+${stats.chem}</div></div>
    </div>

    <div class="grid-draft">
      ${renderTile({
        title: isCoachStep ? 'MPL ID Coach Wheel' : 'MPL ID Draft Wheel',
        iconName: 'refresh',
        action: `<span class="txt-warn num">Reroll: ${STATE.rerolls}</span>`,
        body: `
          <div class="wheel-wrap">
            <div class="wheel-pointer"></div>
            <canvas id="wheelCanvas" width="300" height="300"></canvas>
            <div class="match-cta-bar">
              ${
                !isReady
                  ? `
                <button type="button" class="btn-primary match-cta-main" data-action="draft-wheel-spin" ${STATE.spinning || STATE.currentSpinResult || STATE.coachCandidates.length ? 'disabled' : ''}>
                  ${icon('play', 14)} ${t('spinWheel')}
                </button>
                <button type="button" class="btn-sm" data-action="draft-wheel-reroll" ${STATE.rerolls <= 0 || STATE.spinning ? 'disabled' : ''}>
                  ${icon('refresh', 14)} ${t('reroll')} (${STATE.rerolls})
                </button>
              `
                  : `
                <button type="button" class="btn-primary btn-full" data-action="draft-wheel-launch">
                  ${icon('swords', 14)} ${t('startSeason')}
                </button>
              `
              }
            </div>
          </div>
        `
      })}

      <div class="match-col-stack">
        ${renderTile({
          title: `Roster — ${STATE.config.teamName}`,
          iconName: 'users',
          body: `
            <div class="roster-slots">
              ${STATE.roster
                .map((p, i) => {
                  const reqRole = i < 5 ? ROLES[i] : 'SUB';
                  const isPen = p !== null && i < 5 && p.role !== reqRole;
                  const selectable = STATE.selectedCandidate !== null && p === null;
                  return `
                    <button
                      type="button"
                      class="slot-box ${p ? 'filled' : ''} ${isPen ? 'penalty' : ''} ${selectable ? 'selectable' : ''}"
                      ${selectable ? `data-action="draft-wheel-slot" data-slot="${i}"` : 'disabled'}
                    >
                      ${roleTag(reqRole, i >= 5)}
                      ${
                        p
                          ? `
                        <div class="p-name">${p.name}</div>
                        <div class="p-meta">${p.orgName} · ${p.role} ${showRating ? `· ${ratingValue(p.rating)}` : ''}</div>
                        <div class="p-badges">
                          <span class="tag">${stripEmoji(p.trait)}</span>
                          ${isPen ? `<span class="tag red">${STATE.coach?.perkId === 'FLEX' ? t('outOfRoleReduced') : t('outOfRole')}</span>` : ''}
                        </div>
                      `
                          : `<div class="slot-empty-lbl">${selectable ? L('Klik slot ini', 'Click slot') : L('Kosong', 'Empty')}</div>`
                      }
                    </button>
                  `;
                })
                .join('')}
            </div>
            ${
              STATE.coach
                ? `
              <div class="match-callout mt-12">
                <span class="txt-bold">${STATE.coach.name} · ${STATE.coach.team} (${STATE.coach.tag})</span>
                <span class="txt-sec">${getLang() === 'id' ? STATE.coach.desc_id : STATE.coach.desc_en}</span>
              </div>
            `
                : ''
            }
          `
        })}

        ${
          STATE.currentSpinResult
            ? renderTile({
                title: `${STATE.currentSpinResult.orgName} — Season ${STATE.currentSpinResult.season}`,
                action: `<span class="tag gold">${stripEmoji(STATE.currentSpinResult.badge)}</span>`,
                body: `
                  <p class="match-helper-text">${t('pickPlayerHint')}</p>
                  <div class="pick-list">
                    ${(() => {
                      const spinRes = STATE.currentSpinResult!;
                      const availUnowned = spinRes.players.filter((x) => !isPlayerAlreadyOwned(x));
                      return spinRes.players
                        .map((p) => {
                          const ownedDup = availUnowned.length > 0 && isPlayerAlreadyOwned(p);
                          const effCost = getEffectivePlayerCost(p, spinRes.players);
                          const affordable = canAffordPlayer(p, spinRes.players);
                          const disabled = ownedDup || !affordable;
                          const isSel = STATE.selectedCandidate !== null && STATE.selectedCandidate.id === p.id;
                          return `
                            <button
                              type="button"
                              class="player-card ${disabled ? 'disabled' : ''} ${isSel ? 'selected' : ''}"
                              ${disabled ? 'disabled' : `data-action="draft-wheel-cand" data-player-id="${p.id}"`}
                            >
                              <div class="flex-between">
                                ${roleTag(p.role)}
                                ${STATE.config.mode === 'HARD' ? `<span class="tag gold">${effCost} pt</span>` : ''}
                              </div>
                              <div class="p-name">${p.name}</div>
                              <div class="p-meta">OVR ${showRating ? ratingValue(p.rating) : '??'} · ${p.style}</div>
                              <div class="p-badges">
                                <span class="tag">${stripEmoji(p.trait)}</span>
                                ${ownedDup ? `<span class="tag red">Owned</span>` : ''}
                                ${!affordable ? `<span class="tag red">Over Budget</span>` : ''}
                              </div>
                            </button>
                          `;
                        })
                        .join('');
                    })()}
                  </div>
                `
              })
            : ''
        }

        ${
          STATE.coachCandidates.length > 0
            ? renderTile({
                title: L('Pilih 1 dari 3 Coach MPL ID', 'Select 1 of 3 MPL ID Coaches'),
                iconName: 'award',
                body: `
                  <div class="grid-3">
                    ${STATE.coachCandidates
                      .map(
                        (c) => `
                      <button type="button" class="player-card" data-action="draft-wheel-coach" data-coach-id="${c.id}">
                        <span class="tag gold">${c.tag}</span>
                        <div class="p-name setup-coach-name">${c.name}</div>
                        <div class="p-meta">${c.team}</div>
                        <p class="setup-coach-desc">${getLang() === 'id' ? c.desc_id : c.desc_en}</p>
                      </button>
                    `
                      )
                      .join('')}
                  </div>
                `
              })
            : ''
        }

        ${
          !STATE.currentSpinResult && !STATE.coachCandidates.length && !isReady
            ? renderTile({
                title: L('Instruksi Draft', 'Draft Instructions'),
                body: `<p class="match-helper-text">${isCoachStep ? t('pickCoachHint') : L('Tekan tombol Putar Roda Draft di sebelah kiri untuk memilih pemain MPL ID berikutnya.', 'Click Spin Draft Wheel on the left to pick your next MPL ID player.')}</p>`
              })
            : ''
        }
      </div>
    </div>
  `;
}
