import type { Player, Role, TacticalStyle, Team } from '../types';
import { addLog } from '../core/activityLog';
import { GAME_DAYS, speedUpSettling } from './settling';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { getAcademyRosterFromWorld, getClubRosterFromWorld, MDL_CLUBS } from '../data/activeDatabase';
import { getS18ClubProfile, S18_CLUBS } from '../data/clubs';
import { ROLES } from '../data/rosters';
import { toMpl, trimAiClub } from './mplList';
import { aiFreeJt, aiTransferFee } from './aiBudget';
import { chooseAiStance, ensureAiClubs } from './aiClubs';
import { coachRep, getClubHeadCoach } from './coachCarousel';
import { calcExpectedWageJt, calcMarketValueJt, fmtJt } from './financeEngine';
import { applyChemDelta } from './lockerRoom';
import { styleBonusFor } from './team';
import { activeDeals } from './deals';
import { collectSellOn } from './payments';
import { addTransferNews, clubMoves, justMoved, moveLimits } from './transferEngine';

/**
 * Living AI world (in addition to aiClubs.ts dynamics):
 *  - squad upkeep: every AI club fields all 5 roles (+ a sub) after each off-season
 *  - in-season management: bench players in a slump, swap players with the MDL team (one call-up a week)
 *  - tactics: change stance after a losing run, and scout the user's habitual stance
 *  - per-player game ratings/appearances for AI players (feeds end-of-season development)
 */

const MIN_SQUAD = 6;
/** Players an AI coach wants at most. The league only limits the MPL list (engine/mplList.ts). */
export const MAX_SQUAD = 12;
const SLUMP_FORM = 6.4;
const COUNTER: Record<TacticalStyle, TacticalStyle | null> = {
  AGGRO: 'OBJ',
  OBJ: 'SCALE',
  SCALE: 'AGGRO',
  BALANCED: null
};

function isCareer(): boolean {
  return STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0;
}

function aiOrgIds(): string[] {
  return S18_CLUBS.map((c) => c.orgId).filter((id) => id !== STATE.config.franchiseId);
}

function mplOf(orgId: string): Player[] {
  return STATE.worldPlayers.filter((p) => p.clubId === orgId && p.tier === 'MPL');
}

function isForeign(p: Player): boolean {
  return (p.nationality ?? 'ID') !== 'ID';
}

function userOwnedIds(): Set<string> {
  return new Set(STATE.roster.filter((p): p is Player => p !== null).map((p) => p.id));
}

function userAcademyId(): string | null {
  return MDL_CLUBS.find((m) => m.parentOrgId === STATE.config.franchiseId)?.id ?? null;
}

function assignToAiClub(p: Player, orgId: string, role: 'STARTER' | 'SUB'): void {
  const club = getS18ClubProfile(orgId);
  // One of his own MDL players: the move up is remembered, so he can go back
  if (p.tier === 'MDL' && (p.sentDown === orgId || MDL_CLUBS.some((m) => m.id === p.clubId && m.parentOrgId === orgId))) toMpl(p, orgId);
  else p.sentDown = p.fromAcademy = undefined;
  p.clubId = club.orgId;
  p.orgId = club.orgId;
  p.orgName = club.name;
  p.orgShort = club.short;
  p.orgColor = club.color;
  p.tier = 'MPL';
  p.transferListed = false;
  p.aiBenched = false;
  const wage = calcExpectedWageJt(p);
  if (p.contract) {
    p.contract.wageMonthlyIDR = wage * 1_000_000;
    p.contract.seasonsLeft = Math.max(p.contract.seasonsLeft, 2);
    p.contract.squadRole = role;
    p.contract.isLoan = false;
  }
  p.salary = wage;
}

/** Best available signing for a role: own academy first, then free agents, then independent MDL. */
function bestCandidate(orgId: string, role: Role, foreignOk: boolean, budgetJt = Infinity): { p: Player; source: 'ACADEMY' | 'LFT' | 'MDL' } | null {
  const owned = userOwnedIds();
  // Players we are negotiating with are left to us
  const talking = new Set(activeDeals().map((d) => d.playerId));
  const userAcad = userAcademyId();
  const academy = new Set(getAcademyRosterFromWorld(STATE.worldPlayers, orgId).map((p) => p.id));
  const affiliated = new Set(MDL_CLUBS.filter((m) => m.parentOrgId).map((m) => m.id));
  const pool = STATE.worldPlayers.filter((p) => {
    if (owned.has(p.id) || p.role !== role || talking.has(p.id) || justMoved(p)) return false;
    if (!foreignOk && isForeign(p)) return false;
    if (academy.has(p.id)) return true;
    if (p.tier === 'LFT') return true;
    if (p.tier === 'MDL') return p.clubId !== userAcad && !affiliated.has(p.clubId ?? '') && calcMarketValueJt(p) <= budgetJt;
    return false;
  });
  let best: { p: Player; source: 'ACADEMY' | 'LFT' | 'MDL'; score: number } | null = null;
  pool.forEach((p) => {
    const source = academy.has(p.id) ? 'ACADEMY' : p.tier === 'LFT' ? 'LFT' : 'MDL';
    const score = p.rating + (source === 'ACADEMY' ? 2 : 0) + ((p.potential ?? 0) >= 88 && (p.age ?? 22) <= 19 ? 1 : 0);
    if (!best || score > best.score) best = { p, source, score };
  });
  return best;
}

function newsLine(idTxt: string, enTxt: string): void {
  addLog('info', () => L(idTxt, enTxt));
  addTransferNews('OFFICIAL', idTxt, enTxt);
}

/**
 * Lanes for which a club has nobody of its own who can really start: no natural player, or only one
 * the import rule keeps out (two imports may start). `foreignOk`: may the newcomer be an import?
 */
function openLane(orgId: string, role: Role): { open: boolean; foreignOk: boolean } {
  const squad = mplOf(orgId);
  const five = getClubRosterFromWorld(STATE.worldPlayers, orgId).slice(0, 5);
  const missing = !squad.some((p) => p.role === role && !p.transferListed);
  const kept = five.length === 5 && five[ROLES.indexOf(role)].role !== role;
  return { open: missing || kept, foreignOk: squad.filter(isForeign).length < 3 && five.filter((p) => p.role !== role && isForeign(p)).length < 2 };
}

/**
 * Make sure every AI club can field a natural player in every role and has a bench.
 * Run when a new season is launched (after the off-season market and retirements).
 */
export function ensureAiSquads(only?: string): number {
  if (!isCareer()) return 0;
  let moves = 0;
  const minSquad = (STATE.seasonNum || 18) > 18 ? MIN_SQUAD : 5; // keep the real S18 rosters untouched
  (only ? [only] : aiOrgIds()).forEach((orgId) => {
    const club = getS18ClubProfile(orgId);
    const sign = (role: Role, why: string): boolean => {
      const c = bestCandidate(orgId, role, openLane(orgId, role).foreignOk);
      if (!c) return false;
      const from = c.source === 'ACADEMY' ? L('akademi', 'academy') : c.p.orgName ?? 'LFT';
      assignToAiClub(c.p, orgId, 'STARTER');
      moves++;
      newsLine(
        `🧩 ${club.name} ${why === 'role' ? 'menambal posisi kosong' : 'menambah kedalaman skuad'}: ${c.p.baseName} (${role}, OVR ${c.p.rating}) dari ${from}.`,
        `🧩 ${club.name} ${why === 'role' ? 'fills an empty role' : 'adds squad depth'}: ${c.p.baseName} (${role}, OVR ${c.p.rating}) from ${from}.`
      );
      return true;
    };
    ROLES.forEach((role) => {
      if (openLane(orgId, role).open) sign(role, 'role');
    });
    let guard = 0;
    while (mplOf(orgId).length < minSquad && guard++ < 5) {
      const depth = ROLES.map((r) => ({ r, n: mplOf(orgId).filter((p) => p.role === r).length, best: Math.max(0, ...mplOf(orgId).filter((p) => p.role === r).map((p) => p.rating)) }));
      depth.sort((a, b) => a.n - b.n || a.best - b.best);
      if (!sign(depth[0].r, 'depth')) break;
    }
    // Trim bloated squads: release the weakest non-starters to the free-agent pool
    const roster = getClubRosterFromWorld(STATE.worldPlayers, orgId);
    roster.slice(5).sort((a, b) => a.rating - b.rating).slice(0, Math.max(0, roster.length - MAX_SQUAD)).forEach((p) => {
      p.clubId = 'LFT';
      p.orgId = 'LFT';
      p.orgName = 'Free Agent (LFT)';
      p.orgShort = 'LFT';
      p.tier = 'LFT';
      if (p.contract) p.contract.squadRole = 'SUB';
    });
  });
  return moves;
}

/** How far a reserve may be below the player who left before the coach looks for someone better. */
const RESERVE_GAP = 7;

/**
 * Someone left an AI club: its coach reacts the same day. A decent reserve of the role moves up. Without one he takes
 * the best of his own academy, the free agents and the independent MDL clubs he can pay for.
 */
export function coverDeparture(orgId: string | null | undefined, left: Player): Player | null {
  if (!isCareer() || !orgId || !aiOrgIds().includes(orgId)) return null;
  const squad = mplOf(orgId);
  const reserve = Math.max(0, ...squad.filter((p) => p.role === left.role && !p.transferListed).map((p) => p.rating));
  // The import rule may keep the reserve out, and a third import could not start either
  const lane = openLane(orgId, left.role);
  if (!lane.open && reserve >= left.rating - RESERVE_GAP) return null;
  if (!lane.open && squad.length >= MAX_SQUAD) return null;
  const c = bestCandidate(orgId, left.role, lane.foreignOk, aiFreeJt(orgId));
  if (!c || (!lane.open && c.p.rating <= reserve)) return null;
  const club = getS18ClubProfile(orgId);
  const from = c.p.orgName;
  const fee = c.source === 'MDL' ? calcMarketValueJt(c.p) : 0;
  aiTransferFee(orgId, null, fee);
  assignToAiClub(c.p, orgId, 'STARTER');
  if (STATE.offSeason) c.p.movedFor = STATE.offSeason.toSeason;
  newsLine(
    c.source === 'ACADEMY'
      ? `${club.name} menaikkan ${c.p.baseName} (${c.p.role}, OVR ${c.p.rating}) dari akademi MDL untuk menggantikan ${left.baseName}.`
      : `${club.name} merekrut ${c.p.baseName} (${c.p.role}, OVR ${c.p.rating}) dari ${from} untuk menggantikan ${left.baseName}.`,
    c.source === 'ACADEMY'
      ? `${club.name} call up ${c.p.baseName} (${c.p.role}, OVR ${c.p.rating}) from their MDL academy to replace ${left.baseName}.`
      : `${club.name} sign ${c.p.baseName} (${c.p.role}, OVR ${c.p.rating}) from ${from} to replace ${left.baseName}.`
  );
  return c.p;
}

/** Every AI club without a natural player in a lane finds one. Runs each day of the window, also after retirements. */
export function coverAiGaps(): void {
  if (!isCareer()) return;
  aiOrgIds().forEach((orgId) => {
    ROLES.forEach((role) => {
      const lane = openLane(orgId, role);
      if (!lane.open) return;
      const c = bestCandidate(orgId, role, lane.foreignOk, aiFreeJt(orgId));
      if (!c) return;
      const club = getS18ClubProfile(orgId);
      const from = c.source === 'ACADEMY' ? 'akademi MDL' : c.p.orgName;
      const fromEn = c.source === 'ACADEMY' ? 'their MDL academy' : c.p.orgName;
      aiTransferFee(orgId, null, c.source === 'MDL' ? calcMarketValueJt(c.p) : 0);
      assignToAiClub(c.p, orgId, 'STARTER');
      if (STATE.offSeason) c.p.movedFor = STATE.offSeason.toSeason;
      newsLine(`${club.name} mengisi posisi ${role} dengan ${c.p.baseName} (OVR ${c.p.rating}) dari ${from}.`, `${club.name} fill their ${role} position with ${c.p.baseName} (OVR ${c.p.rating}) from ${fromEn}.`);
    });
  });
}

/** Start-of-season reset of per-season AI management state. */
export function resetAiSeasonState(): void {
  if (!isCareer()) return;
  const ai = new Set(aiOrgIds());
  STATE.worldPlayers.forEach((p) => {
    if (p.aiBenched && ai.has(p.clubId ?? '')) p.aiBenched = false;
  });
  Object.values(ensureAiClubs()).forEach((d) => {
    d.lossStreak = 0;
    d.callUps = 0;
  });
}

function recentForm(p: Player): number | null {
  const f = p.formHistory ?? [];
  if (f.length < 3) return null;
  return f.reduce((a, b) => a + b, 0) / f.length;
}

/**
 * Weekly AI coaching decisions during the regular season: bench slumping starters when a
 * comparable sub exists, otherwise call up academy talent (one a week), and promote
 * an academy player who has outgrown the starter in his role.
 */
export function aiWeeklyManagement(): void {
  if (!isCareer()) return;
  const dyn = ensureAiClubs();
  aiOrgIds().forEach((orgId) => {
    const d = dyn[orgId];
    if (!d) return;
    const club = getS18ClubProfile(orgId);
    const roster = getClubRosterFromWorld(STATE.worldPlayers, orgId);
    const starters = roster.slice(0, 5);
    const subs = roster.slice(5);
    let changed = false;
    let called = false;
    starters.forEach((p) => {
      const form = recentForm(p);
      const academy = getAcademyRosterFromWorld(STATE.worldPlayers, orgId).filter((x) => x.role === p.role).sort((a, b) => b.rating - a.rating)[0];
      if (form !== null && form < SLUMP_FORM) {
        const alt = subs.filter((s) => s.role === p.role && !s.aiBenched && s.rating >= p.rating - 3).sort((a, b) => b.rating - a.rating)[0];
        if (alt) {
          p.aiBenched = true;
          alt.aiBenched = false;
          changed = true;
          addLog('info', () => L(
              `🔄 ${club.short}: ${p.baseName} (${p.role}) dicadangkan karena form buruk (⭐${form.toFixed(1)}), ${alt.baseName} masuk starter.`,
              `🔄 ${club.short}: ${p.baseName} (${p.role}) benched for poor form (⭐${form.toFixed(1)}), ${alt.baseName} starts.`
            ));
          return;
        }
        if (academy && !called && academy.rating >= p.rating - 1) {
          assignToAiClub(academy, orgId, 'STARTER');
          p.aiBenched = true;
          called = true;
          d.callUps = (d.callUps ?? 0) + 1;
          changed = true;
          newsLine(
            `⬆️ ${club.name} memanggil ${academy.baseName} (${academy.role}, OVR ${academy.rating}) dari akademi untuk menggantikan ${p.baseName} yang sedang slump.`,
            `⬆️ ${club.name} call up ${academy.baseName} (${academy.role}, OVR ${academy.rating}) from the academy to replace slumping ${p.baseName}.`
          );
          return;
        }
      }
      if (academy && !called && academy.rating >= p.rating + 2) {
        assignToAiClub(academy, orgId, 'STARTER');
        called = true;
        d.callUps = (d.callUps ?? 0) + 1;
        changed = true;
        newsLine(
          `⬆️ ${club.name} mempromosikan wonderkid akademi ${academy.baseName} (${academy.role}, OVR ${academy.rating}) ke tim utama!`,
          `⬆️ ${club.name} promote academy talent ${academy.baseName} (${academy.role}, OVR ${academy.rating}) to the first team!`
        );
      }
    });
    // Benched players earn their place back when their replacement slumps too
    subs.filter((s) => s.aiBenched).forEach((s) => {
      const cur = getClubRosterFromWorld(STATE.worldPlayers, orgId).slice(0, 5).find((x) => x.role === s.role);
      const f = cur ? recentForm(cur) : null;
      if (cur && f !== null && f < SLUMP_FORM) {
        s.aiBenched = false;
        changed = true;
      }
    });
    // Someone moved up: the list stays at ten
    if (called) trimAiClub(orgId);
    if (changed) d.chemistry = applyChemDelta(d.chemistry, -2);
  });
}

/** Mid-season tactical rethink after a losing run (called from the series result hook). */
export function aiAfterSeries(team: Team, won: boolean): void {
  if (!isCareer() || team.isUser) return;
  const d = ensureAiClubs()[team.id];
  if (!d) return;
  d.lossStreak = won ? 0 : (d.lossStreak ?? 0) + 1;
  if ((d.lossStreak ?? 0) >= 3) {
    const starters = getClubRosterFromWorld(STATE.worldPlayers, team.id).slice(0, 5);
    const next = chooseAiStance(team.id, starters, team.style);
    if (next !== team.style) {
      const coach = getClubHeadCoach(team.id);
      addLog('info', () => L(
          `📋 ${team.short} (${coach?.name ?? 'Coach'}) mengubah filosofi setelah 3 kekalahan beruntun: ${team.style} → ${next}.`,
          `📋 ${team.short} (${coach?.name ?? 'Coach'}) switch philosophy after 3 straight losses: ${team.style} → ${next}.`
        ));
      team.style = next;
    }
    d.lossStreak = 0;
  }
}

/** Track the user's stance in league matches (what AI analysts scout). */
export function recordUserStance(): void {
  if (!STATE.userStanceLog || typeof STATE.userStanceLog !== 'object') STATE.userStanceLog = {};
  STATE.userStanceLog[STATE.stance] = (STATE.userStanceLog[STATE.stance] ?? 0) + 1;
}

export interface AiStanceRead {
  style: TacticalStyle;
  /** Change in the AI side's style bonus from switching stance (edge points, AI perspective). */
  delta: number;
  countered: boolean;
}

/**
 * Before facing the user, an AI coach may set up to counter the user's habitual stance.
 * Chance grows with coach reputation and with how predictable the user is.
 */
export function aiMatchStance(team: Team): AiStanceRead {
  const base: TacticalStyle = team.style || 'BALANCED';
  const res: AiStanceRead = { style: base, delta: 0, countered: false };
  if (!isCareer() || team.isUser) return res;
  const log = STATE.userStanceLog ?? {};
  const entries = Object.entries(log) as [TacticalStyle, number][];
  const total = entries.reduce((a, [, n]) => a + n, 0);
  if (total < 3) return res;
  const [dominant, count] = entries.sort((a, b) => b[1] - a[1])[0];
  const counter = COUNTER[dominant];
  if (!counter || counter === base) return res;
  const share = count / total;
  const rep = coachRep(getClubHeadCoach(team.id));
  const chance = clamp(0.1 + (rep - 65) * 0.012, 0.05, 0.45) * clamp((share - 0.34) / 0.4, 0, 1);
  if (STATE.rng() >= chance) return res;
  const styles = getClubRosterFromWorld(STATE.worldPlayers, team.id).slice(0, 5).map((p) => p.style);
  return {
    style: counter,
    delta: +(styleBonusFor(styles, counter) - styleBonusFor(styles, base)).toFixed(1),
    countered: true
  };
}

/** Store one game's rating/appearance for an AI player (feeds form, rotation & development). */
export function recordAiPlayerGame(p: Player | null | undefined, rating: number | undefined): void {
  if (!p || rating === undefined || !isCareer()) return;
  if (STATE.roster.some((x) => x && x.id === p.id)) return; // user players are tracked by their own flow
  if (!p.formHistory) p.formHistory = [];
  if (!p.seasonRatings) p.seasonRatings = [];
  p.formHistory.push(rating);
  if (p.formHistory.length > 5) p.formHistory.shift();
  p.seasonRatings.push(rating);
  p.gamesPlayed = (p.gamesPlayed ?? 0) + 1;
  speedUpSettling(p, GAME_DAYS);
}

// ---------------------------------------------------------------------------
// Rise & fall: AI-to-AI transfers driven by club appeal and player ambition
// ---------------------------------------------------------------------------

/** Last league position of a club (from the standings still held during the off-season). */
export function clubLastRank(orgId: string): number {
  // Before the first match only reputation says who is strong
  if (!(STATE.teams || []).some((x) => x.wins + x.losses > 0)) {
    return [...S18_CLUBS].sort((a, b) => b.prestige - a.prestige).findIndex((c) => c.orgId === orgId) + 1 || 5;
  }
  const sorted = [...(STATE.teams || [])].sort((a, b) => b.wins - a.wins || b.gameW - b.gameL - (a.gameW - a.gameL));
  const idx = sorted.findIndex((t) => (t.isUser ? STATE.config.franchiseId : t.id) === orgId);
  return idx >= 0 ? idx + 1 : 5;
}

/** How attractive a club is to players: base prestige + recent results (±6). */
export function clubAppeal(orgId: string): number {
  return getS18ClubProfile(orgId).prestige + (5 - clubLastRank(orgId)) * 1.5;
}

/**
 * One AI club buying an established player from another AI club. The buyer targets a clear upgrade
 * (+3 OVR) in a role; the seller lets him go more easily when it has cover, and the player only
 * moves to a club he finds at least as appealing (ambitious players chase recent success).
 * Squads are topped up at season launch.
 */
export function tryInterClubMove(buyerId: string): boolean {
  const p = findInterClubMove(buyerId);
  return Boolean(p && STATE.rng() < sellProbability(p, buyerId) && completeInterClubMove(p, buyerId));
}

/** The player this club would go for now, if he is willing to come. */
export function findInterClubMove(buyerId: string): Player | null {
  if (!isCareer() || !STATE.offSeason || mplOf(buyerId).length >= MAX_SQUAD) return null;
  const taken = new Set([...userOwnedIds(), ...activeDeals().map((d) => d.playerId)]);
  const buyerAppeal = clubAppeal(buyerId);
  const starters = getClubRosterFromWorld(STATE.worldPlayers, buyerId).slice(0, 5);
  const foreignOk = mplOf(buyerId).filter(isForeign).length < 3;
  const money = aiFreeJt(buyerId);
  let best: { p: Player; gain: number; sellerId: string } | null = null;
  starters.forEach((s) => {
    STATE.worldPlayers.forEach((p) => {
      if (p.tier !== 'MPL' || p.role !== s.role || taken.has(p.id) || justMoved(p)) return;
      const sellerId = p.clubId ?? '';
      if (sellerId === buyerId || sellerId === STATE.config.franchiseId || clubMoves(sellerId).out >= moveLimits(sellerId).out) return;
      if (!foreignOk && isForeign(p)) return;
      if ((p.age ?? 22) > 28) return;
      const gain = p.rating - s.rating;
      if (gain < 3 || calcMarketValueJt(p) > money) return;
      if (!best || gain > best.gain) best = { p, gain, sellerId };
    });
  });
  if (!best) return null;
  const { p, sellerId } = best as { p: Player; gain: number; sellerId: string };
  // Player willingness: only to an equally/more appealing club; ambition amplifies the pull of success
  const appealGap = buyerAppeal - clubAppeal(sellerId);
  const willing = appealGap >= -2 + ((p.ambition ?? 5) >= 8 ? -2 : 0) || (p.contract?.seasonsLeft ?? 2) <= 1;
  return willing ? p : null;
}

function sellProbability(p: Player, buyerId: string): number {
  const sellerId = p.clubId ?? '';
  const appealGap = clubAppeal(buyerId) - clubAppeal(sellerId);
  // Seller: easier with cover in that role, or when the player is about to expire
  const cover = mplOf(sellerId).some((x) => x.id !== p.id && x.role === p.role && x.rating >= p.rating - 6);
  return (cover ? 0.55 : 0.2) + ((p.contract?.seasonsLeft ?? 2) <= 1 ? 0.25 : 0) + clamp(appealGap * 0.02, -0.1, 0.15);
}

export function completeInterClubMove(p: Player, buyerId: string): boolean {
  const sellerId = p.clubId ?? '';
  const fromName = getS18ClubProfile(sellerId).name;
  const buyer = getS18ClubProfile(buyerId);
  const fee = calcMarketValueJt(p);
  collectSellOn(p, fee);
  aiTransferFee(buyerId, sellerId, fee);
  assignToAiClub(p, buyerId, 'STARTER');
  coverDeparture(sellerId, p);
  p.movedFor = STATE.offSeason?.toSeason;
  clubMoves(buyerId).in++;
  clubMoves(sellerId).out++;
  addTransferNews(
    'OFFICIAL',
    `${buyer.name} merekrut ${p.baseName} (${p.role}, OVR ${p.rating}) dari ${fromName}, ${fmtJt(fee)}.`,
    `${buyer.name} sign ${p.baseName} (${p.role}, OVR ${p.rating}) from ${fromName}, ${fmtJt(fee)}.`
  );
  return true;
}
