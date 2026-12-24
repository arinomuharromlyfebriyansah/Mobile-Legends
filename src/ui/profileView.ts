import type { AttrKey, GamePhase, Player } from '../types';
import { promisedWageJt } from '../engine/playerFuture';
import { squadCount } from '../engine/lineup';
import { getS18ClubProfile } from '../data/clubs';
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
import { freeScoutSlots, getScoutAssignments, isOwnPlayer, looksLikeWonderkid, scoutView, visibleTrait, type ScoutView } from '../engine/scouting';
import { betweenSeasons, registrationOpen } from '../engine/seasonFlow';
import { playerSeasons } from '../engine/seasonStats';
import { initPlayerDyn, moraleBadge, offRolePenalty } from '../engine/team';
import { clubEmblem } from './components/emblem';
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
const section = (title: string, body: string, cls = '', note = ''): string => `
  <section class="pf-block ${cls}">
    <h3 class="pf-title" ${note ? `title="${note}"` : ''}>${title}</h3>
    ${note ? `<p class="pf-note pf-help">${note}</p>` : ''}
    ${body}
  </section>`;
const row = (label: string, value: string): string => `<div class="kv-row"><span class="kv-lbl">${label}</span><span class="kv-val">${value}</span></div>`;

// ===== HEADER =====

/** Ability now and the ceiling on one line, so the room to grow is visible. */
function abilityTrack(s: Seen, ovr: number): string {
  const pa = Math.max(ovr, s.own ? (s.p.potential ?? ovr) : s.view.pa.est);
  const x = (v: number): string => `${Math.max(0, Math.min(100, ((v - 55) / 45) * 100)).toFixed(1)}%`;
  const label = L(`Kemampuan ${Math.round(ovr)}, potensi ${Math.round(pa)}`, `Ability ${Math.round(ovr)}, potential ${Math.round(pa)}`);
  return `
    <svg class="pf-track" width="100%" height="14" role="img" aria-label="${label}">
      <rect x="0" y="5" width="100%" height="4" rx="2" class="pf-track-rail" />
      <line x1="${x(ovr)}" x2="${x(pa)}" y1="7" y2="7" class="pf-track-room" />
      <rect x="0" y="5" width="${x(ovr)}" height="4" rx="2" class="pf-track-now ${ratingColorClass(Math.round(ovr))}" />
      <circle cx="${x(pa)}" cy="7" r="5" class="pf-track-top ${ratingColorClass(Math.round(pa))}" />
    </svg>`;
}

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

function header(s: Seen, acts: string): string {
  const { p, slot, own, view } = s;
  const ovr = own ? calcRoleOvr(p.attrs!, p.role) : view.ovr.est;
  const cmp = laneComparison(p);
  const today = own && slot !== null ? strengthToday(p, slot).total : null;
  const big = (label: string, value: string): string => `<div class="pf-big"><span class="pf-big-val">${value}</span><span class="pf-big-lbl">${label}</span></div>`;
  const squad = slot === null ? '' : slot < 5 ? L(`starter ${ROLES[slot]}`, `${ROLES[slot]} starter`) : L('cadangan', 'reserve');
  return `
    <div class="pf-head">
      <div class="pf-id">
        <span class="pf-portrait">${playerPhoto(p.baseName, 60) || clubEmblem(p.clubId ?? p.orgId, 50)}</span>
        <div class="pf-names">
          <h2 class="pf-name">${p.baseName}</h2>
          <p class="pf-sub">${roleTag(p.role)} ${natFlag(p.nationality)} <span>${p.age ?? 20} ${L('tahun', 'years old')}</span><span>${p.orgName}${squad ? `, ${squad}` : ''}</span></p>
          <p class="pf-tags">
            ${s.persona ? `<span class="tag purple">${L(PERSONALITY_INFO[ensurePersonality(p)].id, PERSONALITY_INFO[ensurePersonality(p)].en)}</span>` : ''}
            ${looksLikeWonderkid(p) ? '<span class="tag gold">Wonderkid</span>' : ''}
            ${p.settling && own ? `<span class="tag gold">${L('Adaptasi', 'Settling in')}</span>` : ''}
            ${(p.burnoutDays ?? 0) > 0 && own ? '<span class="tag red">Burnout</span>' : ''}
            ${listedTag(p)} ${own ? futureTag(p) : ''}
            <span class="pf-trait">${stripEmoji(own ? p.trait : visibleTrait(p))}</span>
          </p>
        </div>
      </div>
      <div class="pf-ability">
        ${big('OVR', own ? ratingValue(ovr) : scoutRangeValue(view.ovr, view.knowledge))}
        <div class="pf-ability-mid">
          ${abilityTrack(s, ovr)}
          <p class="pf-rank">${
            cmp?.rank
              ? `<span>${L(`${own ? 'Peringkat' : 'Perkiraan peringkat'} <b class="num">${cmp.rank}</b> dari ${cmp.of} ${p.role} di MPL ID`, `${own ? 'Ranked' : 'Estimated'} <b class="num">${cmp.rank}</b> of ${cmp.of} ${p.role} players in MPL ID`)}</span>`
              : ''
          }${today === null ? '' : `<span>${L('Kekuatan hari ini', 'Strength today')} ${ratingValue(today)}</span>`}</p>
        </div>
        ${big(L('Potensi', 'Potential'), own ? ratingValue(p.potential ?? ovr) : scoutRangeValue(view.pa, view.knowledge))}
      </div>
      <div class="pf-side">
        <div class="pf-tools">
          ${stepButtons(slot)}
          <button type="button" class="btn-icon" data-action="drawer-close" aria-label="${L('Tutup profil', 'Close profile')}">${icon('x', 16)}</button>
        </div>
        ${acts}
      </div>
    </div>`;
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
            <span class="pf-attr-name">${L(m.idName, m.enName)}${key.has(m.key) ? `<span class="pf-key">${L('Kunci', 'Key')}</span>` : ''}</span>
            <span class="pf-attr-val">${s.own ? ratingValue(v) : scoutRangeValue(s.view.attrs[m.key], s.view.knowledge)}</span>
            <span class="pf-attr-diff num ${tone(d)}">${avg ? signed(d, 0) : ''}</span>
            <span class="pf-attr-text">${L(...ATTR_EFFECT[m.key])}</span>
          </li>`;
      }).join('')}
    </ul>`;
}

function findings(title: string, list: Finding[], good: boolean): string {
  return `
    <div class="pf-find">
      <h4 class="pf-find-title ${good ? 'txt-win' : 'txt-loss'}">${title}</h4>
      ${
        list.length
          ? `<ul>${list.map((f) => `<li>${icon(good ? 'check' : 'alert', 14)}<span>${f.text}</span></li>`).join('')}</ul>`
          : `<p class="pf-note">${good ? L('Belum ada yang menonjol.', 'Nothing stands out yet.') : L('Tidak ada catatan khusus.', 'Nothing to note.')}</p>`
      }
    </div>`;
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
  const avg = r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
  if (!r.length) return `<p class="pf-note">${L('Belum bermain musim ini.', 'Has not played this season.')}</p>`;
  return `
    <div class="pf-season">
      ${formChart(p)}
      <div class="kv-list">
        ${row('Game', `<span class="num">${Math.max(p.gamesPlayed ?? 0, r.length)}</span>`)}
        ${row(L('Rata-rata', 'Average'), avg === null ? '–' : `<span class="num">${avg.toFixed(2)}</span>`)}
        ${row(L('Tertinggi', 'Best'), `<span class="num">${Math.max(...r).toFixed(1)}</span>`)}
      </div>
    </div>`;
}

function overviewBlocks(s: Seen): string {
  const cmp = laneComparison(s.p);
  const verdict = assess(s.p, s.slot);
  return `
    ${section(L('Atribut', 'Attributes'), attributeRows(s, cmp?.avg ?? null), '', cmp ? L(`Angka kecil adalah selisih dengan rata-rata ${s.p.role} di MPL ID.`, `Small numbers compare him with the average ${s.p.role} in MPL ID.`) : '')}
    <section class="pf-block pf-radar">
      ${renderRadarChart(knownAttrs(s.p), 230, cmp?.avg)}
      ${cmp ? `<p class="pf-legend"><span class="pf-line-him">${s.p.baseName}</span><span class="pf-line-avg">${L(`Rata-rata ${s.p.role}`, `Average ${s.p.role}`)}</span></p>` : ''}
    </section>
    ${section(
      s.own ? L('Penilaian asisten', "Assistant's verdict") : L('Penilaian scout', "Scout's verdict"),
      `${findings(L('Kelebihan', 'Strengths'), verdict.good, true)}${findings(L('Yang perlu diperhatikan', 'To watch'), verdict.bad, false)}`
    )}
    ${section(L('Performa musim ini', 'This season'), seasonBlock(s.p))}`;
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
  const w = (v: number): string => Math.min(50, Math.abs(v) * 7).toFixed(1);
  return `
    <div class="pf-ladder">
      ${shown
        .map((x) =>
          x.id === 'BASE'
            ? `<div class="pf-step"><span>${L(...PART_NAMES.BASE)}</span><span></span><span></span><span class="num pf-step-val">${x.value.toFixed(1)}</span></div>`
            : `<div class="pf-step">
                <span>${L(...PART_NAMES[x.id])}</span>
                <span class="txt-sec num">${now[x.id] ?? ''}</span>
                <svg class="pf-step-bar" width="100%" height="10" aria-hidden="true"><line x1="50%" x2="50%" y1="0" y2="10" class="pf-axis" /><rect x="${x.value < 0 ? 50 - Number(w(x.value)) : 50}%" y="2" width="${w(x.value)}%" height="6" class="${x.value < 0 ? 'pf-bar-bad' : 'pf-bar-good'}" /></svg>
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
  const mid = 52;
  const h = (v: number): number => Math.min(32, Math.max(2, Math.abs(v) * 11));
  return `
    <svg class="pf-phase" viewBox="0 0 300 124" role="img" aria-label="${PHASES.map(([k, id, en]) => `${L(id, en)} ${signed(shape[k])}`).join(', ')}">
      <line x1="0" x2="300" y1="${mid}" y2="${mid}" class="pf-axis" />
      ${PHASES.map(([k, id, en], i) => {
        const v = shape[k];
        const x = i * 100 + 22;
        return `
          <rect x="${x}" y="${v >= 0 ? mid - h(v) : mid}" width="56" height="${h(v)}" rx="2" class="${v >= 0 ? 'pf-bar-good' : 'pf-bar-bad'}" />
          <text x="${x + 28}" y="${v >= 0 ? mid - h(v) - 6 : mid + h(v) + 15}" text-anchor="middle" class="pf-svg-num">${signed(v)}</text>
          <text x="${x + 28}" y="120" text-anchor="middle" class="pf-svg-lbl">${L(id, en)}</text>`;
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

function pressureBlock(s: Seen): string {
  if (!s.persona) return `<p class="pf-note">${L('Belum diketahui. Pengetahuan scout perlu mencapai 60%.', 'Not known yet. Scout knowledge must reach 60%.')}</p>`;
  const u = pressureUse(s.p, s.slot);
  const pts = (v: number): string => `<span class="num ${tone(v)}">${signed(v)}</span>`;
  return `
    <p class="pf-note pf-help">${L('Bergantung pada kepribadiannya. Angkanya ditambahkan ke kekuatannya selama situasi itu berlangsung.', 'Depends on his personality. Added to his strength while the situation lasts.')}</p>
    <div class="kv-list">
      ${row(L('Saat tim tertinggal', 'When the team is behind'), pts(u.behind))}
      ${row(L('Playoff dan game penentu', 'Playoffs and deciders'), pts(u.big))}
    </div>
    ${u.leader ? `<p class="pf-note pf-focus-note">${L(`${u.leader} menenangkannya, sehingga penurunannya tinggal separuh.`, `${u.leader} steadies him, so he loses only half as much.`)}</p>` : ''}
    ${ensurePersonality(s.p) === 'LEADER' ? `<p class="pf-note pf-focus-note">${L('Selama dia bermain, penurunan rekan-rekannya tinggal separuh.', 'While he plays, his teammates lose only half as much.')}</p>` : ''}`;
}

function matchBlocks(s: Seen): string {
  const { p, slot, own } = s;
  const attrs = knownAttrs(p);
  const shape = phaseShape(attrs, p.role);
  const best = PHASES.reduce((a, b) => (shape[b[0]] > shape[a[0]] ? b : a));
  const duel = duelProfile(attrs);
  const pct = (v: number): string => `${signed((v - 1) * 100, 0)}%`;
  const draft = draftUse(p);
  const sd = formSd(attrs.consistency);
  const level = own && slot !== null ? strengthToday(p, slot).total : calcRoleOvr(attrs, p.role);
  const uses = instructionUse(p, slot);
  const steady = sd <= 2 ? L('Sangat stabil', 'Very steady') : sd <= 2.9 ? L('Cukup stabil', 'Fairly steady') : L('Naik turun', 'Up and down');
  const clutchWord = attrs.clutch >= 85 ? L('Tenang', 'Calm') : attrs.clutch >= 76 ? L('Biasa saja', 'Neutral') : L('Mudah goyah', 'Shaky');

  return `
    ${own ? '' : `<p class="pf-block pf-warn">${L(`Dihitung dari perkiraan scout (pengetahuan ${s.view.knowledge}%).`, `Based on scout estimates (${s.view.knowledge}% knowledge).`)}</p>`}
      ${own ? section(L('Kekuatan hari ini', 'Strength today'), strengthTable(s)) : ''}
      ${section(L('Fase terkuat', 'Strongest phase'), phaseChart(shape), '', L(`Paling berpengaruh di ${best[1].toLowerCase()} game. Angkanya dibandingkan dengan OVR-nya sendiri.`, `Most influential in the ${best[2].toLowerCase()} game. Compared with his own OVR.`))}
      ${section(
        L('Kestabilan', 'Steadiness'),
        `${rangeChart(level, sd)}<div class="kv-list">${row(L('Antar game', 'Game to game'), steady)}${row(L('Game penentu', 'In deciders'), clutchWord)}</div>`,
        '',
        L('Dua dari tiga game, permainannya berada dalam rentang ini.', 'Two games out of three, his level falls in this range.')
      )}
      ${section(
        L('Duel', 'Duels'),
        `<div class="kv-list">
          ${row(L('Peluang kill', 'Landing kills'), `<span class="num ${tone(duel.kill - 1)}">${pct(duel.kill)}</span>`)}
          ${row(L('Peluang tertangkap', 'Getting caught'), `<span class="num ${tone(1 - duel.death)}">${pct(duel.death)}</span>`)}
        </div>`,
        '',
        L(`Dibandingkan ${p.role} dengan atribut 80.`, `Against a ${p.role} rated 80 in the attributes that matter.`)
      )}
    ${section(L('Di bawah tekanan', 'Under pressure'), pressureBlock(s))}
    ${section(
      L('Hero saat draft', 'Heroes in the draft'),
      `${
        draft.signatures.length
          ? `<ul class="pf-heroes">${draft.signatures.map((h) => `<li>${heroImage(h.name, 32)}<span>${h.name}</span>${h.meta ? `<span class="pf-meta ${h.meta === 'S' ? 'txt-win' : 'txt-muted'}">Tier ${h.meta}</span>` : ''}</li>`).join('')}</ul>`
          : `<p class="pf-note">${L('Belum punya hero andalan. Latihan hero pool bisa menambahnya.', 'No signature hero yet. Hero pool training can add one.')}</p>`
      }
      <div class="kv-list">
        ${row(L('Hero andalan', 'Signature hero'), `<span class="num txt-win">${signed(draft.signaturePts)}</span> ${L('nilai draft', 'draft points')}`)}
        ${row(L('Hero lain', 'Another hero'), `<span class="num ${tone(draft.otherPts)}">${signed(draft.otherPts)}</span> ${L('nilai draft', 'draft points')}`)}
      </div>`
    )}
      ${section(
        L('Instruksi yang cocok', 'Suited instructions'),
        `<ul class="pf-uses">${uses
          .map(
            (u) => `
          <li>
            <span class="pf-use-name">${instructionName(u.def)} ${u.active ? `<span class="pf-key">${L('Dipakai', 'In use')}</span>` : ''}</span>
            <span class="${u.fit >= 1 ? 'txt-win' : u.fit <= -1 ? 'txt-loss' : 'txt-sec'}">${u.fit >= 1 ? L('Cocok', 'Suits him') : u.fit <= -1 ? L('Kurang cocok', 'Poor fit') : L('Cukup', 'Fair')}</span>
            <span class="pf-attr-text">${instructionDesc(u.def)}</span>
          </li>`
          )
          .join('')}</ul>`
      )}
      ${section(
        L('Posisi', 'Positions'),
        `<ul class="pf-roles">${ROLES.map((r) => {
          const pen = offRolePenalty(p, r);
          return `<li class="${pen === 0 ? 'pf-role-main' : ''}" title="${r}: ${pen === 0 ? L('Posisi utama', 'Main position') : pen === 3 ? L('Posisi kedua', 'Second position') : L('Bukan posisinya', 'Not his position')}">${roleTag(r)}<span>${pen === 0 ? L('Posisi utama', 'Main position') : pen === 3 ? L('Posisi kedua', 'Second position') : L('Bukan posisinya', 'Not his position')}</span><span class="num ${pen === 0 ? 'txt-win' : pen === 3 ? 'txt-warn' : 'txt-loss'}">${pen === 0 ? L('Penuh', 'Full') : `−${pen}`}</span></li>`;
        }).join('')}</ul>`,
        '',
        L('Angka merah dikurangi dari kekuatannya bila dipasang di sana.', 'The number is taken off his strength when he plays there.')
      )}`;
}

// ===== BETWEEN MATCHES =====

const FACTOR_NAMES: Record<GrowthFactor['id'], [string, string]> = {
  AGE: ['Usia', 'Age'],
  GAP: ['Ruang berkembang', 'Room to grow'],
  ATTITUDE: ['Sikap latihan', 'Attitude in training'],
  FACILITIES: ['Fasilitas klub', 'Club facilities'],
  COACHING: ['Staf pelatih', 'Coaching staff'],
  MENTOR: ['Pembimbing', 'Mentor'],
  MINUTES: ['Menit bermain', 'Playing time'],
  FORM: ['Performa', 'Form']
};

function growthBlock(p: Player): string {
  const g = growthReport(p);
  return `
    <p class="pf-headline"><span class="num">${signed(g.perSeason)}</span> ${L('OVR per musim', 'OVR a season')}</p>
    <ul class="pf-factors">
      ${g.factors
        .map(
          (f) => `
        <li title="${f.note.replace(/<[^>]+>/g, '').replace(/"/g, '&quot;')}">
          <span>${L(...FACTOR_NAMES[f.id])}</span>
          <span class="txt-sec">${f.note}</span>
          <span class="num ${f.mood === 'good' ? 'txt-win' : f.mood === 'bad' ? 'txt-loss' : 'txt-muted'}">${f.effect === null ? (f.mood === 'good' ? L('Baik', 'Good') : f.mood === 'bad' ? L('Buruk', 'Poor') : L('Sedang', 'Fair')) : f.mood === 'even' ? L('Normal', 'Normal') : `${signed(f.effect * 100, 0)}%`}</span>
        </li>`
        )
        .join('')}
    </ul>
    ${g.ageing ? `<p class="pf-warn">${g.ageing}</p>` : ''}`;
}

function focusBlock(p: Player, slot: number): string {
  const active = p.indivFocus || 'NONE';
  return `
    <select class="form-input pf-focus" data-pf-focus="${slot}" aria-label="${L('Fokus latihan individu', 'Individual training focus')}">
      ${INDIV_FOCUSES.map((f) => `<option value="${f.id}" ${active === f.id ? 'selected' : ''}>${stripEmoji(L(f.idName, f.enName))}</option>`).join('')}
    </select>
    <p class="pf-note pf-focus-note">${L(...FOCUS_EFFECT[active])}</p>`;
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

function clubBlocks(s: Seen): string {
  const { p, slot, own } = s;
  const persona = ensurePersonality(p);
  const rapport = getRapport(p);
  const info = PERSONALITY_INFO[persona];
  const scoutFirst = `<p class="pf-note">${L('Belum diketahui. Pengetahuan scout perlu mencapai 60%.', 'Not known yet. Scout knowledge must reach 60%.')}</p>`;
  const personality = s.persona
    ? `<p class="pf-headline">${L(info.id, info.en)}</p>
       <ul class="pf-notes">${TRAIT_NOTES[persona].map((n) => `<li class="${n.good ? 'txt-win' : 'txt-loss'}">${icon(n.good ? 'check' : 'alert', 14)}<span>${L(n.id, n.en)}</span></li>`).join('')}</ul>
       <div class="kv-list">
         ${row(L('Ambisi', 'Ambition'), tenth(p.ambition, false))}
         ${row(L('Loyalitas', 'Loyalty'), tenth(p.loyalty, true))}
         ${own ? row(L('Hubungan denganmu', 'Relationship with you'), `<span class="${rapport >= 65 ? 'txt-win' : rapport < 40 ? 'txt-loss' : ''}">${rapport >= 80 ? L('Sangat dekat', 'Very close') : rapport >= 65 ? L('Baik', 'Good') : rapport >= 40 ? L('Biasa', 'Neutral') : L('Renggang', 'Strained')} <span class="num">(${Math.round(rapport)})</span></span>`) : ''}
       </div>`
    : scoutFirst;
  const body = row(L('Ketahanan tubuh', 'Durability'), L(...BODY_TEXT[durabilityLevel(p)]));
  if (!own) return section(L('Kepribadian', 'Personality'), personality) + (s.persona && STATE.config.gameType === 'CAREER_S18' ? section(L('Kebugaran', 'Fitness'), `<div class="kv-list">${body}</div>`) + settlingBlock(p, false) : '') + section(L('Perkembangan', 'Development'), `<p class="pf-note">${L('Perkembangannya bergantung pada klub yang memilikinya. Perkiraan muncul setelah dia bergabung.', 'His growth depends on the club that owns him. A forecast appears once he joins.')}</p>`);
  return `
    ${section(L('Perkembangan', 'Development'), growthBlock(p))}
    ${section(L('Kepribadian', 'Personality'), personality)}
    ${slot !== null ? settlingBlock(p, true) : ''}
    ${slot !== null ? section(L('Kebugaran', 'Fitness'), fitnessBlock(p)) : ''}
    ${slot !== null ? section(L('Fokus latihan', 'Training focus'), focusBlock(p, slot)) : ''}
    ${slot !== null && futureStatus(p) ? section(L('Masa depan', 'His future'), futureStatus(p)) : ''}`;
}

// ===== CONTRACT =====

function contractBlock(s: Seen): string {
  const { p, slot } = s;
  const c = p.contract;
  const mine = slot !== null;
  return `
      ${section(
        L('Kontrak dan nilai', 'Contract and value'),
        `<div class="kv-list">
          ${row(L('Gaji', 'Wage'), `<span class="num">${fmtJt(c ? c.wageMonthlyIDR / 1_000_000 : (p.salary ?? 50))}</span>/${L('bulan', 'month')}`)}
          ${row(L('Sisa kontrak', 'Contract left'), c ? contractLeft(c.seasonsLeft) : `S${p.contractEnd ?? 19}`)}
          ${mine ? row(L('Peran yang dijanjikan', 'Promised role'), squadRoleName(c?.squadRole, slot)) : ''}
          ${c ? row(L('Klausul pelepasan', 'Release clause'), `<span class="num">${fmtJt(c.releaseClauseIDR / 1_000_000)}</span>`) : ''}
          ${mine && c && !c.isLoan ? row(promisedWageJt(p) === null ? L('Permintaan gaji baru', 'New wage demand') : L('Gaji yang kamu janjikan', 'Wage you promised'), `<span class="num">${promisedWageJt(p) === null ? L('sekitar', 'about') : 'min.'} ${fmtJt(renewalAskJt(p))}</span>/${L('bulan', 'month')}`) : ''}
          ${c?.isLoan ? row(L('Status', 'Status'), L('Pinjaman', 'On loan')) : ''}
          ${row(L('Nilai pasar', 'Market value'), `<span class="num">${s.own || s.view.known ? fmtJt(calcMarketValueJt(p)) : `${L('sekitar', 'about')} ${fmtJt(calcMarketValueJt(p))}`}</span>`)}
          ${mine && p.transferListed && p.askJt ? row(L('Harga yang kamu minta', 'Your asking price'), `<span class="num">${fmtJt(p.askJt)}</span>`) : ''}
        </div>`
      )}`;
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
      <h3 class="pf-title">${L('Statistik tiap musim', 'Season by season')} <small>${L('Musim reguler MPL ID', 'MPL ID regular season')}</small></h3>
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
      }
    </section>`;
}

// ===== FRAME =====

function scoutBar(s: Seen): string {
  if (s.own || s.view.known) return '';
  const job = getScoutAssignments().find((a) => a.kind === 'PLAYER' && a.playerId === s.p.id);
  const busy = freeScoutSlots() <= 0;
  return `
    <div class="pf-scout">
      <span>${L('Pengetahuan scout', 'Scout knowledge')} <b class="num">${s.view.knowledge}%</b></span>
      ${statBar(s.view.knowledge, s.view.knowledge >= 60 ? 'info' : 'warn', `${L('Pengetahuan scout', 'Scout knowledge')} ${s.view.knowledge}%`)}
      ${
        job
          ? `<button type="button" class="btn-sm" data-action="scout-cancel" data-assign-id="${job.id}">${L('Batalkan pantauan', 'Stop scouting')}</button>`
          : `<button type="button" class="btn-sm" data-action="scout-assign-player" data-player-id="${s.p.id}" ${busy ? `disabled title="${L('Semua scout sedang bertugas', 'All scouts are busy')}"` : ''}>${L('Tugaskan scout', 'Assign scout')}</button>`
      }
    </div>`;
}

function actions(p: Player, slot: number | null): string {
  const emergency = slot === null && !registrationOpen() && squadCount() < 5 && p.tier === 'LFT';
  const body = emergency
    ? `<button type="button" class="btn-primary drawer-action-grow" data-action="drawer-sign-player" data-player-id="${p.id}">${icon('check', 14)} ${L('Rekrut ke skuad', 'Sign to squad')}</button>`
    : STATE.config.gameType === 'CAREER_S18' && STATE.screen !== 'SETUP'
      ? profileDealActions(p, slot)
      : '';
  return body.trim() ? `<div class="drawer-actions">${body}</div>` : '';
}

export function renderPlayerProfile(p: Player, slot: number | null): string {
  initPlayerDyn(p);
  const own = slot !== null || isOwnPlayer(p);
  const view = scoutView(p);
  const s: Seen = { p, slot, own, view, persona: own || view.showsPersonality };
  return `
    ${header(s, actions(p, slot))}
    ${scoutBar(s)}
    <div class="drawer-body">
      <div class="pf-flow">${overviewBlocks(s)}${matchBlocks(s)}${clubBlocks(s)}${contractBlock(s)}</div>
      ${seasonHistory(p)}
    </div>`;
}

/** Narrower than this the profile is an ordinary scrolling page. */
const ONE_SCREEN_MIN = 1100;

/**
 * Find the widest columns with which the whole profile fits on the screen. First with every explanation;
 * if that does not fit, explanations move into tooltips.
 */
export function fitProfile(drawer: HTMLElement): void {
  const body = drawer.querySelector<HTMLElement>('.drawer-body');
  const flow = drawer.querySelector<HTMLElement>('.pf-flow');
  if (!body || !flow) return;
  const set = (cols: number, dense: boolean): boolean => {
    flow.style.columnCount = cols ? String(cols) : '';
    drawer.classList.toggle('pf-dense', dense);
    return body.scrollHeight <= body.clientHeight + 1 && flow.scrollWidth <= flow.clientWidth + 1;
  };
  const w = body.clientWidth;
  if (w < ONE_SCREEN_MIN) {
    set(0, false);
    return;
  }
  for (let n = 3; n <= Math.floor(w / 290); n++) if (set(n, false)) return;
  for (let n = 4; n <= Math.floor(w / 208); n++) if (set(n, true)) return;
}
