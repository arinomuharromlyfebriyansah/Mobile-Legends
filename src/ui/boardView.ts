import type { BoardObjective, ManagerSeasonHistory } from '../types';
import { getClubHeadCoach } from '../engine/coachCarousel';
import { showDominoModal } from './coachCarouselView';
import { L } from '../core/i18n';
import { clamp } from '../core/rng';
import { requestRender, STATE } from '../core/state';
import { getS18ClubProfile } from '../data/clubs';
import { ensureBoardState, ensureManagerCareer, LOW_CONFIDENCE, MAX_FAILS } from '../engine/boardEngine';
import { fmtJt } from '../engine/financeEngine';
import { acceptManagerJob } from '../engine/season';
import {
  nextSortState,
  renderDataTable,
  type DataTableColumn,
  type SortDir,
  type TableSortState
} from './components/dataTable';
import { ratingValue, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';

const OBJECTIVE_STATUS: Record<BoardObjective['status'], () => string> = {
  PENDING: () => L('Belum dimulai', 'Not started'),
  ON_TRACK: () => L('Sesuai target', 'On track'),
  AT_RISK: () => L('Terancam', 'At risk'),
  MET: () => L('Tercapai', 'Met'),
  FAILED: () => L('Gagal', 'Missed')
};

let careerHistorySort: TableSortState = { key: 'season', dir: 'desc' };
let boardBindingsReady = false;

export function initBoardBindings(): void {
  if (boardBindingsReady) return;
  boardBindingsReady = true;

  registerActions({
    'job-accept': (el) => {
      const clubId = el.dataset.club;
      if (!clubId) return;
      acceptManagerJob(clubId);
      if (STATE.managerProfile) showDominoModal(null);
    }
  });
}

export function handleBoardHistorySort(col: string, defDir: SortDir): void {
  careerHistorySort = nextSortState(careerHistorySort, col, defDir);
  requestRender();
}

function confTextCls(c: number): string {
  if (c >= 60) return 'txt-win';
  if (c >= 30) return 'txt-warn';
  return 'txt-loss';
}

function confBarTone(c: number): 'win' | 'warn' | 'loss' {
  if (c >= 60) return 'win';
  if (c >= 30) return 'warn';
  return 'loss';
}

function confStatusText(c: number): string {
  if (c >= 80) return L('Sangat Puas (Untouchable)', 'Untouchable');
  if (c >= 60) return L('Aman & Didukung Board', 'Secure & Backed');
  if (c >= 35) return L('Di Bawah Pengawasan', 'Under Scrutiny');
  if (c > 10) return L('Kursi Panas (Terancam Pecat)', 'Hot Seat (Danger)');
  return L('Di Ujung Pemecatan', 'Imminent Sacking');
}

export function renderBoardTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `
      <section class="page-panel">
        ${renderTileEmpty(
          L('Sistem Board Confidence, Sacking & Karir Manajer tersedia di Mode Career MPL ID S18+.', 'Board Confidence, Sacking & Manager Career are available in Career Mode MPL ID S18+.')
        )}
      </section>
    `;
  }

  const b = ensureBoardState();
  const mc = ensureManagerCareer();
  const club = getS18ClubProfile(STATE.config.franchiseId);
  const cPct = clamp(b.confidence, 0, 100);

  const confidenceTile = renderTile({
    title: `Boardroom · ${club.name} (Tier ${club.tier})`,
    iconName: 'building',
    size: 'full',
    accent: cPct <= 25 ? 'loss' : 'club',
    body: `
      <div class="board-hero">
        <div>
          <h1 class="page-title">${L('Kepercayaan Manajemen (Board Confidence)', 'Board Confidence')}</h1>
          <div class="page-subtitle">
            ${L('Dipengaruhi hasil klasemen, laga Derby (El Clasico / Royal Derby), keuangan klub, dan pencapaian Playoff.', 'Driven by standings, Derby matches (El Clasico / Royal Derby), club finances, and Playoff finishes.')}
          </div>
        </div>
        <div class="board-score-wrap">
          <div class="board-score num ${confTextCls(cPct)}">${cPct}<span class="board-score-max">/100</span></div>
          <div class="board-status ${confTextCls(cPct)}">${confStatusText(cPct)}</div>
        </div>
      </div>

      <div class="tile-bar-block">
        ${statBar(cPct, confBarTone(cPct), L('Skor Kepercayaan Manajemen', 'Board Confidence Score'))}
      </div>

      <div class="board-meta-row">
        <span class="txt-muted">${L(`Dipecat di akhir musim bila kepercayaan 10 atau kurang, bila target wajib gagal dua kali beruntun dengan kepercayaan di bawah ${LOW_CONFIDENCE}, atau gagal ${MAX_FAILS} kali beruntun.`, `Sacked at the end of a season with confidence of 10 or less, after two missed mandatory goals in a row with confidence below ${LOW_CONFIDENCE}, or after ${MAX_FAILS} in a row.`)}</span>
        <span class="txt-sec num">
          ${L('Rekor Derby:', 'Derby Record:')} <span class="txt-win txt-bold">${b.derbyWins}W</span>–<span class="txt-loss txt-bold">${b.derbyLosses}L</span>
          · ${L('Gagal Wajib Beruntun:', 'Consecutive Mandatory Fails:')}
          <span class="${b.consecutiveMandatoryFails > 0 ? 'txt-loss' : 'txt-win'} txt-bold">${b.consecutiveMandatoryFails}/${MAX_FAILS}</span>
        </span>
      </div>
    `
  });

  const objectivesTile = renderTile({
    title: L(`Target Manajemen Season ${STATE.seasonNum}`, `Season ${STATE.seasonNum} Board Objectives`),
    iconName: 'target',
    size: 'm6',
    body:
      b.objectives.length === 0
        ? renderTileEmpty(L('Belum ada target ditetapkan.', 'No objectives set yet.'))
        : `
        <div class="board-obj-list">
          ${b.objectives
            .map((o) => {
              const statusCls =
                o.status === 'MET' || o.status === 'ON_TRACK'
                  ? 'txt-win'
                  : o.status === 'FAILED' || o.status === 'AT_RISK'
                    ? 'txt-loss'
                    : 'txt-info';
              return `
                <div class="board-obj-row">
                  <div class="board-obj-top">
                    <span class="tag ${o.mandatory ? 'gold' : ''}">${o.mandatory ? L('WAJIB', 'MANDATORY') : L('SEKUNDER', 'SECONDARY')}</span>
                    <span class="board-obj-status ${statusCls}">${OBJECTIVE_STATUS[o.status]()}</span>
                  </div>
                  <div class="board-obj-label">${L(o.labelId, o.labelEn)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
  });

  const reactionsTile = renderTile({
    title: L('Riwayat Reaksi Board', 'Recent Board Reactions'),
    iconName: 'activity',
    size: 'm6',
    body:
      b.logs.length === 0
        ? renderTileEmpty(L('Belum ada evaluasi dari manajemen.', 'No board evaluations logged yet.'))
        : `
        <div class="ledger-list">
          ${b.logs
            .map(
              (lg) => `
            <div class="ledger-row ${lg.delta > 0 ? 'ledger-in' : lg.delta < 0 ? 'ledger-out' : 'ledger-neutral'}">
              <span class="ledger-desc">
                <span class="ledger-day num">${lg.dayLabel}</span>
                <span>${stripEmoji(L(lg.noteId, lg.noteEn))}</span>
              </span>
              ${
                lg.delta !== 0
                  ? `<span class="ledger-amt num ${lg.delta > 0 ? 'txt-win' : 'txt-loss'}">${lg.delta > 0 ? '+' : ''}${lg.delta}</span>`
                  : '<span class="ledger-amt txt-muted">0</span>'
              }
            </div>
          `
            )
            .join('')}
        </div>
      `
  });

  const historyCols: DataTableColumn<ManagerSeasonHistory>[] = [
    {
      key: 'season',
      label: 'Season',
      numeric: true,
      sortable: true,
      sortValue: (h) => h.seasonNum,
      render: (h) => `<span class="txt-bold">S${h.seasonNum}</span>`
    },
    {
      key: 'club',
      label: L('Klub', 'Club'),
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (h) => h.clubName,
      render: (h) => `<span class="txt-bold">${h.clubName}</span>`
    },
    {
      key: 'record',
      label: L('Reguler', 'Regular'),
      numeric: true,
      render: (h) => h.regularRecord
    },
    {
      key: 'rank',
      label: 'Rank',
      numeric: true,
      sortable: true,
      defaultSortDir: 'asc',
      sortValue: (h) => h.finalRank,
      render: (h) => `#${h.finalRank}`
    },
    {
      key: 'mpl',
      label: 'MPL ID',
      render: (h) => (h.mplChampion ? '<span class="txt-warn txt-bold">Champion</span>' : '<span class="txt-muted">–</span>')
    },
    {
      key: 'global',
      label: 'Global',
      render: (h) => (h.intlChampion ? `<span class="txt-win txt-bold">${h.intlEvent}</span>` : '<span class="txt-muted">–</span>')
    },
    {
      key: 'mvp',
      label: 'MVP',
      render: (h) => `<span class="txt-sec">${h.mvpName}</span>`
    },
    {
      key: 'status',
      label: 'Status',
      align: 'right',
      render: (h) =>
        h.wasSacked
          ? '<span class="txt-loss txt-bold">SACKED</span>'
          : '<span class="txt-win txt-bold">RETAINED</span>'
    }
  ];

  const careerTile = renderTile({
    title: L('Kabinet Trofi & Rekam Jejak Karir Manajer', 'Manager Trophy Cabinet & Career History'),
    iconName: 'trophy',
    size: 'full',
    action: `<span class="txt-warn txt-bold num">${L('Reputasi', 'Reputation')} ${mc.reputation}/100</span>`,
    body: `
      <div class="stat-row">
        <div class="stat-pill"><div class="lbl">${L('Musim', 'Seasons')}</div><div class="val">${mc.seasonsManaged}</div></div>
        <div class="stat-pill"><div class="lbl">${L('Rekor Karir', 'Career W–L')}</div><div class="val txt-info">${mc.totalWins}–${mc.totalLosses}</div></div>
        <div class="stat-pill"><div class="lbl">MPL ID</div><div class="val txt-warn">${mc.mplTitles}</div></div>
        <div class="stat-pill"><div class="lbl">M-Series / MSC</div><div class="val txt-win">${mc.intlTitles}</div></div>
        <div class="stat-pill"><div class="lbl">Pre-Season</div><div class="val">${mc.preSeasonTitles}</div></div>
      </div>

      <div class="board-record-line">
        <span class="txt-muted">${L('Rekor Transfer Karir:', 'Career Transfer Record:')}</span>
        <span class="txt-sec">${mc.recordFeeJt > 0 ? stripEmoji(mc.recordTransferTxt) : L('Belum ada transaksi transfer', 'No recorded transfer yet')}</span>
      </div>

      ${renderDataTable<ManagerSeasonHistory>({
        tableId: 'board_history',
        columns: historyCols,
        rows: mc.history,
        rowKey: (h) => `s${h.seasonNum}_${h.clubName}`,
        sort: careerHistorySort,
        ariaLabel: L('Riwayat Karir Manajer', 'Manager Career History'),
        emptyText: L('Belum ada catatan musim selesai.', 'No completed seasons logged yet.'),
        emptySub: L('Selesaikan Season 18 untuk mencatat sejarah pertamamu di Kabinet Karir.', 'Complete Season 18 to log your first entry in Career History.')
      })}
    `
  });

  return `
    <div class="tile-grid">
      ${confidenceTile}
      ${objectivesTile}
      ${reactionsTile}
      ${careerTile}
    </div>
  `;
}

export function renderJobMarketScreen(): string {
  const jm = STATE.jobMarket;
  if (!jm) return '';
  const mc = ensureManagerCareer();

  const headerTile = renderTile({
    title: jm.reason === 'SACKED' ? 'Free Agent Manager · Sacked by Board' : `Manager Job Market · Season ${jm.toSeason}`,
    iconName: 'briefcase',
    size: 'full',
    accent: jm.reason === 'SACKED' ? 'loss' : 'warn',
    action: `<span class="txt-info txt-bold num">${L('Reputasi', 'Reputation')} ${mc.reputation}/100</span>`,
    body: `
      <h1 class="page-title">
        ${
          jm.reason === 'SACKED'
            ? L(`Kontrakmu di ${jm.formerClubName} berakhir. Mulai lagi di klub baru`, `Your Tenure at ${jm.formerClubName} Ended — Rebuild at a New Franchise`)
            : L(`Bursa Lowongan Pelatih MPL ID Season ${jm.toSeason}`, `MPL ID Season ${jm.toSeason} Manager Job Market`)
        }
      </h1>
      <p class="page-subtitle">
        ${L(
          `Berdasarkan Reputasi (${mc.reputation}/100) & ${mc.mplTitles} gelar MPL ID / ${mc.intlTitles} gelar Global, ${jm.offers.length} franchise MPL ID mengundangmu wawancara untuk Season ${jm.toSeason}.`,
          `Based on your Reputation (${mc.reputation}/100) & ${mc.mplTitles} MPL / ${mc.intlTitles} Global titles, ${jm.offers.length} MPL ID franchises offered interviews for Season ${jm.toSeason}.`
        )}
      </p>
    `
  });

  const offerTiles = jm.offers
    .map((o) =>
      renderTile({
        title: `Tier ${o.tier} · ${o.clubShort}`,
        size: 'm6',
        accent: 'club',
        action: `<span class="txt-warn txt-bold num">${fmtJt(o.budgetJt)}</span>`,
        body: `
          <div class="job-offer-head">
            <h2 class="job-club-name">${o.clubName}</h2>
            <span class="txt-sec num">Avg OVR ${ratingValue(o.avgRosterOvr)} · Prestige ${o.prestige}</span>
          </div>
          <p class="job-pitch">${L(o.pitchId, o.pitchEn)}</p>
          <div class="kv-list">
            <div class="kv-row">
              <span class="kv-lbl">${L(`Starter S${jm.toSeason}`, `S${jm.toSeason} Starters`)}</span>
              <span class="kv-val">${o.startersPreview.join(' · ')}</span>
            </div>
            <div class="kv-row">
              <span class="kv-lbl">${L('Target Board', 'Board Goal')}</span>
              <span class="kv-val">${L(o.expectationId, o.expectationEn)}</span>
            </div>
            <div class="kv-row">
              <span class="kv-lbl">${L('Pelatih Saat Ini', 'Current Coach')}</span>
              <span class="kv-val">${getClubHeadCoach(o.clubOrgId)?.name ?? L('Kosong', 'Vacant')} ${L('(akan tergeser)', '(will be replaced)')}</span>
            </div>
          </div>
        `,
        footer: `
          <button type="button" class="btn-primary drawer-action-full" data-action="job-accept" data-club="${o.clubOrgId}">
            ${icon('check', 14)} ${L(`Terima Jabatan ${o.clubShort} & Masuk Off-Season S${jm.toSeason}`, `Accept ${o.clubShort} Job & Enter S${jm.toSeason} Off-Season`)}
          </button>
        `
      })
    )
    .join('');

  return `
    <div class="tile-grid">
      ${headerTile}
      ${offerTiles}
    </div>
  `;
}
