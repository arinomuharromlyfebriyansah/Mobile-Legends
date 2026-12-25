import type { ClubStaffState, StaffBid, StaffMember } from '../types';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { MDL_CLUBS } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { abilityAs } from '../data/staff/staffDatabase';
import { aiCanPay, aiTransferFee } from './aiBudget';
import { asHeadCoach, coachRep, getClubHeadCoach, getMdlHeadCoach, seatStaffAsHeadCoach, ensureCoachCarousel } from './coachCarousel';
import { ensureClubFinances, fmtJt, recordFinanceEntry } from './financeEngine';
import { sendLetter } from './inboxVoice';
import { lastSeason, staffInfo } from './staffCareer';
import { buyoutFor, clubPull, ensureClubStaff, leaveStaffJob, seasonsLeft, STAFF_MAX, staffRoleLabel, staffSeason, staffWageJt } from './staff';

/**
 * Other clubs want our staff: for the same post, or as head coach. The manager keeps somebody by paying more,
 * keeps him against his will, or lets him go for the same compensation we pay when we hire from a club.
 */

export const BID_DAYS = 4;
/** Clubs that come for our people in one season, and never twice for the same person. */
export const BIDS_PER_SEASON = 2;
/** Somebody who had to stay works below his level for this long. */
export const UPSET_DAYS = 45;
export const UPSET_LOSS = 2;

/** Chance per day, in the window and during the season, given that somebody is interested at all. */
const DAILY = { HEAD: 0.035, WINDOW: 0.02, SEASON: 0.007 };
/** How far money has to go beyond the bid to make up for a chair as head coach. */
const HEAD_FACTOR = { MDL: 1.25, MPL: 1.6 };

export const bidClubName = (org: string): string => (MDL_CLUBS.find((c) => c.id === org)?.name ?? getS18ClubProfile(org).name).replace(/ \(S\d+\)$/, '');
export const isMdlClub = (org: string): boolean => MDL_CLUBS.some((c) => c.id === org);
export const bidFor = (staffId: string): StaffBid | undefined => STATE.clubStaff?.bids?.find((b) => b.staffId === staffId);
export const staffBids = (): StaffBid[] => STATE.clubStaff?.bids ?? [];
export const bidMember = (b: StaffBid): StaffMember | undefined => STATE.clubStaff?.members.find((m) => m.id === b.staffId);

/** What he wants for staying: as much as the other club pays, and more when the bid is a chair as head coach. */
export function stayWageJt(b: StaffBid): number {
  const now = bidMember(b)?.wageJt ?? 0;
  return Math.max(now + 1, Math.ceil(b.wageJt * (b.post === 'HEAD' ? HEAD_FACTOR[isMdlClub(b.orgId) ? 'MDL' : 'MPL'] : 1)));
}
/** Whoever stays for more money signs for the season after this contract, at least two in all. */
export const stayUntil = (m: StaffMember): number => Math.max((m.until ?? 0) + 1, staffSeason() + 1);
/** With his contract over nobody can stop him. */
export const canHold = (m: StaffMember): boolean => seasonsLeft(m) > 0;

interface Interest {
  m: StaffMember;
  orgId: string;
  post: StaffBid['post'];
  weight: number;
}

/** The chair another club would give him: the weakest of its people in the post, or an empty one. */
function rivalSeat(st: ClubStaffState, orgId: string, m: StaffMember): { out?: StaffMember; gain: number } {
  const list = (st.league?.[orgId] ?? []).filter((x) => x.role === m.role).sort((a, b) => a.ability - b.ability);
  return list.length ? { out: list[0], gain: m.ability - list[0].ability } : { gain: m.ability - 6 };
}

function interests(st: ClubStaffState): Interest[] {
  const log = st.bidLog?.season === staffSeason() ? st.bidLog.ids : [];
  const ours = getS18ClubProfile(st.orgId);
  const prestige = ensureClubFinances().prestige;
  const out: Interest[] = [];
  const cc = ensureCoachCarousel();
  // A chair that changed hands since the season ended is not given away again
  const fresh = (org: string): boolean => cc.history.some((e) => e.toOrgId === org && e.season >= staffSeason() - 1);
  st.members
    // Somebody we signed for this season has only just made his choice
    .filter((m) => !log.includes(m.id) && lastSeason(m.id) === undefined && m.signedIn !== staffSeason() && !m.talk)
    .forEach((m) => {
      S18_CLUBS.filter((c) => c.orgId !== st.orgId).forEach((c) => {
        const { gain } = rivalSeat(st, c.orgId, m);
        // Nobody steps down for the same work
        if (gain >= 2 && m.ability <= clubPull(c.orgId) && c.prestige >= prestige - 10 && aiCanPay(c.orgId, buyoutFor(m))) out.push({ m, orgId: c.orgId, post: m.role, weight: gain * (m.ability / 10) });
      });
      if (!STATE.offSeason || (m.role !== 'ASSISTANT' && m.role !== 'ANALYST') || !staffInfo(m.id)?.real) return;
      const rep = coachRep(asHeadCoach(m.id));
      S18_CLUBS.filter((c) => c.orgId !== st.orgId && !fresh(c.orgId)).forEach((c) => {
        const coach = getClubHeadCoach(c.orgId);
        if (coach && !coach.isUser && rep > coachRep(coach) && rep >= c.prestige - 26 && aiCanPay(c.orgId, buyoutFor(m))) out.push({ m, orgId: c.orgId, post: 'HEAD', weight: 6 + rep - coachRep(coach) });
      });
      MDL_CLUBS.filter((c) => c.id !== ours.academyId && c.parentOrgId !== st.orgId && !fresh(c.id)).forEach((c) => {
        const coach = getMdlHeadCoach(c.id);
        if (coach && rep >= coachRep(coach) + 5) out.push({ m, orgId: c.id, post: 'HEAD', weight: 1 + (rep - coachRep(coach)) / 10 });
      });
    });
  return out;
}

const draw = (st: ClubStaffState): (() => number) => {
  st.draws = (st.draws ?? 0) + 1;
  return hashSeed(`STAFFBID_${STATE.seed || 'X'}_${st.orgId}_${st.draws}`);
};

/** What the other club pays him per month. */
const offeredWageJt = (m: StaffMember, post: StaffBid['post'], r: number): number => {
  const x = staffInfo(m.id);
  const level = post === 'HEAD' && x ? Math.max(m.ability, abilityAs(x, 'HEAD')) : m.ability;
  return Math.max(m.wageJt + 1, Math.round(staffWageJt(level) * (1.15 + r * 0.25)));
};

export function placeBid(st: ClubStaffState, m: StaffMember, orgId: string, post: StaffBid['post'], r: number): StaffBid {
  const bid: StaffBid = { id: `SB_${st.draws ?? 0}_${m.id}`, staffId: m.id, staffName: m.name, orgId, post, wageJt: offeredWageJt(m, post, r), daysLeft: BID_DAYS };
  (st.bids ??= []).push(bid);
  if (st.bidLog?.season !== staffSeason()) st.bidLog = { season: staffSeason(), ids: [] };
  st.bidLog.ids.push(m.id);
  const head = post === 'HEAD';
  sendLetter('staff_bid', {
    category: 'BOARD',
    urgent: true,
    key: m.id,
    facts: { head, over: !canHold(m) },
    staffBidId: bid.id,
    slots: { staf: m.name, klub: bidClubName(orgId), posisi: staffRoleLabel(m.role).toLowerCase() },
    chips: [`Gaji tawaran ${fmtJt(bid.wageJt)}/bln`, `Gaji sekarang ${fmtJt(m.wageJt)}/bln`, buyoutFor(m) > 0 && `Kompensasi ${fmtJt(buyoutFor(m))}`],
    titleEn: `${bidClubName(orgId)} Want ${m.name}`,
    bodyEn: head ? `They offer ${m.name} the chair of head coach. He would like to know what you think.` : `They offer ${m.name} the same job for more money. He would like to know what you think.`
  });
  return bid;
}

export type BidAnswer = 'RAISE' | 'HOLD' | 'RELEASE';

export function answerBid(id: string, answer: BidAnswer): { ok: boolean; reason?: string } {
  const st = ensureClubStaff();
  const b = st.bids?.find((x) => x.id === id);
  const m = b && bidMember(b);
  if (!b || !m) return { ok: false, reason: L('Tawaran ini sudah tidak berlaku.', 'This bid is no longer open.') };
  if (answer === 'HOLD' && !canHold(m)) return { ok: false, reason: L('Kontraknya sudah habis, jadi dia tidak bisa ditahan.', 'The contract is over, so he cannot be held.') };
  st.bids = st.bids!.filter((x) => x.id !== id);
  if (answer === 'RAISE') Object.assign(m, { wageJt: stayWageJt(b), until: stayUntil(m), signedIn: staffSeason(), upsetDays: undefined, heldBack: undefined });
  else if (answer === 'HOLD') Object.assign(m, { upsetDays: UPSET_DAYS, heldBack: true });
  else sendOff(st, b, m);
  (st.bidsDone ??= []).unshift({ id, answer });
  st.bidsDone = st.bidsDone.slice(0, 6);
  requestRender();
  return { ok: true };
}

function sendOff(st: ClubStaffState, b: StaffBid, m: StaffMember): void {
  const fee = buyoutFor(m);
  if (fee) recordFinanceEntry('INCOME', fee, `Kompensasi staf dari ${bidClubName(b.orgId)}: ${m.name}`, `Staff compensation from ${bidClubName(b.orgId)}: ${m.name}`, true);
  aiTransferFee(isMdlClub(b.orgId) ? MDL_CLUBS.find((c) => c.id === b.orgId)?.parentOrgId : b.orgId, null, fee);
  if (b.post === 'HEAD') {
    seatStaffAsHeadCoach(b.orgId, m.id, st.orgId);
    return;
  }
  const list = st.league?.[b.orgId] ?? [];
  const full = list.filter((x) => x.role === m.role).length >= STAFF_MAX[m.role];
  const { out } = rivalSeat(st, b.orgId, m);
  leaveStaffJob(m.id);
  st.league![b.orgId] = [
    ...list.filter((x) => !full || x.id !== out?.id),
    { ...m, wageJt: b.wageJt, clubId: b.orgId, joinedSeason: STATE.seasonNum || 18, until: staffSeason() + 1, signedIn: undefined, talk: undefined, coldDays: undefined, upsetDays: undefined, heldBack: undefined }
  ];
}

/** Every day: anger fades, open bids run out and now and then a new one comes. */
export function bidsTick(st: ClubStaffState, days: number): void {
  st.members.forEach((m) => (m.upsetDays = Math.max(0, (m.upsetDays ?? 0) - days) || undefined));
  st.bids = (st.bids ?? []).filter((b) => bidMember(b));
  st.bids.forEach((b) => (b.daysLeft -= days));
  st.bids
    .filter((b) => b.daysLeft < 0)
    .forEach((b) => {
      // Without our word he stays, unless his contract is over
      const m = bidMember(b)!;
      const stays = canHold(m);
      answerBid(b.id, stays ? 'HOLD' : 'RELEASE');
      sendLetter('staff_bid_over', {
        category: 'BOARD',
        key: b.staffId,
        facts: { gone: !stays },
        slots: { staf: b.staffName, klub: bidClubName(b.orgId) },
        titleEn: stays ? `${b.staffName} Stays, Unhappily` : `${b.staffName} Has Left`,
        bodyEn: stays ? 'You did not answer the bid in time, so the other club withdrew. He had hoped for a word from you.' : 'You did not answer the bid in time and his contract was over, so he went.'
      });
    });
  const done = st.bidLog?.season === staffSeason() ? st.bidLog.ids.length : 0;
  if (st.bids.length || done >= BIDS_PER_SEASON) return;
  const os = STATE.offSeason;
  // The first days belong to the manager, and nothing new comes when a window is about to close
  if (os ? os.day < 3 || os.maxDays - os.day <= BID_DAYS : STATE.calDay < 14) return;
  const rng = draw(st);
  const roll = rng();
  if (roll > 1 - (1 - DAILY.HEAD) ** days) return;
  const all = interests(st);
  const list = all.filter((x) => roll < 1 - (1 - (x.post === 'HEAD' ? DAILY.HEAD : os ? DAILY.WINDOW : DAILY.SEASON)) ** days);
  if (!list.length) return;
  let r = rng() * list.reduce((a, x) => a + x.weight, 0);
  const pick = list.find((x) => (r -= x.weight) <= 0) ?? list[list.length - 1];
  placeBid(st, pick.m, pick.orgId, pick.post, clamp(rng(), 0, 1));
}
