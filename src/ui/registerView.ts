import type { Player, Role } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { fmtDay } from '../engine/calendar';
import { LANES, slotOf } from '../engine/lineup';
import { adjustChemistry } from '../engine/lockerRoom';
import { LIST_IMPORTS, LIST_SIZE, listDay, listDue, listProblem, listSent, mdlSide, moveDown, moveUp, resentsMdl, submitList, suggestList, type ListResult } from '../engine/mplList';
import { natFlag } from '../engine/ovr';
import { initPlayerDyn } from '../engine/team';
import { playerPhoto } from './components/packImage';
import { ratingValue, roleTag } from './components/primitives';
import { renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { icon } from './icons';

/**
 * The MPL list: one column per lane, registered players above, the MDL team below. Before the list is handed in
 * a click moves a player between the two; afterwards a click selects, and the bar says what will happen.
 */

let draft: { key: string; ids: Set<string> } | null = null;
let picked: string[] = [];
let message = '';

const foreign = (p: Player): boolean => (p.nationality ?? 'ID') !== 'ID';
const first = (): Player[] => STATE.roster.filter((p): p is Player => Boolean(p));

function draftIds(): Set<string> {
  const key = `${STATE.careerId}_${STATE.seasonNum}_${STATE.config.franchiseId}`;
  const all = new Set([...first(), ...mdlSide()].map((p) => p.id));
  if (draft?.key !== key) {
    const own = first();
    draft = { key, ids: new Set((listProblem(own) ? suggestList() : own).map((p) => p.id)) };
  }
  // Somebody left meanwhile
  draft.ids.forEach((id) => !all.has(id) && draft!.ids.delete(id));
  return draft.ids;
}

const selectedMpl = (): Player | undefined => first().find((p) => picked.includes(p.id));
const selectedMdl = (): Player | undefined => mdlSide().find((p) => picked.includes(p.id));

function person(p: Player, inList: boolean, sent: boolean): string {
  initPlayerDyn(p);
  const starter = inList && slotOf(p.id) >= 0 && slotOf(p.id) < LANES;
  const on = sent && picked.includes(p.id);
  const hurt = !inList && resentsMdl(p);
  const what = sent ? (inList ? L('pilih untuk diturunkan', 'select to send down') : L('pilih untuk dinaikkan', 'select to move up')) : inList ? L('keluarkan dari daftar', 'take off the list') : L('daftarkan', 'register');
  return `
    <div class="rg-player ${inList ? 'rg-in' : ''} ${on ? 'active' : ''}">
      <button type="button" class="rg-pick" data-action="rg-pick" data-player-id="${p.id}" aria-pressed="${sent ? on : inList}" aria-label="${p.baseName}, ${p.role}, OVR ${p.rating}: ${what}">
        ${sent ? '' : `<span class="rg-box" aria-hidden="true">${inList ? icon('check', 12) : ''}</span>`}
        ${playerPhoto(p.baseName, 26)}
        <span class="rg-id">
          <span class="rg-name">${p.baseName}</span>
          <span class="rg-meta">${foreign(p) ? natFlag(p.nationality) : ''}${starter ? L('Inti', 'Starter') : `<span class="num">${p.age ?? 20} ${L('th', 'y')}</span>`}${hurt ? `<span class="rg-hurt" title="${L('Dia akan kecewa bermain di MDL', 'He will be unhappy in the MDL')}">${icon('alert', 12)}${L('kecewa', 'unhappy')}</span>` : ''}</span>
        </span>
        ${ratingValue(p.rating)}
      </button>
      <button type="button" class="btn-icon rg-info" data-action="scout-open-player" data-player-id="${p.id}" aria-label="${L('Profil', 'Profile')} ${p.baseName}">${icon('info', 14)}</button>
    </div>`;
}

function lane(role: Role, list: Player[], others: Player[], sent: boolean): string {
  const by = (a: Player, b: Player): number => {
    const start = (p: Player): number => (slotOf(p.id) >= 0 && slotOf(p.id) < LANES ? 0 : 1);
    return start(a) - start(b) || b.rating - a.rating;
  };
  const mine = list.filter((p) => p.role === role).sort(by);
  const rest = others.filter((p) => p.role === role).sort((a, b) => b.rating - a.rating);
  return `
    <section class="rg-lane" aria-label="${role}">
      <header class="rg-lane-head">${roleTag(role)}<span class="num ${mine.length ? 'txt-sec' : 'txt-warn'}">${mine.length ? L(`${mine.length} terdaftar`, `${mine.length} registered`) : L('Belum ada', 'Nobody yet')}</span></header>
      <div class="rg-zone rg-mpl">${mine.map((p) => person(p, true, sent)).join('') || `<p class="rg-none">${L(`Tidak ada ${role} di daftar MPL.`, `No ${role} on the MPL list.`)}</p>`}</div>
      <div class="rg-zone rg-mdl"><h2 class="rg-zone-name">${L('Bermain di MDL', 'Playing in the MDL')}</h2>${rest.map((p) => person(p, false, sent)).join('') || `<p class="rg-none">${L('Tidak ada', 'Nobody')}</p>`}</div>
    </section>`;
}

/** What a click on the button in the bar will do, once players are selected. */
function moveBar(): string {
  const up = selectedMdl();
  const out = selectedMpl();
  const button = (label: string): string => `<button type="button" class="btn-primary" data-action="rg-move">${label}</button>`;
  if (up && out) return button(L(`${up.baseName} naik, ${out.baseName} turun`, `${up.baseName} up, ${out.baseName} down`));
  if (up) return first().length >= LIST_SIZE ? `<span class="txt-warn">${L(`Pilih juga pemain yang turun menggantikan ${up.baseName}.`, `Also pick who goes down for ${up.baseName}.`)}</span>` : button(L(`Naikkan ${up.baseName}`, `Move ${up.baseName} up`));
  if (out) return button(L(`Turunkan ${out.baseName}`, `Send ${out.baseName} down`));
  return '';
}

export function renderRegisterTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') return `<section class="page-panel">${renderTileEmpty(L('Pendaftaran roster hanya ada di Mode Career.', 'Roster registration is part of Career Mode.'))}</section>`;
  const sent = listSent();
  const due = listDue();
  const everyone = [...first(), ...mdlSide()];
  const ids = sent ? new Set(first().map((p) => p.id)) : draftIds();
  const list = everyone.filter((p) => ids.has(p.id));
  const others = everyone.filter((p) => !ids.has(p.id));
  const problem = sent ? null : listProblem(list);
  const open = !STATE.offSeason;
  const day = fmtDay(listDay(), true);
  const note =
    message ||
    (sent
      ? L('Roster sudah terdaftar. Pemain boleh naik dan turun antara MPL dan MDL kapan saja. Bursa transfer tutup sampai musim berakhir.', 'Your roster is registered. Players may move between MPL and MDL at any time. The market is closed until the season ends.')
      : due
        ? L('Batas pendaftaran hari ini. Musim baru bisa dilanjutkan setelah roster didaftarkan.', 'Lists are due today. The season goes on once your roster is registered.')
        : L(`Batas pendaftaran ${day}. ${open ? 'Kamu boleh mendaftar lebih awal.' : 'Tombol daftar terbuka setelah bursa transfer ditutup.'}`, `Lists are due ${day}. ${open ? 'You may register early.' : 'You can register once the transfer window closes.'}`));
  const warn = Boolean(message) || due;
  message = '';
  const abroad = list.filter(foreign).length;
  return `
    <section class="rg">
      <header class="rg-head">
        <div class="rg-title">
          <h1 class="page-title">${L('Roster MPL', 'MPL roster')}</h1>
          <p class="${warn ? 'txt-warn' : 'txt-sec'}" role="status">${note}</p>
        </div>
        <div class="rg-side num">
          <span><b class="${list.length > LIST_SIZE ? 'txt-loss' : ''}">${list.length}/${LIST_SIZE}</b> <span class="txt-sec">${L('terdaftar', 'registered')}</span></span>
          <span><b class="${abroad > LIST_IMPORTS ? 'txt-loss' : ''}">${abroad}/${LIST_IMPORTS}</b> <span class="txt-sec">${L('asing', 'imports')}</span></span>
          ${
            sent
              ? moveBar()
              : `<button type="button" class="btn-sm" data-action="rg-suggest">${L('Pilihan asisten', "Assistant's choice")}</button>
                 <button type="button" class="btn-primary" data-action="rg-submit" ${problem || !open ? 'disabled' : ''}>${L(`Daftarkan ${list.length} pemain`, `Register ${list.length} players`)}</button>`
          }
        </div>
      </header>
      ${problem ? `<p class="rg-problem">${icon('alert', 14)} ${problem}</p>` : ''}
      <div class="rg-board">${ROLES.map((r) => lane(r, list, others, sent)).join('')}</div>
    </section>`;
}

function finish(r: ListResult): void {
  if (r.ok) {
    picked = [];
    void autoSaveCareer();
  } else message = r.reason ?? '';
  requestRender();
}

let bound = false;
export function initRegisterBindings(): void {
  if (bound) return;
  bound = true;
  registerActions({
    'rg-pick': (el) => {
      const id = el.dataset.playerId ?? '';
      if (listSent()) {
        // One from each side at most
        const mpl = first().some((p) => p.id === id);
        const same = mpl ? selectedMpl() : selectedMdl();
        picked = picked.filter((x) => x !== same?.id);
        if (same?.id !== id) picked.push(id);
      } else {
        const ids = draftIds();
        if (ids.has(id)) ids.delete(id);
        else if (ids.size >= LIST_SIZE) message = L(`Daftar sudah berisi ${LIST_SIZE} pemain. Keluarkan satu pemain dulu.`, `The list already has ${LIST_SIZE} players. Take one off first.`);
        else ids.add(id);
      }
      requestRender();
    },
    'rg-suggest': () => {
      draftIds();
      draft!.ids = new Set(suggestList().map((p) => p.id));
      requestRender();
    },
    'rg-submit': () => {
      const ids = draftIds();
      const r = submitList([...first(), ...mdlSide()].filter((p) => ids.has(p.id)));
      if (r.ok) draft = null;
      finish(r);
    },
    'rg-move': () => {
      const up = selectedMdl();
      const out = selectedMpl();
      const r = up ? moveUp(up.id, out?.id) : out ? moveDown(out.id) : null;
      if (!r) return;
      if (r.ok && up) adjustChemistry(-1);
      finish(r);
    }
  });
}
