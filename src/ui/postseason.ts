import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { continueToNextSeason, enterOffSeasonWindow, openManagerJobMarket } from '../engine/season';
import { convertDay, formatDate, getSeasonCalendar } from '../engine/seasonCalendar';
import { ratingValue, roleTag } from './components/primitives';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { copyShareCard } from './modals';

let postseasonBindingsReady = false;

export function initPostseasonBindings(): void {
  if (postseasonBindingsReady) return;
  postseasonBindingsReady = true;

  registerActions({
    'sum-job-market': (el) => {
      const reason = (el.dataset.reason as 'SACKED' | 'RESIGNED') || 'RESIGNED';
      openManagerJobMarket(reason);
    },
    'sum-offseason': () => {
      enterOffSeasonWindow();
    },
    'sum-next-season': () => {
      continueToNextSeason();
    },
    'sum-copy-share': () => {
      copyShareCard();
    },
    'sum-play-again': () => {
      STATE.screen = 'SETUP';
      requestRender();
    }
  });
}

/** When the coming window closes and the next season opens. */
function nextSeasonDates(): string {
  const n = STATE.seasonNum + 1;
  const cal = getSeasonCalendar(n);
  const lock = Math.min(-1, Math.max(cal.rosterLock, convertDay(STATE.seasonNum, STATE.calDay, n) + 6));
  const est = cal.official ? '' : L(' Tanggal ini perkiraan dari pola musim sebelumnya.', ' These dates are projected from earlier seasons.');
  return L(
    `Bursa Season ${n} ditutup ${formatDate(n, lock, true)}, musim reguler dimulai ${formatDate(n, cal.regularStart, true)}.${est}`,
    `The Season ${n} window closes ${formatDate(n, lock, true)} and the regular season starts ${formatDate(n, cal.regularStart, true)}.${est}`
  );
}

export function renderSummary(): string {
  const s = STATE.summary;
  if (!s) return '';

  const headline = s.isPerfect
    ? '16-0 PERFECT DYNASTY'
    : s.isWorldChamp
      ? `${(s.intlEventName || 'WORLD').toUpperCase()} CHAMPIONS`
      : s.isDomChamp
        ? 'MPL ID CHAMPIONS'
        : t('seasonSummary');

  return `
    <section class="page-panel summary-shell">
      <div class="summary-head">
        <span class="tag gold">SEASON ${STATE.seasonNum} COMPLETE</span>
        <h1 class="summary-title">${headline}</h1>
        <p class="page-subtitle">${s.userTeam.name} · Mode <span class="txt-bold">${STATE.config.mode}</span> · Seed <code>${STATE.seed}</code></p>
      </div>

      <div class="stat-row">
        <div class="stat-pill">
          <div class="lbl">Regular Season</div>
          <div class="val ${s.isPerfect ? 'txt-info' : ''}">${s.userTeam.wins}–${s.userTeam.losses} (#${s.userRank})</div>
        </div>
        <div class="stat-pill">
          <div class="lbl">MPL ID Title</div>
          <div class="val ${s.isDomChamp ? 'txt-warn' : 'txt-muted'}">${s.isDomChamp ? 'YES' : 'No'}</div>
        </div>
        <div class="stat-pill">
          <div class="lbl">Global Title</div>
          <div class="val ${s.isWorldChamp ? 'txt-win' : 'txt-muted'}">${s.isWorldChamp ? 'YES' : 'No'}</div>
        </div>
        <div class="stat-pill">
          <div class="lbl">Career Elo</div>
          <div class="val ${s.eloDelta >= 0 ? 'txt-win' : 'txt-loss'}">${s.eloDelta >= 0 ? '+' : ''}${s.eloDelta}</div>
        </div>
      </div>

      ${
        s.badges.length
          ? `<div class="summary-badges">${s.badges.map((b) => `<span class="tag gold">${stripEmoji(b)}</span>`).join('')}</div>`
          : ''
      }

      ${
        s.boardVerdictId
          ? `
        <div class="summary-verdict ${s.wasSacked ? 'verdict-loss' : 'verdict-club'}">
          <div class="lbl-sm">${L('Keputusan Board Manajemen', 'Board End-of-Season Verdict')}</div>
          <div class="summary-verdict-body">${stripEmoji(L(s.boardVerdictId, s.boardVerdictEn || s.boardVerdictId))}</div>
        </div>
      `
          : ''
      }

      ${
        s.awards
          ? `
        <div class="summary-awards">
          <div class="lbl-sm">${L(`Penghargaan Resmi MPL ID Season ${s.awards.seasonNum}`, `Official MPL ID Season ${s.awards.seasonNum} Awards`)}</div>
          <div class="stat-row">
            <div class="stat-pill">
              <div class="lbl">Regular MVP</div>
              <div class="val summary-award-val txt-warn">${s.awards.regSeasonMvp.name}</div>
              <div class="summary-award-sub">${s.awards.regSeasonMvp.club} · ${stripEmoji(s.awards.regSeasonMvp.statLine)}</div>
            </div>
            <div class="stat-pill">
              <div class="lbl">Finals MVP</div>
              <div class="val summary-award-val txt-info">${s.awards.finalsMvp.name}</div>
              <div class="summary-award-sub">${s.awards.finalsMvp.club}</div>
            </div>
            <div class="stat-pill">
              <div class="lbl">Rookie of Season</div>
              <div class="val summary-award-val txt-win">${s.awards.rookieOfSeason.name}</div>
              <div class="summary-award-sub">${s.awards.rookieOfSeason.club} · ${s.awards.rookieOfSeason.statLine}</div>
            </div>
            <div class="stat-pill">
              <div class="lbl">Best Coach</div>
              <div class="val summary-award-val">${s.awards.bestCoach.name}</div>
              <div class="summary-award-sub">${s.awards.bestCoach.club}</div>
            </div>
          </div>
          <div class="lbl-sm">FIRST TEAM ALL-MPL ID</div>
          <div class="summary-first-team">
            ${s.awards.firstTeam
              .map(
                (ft) =>
                  `<div class="summary-ft-item">${roleTag(ft.role)} <span class="txt-bold">${ft.name}</span> <span class="txt-muted">(${ft.club})</span></div>`
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="roster-slots mt-12">
        ${STATE.roster
          .map((p, i) =>
            p
              ? `
          <div class="slot-box filled">
            ${roleTag(i < 5 ? ROLES[i] : 'SUB', i >= 5)}
            <div class="p-name summary-p-name">${p.baseName}</div>
            <div class="p-meta">${p.orgName} · OVR ${ratingValue(p.rating)} · ${stripEmoji(p.trait)}</div>
          </div>
        `
              : ''
          )
          .join('')}
      </div>

      ${STATE.config.gameType === 'CAREER_S18' ? `<p class="summary-next">${nextSeasonDates()}</p>` : ''}

      <div class="summary-actions">
        ${
          STATE.config.gameType === 'CAREER_S18'
            ? s.wasSacked
              ? `
            <button type="button" class="btn-danger" data-action="sum-job-market" data-reason="SACKED">
              ${icon('briefcase', 14)} ${L(`Masuk Manager Job Market → S${STATE.seasonNum + 1}`, `Enter Manager Job Market → S${STATE.seasonNum + 1}`)}
            </button>
          `
              : `
            <button type="button" class="btn-primary" data-action="sum-offseason">
              ${icon('swap', 14)} ${L('Buka bursa transfer', 'Open the transfer window')}
            </button>
            <button type="button" class="btn-sm" data-action="sum-next-season">
              ${icon('skipForward', 13)} ${L(`Lewati bursa, mulai Season ${STATE.seasonNum + 1}`, `Skip the window, start Season ${STATE.seasonNum + 1}`)}
            </button>
            <button type="button" class="btn-sm" data-action="sum-job-market" data-reason="RESIGNED">
              ${icon('briefcase', 13)} ${L('Resign & Pindah Klub', 'Resign & Job Market')}
            </button>
          `
            : ''
        }
        <button type="button" class="btn-sm" id="shareBtn" data-action="sum-copy-share">${icon('copy', 13)} ${t('copyShare')}</button>
        <button type="button" class="btn-sm" data-action="sum-play-again">${icon('refresh', 13)} ${t('playAgain')}</button>
      </div>
    </section>
  `;
}
