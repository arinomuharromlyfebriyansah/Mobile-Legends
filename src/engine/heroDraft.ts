import type {
  ActiveMatchState,
  CompGrade,
  CompWarning,
  DraftPickSlot,
  DraftStepDef,
  HeroArchetype,
  HeroDef,
  HeroDraftEvaluation,
  HeroDraftState,
  HeroPowerCurve,
  Player,
  Role,
  SeasonalPatch,
  TacticalStyle,
  TeamCompAnalysis
} from '../types';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { knownSignatures } from './oppScout';
import { getClubRosterFromWorld } from '../data/activeDatabase';
import {
  generateSeasonalPatch,
  getEffectiveMetaTier,
  getHeroById,
  getHeroByName,
  getHeroMetaScore,
  HEROES
} from '../data/heroes';
import { ROLES } from '../data/rosters';
import { rivalChoice, staffChoice } from './draftAdvisor';

/** Draft points for a player on one of his signature heroes. */
export const signaturePts = (heroPool: number): number => 4.5 + (heroPool >= 86 ? 0.8 : 0);
/** Draft points on any other hero of his lane. */
export const familiarPts = (heroPool: number): number => (heroPool - 74) * 0.08 + 0.5;
/** Points lost there when his hero pool is too small. */
export const unfamiliarPts = (heroPool: number): number => clamp((78 - heroPool) * 0.25, 0, 3);

/**
 * What the draft is made of. Heroes decide it: meta, counters and synergy weigh more than who holds them
 * (owner request, Dec 2026).
 */
const WEIGHT = { meta: 0.65, mastery: 0.4, counter: 0.68, counterMax: 15, synergy: 0.75, structure: 0.85, plan: 0.95 };

export function ensureSeasonalPatch(): SeasonalPatch {
  if (!STATE.currentPatch || STATE.currentPatch.seasonNum !== (STATE.seasonNum || 18)) {
    STATE.currentPatch = generateSeasonalPatch(STATE.seasonNum || 18, STATE.seed || 'S18');
  }
  return STATE.currentPatch;
}

/**
 * Authentic 10-Ban MLBB Tournament Draft Sequence (20 steps):
 * Ban Phase 1: 3 bans each (FP, SP, FP, SP, FP, SP)
 * Pick Phase 1: 3 picks each (FP, SP, SP, FP, FP, SP)
 * Ban Phase 2: 2 bans each (SP, FP, SP, FP)
 * Pick Phase 2: 2 picks each (SP, FP, FP, SP)
 */
export function buildDraftSequence(firstPickSide: 'U' | 'O'): DraftStepDef[] {
  const fp = firstPickSide;
  const sp: 'U' | 'O' = fp === 'U' ? 'O' : 'U';
  const raw: { phase: 1 | 2; action: 'BAN' | 'PICK'; side: 'U' | 'O' }[] = [
    { phase: 1, action: 'BAN', side: fp },
    { phase: 1, action: 'BAN', side: sp },
    { phase: 1, action: 'BAN', side: fp },
    { phase: 1, action: 'BAN', side: sp },
    { phase: 1, action: 'BAN', side: fp },
    { phase: 1, action: 'BAN', side: sp },
    { phase: 1, action: 'PICK', side: fp },
    { phase: 1, action: 'PICK', side: sp },
    { phase: 1, action: 'PICK', side: sp },
    { phase: 1, action: 'PICK', side: fp },
    { phase: 1, action: 'PICK', side: fp },
    { phase: 1, action: 'PICK', side: sp },
    { phase: 2, action: 'BAN', side: sp },
    { phase: 2, action: 'BAN', side: fp },
    { phase: 2, action: 'BAN', side: sp },
    { phase: 2, action: 'BAN', side: fp },
    { phase: 2, action: 'PICK', side: sp },
    { phase: 2, action: 'PICK', side: fp },
    { phase: 2, action: 'PICK', side: fp },
    { phase: 2, action: 'PICK', side: sp }
  ];
  return raw.map((item, idx) => ({ step: idx + 1, ...item }));
}

export interface DraftPlayerInfo {
  name: string;
  role: Role;
  heroPool: number;
  sigIds: string[];
}

export function getUserDraftPlayers(): DraftPlayerInfo[] {
  return ROLES.map((role, idx) => {
    const p = STATE.roster[idx];
    const sigIds = (p?.signatureHeroes || [])
      .map((nm) => getHeroByName(nm)?.id)
      .filter((id): id is string => Boolean(id));
    return {
      name: p?.baseName || `Player ${idx + 1}`,
      role,
      heroPool: p?.attrs?.heroPool ?? Math.min(92, Math.max(70, Math.round((p?.rating ?? 80) - 2))),
      sigIds
    };
  });
}

export function getOppDraftPlayers(m: ActiveMatchState): DraftPlayerInfo[] {
  if (STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0 && m.context !== 'INTL') {
    const realStarters = getClubRosterFromWorld(STATE.worldPlayers, m.opp.id).slice(0, 5);
    if (realStarters.length === 5) {
      return ROLES.map((role, idx) => {
        const p: Player = realStarters[idx];
        const sigIds = (p.signatureHeroes || [])
          .map((nm) => getHeroByName(nm)?.id)
          .filter((id): id is string => Boolean(id));
        return {
          name: p.baseName,
          role,
          heroPool: p.attrs?.heroPool ?? 80,
          sigIds
        };
      });
    }
  }
  const rng = hashSeed(`OPP_SIG_${m.opp.id}_${m.opp.name}`);
  return ROLES.map((role, idx) => {
    const rawLabel = m.opp.rosterNames?.[idx];
    const name = rawLabel ? rawLabel.split(':')[1] || rawLabel : `${m.opp.short} ${role}`;
    const roleHeroes = HEROES.filter((h) => h.primaryRoles.includes(role) || h.flexRoles.includes(role));
    const sigIds: string[] = [];
    for (let k = 0; k < 3 && roleHeroes.length > 0; k++) {
      const pick = roleHeroes[Math.floor(rng() * roleHeroes.length)];
      if (pick && !sigIds.includes(pick.id)) sigIds.push(pick.id);
    }
    return {
      name,
      role,
      heroPool: Math.round(clamp(m.opp.power - 3, 72, 92)),
      sigIds
    };
  });
}

export function getUsedHeroIds(draft: HeroDraftState): Set<string> {
  const s = new Set<string>();
  draft.userBans.forEach((id) => s.add(id));
  draft.oppBans.forEach((id) => s.add(id));
  draft.userPicks.forEach((p) => s.add(p.heroId));
  draft.oppPicks.forEach((p) => s.add(p.heroId));
  return s;
}

export function getCurrentDraftStep(draft: HeroDraftState): DraftStepDef | null {
  const seq = buildDraftSequence(draft.firstPickSide);
  if (draft.stepIdx < 0 || draft.stepIdx >= seq.length) return null;
  return seq[draft.stepIdx];
}

export function getOpenRoles(picks: DraftPickSlot[]): Role[] {
  const taken = new Set(picks.map((p) => p.role));
  return ROLES.filter((r) => !taken.has(r));
}

export function assignBestRoleForHero(
  hero: HeroDef,
  existingPicks: DraftPickSlot[],
  players: DraftPlayerInfo[]
): { role: Role; playerName: string; isSig: boolean } {
  const open = getOpenRoles(existingPicks);
  if (!open.length) {
    return { role: hero.primaryRoles[0] || 'EXP', playerName: players[0]?.name || 'Player', isSig: false };
  }
  // 1. Prefer open primary/flex role where player has signature mastery
  for (const r of open) {
    const pl = players.find((x) => x.role === r);
    if (pl && pl.sigIds.includes(hero.id) && (hero.primaryRoles.includes(r) || hero.flexRoles.includes(r))) {
      return { role: r, playerName: pl.name, isSig: true };
    }
  }
  // 2. Prefer primary role
  for (const r of hero.primaryRoles) {
    if (open.includes(r)) {
      const pl = players.find((x) => x.role === r);
      return { role: r, playerName: pl?.name || r, isSig: Boolean(pl?.sigIds.includes(hero.id)) };
    }
  }
  // 3. Prefer flex role
  for (const r of hero.flexRoles) {
    if (open.includes(r)) {
      const pl = players.find((x) => x.role === r);
      return { role: r, playerName: pl?.name || r, isSig: Boolean(pl?.sigIds.includes(hero.id)) };
    }
  }
  // 4. Fallback: out-of-role assignment (will incur hard -10.0 Out-of-Role penalty!)
  const fallbackRole = open[0];
  const pl = players.find((x) => x.role === fallbackRole);
  return { role: fallbackRole, playerName: pl?.name || fallbackRole, isSig: Boolean(pl?.sigIds.includes(hero.id)) };
}

function styleToArchetype(style: TacticalStyle): HeroArchetype | null {
  if (style === 'AGGRO') return 'AGGRO';
  if (style === 'OBJ') return 'OBJ';
  if (style === 'SCALE') return 'SCALE';
  return null;
}

/**
 * Evaluates whether heroA hard-counters heroB (+3.5 to +5.0 swing per authentic MLBB matchup).
 */
const pairs = new Map<string, { swing: number; reason: string | null }>();
export function calcPairCounterSwing(heroA: HeroDef, heroB: HeroDef): { swing: number; reason: string | null } {
  const key = `${heroA.id}|${heroB.id}`;
  let hit = pairs.get(key);
  if (!hit) pairs.set(key, (hit = pairCounterSwing(heroA, heroB)));
  return hit;
}

function pairCounterSwing(heroA: HeroDef, heroB: HeroDef): { swing: number; reason: string | null } {
  const directHard = heroB.hardCounters.includes(heroA.id) || heroA.counters.includes(heroB.id);
  const tagMatches = heroA.strongAgainstTags.filter((tag) => heroB.tags.includes(tag));
  if (directHard) {
    const bonus = tagMatches.length > 0 ? 4.6 : 3.8;
    return { swing: bonus, reason: `${heroA.name} counters ${heroB.name}` };
  }
  if (tagMatches.length >= 2) {
    return { swing: 2.2, reason: `${heroA.name} exploits ${heroB.name}` };
  }
  return { swing: 0, reason: null };
}

export function dominantArchetype(picks: DraftPickSlot[]): { arch: HeroArchetype; count: number } {
  const counts: Record<HeroArchetype, number> = { AGGRO: 0, OBJ: 0, SCALE: 0, PICKOFF: 0, SUSTAIN: 0 };
  picks.forEach((p) => {
    const h = getHeroById(p.heroId);
    if (!h) return;
    counts[h.archetype] = (counts[h.archetype] || 0) + 2;
    h.archetypes.forEach((a) => {
      counts[a] = (counts[a] || 0) + 1;
    });
  });
  const sorted = (Object.entries(counts) as [HeroArchetype, number][]).sort((a, b) => b[1] - a[1]);
  return { arch: sorted[0][0], count: sorted[0][1] };
}

/**
 * Rule 05 Live Tactical Composition Analyzer:
 * Computes structural grades (S-F), hard penalties, power curves, damage mix, CC, wave clear,
 * and Draft-to-Strategy alignment in real time (works from 1 pick up to full 5-man comp).
 */
export function analyzeTeamComposition(
  picks: DraftPickSlot[],
  players: DraftPlayerInfo[],
  stance: TacticalStyle,
  focusRole: Role
): TeamCompAnalysis {
  const heroes = picks.map((pk) => ({ pk, h: getHeroById(pk.heroId) })).filter((x): x is { pk: DraftPickSlot; h: HeroDef } => Boolean(x.h));
  const n = heroes.length;
  if (n === 0) {
    return {
      grade: 'C',
      compScore: 50,
      physicalCount: 0,
      magicCount: 0,
      trueHybridCount: 0,
      frontlineCount: 0,
      totalCC: 0,
      avgWaveClear: 0,
      avgPushPower: 0,
      powerCurve: { early: 75, mid: 80, late: 75 },
      dominantArchetype: 'OBJ',
      structuralPenalty: 0,
      strategyAlignmentDelta: 0,
      strategyAlignmentLabelId: 'Menunggu pilihan hero',
      strategyAlignmentLabelEn: 'Waiting for hero picks...',
      warnings: [],
      strengths: [],
      outOfRoleCount: 0,
      unfamiliarCount: 0
    };
  }

  let physicalCount = 0;
  let magicCount = 0;
  let trueHybridCount = 0;
  let frontlineCount = 0;
  let totalCC = 0;
  let sumWave = 0;
  let sumPush = 0;
  let sumEarly = 0;
  let sumMid = 0;
  let sumLate = 0;
  let outOfRoleCount = 0;
  let unfamiliarCount = 0;
  let structuralPenalty = 0;

  const warnings: CompWarning[] = [];
  const strengths: string[] = [];

  heroes.forEach(({ pk, h }) => {
    if (h.damageType === 'PHYSICAL') physicalCount++;
    else if (h.damageType === 'MAGIC') magicCount++;
    else trueHybridCount++;

    if (h.isFrontline) frontlineCount++;
    totalCC += h.ccScore;
    sumWave += h.waveClear;
    sumPush += h.pushPower;
    sumEarly += h.powerCurve.early;
    sumMid += h.powerCurve.mid;
    sumLate += h.powerCurve.late;

    const isPrimary = h.primaryRoles.includes(pk.role);
    const isFlex = h.flexRoles.includes(pk.role);
    const pl = players.find((x) => x.role === pk.role);
    const isSig = Boolean(pl?.sigIds.includes(h.id));

    if (!isPrimary && !isFlex) {
      outOfRoleCount++;
      structuralPenalty -= 10.0;
      warnings.push({
        severity: 'CRITICAL',
        code: 'OUT_OF_ROLE',
        penalty: -10.0,
        textId: `${h.name} dimainkan di luar perannya, di ${pk.role} (-10.0)`,
        textEn: `Out-of-Role: ${h.name} forced into ${pk.role} (-10.0)`
      });
    } else if (!isSig) {
      const hpl = pl?.heroPool ?? 80;
      const pen = -unfamiliarPts(hpl);
      if (pen < 0) {
        unfamiliarCount++;
        structuralPenalty += pen;
      }
      if (pen <= -0.5) {
        warnings.push({
          severity: 'WARN',
          code: 'UNFAMILIAR',
          penalty: +pen.toFixed(1),
          textId: `${pl?.name ?? pk.role} belum terbiasa memakai ${h.name} (${pen.toFixed(1)})`,
          textEn: `Unfamiliar Hero: ${pl?.name ?? pk.role} low mastery on ${h.name} (${pen.toFixed(1)})`
        });
      }
    }
  });

  const avgWaveClear = +(sumWave / n).toFixed(1);
  const avgPushPower = +(sumPush / n).toFixed(1);
  const powerCurve: HeroPowerCurve = {
    early: Math.round(sumEarly / n),
    mid: Math.round(sumMid / n),
    late: Math.round(sumLate / n)
  };
  const dom = dominantArchetype(picks).arch;

  // Enforce structural checks once 4+ picks are locked (or warn early at 3+ picks)
  if (n >= 4) {
    if (magicCount === 0 && trueHybridCount === 0) {
      structuralPenalty -= 8.5;
      warnings.push({
        severity: 'CRITICAL',
        code: 'ALL_PHYSICAL',
        penalty: -8.5,
        textId: 'Semua damage fisik. Lawan cukup menumpuk Antique Cuirass dan Dominance Ice (-8.5)',
        textEn: 'All-Physical Comp! Enemy stacks Antique Cuirass & Dominance Ice (-8.5)'
      });
    } else if (physicalCount === 0 && trueHybridCount === 0) {
      structuralPenalty -= 7.5;
      warnings.push({
        severity: 'CRITICAL',
        code: 'ALL_MAGIC',
        penalty: -7.5,
        textId: 'Semua damage magic. Lawan mudah menahannya dengan Radiant Armor dan Athena (-7.5)',
        textEn: 'All-Magic Comp! Enemy hard-counters with Radiant Armor & Athena Shield (-7.5)'
      });
    } else {
      strengths.push(L('Komposisi Damage Seimbang (Physical + Magic)', 'Balanced Physical & Magic Damage Split'));
    }

    if (frontlineCount === 0) {
      structuralPenalty -= 9.0;
      warnings.push({
        severity: 'CRITICAL',
        code: 'ZERO_FRONTLINE',
        penalty: -9.0,
        textId: 'Tidak ada frontline. Tim mudah tumbang di sungai dan di sekitar Lord (-9.0)',
        textEn: 'Zero Frontline! Squad gets deleted in River & Lord fights (-9.0)'
      });
    } else if (frontlineCount >= 2) {
      strengths.push(L(`Frontline Tebal (${frontlineCount} Tank/Bruiser)`, `Sturdy Frontline (${frontlineCount} Tanks/Bruisers)`));
    }

    if (totalCC < 9) {
      structuralPenalty -= 5.5;
      warnings.push({
        severity: 'CRITICAL',
        code: 'LOW_CC',
        penalty: -5.5,
        textId: `Crowd control lemah (${totalCC}/25), sulit membuka perkelahian (-5.5)`,
        textEn: `Low Crowd Control (${totalCC}/25) — lacks engage & peel (-5.5)`
      });
    } else if (totalCC >= 15) {
      strengths.push(L(`Hard CC Dominan (${totalCC}/25)`, `High Lock-Down CC (${totalCC}/25)`));
    }

    if (avgWaveClear < 2.6) {
      structuralPenalty -= 3.5;
      warnings.push({
        severity: 'WARN',
        code: 'WEAK_WAVECLEAR',
        penalty: -3.5,
        textId: `Sulit membersihkan wave (${avgWaveClear}/5), base rentan saat bertahan (-3.5)`,
        textEn: `Weak Wave Clear (${avgWaveClear}/5) — vulnerable to Lord siege (-3.5)`
      });
    } else if (avgWaveClear >= 3.8) {
      strengths.push(L(`High-Ground Defense Kuat (Wave Clear ${avgWaveClear}/5)`, `Strong High-Ground Clear (${avgWaveClear}/5)`));
    }
  } else if (n === 3) {
    if (frontlineCount === 0) {
      warnings.push({
        severity: 'WARN',
        code: 'NEED_FRONTLINE',
        penalty: 0,
        textId: 'Belum ada frontline. Ambil Tank atau Bruiser di dua pilihan terakhir',
        textEn: 'No Frontline yet — draft a Tank/Bruiser in your last 2 picks!'
      });
    }
    if (magicCount === 0 && trueHybridCount === 0) {
      warnings.push({
        severity: 'WARN',
        code: 'NEED_MAGIC',
        penalty: 0,
        textId: 'Belum ada damage magic. Hindari susunan yang seluruhnya fisik',
        textEn: 'No Magic Damage yet — avoid an All-Physical composition!'
      });
    }
  }

  // Draft-to-Strategy Alignment (+5.5 aligned, -6.5 mismatch)
  let strategyAlignmentDelta = 0;
  let strategyAlignmentLabelId = 'Netral';
  let strategyAlignmentLabelEn = 'Neutral Strategy Alignment';

  const isEarlyComp = powerCurve.early >= 83 || (powerCurve.early - powerCurve.late >= 7) || dom === 'AGGRO' || dom === 'PICKOFF';
  const isLateComp = powerCurve.late >= 86 || (powerCurve.late - powerCurve.early >= 7) || dom === 'SCALE';
  const isObjComp = (frontlineCount >= 1 && totalCC >= 11) && (dom === 'OBJ' || dom === 'SUSTAIN' || powerCurve.mid >= 87);

  if (n >= 3) {
    if (stance === 'AGGRO') {
      if (isEarlyComp && !(powerCurve.late - powerCurve.early >= 10)) {
        strategyAlignmentDelta = 5.5;
        strategyAlignmentLabelId = 'Cocok (+5.5): susunan yang kuat di awal untuk gaya main agresif';
        strategyAlignmentLabelEn = 'Aligned (+5.5): Early Snowball comp fits Aggro Stance';
        strengths.push(L('Strategi Sinkron dengan Draft (+5.5)', 'Draft-to-Strategy Aligned (+5.5)'));
      } else if (isLateComp && powerCurve.early < 76) {
        strategyAlignmentDelta = -6.5;
        strategyAlignmentLabelId = 'Tidak cocok (-6.5): susunan fase akhir dipaksa bermain agresif sejak awal';
        strategyAlignmentLabelEn = 'Mismatch (-6.5): Late Scaling comp forced into Early Snowball!';
        warnings.push({
          severity: 'CRITICAL',
          code: 'STRATEGY_MISMATCH',
          penalty: -6.5,
          textId: strategyAlignmentLabelId,
          textEn: strategyAlignmentLabelEn
        });
      }
    } else if (stance === 'SCALE') {
      if (isLateComp && !(powerCurve.early - powerCurve.late >= 10)) {
        strategyAlignmentDelta = 5.5;
        strategyAlignmentLabelId = 'Cocok (+5.5): susunan yang kuat di akhir untuk gaya main sabar';
        strategyAlignmentLabelEn = 'Aligned (+5.5): Late Scaling comp fits Scaling Stance';
        strengths.push(L('Strategi Sinkron dengan Draft (+5.5)', 'Draft-to-Strategy Aligned (+5.5)'));
      } else if (isEarlyComp && powerCurve.late < 78) {
        strategyAlignmentDelta = -6.5;
        strategyAlignmentLabelId = 'Tidak cocok (-6.5): susunan yang kuat di awal justru diminta menunggu';
        strategyAlignmentLabelEn = 'Mismatch (-6.5): Early Snowball comp told to play passive Late Scaling!';
        warnings.push({
          severity: 'CRITICAL',
          code: 'STRATEGY_MISMATCH',
          penalty: -6.5,
          textId: strategyAlignmentLabelId,
          textEn: strategyAlignmentLabelEn
        });
      }
    } else if (stance === 'OBJ') {
      if (isObjComp) {
        strategyAlignmentDelta = 5.5;
        strategyAlignmentLabelId = 'Cocok (+5.5): frontline dan crowd control kuat untuk merebut objektif';
        strategyAlignmentLabelEn = 'Aligned (+5.5): Sturdy Frontline & CC for Objective Control';
        strengths.push(L('Strategi Sinkron dengan Draft (+5.5)', 'Draft-to-Strategy Aligned (+5.5)'));
      } else if (n >= 4 && (frontlineCount === 0 || totalCC < 9)) {
        strategyAlignmentDelta = -6.5;
        strategyAlignmentLabelId = 'Tidak cocok (-6.5): mengejar objektif tanpa frontline atau crowd control yang cukup';
        strategyAlignmentLabelEn = 'Mismatch (-6.5): Objective Stance without Frontline/CC!';
        warnings.push({
          severity: 'CRITICAL',
          code: 'STRATEGY_MISMATCH',
          penalty: -6.5,
          textId: strategyAlignmentLabelId,
          textEn: strategyAlignmentLabelEn
        });
      }
    } else {
      // BALANCED stance
      if (n >= 4 && frontlineCount >= 1 && physicalCount >= 1 && (magicCount >= 1 || trueHybridCount >= 1) && totalCC >= 10 && outOfRoleCount === 0) {
        strategyAlignmentDelta = 3.0;
        strategyAlignmentLabelId = 'Cocok (+3.0): susunan seimbang untuk gaya main seimbang';
        strategyAlignmentLabelEn = 'Solid (+3.0): Balanced comp supports Balanced Stance';
      } else if (structuralPenalty <= -12) {
        strategyAlignmentDelta = -3.0;
        strategyAlignmentLabelId = 'Kurang cocok (-3.0): susunannya timpang untuk gaya main seimbang';
        strategyAlignmentLabelEn = 'Unstable (-3.0): Broken draft structure hurts Balanced play';
      }
    }

    // Small Draft Priority Focus Lane alignment bonus
    const focusPick = heroes.find((x) => x.pk.role === focusRole);
    if (focusPick) {
      const fPeak = Math.max(focusPick.h.powerCurve.early, focusPick.h.powerCurve.mid, focusPick.h.powerCurve.late);
      if (fPeak >= 92 && (focusPick.h.primaryRoles.includes(focusRole) || focusPick.h.flexRoles.includes(focusRole))) {
        strategyAlignmentDelta += 1.0;
      }
    }
  }

  // Compute overall Comp Score (0..100) & Comp Grade (S..F)
  const curvePeak = Math.max(powerCurve.early, powerCurve.mid, powerCurve.late);
  const rawComp =
    74 +
    structuralPenalty * 1.45 +
    strategyAlignmentDelta * 1.8 +
    (frontlineCount >= 1 && frontlineCount <= 3 ? 4 : 0) +
    (totalCC >= 12 ? 4 : 0) +
    (avgWaveClear >= 3.4 ? 3 : 0) +
    (curvePeak >= 88 ? 4 : 0);
  const compScore = Math.round(clamp(rawComp, 5, 100));

  return {
    // The grade needs both line-ups: evaluateHeroDraft sets it
    grade: 'C',
    compScore,
    physicalCount,
    magicCount,
    trueHybridCount,
    frontlineCount,
    totalCC,
    avgWaveClear,
    avgPushPower,
    powerCurve,
    dominantArchetype: dom,
    structuralPenalty: +structuralPenalty.toFixed(1),
    strategyAlignmentDelta: +strategyAlignmentDelta.toFixed(1),
    strategyAlignmentLabelId,
    strategyAlignmentLabelEn,
    warnings,
    strengths: strengths.slice(0, 4),
    outOfRoleCount,
    unfamiliarCount
  };
}

/**
 * S to F for a whole draft: how good the heroes are, how they fit together and to the plan, and how they stand
 * against the other five. A line-up with a real hole (wrong lanes, no frontline, one kind of damage) never gets past B.
 */
export function draftGrade(quality: number, structuralPenalty: number): CompGrade {
  if (structuralPenalty <= -20) return 'F';
  if (structuralPenalty <= -10) return 'D';
  const g: CompGrade = quality >= GRADE.S ? 'S' : quality >= GRADE.A ? 'A' : quality >= GRADE.B ? 'B' : quality >= GRADE.C ? 'C' : 'D';
  return structuralPenalty <= -5 && (g === 'S' || g === 'A') ? 'B' : g;
}
const GRADE = { S: 23, A: 17.5, B: 12, C: 6 };

export function scoreHeroForPick(
  hero: HeroDef,
  myPicks: DraftPickSlot[],
  enemyPicks: DraftPickSlot[],
  myPlayers: DraftPlayerInfo[],
  myStyle: TacticalStyle,
  patch: SeasonalPatch
): number {
  const open = getOpenRoles(myPicks);
  const fitsOpenRole = hero.primaryRoles.some((r) => open.includes(r)) || hero.flexRoles.some((r) => open.includes(r));
  if (!fitsOpenRole) return -999;

  const tier = getEffectiveMetaTier(hero, patch);
  let score = getHeroMetaScore(tier) * 2.2;

  // Signature hero check on open roles
  let bestRoleBonus = 0;
  for (const r of open) {
    if (!hero.primaryRoles.includes(r) && !hero.flexRoles.includes(r)) continue;
    const pl = myPlayers.find((x) => x.role === r);
    let rb = hero.primaryRoles.includes(r) ? 2.0 : 0.8;
    if (pl?.sigIds.includes(hero.id)) rb += 6.0;
    if (rb > bestRoleBonus) bestRoleBonus = rb;
  }
  score += bestRoleBonus;

  // Structural need awareness (Frontline, Damage Balance, CC, Wave Clear)
  const pickedHeroes = myPicks.map((p) => getHeroById(p.heroId)).filter((h): h is HeroDef => Boolean(h));
  const frontCount = pickedHeroes.filter((h) => h.isFrontline).length;
  const physCount = pickedHeroes.filter((h) => h.damageType === 'PHYSICAL').length;
  const magCount = pickedHeroes.filter((h) => h.damageType === 'MAGIC').length;
  const curCC = pickedHeroes.reduce((a, h) => a + h.ccScore, 0);

  if (frontCount === 0 && hero.isFrontline) {
    score += myPicks.length >= 2 ? 7.5 : 3.2;
  } else if (frontCount === 1 && hero.isFrontline && myPicks.length >= 3) {
    score += 1.8;
  }
  if (physCount >= 2 && (hero.damageType === 'MAGIC' || hero.damageType === 'HYBRID')) score += 4.2;
  if (magCount >= 2 && (hero.damageType === 'PHYSICAL' || hero.damageType === 'TRUE')) score += 4.0;
  if (curCC < 8 && hero.ccScore >= 3) score += 2.6;
  if (hero.waveClear >= 4 && pickedHeroes.every((h) => h.waveClear < 4)) score += 1.6;

  // Hard Counter-Pick & Tag Counter awareness
  enemyPicks.forEach((ep) => {
    const eh = getHeroById(ep.heroId);
    if (!eh) return;
    const myHit = calcPairCounterSwing(hero, eh);
    const enemyHit = calcPairCounterSwing(eh, hero);
    score += myHit.swing * 1.15;
    score -= enemyHit.swing * 0.95;
  });

  // Synergy bonus with already picked allies
  myPicks.forEach((mp) => {
    if (hero.synergizesWith.includes(mp.heroId)) score += 2.4;
    const mh = getHeroById(mp.heroId);
    if (mh && mh.synergizesWith.includes(hero.id)) score += 1.4;
  });

  // Stance / style archetype fit
  const prefArch = styleToArchetype(myStyle);
  if (prefArch && (hero.archetype === prefArch || hero.archetypes.includes(prefArch))) score += 2.2;
  if (myStyle === 'AGGRO' && hero.powerCurve.early >= 86) score += 1.5;
  if (myStyle === 'SCALE' && hero.powerCurve.late >= 90) score += 1.5;

  return score;
}

export function scoreHeroForBan(
  hero: HeroDef,
  enemyPicks: DraftPickSlot[],
  enemyPlayers: DraftPlayerInfo[],
  patch: SeasonalPatch,
  targetBanId: string | null
): number {
  if (targetBanId && hero.id === targetBanId) return 99;
  const openEnemyRoles = getOpenRoles(enemyPicks);
  const enemyNeedsRole = hero.roles.some((r) => openEnemyRoles.includes(r));
  if (!enemyNeedsRole) return -50;

  const tier = getEffectiveMetaTier(hero, patch);
  let score = getHeroMetaScore(tier) * 2.4;

  for (const r of openEnemyRoles) {
    const ep = enemyPlayers.find((x) => x.role === r);
    if (ep && ep.sigIds.includes(hero.id)) {
      score += 5.5;
    }
  }
  enemyPicks.forEach((ep) => {
    if (hero.synergizesWith.includes(ep.heroId)) score += 1.8;
  });
  return score;
}

function aiPickOrBanHero(m: ActiveMatchState, draft: HeroDraftState, side: 'U' | 'O', action: 'BAN' | 'PICK'): string {
  const patch = ensureSeasonalPatch();
  const used = getUsedHeroIds(draft);
  const avail = HEROES.filter((h) => !used.has(h.id));
  if (!avail.length) return HEROES[0].id;

  const userPlayers = getUserDraftPlayers();
  // Our own staff only draft against what they know
  const oppPlayers = side === 'U' ? knownOppPlayers(m) : getOppDraftPlayers(m);
  const myPlayers = side === 'U' ? userPlayers : oppPlayers;
  const enemyPlayers = side === 'U' ? oppPlayers : userPlayers;
  const myPicks = side === 'U' ? draft.userPicks : draft.oppPicks;
  const enemyPicks = side === 'U' ? draft.oppPicks : draft.userPicks;
  const myStyle = side === 'U' ? STATE.stance : m.enemyPlan.stance;
  const targetBan = side === 'U' ? draft.enemyCarryTargetBan : null;

  const scored = avail.map((h) => {
    const jitter = (STATE.rng() - 0.5) * 0.9;
    const base =
      action === 'BAN'
        ? scoreHeroForBan(h, enemyPicks, enemyPlayers, patch, targetBan)
        : scoreHeroForPick(h, myPicks, enemyPicks, myPlayers, myStyle, patch);
    return { id: h.id, score: base + jitter };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].id;
}

/** What somebody knows about the opponent. Without it the game counts with the truth. */
export interface DraftSight {
  opp: DraftPlayerInfo[];
  oppStance: TacticalStyle;
  /** Our style, if another one is tried. */
  stance?: TacticalStyle;
}

export function evaluateHeroDraft(m: ActiveMatchState, draft: Pick<HeroDraftState, 'userPicks' | 'oppPicks'>, sight?: DraftSight): HeroDraftEvaluation {
  const patch = ensureSeasonalPatch();
  const userPlayers = getUserDraftPlayers();
  const oppPlayers = sight?.opp ?? getOppDraftPlayers(m);

  let userMetaScore = 0;
  let oppMetaScore = 0;
  let userProfScore = 0;
  let oppProfScore = 0;
  let counterScore = 0;
  let synergyScore = 0;

  const userSignatureHits: string[] = [];
  const counterAlerts: string[] = [];
  const synergyNotes: string[] = [];

  // 1. Meta + Player Signature Hero Mastery (+4.5)
  draft.userPicks.forEach((pk) => {
    const h = getHeroById(pk.heroId);
    if (!h) return;
    userMetaScore += getHeroMetaScore(getEffectiveMetaTier(h, patch));
    const pl = userPlayers.find((x) => x.role === pk.role);
    const natural = h.primaryRoles.includes(pk.role) || h.flexRoles.includes(pk.role);
    const isSig = Boolean(pl?.sigIds.includes(h.id));
    pk.isSig = isSig;
    if (isSig && natural) {
      userProfScore += signaturePts(pl?.heroPool ?? 80);
      userSignatureHits.push(`${pl?.name ?? pk.role} (${h.name})`);
    } else if (natural) {
      userProfScore += familiarPts(pl?.heroPool ?? 80);
    }
    // Note: Out-of-Role (-10.0) & Unfamiliar (-3.5..-8.0) are accounted for cleanly inside userComp.structuralPenalty
  });

  draft.oppPicks.forEach((pk) => {
    const h = getHeroById(pk.heroId);
    if (!h) return;
    oppMetaScore += getHeroMetaScore(getEffectiveMetaTier(h, patch));
    const pl = oppPlayers.find((x) => x.role === pk.role);
    const natural = h.primaryRoles.includes(pk.role) || h.flexRoles.includes(pk.role);
    const isSig = Boolean(pl?.sigIds.includes(h.id));
    pk.isSig = isSig;
    if (isSig && natural) oppProfScore += signaturePts(pl?.heroPool ?? 80);
    else if (natural) oppProfScore += familiarPts(pl?.heroPool ?? 80);
  });

  // 2. Real MLBB Hard Counter-Pick Swings (+3.5 to +5.0 per counter!)
  draft.userPicks.forEach((up) => {
    const uh = getHeroById(up.heroId);
    if (!uh) return;
    draft.oppPicks.forEach((op) => {
      const oh = getHeroById(op.heroId);
      if (!oh) return;
      const uHit = calcPairCounterSwing(uh, oh);
      if (uHit.swing > 0) {
        counterScore += uHit.swing;
        if (uHit.reason) counterAlerts.push(`\u2705 ${uHit.reason} (+${uHit.swing.toFixed(1)})`);
      }
      const oHit = calcPairCounterSwing(oh, uh);
      if (oHit.swing > 0) {
        counterScore -= oHit.swing;
        if (oHit.reason) counterAlerts.push(`! ${oHit.reason} (-${oHit.swing.toFixed(1)})`);
      }
    });
  });

  // 3. Team Composition Synergy
  let userSyn = 0;
  let oppSyn = 0;
  for (let i = 0; i < draft.userPicks.length; i++) {
    const hi = getHeroById(draft.userPicks[i].heroId);
    if (!hi) continue;
    for (let j = i + 1; j < draft.userPicks.length; j++) {
      const hj = getHeroById(draft.userPicks[j].heroId);
      if (!hj) continue;
      if (hi.synergizesWith.includes(hj.id) || hj.synergizesWith.includes(hi.id)) {
        userSyn += 1.6;
        synergyNotes.push(`${hi.name} + ${hj.name}`);
      }
    }
  }
  for (let i = 0; i < draft.oppPicks.length; i++) {
    const hi = getHeroById(draft.oppPicks[i].heroId);
    if (!hi) continue;
    for (let j = i + 1; j < draft.oppPicks.length; j++) {
      const hj = getHeroById(draft.oppPicks[j].heroId);
      if (!hj) continue;
      if (hi.synergizesWith.includes(hj.id) || hj.synergizesWith.includes(hi.id)) {
        oppSyn += 1.6;
      }
    }
  }

  synergyScore = +(userSyn - oppSyn).toFixed(1);

  // 4. Full Structural Composition Analysis & Draft-to-Strategy Alignment
  const userComp = analyzeTeamComposition(draft.userPicks, userPlayers, sight?.stance ?? STATE.stance, STATE.focusRole);
  const oppComp = analyzeTeamComposition(draft.oppPicks, oppPlayers, sight?.oppStance ?? m.enemyPlan.stance, m.enemyPlan.focusRole);

  const structuralDelta = userComp.structuralPenalty - oppComp.structuralPenalty;
  const alignmentDelta = userComp.strategyAlignmentDelta - oppComp.strategyAlignmentDelta;

  // Phase Power Curve edge (used directly by 3-Phase Match Engine!)
  const phaseEdge: HeroPowerCurve = {
    early: +((userComp.powerCurve.early - oppComp.powerCurve.early) * 0.24).toFixed(2),
    mid: +((userComp.powerCurve.mid - oppComp.powerCurve.mid) * 0.24).toFixed(2),
    late: +((userComp.powerCurve.late - oppComp.powerCurve.late) * 0.26).toFixed(2)
  };

  // Rule 05 Decisive Draft Weighting (~45% of match outcome):
  // Structural flaws & Strategy Mismatch apply at FULL brutal weight; Counters/Mastery/Meta scale strongly!
  const tacticalDiff =
    (userMetaScore - oppMetaScore) * WEIGHT.meta +
    (userProfScore - oppProfScore) * WEIGHT.mastery +
    clamp(counterScore * WEIGHT.counter, -WEIGHT.counterMax, WEIGHT.counterMax) +
    synergyScore * WEIGHT.synergy +
    structuralDelta * WEIGHT.structure +
    alignmentDelta * WEIGHT.plan;

  const quality = (comp: TeamCompAnalysis, meta: number, mastery: number, syn: number, counters: number): number =>
    meta * WEIGHT.meta + mastery * WEIGHT.mastery + syn * WEIGHT.synergy + comp.structuralPenalty * WEIGHT.structure + comp.strategyAlignmentDelta * WEIGHT.plan + clamp(counters * WEIGHT.counter, -WEIGHT.counterMax, WEIGHT.counterMax) * 0.6;
  userComp.grade = draftGrade(quality(userComp, userMetaScore, userProfScore, userSyn, counterScore), userComp.structuralPenalty);
  oppComp.grade = draftGrade(quality(oppComp, oppMetaScore, oppProfScore, oppSyn, -counterScore), oppComp.structuralPenalty);

  const advantage = +clamp(tacticalDiff, -30, 22).toFixed(2);
  const userScore = +(userComp.compScore + Math.max(0, counterScore * 0.4) + userProfScore * 0.4).toFixed(1);
  const oppScore = +(oppComp.compScore + Math.max(0, -counterScore * 0.4) + oppProfScore * 0.4).toFixed(1);

  // The same steps up and down: 0.4, 2 and 6
  const advTxtId =
    advantage >= 6.0
      ? `Draft unggul jauh (+${advantage.toFixed(1)}, nilai ${userComp.grade})`
      : advantage >= 2.0
        ? `Draft unggul (+${advantage.toFixed(1)}, nilai ${userComp.grade})`
        : advantage > 0.4
          ? `Draft sedikit unggul (+${advantage.toFixed(1)}, nilai ${userComp.grade})`
          : advantage <= -10.0
            ? `Draft berantakan (${advantage.toFixed(1)}, nilai ${userComp.grade})`
            : advantage <= -6.0
              ? `Draft kalah jauh (${advantage.toFixed(1)}, nilai ${userComp.grade})`
              : advantage <= -2.0
                ? `Draft kalah (${advantage.toFixed(1)}, nilai ${userComp.grade})`
              : advantage < -0.4
                ? `Draft sedikit kalah (${advantage.toFixed(1)}, nilai ${userComp.grade})`
                : `Draft seimbang (${advantage >= 0 ? '+' : ''}${advantage.toFixed(1)}, nilai ${userComp.grade})`;

  const advTxtEn =
    advantage >= 6.0
      ? `Outdraft Masterclass (+${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
      : advantage >= 2.0
        ? `Strong Draft Advantage (+${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
        : advantage > 0.4
          ? `Slight Draft Edge (+${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
          : advantage <= -10.0
            ? `Catastrophic / Troll Draft (${advantage.toFixed(1)} edge | Grade ${userComp.grade})!`
            : advantage <= -6.0
              ? `Heavily Outdrafted (${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
              : advantage <= -2.0
                ? `Outdrafted (${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
              : advantage < -0.4
                ? `Slightly Behind in Draft (${advantage.toFixed(1)} edge | Grade ${userComp.grade})`
                : `Even Draft (${advantage >= 0 ? '+' : ''}${advantage.toFixed(1)} | Grade ${userComp.grade})`;

  return {
    userScore,
    oppScore,
    advantage,
    userArchetype: userComp.dominantArchetype,
    oppArchetype: oppComp.dominantArchetype,
    userMetaScore: +userMetaScore.toFixed(1),
    oppMetaScore: +oppMetaScore.toFixed(1),
    userProfScore: +userProfScore.toFixed(1),
    oppProfScore: +oppProfScore.toFixed(1),
    counterScore: +counterScore.toFixed(1),
    synergyScore,
    userSignatureHits,
    counterAlerts: counterAlerts.slice(0, 8),
    synergyNotes: synergyNotes.slice(0, 5),
    summaryId: advTxtId,
    summaryEn: advTxtEn,
    userComp,
    oppComp,
    phaseEdge
  };
}

function applyDraftChoice(m: ActiveMatchState, draft: HeroDraftState, heroId: string): void {
  const step = getCurrentDraftStep(draft);
  if (!step) return;
  const hero = getHeroById(heroId);
  if (!hero) return;

  if (step.action === 'BAN') {
    if (step.side === 'U') draft.userBans.push(heroId);
    else draft.oppBans.push(heroId);
  } else {
    if (step.side === 'U') {
      const assigned = assignBestRoleForHero(hero, draft.userPicks, getUserDraftPlayers());
      draft.userPicks.push({ heroId, ...assigned });
    } else {
      const assigned = assignBestRoleForHero(hero, draft.oppPicks, getOppDraftPlayers(m));
      draft.oppPicks.push({ heroId, ...assigned });
    }
  }

  draft.stepIdx++;
  if (draft.stepIdx >= 20) {
    draft.completed = true;
    draft.active = false;
    draft.userPicks.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
    draft.oppPicks.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  }
  // Keep evaluation live after every pick so the Tactical Draft Analyzer stays synchronized!
  draft.evaluation = evaluateHeroDraft(m, draft);
}

function advanceAiDraftTurns(m: ActiveMatchState, draft: HeroDraftState): void {
  let guard = 0;
  while (!draft.completed && guard++ < 25) {
    const step = getCurrentDraftStep(draft);
    if (!step || step.side === 'U') break;
    const choice = rivalChoice(m, draft) ?? aiPickOrBanHero(m, draft, 'O', step.action);
    applyDraftChoice(m, draft, choice);
  }
}

export function initHeroDraftForMatch(m: ActiveMatchState): HeroDraftState {
  ensureSeasonalPatch();
  const firstPickSide: 'U' | 'O' = m.gameNum % 2 === 1 ? 'U' : 'O';
  const prevEnemyMvpHeroName = m.lastGame?.enemyMvpHero || null;
  const targetBanId = prevEnemyMvpHeroName ? getHeroByName(prevEnemyMvpHeroName)?.id ?? null : null;

  const draft: HeroDraftState = {
    active: true,
    completed: false,
    stepIdx: 0,
    firstPickSide,
    userBans: [],
    oppBans: [],
    userPicks: [],
    oppPicks: [],
    roleFilter: 'ALL',
    searchQuery: '',
    delegated: false,
    evaluation: null,
    enemyCarryTargetBan: targetBanId
  };

  advanceAiDraftTurns(m, draft);
  draft.evaluation = evaluateHeroDraft(m, draft);
  m.heroDraft = draft;
  return draft;
}

export function selectHeroInDraft(heroId: string): void {
  const m = STATE.match;
  if (!m || m.phase !== 'HERO_DRAFT' || !m.heroDraft || m.heroDraft.completed) return;
  const draft = m.heroDraft;
  const step = getCurrentDraftStep(draft);
  if (!step || step.side !== 'U') return;
  const used = getUsedHeroIds(draft);
  if (used.has(heroId)) return;

  applyDraftChoice(m, draft, heroId);
  if (!draft.completed) {
    advanceAiDraftTurns(m, draft);
  }
  requestRender();
}

export function delegateDraftToCoach(): void {
  const m = STATE.match;
  if (!m || !m.heroDraft) return;
  const draft = m.heroDraft;
  draft.delegated = true;
  let guard = 0;
  while (!draft.completed && guard++ < 30) {
    const step = getCurrentDraftStep(draft);
    if (!step) break;
    // The staff take what they would advise (engine/draftAdvisor.ts)
    const choice = (step.side === 'U' ? staffChoice(m, draft) : rivalChoice(m, draft)) || aiPickOrBanHero(m, draft, step.side, step.action);
    applyDraftChoice(m, draft, choice);
  }
  requestRender();
}

export function swapDraftRoles(idxA: number, idxB: number): void {
  const m = STATE.match;
  if (!m || !m.heroDraft || !m.heroDraft.completed) return;
  const picks = m.heroDraft.userPicks;
  if (!picks[idxA] || !picks[idxB] || idxA === idxB) return;
  const tempHero = picks[idxA].heroId;
  picks[idxA].heroId = picks[idxB].heroId;
  picks[idxB].heroId = tempHero;
  m.heroDraft.evaluation = evaluateHeroDraft(m, m.heroDraft);
  requestRender();
}

export function setDraftStance(st: TacticalStyle): void {
  STATE.stance = st;
  const m = STATE.match;
  if (m?.heroDraft) {
    m.heroDraft.evaluation = evaluateHeroDraft(m, m.heroDraft);
  }
  requestRender();
}

export function setDraftRoleFilter(role: 'ALL' | Role): void {
  if (!STATE.match?.heroDraft) return;
  STATE.match.heroDraft.roleFilter = role;
  requestRender();
}

export function setDraftSearch(q: string): void {
  if (!STATE.match?.heroDraft) return;
  STATE.match.heroDraft.searchQuery = q;
  requestRender();
}

export interface HeroDraftHint {
  heroId: string;
  badges: string[];
  score: number;
}

/** Their five as our staff know them: favourites nobody has seen are left out of the hints. */
export function knownOppPlayers(m: ActiveMatchState): DraftPlayerInfo[] {
  const all = getOppDraftPlayers(m);
  if (STATE.config.gameType !== 'CAREER_S18' || m.context === 'INTL') return all;
  const five = getClubRosterFromWorld(STATE.worldPlayers, m.opp.id).slice(0, 5);
  return all.map((x, i) => {
    if (!five[i]) return x;
    const known = new Set(knownSignatures(five[i]).heroes.map((n) => getHeroByName(n)?.id));
    return { ...x, sigIds: x.sigIds.filter((id) => known.has(id)) };
  });
}

export function getHeroDraftHints(m: ActiveMatchState, draft: HeroDraftState): Record<string, HeroDraftHint> {
  const step = getCurrentDraftStep(draft);
  if (!step || step.side !== 'U') return {};
  const patch = ensureSeasonalPatch();
  const used = getUsedHeroIds(draft);
  const userPlayers = getUserDraftPlayers();
  const oppPlayers = knownOppPlayers(m);
  const openRoles = getOpenRoles(draft.userPicks);
  const hints: Record<string, HeroDraftHint> = {};

  HEROES.forEach((h) => {
    if (used.has(h.id)) return;
    const badges: string[] = [];
    let score = 0;

    if (step.action === 'BAN') {
      score = scoreHeroForBan(h, draft.oppPicks, oppPlayers, patch, draft.enemyCarryTargetBan);
      if (draft.enemyCarryTargetBan === h.id) {
        badges.push(L('Target Ban G-Prev', 'Prev Carry Ban'));
      }
      const openOpp = getOpenRoles(draft.oppPicks);
      const sigOwner = oppPlayers.find((ep) => openOpp.includes(ep.role) && ep.sigIds.includes(h.id));
      if (sigOwner) badges.push(`${sigOwner.name} Sig`);
    } else {
      score = scoreHeroForPick(h, draft.userPicks, draft.oppPicks, userPlayers, STATE.stance, patch);
      const sigOwner = userPlayers.find(
        (up) => openRoles.includes(up.role) && (h.primaryRoles.includes(up.role) || h.flexRoles.includes(up.role)) && up.sigIds.includes(h.id)
      );
      if (sigOwner) badges.push(`${sigOwner.name} Sig`);
      const ctr = draft.oppPicks.find((ep) => {
        const eh = getHeroById(ep.heroId);
        return eh && calcPairCounterSwing(h, eh).swing >= 3.5;
      });
      if (ctr) {
        const eh = getHeroById(ctr.heroId);
        badges.push(`Counter ${eh?.name ?? ctr.heroId}`);
      }
      const syn = draft.userPicks.find((up) => h.synergizesWith.includes(up.heroId));
      if (syn) {
        const ah = getHeroById(syn.heroId);
        badges.push(`+${ah?.name ?? syn.heroId}`);
      }
    }
    hints[h.id] = { heroId: h.id, badges: badges.slice(0, 2), score };
  });

  return hints;
}
