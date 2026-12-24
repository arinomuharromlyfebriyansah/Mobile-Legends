import type { Player } from '../types';
import { L } from '../core/i18n';
import { ALIASES } from '../data/players/realPlayers';
import { FICTIONAL_PLAYERS, newcomerStory, type FictionalPlayer } from '../data/players/fictionalPlayers';
import { canonicalPlayer } from '../data/rosters';

/** The story behind a player: read from the data, never stored in the save. */

const invented = new Map<string, FictionalPlayer>(FICTIONAL_PLAYERS.map((f) => [canonicalPlayer(f.ign), f]));
const aliases = new Map(Object.entries(ALIASES).map(([ign, names]) => [canonicalPlayer(ign), names]));

const fictional = (p: Player): FictionalPlayer | undefined => (p.id.startsWith('ACT_') ? invented.get(p.canon) : undefined);

export const isInvented = (p: Player): boolean => Boolean(fictional(p));

/** Other names he is known by. */
export const alsoKnownAs = (p: Player): string[] => (p.id.startsWith('ACT_') ? (aliases.get(p.canon) ?? []) : []);

export interface PlayerAbout {
  city: string;
  team?: string;
  story?: string;
  effect?: string;
  habit: string;
}

/** Home, past and habits of an invented player, or null for a real one. */
export function aboutPlayer(p: Player): PlayerAbout | null {
  const f = fictional(p);
  if (f) return { city: f.city, team: f.team, story: L(...f.story), effect: L(...f.kind.effect), habit: L(...f.habit) };
  if (!p.isNewgen) return null;
  const n = newcomerStory(p.canon, p.nationality ?? 'ID');
  return { city: n.city, habit: L(...n.habit) };
}

/** His type in the language of the screen. */
export function traitText(p: Player): string {
  const f = fictional(p);
  return f ? L(...f.kind.trait) : p.trait;
}
