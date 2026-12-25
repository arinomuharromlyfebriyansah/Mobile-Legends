import type { Player, TaskArea } from '../types';
import { fillEmptyLanes, slotOf } from './lineup';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { acceptBid, activeDeals, endTalks, needsAnswer, promisedExit } from './deals';
import { dealValueJt } from './dealTerms';
import { answerComplaints, openComplaints } from './complaints';
import { expiredPlayers } from './contracts';
import { calcExpectedWageJt, calcMarketValueJt, ensureClubFinances, fmtJt, renewalAskJt, renewPlayerContract } from './financeEngine';
import { sendLetter } from './inboxVoice';
import { answerBid, bidClubName, bidMember, staffBids, stayWageJt } from './staffBids';
import { today } from './payments';
import { promisedWageJt, promises, wantsOut } from './playerFuture';
import { answerBlocked, answerSquad, hasReplacement, isOpenQuestion, questions } from './squadQuestions';
import { askingPriceJt } from './transferList';
import { fillSquad, squadShort } from './todayTasks';
import { returnLoanPlayer, triggerLoanBuyout } from './transferEngine';

/**
 * Matters the manager has handed to his assistant. They never hold "Lanjut": the assistant settles
 * them by fixed, modest rules on their last day and reports what he did in one letter.
 */

export const TASK_AREAS: TaskArea[] = ['BIDS', 'TALKS', 'CONTRACTS', 'LOANS', 'SQUAD', 'PRESS', 'COMPLAINTS', 'CUP', 'SHORT_SQUAD'];

export function isDelegated(area: TaskArea): boolean {
  return (STATE.delegated ?? []).includes(area);
}

export function setDelegated(area: TaskArea, on: boolean): void {
  STATE.delegated = (STATE.delegated ?? []).filter((x) => x !== area);
  if (on) STATE.delegated.push(area);
  // An open invitation goes to him as well
  if (on && area === 'PRESS' && STATE.media?.press) STATE.media.press.done = true;
  requestRender();
}

export function setAllDelegated(on: boolean): void {
  STATE.delegated = on ? [...TASK_AREAS] : [];
  if (on && STATE.media?.press) STATE.media.press.done = true;
  requestRender();
}


/** Bids that end today: sells only who may go and only at a fair price. */
function settleBids(done: string[]): void {
  activeDeals().filter((d) => d.dir === 'OUT' && needsAnswer(d) && d.dueDay <= STATE.calDay).forEach((d) => {
    const p = STATE.roster[slotOf(d.playerId)];
    if (!p) return;
    const mayGo = p.transferListed || wantsOut(p) || promisedExit(d, p);
    const fair = dealValueJt(d.terms, p, STATE.config.franchiseId, d.clubId) >= (p.transferListed ? askingPriceJt(p) : calcMarketValueJt(p)) * 0.95;
    if (mayGo && (fair || promisedExit(d, p)) && acceptBid(d.id).ok) done.push(L(`Menerima tawaran ${d.clubName} untuk ${d.playerName}, ${fmtJt(d.terms.feeJt)}`, `Accepted ${d.clubName}'s bid for ${d.playerName}, ${fmtJt(d.terms.feeJt)}`));
    else {
      endTalks(d.id);
      done.push(L(`Menolak tawaran ${d.clubName} untuk ${d.playerName}`, `Turned down ${d.clubName}'s bid for ${d.playerName}`));
    }
  });
}

function settleTalks(done: string[]): void {
  activeDeals().filter((d) => d.dir === 'IN' && needsAnswer(d) && d.dueDay <= STATE.calDay).forEach((d) => {
    endTalks(d.id);
    done.push(L(`Mengakhiri pembicaraan soal ${d.playerName}`, `Ended the talks about ${d.playerName}`));
  });
}

function settleLoans(done: string[]): void {
  const os = STATE.offSeason;
  if (!os || os.day < os.maxDays) return;
  os.loanReviews.filter((r) => !r.resolved).forEach((r) => {
    const slot = slotOf(r.playerId);
    const p = STATE.roster[slot];
    if (!p) return;
    const buy = slot < 5 && r.optionToBuyJt > 0 && r.optionToBuyJt <= Math.min(calcMarketValueJt(p) * 1.1, ensureClubFinances().transferBudgetJt, ensureClubFinances().balanceJt);
    if (buy) triggerLoanBuyout(r.playerId);
    else returnLoanPlayer(r.playerId);
    done.push(buy ? L(`Membeli ${r.playerName} seharga ${fmtJt(r.optionToBuyJt)}`, `Bought ${r.playerName} for ${fmtJt(r.optionToBuyJt)}`) : L(`Mengembalikan ${r.playerName} ke ${r.parentClubName}`, `Sent ${r.playerName} back to ${r.parentClubName}`));
  });
}

/** Worth a new contract: starters, good reserves and real talents. */
function worthKeeping(p: Player, slot: number): boolean {
  return slot < 5 || p.rating >= 80 || ((p.age ?? 20) <= 20 && (p.potential ?? 0) >= 86);
}

function renew(p: Player, wageJt: number, done: string[]): boolean {
  const slot = slotOf(p.id);
  const ok = renewPlayerContract(slot, wageJt, 2, slot < 5 ? 'STARTER' : 'SUB').ok;
  if (ok) done.push(L(`Memperpanjang ${p.baseName} dua musim, ${fmtJt(wageJt)} per bulan`, `Renewed ${p.baseName} for two seasons, ${fmtJt(wageJt)} a month`));
  return ok;
}

function settleContracts(done: string[]): void {
  promises().filter((x) => x.kind === 'CONTRACT' && x.dueOn === today()).forEach((x) => {
    const slot = slotOf(x.playerId);
    const p = STATE.roster[slot];
    if (p && !renew(p, x.need, done)) done.push(L(`Gagal menepati janji kontrak ${p.baseName}`, `Could not keep the contract promise to ${p.baseName}`));
  });
  const os = STATE.offSeason;
  if (!os || os.day < os.maxDays) return;
  expiredPlayers().forEach((p) => {
    const slot = slotOf(p.id);
    const ask = renewalAskJt(p, slot < 5 ? 'STARTER' : 'SUB');
    const needed = STATE.roster.filter((x) => x && (x === p || !expiredPlayers().includes(x))).length <= 5;
    const fair = promisedWageJt(p) !== null || ask <= calcExpectedWageJt(p) * 1.15;
    if ((needed || (worthKeeping(p, slot) && fair)) && renew(p, ask, done)) return;
    done.push(L(`Tidak memperpanjang ${p.baseName}, dia pergi gratis`, `Did not renew ${p.baseName}, who leaves for free`));
  });
}

/** Clubs after our staff: he pays up to half as much again, otherwise the man may go. */
function settleStaff(done: string[]): void {
  staffBids().filter((b) => b.daysLeft <= 0).forEach((b) => {
    const m = bidMember(b);
    if (!m) return;
    const wage = stayWageJt(b);
    const keep = wage <= m.wageJt * 1.5;
    if (!answerBid(b.id, keep ? 'RAISE' : 'RELEASE').ok) return;
    done.push(keep ? L(`Menaikkan gaji ${m.name} ke ${fmtJt(wage)} per bulan supaya dia bertahan`, `Raised ${m.name}'s wage to ${fmtJt(wage)} a month so that he stays`) : L(`Melepas ${m.name} ke ${bidClubName(b.orgId)}`, `Let ${m.name} go to ${bidClubName(b.orgId)}`));
  });
}

function settleSquad(done: string[]): void {
  questions().filter((q) => isOpenQuestion(q) && q.dueOn <= today()).forEach((q) => {
    const kind = hasReplacement(q) ? 'REPLACEMENT' : q.willing ? 'HIS_WISH' : 'OWN_IT';
    if (answerBlocked(q, kind)) return;
    answerSquad(q.id, kind);
    done.push(L(`Menjelaskan kepergian ${q.soldName} kepada ${q.askerName}`, `Explained ${q.soldName}'s sale to ${q.askerName}`));
  });
}

/** Call before the date changes. Does nothing for matters the manager keeps himself. */
export function settleDelegated(): void {
  if (STATE.config.gameType !== 'CAREER_S18' || !STATE.delegated?.length) return;
  const done: string[] = [];
  if (isDelegated('BIDS')) settleBids(done);
  if (isDelegated('TALKS')) settleTalks(done);
  if (isDelegated('LOANS')) settleLoans(done);
  if (isDelegated('CONTRACTS')) settleContracts(done);
  if (isDelegated('CONTRACTS')) settleStaff(done);
  if (isDelegated('SQUAD')) settleSquad(done);
  if (isDelegated('COMPLAINTS')) {
    // He listens, so nobody feels ignored; the matter itself stays with the coach
    openComplaints().forEach((c) => {
      answerComplaints(c.p.id, c.kind === 'BODY');
      done.push(c.kind === 'BODY' ? L(`Mencatat burnout ${c.p.baseName}, ${c.p.burnoutDays} hari lagi`, `Noted ${c.p.baseName}'s burnout, ${c.p.burnoutDays} days left`) : L(`Mendengarkan keluhan ${c.p.baseName}`, `Heard ${c.p.baseName}'s complaint`));
    });
  }
  if (isDelegated('SHORT_SQUAD')) fillEmptyLanes();
  if (isDelegated('SHORT_SQUAD') && squadShort()) fillSquad().forEach((p) => done.push(L(`Merekrut ${p.baseName} (${p.role}, OVR ${p.rating}) supaya skuad lengkap`, `Signed ${p.baseName} (${p.role}, OVR ${p.rating}) to complete the squad`)));
  if (!done.length) return;
  sendLetter('assistant_report', { category: 'TRANSFER', details: done, titleEn: 'What I Settled Today', bodyEn: done.join('\n') });
}
