import type { SquadAnswer, SquadQuestion, Team, TransferRumour } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { STATE } from '../core/state';
import { blockedReason, findPlayer } from '../engine/deals';
import { exPlayersOf } from '../engine/exPlayers';
import { fmtDay } from '../engine/calendar';
import { paymentDate } from '../engine/payments';
import { denyRumour, outletRecord, rumourById } from '../engine/rumours';
import { answerBlocked, answerSquad, hasReplacement, isOpenQuestion, questionById, SQUAD_ANSWER_KINDS } from '../engine/squadQuestions';
import { registerActions } from './events';
import { icon } from './icons';

/** What a transfer stirs up: teammates' questions, rumours, last-minute offers, old players. */

// ===== TEAMMATES =====

const ANSWERS: Record<SquadAnswer, [string, string]> = {
  REINVEST: ['Uangnya untuk pemain baru', 'The money buys a new player'],
  HIS_WISH: ['Dia sendiri yang ingin pergi', 'He wanted to leave'],
  REPLACEMENT: ['Penggantinya sudah ada', 'We already have his replacement'],
  OWN_IT: ['Ini keputusanku, dan aku menanggungnya', 'It was my decision and I own it'],
  END_TALK: ['Tutup pembicaraan', 'End the discussion']
};

function answerHint(q: SquadQuestion, kind: SquadAnswer): string {
  if (kind === 'REINVEST') return L('Menjadi janji: rekrut pemain yang setara sebelum bursa ditutup.', 'Becomes a promise: sign a player of his level before the window closes.');
  if (kind === 'HIS_WISH') return q.willing ? L('Ini benar.', 'This is true.') : L('Ini tidak benar, dan mereka saling bicara.', 'This is not true, and players talk.');
  if (kind === 'REPLACEMENT') return hasReplacement(q) ? L('Ada pemain yang cukup kuat di posisinya.', 'Someone in the squad is good enough for his role.') : L('Tidak ada pemain setara di posisinya.', 'Nobody in the squad matches him in that role.');
  if (kind === 'OWN_IT') return L('Bergantung pada hubungan kalian dan kemampuanmu mengelola pemain.', 'Depends on your rapport and man-management.');
  return L('Hanya pemain profesional yang menerimanya.', 'Only professionals accept this.');
}

export function renderSquadQuestion(id: string): string {
  const q = questionById(id);
  if (!q) return '';
  if (q.answer) {
    return `
      <section class="deal-card">
        <blockquote class="deal-quote">${q.coachText}<cite>${L('Kamu', 'You')}</cite></blockquote>
        <blockquote class="deal-quote">${q.replyText}<cite>${q.askerName}</cite></blockquote>
        <ul class="inbox-chips talk-effects">${(q.effects ?? []).map((e) => `<li class="num">${e}</li>`).join('')}</ul>
      </section>`;
  }
  if (!isOpenQuestion(q)) return `<p class="deal-status">${L('Pertanyaan ini tidak pernah dijawab.', 'This question was never answered.')}</p>`;
  return `
    <section class="deal-card">
      <p class="deal-status">${L(`Seluruh skuad akan mendengar jawabanmu. Jawab paling lambat ${paymentDate(q.dueOn)}.`, `The whole squad will hear your answer. Reply by ${paymentDate(q.dueOn)}.`)}</p>
      <div class="talk-options">
        ${SQUAD_ANSWER_KINDS.map((k) => {
          const blocked = answerBlocked(q, k);
          return `<button type="button" class="talk-option" data-action="squad-answer" data-question="${q.id}" data-answer="${k}" ${blocked ? 'disabled' : ''}>
            <span class="talk-option-text"><span class="txt-bold">${L(...ANSWERS[k])}</span><span class="txt-sec">${blocked ?? answerHint(q, k)}</span></span>
          </button>`;
        }).join('')}
      </div>
    </section>`;
}

// ===== RUMOURS =====

function record(outlet: string): string {
  const r = outletRecord(outlet);
  const n = r.right + r.wrong;
  return n ? L(`${r.right} dari ${n} rumornya terbukti`, `${r.right} of ${n} came true`) : L('belum ada rekam jejak', 'no record yet');
}

function rumourTag(r: TransferRumour): string {
  if (r.status === 'TRUE') return `<span class="tag green">${L('Terbukti', 'True')}</span>`;
  if (r.status === 'FALSE') return `<span class="tag red">${L('Tidak benar', 'False')}</span>`;
  return r.status === 'DROPPED' ? `<span class="tag">${L('Batal', 'Fell through')}</span>` : `<span class="tag gold">${L('Belum pasti', 'Unconfirmed')}</span>`;
}

export function renderRumourLetter(id: string): string {
  const r = rumourById(id);
  if (!r) return '';
  const settled = r.status !== 'OPEN';
  return `
    <section class="deal-card">
      <div class="deal-head"><span>${L(r.textId, r.textEn)}</span>${rumourTag(r)}</div>
      ${
        r.denied
          ? `<p class="deal-status">${
              r.effect === 'TEMPTED'
                ? L(`Kamu membantahnya di depan media. ${r.playerName} berharap kabar itu benar, jadi morale-nya turun.`, `You denied it. ${r.playerName} had hoped it was true, so his morale dropped.`)
                : L(`Kamu membantahnya di depan media. ${r.playerName} senang mendengarnya.`, `You denied it. ${r.playerName} was glad to hear it.`)
            }</p>`
          : settled
            ? ''
            : `<div class="future-actions"><button type="button" class="btn-sm" data-action="rumour-deny" data-rumour="${r.id}">${icon('megaphone', 13)} ${L('Bantah di depan media', 'Deny it publicly')}</button></div>
               <p class="deal-hint">${L('Bantahan bisa membuat klub itu mundur. Bila pemainnya tetap kamu jual, pendukung akan kecewa.', 'A denial may put them off. If you sell him anyway, the fans will be upset.')}</p>`
      }
    </section>`;
}

/** Rumours of the open window with each outlet's record, for the media page. */
export function renderRumourList(): string {
  const rumours = STATE.offSeason?.rumours ?? [];
  if (!rumours.length) return '';
  const os = STATE.offSeason!;
  return `
    <h3 class="lbl-sm">${L('Rumor', 'Rumours')}</h3>
    <ul class="rumour-list">
      ${rumours
        .slice(0, 8)
        .map(
          (r) => `<li>
            <span class="rumour-text">${L(r.textId, r.textEn)}</span>
            ${rumourTag(r)}
            <span class="rumour-source txt-sec">${fmtDay(STATE.calDay - os.day + r.day)}, ${r.outlet}, ${record(r.outlet)}</span>
          </li>`
        )
        .join('')}
    </ul>`;
}

// ===== LAST-MINUTE OFFERS AND OLD PLAYERS =====

export function renderOfferLetter(playerId: string): string {
  const p = findPlayer(playerId);
  if (!p) return '';
  const blocked = blockedReason(p);
  return `
    <section class="deal-card">
      <div class="deal-actions nm-actions">
        <button type="button" class="btn-primary" data-action="deal-offer" data-player-id="${p.id}" ${blocked ? 'disabled' : ''}>${icon('wallet', 13)} ${L('Ajukan tawaran', 'Make an offer')}</button>
        <button type="button" class="btn-sm" data-action="deal-player" data-player-id="${p.id}">${L('Lihat profil', 'View profile')}</button>
      </div>
      ${blocked ? `<p class="deal-hint">${blocked}</p>` : ''}
    </section>`;
}

/** Shown before a match against someone we sold against his will. */
export function exPlayerNote(opp: Team): string {
  const ex = exPlayersOf(opp);
  if (!ex.length) return '';
  const names = ex.map((p) => p.baseName).join(', ');
  return `<p class="deal-warn">${icon('alert', 13)} ${L(`${names} masih kesal karena kamu jual, dan akan tampil lebih kuat.`, `${names} still resents being sold and will play above his level.`)}</p>`;
}

registerActions({
  'squad-answer': (el) => {
    answerSquad(el.dataset.question ?? '', el.dataset.answer as SquadAnswer);
    void autoSaveCareer();
  },
  'rumour-deny': (el) => {
    denyRumour(el.dataset.rumour ?? '');
    void autoSaveCareer();
  }
});
