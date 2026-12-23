import type { AttrKey, Nationality, Player, PlayerAttributes, PlayerContract, Role } from '../types';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';

export const ATTR_META: { key: AttrKey; short: string; idName: string; enName: string; descId: string; descEn: string }[] = [
  { key: 'mechanics', short: 'MEC', idName: 'Mechanics', enName: 'Mechanics', descId: 'Micro, fast-hand, outplay 1v1', descEn: 'Micro, fast-hand, 1v1 outplays' },
  { key: 'macro', short: 'MAC', idName: 'Macro', enName: 'Macro', descId: 'Rotasi map, objektif, shotcall', descEn: 'Map rotation, objectives, shotcalling' },
  { key: 'teamfight', short: 'TF', idName: 'Teamfight', enName: 'Teamfight', descId: 'Positioning & eksekusi war 5v5', descEn: 'Positioning & 5v5 teamfight execution' },
  { key: 'heroPool', short: 'HPL', idName: 'Hero Pool', enName: 'Hero Pool', descId: 'Kedalaman hero & fleksibilitas draft', descEn: 'Hero depth & draft flexibility' },
  { key: 'clutch', short: 'CLU', idName: 'Clutch', enName: 'Clutch', descId: 'Ketenangan late game & playoff', descEn: 'Late game & playoff composure' },
  { key: 'consistency', short: 'CON', idName: 'Consistency', enName: 'Consistency', descId: 'Stabilitas lane & anti-tilt', descEn: 'Lane stability & anti-tilt reliability' }
];

// Rule 01 Section 4 — Exact Role-Weighted OVR Formula
export const ROLE_WEIGHTS: Record<Role, Record<AttrKey, number>> = {
  EXP:  { mechanics: 0.22, macro: 0.18, teamfight: 0.24, heroPool: 0.14, clutch: 0.12, consistency: 0.10 },
  JGL:  { mechanics: 0.26, macro: 0.20, teamfight: 0.16, heroPool: 0.14, clutch: 0.14, consistency: 0.10 },
  MID:  { mechanics: 0.18, macro: 0.24, teamfight: 0.22, heroPool: 0.16, clutch: 0.10, consistency: 0.10 },
  GOLD: { mechanics: 0.26, macro: 0.12, teamfight: 0.20, heroPool: 0.14, clutch: 0.16, consistency: 0.12 },
  ROAM: { mechanics: 0.12, macro: 0.28, teamfight: 0.26, heroPool: 0.14, clutch: 0.10, consistency: 0.10 }
};

export function calcRoleOvr(attrs: PlayerAttributes, role: Role): number {
  const w = ROLE_WEIGHTS[role];
  const raw =
    attrs.mechanics * w.mechanics +
    attrs.macro * w.macro +
    attrs.teamfight * w.teamfight +
    attrs.heroPool * w.heroPool +
    attrs.clutch * w.clutch +
    attrs.consistency * w.consistency;
  return +clamp(raw, 45, 99).toFixed(1);
}

export function natFlag(nat?: Nationality): string {
  const code = nat === 'PH' ? 'PH' : nat === 'MY' ? 'MY' : 'ID';
  return `<span class="nat-chip nat-${code}">${code}</span>`;
}

export function fmtIDR(amountIDR: number): string {
  const jt = amountIDR / 1_000_000;
  if (jt >= 1000) return `Rp ${(jt / 1000).toFixed(2)} M`;
  return `Rp ${Math.round(jt)} jt`;
}

export function generatePlayerAttrs(p: Player): PlayerAttributes {
  const rng = hashSeed(`ATTR_R1_${p.id}_${p.role}_${p.rating}`);
  const base = p.rating;
  const jitter = () => (rng() - 0.5) * 6;

  const roleBias: Record<Role, PlayerAttributes> = {
    EXP:  { mechanics: 1, macro: 0, teamfight: 3, heroPool: 1, clutch: 0, consistency: 0 },
    JGL:  { mechanics: 4, macro: 1, teamfight: -2, heroPool: 1, clutch: 2, consistency: -2 },
    MID:  { mechanics: 0, macro: 3, teamfight: 2, heroPool: 3, clutch: 0, consistency: 0 },
    GOLD: { mechanics: 4, macro: -4, teamfight: 2, heroPool: 0, clutch: 3, consistency: 1 },
    ROAM: { mechanics: -5, macro: 5, teamfight: 4, heroPool: 2, clutch: 0, consistency: 1 }
  };

  const styleBias: Record<string, Partial<PlayerAttributes>> = {
    AGGRO: { mechanics: 2, clutch: 1, consistency: -1 },
    OBJ: { macro: 3, heroPool: 1 },
    SCALE: { teamfight: 2, clutch: 2, consistency: 1 },
    BALANCED: { consistency: 2, heroPool: 1 }
  };

  const tr = (p.trait || '').toLowerCase();
  const traitBonus: Partial<PlayerAttributes> = {};
  if (tr.includes('mvp') || tr.includes('clutch') || tr.includes('finals')) traitBonus.clutch = 3;
  if (tr.includes('rookie') || tr.includes('rising') || tr.includes('young') || tr.includes('wonderkid')) {
    traitBonus.mechanics = 2;
    traitBonus.consistency = -2;
  }
  if (tr.includes('veteran') || tr.includes('captain') || tr.includes('shotcaller') || tr.includes('general')) {
    traitBonus.macro = 3;
    traitBonus.consistency = 2;
  }
  if (p.statsS18 && p.statsS18.uniqueHeroes >= 15) traitBonus.heroPool = 4;

  const rb = roleBias[p.role];
  const sb = styleBias[p.style] || {};
  const attrs: PlayerAttributes = {
    mechanics: clamp(Math.round(base + rb.mechanics + (sb.mechanics || 0) + (traitBonus.mechanics || 0) + jitter()), 50, 99),
    macro: clamp(Math.round(base + rb.macro + (sb.macro || 0) + (traitBonus.macro || 0) + jitter()), 50, 99),
    teamfight: clamp(Math.round(base + rb.teamfight + (sb.teamfight || 0) + (traitBonus.teamfight || 0) + jitter()), 50, 99),
    heroPool: clamp(Math.round(base + rb.heroPool + (sb.heroPool || 0) + (traitBonus.heroPool || 0) + jitter()), 50, 99),
    clutch: clamp(Math.round(base + rb.clutch + (sb.clutch || 0) + (traitBonus.clutch || 0) + jitter()), 50, 99),
    consistency: clamp(Math.round(base + rb.consistency + (sb.consistency || 0) + (traitBonus.consistency || 0) + jitter()), 50, 99)
  };

  const diff = base - calcRoleOvr(attrs, p.role);
  (['mechanics', 'macro', 'teamfight', 'heroPool', 'clutch', 'consistency'] as AttrKey[]).forEach((k) => {
    attrs[k] = clamp(Math.round(attrs[k] + diff), 48, 99);
  });

  return attrs;
}

export function generatePlayerBio(p: Player): {
  age: number;
  potential: number;
  ambition: number;
  loyalty: number;
  contract: PlayerContract;
} {
  const rng = hashSeed(`BIO_R1_${p.canon}_${p.season}_${p.orgId}`);
  const tr = (p.trait || '').toLowerCase();
  let age = 19 + Math.floor(rng() * 5);
  if (p.tier === 'MDL' || tr.includes('rookie') || tr.includes('young') || tr.includes('rising') || tr.includes('academy')) {
    age = 17 + Math.floor(rng() * 3);
  } else if (tr.includes('veteran') || tr.includes('captain') || tr.includes('legend') || tr.includes('dynasty')) {
    age = 22 + Math.floor(rng() * 4);
  }
  const potHeadroom = age <= 19 ? 8 + Math.floor(rng() * 11) : age <= 22 ? 3 + Math.floor(rng() * 6) : 1 + Math.floor(rng() * 3);
  const potential = clamp(Math.round(p.rating + potHeadroom), Math.max(65, Math.round(p.rating)), 99);
  const wageJt = Math.max(8, Math.round((p.rating - 64) * 3.8 + (p.tier === 'MDL' ? -12 : 10) + rng() * 8));
  const wageMonthlyIDR = Math.max(6, wageJt) * 1_000_000;
  const seasonsLeft = 1 + Math.floor(rng() * 3);
  const releaseClauseIDR = Math.round(wageMonthlyIDR * (p.rating >= 88 ? 16 : p.rating >= 80 ? 11 : 7));

  return {
    age,
    potential,
    ambition: 4 + Math.floor(rng() * 7),
    loyalty: 4 + Math.floor(rng() * 7),
    contract: {
      wageMonthlyIDR,
      seasonsLeft,
      releaseClauseIDR,
      squadRole: p.transferListed ? 'TRANSFER_LISTED' : p.tier === 'MDL' ? 'ACADEMY' : 'STARTER',
      isLoan: false,
      parentClubId: null,
      optionToBuyIDR: null
    }
  };
}

export function applyAttrGrowth(p: Player, deltas: Partial<PlayerAttributes>): void {
  if (!p.attrs) p.attrs = generatePlayerAttrs(p);
  (Object.entries(deltas) as [AttrKey, number][]).forEach(([k, v]) => {
    if (!v) return;
    p.attrs![k] = +clamp(p.attrs![k] + v, 45, 99).toFixed(2);
  });
  p.rating = Math.round(calcRoleOvr(p.attrs, p.role));
}

// --- IMPORT QUOTA ENFORCEMENT (RULE 01 SECTION 3) ---
// Max 2 non-Indonesian players in active 5-man starting lineup, max 3 total on club roster!
export interface ImportQuotaStatus {
  starterForeign: number;
  totalForeign: number;
  starterOk: boolean;
  totalOk: boolean;
  ok: boolean;
}

export function checkImportQuota(roster: (Player | null)[]): ImportQuotaStatus {
  const starters = roster.slice(0, 5).filter((p): p is Player => p !== null);
  const all = roster.filter((p): p is Player => p !== null);
  const starterForeign = starters.filter((p) => (p.nationality ?? 'ID') !== 'ID').length;
  const totalForeign = all.filter((p) => (p.nationality ?? 'ID') !== 'ID').length;
  const starterOk = starterForeign <= 2;
  const totalOk = totalForeign <= 3;
  return { starterForeign, totalForeign, starterOk, totalOk, ok: starterOk && totalOk };
}

export function validateSwapImportQuota(
  roster: (Player | null)[],
  idxA: number,
  idxB: number
): { ok: boolean; reason?: string } {
  const sim = [...roster];
  const tmp = sim[idxA];
  sim[idxA] = sim[idxB];
  sim[idxB] = tmp;
  const q = checkImportQuota(sim);
  if (!q.starterOk) {
    return {
      ok: false,
      reason: L(
        `⛔ Melanggar Kuota Impor MPL ID! Maksimal 2 pemain asing di Starting 5 (akan menjadi ${q.starterForeign}/2).`,
        `⛔ Violates MPL ID Import Quota! Maximum 2 foreign starters allowed (would become ${q.starterForeign}/2).`
      )
    };
  }
  return { ok: true };
}

export function validateRosterAddImportQuota(
  roster: (Player | null)[],
  incoming: Player,
  replaceIdx: number | null
): { ok: boolean; reason?: string } {
  const sim = [...roster];
  if (replaceIdx !== null && replaceIdx >= 0 && replaceIdx < sim.length) {
    sim[replaceIdx] = incoming;
  } else {
    sim.push(incoming);
  }
  const q = checkImportQuota(sim);
  if (!q.totalOk) {
    return {
      ok: false,
      reason: L(
        `⛔ Kuota Impor Klub Penuh! Maksimal 3 pemain non-ID di total roster klub (akan menjadi ${q.totalForeign}/3).`,
        `⛔ Club Import Quota Full! Maximum 3 non-ID players on total club roster (would become ${q.totalForeign}/3).`
      )
    };
  }
  if (!q.starterOk) {
    return {
      ok: false,
      reason: L(
        `⛔ Kuota Starter Impor Penuh! Maksimal 2 pemain non-ID di Starting 5 (masukkan ke cadangan dulu).`,
        `⛔ Starting Import Quota Full! Maximum 2 non-ID players in Starting 5 (sign to bench first).`
      )
    };
  }
  return { ok: true };
}
