import type { StaffNote, Team } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { TOPIC_INFO } from '../data/chatLines';
import { optLabel } from '../data/tactics';
import { counterOption } from '../engine/gameplanAdvice';
import { opponentReport, type OppReport, type Sure } from '../engine/oppReport';
import { setOppTarget } from '../engine/playerInstructions';
import { staffRoleLabel } from '../engine/staff';
import { followNote, noteStale, staffNotes } from '../engine/staffNotes';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';

/** What the staff write under their letters: the analyst's report on an opponent and the proposals of the weekly meeting. */

export const sureText = (s: Sure): string => (s === 'HIGH' ? L('yakin', 'sure') : s === 'FAIR' ? L('cukup yakin', 'fairly sure') : L('ragu', 'unsure'));
const sureTone = (s: Sure): string => (s === 'HIGH' ? 'txt-win' : s === 'FAIR' ? 'txt-sec' : 'txt-warn');
const PHASE: Record<string, [string, string]> = { early: ['Fase awal', 'Early'], mid: ['Fase tengah', 'Mid'], late: ['Fase akhir', 'Late'], turtle: ['Turtle', 'Turtle'], lord: ['Lord', 'Lord'] };

const reader = (r: OppReport): string => (r.analyst ? L(`Perkiraan ${r.analyst}`, `What ${r.analyst} expects`) : L('Perkiraanmu sendiri', 'Your own guess'));
export const guessLine = (opp: Team, sure: Sure, what: string): string => {
  const who = opponentReport(opp)?.analyst;
  return who ? L(`${who} ${sureText(sure)} mereka memilih ${what}.`, `${who} is ${sureText(sure)} that they go for ${what}.`) : L(`Menurut rekaman, mereka mungkin memilih ${what}.`, `From the recordings, they may go for ${what}.`);
};

/** Right reads so far, so the manager learns how far to trust him. */
export function analystRecord(): string {
  const a = STATE.analystLog;
  return a && a.total && a.season === (STATE.seasonNum || 18) ? L(`Musim ini ${a.right} dari ${a.total} perkiraannya tepat.`, `${a.right} of ${a.total} reads were right this season.`) : L('Belum ada perkiraan yang bisa dinilai musim ini.', 'No reads to judge him by yet this season.');
}

export function renderOppReport(oppId: string): string {
  const opp = STATE.teams.find((x) => x.id === oppId);
  if (!opp) return '';
  const r = opponentReport(opp);
  if (!r) return `<section class="sb-card sn-card"><p class="sf-story">${L('Tanpa analis, tidak ada yang membaca rencana mereka. Posisi itu bisa diisi di halaman Staf.', 'Without an analyst nobody reads their plan. Fill the post on the Staff page.')}</p><div class="sf-row"><button type="button" class="btn-sm" data-action="sf-search" data-role="ANALYST">${L('Cari analis', 'Find an analyst')}</button></div></section>`;
  const planned = r.guesses.filter((g) => g.cat === 'early' || g.cat === 'mid' || g.cat === 'late').every((g) => counterOption(g.cat as 'early', g.id) === null || counterOption(g.cat as 'early', g.id) === STATE.plan[g.cat]);
  const pressed = r.key && STATE.oppTarget === r.key.role;
  return `
    <section class="sb-card sn-card" aria-label="${L('Laporan lawan', 'Opponent report')}">
      <div class="sb-who"><h2>${reader(r)} <span class="${sureTone(r.sure)}">${sureText(r.sure)}</span></h2><p>${r.analyst ? analystRecord() : L('Kamu membaca rekamannya sendiri. Seorang analis akan lebih sering benar.', 'You read the recordings yourself. An analyst would be right more often.')}</p></div>
      <dl class="sn-reads">
        ${r.guesses
          .map((g) => {
            const to = g.cat === 'early' || g.cat === 'mid' || g.cat === 'late' ? counterOption(g.cat, g.id) : null;
            return `<div><dt>${L(...PHASE[g.cat])}</dt><dd><b>${stripEmoji(optLabel(g.cat, g.id))}</b>${to ? `<small>${L('dilawan dengan', 'answer with')} ${stripEmoji(optLabel(g.cat, to))}</small>` : ''}</dd></div>`;
          })
          .join('')}
        ${r.key ? `<div><dt>${L('Pemain kunci', 'Key player')}</dt><dd><b>${r.key.name}</b><small>${r.key.role}</small></dd></div>` : ''}
      </dl>
      <div class="sf-row">
        <button type="button" class="btn-primary" data-action="sn-plan" data-opp="${oppId}" ${planned ? 'disabled' : ''}>${planned ? icon('check', 13) : ''}${planned ? L('Rencana sudah sesuai', 'Plan is set') : L('Pakai rencana tandingan', 'Use the counter plan')}</button>
        ${r.key ? `<button type="button" class="btn-sm" data-action="sn-press" data-lane="${r.key.role}" aria-pressed="${Boolean(pressed)}" ${pressed ? 'disabled' : ''}>${pressed ? icon('check', 13) : ''}${L(`Tekan ${r.key.name}`, `Press ${r.key.name}`)}</button>` : ''}
      </div>
    </section>`;
}

/** The report in one line, for the dashboard. */
export function reportLine(opp: Team): string {
  const r = opponentReport(opp);
  const vod = L('Sesi bedah rekaman di Kalender membuatnya lebih tepat.', 'Video sessions in the Calendar make it more accurate.');
  if (!r) return `${L('Belum ada analis yang membaca rencana mereka.', 'There is no analyst to read their plan.')} ${vod}`;
  return `<span class="txt-bold">${reader(r)}</span> (<span class="${sureTone(r.sure)}">${sureText(r.sure)}</span>): ${r.guesses.map((g) => `${L(...PHASE[g.cat]).toLowerCase()} <span class="txt-bold">${stripEmoji(optLabel(g.cat, g.id))}</span>`).join(', ')}. ${vod}`;
}

const TONE: Record<string, [string, string]> = { CALM: ['tenang', 'calm'], FIRM: ['tegas', 'firm'], HARSH: ['keras', 'harsh'] };

function noteText(n: StaffNote): [string, string] {
  if (n.kind === 'PROMOTE')
    return [
      n.outName ? L(`Naikkan ${n.name}, turunkan ${n.outName}`, `Move ${n.name} up, send ${n.outName} down`) : L(`Naikkan ${n.name} dari tim MDL`, `Move ${n.name} up from the MDL team`),
      `${n.rivalName ? L(`Menurutnya ${n.name} sudah lebih baik daripada ${n.rivalName}.`, `In his view ${n.name} is already better than ${n.rivalName}.`) : L('Lane itu belum punya pelapis di tim MPL.', 'That lane has no cover in the MPL team.')}${n.form ? ` ${L(`Rata-rata penilaiannya di MDL ${n.form.toFixed(1)}.`, `He averages ${n.form.toFixed(1)} in the MDL.`)}` : ''}`
    ];
  if (n.kind === 'REST') return [L(`Beri ${n.name} latihan pemulihan`, `Put ${n.name} on recovery work`), `${n.frail ? L('Tubuhnya lebih rentan daripada pemain lain. ', 'His body breaks down sooner than others. ') : ''}${L('Latihan individunya diganti pemulihan. Staminanya pulih lebih cepat, perkembangannya sedikit melambat.', 'His individual work becomes recovery: stamina returns faster, growth slows a little.')}`];
  if (n.kind === 'FIT') return [L(`${n.name} bisa kembali berlatih penuh`, `${n.name} can train fully again`), L('Staminanya sudah pulih. Latihan pemulihan hanya memperlambat perkembangannya.', 'His stamina is back. Recovery work only slows his growth now.')];
  return [L(`Ajak ${n.name} bicara`, `Talk to ${n.name}`), L(`Morale-nya rendah. Saran: ${TOPIC_INFO[n.topic!].id.toLowerCase()}, dengan nada ${TONE[n.tone!][0]}. Psikolog ikut menyiapkannya, jadi keahliannya ikut menentukan hasilnya.`, `His morale is low. Suggested: ${TOPIC_INFO[n.topic!].en.toLowerCase()}, in a ${TONE[n.tone!][1]} tone. The psychologist prepares it, so his skill counts for the result.`)];
}

export function renderStaffNotes(id: string): string {
  const notes = staffNotes(id);
  if (!notes) return `<p class="deal-status">${L('Usulan ini sudah lewat.', 'These proposals are out of date.')}</p>`;
  const role = (n: StaffNote): string => staffRoleLabel(n.kind === 'PROMOTE' ? 'ASSISTANT' : n.kind === 'TALK' ? 'PSYCH' : 'PHYSIO').toLowerCase();
  return `
    <section class="sb-card sn-card" aria-label="${L('Usulan staf', 'Staff proposals')}">
      <ul class="sn-list">
        ${notes.items
          .map((n, i) => {
            const [title, why] = noteText(n);
            const stale = noteStale(n);
            const button = n.done
              ? `<span class="txt-win">${icon('check', 13)} ${L('Dilakukan', 'Done')}</span>`
              : stale
                ? `<span class="txt-sec">${L('Sudah tidak berlaku', 'No longer applies')}</span>`
                : n.kind === 'TALK'
                  ? `<button type="button" class="btn-sm" data-action="chat-open-player" data-player-id="${n.playerId}" data-topic="${n.topic}" data-tone="${n.tone}">${L('Buka obrolan', 'Open the talk')}</button>`
                  : `<button type="button" class="btn-sm" data-action="sn-follow" data-notes="${id}" data-index="${i}">${L('Setuju', 'Agree')}</button>`;
            return `<li><div><b>${title}</b><p>${why}</p><small>${n.by}, ${role(n)}</small></div>${button}</li>`;
          })
          .join('')}
      </ul>
    </section>`;
}

let ready = false;
export function initStaffNotesBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'sn-follow': (el) => {
      const r = followNote(el.dataset.notes ?? '', Number(el.dataset.index));
      if (!r.ok && r.reason) alert(r.reason);
      if (r.ok) void autoSaveCareer();
      requestRender();
    },
    'sn-plan': (el) => {
      const opp = STATE.teams.find((x) => x.id === el.dataset.opp);
      const r = opp && opponentReport(opp);
      r?.guesses.forEach((g) => {
        const to = g.cat === 'early' || g.cat === 'mid' || g.cat === 'late' ? counterOption(g.cat, g.id) : null;
        if (to) STATE.plan[g.cat] = to;
      });
      void autoSaveCareer();
      requestRender();
    },
    'sn-press': (el) => {
      setOppTarget(el.dataset.lane as Parameters<typeof setOppTarget>[0]);
      void autoSaveCareer();
      requestRender();
    }
  });
}
