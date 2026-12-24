/** Our own drawing of the battlefield for the Tactics page: three lanes, the river, jungle, turrets and both pits. */

const LANES_PATH = 'M11 89 L11 17 Q11 11 17 11 L89 11 M11 89 L83 89 Q89 89 89 83 L89 11 M11 89 L89 11';
const TURRETS: [number, number][] = [[11, 36], [11, 55], [11, 73], [38, 62], [29, 71], [21, 79], [64, 89], [45, 89], [27, 89]];
/** Jungle clearings of our half; the other half is the mirror image across the river. */
const CAMPS: [number, number, number][] = [[22, 40, 4.2], [31, 47, 3], [21, 57, 3], [44, 76, 4.2], [54, 70, 3], [37, 80, 3]];

const flip = ([x, y]: number[]): [number, number] => [y, x];

export function laneMapSvg(): string {
  const turret = (side: 'u' | 'o') => (c: [number, number]): string => {
    const [x, y] = side === 'u' ? c : flip(c);
    return `<rect x="${x - 1.3}" y="${y - 1.3}" width="2.6" height="2.6" rx=".6" class="lm-turret-${side}" />`;
  };
  const camp = ([x, y, r]: [number, number, number]): string => {
    const [fx, fy] = flip([x, y]);
    return `<circle cx="${x}" cy="${y}" r="${r}" /><circle cx="${fx}" cy="${fy}" r="${r}" />`;
  };
  return `
    <svg class="lm" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect width="100" height="100" class="lm-ground" />
      <path d="M0 0 L100 100 L0 100 Z" class="lm-half-u" />
      <path d="M0 0 L100 100 L100 0 Z" class="lm-half-o" />
      <g class="lm-camp">${CAMPS.map(camp).join('')}</g>
      <path d="M15 15 L85 85" class="lm-river" />
      <path d="${LANES_PATH}" class="lm-lane" />
      <circle cx="11" cy="89" r="8" class="lm-base-u" />
      <circle cx="89" cy="11" r="8" class="lm-base-o" />
      ${TURRETS.map(turret('u')).join('')}${TURRETS.map(turret('o')).join('')}
      <g class="lm-pit"><circle cx="29" cy="29" r="4.6" /><circle cx="73" cy="73" r="4.6" /></g>
      <g class="lm-pit-name"><text x="29" y="36.6">Turtle</text><text x="73" y="80.6">Lord</text></g>
    </svg>`;
}
