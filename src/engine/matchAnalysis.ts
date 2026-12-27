import type { MatchFactorKey, MatchLogEntry, Player, Role, TacticalStyle } from '../types';
import { I18N, L } from '../core/i18n';
import { STATE } from '../core/state';

/**
 * Post-match analysis.
 *
 * Every game the user plays (live or quick sim) is logged with a factor breakdown from the
 * user's perspective, in edge points (≈ how much each factor pushed the game toward us):
 *   SQUAD (team strength incl. chemistry/morale), TACTICS (stance & phase plans, stance reads),
 *   COACH (perks, lane focus), DRAFT (live only), INSTRUCTIONS (player/opposition
 *   instructions), FORM (attributes & game-day form), FLOW (unmodelled swings / luck).
 * The analysis tab aggregates the season and turns patterns into assistant advice.
 */

export const FACTOR_KEYS: MatchFactorKey[] = ['SQUAD', 'TACTICS', 'COACH', 'DRAFT', 'INSTRUCTIONS', 'FORM', 'FLOW'];
const MAX_LOG = 120;

export function factorLabel(k: MatchFactorKey): string {
  switch (k) {
    case 'SQUAD':
      return L('Kualitas skuad', 'Squad Strength');
    case 'TACTICS':
      return L('Gaya main dan rencana', 'Stance & Phase Plans');
    case 'COACH':
      return L('Pelatih dan fokus lane', 'Coach Perks & Lane Focus');
    case 'DRAFT':
      return L('Draft', 'Hero Draft');
    case 'INSTRUCTIONS':
      return L('Instruksi pemain', 'Player Instructions');
    case 'FORM':
      return L('Kondisi pemain hari itu', 'Game-day Form & Attributes');
    default:
      return L('Di luar rencana', 'Game Flow (Unpredictable)');
  }
}

function log(): MatchLogEntry[] {
  if (!Array.isArray(STATE.matchLog)) STATE.matchLog = [];
  return STATE.matchLog;
}

export function recordMatchLog(entry: Omit<MatchLogEntry, 'season' | 'day'>): void {
  const l = log();
  l.push({ ...entry, season: STATE.seasonNum || 18, day: STATE.calDay });
  if (l.length > MAX_LOG) l.splice(0, l.length - MAX_LOG);
}

export function seasonLog(season = STATE.seasonNum || 18): MatchLogEntry[] {
  return log().filter((e) => e.season === season);
}

/** The two factors that mattered most in a game ("+Skuad 2.1 · −Taktik 3.0"). */
export function topFactorsText(factors: Partial<Record<MatchFactorKey, number>> | undefined, n = 2): string {
  if (!factors) return '';
  return (Object.entries(factors) as [MatchFactorKey, number][])
    .filter(([, v]) => Math.abs(v) >= 0.3)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, n)
    .map(([k, v]) => `${v >= 0 ? '+' : '−'}${factorLabel(k)} ${Math.abs(v).toFixed(1)}`)
    .join(' · ');
}

export interface SeasonAnalysis {
  games: number;
  wins: number;
  liveGames: number;
  /** null when there are no wins / losses (or no data for that factor). */
  factorWins: Record<MatchFactorKey, number | null>;
  factorLosses: Record<MatchFactorKey, number | null>;
  phase: { games: number; early: number; mid: number; late: number };
  comebacks: number;
  earlyDeficits: number;
  objectives: { turtleShare: number | null; lordShare: number | null };
  players: { id: string; name: string; role: Role; games: number; avg: number; last5: number; trend: number }[];
}

function mean(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

export function analyzeSeason(season = STATE.seasonNum || 18): SeasonAnalysis {
  const entries = seasonLog(season);
  const wins = entries.filter((e) => e.won);
  const losses = entries.filter((e) => !e.won);
  const avgFactor = (list: MatchLogEntry[], k: MatchFactorKey): number | null => {
    const vals = list.filter((e) => e.factors[k] !== undefined).map((e) => e.factors[k]!);
    return vals.length ? +mean(vals).toFixed(2) : null;
  };
  const factorWins = {} as Record<MatchFactorKey, number | null>;
  const factorLosses = {} as Record<MatchFactorKey, number | null>;
  FACTOR_KEYS.forEach((k) => {
    factorWins[k] = avgFactor(wins, k);
    factorLosses[k] = avgFactor(losses, k);
  });
  const live = entries.filter((e) => e.phaseWinners);
  const share = (side: 'U' | 'O' | 'EVEN', ph: 'early' | 'mid' | 'late') => live.filter((e) => e.phaseWinners![ph] === side).length;
  const phase = {
    games: live.length,
    early: live.length ? share('U', 'early') / live.length : 0,
    mid: live.length ? share('U', 'mid') / live.length : 0,
    late: live.length ? share('U', 'late') / live.length : 0
  };
  const earlyDeficits = live.filter((e) => e.phaseWinners!.early === 'O');
  const tU = live.reduce((a, e) => a + (e.objectives?.[0] ?? 0), 0);
  const tO = live.reduce((a, e) => a + (e.objectives?.[1] ?? 0), 0);
  const lU = live.reduce((a, e) => a + (e.objectives?.[2] ?? 0), 0);
  const lO = live.reduce((a, e) => a + (e.objectives?.[3] ?? 0), 0);

  const byPlayer = new Map<string, { name: string; role: Role; ratings: number[] }>();
  entries.forEach((e) =>
    e.players.forEach((p) => {
      const cur = byPlayer.get(p.id) ?? { name: p.name, role: p.role, ratings: [] };
      cur.ratings.push(p.rating);
      byPlayer.set(p.id, cur);
    })
  );
  const players = [...byPlayer.entries()]
    .map(([id, v]) => {
      const last5 = v.ratings.slice(-5);
      const prev = v.ratings.slice(-10, -5);
      return {
        id,
        name: v.name,
        role: v.role,
        games: v.ratings.length,
        avg: +mean(v.ratings).toFixed(2),
        last5: +mean(last5).toFixed(2),
        trend: prev.length ? +(mean(last5) - mean(prev)).toFixed(2) : 0
      };
    })
    .sort((a, b) => b.games - a.games || b.avg - a.avg);

  return {
    games: entries.length,
    wins: wins.length,
    liveGames: live.length,
    factorWins,
    factorLosses,
    phase,
    comebacks: earlyDeficits.filter((e) => e.won).length,
    earlyDeficits: earlyDeficits.length,
    objectives: { turtleShare: tU + tO ? tU / (tU + tO) : null, lordShare: lU + lO ? lU / (lU + lO) : null },
    players
  };
}

export interface AnalysisInsight {
  tone: 'good' | 'bad' | 'info';
  textId: string;
  textEn: string;
}

const FACTOR_ADVICE: Record<MatchFactorKey, [string, string]> = {
  SQUAD: ['Selisih kualitas pemain paling sering menjadi sebab kekalahan. Pertimbangkan transfer, promosi akademi, atau staf perkembangan.', 'Losses mostly come from squad quality — prioritise transfers, academy promotions or development staff.'],
  TACTICS: ['Rencana kita sering kalah dari rencana lawan. Ubah gaya main sesekali, dan periksa rencana setiap fase di menu Taktik.', 'Stance/phase plans keep losing — vary your stance and check the early/mid/late counters in Tactics.'],
  COACH: ['Lawan lebih diuntungkan oleh fokus lane mereka. Arahkan fokus kita ke lane yang paling kuat.', 'Opponents profit more from coach perks & lane focus — point Focus Lane at your strongest lane.'],
  DRAFT: ['Draft kita sering kalah. Tambah sesi Perluasan hero, dahulukan hero andalan, dan ban carry lawan.', 'Drafts keep losing — add Hero Pool sessions, use Signature Heroes and target-ban the enemy carry.'],
  INSTRUCTIONS: ['Instruksi perorangan kalah dari instruksi lawan. Tambah sesi Bedah rekaman, atau kembalikan ke otomatis.', 'Player instructions lose lane duels — add VOD/analyst work to read the opponent, or go back to AUTO.'],
  FORM: ['Kondisi pemain di hari laga kurang baik. Periksa morale dan stamina, lalu istirahatkan pemain yang menurun.', 'Poor game-day form — check morale & stamina, rotate slumping players, use Mental/Recovery training.'],
  FLOW: ['Beberapa kekalahan terjadi di luar rencana siapa pun. Tidak perlu merombak taktik.', 'Many losses came from unpredictable game flow — no need to overhaul tactics, stay the course.']
};

export function buildInsights(a: SeasonAnalysis): AnalysisInsight[] {
  const out: AnalysisInsight[] = [];
  if (a.games < 3) {
    out.push({ tone: 'info', textId: 'Data belum cukup. Mainkan beberapa game lagi, lalu staf bisa menarik kesimpulan.', textEn: 'Play a few more games so the staff has enough data to analyse.' });
    return out;
  }
  const losses = a.games - a.wins;
  if (losses >= 2) {
    // FLOW is the result-vs-expectation residual (always negative in losses): rank only the actionable factors
    const worst = FACTOR_KEYS.filter((k) => k !== 'FLOW')
      .filter((k) => a.factorLosses[k] !== null)
      .map((k) => [k, a.factorLosses[k]!] as [MatchFactorKey, number])
      .sort((x, y) => x[1] - y[1])[0];
    if (worst && worst[1] < -0.4) out.push({ tone: 'bad', textId: `${factorLabel(worst[0])} (rata-rata ${worst[1].toFixed(1)} saat kalah): ${FACTOR_ADVICE[worst[0]][0]}`, textEn: `${factorLabel(worst[0])} (avg ${worst[1].toFixed(1)} in losses): ${FACTOR_ADVICE[worst[0]][1]}` });
    if ((a.factorLosses.FLOW ?? 0) < -3) out.push({ tone: 'info', textId: FACTOR_ADVICE.FLOW[0], textEn: FACTOR_ADVICE.FLOW[1] });
  }
  if (a.wins >= 2) {
    const best = FACTOR_KEYS.filter((k) => k !== 'FLOW' && a.factorWins[k] !== null)
      .map((k) => [k, a.factorWins[k]!] as [MatchFactorKey, number])
      .sort((x, y) => y[1] - x[1])[0];
    if (best && best[1] > 0.4) out.push({ tone: 'good', textId: `Kekuatan utama saat menang: ${factorLabel(best[0])} (+${best[1].toFixed(1)}). Pertahankan.`, textEn: `Main strength in wins: ${factorLabel(best[0])} (+${best[1].toFixed(1)}). Keep it up.` });
  }
  if (a.phase.games >= 3) {
    if (a.phase.late < 0.4) out.push({ tone: 'bad', textId: `Hanya unggul di ${Math.round(a.phase.late * 100)}% fase akhir. Coba gaya main Kuat di akhir, atau tambah latihan Makro tengah dan akhir.`, textEn: `Only ahead in ${Math.round(a.phase.late * 100)}% of late games — consider Late Scaling, Peel/Bodyguard/Safe Scaling instructions, or Mid/Late Macro training.` });
    if (a.phase.early < 0.4) out.push({ tone: 'bad', textId: `Fase awal sering lepas (${Math.round((1 - a.phase.early) * 100)}% game). Coba rencana Farm aman, atau tambah latihan Rotasi awal.`, textEn: `Often behind early (${Math.round((1 - a.phase.early) * 100)}% of games) — try the Safe Freeze early plan, Tempo Ganker, or Early Rotation training.` });
  }
  if (a.objectives.lordShare !== null && a.objectives.lordShare < 0.4) out.push({ tone: 'bad', textId: `Hanya ${Math.round(a.objectives.lordShare * 100)}% Lord yang menjadi milik kita. Tambah latihan Turtle dan Lord, dan periksa rencana Lord.`, textEn: `Lord control only ${Math.round(a.objectives.lordShare * 100)}% — use Lord/Turtle Dance Lab training and review your Lord call.` });
  if (a.earlyDeficits >= 3) out.push({ tone: a.comebacks / a.earlyDeficits >= 0.3 ? 'good' : 'info', textId: `Tim bangkit di ${a.comebacks} dari ${a.earlyDeficits} game setelah kalah di fase awal.`, textEn: `Comebacks: ${a.comebacks} of ${a.earlyDeficits} games after losing the early game.` });
  // One sentence for everybody in the same boat, not one each
  const regulars = a.players.filter((p) => p.games >= 4 && STATE.roster.some((x) => x?.id === p.id));
  const names = (l: typeof regulars): [string, string] => {
    const n = l.map((p) => `${p.name} (${p.last5.toFixed(1)})`);
    const last = n.pop();
    return n.length ? [`${n.join(', ')} dan ${last}`, `${n.join(', ')} and ${last}`] : [last ?? '', last ?? ''];
  };
  const low = regulars.filter((p) => p.last5 < 6.4).sort((x, y) => x.last5 - y.last5);
  const high = regulars.filter((p) => p.last5 >= 7.6).sort((x, y) => y.last5 - x.last5);
  if (low.length) out.push({ tone: 'bad', textId: `Rating lima game terakhir rendah: ${names(low)[0]}. Ajak bicara, atau beri istirahat.`, textEn: `Low rating over the last five games: ${names(low)[1]}. Talk to them, or give them a rest.` });
  if (high.length) out.push({ tone: 'good', textId: `Sedang dalam bentuk terbaik: ${names(high)[0]} di lima game terakhir.`, textEn: `In top form over the last five games: ${names(high)[1]}.` });
  const stances = Object.entries(STATE.userStanceLog ?? {}) as [TacticalStyle, number][];
  const total = stances.reduce((a2, [, n]) => a2 + n, 0);
  if (total >= 5) {
    const [dom, n] = stances.sort((x, y) => y[1] - x[1])[0];
    if (n / total >= 0.7) out.push({ tone: 'info', textId: `Gaya main ${I18N.id.styles[dom].name} dipakai di ${Math.round((n / total) * 100)}% laga. Analis lawan mulai membacanya, jadi ubah sesekali.`, textEn: `You used ${dom} in ${Math.round((n / total) * 100)}% of matches — rival analysts are reading it. Mix it up.` });
  }
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const avgStam = mean(starters.map((p) => p.stamina ?? 92));
  if (starters.length && avgStam < 60) out.push({ tone: 'bad', textId: `Stamina pemain inti rata-rata ${Math.round(avgStam)}%. Beri satu sesi istirahat sebelum laga berikutnya.`, textEn: `Starters average ${Math.round(avgStam)}% stamina — add Rest/Recovery sessions before the next match.` });
  return out;
}
