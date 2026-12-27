import type { AdvertFocus, FacilityType, StaffAttrs, StaffMember, StaffRole } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { ATTR_NAME, ATTR_SHORT, buildAttrs, KEY_ATTRS } from '../data/staff/attributes';
import { lastGrowth, lastSeason, staffInfo } from '../engine/staffCareer';
import { getS18ClubProfile } from '../data/clubs';
import { ensureClubFinances, fmtJt } from '../engine/financeEngine';
import {
  ADVERT_COST_JT,
  ADVERT_DAYS,
  advertFor,
  askingWageJt,
  buyoutJt,
  canRenew,
  ensureClubStaff,
  FACILITIES,
  FACILITY_UPGRADE_DAYS,
  facilityLabel,
  facilityUpgradeCostJt,
  hireCostJt,
  IDLE_EXTRA,
  idleStaff,
  offerStaff,
  PERSUADE_REACH,
  placeAdvert,
  releaseStaff,
  rivalStaff,
  seasonStaffAndFacilityCostJt,
  seasonsLeft,
  severanceJt,
  STAFF_MAX,
  STAFF_ROLES,
  staffAbilityCap,
  staffBurnoutRiskMult,
  staffCoachingShare,
  staffMatchPrepBonus,
  staffMood,
  staffMoraleBaseShift,
  staffGap,
  staffOf,
  staffRecoveryBonus,
  staffRoleLabel,
  staffScoutingRate,
  staffScoutSlots,
  staffWish,
  startFacilityUpgrade,
  talkProblem,
  triesLeft,
  type StaffWish,
  withStaff,
  YOUNG_AGE
} from '../engine/staff';
import { statBar } from './components/primitives';
import { attributeSheet, attrTone as tone, postFits, staffFlag, stageLine } from './components/staffAttributes';
import { renderSubTabs } from './components/tabs';
import { renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { initScoutingBindings } from './scoutingView';
import { initDataHubBindings } from './dataHubView';
import { analystRecord, initStaffNotesBindings } from './staffNotesView';
import { bidLink, closeBid, initStaffBidBindings, openBid, renderBidCard } from './staffBidView';
import { icon } from './icons';

/**
 * Staff and facilities. The first page shows the five posts beside what each one does for the team, with the
 * buildings below; the second is the staff market: filters, a list to compare and one profile at its side.
 */

type SortKey = 'name' | 'club' | 'role' | 'skill' | 'skill0' | 'skill1' | 'ability' | 'gain' | 'wage' | 'mood' | 'days';
/** What the first click puts on top: names and posts in order, cheap and soon to go first, otherwise the highest. */
const UPWARDS: SortKey[] = ['name', 'club', 'role', 'wage', 'days'];

let tab: 'TEAM' | 'MARKET' = 'TEAM';
let role: StaffRole | 'ALL' = 'ALL';
let query = '';
let sort: SortKey = 'ability';
let asc = false;
/** People looking for work, or those who work for the other clubs. */
let source: 'FREE' | 'CLUBS' = 'FREE';
let onlyWilling = true;
let onlyApplied = false;
/** Leaves out those who have no club but are not looking for one. */
let onlyLooking = false;
let selected = '';
let replacing = '';
/** The contract talks are open for the person on show. */
let confirming = false;
/** One of our own people whose contract is being renewed. */
let renewing = '';
/** One of our own people whose attributes are on show. */
let viewing = '';
let years = 2;
/** Null follows whatever he asks for. */
let bid: number | null = null;
let reply = '';
let advertOpen = false;
let advertRole: StaffRole = 'ASSISTANT';
let releasing = '';
let message: { text: string; good: boolean } | null = null;

const say = (r: { ok: boolean; reason?: string }, done: string): void => {
  message = r.ok ? { text: done, good: true } : { text: r.reason ?? '', good: false };
  if (r.ok) void autoSaveCareer();
};

const startTalk = (): void => {
  years = 2;
  bid = null;
  reply = '';
};

/** Everybody without a club, those looking for work first. Kept for one rendering, because the filters ask for it often. */
let unattached: StaffMember[] | null = null;
const withoutClub = (): StaffMember[] => (unattached ??= [...ensureClubStaff().candidates, ...idleStaff()]);
const find = (id: string): StaffMember | undefined => ensureClubStaff().candidates.find((c) => c.id === id) ?? idleStaff().find((c) => c.id === id) ?? rivalStaff().find((c) => c.id === id);
const openMarket = (r: StaffRole | 'ALL'): void => {
  renewing = '';
  tab = 'MARKET';
  role = r;
  selected = '';
  query = '';
  confirming = false;
  advertOpen = false;
  onlyApplied = false;
  source = 'FREE';
};

const talkingTo = (): StaffMember | undefined => (renewing ? ensureClubStaff().members.find((m) => m.id === renewing) : find(selected));

type Line = [string, string];
const COUNTER_LINES: Record<StaffWish, Line[]> = {
  WAGE: [
    ['Aku tahu berapa nilaiku, Coach. Angka tadi belum sampai ke sana.', 'I know what I am worth, Coach. That number is not it.'],
    ['Aku mau bekerja di sini, tetapi keluargaku juga ikut menghitung.', 'I want this job, but my family does the sums too.']
  ],
  SECURE: [
    ['Aku bisa menurunkan sedikit. Kalau kontraknya lebih panjang, kita lebih cepat sepakat.', 'I can come down a little. A longer contract would settle it sooner.'],
    ['Yang kucari ketenangan, Coach. Dengan kontrak pendek, gajinya harus menutup rasa cemasku.', 'I am after peace of mind, Coach. A short contract has to pay for the worry.']
  ],
  FREE: [
    ['Belum cocok. Aku lebih mudah berkata ya kalau tidak terikat terlalu lama.', 'Not yet. Yes comes easier when I am not tied down for long.'],
    ['Beberapa musim itu lama, Coach. Kalau memang harus, hargailah waktunya.', 'Several seasons is a long time, Coach. If it has to be, pay for the time.']
  ]
};
const WALK_LINES: Line[] = [
  ['Kita berputar di tempat yang sama. Lebih baik berhenti dulu, Coach.', 'We are going round in circles. Better to stop for now, Coach.'],
  ['Terima kasih sudah meluangkan waktu. Untuk saat ini jawabanku tidak.', 'Thank you for your time. For now the answer is no.']
];
const WISH: Record<StaffWish, Line> = {
  WAGE: ['Mengutamakan gaji. Durasi kontrak tidak berpengaruh.', 'Cares about the wage. Length makes no difference.'],
  SECURE: ['Mencari kepastian. Makin panjang kontraknya, makin rendah gaji yang diminta.', 'Wants security. The longer the contract, the lower the demand.'],
  FREE: ['Tidak suka terikat. Makin pendek kontraknya, makin rendah gaji yang diminta.', 'Dislikes being tied down. The shorter the contract, the lower the demand.']
};

let ready = false;
export function initStaffBindings(): void {
  if (ready) return;
  ready = true;
  initStaffBidBindings();
  initStaffNotesBindings();
  initDataHubBindings();
  initScoutingBindings();
  registerActions({
    'sf-tab': (el) => {
      tab = el.dataset.tabId === 'MARKET' ? 'MARKET' : 'TEAM';
      releasing = '';
      renewing = '';
      confirming = false;
      requestRender();
      document.querySelector<HTMLElement>(`[data-tab-group="staff"] [data-tab-id="${tab}"]`)?.focus({ preventScroll: true });
    },
    'sf-role': (el) => {
      role = (el.dataset.role as StaffRole | 'ALL') ?? 'ALL';
      selected = '';
      confirming = false;
      requestRender();
    },
    'sf-source': (el) => {
      source = el.dataset.source === 'CLUBS' ? 'CLUBS' : 'FREE';
      onlyApplied = false;
      query = '';
      selected = '';
      confirming = false;
      requestRender();
    },
    'sf-search': (el) => {
      openMarket(el.dataset.role as StaffRole);
      STATE.hubTab = 'STAFF';
      requestRender();
    },
    'sf-applicants': (el) => {
      openMarket(el.dataset.role as StaffRole);
      onlyApplied = true;
      STATE.hubTab = 'STAFF';
      requestRender();
    },
    'sf-sort': (el) => {
      const key = el.dataset.key as SortKey;
      asc = sort === key ? !asc : UPWARDS.includes(key);
      sort = key;
      requestRender();
      document.querySelector('.sf-cands')?.scrollTo({ top: 0 });
      document.querySelector<HTMLElement>(`.sf-thead [data-key="${key}"]`)?.focus({ preventScroll: true });
    },
    'sf-turn': () => {
      asc = !asc;
      requestRender();
    },
    'sf-willing': () => {
      onlyWilling = !onlyWilling;
      requestRender();
    },
    'sf-looking': () => {
      onlyLooking = !onlyLooking;
      requestRender();
    },
    'sf-applied': () => {
      onlyApplied = !onlyApplied;
      requestRender();
    },
    'sf-open': (el) => {
      startTalk();
      selected = el.dataset.staffId ?? '';
      replacing = '';
      confirming = false;
      renewing = '';
      advertOpen = false;
      requestRender();
    },
    'sf-close': () => {
      selected = '';
      confirming = false;
      advertOpen = false;
      requestRender();
    },
    'sf-seat': (el) => {
      replacing = el.dataset.staffId ?? '';
      confirming = false;
      requestRender();
    },
    'sf-ask': () => {
      startTalk();
      confirming = true;
      requestRender();
    },
    'sf-back': () => {
      confirming = false;
      renewing = '';
      requestRender();
    },
    'sf-view': (el) => {
      viewing = viewing === el.dataset.staffId ? '' : (el.dataset.staffId ?? '');
      renewing = '';
      closeBid();
      requestRender();
      if (viewing) document.querySelector('.sf-own')?.scrollIntoView({ block: 'nearest' });
    },
    'sf-home': () => {
      tab = 'TEAM';
      viewing = '';
      renewing = '';
      STATE.hubTab = 'STAFF';
      requestRender();
    },
    'sf-renew': (el) => {
      startTalk();
      viewing = '';
      closeBid();
      renewing = el.dataset.staffId ?? '';
      releasing = '';
      requestRender();
      document.querySelector('.sf-renewal')?.scrollIntoView({ block: 'nearest' });
    },
    'sf-contracts': () => {
      tab = 'TEAM';
      renewing = ensureClubStaff().members.filter(canRenew).sort((a, b) => seasonsLeft(a) - seasonsLeft(b))[0]?.id ?? '';
      startTalk();
      STATE.hubTab = 'STAFF';
      requestRender();
    },
    'sf-years': (el) => {
      years = Number(el.dataset.years) || 2;
      bid = null;
      requestRender();
    },
    'sf-bid': (el) => {
      const m = talkingTo();
      if (!m) return;
      const ask = askingWageJt(m, years);
      const next = Math.max(1, (bid ?? ask) + Number(el.dataset.step));
      bid = next >= ask ? null : next;
      requestRender();
    },
    'sf-offer': (el) => {
      const m = talkingTo();
      if (!m) return;
      const own = Boolean(renewing);
      const out = own ? undefined : ensureClubStaff().members.find((x) => x.id === el.dataset.outId);
      const wageJt = bid ?? askingWageJt(m, years);
      const wish = staffWish(m);
      const round = triesLeft(m);
      const r = offerStaff(m.id, { wageJt, years }, out?.id);
      bid = null;
      if (r.status === 'BLOCKED') reply = r.reason;
      else if (r.status === 'YES') {
        say({ ok: true }, own ? L(`${m.name} memperpanjang kontrak.`, `${m.name} has renewed.`) : out ? L(`${m.name} menggantikan ${out.name}.`, `${m.name} takes over from ${out.name}.`) : L(`${m.name} resmi bergabung.`, `${m.name} has joined.`));
        confirming = false;
        renewing = '';
        selected = '';
      } else {
        const lines = r.status === 'WALK' ? WALK_LINES : COUNTER_LINES[wish];
        reply = L(...lines[round % lines.length]);
        if (r.status === 'WALK') void autoSaveCareer();
      }
      requestRender();
    },
    'sf-advert': (el) => {
      if (tab !== 'MARKET') openMarket(el.dataset.role as StaffRole);
      advertOpen = true;
      selected = '';
      advertRole = role === 'ALL' ? advertRole : role;
      requestRender();
    },
    'sf-advert-role': (el) => {
      advertRole = el.dataset.role as StaffRole;
      requestRender();
    },
    'sf-advert-place': (el) => {
      say(placeAdvert(advertRole, el.dataset.focus as AdvertFocus), L(`Lowongan ${staffRoleLabel(advertRole).toLowerCase()} dibuka. Pelamar masuk ke Kotak Masuk dalam ${ADVERT_DAYS} hari.`, `Advert placed: ${staffRoleLabel(advertRole).toLowerCase()}. Applicants reach your inbox in ${ADVERT_DAYS} days.`));
      advertOpen = false;
      requestRender();
    },
    'sf-release-ask': (el) => {
      releasing = el.dataset.staffId ?? '';
      requestRender();
    },
    'sf-release': (el) => {
      const m = ensureClubStaff().members.find((x) => x.id === el.dataset.staffId);
      if (!m) return;
      releaseStaff(m.id);
      releasing = '';
      say({ ok: true }, L(`${m.name} dilepas. Posisinya kosong sampai kamu merekrut pengganti.`, `${m.name} has left. The post stays empty until you hire somebody.`));
      requestRender();
    },
    'facility-upgrade': (el) => {
      const f = el.dataset.facility as FacilityType | undefined;
      if (!f) return;
      say(startFacilityUpgrade(f), L(`Pembangunan dimulai, selesai dalam ${FACILITY_UPGRADE_DAYS} hari.`, `Construction started, done in ${FACILITY_UPGRADE_DAYS} days.`));
      requestRender();
    }
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('change', (ev) => {
      const el = ev.target as HTMLSelectElement | null;
      if (el?.id !== 'staffSort') return;
      sort = el.value as SortKey;
      asc = UPWARDS.includes(sort);
      requestRender();
      document.getElementById('staffSort')?.focus();
    });
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (el?.id !== 'staffSearch') return;
      const pos = el.selectionStart ?? el.value.length;
      query = el.value;
      requestRender();
      const again = document.getElementById('staffSearch') as HTMLInputElement | null;
      again?.focus();
      again?.setSelectionRange(pos, pos);
    });
  }
}

// ===== Small parts =====

const skillsOf = (m: StaffMember): [number, number] => m.skills ?? [m.ability, m.ability];
const plus = (v: number, digits = 0): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}`;
const ageOf = (m: StaffMember): number | null => {
  const x = staffInfo(m.id);
  return x?.age ? x.age + Math.max(0, (STATE.seasonNum || 18) - 18) : null;
};
/** Short names of the posts, for filters and columns. */
const ROLE_SHORT: Record<StaffRole, Line> = { ASSISTANT: ['Asisten', 'Assistant'], ANALYST: ['Analis', 'Analyst'], SCOUT: ['Scout', 'Scout'], PHYSIO: ['Fisio', 'Physio'], PSYCH: ['Psikolog', 'Psych'] };
/** Background and age as far as they are known. The post itself stands elsewhere, so only another usual post is named. */
const about = (m: StaffMember, sep = ', '): string => {
  const x = staffInfo(m.id);
  const age = ageOf(m);
  if (x?.real) return x.role === m.role ? (x.realName ?? '') : x.role === 'HEAD' ? L('Biasanya pelatih kepala', 'Usually a head coach') : L(`Biasanya ${ROLE_SHORT[x.role][0].toLowerCase()}`, `Usually ${ROLE_SHORT[x.role][1].toLowerCase()}`);
  return [x ? L(...x.trait) : L('Staf lama klub', 'Long-time staff'), age ? `${age} ${L('th', 'y')}` : ''].filter(Boolean).join(sep);
};
/** Staff from old saves have no record of their own, only the two skills. */
const attrsOf = (m: StaffMember): StaffAttrs => {
  const [a, b] = KEY_ATTRS[m.role];
  return staffInfo(m.id)?.attrs ?? buildAttrs(m.id, m.ability, [m.role], { [a]: skillsOf(m)[0], [b]: skillsOf(m)[1] });
};
const initials = (name: string): string =>
  name
    .split(' ')
    .map((x) => x[0])
    .slice(0, 2)
    .join('');
const plate = (m: StaffMember, big = false): string => `<span class="sf-plate ${big ? 'sf-plate-big' : ''}" aria-hidden="true">${initials(m.name)}</span>`;

function skillBars(m: StaffMember): string {
  return `<div class="sf-skills">${KEY_ATTRS[m.role]
    .map((k, i) => {
      const v = skillsOf(m)[i];
      return `<div class="sf-skill"><span>${L(...(ATTR_SHORT[k] ?? ATTR_NAME[k]))}</span><b class="num txt-${tone(v)}">${v}</b>${statBar(v * 5, tone(v), `${L(...ATTR_NAME[k])} ${v}/20`)}</div>`;
    })
    .join('')}</div>`;
}

interface Effect {
  label: string;
  value: string;
  raw: number;
  /** Lower is better */
  low?: boolean;
}

/** What a post does for the team right now, in the numbers the engine uses. */
function effects(r: StaffRole): Effect[] {
  switch (r) {
    case 'ASSISTANT': {
      const senior = staffCoachingShare(YOUNG_AGE + 1) * 100;
      const young = staffCoachingShare(YOUNG_AGE) * 100;
      return [
        { label: L(`Perkembangan ${YOUNG_AGE + 1}+ th`, `Growth, age ${YOUNG_AGE + 1}+`), value: `${plus(senior, 1)}%`, raw: senior },
        { label: L(`Perkembangan ≤${YOUNG_AGE} th`, `Growth, age ≤${YOUNG_AGE}`), value: `${plus(young, 1)}%`, raw: young }
      ];
    }
    case 'ANALYST':
      return [
        { label: L('Persiapan lawan', 'Match preparation'), value: plus(staffMatchPrepBonus()) || '0', raw: staffMatchPrepBonus() },
        { label: L('Kecepatan scouting', 'Scouting speed'), value: `×${staffScoutingRate('PLAYER').toFixed(2)}`, raw: staffScoutingRate('PLAYER') }
      ];
    case 'SCOUT':
      return [
        { label: L('Tugas sekaligus', 'Tasks at once'), value: String(staffScoutSlots()), raw: staffScoutSlots() },
        { label: L('Pantau satu pemain', 'Watching one player'), value: `×${staffScoutingRate('PLAYER').toFixed(2)}`, raw: staffScoutingRate('PLAYER') },
        { label: L('Cari bakat baru', 'Finding new talent'), value: `×${staffScoutingRate('POOL').toFixed(2)}`, raw: staffScoutingRate('POOL') }
      ];
    case 'PHYSIO':
      return [
        { label: L('Stamina per malam', 'Stamina per night'), value: plus(staffRecoveryBonus(), 1), raw: staffRecoveryBonus() },
        { label: L('Risiko burnout', 'Burnout risk'), value: `×${staffBurnoutRiskMult().toFixed(2)}`, raw: staffBurnoutRiskMult(), low: true }
      ];
    default:
      return [
        { label: L('Morale dasar', 'Morale baseline'), value: plus(staffMoraleBaseShift(), 1), raw: staffMoraleBaseShift() },
        { label: L('Morale pemain terpuruk', 'Morale of low players'), value: plus(staffMoraleBaseShift(0), 1), raw: staffMoraleBaseShift(0) }
      ];
  }
}

const neutral = (e: Effect): number => (e.value.startsWith('×') ? 1 : 0);
const effectTone = (e: Effect, base = neutral(e)): string => {
  const d = (e.raw - base) * (e.low ? -1 : 1);
  return d > 0.004 ? 'txt-win' : d < -0.004 ? 'txt-loss' : 'txt-sec';
};

/** Who makes room for a newcomer: the chosen one, otherwise the weakest. Nobody while there is a free chair. */
function seatFor(c: StaffMember): StaffMember | undefined {
  const list = staffOf(c.role);
  const chosen = list.find((m) => m.id === replacing);
  if (chosen) return chosen;
  return list.length < STAFF_MAX[c.role] ? undefined : [...list].sort((a, b) => a.ability - b.ability)[0];
}

const weakest = (r: StaffRole): number => {
  const list = staffOf(r);
  return list.length ? Math.min(...list.map((m) => m.ability)) : 0;
};
const gain = (c: StaffMember): number => c.ability - weakest(c.role);

// ===== Page one: the five posts and the buildings =====

function post(r: StaffRole, cap: number): string {
  const list = staffOf(r);
  const empty = STAFF_MAX[r] - list.length;
  const better = withoutClub().filter((c) => c.role === r && c.ability <= cap + PERSUADE_REACH && !c.coldDays && (empty > 0 || gain(c) > 0)).length;
  const ad = advertFor(r);
  const people = list
    .map((m) =>
      releasing === m.id
        ? `
      <div class="sf-person sf-asking">
        <p>${severanceJt(m) ? L(`Lepas ${m.name}? Kompensasi ${fmtJt(severanceJt(m))}, lalu posisinya kosong.`, `Release ${m.name}? Severance ${fmtJt(severanceJt(m))}, and the post stays empty.`) : L(`Lepas ${m.name}? Kontraknya habis, jadi tanpa kompensasi.`, `Release ${m.name}? The contract is over, so there is no severance.`)}</p>
        <div class="sf-row"><button type="button" class="btn-danger btn-compact" data-action="sf-release" data-staff-id="${m.id}">${L('Ya, lepas', 'Yes, release')}</button><button type="button" class="btn-sm" data-action="sf-release-ask" data-staff-id="">${L('Batal', 'Cancel')}</button></div>
      </div>`
        : `
      <div class="sf-person">
        <div class="sf-who">
          ${plate(m)}
          <div class="sf-id"><button type="button" class="sf-name" data-action="sf-view" data-staff-id="${m.id}" aria-pressed="${viewing === m.id}" title="${L('Lihat atribut', 'See attributes')}">${m.name}</button>${about(m) ? `<small>${about(m)}</small>` : ''}<small class="num">${fmtJt(m.wageJt)}/${L('bln', 'mo')}, ${seasonsLeft(m) ? L(`s.d. S${m.until}`, `to S${m.until}`) : `<span class="txt-warn">${L('habis', 'ended')}</span>`}</small>${canRenew(m) ? `<button type="button" class="sf-link" data-action="sf-renew" data-staff-id="${m.id}" aria-label="${L(`Perpanjang kontrak ${m.name}`, `Renew the contract of ${m.name}`)}">${L('Perpanjang kontrak', 'Renew contract')}</button>` : ''}${lastSeason(m.id) !== undefined ? `<small class="txt-warn">${L(`Pensiun setelah S${lastSeason(m.id)}`, `Retires after S${lastSeason(m.id)}`)}</small>` : ''}${bidLink(m)}</div>
          <b class="sf-rate num txt-${tone(m.ability)}" aria-label="${L('Kemampuan', 'Ability')} ${m.ability}/20">${m.ability}</b>
          <button type="button" class="btn-icon sf-out" data-action="sf-release-ask" data-staff-id="${m.id}" aria-label="${L(`Lepas ${m.name}`, `Release ${m.name}`)}" title="${L('Lepas tanpa pengganti', 'Release without a replacement')}">${icon('x', 14)}</button>
        </div>
        ${skillBars(m)}
      </div>`
    )
    .join('');
  return `
    <section class="sf-post" aria-label="${staffRoleLabel(r)}">
      <header><h2>${staffRoleLabel(r)}</h2><span class="num ${empty ? 'txt-warn' : 'txt-sec'}">${list.length}/${STAFF_MAX[r]}</span></header>
      <dl class="sf-effects">${effects(r)
        .map((e) => `<div><dt>${e.label}</dt><dd class="num ${r === 'SCOUT' && !e.value.startsWith('×') ? '' : effectTone(e)}">${e.value}</dd></div>`)
        .join('')}</dl>
      <div class="sf-people">${people}${empty ? `<p class="sf-empty">${list.length ? L('Masih ada satu kursi kosong.', 'One chair is still free.') : L('Posisi kosong. Kamu menanganinya sendiri, setara kemampuan 6.', 'Nobody here. You cover it yourself, like ability 6.')}</p>` : ''}</div>
      <footer>
        <button type="button" class="${empty ? 'btn-primary' : 'btn-sm'}" data-action="sf-search" data-role="${r}">${empty ? L('Rekrut staf', 'Hire staff') : L('Cari pengganti', 'Find a replacement')}</button>
        <small class="${better ? 'txt-win' : 'txt-sec'}">${ad ? L(`Lowongan ditutup ${ad.daysLeft} hari lagi`, `Advert closes in ${ad.daysLeft} days`) : better ? L(`${better} kandidat ${list.length && !empty ? 'lebih baik' : 'bisa direkrut'}`, `${better} ${list.length && !empty ? 'better' : 'possible'} candidate${better > 1 ? 's' : ''}`) : L('Belum ada yang lebih baik', 'Nobody better right now')}</small>
      </footer>
    </section>`;
}

const FACILITY_GAIN: Record<FacilityType, [string, string]> = {
  TRAINING: ['Tiap level: perkembangan pemain +5%', 'Each level: player growth +5%'],
  RECOVERY: ['Tiap level: stamina +0,75 per malam, risiko burnout −5%', 'Each level: stamina +0.75 per night, burnout risk −5%'],
  ANALYTICS: ['Tiap level: kecepatan scouting +8%, persiapan lawan +5', 'Each level: scouting speed +8%, match preparation +5']
};

function building(f: FacilityType, budget: number): string {
  const st = ensureClubStaff();
  const level = st.facilities[f];
  const cost = facilityUpgradeCostJt(f);
  const now = st.upgrade?.facility === f ? st.upgrade : null;
  const blocked = st.upgrade ? L('Pembangunan lain masih berjalan', 'Another build is in progress') : budget < cost ? L('Anggaran kurang', 'Not enough budget') : '';
  return `
    <section class="sf-build ${now ? 'sf-busy' : ''}" aria-label="${facilityLabel(f)}">
      <h2>${facilityLabel(f)}</h2>
      <div class="sf-levels" role="img" aria-label="Level ${level}/5">${[1, 2, 3, 4, 5].map((n) => `<span class="${n <= level ? 'is-on' : now && n === level + 1 ? 'is-next' : ''}"></span>`).join('')}<b class="num">Lv ${level}</b></div>
      <p>${L(...FACILITY_GAIN[f])}</p>
      ${
        now
          ? `<div class="sf-row"><span class="txt-warn num">${icon('clock', 13)} ${L(`Level ${level + 1} selesai ${now.daysLeft} hari lagi`, `Level ${level + 1} done in ${now.daysLeft} days`)}</span></div>`
          : level >= 5
            ? `<div class="sf-row"><span class="txt-win">${L('Sudah level tertinggi', 'Already the top level')}</span></div>`
            : `<div class="sf-row"><button type="button" class="btn-sm" data-action="facility-upgrade" data-facility="${f}" ${blocked ? 'disabled' : ''}>${L(`Naikkan ke Lv ${level + 1}`, `Build Lv ${level + 1}`)}</button><span class="num ${blocked ? 'txt-warn' : 'txt-sec'}">${fmtJt(cost)}${blocked ? `, ${blocked.toLowerCase()}` : ''}</span></div>`
      }
    </section>`;
}

function teamPage(cap: number, budget: number): string {
  const bid = openBid();
  const own = ensureClubStaff().members.find((m) => m.id === viewing);
  const person = renewing ? ensureClubStaff().members.find((m) => m.id === renewing) : undefined;
  return `
    <div class="sf-posts">${STAFF_ROLES.map((r) => post(r, cap)).join('')}</div>
    ${bid ? `<div class="sf-renewal sf-bid">${renderBidCard(bid)}<button type="button" class="btn-icon" data-action="sb-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 15)}</button></div>` : person ? renewal(person) : own ? ownProfile(own) : `<div class="sf-builds">${FACILITIES.map((f) => building(f, budget)).join('')}</div>`}`;
}

// ===== Page two: the market =====

/** The key in use: a skill column exists only while one post is on show, the club only for people who have one. */
function sortKey(): SortKey {
  if ((sort === 'skill0' || sort === 'skill1') && role === 'ALL') return 'skill';
  if (sort === 'skill' && role !== 'ALL') return 'skill0';
  if ((sort === 'club' && source === 'FREE') || (sort === 'role' && role !== 'ALL')) return 'ability';
  return sort;
}

const MOODS = ['NO', 'DOUBT', 'OPEN', 'KEEN'];
function sortValue(c: StaffMember, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return c.name;
    case 'club':
      return c.clubId ? getS18ClubProfile(c.clubId).short : '';
    case 'role':
      return STAFF_ROLES.indexOf(c.role);
    case 'skill':
      return Math.max(...skillsOf(c));
    case 'skill0':
      return skillsOf(c)[0];
    case 'skill1':
      return skillsOf(c)[1];
    case 'wage':
      return askingWageJt(c, 2);
    case 'mood':
      return c.coldDays ? -1 : c.applied ? 9 : MOODS.indexOf(staffMood(c));
    case 'days':
      return c.clubId ? seasonsLeft(c) : c.idle ? 999 : (c.daysLeft ?? 0);
    case 'gain':
      return gain(c);
    default:
      return c.ability;
  }
}

/** Everybody who passes the filters. The numbers on the filters come from here too, so they always match the list. */
function matches(from: typeof source, post: typeof role, willing = onlyWilling): StaffMember[] {
  const q = query.trim().toLowerCase();
  return (from === 'CLUBS' ? rivalStaff() : withoutClub()).filter(
    (c) => (post === 'ALL' || c.role === post) && (!willing || staffMood(c) !== 'NO') && (from === 'CLUBS' || ((!onlyApplied || c.applied) && (!onlyLooking || !c.idle))) && (!q || `${c.name} ${staffInfo(c.id)?.realName ?? ''} ${c.clubId ? getS18ClubProfile(c.clubId).short : ''}`.toLowerCase().includes(q))
  );
}

function rows(): StaffMember[] {
  const key = sortKey();
  return matches(source, role).sort((a, b) => {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    const d = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
    return (asc ? d : -d) || b.ability - a.ability || a.name.localeCompare(b.name);
  });
}

function interest(c: StaffMember): string {
  if (c.applied) return `<span class="tag green">${L('Melamar', 'Applied')}</span>`;
  if (c.coldDays) return `<span class="txt-loss">${L('Batal', 'Broke off')}</span>`;
  const mood = staffMood(c);
  if (mood === 'NO') return `<span class="txt-loss">${L('Menolak', 'Declines')}</span>`;
  if (mood === 'DOUBT') return `<span class="txt-warn">${L('Ragu', 'In doubt')}</span>`;
  return mood === 'KEEN' ? `<span class="txt-win">${L('Sangat berminat', 'Very keen')}</span>` : `<span class="txt-info">${L('Berminat', 'Interested')}</span>`;
}

interface Column {
  key: SortKey;
  label: string;
  title?: string;
  cls: string;
  cell: (c: StaffMember) => string;
}

/** The columns of the list. Each one can be sorted, and head and rows share them, so they cannot drift apart. */
function columns(): Column[] {
  const clubs = source === 'CLUBS';
  const skill = (c: StaffMember, i: number, label: boolean): string => {
    const k = KEY_ATTRS[c.role][i];
    const v = skillsOf(c)[i];
    return `${label ? `<small>${L(...(ATTR_SHORT[k] ?? ATTR_NAME[k]))}</small> ` : ''}<b class="num txt-${tone(v)}">${v}</b>`;
  };
  const one = role === 'ALL' ? null : KEY_ATTRS[role];
  return [
    {
      key: 'name',
      label: L('Nama', 'Name'),
      cls: 'sf-c-name',
      cell: (c) => `<span class="sf-who">${plate(c)}<span class="sf-id"><b>${c.name}</b><small>${staffFlag(staffInfo(c.id)?.nat)} <span class="sf-sm">${L(...ROLE_SHORT[c.role])}${c.clubId ? `, ${getS18ClubProfile(c.clubId).short}` : ''}</span><span class="sf-lg">${about(c)}</span></small></span></span>`
    },
    ...(clubs ? [{ key: 'club', label: L('Klub', 'Club'), cls: 'sf-c-club', cell: (c: StaffMember) => `<span class="sf-club">${getS18ClubProfile(c.clubId!).short}</span>` } as Column] : []),
    ...(one
      ? one.map((k, i): Column => ({ key: i ? 'skill1' : 'skill0', label: L(...(ATTR_SHORT[k] ?? ATTR_NAME[k])), title: L(...ATTR_NAME[k]), cls: 'sf-c-skill sf-num', cell: (c) => skill(c, i, false) }))
      : ([
          { key: 'role', label: L('Posisi', 'Post'), cls: 'sf-c-role', cell: (c) => L(...ROLE_SHORT[c.role]) },
          { key: 'skill', label: L('Keahlian utama', 'Main skills'), title: L('keahlian tertinggi', 'highest skill'), cls: 'sf-c-skills', cell: (c) => `<span>${skill(c, 0, true)}</span><span>${skill(c, 1, true)}</span>` }
        ] as Column[])),
    { key: 'ability', label: L('Nilai', 'Rating'), cls: 'sf-c-ab sf-num', cell: (c) => `<b class="num txt-${tone(c.ability)}">${c.ability}</b>` },
    {
      key: 'gain',
      label: L('Selisih', 'Gain'),
      title: L('selisih dengan staf kita', 'difference to our staff'),
      cls: 'sf-c-gain sf-num',
      cell: (c) => {
        const d = gain(c);
        const vacant = staffOf(c.role).length === 0;
        return `<span class="num ${vacant || d > 0 ? 'txt-win' : d < 0 ? 'txt-loss' : 'txt-sec'}">${vacant ? L('Kosong', 'Vacant') : d === 0 ? '0' : plus(d)}</span>`;
      }
    },
    { key: 'wage', label: L('Gaji/bln', 'Wage/mo'), cls: 'sf-c-wage sf-num', cell: (c) => `<span class="num">${fmtJt(askingWageJt(c, 2))}</span>` },
    { key: 'mood', label: L('Minat', 'Interest'), cls: 'sf-c-int', cell: interest },
    clubs
      ? { key: 'days', label: L('Kontrak', 'Contract'), title: L('sisa kontrak', 'time left on the contract'), cls: 'sf-c-days sf-num', cell: (c) => `<span class="num ${seasonsLeft(c) ? 'txt-sec' : 'txt-win'}">${seasonsLeft(c) ? L(`s.d. S${c.until}`, `to S${c.until}`) : L('Habis', 'Ended')}</span>` }
      : { key: 'days', label: L('Cari kerja', 'Looking'), title: L('siapa yang sedang mencari kerja', 'who is looking for work'), cls: 'sf-c-days sf-num', cell: (c) => (c.idle ? `<span class="txt-sec">${L('Tidak', 'No')}</span>` : `<span class="num ${(c.daysLeft ?? 9) <= 5 ? 'txt-warn' : 'txt-win'}">${c.daysLeft ?? '–'} ${L('hari', 'days')}</span>`) }
  ];
}

const row = (c: StaffMember, cols: Column[]): string => `
    <button type="button" class="sf-cand ${selected === c.id ? 'active' : ''}" data-action="sf-open" data-staff-id="${c.id}" aria-pressed="${selected === c.id}">
      ${cols.map((x) => `<span class="${x.cls}">${x.cell(c)}</span>`).join('')}
    </button>`;

function listHead(cols: Column[]): string {
  const key = sortKey();
  return `<div class="sf-cand sf-thead" role="group" aria-label="${L('Urutkan daftar', 'Sort the list')}">${cols
    .map((x) => {
      const on = x.key === key;
      const what = x.title ?? x.label.toLowerCase();
      return `<button type="button" class="${x.cls} ${on ? 'active' : ''}" data-action="sf-sort" data-key="${x.key}" aria-pressed="${on}" aria-label="${L('Urutkan menurut', 'Sort by')} ${what}${on ? `, ${asc ? L('naik', 'ascending') : L('turun', 'descending')}` : ''}" title="${L('Urutkan menurut', 'Sort by')} ${what}">${x.label}${on ? icon(asc ? 'arrowUp' : 'arrowDown', 11) : ''}</button>`;
    })
    .join('')}</div>`;
}

function changes(c: StaffMember, out: StaffMember | undefined): string {
  const now = effects(c.role);
  const then = withStaff(c, out, () => effects(c.role));
  return `<dl class="sf-change">${now
    .map((e, i) => `<div><dt>${e.label}</dt><dd class="num"><span class="txt-sec">${e.value}</span> ${icon('chevronRight', 12)} <b class="${effectTone(then[i], e.raw)}">${then[i].value}</b></dd></div>`)
    .join('')}</dl>`;
}

/** Length and wage of the offer, what he wants, and how much patience is left. */
function talks(m: StaffMember): string {
  const ask = askingWageJt(m, years);
  const wage = Math.min(bid ?? ask, ask);
  const left = triesLeft(m);
  const doubt = staffGap(m) > 0;
  return `
    <div class="sf-talk">
      ${reply ? `<p class="sf-reply" role="status">${reply}</p>` : `<p class="sf-wish">${doubt ? `<span class="txt-warn">${m.clubId ? L('Ragu meninggalkan klubnya, jadi meminta di atas pasaran.', 'Reluctant to leave the club, so the demand is above the market.') : L('Ragu karena klub kita belum cukup besar, jadi meminta di atas pasaran.', 'In doubt about the size of our club, so the demand is above the market.')}</span> ` : ''}${L(...WISH[staffWish(m)])}</p>`}
      <div class="sf-lever"><span>${L('Durasi (musim)', 'Length (seasons)')}</span><div class="pm-segs" role="group" aria-label="${L('Durasi kontrak', 'Length of the contract')}">${[1, 2, 3].map((n) => `<button type="button" class="btn-sm pm-seg num ${years === n ? 'active' : ''}" aria-pressed="${years === n}" data-action="sf-years" data-years="${n}">${n}</button>`).join('')}</div></div>
      <div class="sf-lever"><span>${L('Gaji/bln', 'Wage/mo')}</span><div class="sf-step"><button type="button" class="btn-icon" data-action="sf-bid" data-step="-1" aria-label="${L('Turunkan tawaran 1 Jt', 'Offer 1 Jt less')}" ${wage <= 1 ? 'disabled' : ''}>−</button><b class="num" aria-live="polite">${fmtJt(wage)}</b><button type="button" class="btn-icon" data-action="sf-bid" data-step="1" aria-label="${L('Naikkan tawaran 1 Jt', 'Offer 1 Jt more')}" ${wage >= ask ? 'disabled' : ''}>+</button></div></div>
      <div class="sf-lever"><span class="txt-sec num">${L('Permintaan', 'Demand')} ${fmtJt(ask)}</span><span class="sf-patience ${left <= 1 ? 'txt-loss' : 'txt-sec'}" aria-label="${L(`Kesabaran ${left} dari 3`, `Patience ${left} of 3`)}">${L('Kesabaran', 'Patience')} ${[1, 2, 3].map((n) => `<i class="${n <= left ? 'is-on' : ''}"></i>`).join('')}</span></div>
    </div>`;
}

const offerLabel = (m: StaffMember): string => (bid === null || bid >= askingWageJt(m, years) ? L('Setujui permintaan', 'Accept the demand') : L('Kirim tawaran', 'Send the offer'));

/** Renewal takes the place of the buildings, so the five posts stay in sight. */
function renewal(m: StaffMember): string {
  const problem = talkProblem(m);
  const ask = Math.min(bid ?? askingWageJt(m, years), askingWageJt(m, years));
  const info = staffInfo(m.id);
  return `
    <section class="sf-renewal" aria-label="${L(`Kontrak ${m.name}`, `Contract of ${m.name}`)}">
      <div class="sf-renew-who">
        <div class="sf-who">${plate(m, true)}<div class="sf-id"><h2>${m.name}</h2><small>${staffRoleLabel(m.role)}${ageOf(m) ? `, ${ageOf(m)} ${L('tahun', 'years')}` : ''}</small></div><b class="sf-rate num txt-${tone(m.ability)}">${m.ability}</b></div>
        <p class="sf-story">${seasonsLeft(m) ? L(`Kontraknya berakhir setelah Season ${m.until}.`, `The contract ends after Season ${m.until}.`) : L('Kontraknya sudah habis. Dia tinggal sampai bursa ditutup.', 'The contract is over. It runs until the window closes.')} ${m.ability > staffAbilityCap() || m.heldBack ? L('Tanpa kontrak baru dia pergi.', 'Without a new one he leaves.') : L('Bila dibiarkan, kontraknya diperpanjang satu musim sesuai permintaannya.', 'Left alone, it is extended by one season at the wage he asks for.')}</p>
      </div>
      ${problem ? `<p class="sf-problem">${icon('lock', 13)} <span>${reply && m.coldDays ? `${reply} ` : ''}${problem}</span></p>` : talks(m)}
      <div class="sf-renew-end">
        <div class="kv-list sf-cost">
          <div class="kv-row"><span class="kv-lbl">${L('Gaji sekarang', 'Wage now')}</span><span class="kv-val num">${fmtJt(m.wageJt)}</span></div>
          <div class="kv-row"><span class="kv-lbl">${L('Perubahan per bulan', 'Change per month')}</span><span class="kv-val num">${plus(ask - m.wageJt) || '0'} Jt</span></div>
        </div>
        <div class="sf-row">${problem ? '' : `<button type="button" class="btn-primary" data-action="sf-offer">${offerLabel(m)}</button>`}<button type="button" class="btn-sm" data-action="sf-back">${problem ? L('Tutup', 'Close') : L('Batal', 'Cancel')}</button></div>
      </div>
    </section>`;
}

/** Attributes of one of our own people, in the place of the buildings. */
function ownProfile(m: StaffMember): string {
  const info = staffInfo(m.id);
  return `
    <section class="sf-renewal sf-own" aria-label="${m.name}">
      <div class="sf-renew-who">
        <div class="sf-id"><h2>${m.name} ${staffFlag(info?.nat)}</h2><small>${info?.realName ? `${info.realName}, ` : ''}${staffRoleLabel(m.role).toLowerCase()}${ageOf(m) ? `, ${ageOf(m)} ${L('tahun', 'years')}` : ''}</small></div>
        ${info ? stageLine(m.id) : ''}
        ${m.role === 'ANALYST' ? `<p class="sf-story">${analystRecord()}</p>` : ''}
        ${postFits(attrsOf(m), m.role)}
      </div>
      ${attributeSheet(attrsOf(m), m.role, lastGrowth(m.id))}
      <button type="button" class="btn-icon" data-action="sf-view" data-staff-id="" aria-label="${L('Tutup', 'Close')}">${icon('x', 15)}</button>
    </section>`;
}

function profile(c: StaffMember): string {
  const info = staffInfo(c.id);
  const out = seatFor(c);
  const list = staffOf(c.role);
  const wage = confirming ? Math.min(bid ?? askingWageJt(c, years), askingWageJt(c, years)) : askingWageJt(c, 2);
  const total = hireCostJt(wage, out, c);
  const broke = ensureClubFinances().transferBudgetJt < total ? L(`Anggaran kurang, butuh ${fmtJt(total)}.`, `Not enough budget, ${fmtJt(total)} needed.`) : null;
  const problem = talkProblem(c) ?? broke;
  const seats =
    list.length > 1 || (list.length && list.length < STAFF_MAX[c.role])
      ? `<div class="sf-seats" role="group" aria-label="${L('Tempatnya', 'His chair')}">
          ${list.length < STAFF_MAX[c.role] ? `<button type="button" class="btn-sm pm-seg ${out ? '' : 'active'}" aria-pressed="${!out}" data-action="sf-seat" data-staff-id="">${L('Isi kursi kosong', 'Take the free chair')}</button>` : ''}
          ${list.map((m) => `<button type="button" class="btn-sm pm-seg ${out?.id === m.id ? 'active' : ''}" aria-pressed="${out?.id === m.id}" data-action="sf-seat" data-staff-id="${m.id}">${L('Gantikan', 'Replace')} ${m.name.split(' ')[0]} (${m.ability})</button>`).join('')}
        </div>`
      : '';
  const versus = out
    ? `<div class="sf-versus"><span>${out.name}</span><b class="num txt-${tone(out.ability)}">${out.ability}</b><span class="txt-sec">${fmtJt(out.wageJt)}/${L('bln', 'mo')}</span></div>`
    : '';
  const cost = `
    <div class="kv-list sf-cost">
      <div class="kv-row"><span class="kv-lbl">${L('Bonus tanda tangan', 'Signing bonus')}</span><span class="kv-val num">${fmtJt(wage)}</span></div>
      ${c.clubId ? `<div class="kv-row"><span class="kv-lbl">${L(`Tebusan untuk ${getS18ClubProfile(c.clubId).short}`, `Compensation to ${getS18ClubProfile(c.clubId).short}`)}</span><span class="kv-val num">${fmtJt(buyoutJt(c))}</span></div>` : ''}
      ${out ? `<div class="kv-row"><span class="kv-lbl">${L(`Kompensasi ${out.name}`, `Severance ${out.name}`)}</span><span class="kv-val num">${fmtJt(severanceJt(out))}</span></div>` : ''}
      <div class="kv-row"><span class="kv-lbl">${L('Gaji staf per bulan', 'Staff wages per month')}</span><span class="kv-val num">${plus(wage - (out?.wageJt ?? 0)) || '0'} Jt</span></div>
    </div>`;
  const action = problem
    ? `<p class="sf-problem">${icon('lock', 13)} <span>${reply && c.coldDays ? `${reply} ` : ''}${problem}</span></p>`
    : confirming
      ? `<div class="sf-row"><button type="button" class="btn-primary" data-action="sf-offer" data-out-id="${out?.id ?? ''}">${offerLabel(c)}</button><button type="button" class="btn-sm" data-action="sf-back">${L('Batal', 'Cancel')}</button></div>`
      : `<button type="button" class="btn-primary sf-wide" data-action="sf-ask">${out ? L(`Bicarakan kontrak, gantikan ${out.name.split(' ')[0]}`, `Talk terms, replace ${out.name.split(' ')[0]}`) : L('Bicarakan kontrak', 'Talk terms')}</button>`;
  return `
    <aside class="sf-panel" aria-label="${c.name}">
      <div class="sf-panel-body">
        <header class="sf-face">
          ${plate(c, true)}
          <div class="sf-id"><h2>${c.name}</h2><small>${info?.realName ? `${info.realName}, ` : ''}${staffRoleLabel(c.role)}${ageOf(c) ? `, ${ageOf(c)} ${L('tahun', 'years')}` : ''} ${staffFlag(info?.nat)}</small></div>
          <span class="sf-big num txt-${tone(c.ability)}" aria-label="${L('Kemampuan', 'Ability')} ${c.ability}/20">${c.ability}<small>/20</small></span>
          <button type="button" class="btn-icon" data-action="sf-close" aria-label="${L('Tutup profil', 'Close profile')}">${icon('x', 15)}</button>
        </header>
        ${c.clubId && !confirming ? `<p class="sf-at">${L(`Bekerja di <b>${getS18ClubProfile(c.clubId).name}</b>, ${seasonsLeft(c) ? `kontrak s.d. S${c.until}` : 'kontraknya sudah habis'}.`, `Works for <b>${getS18ClubProfile(c.clubId).name}</b>, ${seasonsLeft(c) ? `contract to S${c.until}` : 'the contract is over'}.`)}</p>` : ''}
        ${c.idle && !confirming ? `<p class="sf-at">${L(`Tanpa klub, tetapi tidak sedang mencari kerja. Bisa ditawari, dengan gaji sekitar ${Math.round((IDLE_EXTRA - 1) * 100)}% di atas pasaran.`, `Without a club but not looking for one. Open to offers at about ${Math.round((IDLE_EXTRA - 1) * 100)}% above the market.`)}</p>` : ''}
        ${info && !confirming ? `<p class="sf-story">${info.real ? `<b>${L('Riwayat', 'Career')}:</b> ${L(...info.story)}` : `<b>${L(...info.trait)}.</b> ${L(...info.story)}`}</p>` : ''}
        ${confirming && !talkProblem(c) ? talks(c) : `${info ? stageLine(c.id) : ''}${attributeSheet(attrsOf(c), c.role, lastGrowth(c.id))}${postFits(attrsOf(c), c.role)}`}
        <h3>${out ? L('Dibanding staf sekarang', 'Against your current staff') : L('Pengaruh untuk tim', 'What the team gains')}</h3>
        ${seats}${seats || confirming ? '' : versus}
        ${changes(c, out)}
        ${confirming ? cost : ''}
      </div>
      <div class="sf-panel-foot">${talkProblem(c) ? '' : `<p class="sf-total"><span>${L('Dibayar sekarang', 'Paid now')}</span><b class="num">${fmtJt(total)}</b></p>`}${action}</div>
    </aside>`;
}

function advertPanel(): string {
  const ad = advertFor(advertRole);
  const cap = staffAbilityCap();
  const option = (focus: AdvertFocus, title: string, text: string): string =>
    `<button type="button" class="opt-btn pm-choice" data-action="sf-advert-place" data-focus="${focus}" ${ad ? 'disabled' : ''}><b>${title}</b><small>${text}</small></button>`;
  return `
    <aside class="sf-panel" aria-label="${L('Pasang lowongan', 'Place an advert')}">
      <div class="sf-panel-body">
        <header class="sf-face"><div class="sf-id"><h2>${L('Pasang lowongan', 'Place an advert')}</h2><small>${L(`${fmtJt(ADVERT_COST_JT)}, dibuka ${ADVERT_DAYS} hari`, `${fmtJt(ADVERT_COST_JT)}, open for ${ADVERT_DAYS} days`)}</small></div><button type="button" class="btn-icon" data-action="sf-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 15)}</button></header>
        <p class="sf-story">${L('Pelamar dikirim ke Kotak Masuk. Semua yang melamar pasti mau bergabung dan menunggu jawabanmu selama 21 hari.', 'Applicants reach your inbox. Everybody who applies is ready to join and waits 21 days for your answer.')}</p>
        <h3>${L('Posisi yang dicari', 'Post')}</h3>
        <div class="sf-seats">${STAFF_ROLES.map((r) => `<button type="button" class="btn-sm pm-seg ${advertRole === r ? 'active' : ''}" aria-pressed="${advertRole === r}" data-action="sf-advert-role" data-role="${r}">${staffRoleLabel(r)}</button>`).join('')}</div>
        <h3>${L('Siapa yang diutamakan', 'Who should apply')}</h3>
        ${ad ? `<p class="sf-problem">${icon('clock', 13)} <span>${L(`Lowongan ini masih terbuka ${ad.daysLeft} hari lagi.`, `This advert is open for ${ad.daysLeft} more days.`)}</span></p>` : ''}
        <div class="pm-choices">
          ${option('BEST', L('Kemampuan terbaik', 'The best we can get'), L(`Mendekati ${cap}/20, batas yang mau bergabung dengan klub kita. Gajinya tinggi.`, `Close to ${cap}/20, the limit for our club. High wages.`))}
          ${option('VALUE', L('Gaji hemat', 'Good value'), L('Kemampuan sekitar 11/20 dengan gaji ringan.', 'Around 11/20 for a modest wage.'))}
        </div>
      </div>
    </aside>`;
}

function marketPage(): string {
  const all = ensureClubStaff().candidates;
  const list = rows();
  const cols = columns();
  const hidden = onlyWilling ? matches(source, role, false).length - list.length : 0;
  const c = selected ? find(selected) : undefined;
  const applied = all.filter((x) => x.applied).length;
  const ads = ensureClubStaff().adverts ?? [];
  const toggle = (action: string, on: boolean, label: string): string => `<button type="button" class="btn-sm pm-seg ${on ? 'active' : ''}" aria-pressed="${on}" data-action="${action}">${on ? icon('check', 12) : ''}${label}</button>`;
  const side = advertOpen
    ? advertPanel()
    : c
      ? profile(c)
      : `<aside class="sf-panel sf-idle"><div class="sf-panel-body"><p>${icon('users', 22)}</p><p>${L('Pilih satu nama untuk melihat profil, pengaruhnya untuk tim, dan biayanya.', 'Pick a name to see the profile, what it changes for the team and the cost.')}</p>${
          ads.length ? `<h3>${L('Lowongan terbuka', 'Open adverts')}</h3><ul>${ads.map((a) => `<li><span>${staffRoleLabel(a.role)}</span><span class="num txt-sec">${L(`${a.daysLeft} hari lagi`, `${a.daysLeft} days left`)}</span></li>`).join('')}</ul>` : ''
        }</div></aside>`;
  return `
    <div class="sf-market ${c || advertOpen ? 'sf-has-side' : ''}">
      <section class="sf-list" aria-label="${L('Bursa staf', 'Staff market')}">
        <div class="sf-filters">
          <div class="sf-sources" role="group" aria-label="${L('Asal staf', 'Where to look')}">
            ${([['FREE', L('Tanpa klub', 'Without a club')], ['CLUBS', L('Staf klub lain', 'Staff of other clubs')]] as const).map(([id, name]) => `<button type="button" class="${source === id ? 'active' : ''}" aria-pressed="${source === id}" data-action="sf-source" data-source="${id}">${name} <span class="num">${matches(id, 'ALL').length}</span></button>`).join('')}
          </div>
          <div class="sf-filter-more">
            <input type="text" id="staffSearch" class="draft-search-input" placeholder="${source === 'CLUBS' ? L('Cari nama atau klub', 'Search name or club') : L('Cari nama', 'Search name')}" aria-label="${L('Cari nama staf', 'Search staff by name')}" value="${query.replace(/"/g, '&quot;')}" />
            <button type="button" class="btn-sm" data-action="sf-advert">${icon('megaphone', 13)} ${L('Pasang lowongan', 'Place an advert')}</button>
          </div>
        </div>
        <div class="sf-filters sf-posts-row">
          <div class="pm-segs" role="group" aria-label="${L('Posisi', 'Post')}">
            ${(['ALL', ...STAFF_ROLES] as const).map((r) => `<button type="button" class="btn-sm pm-seg ${role === r ? 'active' : ''}" aria-pressed="${role === r}" data-action="sf-role" data-role="${r}">${r === 'ALL' ? L('Semua', 'All') : L(...ROLE_SHORT[r])} <span class="num">${matches(source, r).length}</span></button>`).join('')}
          </div>
          <div class="sf-filter-more">
            ${source === 'FREE' && (applied || onlyApplied) ? toggle('sf-applied', onlyApplied, L(`Pelamar (${applied})`, `Applicants (${applied})`)) : ''}
            ${source === 'FREE' ? toggle('sf-looking', onlyLooking, L('Sedang cari kerja', 'Looking for work')) : ''}
            ${toggle('sf-willing', !onlyWilling, `${L('Yang menolak', 'Who declines')}${hidden ? ` (${hidden})` : ''}`)}
          </div>
          <div class="sf-sort-sm">
            <label for="staffSort">${L('Urutkan', 'Sort')}</label>
            <select id="staffSort" class="form-input">${cols.map((x) => `<option value="${x.key}" ${x.key === sortKey() ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
            <button type="button" class="btn-sm" data-action="sf-turn">${icon(asc ? 'arrowUp' : 'arrowDown', 13)} ${asc ? L('Naik', 'Up') : L('Turun', 'Down')}</button>
          </div>
        </div>
        <div class="sf-cands sf-g-${source === 'CLUBS' ? 'clubs' : 'free'}${role === 'ALL' ? '' : ' sf-g-one'}">${listHead(cols)}${list.length ? list.map((x) => row(x, cols)).join('') : renderTileEmpty(L('Tidak ada yang cocok.', 'Nobody matches.'), hidden ? L(`${hidden} orang menolak bergabung dan sedang disembunyikan.`, `${hidden} decline to join and are hidden.`) : L('Ubah saringan, atau pasang lowongan.', 'Change the filters or place an advert.'))}</div>
      </section>
      ${side}
    </div>`;
}

export function renderStaffTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `<section class="page-panel">${renderTileEmpty(L('Staf & fasilitas tersedia di Mode Career.', 'Staff & facilities are available in Career Mode.'))}</section>`;
  }
  unattached = null;
  const st = ensureClubStaff();
  const fin = ensureClubFinances();
  const cap = staffAbilityCap();
  const costs = seasonStaffAndFacilityCostJt();
  const fact = (label: string, value: string, title = ''): string => `<div ${title ? `title="${title}"` : ''}><dt>${label}</dt><dd class="num">${value}</dd></div>`;
  const note = message;
  message = null;
  return `
    <section class="sf">
      <header class="sf-head">
        <h1 class="page-title">${L('Staf & Fasilitas', 'Staff & Facilities')}</h1>
        <dl class="sf-facts">
          ${fact(L('Gaji staf', 'Staff wages'), `${fmtJt(st.members.reduce((a, m) => a + m.wageJt, 0))}/${L('bln', 'mo')}`, L(`${fmtJt(costs.staffJt)} per musim`, `${fmtJt(costs.staffJt)} per season`))}
          ${fact(L('Perawatan fasilitas', 'Upkeep'), `${fmtJt(costs.facilityJt)}/${L('musim', 'season')}`)}
          ${fact(L('Anggaran', 'Budget'), fmtJt(fin.transferBudgetJt))}
          ${fact(L('Daya tarik klub', 'Club pull'), `${cap}/20`, L(`Staf sampai kemampuan ini mau bergabung. Sampai ${PERSUADE_REACH} di atasnya masih bisa dibujuk.`, `Staff up to this ability want to join. Up to ${PERSUADE_REACH} above it can be persuaded.`))}
        </dl>
      </header>
      <div class="sf-nav">${renderSubTabs({
        groupId: 'staff',
        activeId: tab,
        action: 'sf-tab',
        ariaLabel: L('Bagian halaman staf', 'Parts of the staff page'),
        tabs: [
          { id: 'TEAM', label: L('Tim & fasilitas', 'Team & facilities') },
          { id: 'MARKET', label: L('Bursa staf', 'Staff market') }
        ]
      })}<p class="sf-note ${note ? (note.good ? 'txt-win' : 'txt-warn') : ''}" role="status">${note?.text ?? ''}</p></div>
      ${tab === 'TEAM' ? teamPage(cap, fin.transferBudgetJt) : marketPage()}
    </section>`;
}
