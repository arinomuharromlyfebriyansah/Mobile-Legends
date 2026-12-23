import type { MatchFactorKey, MatchLogEntry } from '../types';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { analyzeSeason, buildInsights, FACTOR_KEYS, factorLabel, seasonLog, topFactorsText } from '../engine/matchAnalysis';
import { roleTag, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';

function signed(v: number | null): string {
  if (v === null) return '<span class="txt-muted">–</span>';
  const cls = v > 0.05 ? 'txt-win' : v < -0.05 ? 'txt-loss' : 'txt-muted';
  return `<span class="num ${cls}">${v > 0 ? '+' : ''}${v.toFixed(1)}</span>`;
}

function pct(v: number | null): string {
  return v === null ? '–' : `${Math.round(v * 100)}%`;
}

/** Compact factor list for one game (used by match reports). */
export function renderFactorList(factors: Partial<Record<MatchFactorKey, number>> | undefined): string {
  if (!factors) return '';
  const rows = FACTOR_KEYS.filter((k) => factors[k] !== undefined)
    .map((k) => `<div class="kv-row"><span class="kv-lbl">${factorLabel(k)}</span><span class="kv-val">${signed(factors[k]!)}</span></div>`)
    .join('');
  return `<div class="kv-list">${rows}</div>`;
}

export function renderFactorLine(factors: Partial<Record<MatchFactorKey, number>> | undefined): string {
  const txt = topFactorsText(factors);
  return txt ? `<div class="series-game-triggers">${L('Faktor penentu', 'Key factors')}: ${txt}</div>` : '';
}

function recentRow(e: MatchLogEntry): string {
  return `
    <div class="kv-row">
      <span class="kv-lbl"><span class="tag ${e.won ? 'green' : 'red'}">${e.won ? 'W' : 'L'}</span> vs ${e.oppShort} <span class="txt-muted">· ${e.mode === 'LIVE' ? 'Live' : 'Quick'} · ${e.mins}m${e.expectedWin !== undefined ? ` · ${L('peluang', 'odds')} ${Math.round(e.expectedWin * 100)}%` : ''}</span></span>
      <span class="kv-val txt-sec">${topFactorsText(e.factors) || '–'}</span>
    </div>
  `;
}

export function renderAnalysisTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `<section class="page-panel">${renderTileEmpty(L('Analisis tim tersedia di Mode Career.', 'Team analysis is available in Career Mode.'))}</section>`;
  }
  const a = analyzeSeason();
  const log = seasonLog();
  if (!a.games) {
    return `<section class="page-panel">${renderTileEmpty(
      L('Belum ada pertandingan musim ini.', 'No matches played this season yet.'),
      L('Setiap game (live maupun quick sim) dianalisis otomatis oleh staf.', 'Every game (live or quick sim) is analysed automatically by the staff.')
    )}</section>`;
  }
  const insights = buildInsights(a);

  const summary = renderTile({
    title: L('Ringkasan Musim', 'Season Summary'),
    iconName: 'activity',
    size: 'm',
    body: `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-lbl">${L('Game dimainkan', 'Games played')}</span><span class="kv-val num">${a.games} (${a.liveGames} live)</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Menang / Kalah', 'Won / Lost')}</span><span class="kv-val num">${a.wins} / ${a.games - a.wins} · ${Math.round((a.wins / a.games) * 100)}%</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Comeback setelah kalah early', 'Comebacks after losing early')}</span><span class="kv-val num">${a.comebacks}/${a.earlyDeficits}</span></div>
        <div class="kv-row"><span class="kv-lbl">${L('Kontrol Turtle / Lord (live)', 'Turtle / Lord control (live)')}</span><span class="kv-val num">${pct(a.objectives.turtleShare)} / ${pct(a.objectives.lordShare)}</span></div>
      </div>
    `
  });

  const insightTile = renderTile({
    title: L('Saran Asisten', 'Assistant Advice'),
    iconName: 'megaphone',
    size: 'l',
    body: `
      <div class="kv-list">
        ${insights
          .map((i) => `<div class="kv-row"><span class="kv-lbl ${i.tone === 'good' ? 'txt-win' : i.tone === 'bad' ? 'txt-loss' : 'txt-sec'}">${L(i.textId, i.textEn)}</span></div>`)
          .join('')}
      </div>
    `
  });

  const factorTile = renderTile({
    title: L('Faktor Penentu: Menang vs Kalah', 'Deciding Factors: Wins vs Losses'),
    iconName: 'barChart',
    size: 'l',
    body: `
      <p class="txt-sec">${L('Rata-rata pengaruh tiap faktor (poin edge, + = menguntungkan kita). Bandingkan kolom kalah untuk melihat apa yang paling sering menjatuhkan tim.', 'Average push of each factor (edge points, + = in our favour). Compare the losses column to see what sinks the team most.')}</p>
      <div class="kv-list">
        <div class="kv-row"><span class="kv-lbl lbl-sm">${L('Faktor', 'Factor')}</span><span class="kv-val lbl-sm">${L('Saat menang · saat kalah', 'In wins · in losses')}</span></div>
        ${FACTOR_KEYS.map((k) => `<div class="kv-row"><span class="kv-lbl">${factorLabel(k)}</span><span class="kv-val">${signed(a.factorWins[k])} · ${signed(a.factorLosses[k])}</span></div>`).join('')}
      </div>
    `
  });

  const phaseTile = renderTile({
    title: L('Performa per Fase (live)', 'Performance by Phase (live)'),
    iconName: 'clock',
    size: 'm',
    body: a.phase.games
      ? `
      <div class="kv-list">
        ${(['early', 'mid', 'late'] as const)
          .map(
            (ph) => `
          <div class="kv-row"><span class="kv-lbl">${ph === 'early' ? L('Awal (0–6m)', 'Early (0–6m)') : ph === 'mid' ? L('Tengah (6–12m)', 'Mid (6–12m)') : L('Akhir (12m+)', 'Late (12m+)')}</span><span class="kv-val num">${pct(a.phase[ph])} ${L('unggul', 'ahead')}</span></div>
          ${statBar(a.phase[ph] * 100, a.phase[ph] >= 0.55 ? 'win' : a.phase[ph] >= 0.4 ? 'warn' : 'loss', `${ph} ${pct(a.phase[ph])}`)}
        `
          )
          .join('')}
      </div>`
      : `<p class="txt-muted">${L('Mainkan match live untuk data per fase & objektif.', 'Play live matches to get phase & objective data.')}</p>`
  });

  const playerTile = renderTile({
    title: L('Form Pemain Musim Ini', 'Player Form This Season'),
    iconName: 'users',
    size: 'l',
    body: `
      <div class="kv-list">
        ${a.players
          .slice(0, 8)
          .map(
            (p) => `
          <div class="kv-row">
            <span class="kv-lbl">${roleTag(p.role)} <span class="txt-bold">${p.name}</span> <span class="txt-muted num">· ${p.games} game</span></span>
            <span class="kv-val num">${L('rata-rata', 'avg')} ${p.avg.toFixed(2)} · ${L('5 terakhir', 'last 5')} ${p.last5.toFixed(2)} ${p.trend ? (p.trend > 0 ? `<span class="txt-win">+${p.trend.toFixed(2)}</span>` : `<span class="txt-loss">${p.trend.toFixed(2)}</span>`) : ''}</span>
          </div>`
          )
          .join('')}
      </div>
    `
  });

  const recentTile = renderTile({
    title: L('Game Terakhir & Faktor Penentu', 'Recent Games & Key Factors'),
    iconName: 'fileText',
    size: 'full',
    body: `<div class="kv-list">${log.slice(-10).reverse().map(recentRow).join('')}</div>`
  });

  return `
    <section class="page-panel staff-page">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Analisis Tim', 'Team Analysis')}</h1>
          <div class="page-subtitle">${L(`Musim S${STATE.seasonNum} · dianalisis staf dari setiap game live & quick sim.`, `Season S${STATE.seasonNum} · analysed by the staff from every live & quick-sim game.`)}</div>
        </div>
      </div>
      <div class="tile-grid">
        ${summary}
        ${insightTile}
        ${factorTile}
        ${phaseTile}
        ${playerTile}
        ${recentTile}
      </div>
    </section>
  `;
}
