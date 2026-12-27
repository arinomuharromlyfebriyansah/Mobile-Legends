import type { PlanCategory, Player, Team } from '../types';
import { L, t } from '../core/i18n';
import { autoSaveCareer } from '../core/persistence';
import { requestRender, STATE } from '../core/state';
import { getHeroById } from '../data/heroes';
import { ROLES } from '../data/rosters';
import { optLabel } from '../data/tactics';
import { fmtDay } from '../engine/calendar';
import { clubRecord, heroesOf, meetings, sideOf, wonBy, type ClubRecord } from '../engine/gameLog';
import { counterOption } from '../engine/gameplanAdvice';
import { banTips, laneLeads, oppInsights } from '../engine/oppInsights';
import { opponentReport, type Sure } from '../engine/oppReport';
import { fixturesAhead, knownSignatures, priorityKey, REPORT_DAYS, reportFixtures, setPriority, stageName, videoWork, workDone, type OppFixture } from '../engine/oppScout';
import { getMatchStarters } from '../engine/playerPerformance';
import { getSortedStandings } from '../engine/season';
import { kdaOf } from '../engine/seasonStats';
import { staffOf } from '../engine/staff';
import { renderAnalysisTab } from './analysisView';
import { clubEmblem } from './components/emblem';
import { heroImage } from './components/packImage';
import { formStrip, roleTag, statBar } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { analystRecord, sureText } from './staffNotesView';

/** Data Hub: everything about the opponents of the next two weeks, and the analysis of our own team. */

type Part = 'NEXT' | 'TEAM';
type Section = 'SUMMARY' | 'LINEUP' | 'DRAFT' | 'PLAN' | 'MEETINGS';
let part: Part = 'NEXT';
let section: Section = 'SUMMARY';
let chosen = '';

const club = (name: string): string => name.replace(/ \(S\d+\)$/, '');
const heroName = (id: string): string => getHeroById(id)?.name ?? '–';
const hero = (id: string): string => `<span class="dh-hero">${heroImage(heroName(id), 22)}<span>${heroName(id)}</span></span>`;
const share = (v: number): string => `${Math.round(v * 100)}%`;
const PHASE: Record<string, [string, string]> = { early: ['Fase awal', 'Early'], mid: ['Fase tengah', 'Mid'], late: ['Fase akhir', 'Late'], lord: ['Lord', 'Lord'] };
const away = (x: OppFixture): string => (x.daysAway === 0 ? L('hari ini', 'today') : x.daysAway === 1 ? L('besok', 'tomorrow') : L(`${x.daysAway} hari lagi`, `in ${x.daysAway} days`));
const sureTone = (s: Sure): string => (s === 'HIGH' ? 'txt-win' : s === 'FAIR' ? 'txt-sec' : 'txt-warn');

export function openDataHub(oppId?: string, at: Section = 'SUMMARY'): void {
  part = 'NEXT';
  section = at;
  chosen = fixturesAhead().find((x) => x.opp.id === oppId)?.key ?? '';
  STATE.hubTab = 'ANALYSIS';
  requestRender();
}

// ===== The list of opponents =====

const STAGES = ['EARLY', 'FULL', 'FINAL'] as const;

function fixtureRow(x: OppFixture, active: boolean, first: boolean): string {
  const at = x.stage ? STAGES.indexOf(x.stage) + 1 : 0;
  const starts = x.day - REPORT_DAYS.EARLY;
  return `
    <li>
      <button type="button" class="dh-opp ${active ? 'active' : ''}" data-action="dh-pick" data-key="${x.key}" aria-pressed="${active}">
        ${clubEmblem(x.opp.id, 30)}
        <span class="dh-opp-id"><b>${club(x.opp.name)}</b><small><span class="num">${fmtDay(x.day)}</span>${x.stage ? `, ${away(x)}` : ''}</small></span>
        <span class="dh-opp-st">
          <span class="dh-steps" aria-hidden="true">${STAGES.map((_, i) => `<i class="${i < at ? 'on' : ''}"></i>`).join('')}</span>
          <small>${x.stage ? stageName(x.stage) : L(`Mulai ${fmtDay(starts)}`, `From ${fmtDay(starts)}`)}</small>
        </span>
        ${first ? `<span class="dh-first">${icon('star', 12)} ${L('Didahulukan analis', 'The analyst does this one first')}</span>` : ''}
      </button>
    </li>`;
}

function analystCard(): string {
  const who = staffOf('ANALYST')[0];
  if (!who)
    return `
      <div class="dh-analyst">
        <p><b>${L('Belum ada analis', 'No analyst')}</b></p>
        <p>${L('Data laga tetap terbaca, tetapi tidak ada yang memperkirakan rencana lawan.', 'The match data is still there, but nobody predicts what they will play.')}</p>
        <button type="button" class="btn-sm" data-action="sf-search" data-role="ANALYST">${L('Cari analis', 'Find an analyst')}</button>
      </div>`;
  return `
    <div class="dh-analyst">
      <p><b>${who.name}</b> <span class="txt-sec">${L('Analis', 'Analyst')}</span></p>
      <p>${analystRecord()}</p>
      <button type="button" class="btn-sm" data-action="nav-tab" data-tab="CALENDAR">${icon('calendar', 13)} ${L('Atur sesi bedah rekaman', 'Plan video sessions')}</button>
    </div>`;
}

// ===== The report =====

const empty = (title: string, text: string): string => `<div class="dh-empty"><b>${title}</b><p>${text}</p></div>`;
const block = (title: string, body: string, extra = '', cls = ''): string => `<section class="dh-block ${cls}"><header><h3>${title}</h3>${extra}</header>${body}</section>`;
const fact = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

const oldNote = (r: ClubRecord): string => (r.old ? `<p class="dh-note">${L('Sebagian data berasal dari musim lalu karena musim ini baru berjalan.', 'Part of this comes from last season, because this one is still young.')}</p>` : '');

function summary(opp: Team, rec: ClubRecord): string {
  const n = rec.games.length;
  const row = (g: { g: number; w: number }): string => (g.g ? `<span class="num">${L(`${g.w} menang dari ${g.g}`, `${g.w} won of ${g.g}`)}</span>` : '–');
  const style = rec.stances[0]?.id ?? opp.style;
  // The first one already stands above the tabs
  const all = oppInsights(opp, rec);
  return `
    <div class="dh-two">
      ${block(
        L('Temuan', 'Findings'),
        `<ul class="dh-finds">${(all.length > 1 ? all.slice(1, 7) : all)
          .map((x) => `<li class="dh-${x.tone}">${icon(x.tone === 'good' ? 'target' : x.tone === 'bad' ? 'alert' : 'info', 15)}<span>${x.text}</span></li>`)
          .join('')}</ul>${oldNote(rec)}`
      )}
      ${block(
        L('Angka mereka', 'Their numbers'),
        n
          ? `<dl class="dh-facts">
        ${fact(L('Gaya yang paling sering', 'Usual style'), t('styles')[style].name)}
        ${fact(L('Game tercatat', 'Games on record'), row({ g: n, w: rec.wins }))}
        ${fact(L('Lama rata-rata', 'Average length'), `<span class="num">${Math.round(rec.avgMins)} ${L('menit', 'min')}</span>`)}
        ${fact(L(`Di bawah ${rec.split} menit`, `Under ${rec.split} minutes`), row(rec.short))}
        ${fact(L(`${rec.split} menit ke atas`, `${rec.split} minutes or more`), row(rec.long))}
        ${fact('Turtle', `<span class="num">${share(rec.turtles)}</span>${statBar(rec.turtles * 100, 'info', 'Turtle')}`)}
        ${fact('Lord', `<span class="num">${share(rec.lords)}</span>${statBar(rec.lords * 100, 'info', 'Lord')}`)}
      </dl>`
          : `<p class="dh-note">${L('Pencatatan game berjalan sejak laga liga berikutnya. Angka mereka akan muncul di sini.', 'Games are recorded from the next league match on. Their numbers will appear here.')}</p>`
      )}
    </div>`;
}

function lineup(opp: Team, x: OppFixture): string {
  const leads = laneLeads(opp);
  const word = (v: number): string =>
    v >= 3 ? `<span class="txt-win">${L('Kita jauh lebih kuat', 'We are far ahead')}</span>` : v >= 1 ? `<span class="txt-win">${L('Kita lebih kuat', 'We are ahead')}</span>` : v > -1 ? `<span class="txt-sec">${L('Seimbang', 'Even')}</span>` : v > -3 ? `<span class="txt-loss">${L('Mereka lebih kuat', 'We are behind')}</span>` : `<span class="txt-loss">${L('Mereka jauh lebih kuat', 'We are far behind')}</span>`;
  const stats = STATE.seasonStats?.players ?? {};
  const rows = getMatchStarters(opp).map((p: Player | null, i) => {
    if (!p) return '';
    const s = stats[p.id];
    const sig = knownSignatures(p);
    const used = heroesOf(p.id).slice(0, 2);
    const form = (p.formHistory ?? []).slice(-5);
    return `
      <tr>
        <td>${roleTag(ROLES[i])}</td>
        <td><button type="button" class="link-btn" data-action="club-open-player" data-player-id="${p.id}">${p.baseName}</button></td>
        <td>${word(leads.find((l) => l.role === ROLES[i])?.lead ?? 0)}</td>
        <td class="dt-num">${s?.g ? (s.rating / s.g).toFixed(2) : '–'}</td>
        <td class="dt-num">${s?.g ? kdaOf(s).toFixed(1) : '–'}</td>
        <td class="dt-num">${form.length ? (form.reduce((a, v) => a + v, 0) / form.length).toFixed(1) : '–'}</td>
        <td>${used.length ? used.map((h) => `${hero(h.heroId)} <span class="txt-muted num">${h.g}</span>`).join(' ') : '–'}</td>
        <td>${sig.heroes.length ? sig.heroes.join(', ') : ''}${sig.hidden ? `<span class="txt-muted">${sig.heroes.length ? ', ' : ''}${L(`${sig.hidden} belum terbaca`, `${sig.hidden} unknown`)}</span>` : ''}${!sig.heroes.length && !sig.hidden ? '–' : ''}</td>
      </tr>`;
  });
  return block(
    x.stage === 'FINAL' ? L('Perkiraan susunan', 'Expected line-up') : L('Susunan terakhir', 'Latest line-up'),
    `<div class="dh-table"><table class="dt-table">
      <thead><tr><th>Lane</th><th>${L('Pemain', 'Player')}</th><th>${L('Dibanding pemain kita', 'Against our man')}</th><th class="dt-num">${L('Nilai musim', 'Season')}</th><th class="dt-num">KDA</th><th class="dt-num">${L('5 terakhir', 'Last 5')}</th><th>${L('Paling sering dipakai', 'Most used')}</th><th>${L('Hero andalan', 'Signature heroes')}</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>
      <p class="dh-note">${x.stage === 'FINAL' ? L('Perbandingan berasal dari perkiraan staf dan bisa meleset.', 'The comparison is an estimate by the staff and can be off.') : L(`Susunan yang akan turun baru dipastikan di laporan akhir, ${REPORT_DAYS.FINAL} hari sebelum laga. Perbandingan berasal dari perkiraan staf.`, `The final report, ${REPORT_DAYS.FINAL} days before the match, confirms who plays. The comparison is an estimate by the staff.`)}</p>`
  );
}

function heroList(list: { heroId: string; g: number; w?: number }[], of: number): string {
  if (!list.length) return `<p class="dh-note">${L('Belum ada catatan.', 'Nothing on record yet.')}</p>`;
  return `<ol class="dh-heroes">${list
    .slice(0, 7)
    .map((x) => `<li>${hero(x.heroId)}${statBar((x.g / Math.max(1, of)) * 100, 'info', heroName(x.heroId))}<span class="num">${x.w === undefined ? L(`${x.g}x`, `${x.g}x`) : `${x.w}/${x.g}`}</span></li>`)
    .join('')}</ol>`;
}

function draft(opp: Team, rec: ClubRecord, x: OppFixture): string {
  const n = rec.games.length;
  const full = x.stage === 'FULL' || x.stage === 'FINAL';
  const tips = full ? banTips(opp, rec) : [];
  return `
    ${block(
      L('Saran ban', 'Suggested bans'),
      full
        ? tips.length
          ? `<ul class="dh-bans">${tips
              .map((b) => `<li>${heroImage(b.name, 34)}<span><b>${b.name}</b><small>${[b.owner ? L(`Andalan ${b.owner}`, `${b.owner}'s favourite`) : b.role, b.g ? L(`menang ${b.w} dari ${b.g}`, `won ${b.w} of ${b.g}`) : '', b.tier ? `Tier ${b.tier}` : ''].filter(Boolean).join(', ')}</small></span></li>`)
              .join('')}</ul>`
          : `<p class="dh-note">${L('Belum ada hero yang menonjol dari laga mereka.', 'No hero stands out in their games yet.')}</p>`
        : `<p class="dh-note">${L(`Analis menyusun saran ban di laporan lengkap, ${fmtDay(x.day - REPORT_DAYS.FULL)}.`, `The analyst suggests bans in the full report, ${fmtDay(x.day - REPORT_DAYS.FULL)}.`)}</p>`
    )}
    <div class="dh-three">
      ${block(L('Paling sering dipakai', 'Most used heroes'), heroList(rec.picks, n), `<small>${L('menang / dipakai', 'won / played')}</small>`)}
      ${block(L('Yang mereka ban', 'What they ban'), heroList(rec.bans, n))}
      ${block(L('Yang diban lawan mereka', 'What others ban against them'), heroList(rec.banned, n))}
    </div>
    ${oldNote(rec)}`;
}

function plan(opp: Team, rec: ClubRecord, x: OppFixture): string {
  const r = opponentReport(opp);
  const cats: PlanCategory[] = ['early', 'mid', 'late', 'lord'];
  const name = (c: PlanCategory, id: string): string => stripEmoji(optLabel(c, id));
  const rows = cats.map((c) => {
    const g = r?.guesses.find((y) => y.cat === c);
    const h = x.stage === 'EARLY' ? undefined : rec.habits.find((y) => y.cat === c);
    const to = g && c !== 'lord' ? counterOption(c as 'early', g.id) : null;
    const set = to && STATE.plan[c] === to;
    return `
      <tr>
        <th scope="row">${L(...PHASE[c])}</th>
        <td>${g ? `<b>${name(c, g.id)}</b> <span class="${sureTone(g.sure)}">${sureText(g.sure)}</span>` : `<span class="txt-muted">${L('Belum terbaca', 'Not read yet')}</span>`}</td>
        <td>${h ? `${name(c, h.id)} <span class="txt-muted num">${h.g}/${h.of}</span>` : '<span class="txt-muted">–</span>'}</td>
        <td>${name(c, STATE.plan[c])}</td>
        <td>${!to ? '<span class="txt-muted">–</span>' : set ? `<span class="txt-win">${icon('check', 13)} ${name(c, to)}</span>` : `<b>${name(c, to)}</b>`}</td>
      </tr>`;
  });
  const ready = r ? r.guesses.every((g) => g.cat === 'lord' || !counterOption(g.cat as 'early', g.id) || counterOption(g.cat as 'early', g.id) === STATE.plan[g.cat]) : true;
  const pressed = Boolean(r?.key && STATE.oppTarget === r.key.role);
  return `
    ${block(
      L('Rencana main', 'Game plan'),
      `<div class="dh-table"><table class="dt-table dh-plan">
        <thead><tr><td></td><th>${r?.analyst ? L(`Perkiraan ${r.analyst}`, `${r.analyst} expects`) : L('Perkiraan', 'Expected')}</th><th>${L('Kebiasaan mereka', 'Their habit')}</th><th>${L('Rencana kita', 'Our plan')}</th><th>${L('Jawaban terbaik', 'Best answer')}</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table></div>
      ${
        r
          ? `<div class="sf-row">
        <button type="button" class="btn-primary" data-action="sn-plan" data-opp="${opp.id}" ${ready ? 'disabled' : ''}>${ready ? `${icon('check', 13)}${L('Rencana sudah sesuai', 'Plan is set')}` : L('Pakai jawaban terbaik', 'Use the best answers')}</button>
        ${r.key ? `<button type="button" class="btn-sm" data-action="sn-press" data-lane="${r.key.role}" aria-pressed="${pressed}" ${pressed ? 'disabled' : ''}>${pressed ? icon('check', 13) : ''}${L(`Tekan ${r.key.name}`, `Press ${r.key.name}`)}</button><span class="txt-sec">${L(`${r.key.name} dianggap pemain kunci mereka.`, `${r.key.name} is seen as their key man.`)}</span>` : ''}
      </div>`
          : ''
      }
      <p class="dh-note">${
        !r
          ? L('Tanpa analis, rencana mereka baru terbaca setelah beberapa sesi bedah rekaman.', 'Without an analyst their plan only shows after several video sessions.')
          : x.stage === 'EARLY'
            ? L(`Ini baru dugaan pertama. Kebiasaan mereka dan perkiraan yang lebih tepat datang di laporan lengkap, ${fmtDay(x.day - REPORT_DAYS.FULL)}.`, `This is only a first hunch. Their habits and better reads come with the full report, ${fmtDay(x.day - REPORT_DAYS.FULL)}.`)
            : L('Perkiraan bisa meleset, dan pelatih lawan bisa mengubah rencana di antara game.', 'Reads can be wrong, and their coach may change the plan between games.')
      }</p>`
    )}`;
}

function past(opp: Team, rec: ClubRecord): string {
  const h = STATE.clubH2H?.[opp.id];
  const ours = meetings(opp.id);
  const theirs = [...rec.games].reverse().slice(0, 8);
  const short = (id: string): string => STATE.teams.find((x) => x.id === id)?.short ?? id;
  const line = (g: (typeof ours)[number], me: string, foe: string): string => {
    const s = sideOf(g, me);
    const won = wonBy(g, me);
    return `<li><span class="tag ${won ? 'green' : 'red'}">${won ? L('Menang', 'Won') : L('Kalah', 'Lost')}</span><b>${foe}</b><span class="num">${g.kills[s]}-${g.kills[1 - s]}</span><span class="txt-sec num">${g.mins}m</span><span class="dh-five">${g.picks[s].map(heroName).join(', ')}</span></li>`;
  };
  return `
    <div class="dh-two dh-even">
      ${block(
        L('Pertemuan dengan kita', 'Meetings with us'),
        ours.length ? `<ul class="dh-games">${ours.slice(0, 8).map((g) => line(g, 'USER', L(`Game ${g.g}`, `Game ${g.g}`))).join('')}</ul>` : `<p class="dh-note">${L('Belum ada pertemuan yang tercatat.', 'No meeting on record yet.')}</p>`,
        h && h.wins + h.losses ? `<small>${L(`Rekor laga <span class="num">${h.wins}-${h.losses}</span>`, `Series <span class="num">${h.wins}-${h.losses}</span>`)}</small>` : ''
      )}
      ${block(
        L(`Game terakhir ${opp.short}`, `Latest games of ${opp.short}`),
        theirs.length ? `<ul class="dh-games">${theirs.map((g) => line(g, opp.id, short(g.teams[1 - sideOf(g, opp.id)]))).join('')}</ul>${oldNote(rec)}` : `<p class="dh-note">${L('Belum ada game yang tercatat.', 'No games on record yet.')}</p>`
      )}
    </div>`;
}

function report(x: OppFixture): string {
  const opp = x.opp;
  const rank = getSortedStandings().findIndex((y) => y.id === opp.id) + 1;
  const first = priorityKey() === x.key;
  const several = reportFixtures().length > 1 && staffOf('ANALYST').length > 0;
  const head = `
    <header class="dh-head">
      ${clubEmblem(opp.id, 44)}
      <div class="dh-title">
        <h2><button type="button" class="link-btn" data-action="dash-open-club" data-club="${opp.id}">${club(opp.name)}</button></h2>
        <p>${x.label}, <span class="num">${fmtDay(x.day, true)}</span>${rank && opp.wins + opp.losses ? `. ${L(`Posisi ${rank}`, `Rank ${rank}`)}, <span class="num">${opp.wins}-${opp.losses}</span>` : ''}</p>
      </div>
      <div class="dh-form">${formStrip(((STATE.clubForm?.[opp.id] ?? []) as ('W' | 'L')[]).slice(-5))}</div>
      ${
        x.stage
          ? `<dl class="dh-work">
        ${fact(L('Laporan', 'Report'), stageName(x.stage))}
        ${staffOf('ANALYST').length ? fact(L('Pekerjaan analis', 'Analyst work'), `<span class="num">${share(workDone(x.key))}</span>`) : ''}
        ${fact(L('Bedah rekaman', 'Video work'), `<span class="num">${videoWork(x.key)}%</span>`)}
      </dl>`
          : ''
      }
      ${several && x.stage && !first ? `<button type="button" class="btn-sm" data-action="dh-first" data-key="${x.key}">${icon('star', 13)} ${L('Dahulukan lawan ini', 'Put this one first')}</button>` : ''}
    </header>`;
  if (!x.stage)
    return `${head}${empty(L(`Laporan awal datang ${fmtDay(x.day - REPORT_DAYS.EARLY)}`, `The early report comes on ${fmtDay(x.day - REPORT_DAYS.EARLY)}`), L('Analis mulai mempelajari lawan dua pekan sebelum laga. Laporan lengkap menyusul sepekan sebelumnya, dan laporan akhir dua hari sebelumnya.', 'The analyst starts two weeks before a match. The full report follows a week before it, the final one two days before.'))}`;
  const rec = clubRecord(opp.id);
  const top = oppInsights(opp, rec)[0];
  const tabs: [Section, string][] = [
    ['SUMMARY', L('Ringkasan', 'Summary')],
    ['LINEUP', L('Susunan pemain', 'Line-up')],
    ['DRAFT', 'Draft'],
    ['PLAN', L('Rencana main', 'Game plan')],
    ['MEETINGS', L('Pertemuan & hasil', 'Meetings & results')]
  ];
  const body = section === 'LINEUP' ? lineup(opp, x) : section === 'DRAFT' ? draft(opp, rec, x) : section === 'PLAN' ? plan(opp, rec, x) : section === 'MEETINGS' ? past(opp, rec) : summary(opp, rec);
  return `
    ${head}
    ${top ? `<p class="dh-lead dh-${top.tone}">${top.text}</p>` : ''}
    ${renderSubTabs({ groupId: 'dh', activeId: section, action: 'dh-section', ariaLabel: L('Bagian laporan', 'Parts of the report'), tabs: tabs.map(([id, label]) => ({ id, label })) })}
    <div class="dh-body">${body}</div>`;
}

function nextOpponents(): string {
  const all = fixturesAhead();
  if (!all.length) return `<div class="dh-panel">${empty(L('Tidak ada lawan yang dijadwalkan', 'No opponent scheduled'), L('Begitu jadwal berikutnya diketahui, analis mulai bekerja dan laporannya muncul di sini.', 'As soon as the next fixture is known the analyst starts, and his report appears here.'))}</div>`;
  const soon = all.filter((x) => x.stage);
  const later = all.filter((x) => !x.stage).slice(0, 3);
  const list = [...soon, ...later];
  const cur = list.find((x) => x.key === chosen) ?? list[0];
  const first = soon.length > 1 && staffOf('ANALYST').length ? priorityKey() : null;
  return `
    <div class="dh-cols">
      <aside class="dh-side" aria-label="${L('Lawan mendatang', 'Coming opponents')}">
        <h2>${L('Dua pekan ke depan', 'The next two weeks')}</h2>
        ${soon.length ? `<ul>${soon.map((x) => fixtureRow(x, x === cur, x.key === first)).join('')}</ul>` : `<p class="dh-note">${L('Tidak ada laga dalam dua pekan ini.', 'No match in the next two weeks.')}</p>`}
        ${later.length ? `<h2>${L('Sesudah itu', 'After that')}</h2><ul class="dh-later">${later.map((x) => fixtureRow(x, x === cur, false)).join('')}</ul>` : ''}
        ${analystCard()}
      </aside>
      <div class="dh-panel">${report(cur)}</div>
    </div>`;
}

export function renderDataHub(): string {
  if (STATE.config.gameType !== 'CAREER_S18') return renderAnalysisTab();
  return `
    <section class="page-panel dh ${part === 'NEXT' ? 'dh-fit' : ''}">
      <header class="dh-top">
        <h1 class="page-title">Data Hub</h1>
        ${renderSubTabs({ groupId: 'dh-part', activeId: part, action: 'dh-part', ariaLabel: L('Bagian Data Hub', 'Parts of the Data Hub'), tabs: [{ id: 'NEXT', label: L('Lawan berikutnya', 'Next opponents'), count: reportFixtures().length }, { id: 'TEAM', label: L('Tim kita', 'Our team') }] })}
      </header>
      ${part === 'TEAM' ? renderAnalysisTab() : nextOpponents()}
    </section>`;
}

export function initDataHubBindings(): void {
  registerActions({
    'dh-open': (el) => openDataHub(el.dataset.opp, (el.dataset.section as Section) || 'SUMMARY'),
    'dh-part': (el) => {
      part = el.dataset.tabId as Part;
      requestRender();
    },
    'dh-section': (el) => {
      section = el.dataset.tabId as Section;
      requestRender();
    },
    'dh-pick': (el) => {
      chosen = el.dataset.key ?? '';
      requestRender();
      if (window.innerWidth < 1000) document.querySelector('.dh-panel')?.scrollIntoView({ block: 'start' });
    },
    'dh-first': (el) => {
      setPriority(el.dataset.key ?? '');
      void autoSaveCareer();
      requestRender();
    }
  });
}
