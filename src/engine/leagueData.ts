import type { GameLogEntry, Role, SeasonPlayerStat } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroById, getHeroByName } from '../data/heroes';
import { ROLES } from '../data/rosters';
import { sideOf, wonBy } from './gameLog';
import { ensureSeasonStats, kdaOf } from './seasonStats';

/** The league in numbers for the Data Hub: clubs, players against their lane, and heroes. Only games anybody can watch. */

export interface Finding {
  text: string;
  tone: 'good' | 'bad' | 'info';
}
const mean = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const log = (): GameLogEntry[] => STATE.gameLog?.games ?? [];

// ===== Clubs =====

export type ClubMetric = 'win' | 'kills' | 'deaths' | 'turtles' | 'lords' | 'towers' | 'mins';
export const CLUB_METRICS: ClubMetric[] = ['win', 'kills', 'deaths', 'turtles', 'lords', 'towers', 'mins'];
/** Length is a matter of style, neither good nor bad. */
export const LOW_IS_GOOD = new Set<string>(['deaths']);
export type ClubRow = { id: string; short: string; name: string; g: number } & Record<ClubMetric, number>;

export function clubRows(): ClubRow[] {
  const stats = ensureSeasonStats().teams;
  return STATE.teams
    .filter((t) => stats[t.id]?.g)
    .map((t) => {
      const s = stats[t.id];
      const per = (n: number): number => n / s.g;
      const played = t.gameW + t.gameL;
      const own = log().filter((x) => x.teams.includes(t.id));
      return { id: t.id, short: t.short, name: t.name.replace(/ \(S\d+\)$/, ''), g: s.g, win: played ? t.gameW / played : 0, kills: per(s.k), deaths: per(s.d), turtles: per(s.turtles), lords: per(s.lords), towers: per(s.towers), mins: mean(own.map((x) => x.mins)) };
    });
}

/** Place of a row for a value, 1 for the best; equal values share a place. */
export function placeOf<T>(rows: T[], me: T, value: (r: T) => number, lowIsGood = false): number {
  const mine = value(me);
  return 1 + rows.filter((r) => (lowIsGood ? value(r) < mine - 1e-9 : value(r) > mine + 1e-9)).length;
}

const CLUB_WORDS: Record<ClubMetric, [string, string]> = {
  win: ['persentase menang', 'win rate'],
  kills: ['jumlah kill', 'kills'],
  deaths: ['jumlah kematian', 'deaths'],
  turtles: ['penguasaan Turtle', 'Turtles'],
  lords: ['penguasaan Lord', 'Lords'],
  towers: ['menara yang dihancurkan', 'turrets'],
  mins: ['lama game', 'game length']
};

/** Where we stand out against the other clubs, best or worst. */
export function ourPlaces(): Finding[] {
  const rows = clubRows();
  const us = rows.find((r) => r.id === 'USER');
  if (!us || us.g < 4 || rows.length < 5) return [];
  const list = CLUB_METRICS.filter((m) => m !== 'mins' && m !== 'win').map((m) => ({ m, place: placeOf(rows, us, (r) => r[m], LOW_IS_GOOD.has(m)) }));
  const out: Finding[] = [];
  const best = [...list].sort((a, b) => a.place - b.place)[0];
  const worst = [...list].sort((a, b) => b.place - a.place)[0];
  if (worst.place >= rows.length - 1) out.push({ tone: 'bad', text: L(`Kita ada di posisi ${worst.place} dari ${rows.length} klub untuk ${CLUB_WORDS[worst.m][0]}. ${ADVICE[worst.m][0]}`, `We rank ${worst.place} of ${rows.length} clubs for ${CLUB_WORDS[worst.m][1]}. ${ADVICE[worst.m][1]}`) });
  if (best.place <= 2) out.push({ tone: 'good', text: L(`Kita ada di posisi ${best.place} dari ${rows.length} klub untuk ${CLUB_WORDS[best.m][0]}.`, `We rank ${best.place} of ${rows.length} clubs for ${CLUB_WORDS[best.m][1]}.`) });
  return out;
}
const ADVICE: Record<ClubMetric, [string, string]> = {
  win: ['', ''],
  mins: ['', ''],
  kills: ['Coba rencana yang lebih menekan di fase awal.', 'Try a plan that presses harder early.'],
  deaths: ['Kurangi pertarungan yang tidak perlu, misalnya dengan rencana Farm aman.', 'Take fewer needless fights, for example with the safe farming plan.'],
  turtles: ['Tambah latihan Turtle dan Lord.', 'Train Turtle and Lord more.'],
  lords: ['Tambah latihan Turtle dan Lord, lalu periksa rencana Lord.', 'Train Turtle and Lord more, and check the Lord plan.'],
  towers: ['Kemenangan pertarungan belum jadi menara. Latih makro tengah dan akhir.', 'Won fights do not become turrets yet. Train mid and late macro.']
};

// ===== Players =====

export type PlayerMetric = 'rating' | 'kda' | 'kills' | 'deaths' | 'assists' | 'part' | 'mvp' | 'pool';
export const PLAYER_METRICS: PlayerMetric[] = ['rating', 'kda', 'kills', 'deaths', 'assists', 'part', 'mvp', 'pool'];
export type PlayerRowData = { id: string; name: string; role: Role; teamId: string; g: number } & Record<PlayerMetric, number>;

const rowOf = (id: string, p: SeasonPlayerStat): PlayerRowData => {
  const tm = ensureSeasonStats().teams[p.teamId];
  const teamKills = tm?.g ? (tm.k / tm.g) * p.g : 0;
  return { id, name: p.name, role: p.role, teamId: p.teamId, g: p.g, rating: p.rating / p.g, kda: kdaOf(p), kills: p.k / p.g, deaths: p.d / p.g, assists: p.a / p.g, part: teamKills ? Math.min(1, (p.k + p.a) / teamKills) : 0, mvp: p.mvp / p.g, pool: p.heroes.length };
};

/** Everybody who played; `regular` leaves out men with too few games for a fair average. */
export function playerRows(regular = true): PlayerRowData[] {
  const all = Object.entries(ensureSeasonStats().players).filter(([, p]) => p.g > 0);
  const min = regular ? Math.max(1, Math.ceil(Math.max(0, ...all.map(([, p]) => p.g)) * 0.3)) : 1;
  return all.filter(([, p]) => p.g >= min).map(([id, p]) => rowOf(id, p));
}

/** His lane mates in the league, himself included. */
export function lanePeers(p: PlayerRowData): PlayerRowData[] {
  const l = playerRows().filter((x) => x.role === p.role);
  return l.some((x) => x.id === p.id) ? l : [...l, p];
}

const PLAYER_WORDS: Record<PlayerMetric, [string, string]> = {
  rating: ['rating', 'rating'],
  kda: ['KDA', 'KDA'],
  kills: ['kill per game', 'kills a game'],
  deaths: ['bertahan hidup', 'staying alive'],
  assists: ['assist per game', 'assists a game'],
  part: ['keterlibatan dalam kill', 'kill participation'],
  mvp: ['jumlah MVP', 'MVP awards'],
  pool: ['variasi hero', 'range of heroes']
};
const FIX: Partial<Record<PlayerMetric, [string, string]>> = {
  deaths: ['Beri dia instruksi yang lebih aman.', 'Give him a safer instruction.'],
  part: ['Dia sering jauh dari pertarungan tim.', 'He is often far from the team fights.'],
  pool: ['Latihan hero pool bisa membantunya, dan lawan mudah menutup draft-nya.', 'Hero pool training would help; he is easy to ban out.'],
  kills: ['Arahkan lebih banyak bantuan ke lane-nya.', 'Send more help to his lane.']
};

export function playerFindings(p: PlayerRowData): Finding[] {
  const peers = lanePeers(p);
  const n = peers.length;
  if (n < 4 || p.g < 4) return [{ tone: 'info', text: L(`${p.name} baru bermain ${p.g} game, jadi angkanya belum bisa banyak dinilai.`, `${p.name} has only played ${p.g} games, too few to judge.`) }];
  const places = PLAYER_METRICS.map((m) => ({ m, place: placeOf(peers, p, (x) => x[m], LOW_IS_GOOD.has(m)) }));
  const words = (l: { m: PlayerMetric }[]): [string, string] => [l.map((x) => PLAYER_WORDS[x.m][0]).join(' dan '), l.map((x) => PLAYER_WORDS[x.m][1]).join(' and ')];
  const out: Finding[] = [];
  const top = places.filter((x) => x.place <= 2 && x.m !== 'rating').sort((a, b) => a.place - b.place).slice(0, 2);
  const low = places.filter((x) => x.place >= n - 1 && x.m !== 'rating' && x.m !== 'mvp').sort((a, b) => b.place - a.place).slice(0, 1);
  const r = places[0].place;
  if (top.length) out.push({ tone: 'good', text: L(`${p.name} termasuk dua ${p.role} terbaik di liga untuk ${words(top)[0]}.`, `${p.name} is among the two best ${p.role} players in the league for ${words(top)[1]}.`) });
  if (low.length) out.push({ tone: 'bad', text: L(`Untuk ${words(low)[0]}, ${p.name} ada di posisi ${low[0].place} dari ${n} ${p.role}.${p.teamId === 'USER' && FIX[low[0].m] ? ` ${FIX[low[0].m]![0]}` : ''}`, `For ${words(low)[1]} ${p.name} ranks ${low[0].place} of ${n} in ${p.role}.${p.teamId === 'USER' && FIX[low[0].m] ? ` ${FIX[low[0].m]![1]}` : ''}`) });
  if (!top.length || r <= 2) out.push({ tone: r <= Math.ceil(n / 3) ? 'good' : r > (n * 2) / 3 ? 'bad' : 'info', text: L(`Rating rata-ratanya ${p.rating.toFixed(2)}, posisi ${r} dari ${n} ${p.role}.`, `He averages a ${p.rating.toFixed(2)} rating, ${r} of ${n} in ${p.role}.`) });
  const f = playerGames(p.id).slice(-10).map((x) => x.rating);
  if (f.length === 10) {
    const d = mean(f.slice(5)) - mean(f.slice(0, 5));
    if (Math.abs(d) >= 0.4) out.push({ tone: d > 0 ? 'good' : 'bad', text: d > 0 ? L(`Permainannya sedang naik: rating lima game terakhir ${mean(f.slice(5)).toFixed(1)}, sebelumnya ${mean(f.slice(0, 5)).toFixed(1)}.`, `He is improving: ${mean(f.slice(5)).toFixed(1)} over the last five games, ${mean(f.slice(0, 5)).toFixed(1)} before.`) : L(`Permainannya sedang turun: rating lima game terakhir ${mean(f.slice(5)).toFixed(1)}, sebelumnya ${mean(f.slice(0, 5)).toFixed(1)}.`, `He is slipping: ${mean(f.slice(5)).toFixed(1)} over the last five games, ${mean(f.slice(0, 5)).toFixed(1)} before.`) });
  }
  return out;
}

export interface PlayerGame {
  day: number;
  g: number;
  foe: string;
  won: boolean;
  heroId: string;
  kda: [number, number, number];
  rating: number;
}
/** His recorded games of this season, oldest first. */
export function playerGames(id: string): PlayerGame[] {
  const out: PlayerGame[] = [];
  log().forEach((x) =>
    ([0, 1] as const).forEach((s) => {
      const i = x.players[s].indexOf(id);
      const l = x.lines?.[s][i];
      if (i < 0 || !l) return;
      out.push({ day: x.day, g: x.g, foe: x.teams[1 - s], won: x.winner === s, heroId: x.picks[s][i], kda: [l[0], l[1], l[2]], rating: l[3] });
    })
  );
  return out;
}

/** The heroes he played this season, with results. */
export function playerHeroes(id: string): { heroId: string; g: number; w: number }[] {
  const m = new Map<string, { heroId: string; g: number; w: number }>();
  log().forEach((x) =>
    ([0, 1] as const).forEach((s) => {
      const h = x.picks[s][x.players[s].indexOf(id)];
      if (!h) return;
      const r = m.get(h) ?? { heroId: h, g: 0, w: 0 };
      r.g++;
      if (x.winner === s) r.w++;
      m.set(h, r);
    })
  );
  return [...m.values()].sort((a, b) => b.g - a.g || b.w - a.w);
}

// ===== Heroes =====

export interface HeroRow {
  id: string;
  name: string;
  role: Role;
  tier: string;
  picks: number;
  bans: number;
  wins: number;
  /** Share of the games he was picked or banned in. */
  presence: number;
  rate: number;
}

export function heroRows(): HeroRow[] {
  const games = log();
  const m = new Map<string, { p: number; b: number; w: number; lanes: number[] }>();
  const of = (id: string): { p: number; b: number; w: number; lanes: number[] } => {
    const r = m.get(id) ?? { p: 0, b: 0, w: 0, lanes: [0, 0, 0, 0, 0] };
    m.set(id, r);
    return r;
  };
  games.forEach((x) =>
    ([0, 1] as const).forEach((s) => {
      x.picks[s].forEach((id, i) => {
        if (!id) return;
        const r = of(id);
        r.p++;
        r.lanes[i]++;
        if (x.winner === s) r.w++;
      });
      x.bans[s].forEach((id) => id && of(id).b++);
    })
  );
  return [...m.entries()]
    .map(([id, r]): HeroRow | null => {
      const h = getHeroById(id);
      if (!h) return null;
      return { id, name: h.name, role: r.p ? ROLES[r.lanes.indexOf(Math.max(...r.lanes))] : (h.primaryRoles[0] as Role), tier: getEffectiveMetaTier(h, STATE.currentPatch), picks: r.p, bans: r.b, wins: r.w, presence: (r.p + r.b) / Math.max(1, games.length), rate: r.p ? r.w / r.p : 0 };
    })
    .filter((x): x is HeroRow => Boolean(x))
    .sort((a, b) => b.presence - a.presence);
}

/** Picks from which a win rate says something. */
export const FAIR_PICKS = (): number => Math.max(4, Math.round(log().length * 0.06));

/** Heroes that win a lot and are often left open. */
export const sleepers = (rows = heroRows()): HeroRow[] => rows.filter((h) => h.picks >= FAIR_PICKS() && h.rate >= 0.58 && h.bans / Math.max(1, log().length) < 0.25).sort((a, b) => b.rate - a.rate || b.picks - a.picks);

/** Winning heroes that are favourites of our own starters. */
export function forUs(rows = heroRows()): { hero: HeroRow; player: string }[] {
  const out: { hero: HeroRow; player: string }[] = [];
  STATE.roster.slice(0, 5).forEach((p) =>
    (p?.signatureHeroes ?? []).forEach((n) => {
      const id = getHeroByName(n)?.id;
      const h = rows.find((x) => x.id === id);
      if (p && h && h.picks >= 3) out.push({ hero: h, player: p.baseName });
    })
  );
  return out.sort((a, b) => b.hero.rate - a.hero.rate).slice(0, 5);
}

export function leagueFindings(): Finding[] {
  const out: Finding[] = [];
  const games = log().length;
  const rows = heroRows();
  if (games >= 8 && rows[0]) {
    out.push({ tone: 'info', text: L(`${rows[0].name} dipilih atau di-ban di ${Math.round(rows[0].presence * 100)}% game, paling banyak di liga.`, `${rows[0].name} is picked or banned in ${Math.round(rows[0].presence * 100)}% of the games, more than anybody.`) });
    const s = sleepers(rows)[0];
    if (s) out.push({ tone: 'good', text: L(`${s.name} sering lolos dari ban, padahal menang ${s.wins} dari ${s.picks} game. Layak dicoba di draft.`, `${s.name} often stays open, yet won ${s.wins} of ${s.picks} games. Worth a try.`) });
  }
  return out;
}

export function clubFindings(): Finding[] {
  const rows = clubRows();
  if (rows.length < 5 || Math.max(...rows.map((r) => r.g)) < 4) return [];
  const top = (m: ClubMetric, low = false): ClubRow => [...rows].sort((a, b) => (low ? a[m] - b[m] : b[m] - a[m]))[0];
  const k = top('kills');
  const d = top('deaths', true);
  const text = k.id === d.id ? L(`${k.name} paling banyak mengumpulkan kill dan paling jarang mati di liga.`, `${k.name} kill the most and die the least in the league.`) : L(`${k.name} paling banyak mengumpulkan kill (${k.kills.toFixed(1)} per game), ${d.name} paling jarang mati (${d.deaths.toFixed(1)}).`, `${k.name} kill the most (${k.kills.toFixed(1)} a game), ${d.name} die the least (${d.deaths.toFixed(1)}).`);
  return [...ourPlaces(), { tone: 'info', text }];
}

/** Heroes opponents beat us with, most wins first. */
export function heroesAgainstUs(): { heroId: string; g: number; w: number }[] {
  const m = new Map<string, { heroId: string; g: number; w: number }>();
  log()
    .filter((x) => x.teams.includes('USER'))
    .forEach((x) =>
      x.picks[1 - sideOf(x, 'USER')].forEach((id) => {
        if (!id) return;
        const r = m.get(id) ?? { heroId: id, g: 0, w: 0 };
        r.g++;
        if (!wonBy(x, 'USER')) r.w++;
        m.set(id, r);
      })
    );
  return [...m.values()].filter((x) => x.w > 0).sort((a, b) => b.w - a.w || a.g - b.g);
}
