import type { ActiveMatchState, Player, TalkDef } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { PRIVATE_REACTIONS, TALK_LINES, TALK_REACTIONS, type TalkMood } from '../data/text/talks';
import { INTER_TALKS, PRE_TALKS } from '../data/tactics';
import { getDerbyInfo } from './boardEngine';
import { fillSlots, lines, pickText, type Facts, type Slots } from './narrative';
import { ensurePersonality } from './playerChat';
import { currentRuns, lastMeeting } from './pressRoom';
import { calcUserTeamStats } from './team';

/** Words for team talks: the quote on each option and how every player takes it. */

const SHORT_GAME_MINS = 12;
const LONG_GAME_MINS = 18;

const MOOD_EN: Record<TalkMood, string> = {
  FIRED: 'Fired up',
  READY: 'Focused and ready',
  LISTEN: 'Listens calmly',
  NERVOUS: 'Looks nervous',
  UNSURE: 'Looks unsure'
};

function talkFacts(m: ActiveMatchState): { facts: Facts; slots: Slots } {
  const runs = currentRuns();
  const total = calcUserTeamStats().total;
  const meeting = lastMeeting(m.opp.id);
  const last = m.games[m.games.length - 1];
  const wonLast = last ? last.winner === m.uTeam.id : false;
  const objU = (last?.uLords ?? 0) * 2 + (last?.uTurtles ?? 0);
  const objO = (last?.oLords ?? 0) * 2 + (last?.oTurtles ?? 0);
  const need = m.winsNeeded - 1;
  return {
    facts: {
      derby: Boolean(getDerbyInfo(STATE.config.franchiseId, m.opp.id)),
      regular: m.context === 'REGULAR',
      playoff: m.context === 'PLAYOFF',
      intl: m.context === 'INTL',
      underdog: total < m.opp.power - 1.5,
      favorite: total > m.opp.power + 2,
      winStreak: runs.wins,
      lossStreak: runs.losses,
      opener: m.context === 'REGULAR' && runs.wins + runs.losses === 0,
      prevWon: meeting === 'won',
      prevLost: meeting === 'lost',
      matchpoint: m.uScore === need && m.oScore < need,
      matchpointAgainst: m.oScore === need && m.uScore < need,
      decider: m.uScore === need && m.oScore === need,
      lastGameWon: Boolean(last) && wonLast,
      lastGameLost: Boolean(last) && !wonLast,
      shortGame: Boolean(last) && last.mins <= SHORT_GAME_MINS,
      longGame: Boolean(last) && last.mins >= LONG_GAME_MINS,
      objWon: Boolean(last) && objU >= objO + 2,
      objLost: Boolean(last) && objO >= objU + 2
    },
    slots: { lawan: m.opp.short, tim: STATE.config.teamName }
  };
}

/** Chooses the wording once per break, so the options do not change while the screen redraws. */
export function prepareTalkLines(m: ActiveMatchState): void {
  const { facts, slots } = talkFacts(m);
  const inter = m.uScore > m.oScore ? INTER_TALKS.LEADING : m.uScore < m.oScore ? INTER_TALKS.TRAILING : INTER_TALKS.TIED;
  const defs = m.phase === 'INTERMISSION' ? inter : PRE_TALKS;
  m.talkLines = {};
  for (const d of defs) {
    const line = pickText(lines(`tk.${d.id}`, TALK_LINES[d.id] ?? []), facts, 'talk');
    if (line) m.talkLines[d.id] = fillSlots(line.item, slots);
  }
}

export function talkQuote(m: ActiveMatchState, tk: TalkDef): string {
  return L(m.talkLines?.[tk.id] ?? tk.idQuote, tk.enQuote);
}

export function talkReaction(p: Player, mood: TalkMood): string {
  const line = pickText(lines(`re.${mood}`, TALK_REACTIONS[mood]), { trait: ensurePersonality(p) }, 'talk');
  return L(line?.item ?? '', MOOD_EN[mood]);
}

export function privateReaction(p: Player, talkId: 'ENC' | 'CHAL' | 'RELAX', bad: boolean, en: string): string {
  const key = bad ? 'CHAL_BAD' : talkId;
  const facts: Facts = { trait: ensurePersonality(p), moraleLow: (p.morale ?? 74) < 50, tired: (p.stamina ?? 92) < 55 };
  const line = pickText(lines(`pr.${key}`, PRIVATE_REACTIONS[key]), facts, 'talk');
  return L(line?.item ?? '', en);
}
