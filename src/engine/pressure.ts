import type { ActiveMatchState, MatchContext, PerfSlot, PersonalityTrait, TeamPerfProfile } from '../types';
import { LEAD, say } from './commentary';

/**
 * Personality under pressure.
 *
 * Two situations: BEHIND (a game down in the series, or well behind in gold) and BIG (playoffs,
 * international matches and deciding games). Every trait plays some points above or below its
 * level then; over all eight traits each column adds up to zero, so nobody gains on average.
 * A leader among the five halves what his teammates lose. Clubs of the AI follow the same rules.
 */

export const PRESSURE: Record<PersonalityTrait, { behind: number; big: number }> = {
  LEADER: { behind: 2.5, big: 2 },
  LOYAL: { behind: 2, big: 0 },
  PROFESSIONAL: { behind: 1, big: 1.5 },
  AMBITIOUS: { behind: 1, big: 2.5 },
  EASYGOING: { behind: -1, big: 1 },
  ARROGANT: { behind: 0, big: -2.5 },
  SENSITIVE: { behind: -2.5, big: -3 },
  TEMPERAMENTAL: { behind: -3, big: -1.5 }
};

export interface PressureSituation {
  behind: boolean;
  big: boolean;
}

export function isBigGame(context: MatchContext, decider: boolean): boolean {
  return context === 'PLAYOFF' || context === 'INTL' || decider;
}

/** Points each of the five plays above or below his level. */
export function slotPressure(slots: PerfSlot[], at: PressureSituation): number[] {
  const leader = slots.findIndex((s) => s.trait === 'LEADER');
  return slots.map((s, i) => {
    if (!s.trait) return 0;
    const e = PRESSURE[s.trait];
    const v = (at.behind ? e.behind : 0) + (at.big ? e.big : 0);
    return v < 0 && leader >= 0 && leader !== i ? v / 2 : v;
  });
}

/** Team effect in power points, like form: the average of the five. */
export function pressurePower(side: TeamPerfProfile, at: PressureSituation): number {
  if (!side.slots.length || (!at.behind && !at.big)) return 0;
  return +(slotPressure(side.slots, at).reduce((a, b) => a + b, 0) / side.slots.length).toFixed(2);
}

/** How both sides stand right now in a live game. */
function liveSituations(m: ActiveMatchState): { u: PressureSituation; o: PressureSituation } {
  const need = m.winsNeeded - 1;
  const big = isBigGame(m.context, m.winsNeeded > 1 && m.uScore === need && m.oScore === need);
  const gold = m.live!.goldU - m.live!.goldO;
  return { u: { behind: m.uScore < m.oScore || gold <= -LEAD, big }, o: { behind: m.oScore < m.uScore || gold >= LEAD, big } };
}

/** Edge of the moment in power points, from the user's side. */
export function livePressureEdge(m: ActiveMatchState): number {
  const live = m.live!;
  if (!live.perfU || !live.perfO) return 0;
  const at = liveSituations(m);
  return pressurePower(live.perfU, at.u) - pressurePower(live.perfO, at.o);
}

/** Once per game and side the commentary names the player who shows it most, so the swing has a face. */
export function tellPressure(m: ActiveMatchState): void {
  const live = m.live!;
  if (!live.perfU || !live.perfO || live.sec < 60) return;
  const at = liveSituations(m);
  live.pressureTold ??= {};
  (['U', 'O'] as const).forEach((side) => {
    const now = side === 'U' ? at.u : at.o;
    if (live.pressureTold![side] || (!now.behind && !now.big)) return;
    const each = slotPressure((side === 'U' ? live.perfU! : live.perfO!).slots, now);
    const idx = each.reduce((best, v, i) => (Math.abs(v) > Math.abs(each[best]) ? i : best), 0);
    if (Math.abs(each[idx] ?? 0) < 2) return;
    live.pressureTold![side] = true;
    const up = each[idx] > 0;
    const who = (side === 'U' ? live.pStats : live.oppPStats)[idx].name;
    say(side, up ? 'pressure_up' : 'pressure_down', up ? `${who} thrives under pressure.` : `${who} looks shaken by the pressure.`, false, {
      facts: { trailing: now.behind, stage: now.big },
      slots: { nama: who },
      chips: [up ? 'Tahan tekanan' : 'Tertekan']
    });
  });
}
