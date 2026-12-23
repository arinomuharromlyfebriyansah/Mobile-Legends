import type { Player, TransferRumour } from '../types';
import { OUTLETS } from '../data/text/news';
import { RUMOUR_LINES } from '../data/text/future';
import { S18_CLUBS } from '../data/clubs';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { clubAppeal, completeInterClubMove, findInterClubMove } from './aiWorld';
import { bidFrom, dealFor, interestedClub } from './deals';
import { sendLetter } from './inboxVoice';
import { adjustFans } from './media';
import { fillSlots, lines, pickText } from './narrative';
import { addMorale } from './team';
import { clubMoves, getClubNameById, justMoved, moveLimits, windowDaysLeft } from './transferEngine';

/**
 * Transfer rumours. Each outlet has its own reliability, which the game never states: only the
 * record of what came true is shown. True rumours announce something that is really planned.
 */

const TRUST: Record<string, number> = Object.fromEntries(OUTLETS.map((o, i) => [o, [0.8, 0.35, 0.65, 0.75, 0.5, 0.25][i] ?? 0.5]));

const list = (): TransferRumour[] => (STATE.offSeason ? (STATE.offSeason.rumours ??= []) : []);
export const openRumour = (playerId: string): TransferRumour | null => list().find((r) => r.playerId === playerId && r.status === 'OPEN') ?? null;
export const rumourById = (id: string | undefined): TransferRumour | null => list().find((r) => r.id === id) ?? null;

/** The club that is really after a player, if a rumour already hinted at it. */
export function rumouredBuyer(playerId: string): string | null {
  const r = openRumour(playerId);
  return r?.real && !r.ours ? r.clubId : null;
}

export function outletRecord(outlet: string): { right: number; wrong: number } {
  STATE.rumourRecord ??= {};
  return (STATE.rumourRecord[outlet] ??= { right: 0, wrong: 0 });
}

const any = <T>(xs: T[]): T | undefined => xs[Math.floor(STATE.rng() * xs.length)];

function publishRumour(p: Player, clubId: string, ours: boolean, real: boolean, outlet: string): void {
  const os = STATE.offSeason!;
  const slots = { pemain: p.baseName, klub: getClubNameById(clubId), asal: p.orgName };
  const text = fillSlots(pickText(lines(`rumour.${ours ? 'ours' : 'league'}`, RUMOUR_LINES[ours ? 'ours' : 'league']), {}, 'rumour')?.item ?? '', slots);
  const r: TransferRumour = {
    id: `RUM_${os.toSeason}_${os.day}_${p.id}`,
    day: os.day,
    playerId: p.id,
    playerName: p.baseName,
    clubId,
    clubName: slots.klub,
    outlet,
    ours,
    real,
    dueDay: os.day + Math.min(windowDaysLeft() - 1, 3 + Math.floor(STATE.rng() * 5)),
    status: 'OPEN',
    denied: false,
    textId: text,
    textEn: ours ? `${slots.klub} are watching ${p.baseName}.` : `${slots.klub} want ${p.baseName} from ${p.orgName}.`
  };
  list().unshift(r);
  if (!ours) return;
  const rec = outletRecord(outlet);
  sendLetter('rumour_ours', {
    category: 'MEDIA',
    key: p.id,
    rumourId: r.id,
    slots: { pemain: p.baseName, klub: r.clubName, media: outlet },
    chips: [outlet, rec.right + rec.wrong > 0 ? `${rec.right} dari ${rec.right + rec.wrong} rumornya terbukti` : 'Belum ada rekam jejak'],
    titleEn: `Rumour: ${r.clubName} Watching ${p.baseName}`,
    bodyEn: `${outlet} report interest from ${r.clubName}. You can deny it or say nothing.`
  });
}

function newRumour(): void {
  const outlet = any([...OUTLETS])!;
  const real = STATE.rng() < TRUST[outlet];
  if (STATE.rng() < 0.45) {
    const mine = STATE.roster.filter((p): p is Player => Boolean(p && !p.contract?.isLoan && !justMoved(p) && !dealFor(p.id) && !openRumour(p.id))).sort((a, b) => b.rating - a.rating).slice(0, 5);
    const p = any(mine);
    if (!p) return;
    const club = real ? interestedClub(p) : any(S18_CLUBS.filter((c) => c.orgId !== STATE.config.franchiseId))?.orgId;
    if (club) publishRumour(p, club, true, real, outlet);
    return;
  }
  const buyers = S18_CLUBS.map((c) => c.orgId).filter((id) => id !== STATE.config.franchiseId && clubMoves(id).in < moveLimits(id).in);
  if (real) {
    for (const id of buyers.sort(() => STATE.rng() - 0.5)) {
      const p = findInterClubMove(id);
      if (p && !openRumour(p.id)) return publishRumour(p, id, false, true, outlet);
    }
    return;
  }
  const star = any(STATE.worldPlayers.filter((p) => p.tier === 'MPL' && p.clubId !== STATE.config.franchiseId && p.rating >= 80 && !justMoved(p) && !openRumour(p.id)));
  const club = star && any(buyers.filter((id) => id !== star.clubId));
  if (star && club) publishRumour(star, club, false, false, outlet);
}

function settle(r: TransferRumour, status: 'TRUE' | 'FALSE' | 'DROPPED'): void {
  r.status = status;
  if (status === 'TRUE') outletRecord(r.outlet).right++;
  if (status === 'FALSE') outletRecord(r.outlet).wrong++;
}

function resolveRumour(r: TransferRumour): void {
  if (!r.real) return settle(r, 'FALSE');
  if (r.ours) {
    const p = STATE.roster.find((x) => x?.id === r.playerId);
    if (!p) return settle(r, 'DROPPED');
    const open = dealFor(p.id);
    if (open) return settle(r, open.clubId === r.clubId ? 'TRUE' : 'DROPPED');
    // A clear denial scares some clubs away
    if (r.denied && STATE.rng() < 0.45) return settle(r, 'DROPPED');
    return settle(r, bidFrom(p, r.clubId) ? 'TRUE' : 'DROPPED');
  }
  const p = STATE.worldPlayers.find((x) => x.id === r.playerId);
  if (p?.clubId === r.clubId) return settle(r, 'TRUE');
  if (p && dealFor(p.id)) {
    // We are talking to him ourselves: the outcome is decided there
    if (windowDaysLeft() > 1) r.dueDay = STATE.offSeason!.day + 2;
    else settle(r, 'DROPPED');
    return;
  }
  settle(r, p && findInterClubMove(r.clubId)?.id === p.id && completeInterClubMove(p, r.clubId) ? 'TRUE' : 'DROPPED');
}

export function tickRumours(): void {
  const os = STATE.offSeason;
  if (!os || os.seasonReady) return;
  list().filter((r) => r.status === 'OPEN' && r.dueDay <= os.day).forEach(resolveRumour);
  if (windowDaysLeft() < 2) return;
  if (STATE.rng() < clamp(2.5 + os.maxDays * 0.05, 3, 8) / os.maxDays) newRumour();
}

/** Tell the press that he is not for sale. */
export function denyRumour(id: string): void {
  const r = rumourById(id);
  const p = r && STATE.roster.find((x) => x?.id === r.playerId);
  if (!r || !p || !r.ours || r.denied) return;
  r.denied = true;
  const tempted = (p.ambition ?? 6) >= 8 && clubAppeal(r.clubId) > clubAppeal(STATE.config.franchiseId);
  p.morale = addMorale(p.morale ?? 74, tempted ? -4 : 3);
  r.effect = tempted ? 'TEMPTED' : 'PLEASED';
  adjustFans(1);
  requestRender();
}

/** Sold after all, although we denied it in public. Returns true when the fans were misled. */
export function brokeDenial(playerId: string): boolean {
  if (!list().some((r) => r.playerId === playerId && r.denied)) return false;
  adjustFans(-7);
  return true;
}
