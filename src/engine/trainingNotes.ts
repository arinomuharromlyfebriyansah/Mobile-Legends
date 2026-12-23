import type { Player, TrainSessionId } from '../types';
import { getSeasonCalendar } from './seasonCalendar';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { TRAIN_SESSIONS } from '../data/tactics';
import { TRAINING_NOTES } from '../data/text/training';
import { getDerbyInfo } from './boardEngine';
import { getNextUserMatch } from './calendar';
import { trainingChemDelta } from './lockerRoom';
import { fillSlots, lines, missingSlots, pickText, type Facts, type Slots } from './narrative';
import { currentRuns } from './pressRoom';

const HARD: TrainSessionId[] = ['SCRIM', 'MECH', 'EARLY', 'MIDLATE', 'OBJECTIVE'];

/** The assistant's one-line note about a finished training day. Call after the sessions are applied. */
export function trainingNote(day: number, am: TrainSessionId, pm: TrainSessionId): string {
  const squad = STATE.roster.filter((p): p is Player => p !== null);
  if (!squad.length) return '';
  const by = (f: (p: Player) => number): Player[] => [...squad].sort((a, b) => f(b) - f(a));
  // Alternate between the two sessions; a rest slot only leads when the whole day was free
  const work = [am, pm].filter((s) => s !== 'REST');
  const sess = work.length ? work[day % work.length] : 'REST';
  const next = getNextUserMatch(day + 1);
  const away = next ? next.day - day : 99;
  const runs = currentRuns();
  const recent = (p: Player): number => (p.formHistory ?? []).slice(-3).reduce((a, b) => a + b, 0) / Math.max(1, (p.formHistory ?? []).slice(-3).length);
  const young = squad.find((p) => (p.age ?? 20) <= 18);
  const focus = squad.find((p) => p.indivFocus && !['NONE', 'RECOVERY', 'MENTAL'].includes(p.indivFocus));
  const sore = STATE.roster.slice(5).find((p) => p && (p.unhappy || (p.benchedStreak ?? 0) >= 2));
  const starters = squad.slice(0, 5);
  const avgStam = starters.reduce((a, p) => a + (p.stamina ?? 92), 0) / starters.length;

  const facts: Facts = {
    sess,
    restDay: sess === 'REST',
    hardDay: HARD.includes(am) && HARD.includes(pm),
    teamTired: avgStam < 62,
    winStreak: runs.wins,
    lossStreak: runs.losses,
    formLow: starters.some((p) => (p.formHistory?.length ?? 0) > 0 && recent(p) < 6.3),
    hasNext: Boolean(next) && away <= 7,
    nextSoon: away <= 3,
    nextTomorrow: away === 1,
    bigNext: Boolean(next) && away <= 7 && Boolean(getDerbyInfo(STATE.config.franchiseId, next!.opp.id)),
    camp: day < getSeasonCalendar(STATE.seasonNum || 18).regularStart,
    hasYoung: Boolean(young),
    hasFocus: Boolean(focus),
    benchSore: Boolean(sore)
  };
  const slots: Slots = {
    pemain: squad[(day * 7 + STATE.seasonNum) % squad.length].baseName,
    lelah: by((p) => -(p.stamina ?? 92))[0].baseName,
    tajam: by((p) => p.sharpness ?? 62)[0].baseName,
    muda: young?.baseName ?? '',
    fokus: focus?.baseName ?? '',
    cadangan: sore?.baseName ?? '',
    lawan: next?.opp.short ?? ''
  };
  const pool = lines('tr', TRAINING_NOTES).filter((c) => !missingSlots(c.item, slots).length);
  const line = pickText(pool, facts, 'training');
  return line ? fillSlots(line.item, slots) : '';
}

function level(n: number, strong: number, medium: number): string {
  const size = Math.abs(n) >= strong ? 3 : Math.abs(n) >= medium ? 2 : 1;
  return (n > 0 ? '+' : '−').repeat(size);
}

/** What a session changes, strongest effects as three signs. Derived from the session data. */
export function trainingEffects(id: TrainSessionId): string[] {
  const s = TRAIN_SESSIONS[id];
  const out: string[] = [];
  const add = (name: string, n: number, strong: number, medium: number): void => {
    if (n) out.push(`${name} ${level(n, strong, medium)}`);
  };
  add(L('Ketajaman', 'Sharpness'), s.sharp, 9, 4);
  add(L('Perkembangan', 'Development'), s.ovr >= 0.03 ? s.ovr : 0, 0.1, 0.04);
  const fam = Object.values(s.fam);
  if (fam.length === 4) add(L('Pemahaman taktik', 'Tactical familiarity'), fam[0], 7, 4);
  else {
    add(L('Fase awal', 'Early game'), s.fam.early ?? 0, 7, 4);
    add(L('Fase tengah', 'Mid game'), s.fam.mid ?? 0, 7, 4);
    add(L('Fase akhir', 'Late game'), s.fam.late ?? 0, 7, 4);
    add(L('Objektif', 'Objectives'), s.fam.obj ?? 0, 7, 4);
  }
  add('Scouting', s.scout, 15, 8);
  add('Morale', s.mor, 9, 4);
  add('Chemistry', trainingChemDelta(id), 3, 2);
  add('Stamina', s.stam, 12, 7);
  return out;
}
