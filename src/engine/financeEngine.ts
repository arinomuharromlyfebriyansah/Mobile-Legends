import type { ClubFinanceState, FinanceLedgerEntry, Player, SquadRoleType } from '../types';
import { formatDate, fromAbsDay } from './seasonCalendar';
import { sendLetter } from './inboxVoice';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile } from '../data/clubs';
import { pushInboxMessage } from './lockerRoom';
import { futureLevel, onRenewed, promisedWageJt, promiseOf, wantsOut } from './playerFuture';
import { today } from './payments';
import { perceivedOvr } from './playerValue';
import { addMorale } from './team';
import { seasonStaffAndFacilityCostJt } from './staff';

let ledgerSeq = 1;

// Real MPL ID Prize Pool (Total ~Rp 4.860 Jt — Rule 02 Section 1)
export const MPL_PRIZE_POOL_JT: Record<number, number> = {
  1: 1301,
  2: 917,
  3: 651,
  4: 490,
  5: 350,
  6: 350,
  7: 238,
  8: 231,
  9: 231
};

export function fmtJt(jt: number): string {
  const neg = jt < 0 ? '-' : '';
  const abs = Math.abs(Math.round(jt));
  if (abs >= 1000) {
    return `${neg}Rp ${(abs / 1000).toFixed(2).replace('.', ',')} M`;
  }
  return `${neg}Rp ${abs} Jt`;
}

export function getPlayerMonthlyWageJt(p: Player): number {
  const raw = p.contract ? Math.round(p.contract.wageMonthlyIDR / 1_000_000) : (p.salary ?? 40);
  if (p.contract?.isLoan && p.contract.wageSplitPct) {
    return Math.max(5, Math.round((raw * p.contract.wageSplitPct) / 100));
  }
  return Math.max(5, raw);
}

/** Everyone we pay: the first team and players with a first-team contract who are in the MDL team. */
export function payroll(): (Player | null)[] {
  return [...STATE.roster, ...STATE.worldPlayers.filter((p) => p.sentDown === STATE.config.franchiseId)];
}

export function calcCurrentMonthlyWageBillJt(roster: (Player | null)[]): number {
  return roster.reduce((sum, p) => (p ? sum + getPlayerMonthlyWageJt(p) : sum), 0);
}

export function calcExpectedWageJt(p: Player): number {
  const ovr = p.rating;
  const pa = p.potential ?? ovr;
  let base = 20;
  if (ovr >= 90) base = 115 + (ovr - 90) * 14;
  else if (ovr >= 85) base = 72 + (ovr - 85) * 9;
  else if (ovr >= 80) base = 44 + (ovr - 80) * 6;
  else if (ovr >= 75) base = 26 + (ovr - 75) * 3.5;
  else base = 15 + Math.max(0, ovr - 68) * 1.5;

  if ((p.nationality ?? 'ID') !== 'ID') base *= 1.18;
  if (pa >= 92 && (p.age ?? 20) <= 20) base *= 1.12;
  return Math.round(clamp(base, 12, 190));
}

export function calcMarketValueJt(p: Player): number {
  if (p.tier === 'LFT') return 0;
  // The market pays for the name (engine/playerValue.ts)
  const ovr = perceivedOvr(p);
  const pa = Math.max(ovr, p.potential ?? ovr);
  const age = p.age ?? 20;
  let val = 180;
  if (ovr >= 90) val = 2350 + (ovr - 90) * 340;
  else if (ovr >= 85) val = 1350 + (ovr - 85) * 200;
  else if (ovr >= 80) val = 720 + (ovr - 80) * 125;
  else if (ovr >= 75) val = 380 + (ovr - 75) * 68;
  else val = 160 + Math.max(0, ovr - 66) * 24;

  // Age & Wonderkid Potential curve
  if (age <= 20 && pa >= 90) val *= 1.38;
  else if (age <= 21 && pa >= 86) val *= 1.18;
  else if (age >= 26) val *= 0.72;
  else if (age >= 24) val *= 0.88;

  // Contract length factor
  const left = p.contract?.seasonsLeft ?? 2;
  if (left <= 1) val *= 0.74;
  else if (left >= 3) val *= 1.12;

  if (p.tier === 'IMPORT') val *= 1.15;
  if (p.tier === 'MDL') val *= 0.75;
  return Math.max(120, Math.round(val / 10) * 10);
}

export function ensureClubFinances(): ClubFinanceState {
  if (STATE.finances) return STATE.finances;
  return initClubFinances(STATE.config.franchiseId || 'EVOS', STATE.seasonNum || 18);
}

export function recordFinanceEntry(
  type: 'INCOME' | 'EXPENSE',
  amountJt: number,
  labelId: string,
  labelEn: string,
  affectTransferBudget = false
): void {
  const fin = ensureClubFinances();
  const amt = Math.max(0, Math.round(amountJt));
  if (amt === 0) return;
  const entry: FinanceLedgerEntry = {
    id: `LED_${STATE.seasonNum}_${ledgerSeq++}`,
    season: STATE.seasonNum || 18,
    dayLabel: `S${STATE.seasonNum}, ${formatDate(STATE.seasonNum || 18, STATE.calDay)}`,
    labelId,
    labelEn,
    amountJt: amt,
    type
  };
  fin.ledger.unshift(entry);
  if (fin.ledger.length > 80) fin.ledger.pop();

  if (type === 'INCOME') {
    fin.balanceJt += amt;
    fin.seasonIncomeJt += amt;
    if (affectTransferBudget) fin.transferBudgetJt += amt;
  } else {
    fin.balanceJt -= amt;
    fin.seasonExpenseJt += amt;
    if (affectTransferBudget) fin.transferBudgetJt = Math.max(0, fin.transferBudgetJt - amt);
  }
}

/** Room above the wages of the squad the manager takes over, so a red cap means he overspent himself. */
const WAGE_ROOM = 1.1;

export function wageCapJt(orgId: string, roster: (Player | null)[]): number {
  return Math.max(getS18ClubProfile(orgId).wageBudgetJt, Math.ceil((calcCurrentMonthlyWageBillJt(roster) * WAGE_ROOM) / 10) * 10);
}

export function initClubFinances(orgId: string, seasonNum: number): ClubFinanceState {
  const club = getS18ClubProfile(orgId);
  const sponsorJt = Math.round(club.prestige * 16 + club.fanbase * 13);
  const fin: ClubFinanceState = {
    transferBudgetJt: club.budgetJt,
    wageBudgetMonthlyJt: wageCapJt(orgId, STATE.roster),
    balanceJt: club.budgetJt + sponsorJt,
    prestige: club.prestige,
    fanbase: club.fanbase,
    seasonIncomeJt: sponsorJt,
    seasonExpenseJt: 0,
    academyCallUpsUsed: 0,
    ledger: [
      {
        id: `LED_${seasonNum}_INIT`,
        season: seasonNum,
        dayLabel: `S${seasonNum} Start`,
        labelId: `Sponsor Utama & Pendapatan Fanbase (${club.short})`,
        labelEn: `Main Sponsors & Fanbase Revenue (${club.short})`,
        amountJt: sponsorJt,
        type: 'INCOME'
      }
    ]
  };
  STATE.finances = fin;
  return fin;
}

export function startNewSeasonFinances(seasonNum: number): void {
  const fin = ensureClubFinances();
  fin.seasonIncomeJt = 0;
  fin.seasonExpenseJt = 0;
  fin.academyCallUpsUsed = 0;

  // Dynamic Sponsor & Fanbase income at start of every season
  const sponsorJt = Math.round(fin.prestige * 16 + fin.fanbase * 13);
  recordFinanceEntry(
    'INCOME',
    sponsorJt,
    `Pendapatan Sponsor & Fanbase Season ${seasonNum}`,
    `Season ${seasonNum} Sponsor & Fanbase Revenue`,
    false
  );
  // Ensure club transfer budget reflects healthy cash balance
  const club = getS18ClubProfile(STATE.config.franchiseId);
  const minFloor = club.tier === 1 ? 1800 : club.tier === 2 ? 1200 : 750;
  fin.transferBudgetJt = Math.max(fin.transferBudgetJt, Math.max(minFloor, Math.round(fin.balanceJt * 0.52)));
}

export function calcFinalMplRank(regularRank: number): number {
  const po = STATE.playoffs;
  if (!po) return regularRank;
  if (po.champion?.isUser) return 1;
  if (po.runnerUp?.isUser) return 2;
  if (po.lbf && (po.lbf.a.isUser || po.lbf.b.isUser)) return 3;
  if (po.lbs && (po.lbs.a.isUser || po.lbs.b.isUser)) return 4;
  if (regularRank <= 6) return regularRank === 5 ? 5 : 6;
  return regularRank;
}

export function calcIntlPrizeJt(): { amountJt: number; stageLabel: string } {
  const it = STATE.intl;
  if (!it) return { amountJt: 0, stageLabel: '' };
  if (it.champion?.isUser) return { amountJt: 4500, stageLabel: `${it.eventShort} Champion` };
  if (it.gf && (it.gf.a.isUser || it.gf.b.isUser)) return { amountJt: 2200, stageLabel: `${it.eventShort} Finalist` };
  if (it.sf.some((m) => m && (m.a.isUser || m.b.isUser))) return { amountJt: 1100, stageLabel: `${it.eventShort} Semifinalist` };
  if (it.qf.some((m) => m && (m.a.isUser || m.b.isUser))) return { amountJt: 550, stageLabel: `${it.eventShort} Quarterfinalist` };
  return { amountJt: 0, stageLabel: '' };
}

export function settleEndOfSeasonFinances(regularRank: number): {
  mplPrizeJt: number;
  intlPrizeJt: number;
  wages6MoJt: number;
  upkeepJt: number;
  netJt: number;
} {
  const fin = ensureClubFinances();
  const club = getS18ClubProfile(STATE.config.franchiseId);
  const finalRank = calcFinalMplRank(regularRank);
  const mplPrizeJt = MPL_PRIZE_POOL_JT[clamp(finalRank, 1, 9)] ?? 231;
  const intl = calcIntlPrizeJt();

  recordFinanceEntry(
    'INCOME',
    mplPrizeJt,
    `Hadiah MPL ID S${STATE.seasonNum} (Peringkat #${finalRank})`,
    `MPL ID S${STATE.seasonNum} Prize Pool (Rank #${finalRank})`,
    true
  );

  if (intl.amountJt > 0) {
    recordFinanceEntry(
      'INCOME',
      intl.amountJt,
      `Hadiah Turnamen Global (${intl.stageLabel})`,
      `International Prize Pool (${intl.stageLabel})`,
      true
    );
  }

  // Expenses: 6 months player wages + Staff Upkeep + Gaming House / Bootcamp Maintenance
  const monthlyWageJt = calcCurrentMonthlyWageBillJt(payroll());
  const wages6MoJt = monthlyWageJt * 6;
  // Backroom staff wages (6 months) + facility upkeep per level (staff.ts)
  const costs = seasonStaffAndFacilityCostJt();
  const upkeepJt = costs.staffJt + costs.facilityJt;

  recordFinanceEntry(
    'EXPENSE',
    wages6MoJt,
    `Total Gaji Skuad 6 Bulan (${fmtJt(monthlyWageJt)}/bln × 6)`,
    `6-Month Squad Wages (${fmtJt(monthlyWageJt)}/mo × 6)`,
    false
  );
  recordFinanceEntry(
    'EXPENSE',
    upkeepJt,
    `Operasional Staff Pelatih & Gaming House / Bootcamp`,
    `Coaching Staff & Gaming House / Bootcamp Upkeep`,
    false
  );

  // Prestige & Fanbase dynamic scaling
  if (intl.amountJt >= 4500) {
    fin.prestige = clamp(fin.prestige + 4, 50, 99);
    fin.fanbase = clamp(fin.fanbase + 5, 40, 100);
  } else if (finalRank === 1) {
    fin.prestige = clamp(fin.prestige + 3, 50, 99);
    fin.fanbase = clamp(fin.fanbase + 4, 40, 100);
  } else if (finalRank <= 3) {
    fin.prestige = clamp(fin.prestige + 1, 50, 99);
    fin.fanbase = clamp(fin.fanbase + 2, 40, 100);
  } else if (finalRank >= 8) {
    fin.prestige = clamp(fin.prestige - 2, 50, 99);
    fin.fanbase = clamp(fin.fanbase - 2, 40, 100);
  }

  // Refresh Transfer Budget cleanly based on balance
  const boostFromProfit = Math.max(0, Math.round((mplPrizeJt + intl.amountJt) * 0.4));
  fin.transferBudgetJt = Math.max(500, Math.min(Math.max(1200, fin.balanceJt), fin.transferBudgetJt + boostFromProfit));

  const netJt = mplPrizeJt + intl.amountJt - wages6MoJt - upkeepJt;
  sendLetter('season_accounts', {
category: 'TRANSFER',
facts: { profit: netJt >= 0 }, details: [`Hadiah MPL (posisi ${finalRank}): ${fmtJt(mplPrizeJt)}`, ...(intl.amountJt ? [`Hadiah internasional: ${fmtJt(intl.amountJt)}`] : []), `Gaji dan operasional: −${fmtJt(wages6MoJt + upkeepJt)}`, `Saldo kas: ${fmtJt(fin.balanceJt)}`, `Anggaran transfer: ${fmtJt(fin.transferBudgetJt)}`],
 titleEn: `Season ${STATE.seasonNum} Financial Settlement`,
 bodyEn: `MPL Prize (#${finalRank}): ${fmtJt(mplPrizeJt)}${intl.amountJt ? ` + Global: ${fmtJt(intl.amountJt)}` : ''} | 6-Mo Wages & Upkeep: -${fmtJt(wages6MoJt + upkeepJt)}. Club Balance: ${fmtJt(fin.balanceJt)} | Off-Season Transfer Budget: ${fmtJt(fin.transferBudgetJt)}.`
});

  return { mplPrizeJt, intlPrizeJt: intl.amountJt, wages6MoJt, upkeepJt, netJt };
}

/** Everything except the wage that speaks for or against staying, as a share of the wage. */
function renewalMood(p: Player, squadRole: SquadRoleType): number {
  const roleOk = squadRole === 'STARTER' || p.rating < 82 || (p.ambition ?? 6) <= 7;
  return (
    ((p.loyalty ?? 6) - 5) * 0.03 +
    (ensureClubFinances().prestige - 75) * 0.005 +
    (roleOk ? 0.08 : -0.18) -
    (p.unhappy ? 0.12 : p.unrest && futureLevel(p) === 'UPSET' ? 0.06 : 0) -
    (p.wantedBy ? 0.1 : 0)
  );
}

/** Monthly wage at which he signs, rounded up. A promised contract is worth what was promised, no less and no more. */
export function renewalAskJt(p: Player, squadRole: SquadRoleType = 'STARTER'): number {
  return promisedWageJt(p) ?? Math.max(10, Math.ceil(calcExpectedWageJt(p) * Math.max(0.6, 0.94 - renewalMood(p, squadRole))));
}

const bonusLabel = (p: Player): string => `Bonus Perpanjangan Kontrak ${p.baseName}`;

/**
 * Signing bonuses already paid since we promised him a contract. Older versions let him sign below the
 * promise, which cost a bonus and settled nothing: that money counts towards the contract that does.
 */
export function bonusCreditJt(p: Player): number {
  const x = promiseOf(p.id);
  if (x?.kind !== 'CONTRACT') return 0;
  const now = STATE.seasonNum || 18;
  const days = new Set<string>();
  for (let d = x.madeOn; d <= today(); d++) [now - 1, now].forEach((s) => days.add(`S${s}, ${formatDate(s, fromAbsDay(s, d))}`));
  return ensureClubFinances()
    .ledger.filter((e) => e.type === 'EXPENSE' && e.labelId.startsWith(`${bonusLabel(p)} (`) && days.has(e.dayLabel))
    .reduce((a, e) => a + e.amountJt, 0);
}

/** What signing him costs at once: 1.1 monthly wages, less what he already received. */
export function renewalBonusJt(p: Player, wageJt: number): number {
  return Math.max(0, Math.round(wageJt * 1.1) - bonusCreditJt(p));
}

export function renewPlayerContract(
  rosterIdx: number,
  wageJt: number,
  seasons: number,
  squadRole: SquadRoleType
): { ok: boolean; msg: string } {
  const p = STATE.roster[rosterIdx];
  if (!p) return { ok: false, msg: L('Pemain tidak ditemukan.', 'Player not found.') };
  if (p.contract?.isLoan) {
    return {
      ok: false,
      msg: L('Kontrak pemain pinjaman tidak bisa diperpanjang. Gunakan opsi beli di akhir musim.', 'Loaned players cannot be renewed directly — trigger Option-to-Buy at season end!')
    };
  }
  const fin = ensureClubFinances();
  const promised = promisedWageJt(p);
  const signingBonusJt = renewalBonusJt(p, wageJt);
  if (signingBonusJt > fin.balanceJt + 500) {
    return { ok: false, msg: L('Kas klub tidak mencukupi untuk bonus perpanjangan kontrak.', 'Insufficient club cash for renewal signing bonus.') };
  }

  p.renewalTalk = STATE.offSeason?.toSeason ?? STATE.seasonNum;
  // The contract we promised is the one thing he still wants to hear about
  if (wantsOut(p) && promised === null) {
    return { ok: false, msg: L(`${p.baseName} ingin pindah dan belum mau membahas kontrak. Bicarakan masa depannya lebih dulu.`, `${p.baseName} wants to leave and will not discuss a contract yet. Talk to him about his future first.`) };
  }

  // Evaluate player acceptance
  const roleOk = squadRole === 'STARTER' || p.rating < 82 || (p.ambition ?? 6) <= 7;
  const ask = renewalAskJt(p, squadRole);

  if (promised !== null && wageJt < promised) {
    return {
      ok: false,
      msg: L(
        `${p.baseName} menolak. Kamu menjanjikan minimal ${fmtJt(promised)}/bln, jadi dia tidak mau menandatangani yang lebih rendah.`,
        `${p.baseName} refuses. You promised at least ${fmtJt(promised)}/mo, so he will not sign for less.`
      )
    };
  }
  if (wageJt < ask) {
    const msg = L(
      `${p.baseName} menolak tawaran ini. Dia meminta minimal ${fmtJt(ask)}/bln${!roleOk ? ', atau jaminan tempat di tim inti' : ''}.`,
      `${p.baseName} rejected the offer. He expects at least ${fmtJt(ask)}/mo${!roleOk ? ' and a Starter role promise' : ''}.`
    );
    return { ok: false, msg };
  }

  const len = clamp(Math.round(seasons), 1, 4);
  const newMarket = calcMarketValueJt(p);
  p.contract = {
    wageMonthlyIDR: Math.round(wageJt) * 1_000_000,
    seasonsLeft: len,
    releaseClauseIDR: Math.round(newMarket * 1.85) * 1_000_000,
    squadRole,
    isLoan: false,
    parentClubId: null,
    optionToBuyIDR: null
  };
  p.salary = Math.round(wageJt);
  p.contractEnd = (STATE.seasonNum || 18) + len;
  p.morale = addMorale(p.morale ?? 74, 8);
  p.unhappy = false;
  p.unhappyReason = undefined;
  p.transferListed = false;
  p.askJt = undefined;
  p.wantedBy = undefined;
  onRenewed(p, Math.round(wageJt));

  recordFinanceEntry(
    'EXPENSE',
    signingBonusJt,
    `${bonusLabel(p)} (${len} Musim)`,
    `Contract Renewal Bonus: ${p.baseName} (${len} Seasons)`,
    false
  );
  sendLetter('contract_renewed', {
category: 'TRANSFER',
slots: { pemain: p.baseName }, chips: [`${fmtJt(wageJt)}/bulan`, `${len} musim`, `Peran: ${squadRole}`, `Bonus ${fmtJt(signingBonusJt)}`, promised !== null && 'Janjimu ditepati', 'Morale naik'],
 titleEn: `Contract Renewed: ${p.baseName} (${len} Seasons)`,
 bodyEn: `${p.baseName} signed a new ${len}-season contract at ${fmtJt(wageJt)}/mo (Role: ${squadRole}, Bonus: ${fmtJt(signingBonusJt)}). Player morale boosted!`
});
  requestRender();
  return {
    ok: true,
    msg: L(`${p.baseName} memperpanjang kontrak ${len} musim (${fmtJt(wageJt)}/bln).`, `✅ ${p.baseName} renewed for ${len} seasons (${fmtJt(wageJt)}/mo)!`)
  };
}
