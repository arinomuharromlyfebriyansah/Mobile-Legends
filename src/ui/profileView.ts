import type { AttrKey, GamePhase, Player } from '../types';
import { aboutPlayer, alsoKnownAs, traitText } from '../engine/playerAbout';
import { futureLevel, hasFutureTopic, isCalmed, levelLabel, promisedWageJt, promiseOf } from '../engine/playerFuture';
import { squadCount } from '../engine/lineup';
import { getS18ClubProfile, NEUTRAL_CLUB_COLOR } from '../data/clubs';
import { L } from '../core/i18n';
import { STATE } from '../core/state';
import { PERSONALITY_INFO } from '../data/chatLines';
import { ROLES } from '../data/rosters';
import { INDIV_FOCUSES } from '../data/tactics';
import { DURABILITY, durabilityLevel } from '../engine/fitness';
import { mustSettle, settlingLoss, settlingPlan } from '../engine/settling';
import { ATTR_EFFECT, BODY_TEXT, FOCUS_EFFECT, TRAIT_NOTES } from '../data/text/profile';
import { calcMarketValueJt, fmtJt, renewalAskJt } from '../engine/financeEngine';
import { ATTR_META, calcRoleOvr, natFlag, ROLE_WEIGHTS } from '../engine/ovr';
import { ensurePersonality, getRapport } from '../engine/playerChat';
import { instructionDesc, instructionName } from '../engine/playerInstructions';
import { duelProfile, formSd, phaseShape } from '../engine/playerPerformance';
import {
  assess,
  draftUse,
  gamesBeforeBurnout,
  growthReport,
  instructionUse,
  knownAttrs,
  laneComparison,
  pressureUse,
  strengthToday,
  type Finding,
  type GrowthFactor,
  type StrengthToday
} from '../engine/playerReport';
import { fmtScoutRange, freeScoutSlots, getScoutAssignments, isOwnPlayer, looksLikeWonderkid, scoutView, visibleTrait, worthScouting, type ScoutView } from '../engine/scouting';
import { starButton } from './scoutingView';
import { betweenSeasons, registrationOpen } from '../engine/seasonFlow';
import { playerSeasons } from '../engine/seasonStats';
import { initPlayerDyn, moraleBadge, offRolePenalty } from '../engine/team';
import { clubColor, clubDevice, clubEmblem } from './components/emblem';
import { setAccent } from './sidebar';
import { heroImage, playerPhoto } from './components/packImage';
import { ratingColorClass, ratingValue, roleTag, statBar } from './components/primitives';
import { renderRadarChart } from './components/radarChart';
import { scoutRangeValue } from './components/scoutDisplay';
import { contractLeft } from './contractView';
import { futureStatus, futureTag } from './futureView';
import { icon, stripEmoji } from './icons';
import { listedTag, squadRoleName } from './listingView';
import { profileDealActions } from './transferView';

/**
 * Player profile: who he is, what he does in a match, and what he means between matches.
 * All rules and numbers come from engine/playerReport.ts and the engine files behind it.
 */

interface Seen {
  p: Player;
  slot: number | null;
  own: boolean;
  view: ScoutView;
  /** Personality is known: ours, or scouted well enough. */
  persona: boolean;
}

const signed = (v: number, digits = 1): string => {
  const r = +v.toFixed(digits);
  return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(digits)}`;
};
const tone = (v: number): string => (v > 0.04 ? 'txt-win' : v < -0.04 ? 'txt-loss' : 'txt-muted');
/** One subject inside a zone. The note is a tooltip on a computer and a line of text on a phone. */
const section = (title: string, body: string, cls = '', note = ''): string => `
  <section class="pf-block ${cls}">
    <h3 class="pf-title">${title}${note ? `<span class="pf-info" role="img" title="${note}" aria-label="${note}">${icon('info', 14)}</span>` : ''}</h3>
    ${note ? `<p class="pf-note pf-help">${note}</p>` : ''}
    ${body}
  </section>`;
const column = (cls: string, blocks: string[]): string => `<div class="pf-col ${cls}">${blocks.join('')}</div>`;
const row = (label: string, value: string): string => `<div class="kv-row"><span class="kv-lbl">${label}</span><span class="kv-val">${value}</span></div>`;

// ===== HEADER =====

function stepButtons(slot: number | null): string {
  if (slot === null) return '';
  const filled = STATE.roster.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (filled.length < 2) return '';
  const at = filled.indexOf(slot);
  const btn = (dir: 'prev' | 'next'): string => {
    const to = filled[(at + (dir === 'next' ? 1 : -1) + filled.length) % filled.length];
    const name = STATE.roster[to]!.baseName;
    return `<button type="button" class="btn-icon" data-action="profile-step" data-dir="${dir}" data-slot="${to}" title="${name}" aria-label="${dir === 'next' ? L('Pemain berikutnya', 'Next player') : L('Pemain sebelumnya', 'Previous player')}: ${name}">${icon(dir === 'next' ? 'chevronRight' : 'chevronLeft', 16)}</button>`;
  };
  return btn('prev') + btn('next');
}

/** Who he is and what he costs, in one line of facts under his name. */
function facts(s: Seen): string {
  const { p, slot, own, view } = s;
  const c = p.contract;
  const mine = slot !== null;
  const promised = mine ? promisedWageJt(p) : null;
  const money = (jt: number): string => `<span class="num">${fmtJt(jt)}</span>`;
  const list: [string, string, string?][] = [
    ['Role', p.role],
    [L('Usia', 'Age'), `${p.age ?? 20} ${L('tahun', 'years')}`],
    [L('Tim', 'Team'), p.orgName ?? '–']
  ];
  if (c?.squadRole || mine) list.push([L('Peran skuad', 'Squad role'), c?.isLoan ? L('Pinjaman', 'On loan') : squadRoleName(c?.squadRole, slot ?? 9)]);
  list.push([L('Gaji', 'Wage'), `${money(c ? c.wageMonthlyIDR / 1_000_000 : (p.salary ?? 50))}<small>/${L('bulan', 'month')}</small>`]);
  list.push([L('Sisa kontrak', 'Contract left'), c ? contractLeft(c.seasonsLeft) : `S${p.contractEnd ?? 19}`]);
  if (mine && c && !c.isLoan) {
    list.push(
      promised === null
        ? [L('Minta gaji', 'Asks for'), `${money(renewalAskJt(p))}<small>/${L('bulan', 'month')}</small>`, L('Perkiraan gaji yang dia minta saat kontraknya diperpanjang', 'What he is likely to ask for in a new contract')]
        : [L('Kamu janjikan', 'You promised'), `<span class="txt-warn">min. ${money(promised)}</span>`, L('Kontrak baru yang kamu janjikan kepadanya', 'The new contract you promised him')]
    );
  }
  if (c) list.push([L('Klausul pelepasan', 'Release clause'), money(c.releaseClauseIDR / 1_000_000)]);
  list.push([L('Nilai pasar', 'Market value'), `${own || view.known ? '' : '± '}${money(calcMarketValueJt(p))}`]);
  if (mine && p.transferListed && p.askJt) list.push([L('Harga jual', 'Asking price'), money(p.askJt)]);
  if (mine && STATE.config.gameType === 'CAREER_S18' && !c?.isLoan) list.push([L('Bertahan', 'Staying'), futureTag(p) || (isCalmed(p) ? L('Yakin', 'Convinced') : levelLabel(futureLevel(p))), L('Keinginannya untuk tetap di klub', 'How much he wants to stay')]);
  if (!own && !view.known) list.push([L('Pengetahuan scout', 'Scout knowledge'), `<span class="num">${view.knowledge}%</span>`, L('Makin tinggi, makin sempit kisaran angkanya. Kepribadian terlihat mulai 60%.', 'The higher, the narrower the ranges. Personality shows from 60%.')]);
  return `<dl class="pf-facts">${list.map(([k, v, tip]) => `<div ${tip ? `title="${tip}"` : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

function header(s: Seen, acts: string): string {
  const { p, slot, own, view } = s;
  const ovr = own ? calcRoleOvr(p.attrs!, p.role) : view.ovr.est;
  const cmp = laneComparison(p);
  const club = p.clubId ?? p.orgId;
  const score = (label: string, value: string, cls = ''): string => `<div class="pf-score ${cls}"><b class="num">${value}</b><span>${label}</span></div>`;
  const flags = [
    looksLikeWonderkid(p) ? 'Wonderkid' : '',
    p.settling && own ? L('Adaptasi', 'Settling in') : '',
    (p.burnoutDays ?? 0) > 0 && own ? 'Burnout' : '',
    p.transferListed ? L('Dijual', 'For sale') : ''
  ].filter(Boolean);
  const nature = s.persona ? L(PERSONALITY_INFO[ensurePersonality(p)].id, PERSONALITY_INFO[ensurePersonality(p)].en) : '';
  return `
    <header class="pf-head">
      <div class="pf-band">
        ${clubDevice(club)}
        <span class="pf-portrait">${playerPhoto(p.baseName, 76) || clubEmblem(club, 60)}</span>
        <div class="pf-names">
          <h2 class="pf-name">${p.baseName}</h2>
          <p class="pf-sub">${natFlag(p.nationality)}<span>${stripEmoji(own ? traitText(p) : visibleTrait(p))}</span>${nature ? `<span>${nature}</span>` : ''}${flags.map((f) => `<span class="pf-flag">${f}</span>`).join('')}</p>
        </div>
        <div class="pf-scores">
          ${score('OVR', own ? `${Math.round(ovr)}` : fmtScoutRange(view.ovr), own || view.known ? '' : 'pf-guess')}
          ${score(L('Potensi', 'Potential'), own ? `${Math.round(p.potential ?? ovr)}` : fmtScoutRange(view.pa), own || view.known ? '' : 'pf-guess')}
          ${cmp?.rank ? score(own ? L(`dari ${cmp.of} ${p.role} MPL ID`, `of ${cmp.of} MPL ID ${p.role}`) : L(`perkiraan, dari ${cmp.of} ${p.role}`, `estimate, of ${cmp.of} ${p.role}`), `#${cmp.rank}`) : ''}
        </div>
        <div class="pf-side">
          <div class="pf-tools">
            ${stepButtons(slot)}
            <button type="button" class="btn-icon" data-action="drawer-close" aria-label="${L('Tutup profil', 'Close profile')}">${icon('x', 16)}</button>
          </div>
          ${acts}
        </div>
      </div>
      ${facts(s)}
    </header>`;
}

// ===== SUMMARY =====

function attributeRows(s: Seen, avg: Record<AttrKey, number> | null): string {
  const attrs = knownAttrs(s.p);
  const weights = ROLE_WEIGHTS[s.p.role];
  // The three that count most for his lane, as "key attributes" are marked in a football manager
  const key = new Set([...ATTR_META].sort((a, b) => weights[b.key] - weights[a.key]).slice(0, 3).map((m) => m.key));
  return `
    <ul class="pf-attrs">
      ${ATTR_META.map((m) => {
        const v = Math.round(attrs[m.key]);
        const d = avg ? v - Math.round(avg[m.key]) : 0;
        return `
          <li title="${L(...ATTR_EFFECT[m.key])}">
            <span class="pf-attr-name">${L(m.idName, m.enName)}${key.has(m.key) ? `<span class="pf-key" title="${L(`Termasuk tiga atribut terpenting untuk ${s.p.role}`, `One of the three that matter most for a ${s.p.role}`)}">${L('kunci', 'key')}</span>` : ''}</span>
            <span class="pf-attr-val">${s.own ? ratingValue(v) : scoutRangeValue(s.view.attrs[m.key], s.view.knowledge)}</span>
            <span class="pf-attr-diff num ${tone(d)}">${avg ? signed(d, 0) : ''}</span>
            <span class="pf-attr-text">${L(...ATTR_EFFECT[m.key])}</span>
          </li>`;
      }).join('')}
    </ul>`;
}

function findings(list: Finding[], good: boolean): string {
  return list.map((f) => `<li class="${good ? 'pf-good' : 'pf-bad'}">${icon(good ? 'check' : 'alert', 14)}<span>${f.text}</span></li>`).join('');
}

/** Last five ratings around 6.5, the level of an ordinary game. */
function formChart(p: Player): string {
  const f = (p.formHistory ?? []).slice(-5);
  const h = (v: number): number => Math.max(6, Math.min(64, ((v - 4) / 6) * 64));
  return `
    <svg class="pf-form" viewBox="0 0 250 92" role="img" aria-label="${L('Rating lima game terakhir', 'Ratings of the last five games')}: ${f.map((v) => v.toFixed(1)).join(', ')}">
      ${f
        .map((v, i) => {
          const x = i * 50 + 5;
          const cls = v >= 7.5 ? 'pf-bar-good' : v < 6.2 ? 'pf-bar-bad' : 'pf-bar-mid';
          return `<rect x="${x}" y="${(88 - h(v)).toFixed(1)}" width="40" height="${h(v).toFixed(1)}" rx="2" class="${cls}" /><text x="${x + 20}" y="${(82 - h(v)).toFixed(1)}" text-anchor="middle" class="pf-svg-num">${v.toFixed(1)}</text>`;
        })
        .join('')}
    </svg>`;
}

function seasonBlock(p: Player): string {
  const r = p.seasonRatings ?? [];
  if (!r.length) return `<p class="pf-note">${L('Belum bermain musim ini.', 'Has not played this season.')}</p>`;
  const avg = r.reduce((a, b) => a + b, 0) / r.length;
  const cell = (label: string, v: string): string => `<div><b class="num">${v}</b><span>${label}</span></div>`;
  return `
    <div class="pf-season">
      ${formChart(p)}
      <div class="pf-season-nums">${cell('Game', `${Math.max(p.gamesPlayed ?? 0, r.length)}`)}${cell(L('Rata-rata', 'Average'), avg.toFixed(2))}${cell(L('Tertinggi', 'Best'), Math.max(...r).toFixed(1))}</div>
    </div>`;
}

/** What he can do: his shape against the lane, and what the staff make of it. */
function skillColumn(s: Seen): string {
  const cmp = laneComparison(s.p);
  const verdict = assess(s.p, s.slot, !s.persona);
  const list = findings(verdict.good, true) + findings(verdict.bad, false);
  return column('pf-c-skill', [
    section(
      L('Atribut', 'Attributes'),
      `<div class="pf-skill">
        <div class="pf-radar">
          ${renderRadarChart(knownAttrs(s.p), 200, cmp?.avg, false)}
          ${cmp ? `<p class="pf-legend"><span class="pf-line-avg">${L(`Rata-rata ${s.p.role} MPL ID`, `Average MPL ID ${s.p.role}`)}</span></p>` : ''}
        </div>
        ${attributeRows(s, cmp?.avg ?? null)}
      </div>`,
      '',
      cmp ? L(`Angka kecil adalah selisih dengan rata-rata ${s.p.role} di MPL ID. Tiga atribut kunci paling menentukan OVR-nya.`, `Small numbers compare him with the average ${s.p.role} in MPL ID. The three key attributes weigh most in his OVR.`) : ''
    ),
    section(s.own ? L('Kata asisten', 'The assistant says') : L('Kata scout', 'The scout says'), list ? `<ul class="pf-find">${list}</ul>` : `<p class="pf-note">${L('Belum ada yang menonjol.', 'Nothing stands out yet.')}</p>`)
  ]);
}

// ===== IN MATCHES =====

const PART_NAMES: Record<StrengthToday['parts'][number]['id'], [string, string]> = {
  BASE: ['OVR', 'OVR'],
  TRAINING: ['Hasil latihan', 'Training gains'],
  STAMINA: ['Stamina', 'Stamina'],
  MORALE: ['Morale', 'Morale'],
  SHARPNESS: ['Ketajaman', 'Sharpness'],
  SETTLING: ['Adaptasi', 'Settling in'],
  BURNOUT: ['Burnout', 'Burnout'],
  OFF_ROLE: ['Di luar posisinya', 'Out of position'],
  COACH: ['Keahlian pelatih', "Coach's speciality"]
};

function strengthTable(s: Seen): string {
  const { p, slot } = s;
  const st = strengthToday(p, slot);
  const now: Partial<Record<string, string>> = {
    STAMINA: `${p.stamina ?? 92}%`,
    MORALE: moraleBadge(p.morale ?? 74).txt,
    SHARPNESS: `${p.sharpness ?? 62}%`,
    BURNOUT: L(`${p.burnoutDays} hari lagi`, `${p.burnoutDays} days left`),
    SETTLING: p.settling ? L(`sekitar ${p.settling.left} hari`, `about ${p.settling.left} days`) : '',
    OFF_ROLE: slot !== null ? ROLES[slot] : ''
  };
  const shown = st.parts.filter((x) => x.id === 'BASE' || x.id === 'STAMINA' || x.id === 'MORALE' || x.id === 'SHARPNESS' || Math.abs(x.value) >= 0.05);
  return `
    <div class="pf-ladder">
      ${shown
        .map((x) =>
          x.id === 'BASE'
            ? `<div class="pf-step"><span>${L(...PART_NAMES.BASE)}</span><span></span><span class="num pf-step-val">${x.value.toFixed(1)}</span></div>`
            : `<div class="pf-step">
                <span>${L(...PART_NAMES[x.id])}</span>
                <span class="txt-sec num">${now[x.id] ?? ''}</span>
                <span class="num pf-step-val ${tone(x.value)}">${signed(x.value)}</span>
              </div>`
        )
        .join('')}
      <div class="pf-step pf-step-total"><span>${L('Dipakai saat bertanding', 'Used in the match')}</span><span class="pf-step-val">${ratingValue(st.total)}</span></div>
    </div>`;
}

const PHASES: [GamePhase, string, string][] = [
  ['early', 'Awal', 'Early'],
  ['mid', 'Tengah', 'Mid'],
  ['late', 'Akhir', 'Late']
];

function phaseChart(shape: Record<GamePhase, number>): string {
  const mid = 50;
  const h = (v: number): number => Math.min(26, Math.max(2, Math.abs(v) * 11));
  return `
    <svg class="pf-phase" viewBox="0 2 300 109" role="img" aria-label="${PHASES.map(([k, id, en]) => `${L(id, en)} ${signed(shape[k])}`).join(', ')}">
      <line x1="0" x2="300" y1="${mid}" y2="${mid}" class="pf-axis" />
      ${PHASES.map(([k, id, en], i) => {
        const v = shape[k];
        const x = i * 100 + 22;
        return `
          <rect x="${x}" y="${v >= 0 ? mid - h(v) : mid}" width="56" height="${h(v)}" rx="2" class="${v >= 0 ? 'pf-bar-good' : 'pf-bar-bad'}" />
          <text x="${x + 28}" y="${v >= 0 ? mid - h(v) - 6 : mid + h(v) + 15}" text-anchor="middle" class="pf-svg-num">${signed(v)}</text>
          <text x="${x + 28}" y="104" text-anchor="middle" class="pf-svg-lbl">${L(id, en)}</text>`;
      }).join('')}
    </svg>`;
}

function rangeChart(level: number, sd: number): string {
  const lo = Math.floor(level - 10);
  const x = (v: number): number => 10 + ((v - lo) / 21) * 280;
  const a = Math.round(level - sd);
  const b = Math.round(level + sd);
  return `
    <svg class="pf-range" viewBox="0 0 300 50" role="img" aria-label="${L(`Biasanya bermain setara ${a} sampai ${b}`, `Usually plays like ${a} to ${b}`)}">
      <line x1="10" x2="290" y1="18" y2="18" class="pf-axis" />
      <rect x="${x(level - sd).toFixed(1)}" y="11" width="${(x(level + sd) - x(level - sd)).toFixed(1)}" height="14" rx="3" class="pf-range-band" />
      <line x1="${x(level).toFixed(1)}" x2="${x(level).toFixed(1)}" y1="7" y2="29" class="pf-range-mid" />
      <text x="${x(level - sd).toFixed(1)}" y="45" text-anchor="middle" class="pf-svg-num">${a}</text>
      <text x="${x(level + sd).toFixed(1)}" y="45" text-anchor="middle" class="pf-svg-num">${b}</text>
    </svg>`;
}

/** Duels and nerves: four numbers that say when he gains and when he drops. */
function mateNote(s: Seen): string {
  const u = s.persona ? pressureUse(s.p, s.slot) : null;
  if (u?.leader) return ` ${L(`${u.leader} menenangkannya, sehingga penurunannya tinggal separuh.`, `${u.leader} steadies him, so he loses only half as much.`)}`;
  return s.persona && ensurePersonality(s.p) === 'LEADER' ? ` ${L('Selama dia bermain, penurunan rekan-rekannya tinggal separuh.', 'While he plays, his teammates lose only half as much.')}` : '';
}

function edgeRows(s: Seen): string {
  const duel = duelProfile(knownAttrs(s.p));
  const pct = (v: number): string => `${signed((v - 1) * 100, 0)}%`;
  const pts = (v: number): string => `<span class="num ${tone(v)}">${signed(v)}</span>`;
  const u = s.persona ? pressureUse(s.p, s.slot) : null;
  const unknown = `<span class="txt-muted">${L('Belum diketahui', 'Not known')}</span>`;
  return `
    <div class="kv-list">
      ${row(L('Peluang kill', 'Landing kills'), `<span class="num ${tone(duel.kill - 1)}">${pct(duel.kill)}</span>`)}
      ${row(L('Peluang tertangkap', 'Getting caught'), `<span class="num ${tone(1 - duel.death)}">${pct(duel.death)}</span>`)}
      ${row(L('Saat tim tertinggal', 'When behind'), u ? pts(u.behind) : unknown)}
      ${row(L('Playoff dan penentuan', 'Playoffs, deciders'), u ? pts(u.big) : unknown)}
    </div>`;
}

function matchColumns(s: Seen): string {
  const { p, slot, own } = s;
  const attrs = knownAttrs(p);
  const shape = phaseShape(attrs, p.role);
  const best = PHASES.reduce((a, b) => (shape[b[0]] > shape[a[0]] ? b : a));
  const draft = draftUse(p);
  const sd = formSd(attrs.consistency);
  const level = own && slot !== null ? strengthToday(p, slot).total : calcRoleOvr(attrs, p.role);
  const uses = instructionUse(p, slot);
  const steady = sd <= 2 ? L('Sangat stabil', 'Very steady') : sd <= 2.9 ? L('Cukup stabil', 'Fairly steady') : L('Naik turun', 'Up and down');
  const clutchWord = attrs.clutch >= 85 ? L('Tenang', 'Calm') : attrs.clutch >= 76 ? L('Biasa saja', 'Neutral') : L('Mudah goyah', 'Shaky');

  const left = [
    own ? section(L('Kekuatan hari ini', 'Strength today'), strengthTable(s), '', L('Yang menambah dan mengurangi kekuatannya di laga berikutnya.', 'What adds to and takes from his strength in the next match.')) : '',
    section(L('Fase terkuat', 'Strongest phase'), phaseChart(shape), '', L(`Paling berpengaruh di ${best[1].toLowerCase()} game. Angkanya dibandingkan dengan OVR-nya sendiri.`, `Most influential in the ${best[2].toLowerCase()} game. Compared with his own OVR.`)),
    section(
        L('Kestabilan', 'Steadiness'),
        `${rangeChart(level, sd)}<div class="kv-list">${row(L('Antar game', 'Game to game'), steady)}${row(L('Game penentu', 'In deciders'), clutchWord)}</div>`,
        '',
        L('Dua dari tiga game, permainannya berada dalam rentang ini.', 'Two games out of three, his level falls in this range.')
      )
  ];
  const right = [
    section(
        L('Posisi', 'Positions'),
        `<ul class="pf-roles">${ROLES.map((r) => {
          const pen = offRolePenalty(p, r);
          return `<li class="${pen === 0 ? 'pf-role-main' : ''}" title="${r}: ${pen === 0 ? L('Posisi utama', 'Main position') : pen === 3 ? L('Posisi kedua', 'Second position') : L('Bukan posisinya', 'Not his position')}">${roleTag(r)}<span>${pen === 0 ? L('Posisi utama', 'Main position') : pen === 3 ? L('Posisi kedua', 'Second position') : L('Bukan posisinya', 'Not his position')}</span><span class="num ${pen === 0 ? 'txt-win' : pen === 3 ? 'txt-warn' : 'txt-loss'}">${pen === 0 ? L('Penuh', 'Full') : `−${pen}`}</span></li>`;
        }).join('')}</ul>`,
        '',
        L('Angka merah dikurangi dari kekuatannya bila dipasang di sana.', 'The number is taken off his strength when he plays there.')
      ),
    section(
        L('Instruksi', 'Instructions'),
        `<ul class="pf-uses">${uses
          .map(
            (u) => `
          <li title="${instructionDesc(u.def)}">
            <span class="pf-use-name">${instructionName(u.def)} ${u.active ? `<span class="pf-key">${L('dipakai', 'in use')}</span>` : ''}</span>
            <span class="${u.fit >= 1 ? 'txt-win' : u.fit <= -1 ? 'txt-loss' : 'txt-sec'}">${u.fit >= 1 ? L('Cocok', 'Suits him') : u.fit <= -1 ? L('Kurang cocok', 'Poor fit') : L('Cukup', 'Fair')}</span>
            <span class="pf-attr-text">${instructionDesc(u.def)}</span>
          </li>`
          )
          .join('')}</ul>`
      ),
    section(
      L('Hero andalan', 'Signature heroes'),
      `${
        draft.signatures.length
          ? `<ul class="pf-heroes">${draft.signatures.map((h) => `<li>${heroImage(h.name, 32)}<span>${h.name}</span>${h.meta ? `<span class="pf-meta ${h.meta === 'S' ? 'txt-win' : 'txt-muted'}" title="${L(`Tier ${h.meta} di patch ini`, `Tier ${h.meta} this patch`)}">${h.meta}</span>` : ''}</li>`).join('')}</ul>`
          : draft.unknown ? '' : `<p class="pf-note">${L('Belum punya hero andalan. Latihan hero pool bisa menambahnya.', 'No signature hero yet. Hero pool training can add one.')}</p>`
      }
      ${draft.unknown ? `<p class="pf-note">${L(`${draft.unknown} hero andalan belum terbaca. Pantau pemainnya, atau tunggu laporan lengkap tentang klubnya.`, `${draft.unknown} favourites are unknown. Scout him, or wait for the full report on his club.`)}</p>` : ''}
      <div class="kv-list">
        ${row(L('Nilai draft andalan / lain', 'Draft value, his / other'), `<span class="num"><span class="txt-win">${signed(draft.signaturePts)}</span> / <span class="${tone(draft.otherPts)}">${signed(draft.otherPts)}</span></span>`)}
      </div>`
    )
  ];
  // Without the strength table the left column has the room
  (own ? right : left).push(section(L('Duel dan tekanan', 'Duels and pressure'), edgeRows(s), '', L(`Duel dibandingkan ${p.role} dengan atribut 80. Tekanan bergantung pada kepribadiannya.`, `Duels against a ${p.role} rated 80. Pressure depends on his personality.`) + mateNote(s)));
  return column('pf-c-match', left) + column('', right);
}

// ===== BETWEEN MATCHES =====

function focusBlock(p: Player, slot: number): string {
  const active = p.indivFocus || 'NONE';
  return `
    <select class="form-input pf-focus" data-pf-focus="${slot}" aria-label="${L('Fokus latihan individu', 'Individual training focus')}">
      ${INDIV_FOCUSES.map((f) => `<option value="${f.id}" ${active === f.id ? 'selected' : ''}>${stripEmoji(L(f.idName, f.enName))}</option>`).join('')}
    </select>
    ${active === 'NONE' ? '' : `<p class="pf-note pf-focus-note">${L(...FOCUS_EFFECT[active])}</p>`}`;
}

function fitnessBlock(p: Player): string {
  const stam = p.stamina ?? 92;
  const n = gamesBeforeBurnout(p);
  return `
    <div class="pf-stam num"><span>Stamina</span>${statBar(stam, 'auto', `Stamina ${stam}%`)}<b>${stam}%</b></div>
    <div class="kv-list pf-under-bar">
      ${row(L('Ketahanan tubuh', 'Durability'), `<span class="${{ FRAGILE: 'txt-warn', NORMAL: '', TOUGH: 'txt-win' }[durabilityLevel(p)]}">${L(...BODY_TEXT[durabilityLevel(p)])}</span>`)}
      ${row(L('Batas burnout', 'Burnout limit'), `stamina <span class="num">${DURABILITY[durabilityLevel(p)].limit}%</span>`)}
      ${(p.burnoutDays ?? 0) > 0 ? row('Burnout', `<span class="txt-loss num">${L(`${p.burnoutDays} hari lagi`, `${p.burnoutDays} days left`)}</span>`) : row(L('Aman dimainkan', 'Safe to play'), n > 0 ? `<span class="num">${n}</span> ${L('game lagi', 'more games')}` : `<span class="txt-loss">${L('Istirahatkan dulu', 'Rest him first')}</span>`)}
    </div>`;
}

/** Ours: how far along he is. Others: how long he would need with us. */
function settlingBlock(p: Player, own: boolean): string {
  if (own) {
    const st = p.settling;
    if (!st) return '';
    const done = Math.round((1 - st.left / st.total) * 100);
    return section(
      L('Adaptasi', 'Settling in'),
      `${statBar(done, 'auto', `${L('Adaptasi', 'Settling in')} ${done}%`)}
      <div class="kv-list pf-under-bar">
        ${row(L('Sisa waktu', 'Time left'), L(`sekitar <span class="num">${st.left}</span> hari`, `about <span class="num">${st.left}</span> days`))}
        ${row(L('Kekuatan saat ini', 'Strength now'), `<span class="num txt-loss">${signed(-settlingLoss(p))}</span>`)}
      </div>
      <p class="pf-note pf-focus-note">${L('Bermain dan sesi kebersamaan tim mempercepatnya. Waktu tidak berjalan selama bursa transfer dan libur.', 'Games and team bonding speed it up. The clock stands still during the transfer window and the holidays.')}</p>`
    );
  }
  if (!mustSettle(p, STATE.config.franchiseId)) return '';
  const plan = settlingPlan(p, STATE.config.franchiseId);
  return section(
    L('Bila bergabung denganmu', 'If he joins you'),
    `<div class="kv-list">
      ${row(L('Lama adaptasi', 'Time to settle'), L(`sekitar <span class="num">${plan.days}</span> hari`, `about <span class="num">${plan.days}</span> days`))}
      ${row(L('Kekuatan di awal', 'Strength at first'), `<span class="num txt-loss">${signed(-plan.points)}</span>`)}
    </div>
    ${plan.countryman ? `<p class="pf-note pf-focus-note">${L(`${plan.countryman} berasal dari negara yang sama dan akan membantunya.`, `${plan.countryman} comes from the same country and will help him.`)}</p>` : plan.abroad ? `<p class="pf-note pf-focus-note">${L('Dia belum pernah bermain di Indonesia, jadi butuh waktu lebih lama.', 'He has never played in Indonesia, so it takes longer.')}</p>` : ''}`
  );
}

const tenth = (v: number | undefined, good: boolean): string => {
  const n = v ?? 6;
  const word = n >= 9 ? L('Sangat tinggi', 'Very high') : n >= 7 ? L('Tinggi', 'High') : n >= 5 ? L('Sedang', 'Medium') : L('Rendah', 'Low');
  return `<span class="${n >= 9 ? (good ? 'txt-win' : 'txt-warn') : ''}">${word}</span>`;
};

function clubColumn(s: Seen): string {
  const { p, slot, own } = s;
  const persona = ensurePersonality(p);
  const rapport = getRapport(p);
  const info = PERSONALITY_INFO[persona];
  const scoutFirst = `<p class="pf-note">${L('Belum diketahui. Pengetahuan scout perlu mencapai 60%.', 'Not known yet. Scout knowledge must reach 60%.')}</p>`;
  const personality = s.persona
    ? `<ul class="pf-find">${TRAIT_NOTES[persona].map((n) => `<li class="${n.good ? 'pf-good' : 'pf-bad'}">${icon(n.good ? 'check' : 'alert', 14)}<span>${L(n.id, n.en)}</span></li>`).join('')}</ul>
       <div class="kv-list">
         ${row(L('Ambisi', 'Ambition'), tenth(p.ambition, false))}
         ${row(L('Loyalitas', 'Loyalty'), tenth(p.loyalty, true))}
         ${own ? row(L('Hubungan', 'With you'), `<span class="${rapport >= 65 ? 'txt-win' : rapport < 40 ? 'txt-loss' : ''}">${rapport >= 80 ? L('Sangat dekat', 'Very close') : rapport >= 65 ? L('Baik', 'Good') : rapport >= 40 ? L('Biasa', 'Neutral') : L('Renggang', 'Strained')} <span class="num">(${Math.round(rapport)})</span></span>`) : ''}
       </div>`
    : scoutFirst;
  const nature = section(L('Kepribadian', 'Personality'), personality);
  const about = aboutPlayer(p);
  const names = alsoKnownAs(p);
  const life = about || names.length || (p.fullName && p.fullName !== p.baseName);
  const origin = life
    ? section(
        L('Latar belakang', 'Background'),
        `${about?.story ? `<p class="pf-story">${about.story}</p>` : ''}${about?.effect && s.persona ? `<p class="pf-story">${about.effect}</p>` : ''}
        <div class="kv-list">
          ${p.fullName && p.fullName !== p.baseName ? row(L('Nama lengkap', 'Full name'), p.fullName) : ''}
          ${names.length ? row(L('Juga dikenal sebagai', 'Also known as'), names.join(', ')) : ''}
          ${about ? row(L('Asal', 'From'), about.city) : ''}
          ${about?.team ? row(L('Tim terakhir', 'Last team'), about.team) : ''}
        </div>
        ${about ? `<p class="pf-story pf-under-bar">${about.habit}</p>` : ''}`
      )
    : '';
  const open = slot !== null && (futureLevel(p) !== 'CALM' || promiseOf(p.id) || hasFutureTopic(p));
  return column('pf-c-club', [
    open ? section(L('Masa depan', 'His future'), futureStatus(p)) : '',
    origin,
    nature,
    own && slot !== null ? section(L('Kebugaran', 'Fitness'), fitnessBlock(p)) + settlingBlock(p, true) + section(L('Fokus latihan', 'Training focus'), focusBlock(p, slot)) : '',
    !own && s.persona && STATE.config.gameType === 'CAREER_S18' ? section(L('Kebugaran', 'Fitness'), `<div class="kv-list">${row(L('Ketahanan tubuh', 'Durability'), L(...BODY_TEXT[durabilityLevel(p)]))}</div>`) + settlingBlock(p, false) : ''
  ]);
}

// ===== SEASON BY SEASON =====

function seasonHistory(p: Player): string {
  const rows = playerSeasons(p.id);
  const running = !STATE.offSeason && !betweenSeasons() ? STATE.seasonNum : 0;
  const heads: [string, string, string][] = [
    ['Game', 'Games', ''],
    ['Kill', 'Kills', ''],
    ['Death', 'Deaths', ''],
    ['Assist', 'Assists', ''],
    ['KDA', 'KDA', L('Kill ditambah assist, dibagi death', 'Kills plus assists, divided by deaths')],
    ['Rating', 'Rating', L('Rata-rata rating', 'Average rating')],
    ['MVP', 'MVP', ''],
    ['Hero', 'Heroes', L('Hero berbeda yang dipakai', 'Different heroes played')]
  ];
  return `
    <section class="pf-history">
      <div class="pf-now"><h3 class="pf-title">${L('Performa musim ini', 'This season')}</h3>${seasonBlock(p)}</div>
      <div class="pf-past"><h3 class="pf-title">${L('Statistik tiap musim', 'Season by season')} <small>${L('Musim reguler MPL ID', 'MPL ID regular season')}</small></h3>
      ${
        rows.length
          ? `<div class="pf-history-scroll" tabindex="0" role="region" aria-label="${L('Statistik tiap musim', 'Season by season')}">
              <table class="pf-table">
                <thead><tr><th scope="col">${L('Musim', 'Season')}</th><th scope="col">${L('Klub', 'Club')}</th>${heads.map(([id, en, tip]) => `<th scope="col" class="num" ${tip ? `title="${tip}"` : ''}>${L(id, en)}</th>`).join('')}</tr></thead>
                <tbody>${rows
                  .map(
                    (r) => `<tr>
                      <th scope="row">S${r.season}${r.season === running ? ` <span class="txt-muted">${L('berjalan', 'running')}</span>` : ''}</th>
                      <td><span class="pf-club">${clubEmblem(r.clubId, 16)}${getS18ClubProfile(r.clubId).name}</span></td>
                      ${[r.g, r.k, r.d, r.a, ((r.k + r.a) / Math.max(1, r.d)).toFixed(2), r.rating.toFixed(2), r.mvp, r.heroes].map((v) => `<td class="num">${v}</td>`).join('')}
                    </tr>`
                  )
                  .join('')}</tbody>
              </table>
            </div>`
          : `<p class="pf-note">${L('Belum ada laga MPL ID yang tercatat untuknya. Statistik terisi sejak laga musim reguler pertamanya.', 'No MPL ID match recorded for him yet. The table fills from his first regular season match.')}</p>`
      }</div>
    </section>`;
}

// ===== FRAME =====

function scoutButton(s: Seen): string {
  if (s.own || STATE.config.gameType !== 'CAREER_S18') return '';
  const star = starButton(s.p);
  const job = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === s.p.id);
  const busy = freeScoutSlots() <= 0;
  if (!job && !worthScouting(s.p)) return star;
  return `${star}${job
    ? `<button type="button" class="btn-sm" data-action="scout-cancel" data-assign-id="${job.id}">${L('Batalkan pantauan', 'Stop scouting')}</button>`
    : `<button type="button" class="btn-sm" data-action="scout-assign-player" data-player-id="${s.p.id}" ${busy ? `disabled title="${L('Semua scout sedang bertugas', 'All scouts are busy')}"` : ''}>${L('Tugaskan scout', 'Assign scout')}</button>`}`;
}

function actions(s: Seen): string {
  const { p, slot } = s;
  const emergency = slot === null && !registrationOpen() && squadCount() < 5 && p.tier === 'LFT';
  const body = emergency
    ? `<button type="button" class="btn-primary drawer-action-grow" data-action="drawer-sign-player" data-player-id="${p.id}">${icon('check', 14)} ${L('Rekrut ke skuad', 'Sign to squad')}</button>`
    : STATE.config.gameType === 'CAREER_S18' && STATE.screen !== 'SETUP'
      ? profileDealActions(p, slot)
      : '';
  const all = `${scoutButton(s)}${body}`;
  return all.trim() ? `<div class="drawer-actions">${all}</div>` : '';
}

export function renderPlayerProfile(p: Player, slot: number | null): string {
  initPlayerDyn(p);
  const own = slot !== null || isOwnPlayer(p);
  const view = scoutView(p);
  const s: Seen = { p, slot, own, view, persona: own || view.showsPersonality };
  return `
    ${header(s, actions(s))}
    <div class="drawer-body">
      <div class="pf-grid">${skillColumn(s)}${matchColumns(s)}${clubColumn(s)}</div>
      ${seasonHistory(p)}
    </div>`;
}

/** The page wears the colours of his own club. */
export function dressProfile(drawer: HTMLElement, p: Player): void {
  setAccent(drawer.style, clubColor(p.clubId ?? p.orgId) ?? NEUTRAL_CLUB_COLOR);
}

/** Narrower than this the profile is an ordinary scrolling page. */
const ONE_SCREEN_MIN = 1100;

/** From airy to tight: the most comfortable spacing with which everything fits on the screen. */
export function fitProfile(drawer: HTMLElement): void {
  const body = drawer.querySelector<HTMLElement>('.drawer-body');
  if (!body) return;
  drawer.style.removeProperty('--pf-row');
  drawer.style.removeProperty('--pf-gap');
  if (body.clientWidth < ONE_SCREEN_MIN) {
    delete drawer.dataset.fit;
    return;
  }
  const fits = (): boolean => body.scrollHeight <= body.clientHeight + 1;
  for (const level of ['4', '3', '2', '1']) {
    drawer.dataset.fit = level;
    if (fits()) break;
  }
  if (!fits()) return;
  // What is still free goes into the lines and the space between the blocks
  const size = (name: string): number => parseFloat(getComputedStyle(drawer).getPropertyValue(name));
  const [line, gap] = [size('--pf-row'), size('--pf-gap')];
  for (let n = 1; n <= 6; n++) {
    drawer.style.setProperty('--pf-row', `${line + n}px`);
    drawer.style.setProperty('--pf-gap', `${gap + n * 2}px`);
    if (fits()) continue;
    drawer.style.setProperty('--pf-row', `${line + n - 1}px`);
    drawer.style.setProperty('--pf-gap', `${gap + (n - 1) * 2}px`);
    return;
  }
}
