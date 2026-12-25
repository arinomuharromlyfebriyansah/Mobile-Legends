import type { StaffBid, StaffMember } from '../types';
import { L } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { ATTR_NAME, KEY_ATTRS } from '../data/staff/attributes';
import { fmtJt } from '../engine/financeEngine';
import { buyoutFor, seasonsLeft, staffRoleLabel } from '../engine/staff';
import { answerBid, bidClubName, bidFor, bidMember, canHold, isMdlClub, staffBids, stayUntil, stayWageJt, UPSET_DAYS, UPSET_LOSS, type BidAnswer } from '../engine/staffBids';
import { registerActions } from './events';

/** The answer to a club that wants one of our staff: pay, hold or let go. The same card stands under the letter and on the staff page. */

/** Our person whose bid is open on the staff page. */
let open = '';
export const openBid = (): StaffBid | undefined => bidFor(open);
export const closeBid = (): void => {
  open = '';
};

const daysText = (b: StaffBid): string => (b.daysLeft > 0 ? L(`${b.daysLeft} hari lagi`, `${b.daysLeft} days left`) : L('hari terakhir', 'last day'));

export const bidLink = (m: StaffMember): string => {
  const b = bidFor(m.id);
  if (b) return `<button type="button" class="sf-link" data-action="sb-open" data-staff-id="${m.id}">${L(`Diminati ${bidClubName(b.orgId)}, ${daysText(b)}`, `Wanted by ${bidClubName(b.orgId)}, ${daysText(b)}`)}</button>`;
  return m.upsetDays ? `<small class="txt-loss num">${L(`Kecewa, −${UPSET_LOSS} selama ${m.upsetDays} hari`, `Unhappy, −${UPSET_LOSS} for ${m.upsetDays} days`)}</small>` : '';
};

export function renderBidCard(b: StaffBid): string {
  const m = bidMember(b);
  if (!m) return '';
  const head = b.post === 'HEAD';
  const fee = buyoutFor(m);
  const hold = canHold(m);
  const stay = stayWageJt(b);
  const choice = (answer: BidAnswer, title: string, text: string, off = false): string =>
    `<button type="button" class="opt-btn pm-choice" data-action="sb-answer" data-bid="${b.id}" data-answer="${answer}" ${off ? 'disabled' : ''}><b>${title}</b><small>${text}</small></button>`;
  const [x, y] = KEY_ATTRS[m.role].map((k) => L(...ATTR_NAME[k]).toLowerCase());
  return `
    <section class="sb-card" aria-label="${L(`Tawaran untuk ${m.name}`, `Bid for ${m.name}`)}">
      <div class="sb-who">
        <h2>${m.name}, ${staffRoleLabel(m.role).toLowerCase()} <b class="num">${m.ability}</b></h2>
        <p>${head ? L(`<b>${bidClubName(b.orgId)}</b> ingin menjadikannya pelatih kepala ${isMdlClub(b.orgId) ? 'di MDL' : 'di MPL'}.`, `<b>${bidClubName(b.orgId)}</b> want him as head coach ${isMdlClub(b.orgId) ? 'in the MDL' : 'in the MPL'}.`) : L(`<b>${bidClubName(b.orgId)}</b> menawarkan pekerjaan yang sama.`, `<b>${bidClubName(b.orgId)}</b> offer him the same job.`)} ${L('Batas jawaban:', 'Answer due:')} <span class="txt-warn">${daysText(b)}</span>.</p>
        <dl class="num"><div><dt>${L('Tawaran mereka', 'Their offer')}</dt><dd>${fmtJt(b.wageJt)}/${L('bln', 'mo')}</dd></div><div><dt>${L('Gaji di sini', 'Wage here')}</dt><dd>${fmtJt(m.wageJt)}/${L('bln', 'mo')}</dd></div><div><dt>${L('Kontrak', 'Contract')}</dt><dd>${seasonsLeft(m) ? L(`s.d. S${m.until}`, `to S${m.until}`) : L('habis', 'ended')}</dd></div></dl>
      </div>
      <div class="sb-choices">
        ${choice('RAISE', L(`Naikkan gaji ke ${fmtJt(stay)}/bln`, `Raise his wage to ${fmtJt(stay)}/mo`), L(`${head ? 'Harus di atas tawaran mereka, karena dia melepas kursi pelatih kepala. ' : ''}Dia bertahan dan kontraknya berlaku s.d. S${stayUntil(m)}.`, `${head ? 'It has to beat their offer, as he gives up a chair as head coach. ' : ''}He stays, with a contract to S${stayUntil(m)}.`))}
        ${choice('HOLD', L('Tahan dia', 'Hold him'), hold ? L(`Tanpa biaya, tetapi dia kecewa: ${x} dan ${y} turun ${UPSET_LOSS} selama ${UPSET_DAYS} hari, kontrak baru 20% lebih mahal, dan tanpa kontrak baru dia pergi.`, `Costs nothing, but he is unhappy: ${x} and ${y} drop by ${UPSET_LOSS} for ${UPSET_DAYS} days, a new contract costs 20% more, and without one he leaves.`) : L('Tidak bisa, kontraknya sudah habis.', 'Not possible, his contract is over.'), !hold)}
        ${choice('RELEASE', fee ? L(`Lepas, terima ${fmtJt(fee)}`, `Let him go for ${fmtJt(fee)}`) : L('Lepas tanpa kompensasi', 'Let him go for nothing'), L('Posisinya kosong sampai kamu merekrut pengganti.', 'The post stays empty until you hire somebody.'))}
      </div>
    </section>`;
}

const DONE: Record<BidAnswer, [string, string]> = {
  RAISE: ['Kamu menaikkan gajinya dan dia bertahan.', 'You raised his wage and he stays.'],
  HOLD: ['Kamu menahannya. Dia tetap di sini, tetapi kecewa.', 'You held him. He stays, but is unhappy.'],
  RELEASE: ['Kamu melepasnya. Posisinya bisa diisi lewat Bursa staf.', 'You let him go. Fill the post on the staff market.']
};

export function renderBidLetter(id: string): string {
  const b = staffBids().find((x) => x.id === id);
  if (b) return renderBidCard(b);
  const done = STATE.clubStaff?.bidsDone?.find((x) => x.id === id);
  return `<p class="deal-status">${done ? L(...DONE[done.answer]) : L('Tawaran ini sudah tidak berlaku.', 'This bid is no longer open.')}</p>`;
}

let ready = false;
export function initStaffBidBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'sb-open': (el) => {
      open = el.dataset.staffId ?? '';
      requestRender();
      document.querySelector('.sb-card')?.scrollIntoView({ block: 'nearest' });
    },
    'sb-close': () => {
      closeBid();
      requestRender();
    },
    'sb-answer': (el) => {
      if (answerBid(el.dataset.bid ?? '', el.dataset.answer as BidAnswer).ok) void autoSaveCareer();
      closeBid();
      requestRender();
    }
  });
}
