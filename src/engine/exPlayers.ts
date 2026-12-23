import type { Player, Team } from '../types';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';

/** Players we sold against their will play above themselves when they meet us. */

const PER_PLAYER = 1.2;

export function exPlayersOf(opp: Team): Player[] {
  if (STATE.config.gameType !== 'CAREER_S18' || opp.isUser) return [];
  return getClubRosterFromWorld(STATE.worldPlayers, opp.id)
    .slice(0, 5)
    .filter((p) => p.grudge?.clubId === STATE.config.franchiseId && (STATE.seasonNum || 18) < p.grudge.untilSeason);
}

/** Extra team power for the opponent, only against us. */
export function exPlayerEdge(opp: Team): number {
  return Math.min(2, exPlayersOf(opp).length * PER_PLAYER);
}
