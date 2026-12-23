import type { BracketMatch, Player, Role, TacticalStyle, TrainSessionId } from '../types';
import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES, STYLES_ARR } from '../data/rosters';
import { TRAIN_SESSIONS } from '../data/tactics';
import { runPostseasonPrep } from '../engine/calendar';
import { openClubInfo } from '../engine/clubInfoEngine';
import { getInternationalEventInfo } from '../engine/mdlLeague';
import {
  advanceIntl,
  advancePlayoffs,
  continueToNextSeason,
  enterOffSeasonWindow,
  getIntlSpecs,
  getPlayoffSpecs,
  openManagerJobMarket,
  swapStarterWithSub
} from '../engine/season';
import { calcUserTeamStats, effRating } from '../engine/team';
import { clubEmblem } from './components/emblem';
import { ratingValue, roleTag } from './components/primitives';
import { renderTile } from './components/tile';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { copyShareCard } from './modals';

let postseasonBindingsReady = false;

export function initPostseasonBindings(): void {
  if (postseasonBindingsReady) return;
  postseasonBindingsReady = true;

  registerActions({
    'po-open-club': (el) => {
      const club = el.dataset.club;
      if (club) openClubInfo(club);
    },
    'po-advance': (el) => {
      const stage = el.dataset.stage;
      const quick = el.dataset.quick === '1';
      if (stage === 'playoffs') advancePlayoffs(quick);
      else if (stage === 'intl') advanceIntl(quick);
    },
    'po-prep': (el) => {
      const sid = el.dataset.sess as TrainSessionId | undefined;
      if (sid) runPostseasonPrep(sid);
    },
    'po-stance': (el) => {
      const st = el.dataset.stance as TacticalStyle | undefined;
      if (!st) return;
      STATE.stance = st;
      requestRender();
    },
    'po-focus': (el) => {
      const role = el.dataset.role as Role | undefined;
      if (!role) return;
      STATE.focusRole = role;
      requestRender();
    },
    'po-swap': (el) => {
      const slot = Number(el.dataset.slot);
      if (!Number.isNaN(slot)) swapStarterWithSub(slot);
    },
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

export function renderMatchBox(title: string, m: BracketMatch | null | undefined): string {
  if (!m) {
    return `
      <div class="match-box">
        <div class="match-box-title">${title}</div>
        <div class="match-team txt-muted"><span>TBD</span><span>–</span></div>
        <div class="match-team txt-muted"><span>TBD</span><span>–</span></div>
      </div>
    `;
  }
  const hasUser = m.a.isUser || m.b.isUser;
  return `
    <div class="match-box ${hasUser ? 'highlight' : ''}">
      <div class="match-box-title">${title}</div>
      <div class="match-team ${m.winner.id === m.a.id ? 'winner' : ''}">
        ${clubEmblem(m.a.id, 18)}<button type="button" class="bracket-team-btn" data-action="po-open-club" data-club="${m.a.isUser ? 'USER' : m.a.id}">${m.a.name}</button>
        <span class="num">${m.scoreA}</span>
      </div>
      <div class="match-team ${m.winner.id === m.b.id ? 'winner' : ''}">
        ${clubEmblem(m.b.id, 18)}<button type="button" class="bracket-team-btn" data-action="po-open-club" data-club="${m.b.isUser ? 'USER' : m.b.id}">${m.b.name}</button>
        <span class="num">${m.scoreB}</span>
      </div>
    </div>
  `;
}

export function renderPostseasonControls(
  title: string,
  btnText: string,
  stage: 'playoffs' | 'intl',
  hasUserMatch: boolean,
  prepKey: string
): string {
  const uStats = calcUserTeamStats();
  const prepUsed = (STATE.prepDone && STATE.prepDone[prepKey]) || 0;
  const prepLeft = Math.max(0, 2 - prepUsed);
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const avgStam = Math.round(starters.reduce((a, p) => a + (p.stamina ?? 90), 0) / Math.max(1, starters.length));
  const avgMor = Math.round(starters.reduce((a, p) => a + (p.morale ?? 74), 0) / Math.max(1, starters.length));
  const sub = STATE.roster[5];
  const prepOpts: TrainSessionId[] = ['REST', 'VOD', 'OBJECTIVE', 'TEAMBOND', 'SCRIM'];
  const stamCls = avgStam >= 75 ? 'txt-win' : avgStam >= 55 ? 'txt-warn' : 'txt-loss';

  return renderTile({
    title: stripEmoji(title),
    iconName: 'trophy',
    size: 'full',
    accent: 'club',
    action: `
      <div class="nm-actions">
        <button type="button" class="btn-primary" data-action="po-advance" data-stage="${stage}" data-quick="0">
          ${hasUserMatch ? icon('play', 14) : icon('swords', 14)} ${btnText}
        </button>
        ${
          hasUserMatch
            ? `<button type="button" class="btn-sm" data-action="po-advance" data-stage="${stage}" data-quick="1">${icon('fastForward', 13)} ${L('Simulasi cepat', 'Quick Sim')}</button>`
            : ''
        }
      </div>
    `,
    body: `
      <div class="po-meta-strip num">
        <span>Power ${ratingValue(uStats.total)}</span>
        <span class="txt-muted">·</span>
        <span>Coach <span class="txt-bold">${STATE.coach?.name ?? '–'}</span></span>
        <span class="txt-muted">·</span>
        <span>Stamina <span class="${stamCls} txt-bold">${avgStam}%</span></span>
        <span class="txt-muted">·</span>
        <span>Morale <span class="txt-bold">${avgMor}%</span></span>
        <span class="txt-muted">·</span>
        <span>Scout <span class="txt-bold">${STATE.scout}%</span></span>
      </div>

      ${
        hasUserMatch
          ? `
        <div class="po-section">
          <div class="po-section-head">
            <span class="lbl-sm">${L('Mini Training Prep Sebelum Ronde', 'Pre-Round Mini Training Prep')} (${prepLeft}/2 ${L('tersisa', 'left')})</span>
            <span class="txt-muted num">Obj Fam: ${STATE.fam.obj}%</span>
          </div>
          <div class="opt-group opt-group-xs">
            ${prepOpts
              .map((sid) => {
                const s = TRAIN_SESSIONS[sid];
                return `<button type="button" class="btn-sm" data-action="po-prep" data-sess="${sid}" ${prepLeft <= 0 ? 'disabled' : ''}>${stripEmoji(L(s.idName, s.enName))}</button>`;
              })
              .join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="po-controls-row">
        <span class="po-ctrl-lbl">${L('Gaya main', 'Stance')}</span>
        <div class="inline-row">
          ${STYLES_ARR.map(
            (st) =>
              `<button type="button" class="btn-sm ${STATE.stance === st ? 'speed-btn active' : ''}" data-action="po-stance" data-stance="${st}">${t('styles')[st].name}</button>`
          ).join('')}
        </div>
        <span class="po-ctrl-lbl">${L('Fokus lane', 'Focus')}</span>
        <div class="inline-row">
          ${ROLES.map(
            (r) =>
              `<button type="button" class="btn-sm ${STATE.focusRole === r ? 'speed-btn active' : ''}" data-action="po-focus" data-role="${r}">${r}</button>`
          ).join('')}
        </div>
      </div>

      ${
        sub
          ? `
        <div class="po-controls-row">
          <span class="po-ctrl-lbl">Sub (${sub.baseName} ${sub.role} · ${L('kondisi', 'form')} ${Math.round(effRating(sub))})</span>
          <div class="inline-row">
            ${starters
              .map(
                (p, i) =>
                  `<button type="button" class="btn-sm" data-action="po-swap" data-slot="${i}">${ROLES[i]}: ${p.baseName} (${p.stamina ?? 92}%) ${icon('swap', 11)}</button>`
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }
    `
  });
}

export function renderPlayoffs(): string {
  const po = STATE.playoffs;
  if (!po) return '';
  const labels = ['', 'Play-In (Bo5)', 'Upper Semis (Bo5)', 'UB Final & LB Semi (Bo5)', 'Lower Final (Bo5)', 'Grand Final (Bo7)', 'Continue'];
  const specs = po.round < 6 ? getPlayoffSpecs(po) : [];
  const hasUser = specs.some((sp) => sp.a.isUser || sp.b.isUser);
  const btnTxt =
    po.round >= 6
      ? labels[6]
      : hasUser
        ? `${L('Mainkan Live', 'Play Live')}: ${labels[po.round]}`
        : `${t('simRound')}: ${labels[po.round]}`;

  return `
    <div class="tile-grid">
      ${renderPostseasonControls(t('playoffsTitle'), btnTxt, 'playoffs', hasUser, `PO_${po.round}`)}
      ${renderTile({
        title: 'Play-In & Upper Semis',
        size: 'm',
        body: `
          ${renderMatchBox('Play-In 1 (#3 vs #6)', po.p1)}
          ${renderMatchBox('Play-In 2 (#4 vs #5)', po.p2)}
          ${renderMatchBox('Upper Semi 1 (#1 vs W-P2)', po.ub1)}
          ${renderMatchBox('Upper Semi 2 (#2 vs W-P1)', po.ub2)}
        `
      })}
      ${renderTile({
        title: 'Upper & Lower Finals',
        size: 'm',
        body: `
          ${renderMatchBox('Upper Bracket Final', po.ubf)}
          ${renderMatchBox('Lower Bracket Semi', po.lbs)}
          ${renderMatchBox('Lower Bracket Final', po.lbf)}
        `
      })}
      ${renderTile({
        title: 'MPL ID Grand Final (Bo7)',
        size: 'm',
        accent: po.champion ? 'warn' : 'none',
        body: `
          ${renderMatchBox('MPL ID GRAND FINAL', po.gf)}
          ${
            po.champion && po.runnerUp
              ? `
            <div class="po-champ-callout">
              <div class="kv-row"><span class="kv-lbl">MPL ID Champion</span><span class="kv-val txt-warn">${po.champion.name}</span></div>
              <div class="kv-row"><span class="kv-lbl">Runner-Up</span><span class="kv-val">${po.runnerUp.name}</span></div>
              <div class="po-qual-note">${L(`Top 2 lolos ke ${getInternationalEventInfo(STATE.seasonNum).eventName}`, `Top 2 qualify for ${getInternationalEventInfo(STATE.seasonNum).eventName}`)}</div>
            </div>
          `
              : ''
          }
        `
      })}
    </div>
  `;
}

export function renderIntl(): string {
  const it = STATE.intl;
  if (!it) return '';
  const labels = ['', 'Quarterfinals (Bo5)', 'Semifinals (Bo5)', 'Grand Final (Bo7)', 'View Season Report'];
  const specs = it.round < 4 ? getIntlSpecs(it) : [];
  const hasUser = specs.some((sp) => sp.a.isUser || sp.b.isUser);
  const btnTxt =
    it.round >= 4
      ? labels[4]
      : hasUser
        ? `${L('Mainkan Live', 'Play Live')}: ${labels[it.round]}`
        : `${t('simRound')}: ${labels[it.round]}`;
  const evTitle = it.eventName || getInternationalEventInfo(STATE.seasonNum).eventName;

  return `
    <div class="tile-grid">
      ${renderPostseasonControls(evTitle, btnTxt, 'intl', hasUser, `INTL_${it.round}`)}
      ${renderTile({
        title: 'Quarterfinals',
        size: 'm',
        body: [0, 1, 2, 3].map((i) => renderMatchBox(`QF ${i + 1}`, it.qf[i])).join('')
      })}
      ${renderTile({
        title: 'Semifinals',
        size: 'm',
        body: [0, 1].map((i) => renderMatchBox(`SF ${i + 1}`, it.sf[i])).join('')
      })}
      ${renderTile({
        title: `${evTitle} Grand Final (Bo7)`,
        size: 'm',
        accent: it.champion ? 'warn' : 'none',
        body: `
          ${renderMatchBox(`${(it.eventShort || 'GLOBAL').toUpperCase()} GRAND FINAL`, it.gf)}
          ${
            it.champion
              ? `
            <div class="po-champ-callout">
              <div class="lbl-sm">${evTitle.toUpperCase()} CHAMPION</div>
              <div class="po-champ-name txt-warn">${it.champion.name}</div>
            </div>
          `
              : ''
          }
        `
      })}
    </div>
  `;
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
              ${icon('swap', 14)} ${L(`Buka Bursa Transfer Off-Season (6 Hari) → S${STATE.seasonNum + 1}`, `Enter 6-Day Off-Season Transfer Window → S${STATE.seasonNum + 1}`)}
            </button>
            <button type="button" class="btn-sm" data-action="sum-next-season">
              ${icon('skipForward', 13)} ${L(`Skip Bursa → S${STATE.seasonNum + 1}`, `Skip Window → S${STATE.seasonNum + 1}`)}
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
