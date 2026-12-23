import type { IntlSpec, IntlState, PlayoffSpec, PlayoffsState } from '../types';
import { STATE } from '../core/state';
import { getSeasonCalendar } from './seasonCalendar';

/** Bracket rules and which knockout round belongs to which day. No side effects. */

export function getPlayoffSpecs(po: PlayoffsState): PlayoffSpec[] {
  const s = po.seeds;
  if (po.round === 1) return [{ key: 'p1', a: s[2], b: s[5], bo: 5, label: 'Play-In 1' }, { key: 'p2', a: s[3], b: s[4], bo: 5, label: 'Play-In 2' }];
  if (po.round === 2 && po.p1 && po.p2) return [{ key: 'ub1', a: s[0], b: po.p2.winner, bo: 5, label: 'Upper Semi 1' }, { key: 'ub2', a: s[1], b: po.p1.winner, bo: 5, label: 'Upper Semi 2' }];
  if (po.round === 3 && po.ub1 && po.ub2) return [{ key: 'ubf', a: po.ub1.winner, b: po.ub2.winner, bo: 5, label: 'Upper Bracket Final' }, { key: 'lbs', a: po.ub1.loser, b: po.ub2.loser, bo: 5, label: 'Lower Bracket Semi' }];
  if (po.round === 4 && po.ubf && po.lbs) return [{ key: 'lbf', a: po.ubf.loser, b: po.lbs.winner, bo: 5, label: 'Lower Bracket Final' }];
  if (po.round === 5 && po.ubf && po.lbf) return [{ key: 'gf', a: po.ubf.winner, b: po.lbf.winner, bo: 7, label: 'MPL ID GRAND FINAL' }];
  return [];
}

export function getIntlSpecs(it: IntlState): IntlSpec[] {
  const f = it.field;
  if (it.round === 1) {
    return [
      { arr: 'qf', idx: 0, a: f[0], b: f[1], bo: 5, label: 'World QF 1' },
      { arr: 'qf', idx: 1, a: f[2], b: f[3], bo: 5, label: 'World QF 2' },
      { arr: 'qf', idx: 2, a: f[4], b: f[5], bo: 5, label: 'World QF 3' },
      { arr: 'qf', idx: 3, a: f[6], b: f[7], bo: 5, label: 'World QF 4' }
    ];
  }
  if (it.round === 2 && it.qf.length >= 4) {
    return [
      { arr: 'sf', idx: 0, a: it.qf[0].winner, b: it.qf[1].winner, bo: 5, label: 'World SF 1' },
      { arr: 'sf', idx: 1, a: it.qf[2].winner, b: it.qf[3].winner, bo: 5, label: 'World SF 2' }
    ];
  }
  if (it.round === 3 && it.sf.length >= 2) {
    return [{ arr: 'gf', idx: 0, a: it.sf[0].winner, b: it.sf[1].winner, bo: 7, label: 'WORLD GRAND FINAL' }];
  }
  return [];
}

export type KnockoutToday =
  | { stage: 'playoffs'; specs: PlayoffSpec[]; user: PlayoffSpec | undefined }
  | { stage: 'intl'; specs: IntlSpec[]; user: IntlSpec | undefined };

/** The day the next knockout round is played, if a bracket is running. */
export function nextKnockoutDay(): number | null {
  const cal = getSeasonCalendar(STATE.seasonNum || 18);
  if (STATE.intl) return STATE.intl.round <= 3 ? cal.intlDays[STATE.intl.round - 1] : null;
  if (STATE.playoffs) return STATE.playoffs.round <= 5 ? cal.playoffDays[STATE.playoffs.round - 1] : null;
  return null;
}

/** The round played on a day. A round whose date has passed (older saves) is due immediately. */
export function knockoutOn(day: number): KnockoutToday | null {
  const due = nextKnockoutDay();
  if (due === null || Math.max(due, STATE.calDay) !== day) return null;
  if (STATE.intl) {
    const specs = getIntlSpecs(STATE.intl);
    return { stage: 'intl', specs, user: specs.find((s) => s.a.isUser || s.b.isUser) };
  }
  const specs = getPlayoffSpecs(STATE.playoffs!);
  return { stage: 'playoffs', specs, user: specs.find((s) => s.a.isUser || s.b.isUser) };
}
