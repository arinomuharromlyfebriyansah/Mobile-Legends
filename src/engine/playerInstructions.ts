import type { AttrKey, GamePhase, Player, Role, TacticalStyle, Team } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { calcRoleOvr } from './ovr';
import { getMatchStarters } from './playerPerformance';

/**
 * Per-player instructions (FM "role & duty" for MLBB lanes).
 *
 * Each lane has three instructions. An instruction:
 *  - shifts power between phases (roughly zero-sum, so it is a choice, not a buff),
 *  - rewards a player whose attributes fit it (and punishes a misfit),
 *  - is coherent with some team stances,
 *  - wins or loses the lane duel against the opponent's instruction in that lane,
 *  - changes who gets kills and who gets caught.
 * 'AUTO' = the coaching staff picks the best fit (what AI clubs always do), so a user who
 * never touches instructions plays at parity.
 */

export interface InstructionDef {
  id: string;
  role: Role;
  idName: string;
  enName: string;
  idDesc: string;
  enDesc: string;
  attrs: Partial<Record<AttrKey, number>>;
  phase: Record<GamePhase, number>;
  stances: TacticalStyle[];
  beats: string;
  killMult: number;
  deathMult: number;
}

const D = (
  id: string,
  role: Role,
  idName: string,
  enName: string,
  idDesc: string,
  enDesc: string,
  attrs: Partial<Record<AttrKey, number>>,
  phase: [number, number, number],
  stances: TacticalStyle[],
  beats: string,
  killMult = 1,
  deathMult = 1
): InstructionDef => ({ id, role, idName, enName, idDesc, enDesc, attrs, phase: { early: phase[0], mid: phase[1], late: phase[2] }, stances, beats, killMult, deathMult });

export const INSTRUCTIONS: InstructionDef[] = [
  D('EXP_SPLIT', 'EXP', 'Split Pusher', 'Split Pusher', 'Tekan sidelane sendirian, tarik perhatian lawan.', 'Pressure the sidelane alone, draw attention.', { mechanics: 0.4, macro: 0.4, consistency: 0.2 }, [0.1, 0.5, -0.4], ['SCALE', 'OBJ'], 'EXP_PEEL', 1.15, 1.2),
  D('EXP_FRONT', 'EXP', 'Frontline Engage', 'Frontline Engage', 'Buka war, serap damage di depan.', 'Start fights and soak damage up front.', { teamfight: 0.5, clutch: 0.3, consistency: 0.2 }, [-0.3, 0.2, 0.3], ['AGGRO', 'BALANCED'], 'EXP_SPLIT', 0.9, 1.25),
  D('EXP_PEEL', 'EXP', 'Peel Carry', 'Peel the Carry', 'Jaga Gold Laner & Mid di war late.', 'Protect Gold Laner & Mid in late fights.', { macro: 0.4, teamfight: 0.4, consistency: 0.2 }, [-0.3, -0.1, 0.5], ['SCALE', 'BALANCED'], 'EXP_FRONT', 0.8, 0.9),
  D('JGL_FARM', 'JGL', 'Farming Core', 'Farming Core', 'Fokus farm & item inti, kuat di late.', 'Farm core items, strong late.', { mechanics: 0.4, consistency: 0.3, heroPool: 0.3 }, [-0.4, 0, 0.5], ['SCALE'], 'JGL_GANK', 1.15, 0.9),
  D('JGL_GANK', 'JGL', 'Tempo Ganker', 'Tempo Ganker', 'Gank lane sejak awal, cari snowball.', 'Gank lanes early, chase the snowball.', { macro: 0.4, mechanics: 0.3, clutch: 0.3 }, [0.6, 0.1, -0.5], ['AGGRO', 'OBJ'], 'JGL_INVADE', 1.2, 1.1),
  D('JGL_INVADE', 'JGL', 'Counter-Jungle', 'Counter-Jungle', 'Curi buff & camp lawan, ganggu jungler.', 'Steal enemy buffs, harass their jungler.', { mechanics: 0.5, clutch: 0.3, macro: 0.2 }, [0.5, 0.1, -0.4], ['AGGRO'], 'JGL_FARM', 1.1, 1.25),
  D('MID_ROAM', 'MID', 'Roaming Mage', 'Roaming Mage', 'Rotasi cepat bantu sidelane & objektif.', 'Rotate fast to help sidelanes & objectives.', { macro: 0.6, teamfight: 0.2, consistency: 0.2 }, [0.3, 0.3, -0.4], ['OBJ', 'AGGRO'], 'MID_BURST', 1, 1.05),
  D('MID_CONTROL', 'MID', 'Wave Control', 'Wave Control', 'Kuasai wave & poke, aman sampai late.', 'Control waves & poke, safe into late.', { consistency: 0.4, macro: 0.3, heroPool: 0.3 }, [-0.2, 0, 0.4], ['SCALE', 'BALANCED'], 'MID_ROAM', 0.85, 0.85),
  D('MID_BURST', 'MID', 'Pick-off Burst', 'Pick-off Burst', 'Incar carry lawan dengan burst instan.', 'Hunt enemy carries with instant burst.', { mechanics: 0.5, clutch: 0.5 }, [0.1, 0.4, -0.3], ['AGGRO', 'OBJ'], 'MID_CONTROL', 1.25, 1.15),
  D('GOLD_SAFE', 'GOLD', 'Safe Scaling', 'Safe Scaling', 'Farm aman, jadi monster di late.', 'Farm safely, become a late-game monster.', { consistency: 0.4, mechanics: 0.3, teamfight: 0.3 }, [-0.5, 0, 0.6], ['SCALE', 'BALANCED'], 'GOLD_SIEGE', 1.05, 0.8),
  D('GOLD_AGGRO', 'GOLD', 'Lane Bully', 'Lane Bully', 'Menang lane sejak menit 1, tekan turret.', 'Win the lane from minute one, press the turret.', { mechanics: 0.6, clutch: 0.2, consistency: 0.2 }, [0.6, 0.1, -0.5], ['AGGRO'], 'GOLD_SAFE', 1.2, 1.2),
  D('GOLD_SIEGE', 'GOLD', 'Siege Carry', 'Siege Carry', 'Fokus turret & objektif setelah Turtle.', 'Focus turrets & objectives after Turtle.', { macro: 0.4, mechanics: 0.3, heroPool: 0.3 }, [0, 0.5, -0.3], ['OBJ'], 'GOLD_AGGRO', 1, 1),
  D('ROAM_ENGAGE', 'ROAM', 'Initiator', 'Initiator', 'Buka war dengan CC, kunci target.', 'Open fights with CC, lock targets.', { teamfight: 0.5, clutch: 0.3, mechanics: 0.2 }, [0.2, 0.3, -0.3], ['AGGRO', 'OBJ'], 'ROAM_VISION', 0.8, 1.3),
  D('ROAM_VISION', 'ROAM', 'Vision Control', 'Vision Control', 'Kuasai semak & rotasi, baca gerak lawan.', 'Own the bushes & rotations, read enemy moves.', { macro: 0.6, consistency: 0.4 }, [0.2, 0.2, -0.2], ['OBJ', 'BALANCED'], 'ROAM_GUARD', 0.7, 1),
  D('ROAM_GUARD', 'ROAM', 'Bodyguard', 'Bodyguard', 'Tempel Gold Laner, lindungi carry.', 'Stick to the Gold Laner, protect the carry.', { teamfight: 0.4, macro: 0.3, consistency: 0.3 }, [-0.3, -0.1, 0.4], ['SCALE', 'BALANCED'], 'ROAM_ENGAGE', 0.6, 0.9)
];

export function instructionsFor(role: Role): InstructionDef[] {
  return INSTRUCTIONS.filter((d) => d.role === role);
}

export function getInstruction(id: string | undefined | null): InstructionDef | null {
  return INSTRUCTIONS.find((d) => d.id === id) ?? null;
}

/** How well a player's attributes suit an instruction (OVR points vs his role OVR). */
export function instructionFit(p: Player | null | undefined, d: InstructionDef): number {
  if (!p?.attrs) return 0;
  let v = 0;
  let w = 0;
  (Object.entries(d.attrs) as [AttrKey, number][]).forEach(([k, wt]) => {
    v += p.attrs![k] * wt;
    w += wt;
  });
  return v / Math.max(0.01, w) - calcRoleOvr(p.attrs, p.role);
}

function autoPick(p: Player | null | undefined, role: Role, stance: TacticalStyle): InstructionDef {
  const opts = instructionsFor(role);
  let best = opts[0];
  let bestScore = -Infinity;
  opts.forEach((d) => {
    const s = instructionFit(p, d) + (d.stances.includes(stance) ? 1.5 : 0);
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  });
  return best;
}

/** Resolved instructions for a side, in lane order (ROLES). */
export function resolveInstructions(starters: (Player | null)[], stance: TacticalStyle, chosen?: Partial<Record<Role, string>>): InstructionDef[] {
  return ROLES.map((role, i) => {
    const manual = chosen?.[role];
    const d = manual && manual !== 'AUTO' ? getInstruction(manual) : null;
    return d && d.role === role ? d : autoPick(starters[i], role, stance);
  });
}

export function userInstructions(): InstructionDef[] {
  return resolveInstructions(STATE.roster.slice(0, 5), STATE.stance, STATE.playerInstructions);
}

export function teamInstructions(team: Team, stanceOverride?: TacticalStyle): InstructionDef[] {
  if (team.isUser) return userInstructions();
  return resolveInstructions(getMatchStarters(team), stanceOverride ?? team.style ?? 'BALANCED');
}

export interface InstructionProfile {
  phase: Record<GamePhase, number>;
  /** Fit + stance coherence (phase-independent). */
  base: number;
}

/** Team-level effect of a side's instructions (fit scales phase effects). */
export function instructionProfile(starters: (Player | null)[], instr: InstructionDef[], stance: TacticalStyle): InstructionProfile {
  const prof: InstructionProfile = { phase: { early: 0, mid: 0, late: 0 }, base: 0 };
  instr.forEach((d, i) => {
    const fit = instructionFit(starters[i], d);
    const mult = Math.max(0.4, Math.min(1.4, 1 + fit * 0.06));
    (['early', 'mid', 'late'] as GamePhase[]).forEach((ph) => (prof.phase[ph] += d.phase[ph] * mult));
    prof.base += fit * 0.1 + (d.stances.includes(stance) ? 0.2 : 0);
  });
  return prof;
}

/** Lane duels: +0.8 for each lane where my instruction beats theirs, −0.8 where it is beaten. */
export function laneDuelEdge(mine: InstructionDef[], theirs: InstructionDef[]): number {
  let e = 0;
  mine.forEach((d, i) => {
    const o = theirs[i];
    if (!o) return;
    if (d.beats === o.id) e += 0.8;
    else if (o.beats === d.id) e -= 0.8;
  });
  return e;
}

/** Opposition instruction: pressing the opponent's best player pays more than pressing anyone. */
export function targetEdge(oppStarters: (Player | null)[]): number {
  const role = STATE.oppTarget;
  if (!role) return 0;
  const idx = ROLES.indexOf(role);
  const ratings = oppStarters.map((p) => (p?.attrs ? calcRoleOvr(p.attrs, p.role) : p?.rating ?? 0));
  const best = ratings.indexOf(Math.max(...ratings));
  return idx === best ? 0.8 : 0.2;
}

/**
 * Edge (user/teamA perspective) from both sides' instructions for a phase, or averaged
 * over the game ('all', quick sim).
 */
export function instructionEdge(
  aStarters: (Player | null)[],
  aInstr: InstructionDef[],
  aStance: TacticalStyle,
  bStarters: (Player | null)[],
  bInstr: InstructionDef[],
  bStance: TacticalStyle,
  phase: GamePhase | 'all'
): number {
  const pa = instructionProfile(aStarters, aInstr, aStance);
  const pb = instructionProfile(bStarters, bInstr, bStance);
  const ph = (p: InstructionProfile) => (phase === 'all' ? (p.phase.early + p.phase.mid + p.phase.late) / 3 : p.phase[phase]);
  return +(ph(pa) - ph(pb) + pa.base - pb.base + laneDuelEdge(aInstr, bInstr)).toFixed(2);
}

export function setPlayerInstruction(role: Role, id: string): void {
  if (!STATE.playerInstructions) STATE.playerInstructions = {};
  STATE.playerInstructions[role] = id;
}

export function setOppTarget(role: Role | null): void {
  STATE.oppTarget = role;
}

export function instructionName(d: InstructionDef): string {
  return L(d.idName, d.enName);
}

export function instructionDesc(d: InstructionDef): string {
  return L(d.idDesc, d.enDesc);
}
