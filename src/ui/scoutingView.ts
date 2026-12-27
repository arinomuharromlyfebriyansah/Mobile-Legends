import type { Nationality, Player, PlayerTier, Role, ScoutAssignment, ScoutBrief } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { squadCount } from '../engine/lineup';
import { knownSignatures } from '../engine/oppScout';
import { ATTR_META, checkImportQuota, fmtIDR, natFlag } from '../engine/ovr';
import { today } from '../engine/payments';
import { alsoKnownAs } from '../engine/playerAbout';
import { registrationOpen } from '../engine/seasonFlow';
import {
  ageFits,
  assignScoutSearch,
  briefText,
  DEFAULT_BRIEF,
  estOvr,
  estPa,
  freeScoutSlots,
  freeWorkers,
  getScoutAssignments,
  isOwnPlayer,
  isShortlisted,
  looksLikeWonderkid,
  scoutReport,
  scoutVerdict,
  scoutView,
  scoutWorkers,
  searchField,
  searchFinds,
  shortlisted,
  toggleScoutAuto,
  toggleShortlist,
  visibleTrait,
  workerOf,
  worthScouting,
  type ScoutWorker
} from '../engine/scouting';
import { canTrial, endTrial, inviteTrial, TRIAL_PLACES, trialOf, trialResult } from '../engine/trials';
import { playerPhoto } from './components/packImage';
import { roleTag, statBar } from './components/primitives';
import { scoutKnowledgeCell, scoutOvrCell, scoutPaCell } from './components/scoutDisplay';
import { renderSubTabs } from './components/tabs';
import { block, empty } from './dataHubKit';
import { registerActions } from './events';
import { icon } from './icons';
import { refreshProfile } from './modals';
import { dealButton, renderScoutingTalks } from './transferView';

/** Scouting: find players, send scouts, follow a shortlist and read the reports. */

type Tab = 'SEARCH' | 'TASKS' | 'SHORTLIST' | 'REPORTS';
type SortKey = 'name' | 'role' | 'club' | 'age' | 'ovr' | 'pa' | 'grade' | 'info' | 'contract' | 'date';
type OvrRange = 'ALL' | '85P' | '80_84' | '75_79' | 'U75';
let tab: Tab = 'SEARCH';
let selected = '';
let sort: { key: SortKey; up: boolean } = { key: 'ovr', up: false };
let age: ScoutBrief['age'] = 'ALL';
let ovr: OvrRange = 'ALL';
const PAGE = 60;
let shown = PAGE;
let brief: ScoutBrief = { pool: 'MDL', role: 'ALL', age: 'ALL', want: 'FUTURE', days: 30 };
/** Who goes: a scout's id, "me" for the manager, or empty for the best free one. */
let sender = '';

const world = (id: string): Player | undefined => STATE.worldPlayers.find((p) => p.id === id);
export function openScouting(playerId = '', at: Tab = 'SEARCH'): void {
  tab = at;
  selected = playerId;
  STATE.hubTab = 'SCOUTING';
  requestRender();
}

// ===== What a report is worth =====

const GRADE_TONE: Record<string, string> = { A: 'txt-win', B: 'txt-win', C: 'txt-warn', D: 'txt-loss', E: 'txt-loss' };
const GRADE_WORD: Record<string, [string, string]> = { A: ['Kejar sekarang', 'Go for him'], B: ['Layak ditawar', 'Worth a bid'], C: ['Untuk pelapis', 'As cover'], D: ['Lewati saja', 'Leave him'], E: ['Jauh di bawah kita', 'Far below us'] };
const grade = (p: Player): string => {
  if (!scoutReport(p.id)) return '<span class="txt-muted">–</span>';
  const g = scoutVerdict(p).grade;
  return `<b class="sc-grade ${GRADE_TONE[g]}" title="${L(...GRADE_WORD[g])}">${g}</b>`;
};
/** How far to trust a scout. */
const trust = (skill: number): [string, string] => (skill >= 15 ? [L('jarang meleset', 'rarely wrong'), 'txt-win'] : skill >= 10 ? [L('cukup tepat', 'fairly accurate'), 'txt-sec'] : [L('sering meleset', 'often wrong'), 'txt-warn']);
const ago = (day: number): string => {
  const n = Math.max(0, today() - day);
  return n === 0 ? L('hari ini', 'today') : n < 14 ? L(`${n} hari lalu`, `${n} days ago`) : n < 70 ? L(`${Math.round(n / 7)} pekan lalu`, `${Math.round(n / 7)} weeks ago`) : L(`${Math.round(n / 30)} bulan lalu`, `${Math.round(n / 30)} months ago`);
};

function verdictText(p: Player): { text: string; tone: string } {
  const v = scoutVerdict(p);
  const r = v.rival?.baseName ?? '';
  if (v.kind === 'EMPTY') return { tone: 'good', text: L(`Kita tidak punya pemain inti di ${p.role}. Dia bisa langsung mengisinya.`, `We have no starter in ${p.role}. He could fill the place at once.`) };
  if (v.kind === 'READY') return { tone: 'good', text: L(`Tampak lebih kuat daripada ${r} sekarang juga.`, `Looks stronger than ${r} right now.`) };
  if (v.kind === 'FUTURE') return { tone: 'good', text: L(`Belum sebaik ${r}, tetapi bisa melewatinya nanti.`, `Not as good as ${r} yet, but could pass him later.`) };
  if (v.kind === 'COVER') return { tone: 'info', text: L(`Setara atau sedikit di bawah ${r}. Cocok sebagai pelapis.`, `Level with ${r} or just below. Good as cover.`) };
  return { tone: 'bad', text: L(`Belum lebih baik daripada ${r}, dan tidak banyak ruang untuk mengejar.`, `Not better than ${r}, with little room to catch up.`) };
}

function scoutingButton(p: Player): string {
  const job = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === p.id);
  if (job) return `<button type="button" class="btn-sm" data-action="scout-cancel" data-assign-id="${job.id}">${icon('x', 13)} ${L('Batalkan pantauan', 'Stop watching')}</button>`;
  if (!worthScouting(p)) return '';
  const full = freeScoutSlots() <= 0;
  return `<button type="button" class="btn-sm" data-action="scout-assign-player" data-player-id="${p.id}" ${full ? `disabled title="${L('Semua scout sedang bertugas', 'All scouts are busy')}"` : ''}>${icon('eye', 13)} ${scoutReport(p.id)?.full ? L('Pantau lagi', 'Watch again') : L('Pantau', 'Watch')}</button>`;
}
export const starButton = (p: Player, words = true): string => {
  const on = isShortlisted(p.id);
  const label = on ? L('Hapus dari daftar incaran', 'Remove from the shortlist') : L('Masukkan ke daftar incaran', 'Add to the shortlist');
  return `<button type="button" class="${words ? 'btn-sm' : 'btn-icon'} sc-star ${on ? 'on' : ''}" data-action="sc-star" data-player-id="${p.id}" aria-pressed="${on}" ${words ? '' : `aria-label="${label}: ${p.baseName}" title="${label}"`}>${icon('star', words ? 13 : 15)}${words ? ` ${on ? L('Diincar', 'Shortlisted') : L('Incar', 'Shortlist')}` : ''}</button>`;
};

function trialButton(p: Player): string {
  const t = trialOf(p.id);
  if (t) return `<button type="button" class="btn-sm" data-action="sc-trial-end" data-player-id="${p.id}">${icon('x', 13)} ${L(`Hentikan uji coba (${t.left} hari lagi)`, `End trial (${t.left} days left)`)}</button>`;
  if (p.tier !== 'LFT' || trialResult(p.id)) return '';
  return `<button type="button" class="btn-sm" data-action="sc-trial" data-player-id="${p.id}" ${canTrial(p) ? '' : `disabled title="${L(`Sudah ada ${TRIAL_PLACES} pemain yang sedang uji coba`, `${TRIAL_PLACES} players are on trial already`)}"`}>${icon('activity', 13)} ${L('Uji coba', 'Invite for a trial')}</button>`;
}

/** Everything that can be done about a player of another club. */
export function playerActions(p: Player): string {
  const emergency = !registrationOpen() && squadCount() < 5 && p.tier === 'LFT';
  return `${trialButton(p)}${scoutingButton(p)}${starButton(p)}${emergency ? `<button type="button" class="btn-sm" data-action="scout-sign" data-player-id="${p.id}">${L('Rekrut', 'Sign')}</button>` : dealButton(p)}`;
}

function card(p: Player): string {
  const v = scoutView(p);
  const r = scoutReport(p.id);
  const say = verdictText(p);
  const job = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === p.id);
  const sig = knownSignatures(p);
  const attrs = ATTR_META.map((m) => ({ m, x: v.attrs[m.key] }));
  const byEst = [...attrs].sort((a, b) => b.x.est - a.x.est);
  const names = (l: typeof attrs): string => l.map((a) => L(a.m.idName, a.m.enName)).join(', ');
  const own = isOwnPlayer(p);
  const tested = trialResult(p.id);
  return `
    <aside class="dh-panel sc-card" aria-label="${L('Laporan pemain', 'Player report')}">
      <header class="sc-who">
        ${playerPhoto(p.baseName, 44)}
        <div><h2>${natFlag(p.nationality)} <button type="button" class="link-btn" data-action="scout-open-player" data-player-id="${p.id}">${p.baseName}</button></h2>
        <p>${p.role}, ${p.orgName}, ${L(`${p.age ?? 20} tahun`, `aged ${p.age ?? 20}`)}</p></div>
        ${r ? `<span class="sc-big ${GRADE_TONE[scoutVerdict(p).grade]}">${scoutVerdict(p).grade}<small>${L(...GRADE_WORD[scoutVerdict(p).grade])}</small></span>` : ''}
      </header>
      ${own ? '' : `<p class="dh-lead dh-${r ? say.tone : 'info'}">${r ? say.text : L('Belum ada scout yang menulis tentang dia. Angka di bawah hanya dari yang terlihat umum.', 'No scout has written about him. The numbers below are only what everybody can see.')}</p>`}
      <div class="dh-body">
        <dl class="sc-nums"><div><dt>OVR</dt><dd>${scoutOvrCell(p)}</dd></div><div><dt>${L('Potensi', 'Potential')}</dt><dd>${scoutPaCell(p)}</dd></div><div><dt>${L('Diketahui', 'Known')}</dt><dd>${scoutKnowledgeCell(p)}</dd></div></dl>
        <ul class="sc-attrs">${attrs.map(({ m, x }) => `<li><span>${L(m.idName, m.enName)}</span>${statBar(((x.est - 50) / 49) * 100, 'info', L(m.idName, m.enName))}<b class="num">${x.exact ? x.lo : `${x.lo}–${x.hi}`}</b></li>`).join('')}</ul>
        <dl class="dh-facts">
          ${v.knowledge >= 40 ? `<div><dt>${L('Paling menonjol', 'Stands out for')}</dt><dd>${names(byEst.slice(0, 2))}</dd></div><div><dt>${L('Paling lemah', 'Weakest at')}</dt><dd>${names(byEst.slice(-1))}</dd></div>` : ''}
          <div><dt>${L('Hero andalan', 'Signature heroes')}</dt><dd>${[sig.heroes.slice(0, 3).join(', '), sig.hidden ? `<span class="txt-muted">${L(`${sig.hidden} belum terbaca`, `${sig.hidden} unknown`)}</span>` : ''].filter(Boolean).join(', ') || '–'}</dd></div>
          <div><dt>${L('Kontrak', 'Contract')}</dt><dd class="num">${p.contract ? L(`${p.contract.seasonsLeft} musim`, `${p.contract.seasonsLeft} seasons`) : '–'}</dd></div>
          <div><dt>${L('Gaji', 'Wage')}</dt><dd class="num">${p.contract ? fmtIDR(p.contract.wageMonthlyIDR) : '–'}</dd></div>
          <div><dt>${L('Klausul rilis', 'Release clause')}</dt><dd class="num">${p.contract && p.tier !== 'LFT' ? fmtIDR(p.contract.releaseClauseIDR) : '–'}</dd></div>
        </dl>
        ${r ? `<p class="dh-note">${r.full ? L(`Laporan ${r.by}, ${ago(r.day)}.`, `Report by ${r.by}, ${ago(r.day)}.`) : L(`Catatan sekilas ${r.by}, ${ago(r.day)}. Pantau dia untuk gambaran lengkap.`, `Short note by ${r.by}, ${ago(r.day)}. Watching him properly gives a fuller picture.`)} ${L('Penilaiannya', 'His judgement is')} <span class="${trust(r.skills[0])[1]}">${trust(r.skills[0])[0]}</span>.</p>` : ''}
        ${tested ? `<p class="dh-note">${L(`Uji coba bersama kita: rating rata-rata ${tested.rating.toFixed(2)} dari ${tested.g} game latihan.`, `Trial with us: average rating ${tested.rating.toFixed(2)} over ${tested.g} practice games.`)}</p>` : ''}
        ${job ? jobBar(job) : ''}
      </div>
      <footer class="sc-foot">${own ? `<span class="txt-sec">${L('Pemain kita', 'Our player')}</span>` : playerActions(p)}</footer>
    </aside>`;
}

// ===== Tables =====

const VALUE: Record<SortKey, (p: Player) => number | string> = {
  name: (p) => p.baseName.toLowerCase(),
  role: (p) => ROLES.indexOf(p.role as Role),
  club: (p) => `${p.tier} ${p.orgName}`,
  age: (p) => p.age ?? 20,
  ovr: estOvr,
  pa: estPa,
  grade: (p) => (scoutReport(p.id) ? 5 - 'ABCDE'.indexOf(scoutVerdict(p).grade) + scoutVerdict(p).now / 100 : -9),
  info: (p) => scoutView(p).knowledge,
  contract: (p) => (p.tier === 'LFT' ? 0 : (p.contract?.seasonsLeft ?? 0)),
  date: (p) => scoutReport(p.id)?.day ?? 0
};
const UP_FIRST: SortKey[] = ['name', 'role', 'club', 'age', 'contract'];

function table(rows: Player[], withDate = false): string {
  const key = !withDate && sort.key === 'date' ? 'ovr' : sort.key;
  // Everybody is sorted before the list is cut, or the best might be missing
  const memo = new Map(rows.map((p) => [p.id, VALUE[key](p)]));
  const list = [...rows].sort((a, b) => {
    const x = memo.get(a.id)!;
    const y = memo.get(b.id)!;
    const d = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number);
    return (sort.up ? d : -d) || a.baseName.localeCompare(b.baseName);
  });
  const head = (k: SortKey, label: string, num = false, cls = ''): string => `<th class="${num ? 'dt-num' : ''} ${cls}" aria-sort="${key === k ? (sort.up ? 'ascending' : 'descending') : 'none'}"><button type="button" class="dh-sort ${key === k ? 'active' : ''}" data-action="sc-sort" data-value="${k}">${label}${key === k ? icon(sort.up ? 'arrowUp' : 'arrowDown', 11) : ''}</button></th>`;
  const watched = new Set(getScoutAssignments().map((a) => a.playerId));
  return `<div class="dh-table dh-scroll sc-scroll"><table class="dt-table sc-table">
    <thead><tr><th class="sc-c-star" aria-label="${L('Incaran', 'Shortlist')}"></th>${head('name', L('Pemain', 'Player'))}${head('role', 'Lane')}${head('club', L('Klub', 'Club'), false, 'sc-lg')}${head('age', L('Usia', 'Age'), true, 'sc-md')}${head('ovr', 'OVR', true)}${head('pa', L('Potensi', 'Potential'), true)}${head('grade', L('Nilai', 'Grade'), true)}${withDate ? head('date', L('Laporan', 'Report'), true, 'sc-md') : head('info', L('Diketahui', 'Known'), true, 'sc-md')}${head('contract', L('Kontrak', 'Contract'), true, 'sc-lg')}</tr></thead>
    <tbody>${list
      .slice(0, shown)
      .map((p) => {
        const flag = looksLikeWonderkid(p) ? '<span class="tag gold">WK</span>' : p.transferListed ? `<span class="tag red">${L('Dijual', 'For sale')}</span>` : p.isNewgen ? `<span class="tag green">${L('Baru', 'New')}</span>` : '';
        const r = scoutReport(p.id);
        return `<tr class="${p.id === selected ? 'dt-selected' : ''}" data-action="sc-pick" data-player-id="${p.id}">
          <td class="sc-c-star">${isOwnPlayer(p) ? '' : starButton(p, false)}</td>
          <td><div class="sc-name">${natFlag(p.nationality)}<button type="button" class="link-btn" data-action="sc-pick" data-player-id="${p.id}">${p.baseName}</button>${flag}${watched.has(p.id) ? `<span class="txt-info" title="${L('Sedang dipantau', 'Being watched')}">${icon('eye', 13)}</span>` : ''}</div></td>
          <td>${roleTag(p.role)}</td><td class="sc-lg"><span class="sc-club">${p.orgName}</span></td><td class="dt-num sc-md">${p.age ?? 20}</td>
          <td class="dt-num">${scoutOvrCell(p)}</td><td class="dt-num">${scoutPaCell(p)}</td><td class="dt-num">${grade(p)}</td>
          <td class="dt-num sc-md">${withDate ? `<span class="txt-sec">${r ? ago(r.day) : '–'}</span>` : scoutKnowledgeCell(p)}</td>
          <td class="dt-num sc-lg">${p.tier === 'LFT' ? L('Bebas', 'Free') : p.contract ? L(`${p.contract.seasonsLeft} musim`, `${p.contract.seasonsLeft} seasons`) : '–'}</td></tr>`;
      })
      .join('')}</tbody></table>
    ${list.length > shown ? `<button type="button" class="btn-sm sc-more" data-action="sc-more">${L(`Tampilkan ${Math.min(PAGE, list.length - shown)} lagi dari ${list.length}`, `Show ${Math.min(PAGE, list.length - shown)} more of ${list.length}`)}</button>` : ''}
  </div>`;
}

function split(rows: Player[], top: string, none: string, withDate = false): string {
  const cur = (selected ? world(selected) : undefined) ?? undefined;
  return `
    <div class="sc-cols">
      <div class="dh-panel">${top}${rows.length ? table(rows, withDate) : none}</div>
      ${cur ? card(cur) : `<aside class="dh-panel sc-card">${empty(L('Pilih seorang pemain', 'Choose a player'), L('Klik namanya untuk membaca apa yang kita tahu tentang dia dan apakah dia lebih baik daripada pemain kita.', 'Click his name to read what we know of him and whether he is better than our man.'))}</aside>`}
    </div>`;
}

const option = (value: string, label: string, cur: string): string => `<option value="${value}" ${cur === value ? 'selected' : ''}>${label}</option>`;
const select = (key: string, label: string, options: string): string => `<select name="scout-${key}" class="filter-select" data-scout-filter="${key}" aria-label="${label}">${options}</select>`;

function searchTab(): string {
  const f = STATE.scoutFilter;
  const q = f.query.trim().toLowerCase();
  const inOvr = (v: number): boolean => ovr === 'ALL' || (ovr === '85P' ? v >= 85 : ovr === '80_84' ? v >= 80 && v < 85 : ovr === '75_79' ? v >= 75 && v < 80 : v < 75);
  const rows = STATE.worldPlayers.filter((p) => {
    if (f.tier === 'WONDERKID' ? !looksLikeWonderkid(p) : f.tier === 'LISTED' ? !p.transferListed && p.tier !== 'LFT' : f.tier !== 'ALL' && p.tier !== f.tier) return false;
    if ((f.role !== 'ALL' && p.role !== f.role) || (f.nat !== 'ALL' && (p.nationality ?? 'ID') !== f.nat)) return false;
    if (!ageFits(p.age ?? 20, age) || (ovr !== 'ALL' && !inOvr(estOvr(p)))) return false;
    return !q || p.baseName.toLowerCase().includes(q) || p.orgName.toLowerCase().includes(q) || visibleTrait(p).toLowerCase().includes(q) || alsoKnownAs(p).some((n) => n.toLowerCase().includes(q));
  });
  const any = q || f.tier !== 'ALL' || f.role !== 'ALL' || f.nat !== 'ALL' || age !== 'ALL' || ovr !== 'ALL';
  const top = `
    <div class="sc-filters" role="search">
      <input type="text" id="scoutSearchInput" name="scoutQuery" class="filter-search" data-scout-filter="query" placeholder="${L('Cari nama atau klub', 'Search a name or club')}" aria-label="${L('Cari pemain', 'Search players')}" value="${f.query.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" />
      ${select('tier', L('Asal', 'From'), [['ALL', L('Semua asal', 'Everywhere')], ['LISTED', L('Bebas atau dijual', 'Free or for sale')], ['MPL', 'MPL'], ['MDL', 'MDL'], ['LFT', L('Tanpa klub', 'No club')], ['IMPORT', L('Pemain asing', 'Imports')], ['WONDERKID', 'Wonderkid']].map(([v, l]) => option(v, l, f.tier)).join(''))}
      ${select('role', 'Lane', [['ALL', L('Semua lane', 'All lanes')], ...ROLES.map((r) => [r, r])].map(([v, l]) => option(v, l, f.role)).join(''))}
      ${select('age', L('Usia', 'Age'), [['ALL', L('Semua usia', 'All ages')], ['U19', L('Sampai 19', 'Up to 19')], ['20_23', '20–23'], ['24P', L('24 ke atas', '24 and over')]].map(([v, l]) => option(v, l, age)).join(''))}
      ${select('ovr', 'OVR', [['ALL', L('Semua OVR', 'Any OVR')], ['85P', '85+'], ['80_84', '80–84'], ['75_79', '75–79'], ['U75', L('Di bawah 75', 'Below 75')]].map(([v, l]) => option(v, l, ovr)).join(''))}
      ${select('nat', L('Negara', 'Nation'), [['ALL', L('Semua negara', 'All nations')], ['ID', 'Indonesia'], ['PH', L('Filipina', 'Philippines')], ['MY', 'Malaysia']].map(([v, l]) => option(v, l, f.nat)).join(''))}
      ${any ? `<button type="button" class="btn-sm" data-action="scout-reset-filters">${icon('x', 12)} Reset</button>` : ''}
      <span class="txt-sec num">${L(`${rows.length} pemain`, `${rows.length} players`)}</span>
    </div>
    ${renderScoutingTalks()}`;
  return split(rows, top, empty(L('Tidak ada yang cocok', 'Nobody fits'), L('Longgarkan salah satu saringan.', 'Loosen one of the filters.')));
}

// ===== Scouts and what they do =====

function jobBar(a: ScoutAssignment): string {
  const p = a.kind === 'PLAYER' ? Math.min(100, ((a.progress ?? 0) / 90) * 100) : a.brief ? ((a.brief.days - (a.left ?? a.brief.days)) / a.brief.days) * 100 : 0;
  return `<div class="sc-job">${statBar(p, 'info', L('Kemajuan', 'Progress'))}<small class="num">${a.kind === 'POOL' ? L(`${Math.max(0, a.left ?? 0)} hari lagi`, `${Math.max(0, a.left ?? 0)} days left`) : `${Math.round(p)}%`}</small></div>`;
}

function workerRow(w: ScoutWorker): string {
  const a = getScoutAssignments().find((x) => workerOf(x)?.id === w.id && (x.by !== undefined || w.id === null));
  const p = a?.playerId ? world(a.playerId) : undefined;
  const skill = (label: string, v: number): string => `<span>${label} <b class="num">${v}</b></span>`;
  const finds = a?.kind === 'POOL' ? searchFinds(a, 3) : [];
  return `
    <li class="sc-worker">
      <div class="sc-man"><b>${w.name}</b><small>${skill(L('Menilai', 'Judging'), w.skills[0])}${skill(L('Mencari', 'Finding'), w.skills[1])}</small><small class="${trust(w.skills[0])[1]}">${w.id ? L('Laporannya', 'His reports are') : L('Laporanmu', 'Your reports are')} ${trust(w.skills[0])[0]}</small></div>
      ${
        a
          ? `<div class="sc-task"><p>${a.kind === 'PLAYER' ? L(`Memantau ${p ? `<button type="button" class="link-btn" data-action="sc-pick" data-player-id="${p.id}">${p.baseName}</button>` : '?'}`, `Watching ${p ? `<button type="button" class="link-btn" data-action="sc-pick" data-player-id="${p.id}">${p.baseName}</button>` : '?'}`) : `${L('Mencari', 'Looking for')} ${briefText(a.brief ?? DEFAULT_BRIEF)}`}</p>${jobBar(a)}
          ${finds.length ? `<p class="txt-sec">${L('Sejauh ini:', 'So far:')} ${finds.map((x) => `<button type="button" class="link-btn" data-action="sc-pick" data-player-id="${x.id}">${x.baseName}</button>`).join(', ')}</p>` : ''}</div>
          <button type="button" class="btn-sm" data-action="scout-cancel" data-assign-id="${a.id}">${L('Hentikan', 'Stop')}</button>`
          : `<p class="sc-task txt-sec">${w.id ? L('Sedang bebas', 'Free') : L('Bisa menonton sendiri, tetapi matamu tidak terlatih', 'You can watch yourself, but without a trained eye')}</p>`
      }
    </li>`;
}

function tasksTab(): string {
  const free = freeWorkers();
  const pick = (k: keyof ScoutBrief, list: [string | number, string][]): string => `<div class="pm-segs">${list.map(([v, l]) => `<button type="button" class="btn-sm pm-seg ${String(brief[k]) === String(v) ? 'active' : ''}" aria-pressed="${String(brief[k]) === String(v)}" data-action="sc-brief" data-key="${k}" data-value="${v}">${l}</button>`).join('')}</div>`;
  const line = (label: string, body: string): string => `<div class="sc-line"><span>${label}</span>${body}</div>`;
  const n = searchField(brief).length;
  const chosen = free.find((w) => (w.id ?? 'me') === sender) ?? [...free].sort((a, b) => b.skills[1] - a.skills[1])[0];
  return `
    <div class="sc-cols sc-tasks">
      <div class="dh-panel"><div class="dh-body">
        ${block(L('Yang sedang dikerjakan', 'What they are doing'), `<ul class="sc-workers">${scoutWorkers().map(workerRow).join('')}</ul>`, `<button type="button" class="btn-sm" data-action="sf-search" data-role="SCOUT">${icon('search', 13)} ${L('Cari scout', 'Find a scout')}</button>`)}
        <button type="button" class="sc-auto" role="switch" aria-checked="${Boolean(STATE.scoutAuto)}" data-action="sc-auto"><i></i><span><b>${L('Pantau daftar incaran otomatis', 'Watch the shortlist automatically')}</b><small>${L('Scout yang bebas mengambil nama berikutnya dari daftar incaran.', 'A free scout takes the next name on the shortlist.')}</small></span></button>
      </div></div>
      <aside class="dh-panel sc-card"><div class="dh-body">
        ${block(
          L('Kirim scout mencari pemain', 'Send a scout to find players'),
          `${line(L('Tempat', 'Where'), pick('pool', [['MDL', 'MDL'], ['MPL', 'MPL'], ['LFT', L('Bebas dan dijual', 'Free and for sale')], ['IMPORT', L('Asing', 'Imports')]]))}
          ${line('Lane', pick('role', [['ALL', L('Semua', 'All')], ...ROLES.map((r): [string, string] => [r, r])]))}
          ${line(L('Usia', 'Age'), pick('age', [['ALL', L('Semua', 'All')], ['U19', L('Sampai 19', 'Up to 19')], ['20_23', '20–23'], ['24P', '24+']]))}
          ${line(L('Yang dicari', 'Looking for'), pick('want', [['FUTURE', L('Bakat masa depan', 'A future talent')], ['NOW', L('Siap dimainkan', 'Ready to play')]]))}
          ${line(L('Lama', 'Time'), pick('days', [[14, L('2 pekan', '2 weeks')], [30, L('1 bulan', '1 month')], [60, L('2 bulan', '2 months')]]))}
          ${free.length ? line(L('Yang berangkat', 'Who goes'), `<div class="pm-segs">${free.map((w) => `<button type="button" class="btn-sm pm-seg ${w === chosen ? 'active' : ''}" aria-pressed="${w === chosen}" data-action="sc-sender" data-value="${w.id ?? 'me'}">${w.name} <span class="num">${w.skills[1]}</span></button>`).join('')}</div>`) : ''}
          <p class="dh-note">${n ? L(`${n} pemain masuk kriteria. Makin sempit pilihannya, makin sering masing-masing ditonton.`, `${n} players fit. The narrower the choice, the more often each of them is watched.`) : L('Tidak ada pemain yang masuk kriteria ini.', 'No player fits this.')}</p>
          <div class="sf-row"><button type="button" class="btn-primary" data-action="sc-send" ${!n || !chosen ? 'disabled' : ''}>${chosen ? L(`Kirim ${chosen.id ? chosen.name : 'diri sendiri'}`, `Send ${chosen.id ? chosen.name : 'yourself'}`) : L('Semua sedang bertugas', 'Everybody is busy')}</button></div>`
        )}
      </div></aside>
    </div>`;
}

const note = (text: string): string => `<p class="sc-hint">${text}</p>`;

export function renderScoutingTab(): string {
  if (!STATE.worldPlayers.length) return `<section class="page-panel dh">${empty('Scouting', L('Tersedia di Mode Career.', 'Available in Career Mode.'))}</section>`;
  const list = shortlisted();
  const reports = STATE.worldPlayers.filter((p) => scoutReport(p.id) && !isOwnPlayer(p));
  const quota = checkImportQuota(STATE.roster);
  const closed = !registrationOpen() && !STATE.offSeason;
  const body =
    tab === 'TASKS'
      ? tasksTab()
      : tab === 'SHORTLIST'
        ? split(list, list.length ? note(L('Kamu mendapat surat kalau ada yang dijual, pindah klub, atau kontraknya hampir habis.', 'You get a letter when one of them is put up for sale, moves, or enters the last season of his contract.')) : '', empty(L('Daftar incaran masih kosong', 'The shortlist is empty'), L('Tekan bintang di samping nama pemain untuk mengikutinya di sini.', 'Press the star beside a player to follow him here.')))
        : tab === 'REPORTS'
          ? split(reports, reports.length ? note(L('Nilai A sampai E membandingkan dia dengan pemain inti kita di lane yang sama.', 'Grades A to E compare him with our starter in the same lane.')) : '', empty(L('Belum ada laporan', 'No report yet'), L('Kirim scout dari Penugasan, atau pantau seorang pemain.', 'Send a scout from Assignments, or have a player watched.')), true)
          : searchTab();
  return `
    <section class="page-panel dh dh-fit sc">
      <header class="dh-top">
        <h1 class="page-title">Scouting</h1>
        ${renderSubTabs({
          groupId: 'scouting',
          activeId: tab,
          action: 'sc-tab',
          ariaLabel: L('Bagian scouting', 'Parts of scouting'),
          tabs: [
            { id: 'SEARCH', label: L('Cari pemain', 'Find players') },
            { id: 'TASKS', label: L('Penugasan', 'Assignments'), count: getScoutAssignments().length },
            { id: 'SHORTLIST', label: L('Daftar incaran', 'Shortlist'), count: list.length },
            { id: 'REPORTS', label: L('Laporan', 'Reports'), count: reports.length }
          ]
        })}
        <span class="sc-state">${closed ? `<span class="txt-warn" title="${L('Transfer dan peminjaman dibuka lagi setelah musim berakhir.', 'Transfers and loans reopen after the season.')}">${icon('lock', 13)} ${L('Bursa ditutup', 'Window closed')}</span>` : ''}<span class="${quota.ok ? 'txt-sec' : 'txt-loss'} num">${L(`Pemain asing ${quota.totalForeign}`, `Imports ${quota.totalForeign}`)}</span></span>
      </header>
      ${body}
    </section>`;
}

/** The players a scout's letter is about. */
export function renderScoutLetter(ids: string[]): string {
  const men = ids.map(world).filter((p): p is Player => Boolean(p));
  if (!men.length) return '';
  return `<ul class="sc-letter">${men
    .map((p) => `<li><button type="button" class="link-btn" data-action="sc-read" data-player-id="${p.id}">${p.baseName}</button>${roleTag(p.role)}<span class="txt-sec">${L(`${p.age ?? 20} tahun`, `aged ${p.age ?? 20}`)}, ${p.orgName}</span><span>OVR ${scoutOvrCell(p)}</span><span>${L('Potensi', 'Potential')} ${scoutPaCell(p)}</span>${isOwnPlayer(p) ? '' : `${grade(p)}<span class="sc-acts">${scoutingButton(p)}${starButton(p)}</span>`}</li>`)
    .join('')}</ul>`;
}

/** Filters, called by the listeners of the hub. */
export function setScoutFilter(key: string, value: string): void {
  if (key === 'query') STATE.scoutFilter.query = value;
  else if (key === 'tier') STATE.scoutFilter.tier = value as 'ALL' | PlayerTier;
  else if (key === 'role') STATE.scoutFilter.role = value as 'ALL' | Role;
  else if (key === 'nat') STATE.scoutFilter.nat = value as 'ALL' | Nationality;
  else if (key === 'age') age = value as ScoutBrief['age'];
  else if (key === 'ovr') ovr = value as OvrRange;
  shown = PAGE;
  requestRender();
}

export function initScoutingBindings(): void {
  registerActions({
    'sc-tab': (el) => {
      tab = el.dataset.tabId as Tab;
      selected = '';
      shown = PAGE;
      if (tab === 'REPORTS') sort = { key: 'grade', up: false };
      else if (sort.key === 'date') sort = { key: 'ovr', up: false };
      requestRender();
    },
    'sc-pick': (el) => {
      selected = el.dataset.playerId ?? '';
      if (tab === 'TASKS') tab = 'SEARCH';
      requestRender();
      if (window.innerWidth < 1000) document.querySelector('.sc-card')?.scrollIntoView({ block: 'start' });
    },
    'sc-read': (el) => openScouting(el.dataset.playerId, 'REPORTS'),
    'sc-sort': (el) => {
      const key = el.dataset.value as SortKey;
      sort = sort.key === key ? { key, up: !sort.up } : { key, up: UP_FIRST.includes(key) };
      requestRender();
      document.querySelector('.sc-scroll')?.scrollTo({ top: 0 });
    },
    'sc-more': () => {
      shown += PAGE;
      requestRender();
    },
    'sc-star': (el) => {
      toggleShortlist(el.dataset.playerId ?? '');
      refreshProfile('[data-action="sc-star"]');
    },
    'sc-trial': (el) => inviteTrial(el.dataset.playerId ?? ''),
    'sc-trial-end': (el) => endTrial(el.dataset.playerId ?? ''),
    'sc-auto': () => toggleScoutAuto(),
    'sc-brief': (el) => {
      const k = el.dataset.key as keyof ScoutBrief;
      brief = { ...brief, [k]: k === 'days' ? Number(el.dataset.value) : el.dataset.value };
      requestRender();
    },
    'sc-sender': (el) => {
      sender = el.dataset.value ?? '';
      requestRender();
    },
    'sc-send': () => {
      const w = freeWorkers().find((x) => (x.id ?? 'me') === sender);
      sender = '';
      assignScoutSearch(brief, w ? w.id : undefined);
    },
    'scout-reset-filters': () => {
      STATE.scoutFilter = { query: '', tier: 'ALL', role: 'ALL', nat: 'ALL' };
      age = 'ALL';
      ovr = 'ALL';
      shown = PAGE;
      requestRender();
    }
  });
}
