import type { AttrKey, Player, PlayerAttributes, Role } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroByName } from '../data/heroes';
import { ROLES } from '../data/rosters';
import { ATTR_BAD, ATTR_GOOD, PRESSURE_TEXT, TRAIT_NOTES } from '../data/text/profile';
import { ageBase, annualGrowth, environmentParts, findMentor, formFactor, gapFactor, getProfessionalism, professionalismHint, trainingShare } from './development';
import { familiarPts, signaturePts, unfamiliarPts } from './heroDraft';
import { getInstruction, instructionFit, instructionsFor, userInstructions, type InstructionDef } from './playerInstructions';
import { DURABILITY, durabilityLevel } from './fitness';
import { knownSignatures } from './oppScout';
import { PRESSURE } from './pressure';
import { futureLevel } from './playerFuture';
import { ensurePersonality } from './playerChat';
import { calcRoleOvr } from './ovr';
import { isOwnPlayer, scoutView } from './scouting';
import { effRating, offRolePenalty, ratingParts, type RatingPartId } from './team';

/**
 * What a player means for the team, on and off the map, for his profile.
 * Reads the rules from the engine files that apply them, so the profile cannot promise
 * something the match does not do. Players of other clubs are seen through the scouts.
 */

const KEYS: AttrKey[] = ['mechanics', 'macro', 'teamfight', 'heroPool', 'clutch', 'consistency'];

/** Attributes as our staff knows them. */
export function knownAttrs(p: Player): PlayerAttributes {
  return isOwnPlayer(p) && p.attrs ? p.attrs : scoutView(p).estAttrs;
}

function lanePlayers(role: Role): Player[] {
  const seen = new Set<string>();
  return [...STATE.roster.filter((p): p is Player => Boolean(p)), ...STATE.worldPlayers.filter((p) => p.tier === 'MPL')].filter(
    (p) => p.role === role && p.attrs && !seen.has(p.id) && seen.add(p.id)
  );
}

export interface LaneComparison {
  avg: PlayerAttributes;
  /** Place among the players of his lane in MPL ID by known OVR; null when he does not play there. */
  rank: number | null;
  of: number;
}

/** He against everybody in his lane in MPL ID. Null outside a career, where there is nobody to compare. */
export function laneComparison(p: Player): LaneComparison | null {
  const pool = lanePlayers(p.role);
  if (pool.length < 4) return null;
  const known = pool.map((x) => ({ id: x.id, attrs: knownAttrs(x) }));
  const avg = {} as PlayerAttributes;
  KEYS.forEach((k) => (avg[k] = known.reduce((a, x) => a + x.attrs[k], 0) / known.length));
  const mine = calcRoleOvr(knownAttrs(p), p.role);
  const inPool = known.some((x) => x.id === p.id);
  return { avg, rank: inPool ? 1 + known.filter((x) => x.id !== p.id && calcRoleOvr(x.attrs, p.role) > mine).length : null, of: known.length };
}

export interface StrengthToday {
  parts: { id: RatingPartId | 'OFF_ROLE' | 'COACH'; value: number }[];
  total: number;
}

/** From ability to the number that goes into the next match. */
export function strengthToday(p: Player, slot: number | null): StrengthToday {
  const parts: StrengthToday['parts'] = ratingParts(p);
  if (slot !== null && slot < 5) {
    const pen = offRolePenalty(p, ROLES[slot]);
    if (pen) parts.push({ id: 'OFF_ROLE', value: -pen });
    if (STATE.coach?.perkId === 'MONEYBALL' && p.rating < 86) parts.push({ id: 'COACH', value: 1.3 });
  }
  const extra = parts.filter((x) => x.id === 'OFF_ROLE' || x.id === 'COACH').reduce((a, x) => a + x.value, 0);
  return { parts, total: +(effRating(p) + extra).toFixed(1) };
}

export interface HeroUse {
  name: string;
  meta: string | null;
}

export interface DraftUse {
  signatures: HeroUse[];
  /** Favourites our staff have not seen yet. */
  unknown: number;
  /** Draft points for one of his signature heroes. */
  signaturePts: number;
  /** Draft points for any other hero of his lane; negative when his pool is too small. */
  otherPts: number;
}

export function draftUse(p: Player): DraftUse {
  const hpl = Math.round(knownAttrs(p).heroPool);
  return {
    unknown: knownSignatures(p).hidden,
    signatures: knownSignatures(p).heroes.map((name) => {
      const h = getHeroByName(name);
      return { name, meta: h ? getEffectiveMetaTier(h, STATE.currentPatch) : null };
    }),
    signaturePts: signaturePts(hpl),
    otherPts: +(familiarPts(hpl) - unfamiliarPts(hpl)).toFixed(1)
  };
}

export interface InstructionUse {
  def: InstructionDef;
  fit: number;
  best: boolean;
  active: boolean;
}

export function instructionUse(p: Player, slot: number | null): InstructionUse[] {
  const seen = { ...p, attrs: knownAttrs(p) };
  const rows = instructionsFor(p.role).map((def) => ({ def, fit: instructionFit(seen, def) }));
  const top = Math.max(...rows.map((r) => r.fit));
  const now = slot !== null && slot < 5 && ROLES[slot] === p.role ? getInstruction(userInstructions()[slot]?.id) : null;
  return rows.map((r) => ({ ...r, best: r.fit === top, active: now?.id === r.def.id })).sort((a, b) => b.fit - a.fit);
}

export interface GrowthFactor {
  id: 'AGE' | 'GAP' | 'ATTITUDE' | 'FACILITIES' | 'COACHING' | 'MENTOR' | 'MINUTES' | 'FORM';
  /** Share compared with a neutral player; null where the exact value stays hidden. */
  effect: number | null;
  mood: 'good' | 'bad' | 'even';
  note: string;
}

export interface GrowthReport {
  /** OVR he is on course to add in one season of normal training. */
  perSeason: number;
  factors: GrowthFactor[];
  /** From 25 on parts of his game fade each season. */
  ageing: string | null;
}

export function growthReport(p: Player): GrowthReport {
  const squad = STATE.roster.filter((x): x is Player => Boolean(x));
  const slot = STATE.roster.findIndex((x) => x?.id === p.id);
  const minutes = trainingShare(slot >= 0 && slot < 5);
  const age = p.age ?? 20;
  const ovr = calcRoleOvr(p.attrs!, p.role);
  const gap = Math.max(0, (p.potential ?? ovr) - ovr);
  const env = environmentParts(p, squad);
  const mentor = findMentor(p, squad);
  const attitude = professionalismHint(p);
  const mood = (v: number): GrowthFactor['mood'] => (v > 0.004 ? 'good' : v < -0.004 ? 'bad' : 'even');
  const share = (id: GrowthFactor['id'], effect: number, note: string): GrowthFactor => ({ id, effect, mood: mood(effect), note });
  const factors: GrowthFactor[] = [
    {
      id: 'AGE',
      effect: null,
      mood: ageBase(age) >= 1.8 ? 'good' : ageBase(age) >= 0.9 ? 'even' : 'bad',
      note:
        ageBase(age) >= 3
          ? L(`${age} tahun, masa tumbuh tercepat`, `${age}, his fastest years`)
          : ageBase(age) >= 1.8
            ? L(`${age} tahun, masih cepat tumbuh`, `${age}, still growing fast`)
            : ageBase(age) >= 0.9
              ? L(`${age} tahun, mulai melambat`, `${age}, slowing down`)
              : L(`${age} tahun, hampir berhenti tumbuh`, `${age}, close to done growing`)
    },
    share('GAP', gapFactor(gap) - 1, gap < 0.5 ? L('Sudah di batas potensinya', 'At his ceiling') : L(`${gap.toFixed(0)} poin menuju potensi`, `${gap.toFixed(0)} points to his ceiling`)),
    { id: 'ATTITUDE', effect: null, mood: attitudeMood(p), note: attitude.charAt(0).toUpperCase() + attitude.slice(1) },
    share('MINUTES', minutes - 1, minutes === 1 ? L('Pemain inti', 'First five') : L('Cadangan belajar lebih lambat', 'Reserves learn more slowly')),
    share('FACILITIES', env.facilities, ''),
    share('COACHING', env.coaching, ''),
    share('FORM', formFactor(p) - 1, (p.seasonRatings?.length ?? 0) < 3 ? L('Dihitung setelah 3 game', 'Counts after 3 games') : '')
  ];
  if (age <= 20) factors.push(share('MENTOR', env.mentor, mentor ? mentor.baseName : L('Belum ada senior yang membimbing', 'No senior to guide him')));
  return {
    perSeason: Math.min(gap, annualGrowth(p, squad, minutes)),
    factors,
    ageing:
      age >= 26
        ? L('Mechanics dan Teamfight turun 2 sampai 4 poin tiap akhir musim, dan dia bisa memutuskan pensiun.', 'Mechanics and Teamfight drop 2 to 4 points after every season, and he may retire.')
        : age >= 24
          ? L('Mechanics turun 1 sampai 2 poin tiap akhir musim, sedangkan Macro dan Clutch masih bisa naik.', 'Mechanics drops 1 to 2 points after every season, while Macro and Clutch can still rise.')
          : null
  };
}

function attitudeMood(p: Player): GrowthFactor['mood'] {
  const prof = getProfessionalism(p);
  return prof >= 13 ? 'good' : prof >= 9 ? 'even' : 'bad';
}

/** Stamina a game costs in a live match of normal length. */
export const GAME_STAMINA = 11;

/** Games he can play in a row before the risk of burnout begins. */
export function gamesBeforeBurnout(p: Player): number {
  return Math.max(0, Math.floor(((p.stamina ?? 92) - DURABILITY[durabilityLevel(p)].limit - 1) / GAME_STAMINA));
}

export interface PressureUse {
  behind: number;
  big: number;
  /** Teammate who takes half of the weight off him. */
  leader: string | null;
}

/** What pressure does to him, in points, with the five he plays with now. */
export function pressureUse(p: Player, slot: number | null): PressureUse {
  const e = PRESSURE[ensurePersonality(p)];
  const leader = slot !== null && slot < 5 ? STATE.roster.slice(0, 5).find((x) => x && x.id !== p.id && ensurePersonality(x) === 'LEADER') : null;
  const eased = (v: number): number => (v < 0 && leader ? v / 2 : v);
  return { behind: eased(e.behind), big: eased(e.big), leader: leader && (e.behind < 0 || e.big < 0) ? leader.baseName : null };
}

export interface Finding {
  good: boolean;
  /** MATCH: shows on the map. CLUB: shows between matches. */
  area: 'MATCH' | 'CLUB';
  text: string;
  weight: number;
}

const ending = (seasons: number): [string, string] =>
  seasons <= 0 ? ['Kontraknya sudah habis', 'His contract has run out'] : ['Kontraknya tinggal satu musim', 'One season left on his contract'];

/** The assistant's short verdict: what he brings and what to watch, most telling first. */
/** `character` false: without the notes on his personality, for a page that lists them itself. */
export function assess(p: Player, slot: number | null, character = true): { good: Finding[]; bad: Finding[] } {
  const out: Finding[] = [];
  const add = (good: boolean, area: Finding['area'], weight: number, id: string, en: string): void => void out.push({ good, area, weight, text: L(id, en) });
  const own = isOwnPlayer(p);
  const view = scoutView(p);
  const attrs = knownAttrs(p);
  const cmp = laneComparison(p);
  KEYS.forEach((k) => {
    const d = attrs[k] - (cmp?.avg[k] ?? 80);
    if (d >= 3.5) add(true, 'MATCH', d, ...ATTR_GOOD[k]);
    else if (d <= -3.5) add(false, 'MATCH', -d, ...ATTR_BAD[k]);
  });
  const hot = draftUse(p).signatures.filter((h) => h.meta === 'S');
  if (hot.length) add(true, 'MATCH', 5, `Hero andalannya sedang kuat di patch ini: ${hot.map((h) => h.name).join(', ')}`, `His signature heroes are strong this patch: ${hot.map((h) => h.name).join(', ')}`);

  const age = p.age ?? 20;
  const gap = own ? (p.potential ?? 0) - calcRoleOvr(attrs, p.role) : view.pa.est - view.ovr.est;
  if (age <= 21 && gap >= 5) add(true, 'CLUB', 6, 'Masih muda dan jauh dari batas potensinya', 'Young and a long way from his ceiling');
  if (age >= 24) add(false, 'CLUB', age >= 26 ? 9 : 5, 'Refleksnya mulai turun tiap akhir musim', 'His reflexes fade after every season');

  if (own || view.showsPersonality) {
    if (character) TRAIT_NOTES[ensurePersonality(p)].forEach((n, i) => add(n.good, 'CLUB', 4 - i, n.id, n.en));
    const pr = PRESSURE[ensurePersonality(p)];
    if (pr.behind >= 2) add(true, 'MATCH', 5, ...PRESSURE_TEXT.behindGood);
    else if (pr.behind <= -2) add(false, 'MATCH', 6, ...PRESSURE_TEXT.behindBad);
    if (pr.big >= 2) add(true, 'MATCH', 5, ...PRESSURE_TEXT.bigGood);
    else if (pr.big <= -2) add(false, 'MATCH', 6, ...PRESSURE_TEXT.bigBad);
    if (durabilityLevel(p) === 'FRAGILE') add(false, 'CLUB', 7, 'Tubuhnya rapuh dan cepat terkena burnout', 'Fragile and quick to burn out');
    else if (durabilityLevel(p) === 'TOUGH') add(true, 'CLUB', 5, 'Tubuhnya tangguh dan jarang terkena burnout', 'Tough and rarely burns out');
    if ((p.loyalty ?? 6) >= 9) add(true, 'CLUB', 5, 'Loyal, sehingga meminta gaji lebih rendah saat perpanjangan', 'Loyal, so he asks for less when renewing');
    if ((p.ambition ?? 6) >= 9) add(false, 'CLUB', 5, 'Sangat ambisius dan mudah tergoda klub yang lebih kuat', 'Very ambitious and easily tempted by stronger clubs');
  }
  if (own && slot !== null) {
    if (p.settling) add(false, 'MATCH', 9, 'Masih beradaptasi dengan tim barunya', 'Still settling in at his new club');
    if ((p.burnoutDays ?? 0) > 0) add(false, 'MATCH', 20, `Sedang burnout, pulih dalam ${p.burnoutDays} hari`, `Burnt out, back in ${p.burnoutDays} days`);
    else if ((p.stamina ?? 92) < 55) add(false, 'MATCH', 12, 'Kelelahan dan butuh istirahat', 'Tired and in need of rest');
    if ((p.morale ?? 74) >= 85) add(true, 'MATCH', 7, 'Moralnya sedang sangat tinggi', 'Morale is very high');
    else if ((p.morale ?? 74) < 50) add(false, 'MATCH', 11, 'Moralnya rendah dan menurunkan kekuatannya', 'Low morale is holding him back');
    if (slot < 5 && offRolePenalty(p, ROLES[slot])) add(false, 'MATCH', 15, `Dipasang di ${ROLES[slot]}, bukan di posisinya`, `Playing ${ROLES[slot]}, not his own lane`);
    if (futureLevel(p) !== 'CALM') add(false, 'CLUB', 14, 'Sedang tidak tenang soal masa depannya', 'Unsettled about his future');
    if (p.contract && !p.contract.isLoan && p.contract.seasonsLeft <= 1) add(false, 'CLUB', 8, ...ending(p.contract.seasonsLeft));
  }
  const pick = (good: boolean): Finding[] => {
    const all = out.filter((x) => x.good === good).sort((a, b) => b.weight - a.weight);
    // Both sides of him belong in the summary
    const top = all.slice(0, 5);
    const other = all.find((x) => x.area !== top[0]?.area);
    if (top.length === 5 && other && !top.includes(other)) top[4] = other;
    return top;
  };
  return { good: pick(true), bad: pick(false) };
}
