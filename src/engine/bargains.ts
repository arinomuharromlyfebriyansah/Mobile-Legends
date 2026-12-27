import type { Player } from '../types';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { STATE } from '../core/state';
import { calcExpectedWageJt, calcMarketValueJt } from './financeEngine';
import type { Finding } from './leagueData';
import { calcRoleOvr } from './ovr';
import { hash01, hype, playerImpact } from './playerValue';
import { estOvr, estPa, isOwnPlayer, scoutReport, scoutView } from './scouting';
import { staffOf, staffSkill } from './staff';
import { calcClubAskingPriceJt } from './transferEngine';
import { trialResult } from './trials';

/**
 * Moneyball: players whose numbers say more than their price. The analyst turns results into a level ("Mengolah data"
 * decides how well), the scouts supply the OVR behind it, and the price comes from the market, which follows names.
 * All of it is an estimate; nobody is on this list without games or a trial.
 */

export type DataSource = 'LEAGUE' | 'MDL' | 'LAST' | 'TRIAL';
export interface PlayerData {
  source: DataSource;
  g: number;
  rating: number;
}

const ENOUGH = 6;
/** Variance of the impact among players. */
const SPREAD = 6;

/** What there is to read about him: this season, a trial, or the season before. */
export function dataOf(p: Player): PlayerData | null {
  const s = STATE.seasonStats?.players[p.id];
  if (s && s.g >= ENOUGH) return { source: 'LEAGUE', g: s.g, rating: s.rating / s.g };
  const m = STATE.mdlLeague?.playerStats.find((x) => x.playerId === p.id);
  if (m && m.games >= ENOUGH) return { source: 'MDL', g: m.games, rating: m.avgRating };
  const t = trialResult(p.id);
  if (t) return { source: 'TRIAL', g: t.g, rating: t.rating };
  const last = STATE.statsArchive?.[p.id]?.slice(-1)[0];
  if (last && last.season >= (STATE.seasonNum || 18) - 1) return { source: 'LAST', g: last.g, rating: last.rating };
  // A new career has no season behind it: everybody with a club played one before we came
  if (!Object.keys(STATE.statsArchive ?? {}).length && (STATE.seasonNum || 18) === 18 && (p.tier === 'MPL' || p.tier === 'MDL')) {
    const rating = 6.75 + (p.rating - 80) * 0.04 + playerImpact(p) * 0.07 + (hash01(`S17_${p.id}`) - 0.5) * 0.3;
    return { source: 'LAST', g: 24, rating: +rating.toFixed(2) };
  }
  return null;
}

/** Error of the analyst's reading in points: skill, and how many games there are. */
export const readingError = (g: number): number => (1 + (20 - staffSkill('ANALYST', 1)) * 0.17) * Math.sqrt(20 / Math.max(6, Math.min(40, g)));

export interface Bargain {
  p: Player;
  data: PlayerData;
  /** What the analyst thinks he is really worth in a match. */
  level: number;
  /** Points above or below his OVR, as the analyst reads them. */
  impact: number;
  /** Level that this money usually buys. */
  paid: number;
  /** level - paid */
  gap: number;
  /** Against our man in his lane. */
  gain: number;
  priceJt: number;
  wageJt: number;
}

export function assess(p: Player): Bargain | null {
  const data = dataOf(p);
  if (!data) return null;
  const who = staffOf('ANALYST')[0]?.name ?? '-';
  const noise = (hash01(`DATA_${p.id}_${who}_${STATE.seasonNum}_${Math.floor(data.g / 10)}`) - 0.5) * 2 * 1.5 * readingError(data.g);
  // A careful reader trusts a surprising number less, the more so the poorer his eye
  const sd = 0.87 * readingError(data.g);
  const impact = +clamp(((playerImpact(p) + noise) * SPREAD) / (SPREAD + sd * sd), -8, 8).toFixed(1);
  const own = isOwnPlayer(p);
  const level = (own ? p.rating : estOvr(p)) + impact;
  const free = p.tier === 'LFT';
  const priceJt = own ? calcMarketValueJt(p) : calcClubAskingPriceJt(p, STATE.config.franchiseId);
  const cheap = (free ? 5 : 0) + (p.tier === 'MDL' ? 2.5 : 0) + ((p.contract?.seasonsLeft ?? 2) <= 1 && !free ? 3 : 0) + ((p.age ?? 20) >= 26 ? 2 : (p.age ?? 20) >= 24 ? 1 : 0);
  const paid = p.rating + hype(p) - cheap;
  const rival = STATE.roster.slice(0, 5).find((x) => x?.role === p.role && x.id !== p.id);
  const mine = rival ? (rival.attrs ? calcRoleOvr(rival.attrs, rival.role) : rival.rating) + playerImpact(rival) : 60;
  return { p, data, level: +level.toFixed(1), impact, paid: +paid.toFixed(1), gap: +(level - paid).toFixed(1), gain: +(level - mine).toFixed(1), priceJt, wageJt: calcExpectedWageJt(p) };
}

/** First how much he helps, then how cheap he is, less for what we only guess about his ability. */
const worth = (b: Bargain): number => b.gain * 1.3 + b.gap * 0.4 - ((100 - scoutView(b.p).knowledge) / 100) * 4;

/** Cheap players who would help us, the best first. */
export function bargains(top = 24): Bargain[] {
  const money = STATE.finances?.transferBudgetJt ?? 0;
  return STATE.worldPlayers
    .filter((p) => !isOwnPlayer(p))
    .map(assess)
    .filter((b): b is Bargain => Boolean(b && b.gap >= 3 && b.gain >= -2 && b.priceJt <= Math.max(300, money)))
    .sort((a, b) => worth(b) - worth(a))
    .slice(0, top);
}

/** Our own players for whom others would pay more than they give us. */
export function overpriced(): Bargain[] {
  return STATE.roster
    .filter((p): p is Player => Boolean(p && !p.contract?.isLoan))
    .map(assess)
    .filter((b): b is Bargain => Boolean(b && b.gap <= -2.5))
    .sort((a, b) => a.gap - b.gap);
}

/** Free agents without numbers who look worth a trial. */
export function trialTips(top = 8): Player[] {
  return STATE.worldPlayers
    .filter((p) => p.tier === 'LFT' && !dataOf(p) && !isOwnPlayer(p))
    .map((p) => ({ p, w: estOvr(p) + ((p.age ?? 22) <= 20 ? Math.max(0, estPa(p) - estOvr(p)) * 0.25 : 0) }))
    .sort((a, b) => b.w - a.w)
    .slice(0, top)
    .map((x) => x.p);
}

export const sourceText = (d: PlayerData): string =>
  ({
    LEAGUE: L(`${d.g} game MPL musim ini`, `${d.g} MPL games this season`),
    MDL: L(`${d.g} game MDL musim ini`, `${d.g} MDL games this season`),
    LAST: L('laga musim lalu', 'last season'),
    TRIAL: L(`${d.g} game latihan bersama kita`, `${d.g} practice games with us`)
  })[d.source];

/** How sure the reading is. */
export function dataSure(b: Bargain): 'HIGH' | 'FAIR' | 'LOW' {
  const e = readingError(b.data.g) + (scoutReport(b.p.id)?.full || isOwnPlayer(b.p) ? 0 : ((100 - scoutView(b.p).knowledge) / 100) * 3);
  return e <= 2 ? 'HIGH' : e <= 3.4 ? 'FAIR' : 'LOW';
}

/** The story behind the numbers, the headline first. */
export function bargainFindings(b: Bargain): Finding[] {
  const { p } = b;
  const out: Finding[] = [];
  const own = isOwnPlayer(p);
  // Everybody of his lane in the same league with the same kind of numbers
  const mates = b.data.source === 'TRIAL' ? [] : [p, ...STATE.worldPlayers.filter((x) => x.role === p.role && x.tier === p.tier && x.id !== p.id)].map((x) => ({ x, d: dataOf(x) })).filter((m) => m.d?.source === b.data.source);
  if (b.gap <= -2.5)
    out.push({ tone: 'bad', text: own ? L(`Namanya lebih besar daripada pengaruhnya. Kalau ada yang menawar mahal, pertimbangkan untuk menjual ${p.baseName}.`, `His name is bigger than his influence. If somebody bids high, consider selling ${p.baseName}.`) : L(`Harganya mengikuti nama, bukan permainannya.`, 'His price follows his name, not his game.') });
  else if (mates.length >= 5) {
    const byRating = 1 + mates.filter((m) => m.d!.rating > b.data.rating).length;
    const byPrice = 1 + mates.filter((m) => calcMarketValueJt(m.x) > calcMarketValueJt(p)).length;
    if (byPrice > byRating) out.push({ tone: 'good', text: L(`Ratingnya nomor ${byRating} dari ${mates.length} ${p.role} di ${p.tier}, tetapi harganya baru nomor ${byPrice}.`, `His rating is ${byRating} of ${mates.length} in ${p.role} in the ${p.tier}, his price only ${byPrice}.`) });
  }
  if (!out.length) out.push(b.gap >= 3 ? { tone: 'good', text: p.tier === 'LFT' ? L(`Menurut data, ${p.baseName} lebih baik daripada kebanyakan pemain gratis.`, `By the numbers ${p.baseName} is better than most free agents.`) : L(`Menurut data, ${p.baseName} bermain lebih baik daripada harganya.`, `By the numbers ${p.baseName} plays better than his price.`) } : { tone: 'info', text: L('Harga dan permainannya kurang lebih sepadan.', 'Price and performance roughly match.') });
  if (b.impact >= 2) out.push({ tone: 'good', text: L('Tim lebih sering menang bersamanya daripada yang terlihat dari OVR: tenang di akhir, stabil, atau pintar membaca peta.', 'His teams win more than his OVR suggests: calm late, steady, or good at reading the map.') });
  else if (b.impact <= -2) out.push({ tone: 'bad', text: L('Pengaruhnya di bawah OVR-nya: sering naik turun atau hilang di saat penentuan.', 'He gives less than his OVR suggests: up and down, or missing when it counts.') });
  if (!own) out.push(b.gain >= 1 ? { tone: 'good', text: L('Diperkirakan lebih berguna daripada pemain inti kita di lane itu.', 'Probably more useful than our starter in that lane.') } : { tone: 'info', text: L('Kira-kira setara dengan pemain inti kita di lane itu.', 'About level with our starter in that lane.') });
  if ((p.age ?? 20) <= 20 && estPa(p) - estOvr(p) >= 6) out.push({ tone: 'good', text: L('Masih muda dan potensinya jauh di atas kemampuannya sekarang, jadi harganya bisa naik.', 'Young, with far more potential than ability, so his price can rise.') });
  if ((p.age ?? 20) >= 26) out.push({ tone: 'info', text: L('Usianya membuatnya murah, tetapi juga sulit dijual lagi.', 'His age makes him cheap, and hard to sell again.') });
  return out;
}
