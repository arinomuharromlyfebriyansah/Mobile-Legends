import type { StaffAttrs, StaffPost } from '../../types';
import { L } from '../../core/i18n';
import { ATTR_GROUPS, ATTR_NAME, POST_WEIGHTS, postRating } from '../../data/staff/attributes';

/** The attribute sheet of everybody beside the players: head coaches, assistants, analysts, scouts, physios, psychologists. */

export const attrTone = (v: number): 'win' | 'info' | 'warn' | 'loss' => (v >= 16 ? 'win' : v >= 12 ? 'info' : v >= 8 ? 'warn' : 'loss');

export const POSTS: StaffPost[] = ['HEAD', 'ASSISTANT', 'ANALYST', 'SCOUT', 'PHYSIO', 'PSYCH'];
const POST_SHORT: Record<StaffPost, [string, string]> = {
  HEAD: ['Pelatih', 'Head'],
  ASSISTANT: ['Asisten', 'Assistant'],
  ANALYST: ['Analis', 'Analyst'],
  SCOUT: ['Scout', 'Scout'],
  PHYSIO: ['Fisio', 'Physio'],
  PSYCH: ['Psikolog', 'Psych']
};

/** Country of a staff member; the source leaves it open for a few. */
export const staffFlag = (nat: string | undefined): string => (nat ? `<span class="nat-chip ${nat === 'ID' || nat === 'PH' || nat === 'MY' ? `nat-${nat}` : ''}">${nat}</span>` : '');

/** Sixteen attributes in four groups. What the post needs most stands out. */
export function attributeSheet(attrs: StaffAttrs, post: StaffPost): string {
  return `<div class="at-sheet">${ATTR_GROUPS.map(
    (g) => `
    <dl aria-label="${L(...g.name)}"><div class="at-group">${L(...g.name)}</div>${g.attrs
      .map((k) => {
        const w = POST_WEIGHTS[post][k] ?? 0;
        return `<div class="${w >= 2 ? 'at-key' : ''}"><dt>${L(...ATTR_NAME[k])}</dt><dd class="num txt-${attrTone(attrs[k])}">${attrs[k]}</dd></div>`;
      })
      .join('')}</dl>`
  ).join('')}</div>`;
}

/** What he would be worth in every post. */
export function postFits(attrs: StaffAttrs, post: StaffPost): string {
  return `<ul class="at-fits" aria-label="${L('Nilai di setiap posisi', 'Rating in every post')}">${POSTS.map((p) => {
    const v = postRating(attrs, p);
    return `<li class="${p === post ? 'is-now' : ''}"><span>${L(...POST_SHORT[p])}</span><b class="num txt-${attrTone(v)}">${v}</b></li>`;
  }).join('')}</ul>`;
}
