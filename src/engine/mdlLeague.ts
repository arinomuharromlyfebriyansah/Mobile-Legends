import { playerImpact } from './playerValue';
import { playerBoard } from './seasonStats';
import { sendLetter } from './inboxVoice';
import { addLog } from '../core/activityLog';
import { fillEmptyLanes } from './lineup';
import { getClubHeadCoach, getMdlCoachBonus } from './coachCarousel';
import type {
  MdlBracketMatch,
  MdlLeagueState,
  MdlPlayerStat,
  MdlTeamStanding,
  Player,
  PreSeasonCupMatch,
  PreSeasonCupState,
  Role,
  SeasonAwards,
  SeasonAwardWinner,
  Team
} from '../types';
import { L } from '../core/i18n';
import { clamp, hashSeed } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { MDL_CLUBS } from '../data/activeDatabase';
import { S18_CLUBS } from '../data/clubs';
import { COACHES, ROLES } from '../data/rosters';
import { adjustChemistry, pushInboxMessage } from './lockerRoom';
import { startMatchExperience } from './liveMatch';
import { addMorale, calcUserTeamStats, gameWinProb } from './team';

export interface InternationalEventInfo {
  eventName: string;
  eventShort: string;
  isMSeries: boolean;
}

/**
 * Rule 03 Sec 5: Even Seasons (S18, S20...) = M-Series (M8, M9...);
 * Odd Seasons (S19, S21...) = MSC / Esports World Cup.
 */
export function getInternationalEventInfo(seasonNum: number): InternationalEventInfo {
  const s = seasonNum || 18;
  const isEven = s % 2 === 0;
  if (isEven) {
    const mNum = 8 + Math.max(0, Math.floor((s - 18) / 2));
    return {
      eventName: `M${mNum} World Championship`,
      eventShort: `M${mNum}`,
      isMSeries: true
    };
  }
  const year = 2026 + Math.max(1, Math.ceil((s - 18) / 2));
  return {
    eventName: `MSC / Esports World Cup ${year}`,
    eventShort: `MSC ${year}`,
    isMSeries: false
  };
}

const blankStat = (p: Player): MdlPlayerStat => ({
  playerId: p.id,
  name: p.baseName,
  role: p.role,
  clubId: p.clubId || p.orgId,
  clubShort: p.orgShort,
  age: p.age ?? 18,
  ovr: p.rating,
  potential: p.potential ?? 84,
  games: 0,
  wins: 0,
  mvps: 0,
  avgRating: 7.0,
  isWonderkid: Boolean(p.isWonderkid || (p.potential ?? 80) >= 90)
});

/** Average of the five who would play: the best of every lane. */
function mdlPower(squad: Player[]): number {
  const best = ROLES.map((r) => Math.max(0, ...squad.filter((p) => p.role === r).map((p) => p.rating))).filter(Boolean);
  const used = ROLES.map((r) => squad.filter((p) => p.role === r).sort((x, y) => y.rating - x.rating)[0]).filter(Boolean);
  return best.reduce((a, b) => a + b, 0) / Math.max(1, best.length) + used.reduce((a, p) => a + playerImpact(p), 0) / Math.max(1, used.length);
}

export function initMdlLeague(seasonNum: number): MdlLeagueState {
  const mdlPlayers = STATE.worldPlayers.filter((p) => p.tier === 'MDL');
  const rng = hashSeed(`MDL_INIT_S${seasonNum}_${STATE.seed}`);

  const teams: MdlTeamStanding[] = [
    ...MDL_CLUBS.map((mc) => {
      const roster = mdlPlayers.filter((p) => p.clubId === mc.id);
      const avg = (roster.length ? mdlPower(roster) : 72 + rng() * 3) + getMdlCoachBonus(mc.id);
      return {
        id: mc.id,
        name: mc.name,
        short: mc.short,
        color: mc.color,
        parentOrgId: mc.parentOrgId,
        power: +avg.toFixed(1),
        wins: 0,
        losses: 0,
        gameW: 0,
        gameL: 0,
        eliminated: false,
        qualified: false
      };
    })
  ];

  const playerStats: MdlPlayerStat[] = mdlPlayers.map(blankStat);

  const state: MdlLeagueState = {
    seasonNum,
    phase: 'SWISS',
    swissRound: 0,
    teams,
    playerStats,
    playoffMatches: [],
    championName: null,
    mvpPlayer: null,
    lastWeekSimulated: 0
  };
  STATE.mdlLeague = state;
  return state;
}

export function getSortedMdlStandings(mdl: MdlLeagueState): MdlTeamStanding[] {
  return [...mdl.teams].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const diffB = b.gameW - b.gameL;
    const diffA = a.gameW - a.gameL;
    if (diffB !== diffA) return diffB - diffA;
    return b.power - a.power;
  });
}

function simMdlSeries(a: MdlTeamStanding, b: MdlTeamStanding, bo: 3 | 5, mdl: MdlLeagueState): { scoreA: number; scoreB: number; winner: MdlTeamStanding } {
  const rng = STATE.rng;
  const need = Math.ceil(bo / 2);
  let sa = 0;
  let sb = 0;
  while (sa < need && sb < need) {
    const probA = gameWinProb(a.power - b.power);
    if (rng() < probA) sa++;
    else sb++;
  }
  const winner = sa > sb ? a : b;
  const gCount = sa + sb;

  const impact = new Map(STATE.worldPlayers.filter((p) => p.tier === 'MDL').map((p) => [p.id, playerImpact(p)]));
  // Update real MDL player stats for scouting!
  const updateTeamPlayers = (tm: MdlTeamStanding, won: boolean) => {
    const squad = mdl.playerStats.filter((ps) => ps.clubId === tm.id);
    if (!squad.length) return;
    let mvpIdx = -1;
    let bestR = -1;
    squad.forEach((ps, idx) => {
      const perf = clamp(6.5 + (ps.ovr - 71) * 0.14 + (impact.get(ps.playerId) ?? 0) * 0.07 + (won ? 0.65 : -0.45) + (rng() - 0.45) * 1.4, 5.0, 9.8);
      const prevTotal = ps.avgRating * ps.games;
      ps.games += gCount;
      if (won) ps.wins += won ? (tm.id === a.id ? sa : sb) : 0;
      ps.avgRating = +((prevTotal + perf * gCount) / Math.max(1, ps.games)).toFixed(2);
      if (won && perf > bestR) {
        bestR = perf;
        mvpIdx = idx;
      }
    });
    if (won && mvpIdx >= 0) {
      squad[mvpIdx].mvps++;
    }
  };

  updateTeamPlayers(a, winner.id === a.id);
  updateTeamPlayers(b, winner.id === b.id);
  return { scoreA: sa, scoreB: sb, winner };
}

export function simMdlWeek(weekNum: number): void {
  if (weekNum < 1 || weekNum > 8) return;
  if (!STATE.mdlLeague) initMdlLeague(STATE.seasonNum || 18);
  const mdl = STATE.mdlLeague!;
  if (mdl.lastWeekSimulated >= weekNum || mdl.phase === 'COMPLETED') return;
  mdl.lastWeekSimulated = weekNum;

  // Refresh MDL club powers dynamically (in case user promoted an academy star!)
  mdl.teams.forEach((tm) => {
    const real = STATE.worldPlayers.filter((p) => p.tier === 'MDL' && p.clubId === tm.id);
    if (real.length >= 3) tm.power = +mdlPower(real).toFixed(1);
  });
  // Players sent down since the start join the statistics; whoever moved up keeps his numbers but plays no more
  const here = new Map(STATE.worldPlayers.filter((p) => p.tier === 'MDL').map((p) => [p.id, p]));
  mdl.playerStats.forEach((ps) => (ps.clubId = here.get(ps.playerId)?.clubId ?? `UP_${ps.playerId}`));
  const known = new Set(mdl.playerStats.map((ps) => ps.playerId));
  mdl.playerStats.push(...[...here.values()].filter((p) => !known.has(p.id)).map(blankStat));

  if (weekNum <= 5 && mdl.phase === 'SWISS') {
    mdl.swissRound = weekNum;
    const sorted = getSortedMdlStandings(mdl);
    for (let i = 0; i < sorted.length; i += 2) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (!a || !b) continue;
      const res = simMdlSeries(a, b, 3, mdl);
      a.gameW += res.scoreA;
      a.gameL += res.scoreB;
      b.gameW += res.scoreB;
      b.gameL += res.scoreA;
      if (res.winner.id === a.id) {
        a.wins++;
        b.losses++;
      } else {
        b.wins++;
        a.losses++;
      }
    }

    if (weekNum === 5) {
      const finalSwiss = getSortedMdlStandings(mdl);
      finalSwiss.forEach((tm, idx) => {
        tm.qualified = idx < 8;
        tm.eliminated = idx >= 8;
      });
      mdl.phase = 'PLAYOFFS';

      // Send MDL Scout Spotlight Alert to Inbox
      const topScout = [...mdl.playerStats].filter((ps) => ps.games > 0).sort((a, b) => b.avgRating - a.avgRating || b.mvps - a.mvps)[0];
      if (topScout) {
        sendLetter('mdl_spotlight', {
          category: 'SCOUT',
          slots: { pemain: topScout.name, klub: topScout.clubShort },
          chips: [`${topScout.role}, usia ${topScout.age}`, `Rating ${topScout.avgRating}`, `${topScout.mvps} MVP`],
          titleEn: `MDL Scout Report: ${topScout.name} (${topScout.clubShort}) On Fire!`,
          bodyEn: `MDL Indonesia Swiss Stage is complete! ${topScout.name} (${topScout.role}, Age ${topScout.age}, OVR ${topScout.ovr}, PA ${topScout.potential}) leads MDL with ⭐ ${topScout.avgRating} (${topScout.mvps} MVPs). Check Competitions → MDL Indonesia to scout prospects!`
        });
      }
    }
    return;
  }

  // Weeks 6–8: Top 8 MDL Playoffs
  const seeds = getSortedMdlStandings(mdl).slice(0, 8);
  const byName = (nm: string) => mdl.teams.find((t) => t.name === nm) || seeds[0];

  if (weekNum === 6 && mdl.playoffMatches.length === 0) {
    const pairs: [MdlTeamStanding, MdlTeamStanding, string][] = [
      [seeds[0], seeds[7], 'MDL QF 1'],
      [seeds[3], seeds[4], 'MDL QF 2'],
      [seeds[1], seeds[6], 'MDL QF 3'],
      [seeds[2], seeds[5], 'MDL QF 4']
    ];
    pairs.forEach(([a, b, label]) => {
      const res = simMdlSeries(a, b, 3, mdl);
      mdl.playoffMatches.push({
        label,
        teamA: a.name,
        teamB: b.name,
        scoreA: res.scoreA,
        scoreB: res.scoreB,
        winner: res.winner.name
      });
    });
  } else if (weekNum === 7 && mdl.playoffMatches.length === 4) {
    const qf = mdl.playoffMatches;
    const sfPairs: [MdlTeamStanding, MdlTeamStanding, string][] = [
      [byName(qf[0].winner), byName(qf[1].winner), 'MDL SF 1'],
      [byName(qf[2].winner), byName(qf[3].winner), 'MDL SF 2']
    ];
    sfPairs.forEach(([a, b, label]) => {
      const res = simMdlSeries(a, b, 5, mdl);
      mdl.playoffMatches.push({
        label,
        teamA: a.name,
        teamB: b.name,
        scoreA: res.scoreA,
        scoreB: res.scoreB,
        winner: res.winner.name
      });
    });
  } else if (weekNum === 8 && mdl.playoffMatches.length === 6) {
    const sf1 = mdl.playoffMatches[4];
    const sf2 = mdl.playoffMatches[5];
    const a = byName(sf1.winner);
    const b = byName(sf2.winner);
    const res = simMdlSeries(a, b, 5, mdl);
    const gf: MdlBracketMatch = {
      label: 'MDL GRAND FINAL',
      teamA: a.name,
      teamB: b.name,
      scoreA: res.scoreA,
      scoreB: res.scoreB,
      winner: res.winner.name
    };
    mdl.playoffMatches.push(gf);
    mdl.championName = res.winner.name;
    mdl.phase = 'COMPLETED';
    const topMvp = [...mdl.playerStats].filter((ps) => ps.games > 0).sort((x, y) => y.mvps - x.mvps || y.avgRating - x.avgRating)[0] || null;
    mdl.mvpPlayer = topMvp;

    sendLetter('mdl_champion', {
      category: 'COMPETITION',
      slots: { klub: res.winner.name, skor: `${res.scoreA}-${res.scoreB}` },
      chips: [topMvp && `MVP: ${topMvp.name} (${topMvp.clubShort})`],
      titleEn: `MDL Indonesia Champion: ${res.winner.name}!`,
      bodyEn: `${res.winner.name} won the MDL Indonesia title (${res.scoreA}-${res.scoreB} in the Grand Final)!${topMvp ? ` MDL MVP: ${topMvp.name} (${topMvp.clubShort}, ⭐ ${topMvp.avgRating}, OVR ${topMvp.ovr}).` : ''}`
    });
  }
}

// ===== PRE-SEASON CUP (WEEK 0 — 4-TEAM INVITATIONAL) =====
export function initPreSeasonCup(seasonNum: number): PreSeasonCupState {
  const userTeam = STATE.teams.find((tm) => tm.isUser);
  const rivals = STATE.teams
    .filter((tm) => !tm.isUser)
    .sort((a, b) => b.power - a.power)
    .slice(0, 3);

  const participants = [
    userTeam
      ? { id: userTeam.id, name: userTeam.name, short: userTeam.short, power: calcUserTeamStats().total, style: STATE.stance }
      : { id: 'USER', name: STATE.config.teamName, short: 'YOU', power: 80, style: STATE.stance },
    ...rivals.map((r) => ({ id: r.id, name: r.name, short: r.short, power: r.power, style: r.style }))
  ];

  const cup: PreSeasonCupState = {
    seasonNum,
    status: 'PENDING',
    participants,
    semi1: null,
    semi2: null,
    final: null,
    championName: null,
    userOutcome: null
  };
  STATE.preSeasonCup = cup;
  return cup;
}

function quickBo3PreSeason(a: { id: string; name: string; power: number }, b: { id: string; name: string; power: number }): PreSeasonCupMatch {
  const rng = STATE.rng;
  let sa = 0;
  let sb = 0;
  while (sa < 2 && sb < 2) {
    const probA = gameWinProb(a.power - b.power);
    if (rng() < probA) sa++;
    else sb++;
  }
  const win = sa > sb ? a : b;
  return {
    aId: a.id,
    aName: a.name,
    bId: b.id,
    bName: b.name,
    scoreA: sa,
    scoreB: sb,
    winnerId: win.id,
    winnerName: win.name
  };
}

function finalizePreSeasonOutcome(cup: PreSeasonCupState, outcome: 'CHAMPION' | 'RUNNER_UP' | 'SEMI'): void {
  cup.status = 'COMPLETED';
  cup.userOutcome = outcome;
  const chemBoost = outcome === 'CHAMPION' ? 8 : outcome === 'RUNNER_UP' ? 6 : 4;
  const morBoost = outcome === 'CHAMPION' ? 6 : outcome === 'RUNNER_UP' ? 3 : 1;
  adjustChemistry(chemBoost);
  STATE.roster.slice(0, 5).forEach((p) => {
    if (p) p.morale = addMorale(p.morale ?? 74, morBoost);
  });

  const summaryId =
    outcome === 'CHAMPION'
      ? `🏆 JUARA PRE-SEASON CUP! ${STATE.config.teamName} mengangkat trofi pra-musim (+${chemBoost} Chemistry, +${morBoost} Morale)!`
      : outcome === 'RUNNER_UP'
        ? `🥈 Runner-Up Pre-Season Cup (${cup.championName} juara). Skuad makin padu (+${chemBoost} Chemistry)!`
        : `⚔️ Semifinalis Pre-Season Cup (${cup.championName} juara). Skuad mendapat ritme awal (+${chemBoost} Chemistry).`;
  const summaryEn =
    outcome === 'CHAMPION'
      ? `🏆 PRE-SEASON CUP CHAMPIONS! ${STATE.config.teamName} lifts the pre-season trophy (+${chemBoost} Chemistry, +${morBoost} Morale)!`
      : outcome === 'RUNNER_UP'
        ? `🥈 Pre-Season Cup Runner-Up (${cup.championName} wins). Squad chemistry rises (+${chemBoost} Chemistry)!`
        : `⚔️ Pre-Season Cup Semifinalist (${cup.championName} wins). Early squad synergy built (+${chemBoost} Chemistry).`;

  addLog(outcome === 'CHAMPION' ? 'win' : 'info', () => L(summaryId, summaryEn));
  sendLetter('cup_result', {
    category: 'COMPETITION',
    facts: { outcome },
    slots: { juara: cup.championName ?? '' },
    chips: [`Chemistry +${chemBoost}`, `Morale +${morBoost}`],
    titleEn: outcome === 'CHAMPION' ? 'Pre-Season Cup Champions!' : `S${cup.seasonNum} Pre-Season Cup Result`,
    bodyEn: summaryEn
  });
}

export function simPreSeasonCup(silent = false): void {
  const cup = STATE.preSeasonCup;
  if (!cup || cup.status === 'COMPLETED' || cup.participants.length < 4) return;

  fillEmptyLanes();
  const p = cup.participants;
  p[0].power = calcUserTeamStats().total;

  if (!cup.semi1) cup.semi1 = quickBo3PreSeason(p[0], p[3]);
  if (!cup.semi2) cup.semi2 = quickBo3PreSeason(p[1], p[2]);
  cup.status = 'SEMI_DONE';

  const fA = p.find((x) => x.id === cup.semi1!.winnerId) || p[0];
  const fB = p.find((x) => x.id === cup.semi2!.winnerId) || p[1];
  if (!cup.final) cup.final = quickBo3PreSeason(fA, fB);
  cup.championName = cup.final.winnerName;

  const outcome = cup.final.winnerId === 'USER' ? 'CHAMPION' : cup.semi1.winnerId === 'USER' ? 'RUNNER_UP' : 'SEMI';
  finalizePreSeasonOutcome(cup, outcome);
  if (!silent) requestRender();
}

export function playPreSeasonCupLive(): void {
  const cup = STATE.preSeasonCup;
  if (!cup || cup.status === 'COMPLETED' || cup.participants.length < 4) return;
  const userTeam = STATE.teams.find((t) => t.isUser);
  if (!userTeam) return;

  if (cup.status === 'PENDING') {
    const oppSeed = cup.participants[3];
    const oppTeam = STATE.teams.find((t) => t.id === oppSeed.id);
    if (!oppTeam) return;
    // Sim Semi 2 in background
    cup.semi2 = quickBo3PreSeason(cup.participants[1], cup.participants[2]);
    startMatchExperience({
      context: 'PRESEASON',
      label: `Pre-Season Cup Semifinal (Bo3)`,
      bestOf: 3,
      uTeam: userTeam,
      opp: oppTeam,
      isA: true,
      onFinish: { type: 'PRESEASON', stage: 'SEMI', opp: oppTeam }
    });
  } else if (cup.status === 'SEMI_DONE' && cup.semi1?.winnerId === 'USER' && cup.semi2) {
    const oppTeam = STATE.teams.find((t) => t.id === cup.semi2!.winnerId);
    if (!oppTeam) return;
    startMatchExperience({
      context: 'PRESEASON',
      label: `Pre-Season Cup GRAND FINAL (Bo3)`,
      bestOf: 3,
      uTeam: userTeam,
      opp: oppTeam,
      isA: true,
      onFinish: { type: 'PRESEASON', stage: 'FINAL', opp: oppTeam }
    });
  }
}

export function commitPreSeasonUserMatch(stage: 'SEMI' | 'FINAL', opp: Team, scoreU: number, scoreO: number): void {
  const cup = STATE.preSeasonCup;
  if (!cup) return;
  const uWon = scoreU > scoreO;
  const uName = STATE.config.teamName;
  const matchRec: PreSeasonCupMatch = {
    aId: 'USER',
    aName: uName,
    bId: opp.id,
    bName: opp.name,
    scoreA: scoreU,
    scoreB: scoreO,
    winnerId: uWon ? 'USER' : opp.id,
    winnerName: uWon ? uName : opp.name
  };

  if (stage === 'SEMI') {
    cup.semi1 = matchRec;
    cup.status = 'SEMI_DONE';
    if (!uWon && cup.semi2) {
      const fA = cup.participants.find((x) => x.id === opp.id) || cup.participants[3];
      const fB = cup.participants.find((x) => x.id === cup.semi2!.winnerId) || cup.participants[1];
      cup.final = quickBo3PreSeason(fA, fB);
      cup.championName = cup.final.winnerName;
      finalizePreSeasonOutcome(cup, 'SEMI');
    } else {
      adjustChemistry(3);
    }
  } else {
    cup.final = matchRec;
    cup.championName = matchRec.winnerName;
    finalizePreSeasonOutcome(cup, uWon ? 'CHAMPION' : 'RUNNER_UP');
  }
  STATE.screen = 'SEASON';
  requestRender();
}

// ===== SEASON AWARDS GENERATOR =====
export function generateSeasonAwards(standings: Team[]): SeasonAwards {
  const seasonNum = STATE.seasonNum || 18;
  const rankMap = new Map<string, number>();
  standings.forEach((tm, idx) => rankMap.set(tm.id, idx + 1));

  interface Cand {
    name: string;
    club: string;
    clubId: string;
    role: Role;
    age: number;
    ovr: number;
    score: number;
    avgRating: number;
  }

  const cands: Cand[] = [];

  // User starters
  const userRank = rankMap.get('USER') ?? 5;
  STATE.roster.slice(0, 5).forEach((p, idx) => {
    if (!p) return;
    const avg = p.seasonRatings?.length
      ? p.seasonRatings.reduce((a, b) => a + b, 0) / p.seasonRatings.length
      : clamp(6.8 + (p.rating - 78) * 0.12 + (userRank <= 2 ? 0.5 : 0), 6.2, 9.2);
    cands.push({
      name: p.baseName,
      club: STATE.config.teamName,
      clubId: 'USER',
      role: ROLES[idx],
      age: p.age ?? 20,
      ovr: p.rating,
      avgRating: +avg.toFixed(2),
      score: avg * 10 + p.rating * 0.65 + (10 - userRank) * 2.2
    });
  });

  // AI MPL starters from active world DB
  if (STATE.config.gameType === 'CAREER_S18' && STATE.worldPlayers.length > 0) {
    const aiMpl = STATE.worldPlayers.filter((p) => p.tier === 'MPL' && p.clubId && p.clubId !== STATE.config.franchiseId && !p.transferListed);
    aiMpl.forEach((p) => {
      const r = rankMap.get(p.clubId || '') ?? 6;
      const avg = clamp(6.6 + (p.rating - 77) * 0.11 + (6 - Math.min(6, r)) * 0.14, 6.2, 9.1);
      cands.push({
        name: p.baseName,
        club: p.orgName,
        clubId: p.clubId || p.orgId,
        role: p.role,
        age: p.age ?? 20,
        ovr: p.rating,
        avgRating: +avg.toFixed(2),
        score: avg * 10 + p.rating * 0.65 + (10 - r) * 2.2
      });
    });
  }

  cands.sort((a, b) => b.score - a.score);
  // The regular season MVP is whoever leads the MVP list on the Competition page
  const topMvp = playerBoard('MVP', 1)[0];
  const listed = topMvp && cands.find((c) => c.name === topMvp.name);
  if (listed) listed.avgRating = +(topMvp.rating / topMvp.g).toFixed(2);
  const mvp = listed || cands[0] || {
    name: STATE.roster[1]?.baseName || 'MVP',
    club: STATE.config.teamName,
    clubId: 'USER',
    role: 'JGL' as Role,
    age: 20,
    ovr: 88,
    avgRating: 8.4,
    score: 100
  };

  // Finals MVP from Playoff Champion
  const champTeam = STATE.playoffs?.champion || standings[0];
  const champCands = cands.filter((c) => c.clubId === champTeam.id);
  const fmvp = champCands[0] || mvp;

  // Rookie of the Season (age <= 20)
  const rookie = cands.filter((c) => c.age <= 20 && c.name !== mvp.name)[0] || cands.filter((c) => c.age <= 20)[0] || mvp;

  // Best Coach (from Champion or #1 Seed)
  const topClub = champTeam || standings[0];
  let bestCoachName = STATE.coach?.name || 'Head Coach';
  let bestCoachClub = topClub.name;
  if (!topClub.isUser) {
    const coachObj = getClubHeadCoach(topClub.id);
    bestCoachName = coachObj?.name || `${topClub.short} Head Coach`;
  }

  // First Team All-MPL ID (5 roles)
  const firstTeam: SeasonAwardWinner[] = ROLES.map((role) => {
    const bestRole = mvp.role === role ? mvp : cands.find((c) => c.role === role) || mvp;
    return {
      name: bestRole.name,
      club: bestRole.club,
      role,
      statLine: `OVR ${bestRole.ovr} • ⭐ ${bestRole.avgRating}`
    };
  });

  return {
    seasonNum,
    regSeasonMvp: {
      name: mvp.name,
      club: mvp.club,
      role: mvp.role,
      statLine: `OVR ${mvp.ovr} • ⭐ ${mvp.avgRating}`
    },
    finalsMvp: {
      name: fmvp.name,
      club: champTeam.name,
      role: fmvp.role,
      statLine: `MPL S${seasonNum} Champion Carry`
    },
    rookieOfSeason: {
      name: rookie.name,
      club: rookie.club,
      role: rookie.role,
      statLine: `Age ${rookie.age} • OVR ${rookie.ovr}`
    },
    bestCoach: {
      name: bestCoachName,
      club: bestCoachClub,
      role: 'COACH',
      statLine: `${topClub.wins}W-${topClub.losses}L • ${champTeam.id === topClub.id ? 'Champion' : 'Top Seed'}`
    },
    firstTeam
  };
}
