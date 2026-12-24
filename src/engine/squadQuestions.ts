import type { Player, SquadAnswer, SquadQuestion } from '../types';
import { SQUAD_ANSWERS } from '../data/text/future';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { sendLetter } from './inboxVoice';
import { adjustChemistry } from './lockerRoom';
import { fillSlots, lines, pickText } from './narrative';
import { today } from './payments';
import { ensurePersonality, getRapport, logFutureTalk } from './playerChat';
import { promiseOf, promiseSigning, upset } from './playerFuture';
import { addMorale } from './team';
import { windowDaysLeft } from './transferEngine';

/** After a good player is sold, a teammate wants to know why. The answer reaches the whole squad. */

const ANSWER_WITHIN = 5;
export const SQUAD_ANSWER_KINDS: SquadAnswer[] = ['REINVEST', 'HIS_WISH', 'REPLACEMENT', 'OWN_IT', 'END_TALK'];

export const questions = (): SquadQuestion[] => (STATE.squadQuestions ??= []);
export const questionById = (id: string | undefined): SquadQuestion | null => questions().find((q) => q.id === id) ?? null;
const inSquad = (id: string): Player | null => STATE.roster.find((p) => p?.id === id) ?? null;

function squadMorale(delta: number, exceptId = ''): void {
  STATE.roster.forEach((p) => {
    if (p && p.id !== exceptId) p.morale = addMorale(p.morale ?? 74, delta);
  });
}

/** Was he somebody the others will miss? Call before he leaves the squad. */
export function isMainstay(p: Player): boolean {
  if (STATE.roster.findIndex((x) => x?.id === p.id) >= 5) return false;
  const others = STATE.roster.slice(0, 5).filter((x): x is Player => Boolean(x && x.id !== p.id)).map((x) => x.rating).sort((a, b) => b - a);
  const form = p.formHistory?.length ? p.formHistory.reduce((a, b) => a + b, 0) / p.formHistory.length : 0;
  return p.rating >= (others[2] ?? 0) || form >= 7.3;
}

export function teammateSold(sold: Player, clubName: string, willing: boolean): void {
  const os = STATE.offSeason;
  if (!os) return;
  os.starsSold = (os.starsSold ?? 0) + 1;
  const again = os.starsSold > 1;
  squadMorale(-3 - (willing ? 0 : 2) - (again ? 2 : 0));
  const weight: Partial<Record<string, number>> = { LEADER: 4, AMBITIOUS: 2, LOYAL: 2, SENSITIVE: 1 };
  const asker = STATE.roster
    .filter((p): p is Player => Boolean(p && !p.contract?.isLoan))
    .map((p) => ({ p, w: STATE.rng() * 4 + (weight[ensurePersonality(p)] ?? 0) + (p.rating - 75) / 6 }))
    .sort((a, b) => b.w - a.w)[0]?.p;
  if (!asker) return;
  const q: SquadQuestion = { id: `SQ_${STATE.seasonNum}_${today()}_${sold.id}`, askerId: asker.id, askerName: asker.baseName, soldId: sold.id, soldName: sold.baseName, soldRole: sold.role, soldOvr: sold.rating, clubName, willing, dueOn: today() + ANSWER_WITHIN };
  questions().unshift(q);
  STATE.squadQuestions = questions().slice(0, 12);
  sendLetter('squad_question', {
    category: 'MORALE',
    urgent: true,
    key: asker.id,
    squadQuestionId: q.id,
    complaint: 'SQUAD',
    facts: { trait: ensurePersonality(asker), second: again, forced: !willing },
    slots: { pemain: asker.baseName, rekan: sold.baseName, klub: clubName },
    titleEn: `${asker.baseName} Asks Why ${sold.baseName} Left`,
    bodyEn: `${sold.baseName} was important to the squad. Your answer will be heard by everyone.`
  });
}

/** Is there someone who can take over his role? */
export function hasReplacement(q: SquadQuestion): boolean {
  return STATE.roster.some((p) => p && (p.role === q.soldRole || p.secondaryRoles?.includes(q.soldRole)) && p.rating >= q.soldOvr - 4);
}

export function answerBlocked(q: SquadQuestion, kind: SquadAnswer): string | null {
  if (kind !== 'REINVEST') return null;
  if (!STATE.offSeason || windowDaysLeft() < 2) return L('Bursa hampir ditutup, jadi janji ini tidak bisa ditepati.', 'The window is about to close, so this could not be kept.');
  return promiseOf(q.askerId) ? L('Masih ada janji lain kepadanya.', 'Another promise to him is still open.') : null;
}

/** A question is over when it was answered, expired, or the asker left. */
export function isOpenQuestion(q: SquadQuestion): boolean {
  return !q.answer && !q.ignored && Boolean(inSquad(q.askerId));
}

export function answerSquad(id: string, kind: SquadAnswer): void {
  const q = questionById(id);
  const p = q && inSquad(q.askerId);
  if (!q || !p || !isOpenQuestion(q) || answerBlocked(q, kind)) return;
  const trait = ensurePersonality(p);
  const mm = STATE.managerProfile?.attrs.manManagement ?? 10;
  let good = true;
  let me: [number, number] = [0, 0];
  let squad = 0;
  if (kind === 'REINVEST') {
    me = [5, 3];
    squad = 3;
    promiseSigning(p, Math.max(75, q.soldOvr - 3));
  } else if (kind === 'HIS_WISH') {
    // Players talk to each other: a lie usually comes out
    good = q.willing || STATE.rng() < 0.3;
    me = good ? [4, 2] : [-6, -10];
    squad = good ? 3 : -4;
  } else if (kind === 'REPLACEMENT') {
    good = hasReplacement(q);
    me = good ? [3, 1] : [-4, -3];
    squad = good ? 2 : -2;
  } else if (kind === 'OWN_IT') {
    good = STATE.rng() * 100 < clamp(50 + (mm - 10) * 4 + (getRapport(p) - 50) * 0.5, 15, 95);
    me = good ? [2, 5] : [-1, 1];
    squad = good ? 2 : 0;
  } else {
    good = trait === 'PROFESSIONAL';
    me = good ? [0, 0] : trait === 'LEADER' || trait === 'TEMPERAMENTAL' ? [-6, -6] : [-4, -4];
    squad = good ? 0 : -2;
    if (!good) adjustChemistry(-2);
  }
  p.morale = addMorale(p.morale ?? 74, me[0]);
  p.rapport = clamp(getRapport(p) + me[1], 0, 100);
  if (squad) squadMorale(squad, p.id);
  const slots = { nama: p.baseName, rekan: q.soldName, klub: q.clubName };
  const say = (who: 'coach' | 'yes' | 'no'): string => fillSlots(pickText(lines(`squad.${kind}.${who}`, SQUAD_ANSWERS[kind][who]), { trait }, 'future')?.item ?? '', slots);
  const f = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  q.answer = kind;
  q.good = good;
  q.coachText = say('coach');
  q.replyText = say(good ? 'yes' : 'no');
  q.effects = [me[0] && `Morale ${p.baseName} ${f(me[0])}`, me[1] && `${L('Hubungan', 'Rapport')} ${f(me[1])}`, squad && `${L('Morale skuad', 'Squad morale')} ${f(squad)}`].filter((x): x is string => Boolean(x));
  logFutureTalk(p.id, q.coachText, q.replyText, good, q.effects.join(', '));
  requestRender();
}

export function tickSquadQuestions(): void {
  questions().filter((q) => isOpenQuestion(q) && q.dueOn < today()).forEach((q) => {
    q.ignored = true;
    const p = inSquad(q.askerId)!;
    p.rapport = clamp(getRapport(p) - 5, 0, 100);
    p.morale = addMorale(p.morale ?? 74, -4);
    squadMorale(-2, p.id);
    if ((p.ambition ?? 6) >= 7) upset(p, 24, 'BIGGER_CLUB');
    sendLetter('squad_ignored', {
      category: 'MORALE',
      key: p.id,
      slots: { pemain: p.baseName, rekan: q.soldName },
      chips: [`Morale ${p.baseName} −4`, 'Morale skuad −2'],
      titleEn: `${p.baseName} Got No Answer`,
      bodyEn: `Your silence about ${q.soldName} was noticed in the dressing room.`
    });
  });
}
