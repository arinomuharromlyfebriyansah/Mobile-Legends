import type { ChatTone, ChatTopic, PersonalityTrait, Player, StaffNote, StaffNotes, StaffRole } from '../types';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { DURABILITY, durabilityLevel } from './fitness';
import { sendLetter } from './inboxVoice';
import { slotOf, squadCount } from './lineup';
import { LIST_IMPORTS, LIST_SIZE, listSent, mdlSide, moveUp } from './mplList';
import { recall, remember } from './narrative';
import { bestApproach, canChatToday, ensurePersonality, TRAITS } from './playerChat';
import { staffOf, staffSkill } from './staff';

/**
 * The weekly staff meeting: the assistant coach on our MDL team, the physio on tired bodies and the psychologist on
 * the mood, each with at most one proposal and a button that carries it out. How good a proposal is depends on the
 * attribute behind it, and a poor adviser is wrong now and then. Whoever has nothing to say stays silent.
 */

const KEEP = 3;
const dice = (what: string): (() => number) => hashSeed(`NOTE_${STATE.seasonNum}_${Math.floor(STATE.calDay / 7)}_${what}_${STATE.seed || 'X'}`);
const foreign = (p: Player): boolean => (p.nationality ?? 'ID') !== 'ID';
const by = (role: StaffRole): string => staffOf(role)[0]?.name ?? '';
/** How often a skill of 1 to 20 sees what is really there. */
export const seesIt = (skill: number): number => clamp(0.35 + skill * 0.032, 0.35, 0.98);

/** Assistant: somebody from our MDL team who would do better than the reserve in his lane. */
function promotion(): StaffNote | null {
  if (!staffOf('ASSISTANT').length) return null;
  const blur = (20 - staffSkill('ASSISTANT', 1)) * 0.35;
  const stats = STATE.mdlLeague?.playerStats ?? [];
  const squad = STATE.roster.filter((p): p is Player => Boolean(p));
  const full = listSent() && squadCount() >= LIST_SIZE;
  const abroad = squad.filter(foreign).length;
  const list = mdlSide()
    .filter((p) => !recall('noteUp', p.id, 21))
    .map((p) => {
      const s = stats.find((x) => x.playerId === p.id && x.games >= 3);
      const form = s ? s.avgRating : null;
      const same = squad.filter((x) => x.role === p.role).sort((a, b) => b.rating - a.rating);
      const rival = same[1];
      // With a full list somebody goes down: the reserve of his lane, never a starter
      const spare = rival && slotOf(rival.id) >= 5 ? rival : squad.filter((x) => slotOf(x.id) >= 5).sort((a, b) => a.rating - b.rating)[0];
      const out = full ? spare : undefined;
      const seen = p.rating + (form === null ? 0 : clamp((form - 7) * 1.5, -2, 2)) + (dice(p.id)() - 0.5) * 2 * blur;
      const gain = rival ? seen - rival.rating : seen - 70;
      return { p, out, form, gain, rival, ok: (!full || Boolean(out)) && !(foreign(p) && abroad - (out && foreign(out) ? 1 : 0) >= LIST_IMPORTS) };
    })
    .filter((x) => x.ok && x.gain >= 1)
    .sort((a, b) => b.gain - a.gain);
  const best = list[0];
  if (!best) return null;
  remember('noteUp', best.p.id);
  return { kind: 'PROMOTE', by: by('ASSISTANT'), playerId: best.p.id, name: best.p.baseName, outId: best.out?.id, outName: best.out?.baseName, rivalName: best.rival?.baseName, form: best.form ?? undefined };
}

/** Physio: the starter whose body is closest to its limit, or one who no longer needs the rest. */
function body(leaving?: string): StaffNote | null {
  if (!staffOf('PHYSIO').length) return null;
  const sees = seesIt(staffSkill('PHYSIO', 1));
  const five = STATE.roster.slice(0, 5).filter((p): p is Player => Boolean(p));
  const tired = five
    .filter((p) => p.indivFocus !== 'RECOVERY' && !p.burnoutDays)
    .map((p) => {
      const knows = dice(`BODY_${p.id}`)() < sees;
      // Without a trained eye every body looks the same
      return { p, frail: knows && durabilityLevel(p) === 'FRAGILE', room: (p.stamina ?? 92) - (knows ? DURABILITY[durabilityLevel(p)].limit : DURABILITY.NORMAL.limit) };
    })
    .filter((x) => x.room <= 30)
    .sort((a, b) => a.room - b.room)[0];
  if (tired) return { kind: 'REST', by: by('PHYSIO'), playerId: tired.p.id, name: tired.p.baseName, frail: tired.frail || undefined };
  const fit = STATE.roster.find((p) => p && p.id !== leaving && p.indivFocus === 'RECOVERY' && (p.stamina ?? 92) >= 85);
  return fit ? { kind: 'FIT', by: by('PHYSIO'), playerId: fit.id, name: fit.baseName } : null;
}

/** Psychologist: who needs a talk, and which words would reach him. */
function mood(leaving?: string): StaffNote | null {
  if (!staffOf('PSYCH').length) return null;
  const low = STATE.roster
    .filter((p): p is Player => Boolean(p && p.id !== leaving && (p.morale ?? 74) < 62 && canChatToday(p)))
    .sort((a, b) => (a.morale ?? 74) - (b.morale ?? 74))[0];
  if (!low) return null;
  const rng = dice(`MOOD_${low.id}`);
  const real = ensurePersonality(low);
  // He may take him for somebody else, and then the advice fits that person
  const seen: PersonalityTrait = rng() < seesIt(staffSkill('PSYCH', 1)) ? real : TRAITS.filter((x) => x !== real)[Math.floor(rng() * (TRAITS.length - 1))];
  const { topic, tone }: { topic: ChatTopic; tone: ChatTone } = bestApproach(low, seen);
  return { kind: 'TALK', by: by('PSYCH'), playerId: low.id, name: low.baseName, topic, tone };
}

export const staffNotes = (id: string): StaffNotes | undefined => STATE.staffNotes?.find((x) => x.id === id);

export function holdStaffMeeting(): StaffNotes | null {
  const up = promotion();
  // Nobody is asked about somebody the assistant wants to send down
  const items = [up, body(up?.outId), mood(up?.outId)].filter((x): x is StaffNote => Boolean(x));
  if (!items.length) return null;
  const notes: StaffNotes = { id: `SM_${STATE.seasonNum}_${STATE.calDay}`, day: STATE.calDay, items };
  STATE.staffNotes = [notes, ...(STATE.staffNotes ?? [])].slice(0, KEEP);
  sendLetter('staff_meeting', {
    category: 'BOARD',
    staffNotesId: notes.id,
    facts: { up: items.some((x) => x.kind === 'PROMOTE'), tired: items.some((x) => x.kind === 'REST'), low: items.some((x) => x.kind === 'TALK') },
    titleEn: 'Weekly Staff Meeting',
    bodyEn: 'Here is what the staff propose this week. Nothing happens without your word.'
  });
  return notes;
}

/** Every Monday evening from the start of the season on, while the week is still to be planned. */
export function staffNotesTick(): void {
  if (STATE.config.gameType !== 'CAREER_S18' || STATE.screen !== 'SEASON' || STATE.offSeason || STATE.jobMarket || STATE.calDay < 7) return;
  if (STATE.calDay % 7 === 0) holdStaffMeeting();
}

const playerOf = (n: StaffNote): Player | undefined => STATE.worldPlayers.find((p) => p.id === n.playerId) ?? STATE.roster.find((p): p is Player => p?.id === n.playerId);

/** Why a proposal no longer makes sense, or null. */
export function noteStale(n: StaffNote): boolean {
  if (n.done) return false;
  const slot = slotOf(n.playerId);
  if (n.kind === 'PROMOTE') return !mdlSide().some((p) => p.id === n.playerId) || Boolean(n.outId && slotOf(n.outId) < 0);
  if (slot < 0) return true;
  if (n.kind === 'TALK') return !canChatToday(STATE.roster[slot]!);
  return n.kind === 'REST' ? STATE.roster[slot]!.indivFocus === 'RECOVERY' : STATE.roster[slot]!.indivFocus !== 'RECOVERY';
}

/** A talk held as the psychologist advised is prepared: his skill at lifting players counts, for better or worse. */
export function preparedBonus(playerId: string, topic: ChatTopic, tone: ChatTone): number {
  const notes = STATE.staffNotes?.[0];
  const n = notes?.items.find((x) => x.kind === 'TALK' && x.playerId === playerId && !x.done);
  if (!n || n.topic !== topic || n.tone !== tone || STATE.calDay - (notes!.day ?? 0) > 6) return 0;
  n.done = true;
  return (staffSkill('PSYCH', 1) - 8) * 0.35;
}

/** Carries out the proposal. A talk is only opened: the words are the manager's. */
export function followNote(notesId: string, index: number): { ok: boolean; reason?: string } {
  const n = staffNotes(notesId)?.items[index];
  const p = n && playerOf(n);
  if (!n || !p || n.done || noteStale(n)) return { ok: false };
  if (n.kind === 'PROMOTE') {
    const r = moveUp(n.playerId, n.outId);
    if (!r.ok) return r;
  } else if (n.kind === 'REST') STATE.roster[slotOf(p.id)]!.indivFocus = 'RECOVERY';
  else if (n.kind === 'FIT') STATE.roster[slotOf(p.id)]!.indivFocus = 'NONE';
  n.done = true;
  requestRender();
  return { ok: true };
}
