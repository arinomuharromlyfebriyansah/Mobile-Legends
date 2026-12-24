import type { PersonalityTrait, Player } from '../types';
import { STATE } from '../core/state';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import { S18_CLUBS } from '../data/clubs';
import { sendLetter } from './inboxVoice';
import { ensurePersonality } from './playerChat';

/**
 * Settling in at a new club.
 *
 * A player who joins an MPL club plays below his level at first and grows into the team. It takes
 * longer for imports who are new to Indonesia, depends on character, and goes faster with a fellow
 * countryman, with games and with team bonding. It only happens while the team is together: not during
 * the window or the holiday before pre-season.
 * Players from the club's own academy and those who return to a club they know need no time.
 */

const HOME = { days: 42, points: 2.5 };
const ABROAD = { days: 70, points: 4.5 };
const PACE: Record<PersonalityTrait, number> = {
  PROFESSIONAL: 0.8,
  EASYGOING: 0.8,
  LEADER: 0.85,
  AMBITIOUS: 0.95,
  ARROGANT: 1.1,
  TEMPERAMENTAL: 1.15,
  LOYAL: 1.15,
  SENSITIVE: 1.3
};
/** Extra days a game or a team bonding session is worth. */
export const GAME_DAYS = 1;
export const BONDING_DAYS = 2;

const userClub = (): string => STATE.config.franchiseId;
const career = (): boolean => STATE.config.gameType === 'CAREER_S18';

export interface SettlingPlan {
  days: number;
  points: number;
  abroad: boolean;
  countryman: string | null;
}

export function settlingPlan(p: Player, clubId: string): SettlingPlan {
  const abroad = (p.nationality ?? 'ID') !== 'ID' && !p.knownClubs?.length;
  const squad = clubId === userClub() ? STATE.roster : getClubRosterFromWorld(STATE.worldPlayers, clubId);
  const mate = p.nationality && p.nationality !== 'ID' ? squad.find((x) => x && x.id !== p.id && x.nationality === p.nationality) : null;
  const base = abroad ? ABROAD : HOME;
  return { days: Math.round(base.days * PACE[ensurePersonality(p)] * (mate ? 0.75 : 1)), points: base.points, abroad, countryman: mate?.baseName ?? null };
}

/** Would he need time at this club? */
export function mustSettle(p: Player, clubId: string): boolean {
  const club = S18_CLUBS.find((c) => c.orgId === clubId);
  return Boolean(club) && !p.knownClubs?.includes(clubId) && p.settledAt !== clubId && p.settledAt !== club!.academyId;
}

/** Points he still plays below his level. */
export function settlingLoss(p: Player): number {
  const s = p.settling;
  return s ? (s.points * s.left) / s.total : 0;
}

function atHome(p: Player, clubId: string): void {
  p.settling = undefined;
  p.settledAt = clubId;
  if (S18_CLUBS.some((c) => c.orgId === clubId) && !p.knownClubs?.includes(clubId)) p.knownClubs = [...(p.knownClubs ?? []), clubId];
}

/** Looks at where he plays now and starts the clock when he is new there. */
export function noticeMove(p: Player): void {
  if (!career()) return;
  const club = p.clubId ?? p.orgId;
  if (p.tier !== 'MPL') {
    p.settling = undefined;
    p.settledAt = club;
    return;
  }
  if (p.settling?.clubId === club) return;
  if (p.settledAt === club) {
    p.settling = undefined;
    return;
  }
  if (!mustSettle(p, club)) return atHome(p, club);
  const plan = settlingPlan(p, club);
  p.settling = { clubId: club, left: plan.days, total: plan.days, points: plan.points };
}

/** Everybody belongs where he is: at the start of a career, and once for saves from before this rule. */
export function settleEverybody(): void {
  everyone().forEach((p) => {
    p.knownClubs = undefined;
    atHome(p, p.clubId ?? p.orgId);
  });
  STATE.settlingReady = true;
}

const everyone = (): Player[] => [...new Set([...STATE.roster.filter((p): p is Player => Boolean(p)), ...STATE.worldPlayers])];

export function speedUpSettling(p: Player | null | undefined, days: number): void {
  if (!p?.settling || STATE.offSeason) return;
  p.settling.left = Math.max(0, p.settling.left - days);
  if (p.settling.left > 0) return;
  atHome(p, p.settling.clubId);
  if (STATE.roster.some((x) => x?.id === p.id)) {
    sendLetter('settled_in', {
      category: 'MORALE',
      key: p.id,
      facts: { trait: ensurePersonality(p), import: (p.nationality ?? 'ID') !== 'ID' },
      slots: { pemain: p.baseName },
      chips: ['Bermain dengan kemampuan penuh'],
      titleEn: `${p.baseName} Has Settled In`,
      bodyEn: `${p.baseName} feels at home in the squad and now plays at his full level.`
    });
  }
}

export function tickSettling(): void {
  if (!career()) return;
  if (!STATE.settlingReady) return settleEverybody();
  everyone().forEach((p) => {
    noticeMove(p);
    if (STATE.calDay >= 0) speedUpSettling(p, 1);
  });
}
