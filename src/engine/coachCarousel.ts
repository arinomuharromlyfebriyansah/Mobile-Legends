/**
 * Coach Carousel — "Efek Domino" pergantian pelatih kepala MPL ID.
 *
 * Saat manajer (user) mengambil alih sebuah klub, pelatih lama tergeser. Pelatih
 * tersebut bisa (a) mengisi kursi kosong klub lain, (b) "membajak" kursi pelatih
 * klub lain sehingga pelatih klub itu ikut tergeser (rantai berlanjut), atau
 * (c) menganggur sebagai Free Agent. Klub yang kosong merekrut free agent,
 * membajak pelatih klub yang lebih kecil (rantai berlanjut), atau
 * mempromosikan asisten pelatihnya.
 *
 * Engine only: no HTML, no CSS.
 */
import type {
  Coach,
  CoachCarouselState,
  CoachMoveEvent,
  CoachMoveKind,
  ManagerProfile,
  Team
} from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { COACHES } from '../data/rosters';
import { pushInboxMessage } from './lockerRoom';

export const USER_COACH_ID = 'USER';

const PHILOSOPHY_TAG: Record<Coach['perkId'], { tag: string; id: string; en: string }> = {
  PLAYOFF: { tag: 'Big Game Manager', id: '+4.5 Power khusus di babak Playoff & Turnamen Internasional', en: '+4.5 Team Power in Playoffs & International Championship' },
  FLEX: { tag: 'Role Architect', id: 'Mengurangi penalti salah role dari -10 menjadi hanya -5', en: 'Cuts Out-of-Role penalty in half (from -10 down to -5)' },
  CHEM: { tag: 'Chemistry Guru', id: 'Meningkatkan bonus Chemistry sebesar 1.5x + bonus dasar +1.5', en: 'Multiplies Team Chemistry bonus by 1.5x plus +1.5 flat synergy' },
  GAME3: { tag: 'Reverse Sweep', id: '+6.0 Power di Game Penentuan (Game 3 / 5 / 7)', en: '+6.0 Power in Decider Games (Game 3 / 5 / 7)' },
  AGGRO_BOOST: { tag: 'Aggro Master', id: '+3.5 Power ekstra saat memakai Stance: Early Snowball', en: '+3.5 extra Power with Early Snowball stance' },
  SCALE_BOOST: { tag: 'Late Macro', id: '+3.5 Power ekstra saat memakai Stance: Late Scaling', en: '+3.5 extra Power with Late Scaling stance' },
  OBJ_BOOST: { tag: 'Lord Tactician', id: '+3.5 Power ekstra saat memakai Stance: Objective Control', en: '+3.5 extra Power with Objective Control stance' },
  LANE_FOCUS: { tag: 'Lane Diff', id: 'Menggandakan bonus Draft Priority (Target Lane) +2.5', en: 'Amplifies Draft Priority lane-advantage bonus by +2.5' },
  MONEYBALL: { tag: 'Moneyball Mentor', id: '+1.3 Power untuk setiap starter dengan rating di bawah 86', en: '+1.3 Power for every starter rated under 86' },
  STREAK: { tag: 'Momentum King', id: '+1.0 Power per Win Streak aktif (maks +4.5)', en: '+1.0 Power per active Win Streak (up to +4.5)' }
};

export function getPhilosophyInfo(perkId: Coach['perkId']): { tag: string; id: string; en: string } {
  return PHILOSOPHY_TAG[perkId];
}

export const BACKGROUND_INFO: Record<
  ManagerProfile['background'],
  { id: string; en: string; descId: string; descEn: string; rep: number; base: ManagerProfile['attrs'] }
> = {
  EX_PRO: {
    id: 'Mantan Pro Player MPL',
    en: 'Former MPL Pro Player',
    descId: 'Dihormati di ruang ganti. Reputasi awal tinggi, motivasi kuat.',
    descEn: 'Respected in the locker room. High starting reputation, strong motivation.',
    rep: 62,
    base: { tactical: 11, motivation: 14, manManagement: 12, youth: 9, discipline: 10 }
  },
  ANALYST: {
    id: 'Analis / Asisten Pelatih',
    en: 'Analyst / Assistant Coach',
    descId: 'Otak draft & data. Taktik tajam, tapi belum dikenal publik.',
    descEn: 'Draft & data brain. Sharp tactics, but unknown to the public.',
    rep: 52,
    base: { tactical: 15, motivation: 9, manManagement: 10, youth: 11, discipline: 11 }
  },
  CASTER: {
    id: 'Caster / Pundit Esports',
    en: 'Esports Caster / Pundit',
    descId: 'Jago komunikasi dan membaca karakter pemain.',
    descEn: 'Great communicator who reads players well.',
    rep: 50,
    base: { tactical: 10, motivation: 12, manManagement: 15, youth: 9, discipline: 9 }
  },
  ACADEMY: {
    id: 'Pelatih Akademi MDL',
    en: 'MDL Academy Coach',
    descId: 'Spesialis pembinaan talenta muda dan disiplin latihan.',
    descEn: 'Youth development specialist with strict training discipline.',
    rep: 46,
    base: { tactical: 11, motivation: 10, manManagement: 11, youth: 15, discipline: 13 }
  },
  AMATEUR: {
    id: 'Pelatih Turnamen Komunitas',
    en: 'Community Tournament Coach',
    descId: 'Mulai dari nol. Reputasi rendah, board skeptis — kisah underdog sejati.',
    descEn: 'Starting from zero. Low reputation, skeptical board — a true underdog story.',
    rep: 35,
    base: { tactical: 10, motivation: 11, manManagement: 10, youth: 10, discipline: 10 }
  }
};

export const MANAGER_ATTR_BONUS_POINTS = 8;
export const MANAGER_ATTR_MIN = 5;
export const MANAGER_ATTR_MAX = 20;

export function managerFullName(p: ManagerProfile | null | undefined): string {
  if (!p) return 'Manager';
  const full = `${p.firstName} ${p.lastName}`.trim();
  return p.nickname ? `${full} "${p.nickname}"`.trim() : full || 'Manager';
}

export function managerShortName(p: ManagerProfile | null | undefined): string {
  if (!p) return 'Manager';
  return p.nickname || p.lastName || p.firstName || 'Manager';
}

export function buildUserCoach(profile: ManagerProfile): Coach {
  const info = PHILOSOPHY_TAG[profile.philosophy];
  return {
    id: USER_COACH_ID,
    name: `Coach ${managerShortName(profile)}`,
    team: L('Manajer (Kamu)', 'Manager (You)'),
    tag: info.tag,
    perkId: profile.philosophy,
    desc_id: info.id,
    desc_en: info.en,
    rep: STATE.managerCareer?.reputation ?? BACKGROUND_INFO[profile.background].rep,
    nationality: profile.nationality,
    isUser: true
  };
}

/** Keeps STATE.coach in sync with the user's manager profile (name, perk, reputation). */
export function syncUserCoach(): void {
  if (STATE.managerProfile) STATE.coach = buildUserCoach(STATE.managerProfile);
}

// ---------------------------------------------------------------------------
// Pool helpers
// ---------------------------------------------------------------------------

function ensurePool(): Coach[] {
  if (!Array.isArray(STATE.coachesPool) || STATE.coachesPool.length === 0) {
    STATE.coachesPool = COACHES.map((c) => ({ ...c }));
  }
  // Older saves: refresh real-coach entries with current S18 data and append missing ones.
  COACHES.forEach((base) => {
    const idx = STATE.coachesPool.findIndex((c) => c.id === base.id);
    if (idx === -1) STATE.coachesPool.push({ ...base });
    else if (STATE.coachesPool[idx].rep === undefined) STATE.coachesPool[idx] = { ...base, ...STATE.coachesPool[idx], rep: base.rep, assistant: base.assistant, isReal: base.isReal };
  });
  return STATE.coachesPool;
}

export function getCoachById(id: string | null | undefined): Coach | null {
  if (!id) return null;
  if (id === USER_COACH_ID) return STATE.coach;
  return ensurePool().find((c) => c.id === id) || null;
}

export function coachRep(c: Coach | null | undefined): number {
  if (!c) return 60;
  if (c.isUser) return STATE.managerCareer?.reputation ?? 50;
  return c.rep ?? 72;
}

function clubName(orgId: string | null): string {
  if (!orgId) return '-';
  return getS18ClubProfile(orgId).short;
}

export function ensureCoachCarousel(): CoachCarouselState {
  ensurePool();
  if (STATE.coachCarousel && STATE.coachCarousel.assignments) return STATE.coachCarousel;
  const assignments: Record<string, string | null> = {};
  const since: Record<string, number> = {};
  S18_CLUBS.forEach((c) => {
    assignments[c.orgId] = c.coachId;
    since[c.orgId] = 18;
  });
  // The user's seat is claimed explicitly via appointUserToClub(); saves made before this
  // feature simply keep the real coach attached to the user's club as staff.
  STATE.coachCarousel = { assignments, since, history: [], lastChainId: null };
  return STATE.coachCarousel;
}

export function getClubHeadCoach(orgId: string): Coach | null {
  const cc = ensureCoachCarousel();
  const id = cc.assignments[orgId];
  if (id === undefined) {
    const club = S18_CLUBS.find((c) => c.orgId === orgId);
    return club ? getCoachById(club.coachId) : null;
  }
  return getCoachById(id);
}

export function getClubAssistant(orgId: string): string {
  const club = S18_CLUBS.find((c) => c.orgId === orgId);
  const original = club ? COACHES.find((c) => c.id === club.coachId) : null;
  return original?.assistant || '-';
}

export function getCoachClub(coachId: string): string | null {
  const cc = ensureCoachCarousel();
  const hit = Object.entries(cc.assignments).find(([, cid]) => cid === coachId);
  return hit ? hit[0] : null;
}

export function getFreeAgentCoaches(): Coach[] {
  const cc = ensureCoachCarousel();
  const employed = new Set(Object.values(cc.assignments).filter((x): x is string => Boolean(x)));
  return ensurePool()
    .filter((c) => !employed.has(c.id) && !c.isUser)
    .sort((a, b) => coachRep(b) - coachRep(a));
}

/** Small power swing for AI clubs from their head coach's reputation (about -1.2 .. +1.3). */
export function getCoachPowerBonus(orgId: string): number {
  const c = getClubHeadCoach(orgId);
  if (!c || c.isUser) return 0;
  return +clamp((coachRep(c) - 77) * 0.11, -1.2, 1.3).toFixed(2);
}

// ---------------------------------------------------------------------------
// Domino chain engine
// ---------------------------------------------------------------------------

interface ChainCtx {
  chainId: string;
  step: number;
  season: number;
  events: CoachMoveEvent[];
  /** coachId -> clubs he must not (re)join in this chain (just left / was sacked). */
  banned: Record<string, Set<string>>;
}

let evSeq = 1;

function newChain(season: number): ChainCtx {
  return {
    chainId: `CH_${season}_${Date.now().toString(36)}_${evSeq++}`,
    step: 0,
    season,
    events: [],
    banned: {}
  };
}

function ban(ctx: ChainCtx, coachId: string, orgId: string): void {
  if (!ctx.banned[coachId]) ctx.banned[coachId] = new Set();
  ctx.banned[coachId].add(orgId);
}

function isBanned(ctx: ChainCtx, coachId: string, orgId: string): boolean {
  return Boolean(ctx.banned[coachId]?.has(orgId));
}

function addEvent(
  ctx: ChainCtx,
  kind: CoachMoveKind,
  coach: Coach | null,
  fromOrgId: string | null,
  toOrgId: string | null,
  textId: string,
  textEn: string
): void {
  const ev: CoachMoveEvent = {
    id: `CM_${ctx.season}_${evSeq++}`,
    season: ctx.season,
    chainId: ctx.chainId,
    step: ctx.events.length + 1,
    kind,
    coachId: coach?.id ?? '-',
    coachName: coach?.name ?? '-',
    fromOrgId,
    toOrgId,
    textId,
    textEn,
    posted: false
  };
  ctx.events.push(ev);
}

function assign(orgId: string, coachId: string | null, season: number): void {
  const cc = ensureCoachCarousel();
  cc.assignments[orgId] = coachId;
  cc.since[orgId] = season;
}

function rng(): number {
  return typeof STATE.rng === 'function' ? STATE.rng() : Math.random();
}

function pickWeighted<T>(items: T[], weight: (x: T) => number): T | null {
  const ws = items.map((x) => Math.max(0.01, weight(x)));
  const total = ws.reduce((a, b) => a + b, 0);
  if (!items.length || total <= 0) return null;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function createPromotedAssistant(orgId: string, season: number): Coach {
  const club = getS18ClubProfile(orgId);
  const asst = getClubAssistant(orgId);
  const name = asst && asst !== '-' ? asst : `${club.short} Staff`;
  const perks: Coach['perkId'][] = ['CHEM', 'FLEX', 'OBJ_BOOST', 'SCALE_BOOST', 'AGGRO_BOOST', 'MONEYBALL'];
  const perkId = perks[Math.floor(rng() * perks.length)];
  const info = PHILOSOPHY_TAG[perkId];
  const coach: Coach = {
    id: `c_promo_${orgId.toLowerCase()}_${season}_${evSeq++}`,
    name: `Coach ${name}`,
    team: L(`Promosi dari Asisten ${club.short}`, `Promoted ${club.short} Assistant`),
    tag: info.tag,
    perkId,
    desc_id: info.id,
    desc_en: info.en,
    rep: Math.round(60 + rng() * 8)
  };
  ensurePool().push(coach);
  return coach;
}

/**
 * Core loop. `displaced` = coaches who just lost a job and look for a new one.
 * `vacancies` = clubs without a head coach. Each move may create new displaced
 * coaches or vacancies, so the chain keeps rolling until it settles.
 */
function runChain(ctx: ChainCtx, displaced: string[], vacancies: string[]): void {
  const cc = ensureCoachCarousel();
  let guard = 0;

  while ((displaced.length || vacancies.length) && guard < 14) {
    guard++;
    if (displaced.length) {
      const cid = displaced.shift()!;
      const coach = getCoachById(cid);
      if (!coach) continue;
      const rep = coachRep(coach);
      const fromOrg = [...(ctx.banned[cid] || [])][0] || null;

      // (a) Fill an open seat that fits his reputation.
      const openSeats = vacancies.filter((o) => !isBanned(ctx, cid, o) && getS18ClubProfile(o).prestige <= rep + 16);
      if (openSeats.length && rng() < 0.72) {
        const target = openSeats.sort((a, b) => getS18ClubProfile(b).prestige - getS18ClubProfile(a).prestige)[0];
        vacancies.splice(vacancies.indexOf(target), 1);
        assign(target, cid, ctx.season);
        addEvent(
          ctx,
          'HIRED_VACANCY',
          coach,
          fromOrg,
          target,
          `${coach.name} langsung mengisi kursi kosong pelatih kepala ${clubName(target)}.`,
          `${coach.name} immediately fills the vacant head-coach seat at ${clubName(target)}.`
        );
        ctx.step++;
        continue;
      }

      // (b) Poach another club's seat -> that coach is displaced next (domino!).
      const poachChance = 0.8 * Math.pow(0.7, ctx.step);
      if (rng() < poachChance) {
        const targets = S18_CLUBS.map((c) => c.orgId).filter((o) => {
          const cur = cc.assignments[o];
          if (!cur || cur === USER_COACH_ID || cur === cid) return false;
          if (isBanned(ctx, cid, o)) return false;
          const curCoach = getCoachById(cur);
          return coachRep(curCoach) < rep + 5 && getS18ClubProfile(o).prestige <= rep + 14;
        });
        const target = pickWeighted(targets, (o) => rep - coachRep(getCoachById(cc.assignments[o])) + 12);
        if (target) {
          const outId = cc.assignments[target]!;
          const outCoach = getCoachById(outId);
          assign(target, cid, ctx.season);
          ban(ctx, outId, target);
          displaced.push(outId);
          addEvent(
            ctx,
            'POACHED',
            coach,
            fromOrg,
            target,
            `${clubName(target)} menunjuk ${coach.name} sebagai pelatih kepala baru dan memberhentikan ${outCoach?.name ?? '-'}.`,
            `${clubName(target)} appoint ${coach.name} as new head coach and part ways with ${outCoach?.name ?? '-'}.`
          );
          ctx.step++;
          continue;
        }
      }

      // (c) No seat -> free agent.
      addEvent(
        ctx,
        'FREE_AGENT',
        coach,
        fromOrg,
        null,
        `${coach.name} kini tanpa klub (Free Agent) dan menunggu tawaran berikutnya.`,
        `${coach.name} is now without a club (Free Agent), waiting for the next offer.`
      );
      ctx.step++;
      continue;
    }

    // Vacancy handling
    const orgId = vacancies.shift()!;
    const club = getS18ClubProfile(orgId);

    // Poach a coach from a smaller club (creates a new vacancy -> chain continues).
    const poachChance = 0.38 * Math.pow(0.75, ctx.step);
    if (rng() < poachChance) {
      const sources = S18_CLUBS.filter((c) => {
        const cur = cc.assignments[c.orgId];
        return c.orgId !== orgId && cur && cur !== USER_COACH_ID && c.prestige < club.prestige && coachRep(getCoachById(cur)) >= 72;
      });
      const src = pickWeighted(sources, (c) => coachRep(getCoachById(cc.assignments[c.orgId])) - 65);
      if (src) {
        const movingId = cc.assignments[src.orgId]!;
        const moving = getCoachById(movingId);
        assign(orgId, movingId, ctx.season);
        assign(src.orgId, null, ctx.season);
        vacancies.push(src.orgId);
        addEvent(
          ctx,
          'POACHED',
          moving,
          src.orgId,
          orgId,
          `${club.short} membajak ${moving?.name ?? '-'} dari ${src.short}. Kini kursi pelatih ${src.short} kosong!`,
          `${club.short} poach ${moving?.name ?? '-'} from ${src.short}. ${src.short} now need a new head coach!`
        );
        ctx.step++;
        continue;
      }
    }

    const fa = getFreeAgentCoaches().filter((c) => !isBanned(ctx, c.id, orgId));
    const pick = pickWeighted(fa.slice(0, 4), (c) => coachRep(c) - 60 + (club.prestige >= 85 ? 4 : 0));
    if (pick) {
      assign(orgId, pick.id, ctx.season);
      addEvent(
        ctx,
        'HIRED_FREE_AGENT',
        pick,
        null,
        orgId,
        `${club.short} merekrut free agent ${pick.name} untuk mengisi kursi pelatih kepala.`,
        `${club.short} hire free agent ${pick.name} as their new head coach.`
      );
    } else {
      const promo = createPromotedAssistant(orgId, ctx.season);
      assign(orgId, promo.id, ctx.season);
      addEvent(
        ctx,
        'PROMOTED_ASSISTANT',
        promo,
        orgId,
        orgId,
        `${club.short} mempromosikan ${promo.name} dari staf internal menjadi pelatih kepala.`,
        `${club.short} promote ${promo.name} from internal staff to head coach.`
      );
    }
    ctx.step++;
  }

  // Settle leftovers without further chaining.
  vacancies.forEach((orgId) => {
    const fa = getFreeAgentCoaches()[0];
    const coach = fa || createPromotedAssistant(orgId, ctx.season);
    assign(orgId, coach.id, ctx.season);
    addEvent(
      ctx,
      fa ? 'HIRED_FREE_AGENT' : 'PROMOTED_ASSISTANT',
      coach,
      null,
      orgId,
      `${clubName(orgId)} menunjuk ${coach.name} sebagai pelatih kepala.`,
      `${clubName(orgId)} name ${coach.name} as head coach.`
    );
  });
  displaced.forEach((cid) => {
    const coach = getCoachById(cid);
    addEvent(
      ctx,
      'FREE_AGENT',
      coach,
      [...(ctx.banned[cid] || [])][0] || null,
      null,
      `${coach?.name ?? '-'} kini tanpa klub (Free Agent).`,
      `${coach?.name ?? '-'} is now without a club (Free Agent).`
    );
  });
}

function commitChain(ctx: ChainCtx): CoachMoveEvent[] {
  const cc = ensureCoachCarousel();
  cc.history = [...ctx.events.slice().reverse(), ...cc.history].slice(0, 120);
  cc.lastChainId = ctx.events.length ? ctx.chainId : cc.lastChainId;
  return ctx.events;
}

/**
 * The user's manager takes over `orgId`. The previous coach is displaced and the
 * domino chain starts. If the user left another club (`previousOrgId`), that seat
 * becomes a vacancy in the same chain.
 */
export function appointUserToClub(orgId: string, previousOrgId: string | null = null): CoachMoveEvent[] {
  const cc = ensureCoachCarousel();
  const season = STATE.seasonNum || 18;
  const ctx = newChain(season);
  const userCoach = STATE.coach;
  const outId = cc.assignments[orgId];
  const outCoach = outId && outId !== USER_COACH_ID ? getCoachById(outId) : null;

  const vacancies: string[] = [];
  if (previousOrgId && previousOrgId !== orgId && cc.assignments[previousOrgId] === USER_COACH_ID) {
    assign(previousOrgId, null, season);
    vacancies.push(previousOrgId);
    addEvent(
      ctx,
      'USER_LEFT',
      userCoach,
      previousOrgId,
      orgId,
      `${userCoach?.name ?? 'Manajer'} meninggalkan ${clubName(previousOrgId)}. Kursi pelatih kepala ${clubName(previousOrgId)} kini kosong.`,
      `${userCoach?.name ?? 'The manager'} leaves ${clubName(previousOrgId)}. Their head-coach seat is now vacant.`
    );
  }

  assign(orgId, USER_COACH_ID, season);
  addEvent(
    ctx,
    'USER_APPOINTED',
    userCoach,
    previousOrgId,
    orgId,
    `${userCoach?.name ?? 'Manajer baru'} resmi ditunjuk sebagai pelatih kepala ${getS18ClubProfile(orgId).name}.`,
    `${userCoach?.name ?? 'New manager'} officially appointed head coach of ${getS18ClubProfile(orgId).name}.`
  );

  const displaced: string[] = [];
  if (outCoach) {
    ban(ctx, outCoach.id, orgId);
    displaced.push(outCoach.id);
    addEvent(
      ctx,
      'DISPLACED_BY_USER',
      outCoach,
      orgId,
      null,
      `${outCoach.name} digantikan oleh ${userCoach?.name ?? 'manajer baru'} dan harus angkat koper dari ${clubName(orgId)}.`,
      `${outCoach.name} is replaced by ${userCoach?.name ?? 'the new manager'} and leaves ${clubName(orgId)}.`
    );
  }
  ctx.step = 0;
  runChain(ctx, displaced, vacancies);
  return commitChain(ctx);
}

/** User sacked / resigned: their seat is freed immediately (filled when they sign elsewhere). */
export function releaseUserSeat(orgId: string): void {
  const cc = ensureCoachCarousel();
  if (cc.assignments[orgId] === USER_COACH_ID) assign(orgId, null, STATE.seasonNum || 18);
}

/**
 * End-of-season AI sackings, judged by final standings vs club prestige.
 * Each sacking can set off its own domino chain.
 */
export function runEndOfSeasonCoachSackings(standings: Team[]): CoachMoveEvent[] {
  const cc = ensureCoachCarousel();
  const season = STATE.seasonNum || 18;
  const ctx = newChain(season);
  const userOrg = STATE.config.franchiseId;
  const displaced: string[] = [];
  const vacancies: string[] = [];

  const ranked = standings.map((t, i) => ({ t, rank: i + 1 }));
  const candidates = ranked
    .filter(({ t }) => !t.isUser && t.id !== userOrg && S18_CLUBS.some((c) => c.orgId === t.id))
    .map(({ t, rank }) => {
      const club = getS18ClubProfile(t.id);
      const expectedRank = club.tier === 1 ? 3 : club.tier === 2 ? 5 : 7;
      const gap = rank - expectedRank;
      const fresh = (cc.since[t.id] ?? 18) >= season;
      let p = gap >= 4 ? 0.55 : gap >= 2 ? 0.3 : gap >= 1 ? 0.12 : 0;
      if (fresh) p *= 0.4;
      return { orgId: t.id, rank, p };
    })
    .sort((a, b) => b.p - a.p);

  let sacked = 0;
  for (const c of candidates) {
    if (sacked >= 2) break;
    if (rng() >= c.p) continue;
    const cid = cc.assignments[c.orgId];
    if (!cid || cid === USER_COACH_ID) continue;
    const coach = getCoachById(cid);
    assign(c.orgId, null, season);
    ban(ctx, cid, c.orgId);
    if (coach) coach.rep = clamp(coachRep(coach) - 3, 40, 99);
    addEvent(
      ctx,
      'SACKED',
      coach,
      c.orgId,
      null,
      `${clubName(c.orgId)} memecat ${coach?.name ?? '-'} setelah finis peringkat ${c.rank} di Season ${season}.`,
      `${clubName(c.orgId)} sack ${coach?.name ?? '-'} after finishing #${c.rank} in Season ${season}.`
    );
    vacancies.push(c.orgId);
    displaced.push(cid);
    sacked++;
  }

  // Champions' / top coaches gain reputation; bottom coaches lose a bit.
  ranked.forEach(({ t, rank }) => {
    if (t.isUser) return;
    const coach = getClubHeadCoach(t.id);
    if (!coach || coach.isUser) return;
    coach.rep = clamp(coachRep(coach) + (rank === 1 ? 3 : rank <= 3 ? 1 : rank >= 8 ? -1 : 0), 40, 99);
  });

  if (!ctx.events.length) return [];
  // Clubs hire first; sacked coaches look for work afterwards.
  ctx.step = 1;
  runChain(ctx, [], vacancies);
  runChain(ctx, displaced, []);
  return commitChain(ctx);
}

export function getChainEvents(chainId: string | null): CoachMoveEvent[] {
  if (!chainId) return [];
  const cc = ensureCoachCarousel();
  return cc.history.filter((e) => e.chainId === chainId).sort((a, b) => a.step - b.step);
}

/** Posts any carousel news not yet in the Inbox (called after the inbox is reset each season). */
export function postPendingCarouselNews(): void {
  const cc = ensureCoachCarousel();
  const pending = cc.history.filter((e) => !e.posted);
  if (!pending.length) return;
  const byChain = new Map<string, CoachMoveEvent[]>();
  pending.forEach((e) => {
    const arr = byChain.get(e.chainId) || [];
    arr.push(e);
    byChain.set(e.chainId, arr);
  });
  byChain.forEach((events) => {
    const sorted = events.sort((a, b) => a.step - b.step);
    const hasUser = sorted.some((e) => e.kind === 'USER_APPOINTED');
    pushInboxMessage({
      category: 'BOARD',
      titleId: hasUser
        ? `Efek Domino Bursa Pelatih: ${sorted.length} Pergerakan`
        : `Bursa Pelatih MPL ID: ${sorted.length} Pergerakan Pelatih`,
      titleEn: hasUser
        ? `Coaching Carousel Domino: ${sorted.length} Moves`
        : `MPL ID Coaching Carousel: ${sorted.length} Coach Moves`,
      bodyId: sorted.map((e, i) => `${i + 1}. ${e.textId}`).join(' '),
      bodyEn: sorted.map((e, i) => `${i + 1}. ${e.textEn}`).join(' ')
    });
    sorted.forEach((e) => {
      e.posted = true;
    });
  });
}

/** Preview for the setup screen: who you replace. */
export function previewDisplacedCoach(orgId: string): Coach | null {
  const cc = ensureCoachCarousel();
  const id = cc.assignments[orgId];
  if (!id || id === USER_COACH_ID) return null;
  return getCoachById(id);
}

/** Fresh carousel for a new career (real S18 assignments). */
export function resetCoachCarousel(): void {
  STATE.coachesPool = COACHES.map((c) => ({ ...c }));
  STATE.coachCarousel = null;
  ensureCoachCarousel();
}
