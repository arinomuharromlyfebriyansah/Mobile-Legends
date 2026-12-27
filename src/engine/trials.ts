import type { Player } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { sendLetter } from './inboxVoice';
import { today } from './payments';
import { hash01, playerImpact } from './playerValue';
import { addKnowledge, fmtScoutRange, scoutView } from './scouting';
import { calcRoleOvr } from './ovr';

/**
 * Free agents do not play, so there are no numbers about them. A few days of training and scrims with us make some.
 * It costs a place, not money, and another club may be quicker.
 */

export const TRIAL_DAYS = 4;
export const TRIAL_PLACES = 3;
const GAMES = 10;

export const trialOf = (id: string): { id: string; left: number } | undefined => STATE.trials?.find((t) => t.id === id);
export const trialResult = (id: string): { rating: number; g: number; day: number } | undefined => STATE.trialData?.[id];
export const freeTrialPlaces = (): number => TRIAL_PLACES - (STATE.trials?.length ?? 0);
export const canTrial = (p: Player): boolean => p.tier === 'LFT' && !trialOf(p.id) && !trialResult(p.id) && freeTrialPlaces() > 0;

export function inviteTrial(id: string): void {
  const p = STATE.worldPlayers.find((x) => x.id === id);
  if (!p || !canTrial(p)) return;
  (STATE.trials ??= []).push({ id, left: TRIAL_DAYS });
  requestRender();
}

export function endTrial(id: string): void {
  STATE.trials = STATE.trials?.filter((t) => t.id !== id);
  requestRender();
}

/** One more day; at the end the numbers are on the table. */
export function tickTrials(): void {
  if (!STATE.trials?.length) return;
  STATE.trials = STATE.trials.filter((t) => {
    const p = STATE.worldPlayers.find((x) => x.id === t.id);
    if (!p) return false;
    if (p.tier !== 'LFT') {
      if (!STATE.roster.some((x) => x?.id === p.id))
        sendLetter('trial_lost', { category: 'SCOUT', key: p.id, slots: { pemain: p.baseName, klub: p.orgName }, scoutIds: [p.id], titleEn: `${p.baseName} broke off his trial`, bodyEn: `${p.baseName} has signed for ${p.orgName}.` });
      return false;
    }
    if (--t.left > 0) return true;
    finish(p);
    return false;
  });
}

function finish(p: Player): void {
  const ovr = p.attrs ? calcRoleOvr(p.attrs, p.role) : p.rating;
  const luck = (hash01(`TRIAL_${p.id}_${STATE.seasonNum}_${STATE.seed}`) - 0.5) * 0.36;
  const rating = +(6.75 + (ovr - 80) * 0.04 + playerImpact(p) * 0.07 + luck).toFixed(2);
  (STATE.trialData ??= {})[p.id] = { rating, g: GAMES, day: today() };
  addKnowledge(p.id, 30);
  const v = scoutView(p);
  sendLetter('trial_report', {
    category: 'SCOUT',
    key: p.id,
    facts: { good: rating >= 6.95, bad: rating < 6.55 },
    slots: { pemain: p.baseName },
    scoutIds: [p.id],
    chips: [`Rating ${rating.toFixed(2)} dari ${GAMES} game latihan`, `OVR ${fmtScoutRange(v.ovr)}`, `Potensi ${fmtScoutRange(v.pa)}`],
    titleEn: `Trial over: ${p.baseName}`,
    bodyEn: `${p.baseName} averaged ${rating.toFixed(2)} over ${GAMES} practice games. ${L('', 'His data is in the Data Hub.')}`
  });
}
