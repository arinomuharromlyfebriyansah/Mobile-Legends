import type { Role } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { getNextUserMatch } from '../engine/calendar';
import {
  getInstruction,
  instructionDesc,
  instructionFit,
  instructionName,
  instructionsFor,
  setOppTarget,
  setPlayerInstruction,
  teamInstructions,
  userInstructions
} from '../engine/playerInstructions';
import { getMatchStarters } from '../engine/playerPerformance';
import { estOvr } from '../engine/scouting';
import { staffMatchPrepBonus } from '../engine/staff';
import { registerActions } from './events';
import { icon } from './icons';

/** Scouting/analysis needed before our staff can predict the opponent's instructions. */
const READ_THRESHOLD = 15;

let ready = false;
export function initInstructionBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'pi-set': (el) => {
      const role = el.dataset.role as Role | undefined;
      const id = el.dataset.instr;
      if (role && id) setPlayerInstruction(role, id);
      requestRender();
    },
    'pi-target': (el) => {
      const role = el.dataset.role;
      setOppTarget(role && role !== 'NONE' ? (role as Role) : null);
      requestRender();
    }
  });
}

function fitLabel(fit: number): string {
  if (fit >= 2) return `<span class="txt-win">${L('Sangat cocok', 'Great fit')}</span>`;
  if (fit >= -1) return `<span class="txt-info">${L('Cocok', 'Fits')}</span>`;
  if (fit >= -4) return `<span class="txt-warn">${L('Kurang cocok', 'Poor fit')}</span>`;
  return `<span class="txt-loss">${L('Tidak cocok', 'Misfit')}</span>`;
}

export function renderInstructionsEditor(): string {
  const resolved = userInstructions();
  const starters = STATE.roster.slice(0, 5);
  const next = getNextUserMatch();
  const readLevel = STATE.scout + staffMatchPrepBonus();
  const canRead = Boolean(next) && readLevel >= READ_THRESHOLD;
  const oppInstr = next && canRead ? teamInstructions(next.opp) : null;
  const oppStarters = next ? getMatchStarters(next.opp) : [];

  const rows = ROLES.map((role, i) => {
    const p = starters[i];
    const chosen = STATE.playerInstructions?.[role] ?? 'AUTO';
    const active = resolved[i];
    const opts = instructionsFor(role);
    const opp = oppInstr?.[i];
    const duel = opp ? (active.beats === opp.id ? `<span class="txt-win">${L('Menang duel lane', 'Wins lane duel')}</span>` : opp.beats === active.id ? `<span class="txt-loss">${L('Kalah duel lane', 'Loses lane duel')}</span>` : `<span class="txt-muted">${L('Duel seimbang', 'Even duel')}</span>`) : '';
    return `
      <div class="plan-sec">
        <div class="lbl">${role} · ${p?.baseName ?? '-'} — ${instructionName(active)}${chosen === 'AUTO' ? ` <span class="txt-muted">(AUTO)</span>` : ''} · ${fitLabel(instructionFit(p, active))}${opp ? ` · ${L('Lawan', 'Opp')}: ${instructionName(opp)} · ${duel}` : ''}</div>
        <div class="opt-group opt-group-tight">
          <button type="button" class="opt-btn mini ${chosen === 'AUTO' ? 'active' : ''}" data-action="pi-set" data-role="${role}" data-instr="AUTO" aria-pressed="${chosen === 'AUTO'}" title="${L('Staf memilih instruksi paling cocok', 'Staff picks the best-fitting instruction')}">AUTO</button>
          ${opts
            .map(
              (d) => `<button type="button" class="opt-btn mini ${chosen === d.id ? 'active' : ''}" data-action="pi-set" data-role="${role}" data-instr="${d.id}" aria-pressed="${chosen === d.id}" title="${instructionDesc(d)} — ${L('mengalahkan', 'beats')} ${instructionName(getInstruction(d.beats)!)}">${instructionName(d)}</button>`
            )
            .join('')}
        </div>
        <div class="txt-muted">${instructionDesc(active)}</div>
      </div>
    `;
  }).join('');

  // Star marker uses our scouts' estimate, never the hidden rating (fog of war)
  const est = oppStarters.map((p) => (p ? estOvr(p) : 0));
  const oppBest = est.length ? est.indexOf(Math.max(...est)) : -1;
  const targetRow = `
    <div class="plan-sec">
      <div class="lbl">${L('Instruksi Lawan: Tekan Pemain', 'Opposition Instruction: Press Player')}${next ? ` · ${next.opp.short}` : ''}</div>
      <div class="opt-group opt-group-tight">
        <button type="button" class="opt-btn mini ${!STATE.oppTarget ? 'active' : ''}" data-action="pi-target" data-role="NONE" aria-pressed="${!STATE.oppTarget}">${L('Tidak ada', 'None')}</button>
        ${ROLES.map((r, i) => {
          const op = oppStarters[i];
          const star = i === oppBest ? ` ${icon('star', 11)}` : '';
          return `<button type="button" class="opt-btn mini ${STATE.oppTarget === r ? 'active' : ''}" data-action="pi-target" data-role="${r}" aria-pressed="${STATE.oppTarget === r}">${r}${op ? ` · ${op.baseName}${star}` : ''}</button>`;
        }).join('')}
      </div>
      <div class="txt-muted">${L('Menekan pemain bintang lawan (ikon bintang) paling efektif: ia lebih sering mati dan lebih jarang mencetak kill.', 'Pressing their star player (star icon) pays most: he dies more and scores less.')}</div>
    </div>
  `;

  const readNote = next
    ? canRead
      ? L(`Analis membaca instruksi ${next.opp.short} untuk match berikutnya.`, `Analysts have read ${next.opp.short}'s instructions for the next match.`)
      : L(
          `Instruksi ${next.opp.short} belum terbaca — tambah sesi VOD & Scouting atau perkuat analis/lab analitik (level baca ${readLevel}/${READ_THRESHOLD}).`,
          `${next.opp.short}'s instructions are unknown — add VOD & Scouting sessions or improve your analyst/analytics lab (read level ${readLevel}/${READ_THRESHOLD}).`
        )
    : '';

  return `
    <p class="txt-sec">${L(
      'Setiap instruksi menggeser kekuatan antar-fase, cocok untuk profil atribut tertentu, selaras dengan stance tertentu, dan menang/kalah duel lane melawan instruksi lawan. AUTO = staf memilih yang paling cocok.',
      'Each instruction shifts power between phases, suits certain attribute profiles, fits certain stances, and wins/loses the lane duel against the opponent. AUTO = staff picks the best fit.'
    )}</p>
    ${readNote ? `<div class="match-callout callout-warn mb-10">${readNote}</div>` : ''}
    ${rows}
    ${targetRow}
  `;
}
