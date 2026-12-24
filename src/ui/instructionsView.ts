import type { Role } from '../types';
import { requestRender } from '../core/state';
import { setOppTarget, setPlayerInstruction } from '../engine/playerInstructions';
import { registerActions } from './events';

/** Actions for player jobs and the opponent to press. The controls are drawn by tacticsView.ts. */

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
