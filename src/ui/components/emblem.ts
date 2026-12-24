import { getPackImage } from '../../core/imagePack';
import { STATE } from '../../core/state';
import { S18_CLUBS } from '../../data/clubs';

/**
 * Original club emblems: one shield silhouette, each club told apart by a heraldic
 * division plus its club color. They are not, and must not become, copies of real logos.
 */
type Division = 'chevron' | 'saltire' | 'bend' | 'pale' | 'roundel' | 'bars' | 'lozenge' | 'pile' | 'quarterly';

const LIGHT = 'var(--ink-light)';
const DARK = 'var(--ink-dark)';

const CLUB_DIVISION: Record<string, [Division, string]> = {
  EVOS: ['chevron', LIGHT],
  RRQ: ['saltire', DARK],
  ONIC: ['bend', DARK],
  BTR: ['pale', LIGHT],
  AE: ['roundel', LIGHT],
  TLID: ['bars', LIGHT],
  GEEK: ['lozenge', LIGHT],
  DEWA: ['pile', DARK],
  NAVI: ['quarterly', DARK]
};

const SHIELD = 'M2 2H30V18C30 26 24.5 31.5 16 35C7.5 31.5 2 26 2 18Z';

const CHARGE: Record<Division, string> = {
  chevron: '<path d="M0 25L16 11L32 25V32L16 18L0 32Z"/>',
  saltire: '<path d="M0 0H7L32 31V36H25L0 5Z"/><path d="M32 0H25L0 31V36H7L32 5Z"/>',
  bend: '<path d="M0 0H5L32 27V34L0 2Z"/><path d="M14 0H21L32 11V18Z"/><path d="M0 14L20 34H13L0 21Z"/>',
  pale: '<path d="M11.5 0H20.5V36H11.5Z"/>',
  roundel: '<path d="M16 7A9.5 9.5 0 1 1 15.99 7ZM16 12A4.5 4.5 0 1 0 16.01 12Z" fill-rule="evenodd"/>',
  bars: '<path d="M0 8H32V13H0ZM0 18H32V23H0ZM0 28H32V33H0Z"/>',
  lozenge: '<path d="M16 5L26 17L16 29L6 17Z"/>',
  pile: '<path d="M4 0H28L16 27Z"/>',
  quarterly: '<path d="M0 0H16V17H0ZM16 17H32V36H16Z"/>'
};

const DIVISIONS = Object.keys(CHARGE) as Division[];
let clipSeq = 0;

/** Resolves the in-game team id ("USER" for the player's club) to a club id. */
export function resolveClubId(teamId: string): string {
  return teamId === 'USER' ? STATE.config.franchiseId || 'EVOS' : teamId;
}

export function clubColor(teamId: string): string | null {
  const id = resolveClubId(teamId);
  return S18_CLUBS.find((c) => c.orgId === id)?.color ?? STATE.teams.find((x) => x.id === id)?.color ?? null;
}

/** Decorative: always place it next to the club's name. */
export function clubEmblem(teamId: string, size = 20): string {
  const id = resolveClubId(teamId);
  const custom = getPackImage('club', id);
  if (custom) return `<img class="club-emblem club-emblem-custom" src="${custom}" width="${size}" height="${size}" alt="" decoding="sync" />`;
  const hash = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const [division, ink] = CLUB_DIVISION[id] ?? [DIVISIONS[hash % DIVISIONS.length], LIGHT];
  const clip = `emb${(clipSeq = (clipSeq + 1) % 100000)}`;
  return `
    <svg class="club-emblem" width="${size}" height="${Math.round((size * 37) / 32)}" viewBox="0 0 32 37" aria-hidden="true" focusable="false">
      <clipPath id="${clip}"><path d="${SHIELD}"/></clipPath>
      <g clip-path="url(#${clip})">
        <path d="${SHIELD}" fill="${clubColor(teamId) ?? 'var(--text-muted)'}"/>
        <g fill="${ink}">${CHARGE[division]}</g>
      </g>
      <path class="club-emblem-edge" d="${SHIELD}"/>
    </svg>
  `;
}

/** The club's shield device on its own, for a large pattern. Unknown clubs get none. */
export function clubDevice(teamId: string): string {
  const d = CLUB_DIVISION[resolveClubId(teamId)];
  return d ? `<svg class="pf-device" viewBox="0 0 32 36" aria-hidden="true" preserveAspectRatio="xMidYMid slice">${CHARGE[d[0]]}</svg>` : '';
}
