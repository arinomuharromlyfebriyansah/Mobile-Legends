import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ensureSeasonStats, kdaMinGames, playerBoard, teamBoard, unrecordedGames, type PlayerBoard, type PlayerRow, type TeamBoard, type TeamRow } from '../engine/seasonStats';
import { clubEmblem } from './components/emblem';
import { playerPhoto } from './components/packImage';
import { roleTag } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { registerActions } from './events';

/** Season leaders beside the league table: five best players or clubs in every category. */

type StatsTab = 'PLAYERS' | 'TEAMS';
let tab: StatsTab = 'PLAYERS';

interface Board<K, R> {
  key: K;
  id: string;
  en: string;
  value: (r: R) => string;
  /** The small figure next to the value */
  sub: (r: R) => string;
}

const perGame = (n: number, g: number): string => `${(n / g).toFixed(1)}/game`;

const PLAYER_BOARDS: Board<PlayerBoard, PlayerRow>[] = [
  { key: 'KILLS', id: 'Top kill', en: 'Most kills', value: (r) => `${r.k}`, sub: (r) => perGame(r.k, r.g) },
  { key: 'ASSISTS', id: 'Top assist', en: 'Most assists', value: (r) => `${r.a}`, sub: (r) => perGame(r.a, r.g) },
  { key: 'KDA', id: 'Top KDA rata-rata', en: 'Best average KDA', value: (r) => r.value.toFixed(2), sub: (r) => `${(r.k / r.g).toFixed(1)}/${(r.d / r.g).toFixed(1)}/${(r.a / r.g).toFixed(1)}` },
  { key: 'DEATHS', id: 'Top death', en: 'Most deaths', value: (r) => `${r.d}`, sub: (r) => perGame(r.d, r.g) },
  { key: 'MVP', id: 'MVP musim reguler', en: 'Regular season MVP', value: (r) => `${r.mvp}x`, sub: (r) => `rating ${(r.rating / r.g).toFixed(1)}` },
  { key: 'HEROES', id: 'Hero pool terluas', en: 'Widest hero pool', value: (r) => `${r.heroes.length}`, sub: (r) => `${r.g} game` }
];

const TEAM_BOARDS: Board<TeamBoard, TeamRow>[] = [
  { key: 'KILLS', id: 'Top kill', en: 'Most kills', value: (r) => `${r.k}`, sub: (r) => perGame(r.k, r.g) },
  { key: 'ASSISTS', id: 'Top assist', en: 'Most assists', value: (r) => `${r.a}`, sub: (r) => perGame(r.a, r.g) },
  { key: 'DEATHS', id: 'Top death', en: 'Most deaths', value: (r) => `${r.d}`, sub: (r) => perGame(r.d, r.g) },
  { key: 'LORDS', id: 'Lord terbanyak', en: 'Most Lords', value: (r) => `${r.lords}`, sub: (r) => perGame(r.lords, r.g) },
  { key: 'TURTLES', id: 'Turtle terbanyak', en: 'Most Turtles', value: (r) => `${r.turtles}`, sub: (r) => perGame(r.turtles, r.g) },
  { key: 'TOWERS', id: 'Tower terbanyak', en: 'Most towers', value: (r) => `${r.towers}`, sub: (r) => perGame(r.towers, r.g) }
];

function playerName(r: PlayerRow): string {
  const slot = STATE.roster.findIndex((p) => p?.id === r.id);
  if (slot >= 0) return `<button type="button" class="link-btn" data-action="dash-open-player" data-slot="${slot}">${r.name}</button>`;
  if (STATE.worldPlayers.some((p) => p.id === r.id)) return `<button type="button" class="link-btn" data-action="scout-open-player" data-player-id="${r.id}">${r.name}</button>`;
  return r.name;
}

function teamName(r: TeamRow): string {
  const tm = STATE.teams.find((x) => x.id === r.id);
  return `<button type="button" class="link-btn" data-action="dash-open-club" data-club="${r.id}">${(tm?.name ?? r.id).replace(/ \(S\d+\)$/, '')}</button>`;
}

function board<K, R extends { id: string }>(b: Board<K, R>, rows: R[], lead: (r: R) => string, mine: (r: R) => boolean, note = ''): string {
  return `
    <section class="ls-board" aria-label="${L(b.id, b.en)}">
      <h3 class="ls-title">${L(b.id, b.en)}${note ? `<small>${note}</small>` : ''}</h3>
      <ol class="ls-list">
        ${rows
          .map(
            (r, i) => `
          <li class="ls-row ${i === 0 ? 'ls-first' : ''} ${mine(r) ? 'ls-mine' : ''}">
            <span class="ls-rank num">${i + 1}</span>
            ${lead(r)}
            <span class="ls-sub num">${b.sub(r)}</span>
            <span class="ls-val num">${b.value(r)}</span>
          </li>`
          )
          .join('')}
      </ol>
    </section>`;
}

export function renderSeasonStats(): string {
  const { season, teams } = ensureSeasonStats();
  const started = Object.keys(teams).length > 0;
  const missing = unrecordedGames();
  const note = missing
    ? started
      ? L(`${missing} game awal musim ini belum tercatat karena dimainkan sebelum fitur ini ada.`, `${missing} early games of this season are not included: they were played before this feature existed.`)
      : L(`Statistik Season ${season} tidak tersedia karena musimnya dimainkan sebelum fitur ini ada. Pencatatan mulai dari laga musim reguler berikutnya.`, `No statistics for Season ${season}: it was played before this feature existed. Recording starts with the next regular season match.`)
    : started
      ? ''
      : L(`Musim reguler Season ${season} belum dimulai. Peringkat muncul setelah laga pertama.`, `The Season ${season} regular season has not started. Rankings appear after the first match.`);
  const boards =
    tab === 'PLAYERS'
      ? PLAYER_BOARDS.map((b) =>
          board(
            b,
            playerBoard(b.key),
            (r) => `${clubEmblem(r.teamId, 18)}${playerPhoto(r.name, 22)}<span class="ls-name">${playerName(r)}</span>${roleTag(r.role, true)}`,
            (r) => r.teamId === 'USER',
            b.key === 'KDA' ? L(`min. ${kdaMinGames()} game`, `min. ${kdaMinGames()} games`) : ''
          )
        )
      : TEAM_BOARDS.map((b) => board(b, teamBoard(b.key), (r) => `${clubEmblem(r.id, 18)}<span class="ls-name">${teamName(r)}</span>`, (r) => r.id === 'USER'));
  return `
    <section class="tile ls" aria-label="${L(`Statistik musim reguler Season ${season}`, `Season ${season} regular season statistics`)}">
      ${renderSubTabs({
        groupId: 'season-stats',
        activeId: tab,
        action: 'season-stats-tab',
        ariaLabel: L('Statistik musim', 'Season statistics'),
        tabs: [
          { id: 'PLAYERS', label: L('Statistik pemain', 'Player stats'), iconName: 'users' },
          { id: 'TEAMS', label: L('Statistik tim', 'Team stats'), iconName: 'shield' }
        ]
      })}
      ${note ? `<p class="ls-note">${note}</p>` : ''}
      ${started ? `<div class="ls-boards">${boards.join('')}</div>` : ''}
    </section>`;
}

let ready = false;
export function initSeasonStatsBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'season-stats-tab': (el) => {
      tab = el.dataset.tabId as StatsTab;
      requestRender();
    }
  });
}
