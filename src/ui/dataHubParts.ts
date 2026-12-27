import type { Player, Role } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES } from '../data/rosters';
import { fmtDay } from '../engine/calendar';
import { clubRecord } from '../engine/gameLog';
import {
  CLUB_METRICS,
  clubFindings,
  clubRows,
  forUs,
  heroesAgainstUs,
  heroRows,
  lanePeers,
  leagueFindings,
  LOW_IS_GOOD,
  ourPlaces,
  placeOf,
  PLAYER_METRICS,
  playerFindings,
  playerGames,
  playerHeroes,
  playerRows,
  sleepers,
  type ClubMetric,
  type ClubRow,
  type Finding,
  type HeroRow,
  type PlayerMetric,
  type PlayerRowData
} from '../engine/leagueData';
import { assess, bargainFindings, bargains, dataSure, overpriced, sourceText, trialTips, type Bargain } from '../engine/bargains';
import { fmtJt } from '../engine/financeEngine';
import { isOwnPlayer, scoutReport, scoutView } from '../engine/scouting';
import { staffOf } from '../engine/staff';
import { trialOf, trialResult } from '../engine/trials';
import { analyzeSeason, buildInsights, FACTOR_KEYS, factorLabel, seasonLog, topFactorsText } from '../engine/matchAnalysis';
import { clubEmblem } from './components/emblem';
import { playerPhoto } from './components/packImage';
import { roleTag, statBar } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { block, empty, hero, heroList, share } from './dataHubKit';
import { scoutOvrCell, scoutPaCell } from './components/scoutDisplay';
import { registerActions } from './events';
import { playerActions } from './scoutingView';
import { sureText } from './staffNotesView';
import { icon } from './icons';

/** The Data Hub parts on our team, the players and the league. What they say is worked out in engine/leagueData.ts. */

type TeamTab = 'SUMMARY' | 'WHY' | 'DRAFT' | 'GAMES';
type LeagueTab = 'CLUBS' | 'HEROES';
type Chart = 'FIGHT' | 'OBJECTIVES' | 'PACE';
let teamTab: TeamTab = 'SUMMARY';
let leagueTab: LeagueTab = 'CLUBS';
let chart: Chart = 'FIGHT';
let scope: 'OURS' | 'LEAGUE' | 'BARGAIN' = 'OURS';
let lane: Role | 'ALL' = 'ALL';
let picked = '';
let clubSort: { key: ClubMetric; up: boolean } = { key: 'win', up: false };
type HeroSort = 'presence' | 'picks' | 'bans' | 'rate';
let heroSort: { key: HeroSort; up: boolean } = { key: 'presence', up: false };
let heroLane: Role | 'ALL' = 'ALL';

const lead = (f: Finding | undefined): string => (f ? `<p class="dh-lead dh-${f.tone}">${f.text}</p>` : '');
const finds = (l: Finding[]): string => `<ul class="dh-finds">${l.map((x) => `<li class="dh-${x.tone}">${icon(x.tone === 'good' ? 'check' : x.tone === 'bad' ? 'alert' : 'info', 15)}<span>${x.text}</span></li>`).join('')}</ul>`;
const noGames = (): string => `<div class="dh-panel">${empty(L('Belum ada laga liga musim ini', 'No league game this season yet'), L('Angkanya mulai terisi setelah pekan pertama musim reguler.', 'The numbers fill up from the first week of the regular season.'))}</div>`;
const shortOf = (id: string): string => STATE.teams.find((x) => x.id === id)?.short ?? id;
const seg = (action: string, value: string, label: string, active: boolean): string => `<button type="button" class="btn-sm pm-seg ${active ? 'active' : ''}" aria-pressed="${active}" data-action="${action}" data-value="${value}">${label}</button>`;

const CLUB_LABEL: Record<ClubMetric, [string, string]> = {
  win: ['Game menang', 'Games won'],
  kills: ['Kill per game', 'Kills a game'],
  deaths: ['Mati per game', 'Deaths a game'],
  turtles: ['Turtle per game', 'Turtles a game'],
  lords: ['Lord per game', 'Lords a game'],
  towers: ['Menara per game', 'Turrets a game'],
  mins: ['Lama game', 'Game length']
};
const CLUB_HEAD: Record<ClubMetric, [string, string]> = { win: ['Menang', 'Won'], kills: ['Kill', 'Kills'], deaths: ['Mati', 'Deaths'], turtles: ['Turtle', 'Turtles'], lords: ['Lord', 'Lords'], towers: ['Menara', 'Turrets'], mins: ['Menit', 'Minutes'] };
const clubValue = (m: ClubMetric, v: number): string => (m === 'win' ? share(v) : m === 'mins' ? (v ? v.toFixed(1) : '–') : v.toFixed(m === 'turtles' || m === 'lords' ? 2 : 1));
/** Top third, middle, bottom third. */
const placeTone = (place: number, n: number): string => (place <= Math.ceil(n / 3) ? 'txt-win' : place > n - Math.floor(n / 3) ? 'txt-loss' : 'txt-sec');

// ===== Our team =====

function against(): string {
  const rows = clubRows();
  const us = rows.find((r) => r.id === 'USER');
  if (!us) return `<p class="dh-note">${L('Kita belum bermain di liga musim ini.', 'We have not played in the league this season.')}</p>`;
  return `<table class="dt-table dh-against">
    <thead><tr><td></td><th class="dt-num">${L('Kita', 'Us')}</th><th class="dt-num">${L('Rata-rata liga', 'League average')}</th><th class="dt-num">${L('Posisi', 'Rank')}</th></tr></thead>
    <tbody>${CLUB_METRICS.map((m) => {
      const place = placeOf(rows, us, (r) => r[m], LOW_IS_GOOD.has(m));
      const known = rows.filter((r) => r[m] > 0);
      return `<tr><th scope="row">${L(...CLUB_LABEL[m])}</th><td class="dt-num"><b>${clubValue(m, us[m])}</b></td><td class="dt-num txt-sec">${clubValue(m, known.reduce((a, r) => a + r[m], 0) / Math.max(1, known.length))}</td><td class="dt-num ${m === 'mins' ? 'txt-muted' : placeTone(place, rows.length)}">${m === 'mins' ? '–' : `${place}/${rows.length}`}</td></tr>`;
    }).join('')}</tbody></table>`;
}

/** Left of the middle works against us, right of it for us. */
function factorBar(v: number | null, max: number): string {
  if (v === null) return '<span class="txt-muted">–</span>';
  const w = (Math.abs(v) / max) * 58;
  return `<span class="dh-div"><svg width="120" height="10" viewBox="0 0 120 10" aria-hidden="true"><line x1="60" y1="0" x2="60" y2="10" class="dh-axis"/><rect x="${v < 0 ? (60 - w).toFixed(1) : 60}" y="1.5" width="${w.toFixed(1)}" height="7" rx="2" class="${v < 0 ? 'dh-minus' : 'dh-plus'}"/></svg><span class="num ${v > 0.05 ? 'txt-win' : v < -0.05 ? 'txt-loss' : 'txt-muted'}">${v > 0 ? '+' : ''}${v.toFixed(1)}</span></span>`;
}

export function renderTeamPart(): string {
  const a = analyzeSeason();
  if (!a.games) return noGames();
  const advice: Finding[] = [...buildInsights(a).map((i): Finding => ({ tone: i.tone, text: L(i.textId, i.textEn) })), ...ourPlaces()].sort((x, y) => (x.tone === 'bad' ? 0 : 1) - (y.tone === 'bad' ? 0 : 1));
  const rec = clubRecord('USER');
  const five = STATE.roster.slice(0, 5);
  let body: string;
  if (teamTab === 'WHY') {
    const max = Math.max(1, ...FACTOR_KEYS.flatMap((k) => [Math.abs(a.factorWins[k] ?? 0), Math.abs(a.factorLosses[k] ?? 0)]));
    const pct = (v: number | null): string => (v === null ? '–' : share(v));
    body = `<div class="dh-two">
      ${block(
        L('Yang menentukan hasil', 'What decides our games'),
        `<div class="dh-table"><table class="dt-table dh-factors"><thead><tr><th>${L('Faktor', 'Factor')}</th><th>${L('Saat menang', 'In wins')}</th><th>${L('Saat kalah', 'In losses')}</th></tr></thead><tbody>
        ${FACTOR_KEYS.map((k) => `<tr><th scope="row">${factorLabel(k)}</th><td>${factorBar(a.factorWins[k], max)}</td><td>${factorBar(a.factorLosses[k], max)}</td></tr>`).join('')}</tbody></table></div>
        <p class="dh-note">${L('Batang ke kanan berarti faktor itu membantu kita, ke kiri berarti merugikan.', 'A bar to the right means the factor helped us, to the left that it hurt us.')}</p>`
      )}
      ${block(
        L('Laga yang kamu mainkan sendiri', 'Matches you played live'),
        a.phase.games
          ? `<dl class="dh-facts">${([['early', 'Unggul di fase awal', 'Ahead early'], ['mid', 'Unggul di fase tengah', 'Ahead mid game'], ['late', 'Unggul di fase akhir', 'Ahead late']] as const)
              .map(([k, id, en]) => `<div><dt>${L(id, en)}</dt><dd><span class="num">${share(a.phase[k])}</span>${statBar(a.phase[k] * 100, 'info', L(id, en))}</dd></div>`)
              .join('')}
            <div><dt>Turtle</dt><dd class="num">${pct(a.objectives.turtleShare)}</dd></div><div><dt>Lord</dt><dd class="num">${pct(a.objectives.lordShare)}</dd></div>
            <div><dt>${L('Bangkit setelah tertinggal', 'Comebacks')}</dt><dd class="num">${L(`${a.comebacks} dari ${a.earlyDeficits}`, `${a.comebacks} of ${a.earlyDeficits}`)}</dd></div></dl>`
          : `<p class="dh-note">${L('Data setiap fase hanya tercatat di laga yang kamu mainkan langsung. Laga simulasi cepat tidak punya data ini.', 'Phases are only recorded in matches you play live. Quick simulations do not have them.')}</p>`
      )}</div>`;
  } else if (teamTab === 'DRAFT') {
    const men = five.filter((p) => p !== null).map((p) => ({ p, h: playerHeroes(p.id) }));
    body = `
      ${block(
        L('Hero setiap pemain inti', 'Heroes of our starters'),
        `<ul class="dh-pools">${men.map(({ p, h }) => `<li>${roleTag(p.role)}<b>${p.baseName}</b><span>${h.length ? h.slice(0, 4).map((x) => `${hero(x.heroId)} <span class="txt-muted num">${x.w}/${x.g}</span>`).join(' ') : `<span class="txt-muted">${L('Belum bermain', 'Not played yet')}</span>`}</span><small>${L(`${h.length} hero`, `${h.length} heroes`)}</small></li>`).join('')}</ul>`
      )}
      <div class="dh-three">
        ${block(L('Paling sering kita pakai', 'Our most used'), heroList(rec.picks, rec.games.length), `<small>${L('menang', 'won')}</small>`)}
        ${block(L('Paling sering diban dari kita', 'Most banned against us'), heroList(rec.banned, rec.games.length))}
        ${block(L('Paling sering mengalahkan kita', 'Heroes that beat us'), heroList(heroesAgainstUs(), rec.games.length), `<small>${L('mereka menang', 'they won')}</small>`)}
      </div>`;
  } else if (teamTab === 'GAMES') {
    body = block(
      L('Game terakhir', 'Latest games'),
      `<ul class="dh-games dh-log">${seasonLog()
        .slice(-12)
        .reverse()
        .map((e) => `<li><span class="tag ${e.won ? 'green' : 'red'}">${e.won ? L('Menang', 'Won') : L('Kalah', 'Lost')}</span><b>${e.oppShort}</b><span class="num txt-sec">${fmtDay(e.day)}</span><span class="num txt-sec">${Math.round(e.mins)}m</span><span class="num txt-sec">${e.expectedWin === undefined ? L('Dimainkan', 'Played live') : L(`Peluang ${share(e.expectedWin)}`, `Odds ${share(e.expectedWin)}`)}</span><span class="dh-five">${topFactorsText(e.factors).replace(' · ', ', ') || '–'}</span></li>`)
        .join('')}</ul>`
    );
  } else {
    const rest = advice.slice(1, 7);
    body = `<div class="dh-two">
      ${block(L('Saran staf', 'Staff advice'), rest.length ? finds(rest) : `<p class="dh-note">${L('Tidak ada catatan lain saat ini.', 'Nothing else to note right now.')}</p>`)}
      ${block(L('Dibanding klub lain', 'Against the other clubs'), against())}</div>`;
  }
  const tabs: [TeamTab, string][] = [['SUMMARY', L('Ringkasan', 'Summary')], ['WHY', L('Menang dan kalah', 'Wins and losses')], ['DRAFT', L('Draft kita', 'Our draft')], ['GAMES', L('Game terakhir', 'Latest games')]];
  return `<div class="dh-panel">
    ${lead(advice[0])}
    ${renderSubTabs({ groupId: 'dh-team', activeId: teamTab, action: 'dh-team', ariaLabel: L('Bagian analisis tim', 'Parts of the team analysis'), tabs: tabs.map(([id, label]) => ({ id, label })) })}
    <div class="dh-body">${body}</div></div>`;
}

// ===== Players =====

const P_LABEL: Record<PlayerMetric, [string, string]> = {
  rating: ['Rating rata-rata', 'Average rating'],
  kda: ['KDA', 'KDA'],
  kills: ['Kill per game', 'Kills a game'],
  deaths: ['Mati per game', 'Deaths a game'],
  assists: ['Assist per game', 'Assists a game'],
  part: ['Ikut dalam kill tim', 'Part in team kills'],
  mvp: ['Game sebagai MVP', 'Games as MVP'],
  pool: ['Hero berbeda', 'Different heroes']
};
const pValue = (m: PlayerMetric, v: number): string => (m === 'part' || m === 'mvp' ? share(v) : m === 'pool' ? `${v}` : v.toFixed(m === 'rating' ? 2 : 1));

/** Charts are drawn at the size they are shown, so that their text stays readable: wide screen, laptop, phone. */
const fit = (wide: number, laptop: number, phone: number): number => (window.innerWidth < 1000 ? phone : window.innerWidth < 1500 ? laptop : wide);

/** Rating of every game, with his average as a line. */
function ratingLine(p: PlayerRowData): string {
  const games = playerGames(p.id).slice(-24);
  if (games.length < 3) return `<p class="dh-note">${L('Grafik muncul setelah tiga game tercatat.', 'The chart appears after three recorded games.')}</p>`;
  const W = fit(430, 340, 310);
  const H = window.innerHeight <= 760 ? 122 : 150;
  const lo = Math.floor(Math.min(5, ...games.map((x) => x.rating)));
  const hi = Math.ceil(Math.max(9, ...games.map((x) => x.rating)));
  const x = (i: number): number => 26 + (i * (W - 40)) / (games.length - 1);
  const y = (v: number): number => 10 + ((hi - v) / (hi - lo)) * (H - 26);
  const avg = games.reduce((a, g) => a + g.rating, 0) / games.length;
  const ticks = [lo, Math.round((lo + hi) / 2), hi];
  return `<svg class="dh-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${L(`Rating ${games.length} game terakhir, rata-rata ${avg.toFixed(1)}`, `Rating over the last ${games.length} games, average ${avg.toFixed(1)}`)}">
    ${ticks.map((v) => `<line x1="26" x2="${W - 14}" y1="${y(v)}" y2="${y(v)}" class="dh-axis"/><text x="18" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <line x1="26" x2="${W - 14}" y1="${y(avg)}" y2="${y(avg)}" class="dh-mean"/>
    <polyline points="${games.map((g, i) => `${x(i).toFixed(1)},${y(g.rating).toFixed(1)}`).join(' ')}" class="dh-line"/>
    ${games.map((g, i) => `<g><circle cx="${x(i).toFixed(1)}" cy="${y(g.rating).toFixed(1)}" r="4.5" class="${g.won ? 'dh-dot' : 'dh-dot dh-dot-lost'}"/><circle cx="${x(i).toFixed(1)}" cy="${y(g.rating).toFixed(1)}" r="11" class="dh-hit"/><title>${fmtDay(g.day)}, ${L('lawan', 'against')} ${shortOf(g.foe)}: ${g.rating.toFixed(1)} (${g.kda.join('/')}), ${g.won ? L('menang', 'won') : L('kalah', 'lost')}</title></g>`).join('')}
  </svg>
  <p class="dh-key"><span><i class="dh-key-won"></i>${L('Menang', 'Won')}</span><span><i class="dh-key-lost"></i>${L('Kalah', 'Lost')}</span><span><i class="dh-key-mean"></i>${L(`Rata-rata ${avg.toFixed(1)}`, `Average ${avg.toFixed(1)}`)}</span></p>`;
}

function playerPanel(p: PlayerRowData): string {
  const peers = lanePeers(p);
  const f = playerFindings(p);
  const slot = STATE.roster.findIndex((x) => x?.id === p.id);
  const known = slot >= 0 || STATE.worldPlayers.some((x) => x.id === p.id);
  const heroes = playerHeroes(p.id);
  return `
    <header class="dh-head">
      ${playerPhoto(p.name, 44) || clubEmblem(p.teamId, 44)}
      <div class="dh-title">
        <h2>${known ? `<button type="button" class="link-btn" data-action="club-open-player" ${slot >= 0 ? `data-slot="${slot}"` : `data-player-id="${p.id}"`}>${p.name}</button>` : p.name}</h2>
        <p>${p.role}, ${(STATE.teams.find((x) => x.id === p.teamId)?.name ?? p.teamId).replace(/ \(S\d+\)$/, '')}</p>
      </div>
      <dl class="dh-work">
        <div><dt>${L('Bermain', 'Played')}</dt><dd class="num">${p.g} game</dd></div>
        <div><dt>Rating</dt><dd class="num">${p.rating.toFixed(2)}</dd></div>
        <div><dt>KDA</dt><dd class="num">${p.kda.toFixed(1)}</dd></div>
      </dl>
    </header>
    ${lead(f[0])}
    <div class="dh-body"><div class="dh-two dh-even">
      ${block(
        L(`Dibanding ${p.role} lain`, `Against the other ${p.role} players`),
        `<ul class="dh-ranks">${PLAYER_METRICS.map((m) => {
          const place = placeOf(peers, p, (x) => x[m], LOW_IS_GOOD.has(m));
          const n = peers.length;
          return `<li><span>${L(...P_LABEL[m])}</span>${statBar(n > 1 ? ((n - place) / (n - 1)) * 100 : 100, 'info', L(...P_LABEL[m]))}<b class="num">${pValue(m, p[m])}</b><span class="num ${placeTone(place, n)}">${place}/${n}</span></li>`;
        }).join('')}</ul>
        <p class="dh-note">${L('Makin penuh batangnya, makin baik posisinya di antara pemain lane yang sama.', 'The fuller the bar, the better his place among the players of his lane.')}</p>`
      )}
      <div>
        ${f.length > 1 ? block(L('Catatan', 'Notes'), finds(f.slice(1, 4))) : ''}
        ${block(L('Rating setiap game', 'Rating per game'), ratingLine(p))}
        ${block(L('Hero yang dipakai', 'Heroes played'), heroes.length ? `<p class="dh-used">${heroes.slice(0, 6).map((h) => `<span>${hero(h.heroId)} <span class="txt-muted num">${h.w}/${h.g}</span></span>`).join('')}</p>` : `<p class="dh-note">${L('Belum ada catatan.', 'Nothing on record yet.')}</p>`, heroes.length ? `<small>${L('menang / dipakai', 'won / played')}</small>` : '')}
      </div>
    </div></div>`;
}

/** Open the players part on one group. */
export const setPlayerScope = (s: typeof scope): void => {
  scope = s;
};

const pickers = (): string => `
        <div class="dh-pick">
          <div class="pm-segs" role="group" aria-label="${L('Kelompok pemain', 'Group of players')}">${seg('dh-scope', 'OURS', L('Tim kita', 'Our team'), scope === 'OURS')}${seg('dh-scope', 'LEAGUE', L('Seluruh liga', 'Whole league'), scope === 'LEAGUE')}${seg('dh-scope', 'BARGAIN', 'Undervalued', scope === 'BARGAIN')}</div>
          <div class="pm-segs" role="group" aria-label="Lane">${(['ALL', ...ROLES] as const).map((r) => seg('dh-lane', r, r === 'ALL' ? L('Semua', 'All') : r, lane === r)).join('')}</div>
        </div>`;

const priceText = (b: Bargain): string => (b.p.tier === 'LFT' ? L('Gratis', 'Free') : `± ${fmtJt(b.priceJt)}`);
/** What the reading says in words; the number behind it would look more certain than it is. */
const impactText = (v: number): [string, string] => (v >= 3.5 ? [L('Jauh di atas OVR-nya', 'Far above his OVR'), 'txt-win'] : v >= 1.2 ? [L('Di atas OVR-nya', 'Above his OVR'), 'txt-win'] : v > -1.2 ? [L('Sesuai OVR-nya', 'As his OVR says'), 'txt-sec'] : v > -3.5 ? [L('Di bawah OVR-nya', 'Below his OVR'), 'txt-loss'] : [L('Jauh di bawah OVR-nya', 'Far below his OVR'), 'txt-loss']);

function bargainPanel(p: Player): string {
  const b = assess(p);
  const own = isOwnPlayer(p);
  const slot = STATE.roster.findIndex((x) => x?.id === p.id);
  const trial = trialOf(p.id);
  const f = b ? bargainFindings(b) : [];
  const row = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const who = staffOf('ANALYST')[0];
  const first: Finding = f[0] ?? { tone: 'info', text: trial ? L(`${p.baseName} sedang uji coba bersama kita, ${trial.left} hari lagi.`, `${p.baseName} is on trial with us, ${trial.left} days left.`) : L(`${p.baseName} tidak punya klub, jadi belum ada data tentang permainannya. Uji coba beberapa hari memberi jawabannya.`, `${p.baseName} has no club, so there are no numbers about him. A few days on trial give the answer.`) };
  const [say, tone] = impactText(b?.impact ?? 0);
  const sure = b ? dataSure(b) : 'LOW';
  return `
    <header class="dh-head">
      ${playerPhoto(p.baseName, 44)}
      <div class="dh-title">
        <h2><button type="button" class="link-btn" data-action="club-open-player" ${slot >= 0 ? `data-slot="${slot}"` : `data-player-id="${p.id}"`}>${p.baseName}</button></h2>
        <p>${p.role}, ${(p.orgName ?? '').replace(/ \(S\d+\)$/, '')}, ${L(`${p.age ?? 20} tahun`, `aged ${p.age ?? 20}`)}</p>
      </div>
      <dl class="dh-work">
        ${row('OVR', scoutOvrCell(p))}${row(L('Potensi', 'Potential'), scoutPaCell(p))}${row(L('Harga', 'Price'), `<span class="num">${b ? (own ? `± ${fmtJt(b.priceJt)}` : priceText(b)) : L('Gratis', 'Free')}</span>`)}
      </dl>
    </header>
    ${lead(first)}
    <div class="dh-body"><div class="dh-two dh-even">
      ${block(L('Alasannya', 'Why'), f.length > 1 ? finds(f.slice(1)) : `<p class="dh-note">${L('Kemampuan yang terlihat hanya kesan umum. Pemain gratis sering tampak lebih baik atau lebih buruk daripada aslinya.', 'What you see is only the general impression. Free agents often look better or worse than they are.')}</p>`)}
      ${block(
        L('Kata data', 'The numbers'),
        b
          ? `<dl class="dh-facts">
          ${row(L('Sumber', 'Source'), sourceText(b.data))}
          ${row(L('Rating rata-rata', 'Average rating'), `<span class="num">${b.data.rating.toFixed(2)}</span>`)}
          ${row(L('Pengaruh pada kemenangan', 'Influence on winning'), `<span class="${tone}">${say}</span>`)}
          ${row(L('Gaji yang wajar', 'Fair wage'), `<span class="num">± ${fmtJt(b.wageJt)}</span>`)}
          ${row(L('Kontrak', 'Contract'), p.tier === 'LFT' ? L('Tidak ada', 'None') : `<span class="num">${L(`${p.contract?.seasonsLeft ?? 0} musim`, `${p.contract?.seasonsLeft ?? 0} seasons`)}</span>`)}
          ${row(L('Keyakinan', 'Confidence'), `<span class="${sure === 'HIGH' ? 'txt-win' : sure === 'FAIR' ? 'txt-sec' : 'txt-warn'}">${sureText(sure)}</span>`)}
        </dl>
        <p class="dh-note">${who ? L(`Dibaca oleh ${who.name}. Bacaannya bisa meleset${scoutReport(p.id)?.full || own ? '' : ', dan OVR-nya belum dipastikan scout'}.`, `Read by ${who.name}. He can be wrong${scoutReport(p.id)?.full || own ? '' : ', and no scout has confirmed the OVR'}.`) : L('Tanpa analis, bacaan ini sering meleset.', 'Without an analyst this reading is often wrong.')}</p>`
          : `<p class="dh-note">${L('Belum ada data.', 'No data yet.')}</p>`
      )}
    </div></div>
    ${own ? '' : `<footer class="sc-foot">${playerActions(p)}</footer>`}`;
}

function bargainPart(): string {
  const fits = (p: Player): boolean => lane === 'ALL' || p.role === lane;
  const good = bargains(lane === 'ALL' ? 20 : 60).filter((b) => fits(b.p)).slice(0, 20);
  const onTrial = STATE.worldPlayers.filter((p) => trialOf(p.id) && fits(p));
  const tested = STATE.worldPlayers.filter((p) => trialResult(p.id) && p.tier === 'LFT' && fits(p) && !good.some((b) => b.p === p));
  const tips = trialTips(lane === 'ALL' ? 8 : 30).filter((p) => fits(p) && !trialOf(p.id)).slice(0, 8);
  const dear = overpriced().filter((b) => fits(b.p));
  const all = [...good.map((b) => b.p), ...onTrial, ...tested, ...tips, ...dear.map((b) => b.p)];
  const cur = all.find((p) => p.id === picked) ?? all[0];
  const item = (p: Player, note: string, value: string): string => `<li><button type="button" class="dh-man" data-action="dh-player" data-id="${p.id}" aria-pressed="${p === cur}">${roleTag(p.role)}<b>${p.baseName}</b><small>${note}</small><span class="num">${value}</span></button></li>`.replace('class="dh-man"', `class="dh-man dh-man-wide ${p === cur ? 'active' : ''}"`);
  const group = (title: string, items: string[]): string => (items.length ? `<li class="dh-group">${title}</li>${items.join('')}` : '');
  const ovr = (p: Player): string => { const v = scoutView(p).ovr; return v.exact ? `${v.lo}` : `${v.lo}–${v.hi}`; };
  return `
    <div class="dh-cols">
      <aside class="dh-side" aria-label="${L('Pilih pemain', 'Choose a player')}">
        ${pickers()}
        ${
          all.length
            ? `<ol class="dh-men">
          ${group(L('Murah dan bagus menurut data', 'Cheap and good by the numbers'), good.map((b) => item(b.p, ovr(b.p), priceText(b))))}
          ${group(L('Sedang uji coba', 'On trial'), onTrial.map((p) => item(p, ovr(p), L(`${trialOf(p.id)!.left} hari`, `${trialOf(p.id)!.left} days`))))}
          ${group(L('Selesai uji coba', 'Trial finished'), tested.map((p) => item(p, ovr(p), trialResult(p.id)!.rating.toFixed(2))))}
          ${group(L('Gratis, perlu uji coba', 'Free, needs a trial'), tips.map((p) => item(p, ovr(p), L('Gratis', 'Free'))))}
          ${group(L('Pemain kita yang kemahalan', 'Our overpriced players'), dear.map((b) => item(b.p, `${b.p.rating}`, `± ${fmtJt(b.priceJt)}`)))}</ol>`
            : `<p class="dh-note">${L('Belum ada nama untuk lane ini.', 'No names for this lane yet.')}</p>`
        }
      </aside>
      <div class="dh-panel">${cur ? bargainPanel(cur) : empty(L('Belum ada nama', 'No names yet'), L('Data bertambah setiap pekan liga.', 'The data grows with every week of the league.'))}</div>
    </div>`;
}

export function renderPlayersPart(): string {
  if (scope === 'BARGAIN') return bargainPart();
  const all = playerRows(false);
  if (!all.length)
    return `<div class="dh-cols"><aside class="dh-side">${pickers()}</aside>${noGames()}</div>`;
  const regular = new Set(playerRows().map((x) => x.id));
  const list = all
    .filter((p) => (scope === 'OURS' ? p.teamId === 'USER' : regular.has(p.id)) && (lane === 'ALL' || p.role === lane))
    .sort((a, b) => b.rating - a.rating);
  const cur = list.find((p) => p.id === picked) ?? list[0];
  return `
    <div class="dh-cols">
      <aside class="dh-side" aria-label="${L('Pilih pemain', 'Choose a player')}">
        ${pickers()}
        ${
          list.length
            ? `<ol class="dh-men">${list
                .map(
                  (p) => `<li><button type="button" class="dh-man ${p === cur ? 'active' : ''}" data-action="dh-player" data-id="${p.id}" aria-pressed="${p === cur}">${roleTag(p.role)}<b>${p.name}</b><small>${scope === 'LEAGUE' ? shortOf(p.teamId) : `${p.g} game`}</small><span class="num">${p.rating.toFixed(2)}</span></button></li>`
                )
                .join('')}</ol>`
            : `<p class="dh-note">${L('Tidak ada pemain di lane ini.', 'Nobody in this lane.')}</p>`
        }
      </aside>
      <div class="dh-panel">${cur ? playerPanel(cur) : empty(L('Belum ada pemain', 'No player'), L('Pilih lane lain atau seluruh liga.', 'Choose another lane or the whole league.'))}</div>
    </div>`;
}

// ===== The league =====

const CHARTS: Record<Chart, { x: ClubMetric; y: ClubMetric; label: [string, string]; corner: [string, string] }> = {
  FIGHT: { x: 'deaths', y: 'kills', label: ['Pertarungan', 'Fights'], corner: ['Banyak kill, jarang mati', 'Many kills, few deaths'] },
  OBJECTIVES: { x: 'turtles', y: 'lords', label: ['Objektif', 'Objectives'], corner: ['Kuat di Turtle dan Lord', 'Strong at Turtle and Lord'] },
  PACE: { x: 'mins', y: 'win', label: ['Tempo', 'Pace'], corner: ['Sering menang, game panjang', 'Winning, long games'] }
};

/** Every club as a dot; the dashed lines are the league average. Better is always up, and right too (deaths are turned around). */
function scatter(rows: ClubRow[]): string {
  const c = CHARTS[chart];
  const list = rows.filter((r) => r[c.x] > 0);
  if (list.length < 3) return `<p class="dh-note">${L('Data belum cukup untuk grafik ini.', 'Not enough data for this chart yet.')}</p>`;
  const W = fit(560, 460, 320);
  const H = window.innerHeight <= 760 || W < 400 ? 262 : 348;
  const box = { l: 46, r: 14, t: 12, b: 40 };
  const flip = LOW_IS_GOOD.has(c.x);
  const span = (m: ClubMetric): [number, number] => {
    const v = list.map((r) => r[m]);
    const pad = Math.max(0.02, (Math.max(...v) - Math.min(...v)) * 0.14);
    return [Math.min(...v) - pad, Math.max(...v) + pad];
  };
  const [x0, x1] = span(c.x);
  const [y0, y1] = span(c.y);
  const px = (v: number): number => box.l + ((flip ? x1 - v : v - x0) / (x1 - x0)) * (W - box.l - box.r);
  const py = (v: number): number => box.t + ((y1 - v) / (y1 - y0)) * (H - box.t - box.b);
  const mean = (m: ClubMetric): number => list.reduce((a, r) => a + r[m], 0) / list.length;
  const mx = px(mean(c.x));
  const my = py(mean(c.y));
  // Names move away from each other, and to the left of the dot near the right edge
  const placed: { x: number; y: number }[] = [];
  const dots = [...list]
    .sort((a, b) => (a.id === 'USER' ? -1 : b.id === 'USER' ? 1 : py(a[c.y]) - py(b[c.y])))
    .map((r) => {
      const x = px(r[c.x]);
      const y = py(r[c.y]);
      const spots = [
        { x: x + 11, y: y + 4, end: false },
        { x: x - 11, y: y + 4, end: true },
        { x: x + 11, y: y - 9, end: false },
        { x: x + 11, y: y + 17, end: false },
        { x: x - 11, y: y - 9, end: true },
        { x: x - 11, y: y + 17, end: true }
      ].filter((s) => (s.end ? s.x > box.l + 42 : s.x < W - 48));
      const left = (s: { x: number; end: boolean }): number => (s.end ? s.x - 40 : s.x);
      const free = (s: { x: number; y: number; end: boolean }): boolean => placed.every((q) => Math.abs(q.x - left(s)) > 42 || Math.abs(q.y - s.y) > 13) && list.every((o) => o === r || px(o[c.x]) < left(s) - 8 || px(o[c.x]) > left(s) + 46 || Math.abs(py(o[c.y]) - s.y + 4) > 11);
      const s = spots.find(free) ?? spots[0];
      placed.push({ x: left(s), y: s.y });
      const us = r.id === 'USER';
      return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${us ? 7 : 5.5}" class="dh-club ${us ? 'dh-us' : ''}"/><text x="${s.x.toFixed(1)}" y="${s.y.toFixed(1)}" ${s.end ? 'text-anchor="end"' : ''} class="${us ? 'dh-us' : ''}">${r.short}</text><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="14" class="dh-hit"/><title>${r.name}: ${L(...CLUB_LABEL[c.x]).toLowerCase()} ${clubValue(c.x, r[c.x])}, ${L(...CLUB_LABEL[c.y]).toLowerCase()} ${clubValue(c.y, r[c.y])}</title></g>`;
    });
  const end = (m: ClubMetric, hi: boolean): string => clubValue(m, (hi ? Math.max : Math.min)(...list.map((r) => r[m])));
  return `<svg class="dh-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${L('Posisi setiap klub', 'Position of every club')}: ${L(...CLUB_LABEL[c.x])}, ${L(...CLUB_LABEL[c.y])}">
    <line x1="${box.l}" x2="${W - box.r}" y1="${H - box.b}" y2="${H - box.b}" class="dh-axis"/><line x1="${box.l}" x2="${box.l}" y1="${box.t}" y2="${H - box.b}" class="dh-axis"/>
    <line x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${box.t}" y2="${H - box.b}" class="dh-mean"/><line x1="${box.l}" x2="${W - box.r}" y1="${my.toFixed(1)}" y2="${my.toFixed(1)}" class="dh-mean"/>
    <text x="${W - box.r}" y="${box.t + 8}" text-anchor="end" class="dh-corner">${L(...c.corner)}</text>
    ${dots.join('')}
    <text x="${box.l - 6}" y="${py(Math.max(...list.map((r) => r[c.y]))) + 4}" text-anchor="end">${end(c.y, true)}</text><text x="${box.l - 6}" y="${py(Math.min(...list.map((r) => r[c.y]))) + 4}" text-anchor="end">${end(c.y, false)}</text>
    <text x="${box.l}" y="${H - box.b + 17}">${end(c.x, flip)}</text><text x="${W - box.r}" y="${H - box.b + 17}" text-anchor="end">${end(c.x, !flip)}</text>
    <text x="${(W + box.l) / 2}" y="${H - 7}" text-anchor="middle">${L(...CLUB_LABEL[c.x])}</text>
  </svg>
  <p class="dh-note">${L(`Sumbu tegak: ${L(...CLUB_LABEL[c.y]).toLowerCase()}. Garis putus-putus adalah rata-rata liga.`, `Vertical: ${L(...CLUB_LABEL[c.y]).toLowerCase()}. The dashed lines are the league average.`)}</p>`;
}

const sortHead = (action: string, key: string, label: string, cur: { key: string; up: boolean }): string => `<th class="dt-num" aria-sort="${cur.key === key ? (cur.up ? 'ascending' : 'descending') : 'none'}"><button type="button" class="dh-sort ${cur.key === key ? 'active' : ''}" data-action="${action}" data-value="${key}">${label}${cur.key === key ? icon(cur.up ? 'arrowUp' : 'arrowDown', 11) : ''}</button></th>`;

function clubs(): string {
  const rows = clubRows();
  const k = clubSort.key;
  const list = [...rows].sort((a, b) => (clubSort.up ? a[k] - b[k] : b[k] - a[k]));
  return `<div class="dh-two dh-even dh-league">
    ${block(L('Peta klub', 'Club map'), scatter(rows), `<div class="pm-segs" role="group" aria-label="${L('Pilih grafik', 'Choose a chart')}">${(Object.keys(CHARTS) as Chart[]).map((c) => seg('dh-chart', c, L(...CHARTS[c].label), chart === c)).join('')}</div>`)}
    ${block(
      L('Rata-rata per game', 'Averages per game'),
      `<div class="dh-table"><table class="dt-table"><thead><tr><th>${L('Klub', 'Club')}</th>${CLUB_METRICS.map((m) => sortHead('dh-csort', m, L(...CLUB_HEAD[m]), clubSort)).join('')}</tr></thead><tbody>
      ${list.map((r) => `<tr class="${r.id === 'USER' ? 'user-row' : ''}"><td><span class="dh-clubname">${clubEmblem(r.id, 20)}<button type="button" class="link-btn" data-action="dash-open-club" data-club="${r.id}">${r.short}</button></span></td>${CLUB_METRICS.map((m) => `<td class="dt-num ${m === k ? 'txt-bold' : ''}">${clubValue(m, r[m])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    )}</div>`;
}

function heroes(): string {
  const all = heroRows();
  if (!all.length) return `<p class="dh-note">${L('Data hero mulai tercatat dari laga liga berikutnya.', 'Hero data is recorded from the next league match on.')}</p>`;
  const k = heroSort.key;
  const list = all.filter((h) => (heroLane === 'ALL' || h.role === heroLane) && (k !== 'rate' || h.picks >= 3)).sort((a, b) => (heroSort.up ? a[k] - b[k] : b[k] - a[k]) || b.picks - a.picks);
  const small = (l: { h: HeroRow; sub: string }[], none: string): string => (l.length ? `<ul class="dh-mini">${l.map((x) => `<li>${hero(x.h.id)}<small>${x.sub}</small><b class="num">${x.h.wins}/${x.h.picks}</b></li>`).join('')}</ul>` : `<p class="dh-note">${none}</p>`);
  return `<div class="dh-meta">
    ${block(
      L('Hero di liga', 'Heroes in the league'),
      `<div class="dh-table dh-scroll"><table class="dt-table"><thead><tr><th>Hero</th><th>Lane</th><th>Tier</th>${sortHead('dh-hsort', 'presence', L('Muncul di draft', 'In the draft'), heroSort)}${sortHead('dh-hsort', 'picks', 'Pick', heroSort)}${sortHead('dh-hsort', 'bans', 'Ban', heroSort)}${sortHead('dh-hsort', 'rate', L('Menang', 'Won'), heroSort)}</tr></thead><tbody>
      ${list.map((h) => `<tr><td>${hero(h.id)}</td><td>${roleTag(h.role)}</td><td>${h.tier}</td><td class="dt-num"><span class="dh-pres">${statBar(h.presence * 100, 'info', h.name)}${share(h.presence)}</span></td><td class="dt-num">${h.picks}</td><td class="dt-num">${h.bans}</td><td class="dt-num">${h.picks ? `<span class="${h.picks < 3 ? 'txt-muted' : h.rate >= 0.55 ? 'txt-win' : h.rate <= 0.45 ? 'txt-loss' : ''}">${share(h.rate)}</span>` : '–'}</td></tr>`).join('')}</tbody></table></div>`,
      `<div class="pm-segs" role="group" aria-label="Lane">${(['ALL', ...ROLES] as const).map((r) => seg('dh-hlane', r, r === 'ALL' ? L('Semua', 'All') : r, heroLane === r)).join('')}</div>`
    )}
    <div>
      ${block(L('Cocok untuk tim kita', 'Good for our team'), small(forUs(all).map((x) => ({ h: x.hero, sub: L(`Andalan ${x.player}`, `${x.player}'s favourite`) })), L('Hero andalan pemain inti kita belum cukup sering dipakai di liga.', 'The favourites of our starters are not played enough in the league yet.')), `<small>${L('menang / dipakai', 'won / played')}</small>`)}
      ${block(L('Sering menang, jarang di-ban', 'Winning, rarely banned'), small(sleepers(all).slice(0, 5).map((h) => ({ h, sub: h.role })), L('Belum ada yang menonjol.', 'Nobody stands out yet.')))}
    </div></div>`;
}

export function renderLeaguePart(): string {
  if (!clubRows().length) return noGames();
  const f = leagueTab === 'HEROES' ? leagueFindings() : clubFindings();
  return `<div class="dh-panel">
    ${lead(f.find((x) => x.tone === 'good' && leagueTab === 'HEROES') ?? f.find((x) => x.tone === 'info') ?? f[0])}
    ${renderSubTabs({ groupId: 'dh-league', activeId: leagueTab, action: 'dh-league', ariaLabel: L('Bagian data liga', 'Parts of the league data'), tabs: [{ id: 'CLUBS', label: L('Klub', 'Clubs') }, { id: 'HEROES', label: L('Hero dan meta', 'Heroes and meta') }] })}
    <div class="dh-body ${leagueTab === 'HEROES' ? 'dh-body-meta' : ''}">${leagueTab === 'HEROES' ? heroes() : clubs()}</div></div>`;
}

/** A click that only changes what is on show. */
const show = (f: (v: string) => void) => (el: HTMLElement): void => {
  f(el.dataset.value ?? el.dataset.tabId ?? el.dataset.id ?? '');
  requestRender();
};
const turn = <K extends string>(cur: { key: K; up: boolean }, key: K): { key: K; up: boolean } => (cur.key === key ? { key, up: !cur.up } : { key, up: LOW_IS_GOOD.has(key) });

export function initHubPartBindings(): void {
  registerActions({
    'dh-team': show((v) => (teamTab = v as TeamTab)),
    'dh-league': show((v) => (leagueTab = v as LeagueTab)),
    'dh-chart': show((v) => (chart = v as Chart)),
    'dh-scope': show((v) => (scope = v as typeof scope)),
    'dh-lane': show((v) => (lane = v as typeof lane)),
    'dh-hlane': show((v) => (heroLane = v as typeof heroLane)),
    'dh-csort': show((v) => (clubSort = turn(clubSort, v as ClubMetric))),
    'dh-hsort': show((v) => (heroSort = turn(heroSort, v as HeroSort))),
    'dh-player': (el) => {
      picked = el.dataset.id ?? '';
      requestRender();
      if (window.innerWidth < 1000) document.querySelector('.dh-panel')?.scrollIntoView({ block: 'start' });
    }
  });
}
