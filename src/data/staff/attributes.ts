import { hashSeed } from '../../core/rng';
import type { StaffAttr, StaffAttrs, StaffPost } from '../../types';

/**
 * One set of attributes, 1 to 20, for everybody who works beside the players: head coaches, assistants, analysts,
 * scouts, physios and psychologists. What sets them apart is where their strength lies: every post is judged by a
 * weighted average of the attributes it needs, so the same person is worth something else in another post.
 */

type Two = [string, string];

export const ATTR_GROUPS: { name: Two; attrs: StaffAttr[] }[] = [
  { name: ['Kepelatihan', 'Coaching'], attrs: ['tactical', 'drafting', 'mechanics', 'youth'] },
  { name: ['Pengetahuan', 'Knowledge'], attrs: ['analysis', 'data', 'judging', 'talent'] },
  { name: ['Mental', 'Mental'], attrs: ['motivation', 'people', 'discipline', 'composure'] },
  { name: ['Perawatan', 'Care'], attrs: ['mood', 'lifting', 'recovery', 'prevention'] }
];
export const ALL_ATTRS: StaffAttr[] = ATTR_GROUPS.flatMap((g) => g.attrs);

export const ATTR_NAME: Record<StaffAttr, Two> = {
  tactical: ['Taktik', 'Tactics'],
  drafting: ['Strategi draft', 'Drafting'],
  mechanics: ['Latihan mekanik', 'Mechanics'],
  youth: ['Membina muda', 'Youth work'],
  analysis: ['Membaca lawan', 'Reading rivals'],
  data: ['Mengolah data', 'Working data'],
  judging: ['Menilai pemain', 'Judging players'],
  talent: ['Mencari bakat', 'Finding talent'],
  motivation: ['Motivasi', 'Motivation'],
  people: ['Mengelola orang', 'Managing people'],
  discipline: ['Disiplin', 'Discipline'],
  composure: ['Ketenangan', 'Composure'],
  mood: ['Suasana tim', 'Team mood'],
  lifting: ['Pulihkan mental', 'Lifting spirits'],
  recovery: ['Pulihkan stamina', 'Recovery'],
  prevention: ['Cegah burnout', 'Burnout care']
};
/** One word for narrow lists. */
export const ATTR_SHORT: Partial<Record<StaffAttr, Two>> = {
  mechanics: ['Mekanik', 'Mechanics'],
  youth: ['Muda', 'Youth'],
  analysis: ['Lawan', 'Rivals'],
  data: ['Data', 'Data'],
  judging: ['Pantau', 'Judging'],
  talent: ['Cari', 'Search'],
  recovery: ['Pulih', 'Rest'],
  prevention: ['Cegah', 'Guard'],
  mood: ['Suasana', 'Mood'],
  lifting: ['Mental', 'Lifting'],
  tactical: ['Taktik', 'Tactics'],
  drafting: ['Draft', 'Draft']
};

export const POST_WEIGHTS: Record<StaffPost, Partial<Record<StaffAttr, number>>> = {
  HEAD: { tactical: 3, drafting: 3, people: 2, motivation: 2, composure: 2, discipline: 1, analysis: 1 },
  ASSISTANT: { mechanics: 3, youth: 3, people: 1, tactical: 1, motivation: 1 },
  ANALYST: { analysis: 3, data: 3, drafting: 2, judging: 1 },
  SCOUT: { judging: 3, talent: 3, data: 1 },
  PHYSIO: { recovery: 3, prevention: 3, discipline: 1 },
  PSYCH: { mood: 3, lifting: 3, people: 1, motivation: 1 }
};

/** The two attributes of a post with a direct effect on our team (engine/staff.ts). */
export const KEY_ATTRS: Record<StaffPost, [StaffAttr, StaffAttr]> = {
  HEAD: ['tactical', 'drafting'],
  ASSISTANT: ['mechanics', 'youth'],
  ANALYST: ['analysis', 'data'],
  SCOUT: ['judging', 'talent'],
  PHYSIO: ['recovery', 'prevention'],
  PSYCH: ['mood', 'lifting']
};

/** How good somebody is in a post, 1 to 20. */
export function postRating(a: StaffAttrs, post: StaffPost): number {
  let sum = 0;
  let all = 0;
  Object.entries(POST_WEIGHTS[post]).forEach(([k, w]) => {
    sum += a[k as StaffAttr] * w;
    all += w;
  });
  return Math.round(sum / all);
}

const inRange = (v: number): number => Math.max(1, Math.min(20, Math.round(v)));
const CARE: StaffAttr[] = ['recovery', 'prevention'];

/**
 * Attributes of somebody who reaches `level` in his main post. What his posts need is strong, the rest is ordinary,
 * and the care of bodies is weak unless it is his trade. The same person always gets the same numbers.
 */
export function buildAttrs(id: string, level: number, posts: StaffPost[], fixed: Partial<StaffAttrs> = {}): StaffAttrs {
  const rng = hashSeed(`STAFFATTR_${id}`);
  const out = {} as StaffAttrs;
  const need = (k: StaffAttr): number => Math.max(...posts.map((p, i) => ((POST_WEIGHTS[p][k] ?? 0) / 3) * (i ? 0.75 : 1)));
  ALL_ATTRS.forEach((k) => {
    const w = need(k);
    const spread = (rng() - 0.5) * 2;
    const plain = CARE.includes(k) ? 3 + rng() * 3 : level * 0.6 + 1 + spread * 3;
    const strong = level + spread * 2.4;
    out[k] = inRange(plain + (strong - plain) * Math.min(1, w * 1.25));
  });
  // Lift or lower what the main post needs until he reaches his level there
  const keys = (Object.keys(POST_WEIGHTS[posts[0]]) as StaffAttr[]).sort((a, b) => (POST_WEIGHTS[posts[0]][b] ?? 0) - (POST_WEIGHTS[posts[0]][a] ?? 0));
  Object.assign(out, fixed);
  const free = keys.filter((k) => fixed[k] === undefined);
  for (let i = 0; i < 40 && free.length && postRating(out, posts[0]) !== inRange(level); i++) {
    const k = free[i % free.length];
    out[k] = inRange(out[k] + (postRating(out, posts[0]) < level ? 1 : -1));
  }
  return out;
}
