import type { TaskArea } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { isDelegated, setAllDelegated, setDelegated, TASK_AREAS } from '../engine/assistantDesk';
import { registerActions } from './events';
import { icon } from './icons';
import { openModal } from './modals';

/** Who takes care of what: the manager (holds "Lanjut" on the last day) or his assistant. */

const AREAS: Record<TaskArea, [string, string, string, string]> = {
  BIDS: ['Tawaran untuk pemainmu', 'Bids for your players', 'Asisten hanya menjual pemain yang ada di daftar jual, meminta pindah, atau kamu janjikan boleh pergi, dan hanya dengan harga yang kamu minta atau setara nilai pasar. Yang lain ditolak.', 'He only sells players who are listed, want out or were promised a move, and only at your asking price or market value. He turns the rest down.'],
  TALKS: ['Pembicaraan yang kamu mulai', 'Talks you started', 'Asisten mengakhiri pembicaraan yang belum kamu jawab. Dia tidak menaikkan tawaran.', 'He ends talks you have not answered. He never raises an offer.'],
  CONTRACTS: ['Kontrak habis dan janji kontrak', 'Expired and promised contracts', 'Asisten memperpanjang pemain inti dan cadangan bagus dua musim bila gajinya wajar. Yang lain dilepas. Staf yang diincar klub lain dipertahankan bila gajinya naik paling banyak separuh.', 'He renews starters and good reserves for two seasons at a fair wage. He lets the rest go. Staff wanted by other clubs stay if it costs at most half as much again.'],
  LOANS: ['Pinjaman yang berakhir', 'Loans that end', 'Asisten membeli pemain inti bila harganya wajar dan anggarannya cukup. Yang lain dikembalikan.', 'He buys starters at a fair price if the budget allows. He sends the rest back.'],
  SQUAD: ['Pertanyaan rekan setim', "Teammates' questions", 'Asisten menjawab dengan jujur di hari terakhir.', 'He gives an honest answer on the last day.'],
  PRESS: ['Konferensi pers', 'Press conferences', 'Asisten hadir tanpa untung dan tanpa rugi, dan undangannya tidak masuk inbox.', 'He attends with nothing gained or lost, and the invitations stay out of your inbox.'],
  COMPLAINTS: ['Keluhan pemain dan burnout', 'Complaints and burnout', 'Asisten mendengarkan dan melaporkannya, sehingga hubunganmu dengan pemain tidak turun. Masalahnya sendiri belum selesai.', 'He listens and reports, so your relationships do not suffer. The matter itself is not solved.'],
  CUP: ['Pre-Season Cup', 'Pre-Season Cup', 'Turnamen disimulasikan bila belum kamu mainkan.', 'The tournament is simulated if you have not played it.'],
  SHORT_SQUAD: ['Skuad kurang dari lima', 'Fewer than five players', 'Asisten mengambil pemain akademi atau pemain bebas sampai lengkap.', 'He signs academy players or free agents until the squad is complete.']
};

function choice(area: TaskArea): string {
  const mine = !isDelegated(area);
  const btn = (on: boolean, to: string, label: string): string => `<button type="button" aria-pressed="${on}" data-action="duty-set" data-area="${area}" data-to="${to}">${label}</button>`;
  return `<div class="duty-choice" role="group" aria-label="${L(AREAS[area][0], AREAS[area][1])}">${btn(mine, 'me', L('Aku', 'Me'))}${btn(!mine, 'assistant', L('Asisten', 'Assistant'))}</div>`;
}

export function openDelegation(): void {
  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${L('Tugas asisten', 'Assistant duties')}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="cont-text">${L('Urusan yang kamu pegang menahan tombol Lanjut di hari terakhirnya. Urusan yang dipegang asisten langsung dia selesaikan di hari itu dan dilaporkan lewat inbox.', 'Matters you keep hold the Continue button on their last day. The assistant settles his on that day and reports in the inbox.')}</p>
    <div class="duty-presets">
      <button type="button" class="btn-sm" data-action="duty-all" data-to="me">${L('Semua aku', 'All me')}</button>
      <button type="button" class="btn-sm" data-action="duty-all" data-to="assistant">${L('Semua asisten', 'All assistant')}</button>
    </div>
    <ul class="today-list">
      ${TASK_AREAS.map((a) => `<li class="today-item"><div class="today-text"><span class="txt-bold">${L(AREAS[a][0], AREAS[a][1])}</span><span class="txt-sec">${L(AREAS[a][2], AREAS[a][3])}</span></div>${choice(a)}</li>`).join('')}
    </ul>
    <p class="deal-hint">${L('Peringatan board dan cicilan yang gagal dibayar selalu sampai kepadamu.', 'Board warnings and missed payments always come to you.')}</p>
    <div class="modal-footer-actions"><button type="button" class="btn-primary" data-action="modal-close">${L('Selesai', 'Done')}</button></div>
  `);
}

/** Redraw without losing the place in the list or the focused button. */
function redraw(selector: string): void {
  const box = document.getElementById('modalContent');
  const top = box?.scrollTop ?? 0;
  openDelegation();
  if (box) box.scrollTop = top;
  document.querySelector<HTMLElement>(`#modalContent ${selector}`)?.focus({ preventScroll: true });
  void autoSaveCareer();
}

registerActions({
  'duty-set': (el) => {
    const { area, to } = el.dataset;
    setDelegated(area as TaskArea, to === 'assistant');
    redraw(`[data-area="${area}"][data-to="${to}"]`);
  },
  'duty-all': (el) => {
    setAllDelegated(el.dataset.to === 'assistant');
    redraw(`[data-action="duty-all"][data-to="${el.dataset.to}"]`);
  }
});
