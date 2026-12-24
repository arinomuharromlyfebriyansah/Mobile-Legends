import type { BracketMatch, IntlState, Player, PlayoffsState, Role, TacticalStyle, Team } from '../types';
import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES, STYLES_ARR } from '../data/rosters';
import { fmtDay } from '../engine/calendar';
import { openClubInfo } from '../engine/clubInfoEngine';
import { getIntlSpecs, getPlayoffSpecs, knockoutOn, nextKnockoutDay } from '../engine/knockout';
import { getInternationalEventInfo } from '../engine/mdlLeague';
import { getSortedStandings, openTodayMatch, quickSimMatchToday, skipToNextEvent, swapStarterWithSub } from '../engine/season';
import { formatDate, getSeasonCalendar } from '../engine/seasonCalendar';
import { INTL_ROUND_NAMES, nextEvent, PLAYOFF_ROUND_NAMES, shownSeason, todayUserMatch } from '../engine/seasonFlow';
import { calcUserTeamStats, effRating } from '../engine/team';
import { clubEmblem } from './components/emblem';
import { ratingValue } from './components/primitives';
import { renderTile } from './components/tile';
import { heldToday } from './continueFlow';
import { registerActions } from './events';
import { icon } from './icons';

let bound = false;

export function initKnockoutBindings(): void {
  if (bound) return;
  bound = true;
  registerActions({
    'po-open-club': (el) => {
      const club = el.dataset.club;
      if (club) openClubInfo(club);
    },
    'ko-play': () => void (heldToday() || openTodayMatch()),
    'ko-sim': () => void (heldToday() || quickSimMatchToday(false)),
    'cal-skip': () => void (heldToday() || skipToNextEvent()),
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
    }
  });
}

/** Shortcut over the quiet days. The main button always stays one day. */
export function skipButton(): string {
  const ev = nextEvent();
  if (!ev || ev.day - STATE.calDay < 2 || todayUserMatch()) return '';
  return `<button type="button" class="btn-sm" data-action="cal-skip">${icon('skipForward', 13)} ${L('Lompat ke', 'Skip to')} ${ev.label}, ${fmtDay(ev.day)}</button>`;
}

type Pairing = Pick<BracketMatch, 'a' | 'b'>;

function teamRow(tm: Team | null, score: number | null, won: boolean): string {
  if (!tm) return `<div class="match-team txt-muted"><span>${L('Belum ditentukan', 'To be decided')}</span><span>–</span></div>`;
  return `
    <div class="match-team ${won ? 'winner' : ''}">
      <span class="match-team-name">${clubEmblem(tm.id, 18)}<button type="button" class="bracket-team-btn" data-action="po-open-club" data-club="${tm.isUser ? 'USER' : tm.id}">${tm.name}</button></span>
      <span class="num">${score ?? '–'}</span>
    </div>`;
}

function matchBox(title: string, played: BracketMatch | null | undefined, upcoming?: Pairing): string {
  const pair = played ?? upcoming;
  const hasUser = Boolean(pair && (pair.a.isUser || pair.b.isUser));
  return `
    <div class="match-box ${hasUser ? 'highlight' : ''}">
      <div class="match-box-title">${title}</div>
      ${teamRow(pair?.a ?? null, played ? played.scoreA : null, Boolean(played && played.winner.id === played.a.id))}
      ${teamRow(pair?.b ?? null, played ? played.scoreB : null, Boolean(played && played.winner.id === played.b.id))}
    </div>`;
}

function roundTile(day: number, name: string, bestOf: number, boxes: string): string {
  const today = day === STATE.calDay;
  return renderTile({
    title: `${name} (Bo${bestOf})`,
    size: 'm',
    accent: today ? 'warn' : 'none',
    body: `<p class="ko-date num ${today ? 'txt-warn' : 'txt-sec'}">${today ? `${L('Hari ini', 'Today')}, ` : ''}${formatDate(shownSeason(), day, true)}</p>${boxes}`
  });
}

function championNote(title: string, champion: Team, extra = ''): string {
  return `
    <div class="po-champ-callout">
      <div class="lbl-sm">${title}</div>
      <div class="po-champ-name txt-warn">${champion.name}</div>
      ${extra}
    </div>`;
}

function playoffTiles(po: PlayoffsState | null): string {
  const cal = getSeasonCalendar(shownSeason());
  const next = po && po.round <= 5 ? getPlayoffSpecs(po) : [];
  const up = (key: string): Pairing | undefined => next.find((s) => s.key === key);
  // Before the bracket is drawn: who would meet if the league ended today
  const table = po ? po.seeds : getSortedStandings();
  const seed = (a: number, b: number): Pairing | undefined => (po ? undefined : { a: table[a - 1], b: table[b - 1] });
  const intl = getInternationalEventInfo(shownSeason());
  return `
    ${roundTile(cal.playoffDays[0], PLAYOFF_ROUND_NAMES[1], 5, `
      ${matchBox(L('Peringkat 3 lawan 6', '#3 v #6'), po?.p1, up('p1') ?? seed(3, 6))}
      ${matchBox(L('Peringkat 4 lawan 5', '#4 v #5'), po?.p2, up('p2') ?? seed(4, 5))}
    `)}
    ${roundTile(cal.playoffDays[1], PLAYOFF_ROUND_NAMES[2], 5, `
      ${matchBox(L('Peringkat 1 lawan pemenang laga 4-5', '#1 v winner of 4-5'), po?.ub1, up('ub1'))}
      ${matchBox(L('Peringkat 2 lawan pemenang laga 3-6', '#2 v winner of 3-6'), po?.ub2, up('ub2'))}
    `)}
    ${roundTile(cal.playoffDays[2], PLAYOFF_ROUND_NAMES[3], 5, `
      ${matchBox('Upper Bracket Final', po?.ubf, up('ubf'))}
      ${matchBox('Lower Bracket Semi', po?.lbs, up('lbs'))}
    `)}
    ${roundTile(cal.playoffDays[3], PLAYOFF_ROUND_NAMES[4], 5, matchBox('Lower Bracket Final', po?.lbf, up('lbf')))}
    ${roundTile(cal.playoffDays[4], PLAYOFF_ROUND_NAMES[5], 7, `
      ${matchBox('MPL ID Grand Final', po?.gf, up('gf'))}
      ${
        po?.champion && po.runnerUp
          ? championNote(L('Juara MPL ID', 'MPL ID champions'), po.champion, `<div class="po-qual-note">${L(`${po.champion.name} dan ${po.runnerUp.name} mewakili Indonesia di ${intl.eventName}.`, `${po.champion.name} and ${po.runnerUp.name} represent Indonesia at ${intl.eventName}.`)}</div>`)
          : ''
      }
    `)}`;
}

function intlTiles(it: IntlState): string {
  const cal = getSeasonCalendar(shownSeason());
  const next = it.round <= 3 ? getIntlSpecs(it) : [];
  const up = (arr: string, idx: number): Pairing | undefined => next.find((s) => s.arr === arr && s.idx === idx);
  const names = INTL_ROUND_NAMES();
  return `
    ${roundTile(cal.intlDays[0], names[1], 5, [0, 1, 2, 3].map((i) => matchBox(`${names[1]} ${i + 1}`, it.qf[i], up('qf', i))).join(''))}
    ${roundTile(cal.intlDays[1], names[2], 5, [0, 1].map((i) => matchBox(`${names[2]} ${i + 1}`, it.sf[i], up('sf', i))).join(''))}
    ${roundTile(cal.intlDays[2], names[3], 7, `
      ${matchBox(`${it.eventShort} Grand Final`, it.gf, up('gf', 0))}
      ${it.champion ? championNote(L(`Juara ${it.eventName}`, `${it.eventName} champions`), it.champion) : ''}
    `)}`;
}

function lineupControls(): string {
  const starters = STATE.roster.slice(0, 5).filter((p): p is Player => p !== null);
  const avg = (get: (p: Player) => number): number => Math.round(starters.reduce((a, p) => a + get(p), 0) / Math.max(1, starters.length));
  const stam = avg((p) => p.stamina ?? 90);
  const sub = STATE.roster[5];
  return `
    <div class="po-meta-strip num">
      <span>Power ${ratingValue(calcUserTeamStats().total)}</span>
      <span>Stamina <span class="${stam >= 75 ? 'txt-win' : stam >= 55 ? 'txt-warn' : 'txt-loss'} txt-bold">${stam}%</span></span>
      <span>Morale <span class="txt-bold">${avg((p) => p.morale ?? 74)}%</span></span>
      <span>Scout <span class="txt-bold">${STATE.scout}%</span></span>
    </div>
    <div class="po-controls-row">
      <span class="po-ctrl-lbl">${L('Gaya main', 'Stance')}</span>
      <div class="inline-row">
        ${STYLES_ARR.map((st) => `<button type="button" class="btn-sm ${STATE.stance === st ? 'speed-btn active' : ''}" aria-pressed="${STATE.stance === st}" data-action="po-stance" data-stance="${st}">${t('styles')[st].name}</button>`).join('')}
      </div>
      <span class="po-ctrl-lbl">${L('Fokus lane', 'Focus')}</span>
      <div class="inline-row">
        ${ROLES.map((r) => `<button type="button" class="btn-sm ${STATE.focusRole === r ? 'speed-btn active' : ''}" aria-pressed="${STATE.focusRole === r}" data-action="po-focus" data-role="${r}">${r}</button>`).join('')}
      </div>
    </div>
    ${
      sub
        ? `
      <div class="po-controls-row">
        <span class="po-ctrl-lbl">${L('Cadangan', 'Sub')} ${sub.baseName} (${sub.role}, ${L('kondisi', 'form')} ${Math.round(effRating(sub))})</span>
        <div class="inline-row">
          ${STATE.roster.slice(0, 5).map((p, i) => `<button type="button" class="btn-sm" data-action="po-swap" data-slot="${i}">${ROLES[i]}: ${p ? `${p.baseName} (${p.stamina ?? 92}%)` : L('kosong', 'empty')} ${icon('swap', 11)}</button>`).join('')}
        </div>
      </div>`
        : ''
    }`;
}

function hasNextSeries(): boolean {
  const day = nextKnockoutDay();
  return day !== null && Boolean(knockoutOn(Math.max(day, STATE.calDay))?.user);
}

/** What the club is waiting for in the knockout stage, in one sentence. */
function headline(): string {
  const po = STATE.playoffs;
  const it = STATE.intl;
  const cal = getSeasonCalendar(shownSeason());
  const start = formatDate(shownSeason(), cal.playoffDays[0], true);
  if (!po) return L(`Playoff dimulai ${start}. Enam besar klasemen lolos; pasangan di bawah mengikuti klasemen saat ini.`, `The playoffs start ${start}. The top six qualify; the pairings below follow the current standings.`);
  const inIt = it ? it.field.some((x) => x.isUser) : po.seeds.some((x) => x.isUser);
  const specs = it ? (it.round <= 3 ? getIntlSpecs(it) : []) : po.round <= 5 ? getPlayoffSpecs(po) : [];
  const mine = specs.find((s) => s.a.isUser || s.b.isUser);
  const day = it ? cal.intlDays[it.round - 1] : cal.playoffDays[po.round - 1];
  if (mine) {
    const opp = mine.a.isUser ? mine.b : mine.a;
    return L(`Lawanmu ${opp.name}, ${formatDate(shownSeason(), day, true)}.`, `You face ${opp.name}, ${formatDate(shownSeason(), day, true)}.`);
  }
  if (!specs.length) {
    const champ = it ? it.champion : po.champion;
    return champ ? L(`${champ.name} keluar sebagai juara.`, `${champ.name} are the champions.`) : '';
  }
  if (!inIt) return L('Timmu tidak lolos ke babak ini. Laga tim lain tetap berjalan sesuai tanggalnya.', 'Your team did not qualify. The other series are played on their dates.');
  const waiting = !it && po.round === 1;
  const stillIn = waiting || (!it && po.round === 4 && Boolean(po.ubf?.winner.isUser));
  return stillIn
    ? L('Timmu menunggu lawan dari babak ini.', 'Your team is waiting for an opponent from this round.')
    : L('Perjalanan timmu sudah berakhir. Laga tersisa tetap berjalan sesuai tanggalnya.', 'Your run is over. The remaining series are played on their dates.');
}

export function renderKnockoutTab(): string {
  const today = todayUserMatch();
  const ko = today?.knockout ? today : null;
  const it = STATE.intl;
  const actions = ko
    ? `<button type="button" class="btn-primary" data-action="ko-play">${icon('swords', 14)} ${L('Main lawan', 'Play')} ${ko.opp.short}</button>
       <button type="button" class="btn-sm" data-action="ko-sim">${icon('fastForward', 13)} ${L('Simulasi cepat', 'Quick Sim')}</button>`
    : skipButton();
  const n = shownSeason();
  const info = getInternationalEventInfo(n);
  return `
    <div class="tile-grid">
      ${renderTile({
        title: it ? it.eventName : `Playoff MPL ID Season ${n}`,
        iconName: 'trophy',
        size: 'full',
        accent: 'club',
        action: actions ? `<div class="nm-actions">${actions}</div>` : '',
        body: `<p class="ko-headline">${headline()}</p>${hasNextSeries() ? lineupControls() : ''}`
      })}
      ${it ? intlTiles(it) : ''}
      ${it ? `<h2 class="ko-section-title">Playoff MPL ID Season ${n}</h2>` : ''}
      ${playoffTiles(STATE.playoffs)}
      ${
        it
          ? ''
          : renderTile({
              title: info.eventName,
              size: 'm',
              body: `<p class="ko-date num txt-sec">${formatDate(n, getSeasonCalendar(n).intlDays[0], true)}</p><p class="txt-sec">${L('Juara dan runner-up MPL ID lolos ke turnamen internasional ini.', 'The MPL ID champions and runners-up qualify for this international event.')}</p>`
            })
      }
    </div>
  `;
}
