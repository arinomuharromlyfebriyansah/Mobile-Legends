import type { AddOnKind, ClubFinanceState, DealTerms, PendingAddOn, Player } from '../types';
import { STATE } from '../core/state';
import { INSTALMENT_DAYS, APPS_TARGET, laterPayments, upfrontJt } from './dealTerms';
import { ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { sendLetter } from './inboxVoice';
import { absDay, formatDate, fromAbsDay } from './seasonCalendar';

/** Money between clubs that is not paid at once: instalments, bonuses and shares of a resale. */

/** Days after the due date on which being late gets worse. */
const FINE_AFTER = 10;
const BAN_AFTER = 30;
const FINE_SHARE = 0.05;
const WARN_DAYS = 7;
const ADDON_DAYS = 7;

let seq = 1;
const newId = (kind: string): string => `${kind}_${STATE.seasonNum}_${STATE.calDay}_${seq++}_${Math.floor(Math.random() * 1e6)}`;

export const today = (): number => absDay(STATE.seasonNum || 18, STATE.calDay);

export const payments = (fin: ClubFinanceState = ensureClubFinances()) => (fin.payments ??= []);
export const pendingAddOns = (fin: ClubFinanceState = ensureClubFinances()) => (fin.addOns ??= []);

export function paymentDate(date: number, full = false): string {
  return formatDate(STATE.seasonNum || 18, fromAbsDay(STATE.seasonNum || 18, date), full);
}

export function owedJt(dir: 'PAY' | 'RECEIVE' = 'PAY'): number {
  return payments().filter((x) => x.dir === dir).reduce((a, x) => a + x.amountJt, 0);
}

/** Book the first payment and plan the rest of a transfer. */
export function bookTransfer(dir: 'PAY' | 'RECEIVE', p: Player, clubName: string, t: DealTerms, buyerClubId: string, season: number): void {
  const first = upfrontJt(t);
  const pay = dir === 'PAY';
  recordFinanceEntry(
    pay ? 'EXPENSE' : 'INCOME',
    first,
    pay ? `Transfer ${p.baseName} dari ${clubName}${t.instalments ? ', uang muka' : ''}` : `Penjualan ${p.baseName} ke ${clubName}${t.instalments ? ', uang muka' : ''}`,
    pay ? `Transfer: ${p.baseName} from ${clubName}${t.instalments ? ', first payment' : ''}` : `Sale: ${p.baseName} to ${clubName}${t.instalments ? ', first payment' : ''}`,
    true
  );
  const later = laterPayments(t);
  later.forEach((amountJt, i) => {
    payments().push({
      id: newId('PAY'),
      dir,
      date: today() + INSTALMENT_DAYS * (i + 1),
      amountJt,
      playerName: p.baseName,
      clubName,
      labelId: `Cicilan ${i + 1} dari ${later.length}`,
      labelEn: `Instalment ${i + 1} of ${later.length}`,
      late: 0
    });
  });
  t.addOns.forEach((a) =>
    pendingAddOns().push({ id: newId('ADD'), dir, kind: a.kind, amountJt: a.amountJt, season, playerId: p.id, playerName: p.baseName, buyerClubId, otherClubName: clubName })
  );
}

/** Collect and pay everything that is due. Run on every new day. */
export function processPayments(): void {
  if (STATE.config.gameType !== 'CAREER_S18' || !STATE.finances) return;
  const fin = ensureClubFinances();
  const now = today();
  [...payments(fin)].sort((a, b) => a.date - b.date).forEach((x) => {
    const daysLate = now - x.date;
    const letter = (topic: string, urgent: boolean, chips: string[], titleEn: string, bodyEn: string): void => {
      sendLetter(topic, { category: 'TRANSFER', urgent, stop: true, key: x.id, slots: { pemain: x.playerName, klub: x.clubName }, chips, titleEn, bodyEn });
    };
    if (daysLate < 0) {
      if (x.dir === 'PAY' && daysLate === -WARN_DAYS && fin.balanceJt < x.amountJt) {
        letter('instalment_soon', true, [`${x.labelId}: ${fmtJt(x.amountJt)}`, `Jatuh tempo ${paymentDate(x.date, true)}`, `Kas ${fmtJt(fin.balanceJt)}`], `Not Enough Cash for ${x.playerName}'s Instalment`, `${fmtJt(x.amountJt)} is due to ${x.clubName} in ${WARN_DAYS} days, and the club has ${fmtJt(fin.balanceJt)}.`);
      }
      return;
    }
    if (x.dir === 'RECEIVE' || fin.balanceJt >= x.amountJt) {
      recordFinanceEntry(x.dir === 'PAY' ? 'EXPENSE' : 'INCOME', x.amountJt, `${x.labelId}, ${x.playerName} (${x.clubName})`, `${x.labelEn}, ${x.playerName} (${x.clubName})`, true);
      fin.payments = payments(fin).filter((y) => y !== x);
      return;
    }
    if (x.late < 1) {
      x.late = 1;
      letter('instalment_late', true, [`${x.labelId}: ${fmtJt(x.amountJt)}`, `Kas ${fmtJt(fin.balanceJt)}`, `Denda ${FINE_SHARE * 100}% setelah ${FINE_AFTER} hari`], `Missed Payment to ${x.clubName}`, `The club could not pay ${fmtJt(x.amountJt)} for ${x.playerName}. A fine follows after ${FINE_AFTER} days, a registration ban after ${BAN_AFTER}.`);
    }
    if (x.late < 2 && daysLate >= FINE_AFTER) {
      x.late = 2;
      const fine = Math.max(5, Math.round(x.amountJt * FINE_SHARE));
      x.amountJt += fine;
      letter('instalment_fine', true, [`Denda ${fmtJt(fine)}`, `Tagihan sekarang ${fmtJt(x.amountJt)}`, `Larangan merekrut setelah ${BAN_AFTER} hari`], `Fined for a Late Payment`, `${x.clubName} are still waiting for ${x.playerName}'s fee. A fine of ${fmtJt(fine)} was added.`);
    }
    if (x.late < 3 && daysLate >= BAN_AFTER) {
      x.late = 3;
      fin.banSeason = STATE.offSeason ? STATE.offSeason.toSeason : (STATE.seasonNum || 18) + 1;
      letter('instalment_ban', true, [`Larangan merekrut pada bursa Season ${fin.banSeason}`, `Tagihan ${fmtJt(x.amountJt)}`], `Registration Ban`, `The league bans the club from signing players in the Season ${fin.banSeason} window over unpaid instalments.`);
    }
  });
}

function addOnMet(a: PendingAddOn): boolean {
  const isBuyer = (id: string, isUser?: boolean): boolean => (isUser ? STATE.config.franchiseId : id) === a.buyerClubId;
  const checks: Record<AddOnKind, () => boolean> = {
    APPS: () => {
      const p = STATE.roster.find((x) => x?.id === a.playerId) ?? STATE.worldPlayers.find((x) => x.id === a.playerId);
      return Boolean(p && p.clubId === a.buyerClubId && (p.gamesPlayed ?? 0) >= APPS_TARGET);
    },
    PLAYOFF: () => Boolean(STATE.playoffs?.seeds.some((x) => isBuyer(x.id, x.isUser))),
    TITLE: () => Boolean(STATE.playoffs?.champion && isBuyer(STATE.playoffs.champion.id, STATE.playoffs.champion.isUser))
  };
  return checks[a.kind]();
}

/** At the end of a season: bonuses whose condition was met become payments, the rest lapse. */
export function settleAddOns(): void {
  if (STATE.config.gameType !== 'CAREER_S18' || !STATE.finances) return;
  const fin = ensureClubFinances();
  const season = STATE.seasonNum || 18;
  const due = pendingAddOns(fin).filter((a) => a.season <= season);
  fin.addOns = pendingAddOns(fin).filter((a) => a.season > season);
  const met = due.filter(addOnMet);
  met.forEach((a) =>
    payments(fin).push({ id: newId('PAY'), dir: a.dir, date: today() + ADDON_DAYS, amountJt: a.amountJt, playerName: a.playerName, clubName: a.otherClubName, labelId: `Add-on: ${addOnLabelId(a.kind)}`, labelEn: `Add-on: ${a.kind}`, late: 0 })
  );
  (['PAY', 'RECEIVE'] as const).forEach((dir) => {
    const list = met.filter((a) => a.dir === dir);
    if (!list.length) return;
    const total = list.reduce((s, a) => s + a.amountJt, 0);
    sendLetter(dir === 'PAY' ? 'addon_out' : 'addon_in', {
      category: 'TRANSFER',
      slots: { pemain: list[0].playerName, klub: list[0].otherClubName },
      facts: { many: list.length > 1 },
      details: list.map((a) => `${a.playerName} (${a.otherClubName}): ${addOnLabelId(a.kind)}, ${fmtJt(a.amountJt)}`),
      chips: [`Total ${fmtJt(total)}`, `${dir === 'PAY' ? 'Dibayar' : 'Diterima'} ${paymentDate(today() + ADDON_DAYS, true)}`],
      titleEn: dir === 'PAY' ? 'Transfer Bonuses Due' : 'Transfer Bonuses Earned',
      bodyEn: list.map((a) => `${a.playerName}: ${a.kind} ${fmtJt(a.amountJt)}`).join(', ')
    });
  });
}

function addOnLabelId(kind: AddOnKind): string {
  return kind === 'APPS' ? `main ${APPS_TARGET} game` : kind === 'PLAYOFF' ? 'lolos playoff' : 'juara MPL ID';
}

/** Share of a sale's profit that goes to the club holding the player's sell-on clause. */
export function sellOnShareJt(p: Player, feeJt: number): number {
  return p.sellOn ? Math.max(0, Math.round(((feeJt - p.sellOn.baseJt) * p.sellOn.pct) / 100)) : 0;
}

/** A player we once sold moves on between two other clubs: our share comes in. */
export function collectSellOn(p: Player, feeJt: number): void {
  const share = p.sellOn?.clubId === STATE.config.franchiseId ? sellOnShareJt(p, feeJt) : 0;
  const pct = p.sellOn?.pct ?? 0;
  p.sellOn = undefined;
  if (share <= 0) return;
  recordFinanceEntry('INCOME', share, `Bagian penjualan berikutnya ${p.baseName} (${pct}%)`, `Sell-on share: ${p.baseName} (${pct}%)`, true);
  sendLetter('sellon_in', { category: 'TRANSFER', slots: { pemain: p.baseName }, chips: [`Terjual ${fmtJt(feeJt)}`, `Bagian kita ${fmtJt(share)}`], titleEn: `Sell-On Fee: ${p.baseName}`, bodyEn: `${p.baseName} was sold again for ${fmtJt(feeJt)}. Your ${pct}% of the profit is ${fmtJt(share)}.` });
}
