import type { FanVoice } from '../types';
import { FAN_NAMES, FAN_ON_QUOTES, FAN_VOICES, NEWS, OUTLETS } from '../data/text/news';
import { fillSlots, lines, missingSlots, pickText, pickVariant, type Facts, type Slots } from './narrative';

/** Chooses the wording of news stories and fan reactions. State changes stay in media.ts. */
export interface Story {
  title: string;
  deck: string;
  outlet: string;
}

export function writeStory(topic: string, facts: Facts, slots: Slots): Story | null {
  const pool = lines(`nw.${topic}`, NEWS[topic] ?? []).filter((c) => !missingSlots(c.item, slots).length);
  const line = pickText(pool, facts, 'news');
  if (!line) return null;
  const [title, deck] = fillSlots(line.item, slots).split(' | ');
  return { title, deck: deck ?? '', outlet: pickVariant('nw.outlet', [...OUTLETS]) };
}

function voices(id: string, raw: string[], n: number, facts: Facts, slots: Slots): FanVoice[] {
  const out: FanVoice[] = [];
  const used = new Set<string>();
  for (let i = 0; i < n; i++) {
    const pool = lines(id, raw).filter((c) => !used.has(c.id) && !missingSlots(c.item, slots).length);
    const line = pickText(pool, facts, 'fans');
    if (!line) break;
    used.add(line.id);
    out.push({ name: pickVariant('fn.name', [...FAN_NAMES]), text: fillSlots(line.item, slots) });
  }
  return out;
}

export function fanVoices(won: boolean, facts: Facts, slots: Slots): FanVoice[] {
  return voices(`fn.${won ? 'win' : 'loss'}`, FAN_VOICES[won ? 'win' : 'loss'], 3, facts, slots);
}

export function fanVoicesOnQuote(kind: string, slots: Slots): FanVoice[] {
  return voices(`fn.q.${kind}`, FAN_ON_QUOTES[kind] ?? [], 2, {}, slots);
}

/** Which story a user series deserves, most newsworthy first. */
export function resultTopic(won: boolean, derby: boolean, upset: boolean): string {
  if (derby) return won ? 'derby_win' : 'derby_loss';
  if (upset) return 'upset_win';
  return won ? 'result_win' : 'result_loss';
}
