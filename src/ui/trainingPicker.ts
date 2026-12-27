import type { TrainSessionId } from '../types';
import { L } from '../core/i18n';
import { TRAIN_SESSIONS } from '../data/tactics';
import { fmtDay, getDayPlan, setDayTraining } from '../engine/calendar';
import { forecast, type DayForecast, type LoadLevel } from '../engine/trainingLoad';
import { trainingEffects } from '../engine/trainingNotes';
import { statBar } from './components/primitives';
import { registerActions } from './events';
import { icon } from './icons';
import { closeModal, openModal } from './modals';

/**
 * Choosing a training session: every option with its effects, in one window.
 *
 * The colour says what a session is for, in the window and in the calendar: orange works on the
 * players, blue on the plan, violet on the next opponent, green lets them recover.
 */

type Tone = 'warn' | 'info' | 'spec' | 'win';

const LOOK: Record<TrainSessionId, { tone: Tone; icon: Parameters<typeof icon>[0] }> = {
  SCRIM: { tone: 'warn', icon: 'swords' },
  MECH: { tone: 'warn', icon: 'target' },
  HEROPOOL: { tone: 'warn', icon: 'layers' },
  EARLY: { tone: 'info', icon: 'zap' },
  MIDLATE: { tone: 'info', icon: 'map' },
  OBJECTIVE: { tone: 'info', icon: 'flame' },
  VOD: { tone: 'spec', icon: 'eye' },
  TEAMBOND: { tone: 'win', icon: 'users' },
  REST: { tone: 'win', icon: 'heartPulse' }
};

const GROUPS: { id: string; en: string; list: TrainSessionId[] }[] = [
  { id: 'Asah pemain', en: 'Work on the players', list: ['SCRIM', 'MECH', 'HEROPOOL'] },
  { id: 'Matangkan taktik', en: 'Work on the plan', list: ['EARLY', 'MIDLATE', 'OBJECTIVE'] },
  { id: 'Baca lawan dan pulihkan tim', en: 'Read the opponent and recover', list: ['VOD', 'TEAMBOND', 'REST'] }
];

const nameOf = (id: TrainSessionId): string => L(TRAIN_SESSIONS[id].idName, TRAIN_SESSIONS[id].enName);
const slotName = (slot: number): string => (slot === 0 ? L('pagi', 'morning') : L('sore', 'afternoon'));

/** One effect as up to three filled steps: green helps, red costs. The sign is there for everybody who does not see the colour. */
function effect(e: { name: string; steps: number }): string {
  const good = e.steps > 0;
  const n = Math.abs(e.steps);
  return `<span class="tp-fx ${good ? 'tp-up' : 'tp-down'}"><span>${e.name}</span><b aria-hidden="true">${good ? '+' : '−'}</b><span class="tp-pips" role="img" aria-label="${good ? L('naik', 'up') : L('turun', 'down')} ${n} ${L('dari', 'of')} 3">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span></span>`;
}

const LOAD: Record<LoadLevel, { id: string; en: string; tone: string; steps: number }> = {
  REST: { id: 'Pemulihan', en: 'Recovery', tone: 'win', steps: 0 },
  LIGHT: { id: 'Ringan', en: 'Light', tone: 'win', steps: 1 },
  MEDIUM: { id: 'Sedang', en: 'Medium', tone: 'warn', steps: 2 },
  HEAVY: { id: 'Berat', en: 'Heavy', tone: 'loss', steps: 3 }
};

const loadMeter = (f: DayForecast): string => {
  const l = LOAD[f.level];
  return `<span class="tl-load tl-${l.tone}"><b>${L(l.id, l.en)}</b><span class="tp-pips" aria-hidden="true">${[1, 2, 3].map((i) => `<i class="${i <= l.steps ? 'on' : ''}"></i>`).join('')}</span></span>`;
};

const names = (f: DayForecast): string => f.risk.map((p) => p.baseName).join(', ');

const riskLine = (f: DayForecast): string => {
  const more = f.risk.length - 1;
  return `<span class="tl-health tl-bad" title="${names(f)}">${icon('alert', 13)}<span>${L('Rawan cedera', 'Injury risk')}: ${f.risk[0].baseName}${more ? L(` dan ${more} lainnya`, ` and ${more} more`) : ''}</span></span>`;
};

/** Below a calendar day: how hard it is, what stamina is left in the evening and whose body is at its limit. */
export function dayLoadPanel(f: DayForecast | undefined): string {
  if (!f) return '';
  const diff = f.to - f.from;
  return `
    <div class="tl">
      <div class="tl-row"><span>${L('Beban', 'Load')}</span>${loadMeter(f)}</div>
      <div class="tl-row num" title="${L('Perkiraan rata-rata lima pemain inti pada malam hari', 'Expected average of the first five in the evening')}"><span>Stamina</span><span><b>${f.match ? '± ' : ''}${f.to}%</b> <em class="${diff < 0 ? 'txt-loss' : 'txt-win'}">${diff < 0 ? '−' : '+'}${Math.abs(diff)}</em></span></div>
      ${statBar(f.to, 'auto', L('Stamina malam hari', 'Stamina in the evening'))}
      ${
        f.risk.length
          ? riskLine(f)
          : `<div class="tl-health tl-good">${icon('heartPulse', 13)}<span>${L('Kondisi aman', 'Bodies are fine')}</span></div>`
      }
    </div>`;
}

/** The session of a calendar slot, as the button that opens the window. */
export function trainingSlot(day: number, slot: 0 | 1, id: TrainSessionId): string {
  const look = LOOK[id];
  return `
    <button type="button" class="tp-slot tp-${look.tone}" data-action="tp-open" data-day="${day}" data-slot="${slot}" aria-haspopup="dialog" aria-label="${fmtDay(day)} ${slotName(slot)}: ${nameOf(id)}. ${L('Ganti latihan', 'Change the session')}">
      ${icon(look.icon, 15)}<span>${nameOf(id)}</span>${icon('chevronDown', 13)}
    </button>`;
}

function openPicker(day: number, slot: 0 | 1): void {
  const plan = getDayPlan(day);
  const morning = forecast(day).get(day);
  const card = (id: TrainSessionId): string => {
    const on = plan[slot] === id;
    const look = LOOK[id];
    const f = forecast(day, { day, slot, id }).get(day);
    return `
      <button type="button" class="tp-card tp-${look.tone} ${on ? 'active' : ''}" data-action="tp-pick" data-day="${day}" data-slot="${slot}" data-sess="${id}" aria-pressed="${on}">
        <span class="tp-name">${icon(look.icon, 17)}<b>${nameOf(id)}</b>${on ? `<em>${L('Dipilih', 'Chosen')}</em>` : ''}</span>
        <small title="${L(TRAIN_SESSIONS[id].idDesc, TRAIN_SESSIONS[id].enDesc)}">${L(TRAIN_SESSIONS[id].idDesc, TRAIN_SESSIONS[id].enDesc)}</small>
        <span class="tp-effects">${trainingEffects(id).map(effect).join('')}</span>
        ${f ? `<span class="tp-after num"><span>${L('Beban', 'Load')}</span>${loadMeter(f)}<span class="tp-eve">${L('Stamina malam', 'Evening stamina')} <b>${f.to}%</b></span></span>${f.risk.length ? riskLine(f) : ''}` : ''}
      </button>`;
  };
  openModal(`
    <div class="tp">
      <div class="modal-head">
        <h2 class="modal-title" id="tpTitle">${L(`Latihan ${slotName(slot)}, ${fmtDay(day)}`, `Training, ${fmtDay(day)} ${slotName(slot)}`)}</h2>
        ${morning ? `<span class="tp-stam num">${L('Stamina tim inti pagi itu', 'Starters’ stamina that morning')} ${statBar(morning.from, 'auto', L('Stamina tim inti', 'Starters’ stamina'))} <b>${morning.from}%</b></span>` : ''}
        <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
      </div>
      ${GROUPS.map((g) => `<section><h3>${L(g.id, g.en)}</h3><div class="tp-grid">${g.list.map(card).join('')}</div></section>`).join('')}
    </div>`);
  document.querySelector<HTMLElement>('#modalContent .tp-card.active')?.focus({ preventScroll: true });
}

const slotOf = (el: HTMLElement): { day: number; slot: 0 | 1 } => ({ day: Number(el.dataset.day), slot: el.dataset.slot === '1' ? 1 : 0 });

export function initTrainingPicker(): void {
  registerActions({
    'tp-open': (el) => {
      const { day, slot } = slotOf(el);
      openPicker(day, slot);
    },
    'tp-pick': (el) => {
      const { day, slot } = slotOf(el);
      const id = el.dataset.sess as TrainSessionId;
      closeModal();
      if (TRAIN_SESSIONS[id]) setDayTraining(day, slot, id);
      document.querySelector<HTMLElement>(`.tp-slot[data-day="${day}"][data-slot="${slot}"]`)?.focus({ preventScroll: true });
    }
  });
}
