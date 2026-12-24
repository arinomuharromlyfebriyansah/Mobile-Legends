import type { Player } from '../types';
import { departureChip, removeFromSquad } from './lineup';
import { STATE } from '../core/state';
import { S18_CLUBS } from '../data/clubs';
import { clubAppeal } from './aiWorld';
import { canSign } from './biddingWar';
import { dealFor, playerMoveView } from './deals';
import { calcExpectedWageJt } from './financeEngine';
import { sendLetter } from './inboxVoice';
import { ensurePersonality } from './playerChat';
import { GRUDGE_SEASONS, promiseLostOnExit } from './playerFuture';
import { isMainstay } from './squadQuestions';
import { addMorale } from './team';
import { addTransferNews, clubMoves, getClubNameById, movePlayerToAiClub, windowDaysLeft } from './transferEngine';

/**
 * Contracts of our own players. A contract covers whole seasons: with none left when a window
 * opens, the player leaves for nothing when it closes, unless he signs a new one.
 */

export function contractSeasons(p: Player): number {
  return p.contract?.seasonsLeft ?? 1;
}

/** Out of contract: he is only ours until the open window closes. */
export function isExpired(p: Player): boolean {
  return STATE.config.gameType === 'CAREER_S18' && !p.contract?.isLoan && Boolean(p.contract) && contractSeasons(p) <= 0;
}

export function expiredPlayers(): Player[] {
  return STATE.roster.filter((p): p is Player => Boolean(p && isExpired(p))).sort((a, b) => b.rating - a.rating);
}

/** A club that would take him for free, the most attractive one more often. */
function freeSuitor(p: Player): string | null {
  return S18_CLUBS.filter((c) => c.orgId !== STATE.config.franchiseId && canSign(c.orgId, p))
    .map((c) => ({ id: c.orgId, w: STATE.rng() * (20 + clubAppeal(c.orgId)) }))
    .sort((a, b) => b.w - a.w)[0]?.id ?? null;
}

/** Halfway through the window other clubs start talking to players whose contract is over. */
export function tickContracts(): void {
  const os = STATE.offSeason;
  if (!os || os.seasonReady || windowDaysLeft() !== Math.floor(os.maxDays / 2)) return;
  expiredPlayers()
    .filter((p) => p.rating >= 78 && !p.wantedBy && !dealFor(p.id) && STATE.rng() < 0.6)
    .slice(0, 2)
    .forEach((p) => {
      const club = freeSuitor(p);
      if (!club) return;
      p.wantedBy = club;
      sendLetter('free_approach', {
        category: 'TRANSFER',
        urgent: true,
        key: p.id,
        contractIds: [p.id],
        slots: { pemain: p.baseName, klub: getClubNameById(club) },
        chips: ['Kontrak habis', 'Lebih sulit dibujuk'],
        titleEn: `${getClubNameById(club)} Are Talking to ${p.baseName}`,
        bodyEn: `His contract is over, so they need no permission and pay no fee. He now asks for a little more to stay.`
      });
    });
}

/** The window has closed: whoever did not sign is gone. */
export function releaseExpired(): void {
  const os = STATE.offSeason;
  if (!os) return;
  expiredPlayers().forEach((p) => {
    const suitor = p.wantedBy && canSign(p.wantedBy, p) ? p.wantedBy : freeSuitor(p);
    const clubName = suitor ? getClubNameById(suitor) : '';
    const view = playerMoveView(p, suitor ?? STATE.config.franchiseId);
    const wantedToStay = view === 'STAY' || view === 'REFUSES';
    // Nobody even made him an offer: that hurts more than parting ways over money
    const hurt = wantedToStay && p.renewalTalk !== os.toSeason;
    // Losing a mainstay for nothing is felt by everyone who stays
    const missed = isMainstay(p);
    promiseLostOnExit(p);
    const gap = removeFromSquad(p.id);
    if (suitor) {
      movePlayerToAiClub(p, suitor, calcExpectedWageJt(p), 'STARTER');
      clubMoves(suitor).in++;
    } else {
      Object.assign(p, { clubId: 'LFT', orgId: 'LFT', orgName: 'Free Agent (LFT)', orgShort: 'LFT', tier: 'LFT', transferListed: false, askJt: undefined, unrest: undefined, movedFor: os.toSeason });
      if (p.contract) p.contract.squadRole = 'SUB';
    }
    if (missed) STATE.roster.forEach((x) => x && (x.morale = addMorale(x.morale ?? 74, -4)));
    p.wantedBy = undefined;
    p.unhappy = false;
    if (hurt) p.grudge = { clubId: STATE.config.franchiseId, untilSeason: os.toSeason + GRUDGE_SEASONS };
    (os.leftFree ??= []).push({ name: p.baseName, clubName });
    addTransferNews(
      'BOSMAN',
      `${p.baseName} (${p.role}, OVR ${p.rating}) meninggalkan ${STATE.config.teamName} ${suitor ? `dan bergabung dengan ${clubName} ` : ''}setelah kontraknya habis.`,
      `${p.baseName} (${p.role}, OVR ${p.rating}) leaves ${STATE.config.teamName}${suitor ? ` for ${clubName}` : ''} at the end of his contract.`
    );
    sendLetter('contract_ended', {
      category: 'MORALE',
      key: p.id,
      facts: { hurt, joined: Boolean(suitor), trait: ensurePersonality(p) },
      slots: { pemain: p.baseName, klub: clubName },
      chips: ['Pergi tanpa biaya transfer', departureChip(gap), missed && 'Morale skuad −4', hurt && `Menolak kembali sampai Season ${os.toSeason + GRUDGE_SEASONS}`],
      titleEn: `${p.baseName} Leaves for Free`,
      bodyEn: `His contract ran out and he did not sign a new one.${suitor ? ` He joins ${clubName}.` : ''}`
    });
  });
}

