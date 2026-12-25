import type { Player, TaskArea, TransferDeal } from '../types';
import { emptyLanes, fillEmptyLanes, LANES, slotOf, squadCount } from './lineup';
import { LIST_SIZE, listDue } from './mplList';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile } from '../data/clubs';
import { isDelegated } from './assistantDesk';
import { ignoreComplaint, openComplaints } from './complaints';
import { expiredPlayers } from './contracts';
import { activeDeals, endTalks, getDeal, needsAnswer } from './deals';
import { fmtJt } from './financeEngine';
import { skipPressConference } from './media';
import { markInboxRead } from './lockerRoom';
import { validateRosterAddImportQuota } from './ovr';
import { today } from './payments';
import { causeText, futureLevel, levelLabel, promises, promiseTitle } from './playerFuture';
import { promoteFromAcademy, signWorldPlayer } from './season';
import { registrationOpen, todayUserMatch } from './seasonFlow';
import { isOpenQuestion, questions } from './squadQuestions';
import { answerBid, bidClubName, bidMember, canHold, staffBids } from './staffBids';
import { returnLoanPlayer } from './transferEngine';

/**
 * What holds the "Lanjut" button today. Only things whose last day is today, a race that has just
 * begun, the press after a match or before a big one, complaints of our players, and rare warnings. Everything else is a mark in the inbox. Rule: every task can be
 * passed with a clear choice; the one that cannot (fewer than five players) has a way out that
 * always works (fillSquad).
 */

export type TaskKind = 'SHORT_SQUAD' | 'REGISTER' | 'LINEUP' | 'RACE' | 'DEAL' | 'LOAN' | 'CONTRACT' | 'CUP' | 'PROMISE' | 'SQUAD' | 'PRESS' | 'COMPLAINT' | 'STAFF' | 'NOTICE';

export interface TodayTask {
  id: string;
  kind: TaskKind;
  title: string;
  detail: string;
  /** Letter that holds the decision. */
  msgId?: string;
  /** Squad slot the task is about. */
  slot?: number;
  playerId?: string;
  /** Name of the choice that lets it pass; absent when it cannot be passed. */
  pass?: string;
}

/** Last pre-season day: advancing past it simulates an unplayed cup. */
const CUP_LAST_DAY = 6;

const career = (): boolean => STATE.config.gameType === 'CAREER_S18';
const name = (club: string): string => club.replace(/ \(S\d+\)$/, '');
const letterOf = (test: (m: (typeof STATE.inbox)[number]) => boolean): string | undefined => (STATE.inbox ?? []).find(test)?.id;

function passed(id: string): boolean {
  return STATE.passedTasks?.day === today() && STATE.passedTasks.ids.includes(id);
}

function setPassed(id: string): void {
  if (STATE.passedTasks?.day !== today()) STATE.passedTasks = { day: today(), ids: [] };
  STATE.passedTasks!.ids.push(id);
}

/** Our league, knockout or cup game is still to be played today. */
const matchToday = (): boolean => todayUserMatch() !== null;

/** Too few players to take part in a match, and no open window to solve it at leisure. */
export function squadShort(): boolean {
  return career() && !registrationOpen() && !STATE.jobMarket && !STATE.summary && squadCount() < LANES;
}

function dealTask(d: TransferDeal): TodayTask | null {
  if (!needsAnswer(d)) return null;
  const msgId = letterOf((m) => m.dealId === d.id);
  const club = name(d.clubName);
  const base = { msgId, playerId: d.playerId };
  if (d.dueDay > STATE.calDay) {
    if (!d.rivalClub || d.dir !== 'IN' || d.raceDay !== STATE.calDay) return null;
    return {
      ...base,
      id: `race:${d.id}:${d.rivalClub.valueJt}`,
      kind: 'RACE',
      title: L(`${name(d.rivalClub.clubName)} ikut mengejar ${d.playerName}`, `${name(d.rivalClub.clubName)} are after ${d.playerName} too`),
      detail: L(`Tawaran mereka ${fmtJt(d.rivalClub.valueJt)}. Waktumu ${d.dueDay - STATE.calDay} hari.`, `Their bid is ${fmtJt(d.rivalClub.valueJt)}. You have ${d.dueDay - STATE.calDay} days.`),
      pass: L('Pikirkan dulu', 'Think it over')
    };
  }
  const id = `deal:${d.id}`;
  if (d.dir === 'OUT') {
    const fee = d.mode === 'LOAN' ? (d.loan?.feeJt ?? 0) : d.terms.feeJt;
    return { ...base, id, kind: 'DEAL', title: L(`Tawaran ${club} untuk ${d.playerName}`, `${club}'s bid for ${d.playerName}`), detail: L(`${fmtJt(fee)}, berakhir hari ini.`, `${fmtJt(fee)}, ends today.`), pass: L('Tolak', 'Reject') };
  }
  const atClub = d.stage === 'CLUB_REPLY';
  return {
    ...base,
    id,
    kind: 'DEAL',
    title: d.rivalClub
      ? L(`Perebutan ${d.playerName} dengan ${name(d.rivalClub.clubName)}`, `The race with ${name(d.rivalClub.clubName)} for ${d.playerName}`)
      : atClub
        ? L(`Balasan ${club} soal ${d.playerName}`, `${club}'s reply about ${d.playerName}`)
        : L(`Kontrak ${d.playerName}`, `${d.playerName}'s contract`),
    detail: d.rivalClub ? L('Tanpa jawaban hari ini, dia pindah ke sana.', 'Without an answer today he goes there.') : L('Pembicaraan berakhir hari ini.', 'The talks end today.'),
    pass: d.rivalClub ? L('Mundur', 'Drop out') : L('Akhiri', 'End talks')
  };
}

/** The assistant takes care of it. Rare warnings always come to the manager. */
function delegated(t: TodayTask): boolean {
  const deal = t.playerId ? activeDeals().find((d) => d.playerId === t.playerId) : null;
  const area: Record<Exclude<TaskKind, 'NOTICE' | 'REGISTER' | 'STAFF'>, TaskArea> = {
    SHORT_SQUAD: 'SHORT_SQUAD',
    LINEUP: 'SHORT_SQUAD',
    RACE: 'TALKS',
    DEAL: deal?.dir === 'OUT' ? 'BIDS' : 'TALKS',
    LOAN: 'LOANS',
    CONTRACT: 'CONTRACTS',
    PROMISE: 'CONTRACTS',
    SQUAD: 'SQUAD',
    PRESS: 'PRESS',
    COMPLAINT: 'COMPLAINTS',
    CUP: 'CUP'
  };
  return t.kind !== 'NOTICE' && t.kind !== 'REGISTER' && t.kind !== 'STAFF' && isDelegated(area[t.kind]);
}

/** Everything that holds the button today, the most serious first. */
export function todayTasks(): TodayTask[] {
  if (!career() || STATE.screen !== 'SEASON' || STATE.jobMarket) return [];
  const out: TodayTask[] = [];
  if (squadShort()) {
    out.push({
      id: 'short',
      kind: 'SHORT_SQUAD',
      title: L(`Skuadmu hanya ${squadCount()} pemain`, `You only have ${squadCount()} players`),
      detail: L('Tim butuh lima pemain untuk bertanding.', 'The team needs five players to compete.')
    });
  } else if (emptyLanes().length && matchToday()) {
    const lanes = emptyLanes().join(', ');
    out.push({
      id: 'lineup',
      kind: 'LINEUP',
      title: L(`Lane ${lanes} belum ada pemainnya`, `Nobody plays ${lanes}`),
      detail: L('Hari ini ada laga. Pilih pemain di Taktik, atau biarkan asisten memasang cadangan terbaik.', 'There is a match today. Pick someone in Tactics, or let the assistant field the best reserve.'),
      pass: L('Asisten yang isi', 'Assistant fills it')
    });
  }
  // The league does not start without our list, and nobody hands it in for the manager
  if (listDue() && !squadShort()) {
    out.push({
      id: 'register',
      kind: 'REGISTER',
      title: L('Daftarkan roster MPL', 'Register your MPL roster'),
      detail: L(`Hari ini batas pendaftaran. Pilih maksimal ${LIST_SIZE} pemain, sisanya bermain di MDL.`, `Lists are due today. Pick up to ${LIST_SIZE} players, the others play in the MDL.`)
    });
  }
  const deals = activeDeals().map(dealTask).filter((t): t is TodayTask => Boolean(t));
  out.push(...deals.sort((a, b) => Number(b.kind === 'RACE') - Number(a.kind === 'RACE')));

  const os = STATE.offSeason;
  if (os && os.day >= os.maxDays) {
    const left = squadCount() - os.loanReviews.filter((r) => !r.resolved).length;
    os.loanReviews.filter((r) => !r.resolved && STATE.roster.some((p) => p?.id === r.playerId)).forEach((r) =>
      out.push({
        id: `loan:${r.playerId}`,
        kind: 'LOAN',
        title: L(`Pinjaman ${r.playerName} berakhir`, `${r.playerName}'s loan is over`),
        detail: `${r.optionToBuyJt > 0 ? L(`Opsi beli ${fmtJt(r.optionToBuyJt)}, hanya sampai hari ini.`, `Option to buy for ${fmtJt(r.optionToBuyJt)}, today only.`) : L(`Dia kembali ke ${name(r.parentClubName)}.`, `He goes back to ${name(r.parentClubName)}.`)}${left < LANES ? L(` Tanpa pemain pinjaman, skuad tinggal ${left}.`, ` Without the loans the squad is down to ${left}.`) : ''}`,
        msgId: letterOf((m) => m.loanPlayerId === r.playerId),
        playerId: r.playerId,
        pass: L('Kembalikan', 'Send back')
      })
    );
  }

  if (os && os.day >= os.maxDays) {
    const gone = expiredPlayers();
    const left = squadCount() - gone.length - os.loanReviews.filter((r) => !r.resolved).length;
    gone.forEach((p) =>
      out.push({
        id: `contract:${p.id}`,
        kind: 'CONTRACT',
        title: L(`Kontrak ${p.baseName} habis`, `${p.baseName}'s contract is over`),
        detail: `${L(`${p.role}, OVR ${p.rating}. Dia pergi gratis malam ini.`, `${p.role}, OVR ${p.rating}. He leaves for free tonight.`)}${left < LANES ? L(` Skuad bisa tinggal ${left} pemain.`, ` The squad could be down to ${left} players.`) : ''}`,
        slot: STATE.roster.findIndex((x) => x?.id === p.id),
        playerId: p.id,
        pass: L('Lepas', 'Let him go')
      })
    );
  }

  promises().filter((x) => x.kind === 'CONTRACT' && x.dueOn === today()).forEach((x) => {
    const slot = STATE.roster.findIndex((p) => p?.id === x.playerId);
    if (slot < 0) return;
    out.push({
      id: `promise:${x.id}:${x.dueOn}`,
      kind: 'PROMISE',
      title: L(`Janji kontrak untuk ${x.playerName}`, `The contract you promised ${x.playerName}`),
      detail: x.grace ? L(`${promiseTitle(x)}. Lewat hari ini, janji dianggap dilanggar.`, `${promiseTitle(x)}. After today the promise is broken.`) : L(`${promiseTitle(x)}. Lewat hari ini, dia hanya memberi waktu dua pekan lagi.`, `${promiseTitle(x)}. After today he gives you two more weeks.`),
      slot,
      playerId: x.playerId,
      pass: L('Biarkan lewat', 'Let it pass')
    });
  });

  // A teammate's question is put on the day it comes and once more on its last day
  const asked = (id: string): boolean => (STATE.inbox ?? []).some((m) => m.squadQuestionId === id && m.complaint && !m.complaint.done);
  questions().filter((q) => isOpenQuestion(q) && q.dueOn > today() && asked(q.id)).forEach((q) =>
    out.push({
      id: `ask:${q.id}`,
      kind: 'SQUAD',
      title: L(`${q.askerName} menanyakan kepergian ${q.soldName}`, `${q.askerName} asks about ${q.soldName}'s sale`),
      detail: L(`Kamu punya ${q.dueOn - today()} hari untuk menjawab.`, `You have ${q.dueOn - today()} days to answer.`),
      msgId: letterOf((m) => m.squadQuestionId === q.id),
      pass: L('Nanti saja', 'Later')
    })
  );
  questions().filter((q) => isOpenQuestion(q) && q.dueOn === today()).forEach((q) =>
    out.push({
      id: `squad:${q.id}`,
      kind: 'SQUAD',
      title: L(`${q.askerName} menunggu jawabanmu`, `${q.askerName} is waiting for your answer`),
      detail: L(`Dia bertanya kenapa ${q.soldName} dijual. Diam menurunkan morale skuad.`, `He asked why ${q.soldName} was sold. Silence costs squad morale.`),
      msgId: letterOf((m) => m.squadQuestionId === q.id),
      pass: L('Tidak menjawab', 'Say nothing')
    })
  );

  if (!os && STATE.calDay === CUP_LAST_DAY && STATE.preSeasonCup && STATE.preSeasonCup.status !== 'COMPLETED') {
    const final = STATE.preSeasonCup.status === 'SEMI_DONE';
    out.push({
      id: 'cup',
      kind: 'CUP',
      title: final ? L('Final Pre-Season Cup', 'Pre-Season Cup final') : L('Semifinal Pre-Season Cup', 'Pre-Season Cup semifinal'),
      detail: L('Ini hari terakhir turnamen pramusim.', 'This is the last day of the pre-season tournament.'),
      pass: L('Simulasikan', 'Simulate')
    });
  }

  staffBids().filter((b) => b.daysLeft <= 0).forEach((b) => {
    const m = bidMember(b);
    if (!m) return;
    const held = canHold(m);
    out.push({
      id: `staff:${b.id}`,
      kind: 'STAFF',
      title: L(`${bidClubName(b.orgId)} menunggu jawaban soal ${m.name}`, `${bidClubName(b.orgId)} want an answer about ${m.name}`),
      detail: held ? L('Hari ini hari terakhir. Tanpa jawaban dia tetap di sini, tetapi kecewa.', 'This is the last day. Without an answer he stays, but unhappily.') : L('Hari ini hari terakhir. Kontraknya habis, jadi tanpa jawaban dia pergi.', 'This is the last day. His contract is over, so without an answer he leaves.'),
      msgId: letterOf((x) => x.staffBidId === b.id),
      pass: held ? L('Tahan dia', 'Hold him') : L('Lepas', 'Let him go')
    });
  });

  openComplaints().forEach((c) => {
    const morale = Math.round(c.p.morale ?? 74);
    const about: Record<typeof c.kind, [string, string]> = {
      FUTURE: [`${c.p.baseName} ${futureLevel(c.p) === 'WANTS_OUT' ? 'meminta pindah' : futureLevel(c.p) === 'UPSET' ? 'kecewa' : 'gelisah'}`, `${c.p.baseName}: ${levelLabel(futureLevel(c.p)).toLowerCase()}`],
      BENCH: [`${c.p.baseName} mengeluhkan menit bermainnya`, `${c.p.baseName} complains about his minutes`],
      CLASH: [`${c.p.baseName} tersinggung setelah berbicara denganmu`, `${c.p.baseName} is upset after your talk`],
      PROMISE: [`${c.p.baseName} menagih janjimu`, `${c.p.baseName} reminds you of your promise`],
      BODY: [`${c.p.baseName} burnout`, `${c.p.baseName} is burnt out`],
      SQUAD: ['', '']
    };
    out.push({
      id: `complaint:${c.msg.id}`,
      kind: 'COMPLAINT',
      title: L(...about[c.kind]),
      detail:
        c.kind === 'BODY'
          ? L(`Kekuatannya turun selama ${c.p.burnoutDays} hari, dan dia masih di susunan utama.`, `Weaker for ${c.p.burnoutDays} days, and still in the first five.`)
          : L(`${c.kind === 'FUTURE' ? `${causeText(c.p)}. ` : ''}Morale ${morale}. Bila dibiarkan, hubungannya denganmu ikut turun.`, `${c.kind === 'FUTURE' ? `${causeText(c.p)}. ` : ''}Morale ${morale}. Left alone, his relationship with you suffers.`),
      msgId: c.msg.id,
      slot: c.slot,
      playerId: c.p.id,
      pass: c.kind === 'BODY' ? L('Tetap mainkan', 'Play him anyway') : L('Biarkan', 'Leave it')
    });
  });

  const conf = STATE.media?.press;
  if (conf && !conf.done && !os) {
    const left = conf.questions.filter((q) => !conf.answered[q.id]).length;
    out.push({
      id: `press:${conf.kind}:${conf.oppId}:${conf.day}`,
      kind: 'PRESS',
      title: conf.kind === 'PRE' ? L(`Wawancara sebelum laga melawan ${conf.oppShort}`, `Interview before the ${conf.oppShort} match`) : L(`Wawancara setelah laga melawan ${conf.oppShort}`, `Interview after the ${conf.oppShort} match`),
      detail: L(`${left} pertanyaan menunggu, hanya hari ini. Bila asisten yang hadir, hubungan media turun.`, `${left} questions waiting, today only. If your assistant goes, media relations dip.`),
      msgId: letterOf((m) => /Press Conference/.test(m.titleEn)),
      pass: L('Kirim asisten', 'Send assistant')
    });
  }

  (STATE.inbox ?? []).filter((m) => m.stop && !m.read).forEach((m) =>
    out.push({ id: `note:${m.id}`, kind: 'NOTICE', title: L(m.titleId, m.titleEn), detail: L('Peringatan penting. Bacalah sebelum melanjutkan.', 'An important warning. Read it before you go on.'), msgId: m.id, pass: L('Mengerti', 'Understood') })
  );
  return out.filter((t) => !passed(t.id) && !delegated(t));
}

/** Let a task pass with its stated choice. Never works on a squad that is too small. */
export function passTask(id: string): void {
  const t = todayTasks().find((x) => x.id === id);
  if (!t || !t.pass) return;
  if (t.kind === 'LINEUP') fillEmptyLanes();
  else if (t.kind === 'DEAL') {
    const d = getDeal(id.slice('deal:'.length));
    if (d) endTalks(d.id);
  } else if (t.kind === 'LOAN') returnLoanPlayer(t.playerId!);
  else if (t.kind === 'COMPLAINT') {
    const c = openComplaints().find((x) => x.msg.id === t.msgId);
    if (c) ignoreComplaint(c);
  } else if (id.startsWith('ask:')) {
    const m = STATE.inbox.find((x) => x.id === t.msgId);
    if (m?.complaint) m.complaint.done = true;
  } else if (t.kind === 'STAFF') {
    const b = staffBids().find((x) => `staff:${x.id}` === id);
    const m = b && bidMember(b);
    if (b && m) answerBid(b.id, canHold(m) ? 'HOLD' : 'RELEASE');
  } else if (t.kind === 'PRESS') skipPressConference();
  else if (t.kind === 'NOTICE') markInboxRead(t.msgId!);
  // The rest runs out by itself on the next day
  else setPassed(id);
  requestRender();
}

/** The assistant fills the squad to five: own academy first, then a modest free agent. */
export function fillSquad(): Player[] {
  const before = new Set(STATE.roster.map((p) => p?.id));
  const academy = getS18ClubProfile(STATE.config.franchiseId).academyId;
  for (let guard = 0; squadCount() < LANES && guard < LANES * 2; guard++) {
    const roles = new Set(STATE.roster.map((p) => p?.role));
    const usable = STATE.worldPlayers.filter((p) => !(p.tier === 'LFT' && p.movedFor === STATE.seasonNum) && slotOf(p.id) < 0 && validateRosterAddImportQuota(STATE.roster, p, null).ok);
    // Fits a missing role first; then close to the level of a decent reserve, not a hidden star
    const best = (xs: Player[]): Player | undefined => [...xs].sort((a, b) => Number(roles.has(a.role)) - Number(roles.has(b.role)) || Math.abs(a.rating - 77) - Math.abs(b.rating - 77))[0];
    const young = best(usable.filter((p) => p.clubId === academy));
    const free = best(usable.filter((p) => p.tier === 'LFT'));
    const size = squadCount();
    if (young && (!roles.has(young.role) || !free)) promoteFromAcademy(young.id);
    if (squadCount() === size && free) signWorldPlayer(free.id);
    if (squadCount() === size) {
      // Nobody is free and the call-ups are used: the league allows an amateur from the MDL
      const last = best(usable.filter((p) => p.tier === 'MDL'));
      if (!last) break;
      last.tier = 'LFT';
      signWorldPlayer(last.id);
    }
  }
  fillEmptyLanes();
  return STATE.roster.filter((p): p is Player => Boolean(p && !before.has(p.id)));
}
