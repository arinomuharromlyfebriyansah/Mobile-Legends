import type { Familiarity, IndivFocusId, PlanCategory, Player, Role } from '../types';
import { autoSaveCareer } from '../core/persistence';
import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { getAcademyRosterFromWorld } from '../data/activeDatabase';
import { ROLES, STYLES_ARR } from '../data/rosters';
import { GAMEPLAN_OPTS, INDIV_FOCUSES } from '../data/tactics';
import { getNextUserMatch } from '../engine/calendar';
import { ensureClubFinances } from '../engine/financeEngine';
import { autoLineup, emptyLanes, LANES, laneFit, movePlayer, slotOf, squadCount } from '../engine/lineup';
import { checkImportQuota, natFlag } from '../engine/ovr';
import { futureLevel, talkBlocked, wantsOut } from '../engine/playerFuture';
import { getInstruction, instructionDesc, instructionFit, instructionName, instructionsFor, teamInstructions, userInstructions } from '../engine/playerInstructions';
import { getMatchStarters } from '../engine/playerPerformance';
import { estOvr } from '../engine/scouting';
import { registrationOpen } from '../engine/seasonFlow';
import { staffMatchPrepBonus } from '../engine/staff';
import { calcUserTeamStats, effRating, getTacticalMatchup, initPlayerDyn, moraleBadge } from '../engine/team';
import { laneMapSvg } from './components/laneMap';
import { playerPhoto } from './components/packImage';
import { ratingValue, roleTag, statBar } from './components/primitives';
import { renderSubTabs } from './components/tabs';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { listButton, listedTag } from './listingView';

/**
 * Tactics: who plays where (map and bench), what one player should do (card), and the plan of the team.
 * Everything fits on one screen on a computer; smaller screens show one part at a time.
 */

type Pane = 'LINEUP' | 'PLAN' | 'INSTR';
type BenchTab = 'SUBS' | 'ACADEMY';

/** Analysts need this much scouting to predict the opponent's instructions. */
const READ_LEVEL = 15;
const MAX_FIRST_TEAM = 8;

let pane: Pane = 'LINEUP';
let side: Exclude<Pane, 'LINEUP'> = 'PLAN';
let bench: BenchTab = 'SUBS';
let phase: PlanCategory = 'early';
let selectedId: string | null = null;
let message = '';

const PHASES: { key: PlanCategory; id: string; en: string; time: string; fam: keyof Familiarity }[] = [
  { key: 'early', id: 'Awal', en: 'Early', time: '00:00–05:00', fam: 'early' },
  { key: 'mid', id: 'Tengah', en: 'Mid', time: '05:00–12:00', fam: 'mid' },
  { key: 'late', id: 'Akhir', en: 'Late', time: '12:00+', fam: 'late' },
  { key: 'turtle', id: 'Turtle', en: 'Turtle', time: '02:00, 04:00, 06:00', fam: 'obj' },
  { key: 'lord', id: 'Lord', en: 'Lord', time: '08:00+', fam: 'obj' }
];

const academy = (): Player[] => (STATE.config.gameType === 'CAREER_S18' ? getAcademyRosterFromWorld(STATE.worldPlayers, STATE.config.franchiseId).sort((a, b) => b.rating - a.rating) : []);

function selected(): Player | null {
  const list = [...STATE.roster, ...academy()];
  return list.find((p) => p?.id === selectedId) ?? STATE.roster.find(Boolean) ?? null;
}

const fitText = (p: Player, role: Role): { cls: string; text: string } => {
  const { fit, penalty } = laneFit(p, role);
  return fit === 'NATURAL' ? { cls: 'natural', text: L('Cocok', 'Natural') } : { cls: fit === 'SECOND' ? 'second' : 'off', text: `−${penalty}` };
};

// ===== Line-up =====

function token(slot: number): string {
  const role = ROLES[slot];
  const p = STATE.roster[slot];
  const focus = STATE.focusRole === role ? `<span class="tb-star" title="${L('Fokus lane', 'Focus lane')}">${icon('star', 11)}</span>` : '';
  const lane = `<span class="tb-lane">${role}${focus}</span>`;
  if (!p) {
    return `<div class="tb-token tb-${role.toLowerCase()} tb-empty" data-slot="${slot}">${lane}<span class="tb-name">${L('Kosong', 'Empty')}</span><span class="tb-fit"></span></div>`;
  }
  initPlayerDyn(p);
  const { cls, text } = fitText(p, role);
  const burnt = (p.burnoutDays ?? 0) > 0;
  const note = burnt ? 'Burnout' : cls === 'natural' ? '' : text;
  return `
    <button type="button" class="tb-token tb-${role.toLowerCase()} tb-fit-${burnt ? 'off' : cls} ${selected()?.id === p.id ? 'active' : ''}" data-action="tb-select" data-player-id="${p.id}" data-slot="${slot}" data-drag="${slot}"
      aria-pressed="${selected()?.id === p.id}" aria-label="${role}: ${p.baseName}, OVR ${p.rating}${cls === 'natural' ? '' : `, ${L('bukan posisinya', 'out of position')}`}">
      ${lane}${playerPhoto(p.baseName, 30)}
      <span class="tb-name">${p.baseName}</span>
      <span class="tb-ovr">${ratingValue(p.rating)}${note ? `<span class="tb-note">${note}</span>` : ''}</span>
      <span class="tb-fit"></span>
    </button>`;
}

/** The next opponent on his side of the river. Pressing one of them is an instruction of its own. */
function enemies(): string {
  const next = getNextUserMatch();
  if (!next) return '';
  return getMatchStarters(next.opp)
    .slice(0, LANES)
    .map((p, i) => {
      if (!p) return '';
      const role = ROLES[i];
      const on = STATE.oppTarget === role;
      return `<button type="button" class="tb-enemy tbe-${role.toLowerCase()} ${on ? 'active' : ''}" data-action="pi-target" data-role="${on ? 'NONE' : role}" aria-pressed="${on}" title="${L(`Tekan ${p.baseName} (${role})`, `Press ${p.baseName} (${role})`)}">${on ? icon('target', 11) : ''}${p.baseName}</button>`;
    })
    .join('');
}

function benchRows(): string {
  if (bench === 'ACADEMY') {
    const rows = academy();
    return rows.length
      ? rows.map((p) => row(p, null)).join('')
      : `<p class="tb-hint">${L('Akademi sedang kosong. Pemain muda baru datang di akhir musim.', 'The academy is empty. New talent arrives after the season.')}</p>`;
  }
  const subs = STATE.roster.map((p, i) => ({ p, i })).filter((x): x is { p: Player; i: number } => Boolean(x.p && x.i >= LANES));
  return subs.length
    ? subs.map((x) => row(x.p, x.i)).join('')
    : `<p class="tb-hint">${L('Tidak ada cadangan. Promosikan pemain dari akademi atau rekrut di Scouting.', 'No reserves. Promote someone from the academy or sign in Scouting.')}</p>`;
}

function row(p: Player, slot: number | null): string {
  initPlayerDyn(p);
  const on = selected()?.id === p.id;
  return `
    <button type="button" class="tb-row ${on ? 'active' : ''}" data-action="tb-select" data-player-id="${p.id}" ${slot === null ? '' : `data-drag="${slot}" data-slot="${slot}"`} aria-pressed="${on}">
      ${roleTag(p.role, true)}${playerPhoto(p.baseName, 24)}
      <span class="tb-row-name">${p.baseName}</span>
      ${ratingValue(p.rating)}
      <span class="tb-row-stam num">${slot === null ? `${p.age ?? 18} ${L('th', 'y')}` : `${p.stamina ?? 92}%`}</span>
    </button>`;
}

function playerCard(): string {
  const p = selected();
  if (!p) return `<p class="tb-hint">${L('Skuad kosong. Rekrut pemain di Scouting.', 'The squad is empty. Sign players in Scouting.')}</p>`;
  initPlayerDyn(p);
  const slot = slotOf(p.id);
  const head = `
    <div class="tb-card-head">
      <div>
        <div class="tb-card-name">${natFlag(p.nationality)} ${p.baseName} ${listedTag(p)}</div>
        <div class="tb-card-sub num">${p.role}${p.secondaryRoles?.length ? `, ${L('bisa', 'also')} ${p.secondaryRoles.join('/')}` : ''}, ${p.age ?? 20} ${L('tahun', 'years')}</div>
      </div>
      <div class="tb-card-ovr"><span>${ratingValue(p.rating)}</span><small>OVR</small></div>
    </div>`;
  const profile = (extra: string): string => `<div class="tb-actions">${extra}</div>`;

  if (slot < 0) {
    const left = Math.max(0, 2 - ensureClubFinances().academyCallUpsUsed);
    const why = squadCount() >= MAX_FIRST_TEAM ? L('Tim utama sudah berisi 8 pemain. Turunkan satu cadangan dulu.', 'The first team has 8 players. Send one down first.') : !registrationOpen() && left === 0 ? L('Jatah promosi musim ini sudah habis.', 'No call-ups left this season.') : '';
    return `${head}
      <p class="tb-hint">${why || (registrationOpen() ? L('Pemain akademi. Promosikan dulu supaya bisa dimainkan.', 'Academy player. Promote him before he can play.') : L(`Pemain akademi. Sisa promosi musim ini: ${left}.`, `Academy player. Call-ups left this season: ${left}.`))}</p>
      ${profile(`
        <button type="button" class="btn-primary" data-action="squad-promote" data-player-id="${p.id}" ${why ? 'disabled' : ''}>${icon('arrowUp', 13)} ${L('Promosikan', 'Promote')}</button>
        <button type="button" class="btn-sm" data-action="scout-open-player" data-player-id="${p.id}">${L('Profil', 'Profile')}</button>`)}`;
  }

  const mb = moraleBadge(p.morale ?? 74);
  const moraleCls = mb.cls === 'green' || mb.cls === 'cyan' ? 'txt-win' : mb.cls === 'red' ? 'txt-loss' : mb.cls === 'gold' ? 'txt-warn' : 'txt-sec';
  const stam = p.stamina ?? 92;
  const persuade = futureLevel(p) !== 'CALM' && !talkBlocked(p);
  const complain = p.unhappy && !wantsOut(p);
  return `${head}
    <div class="tb-cond num">
      <span class="txt-sec">${L('Kondisi', 'Today')} <b>${ratingValue(effRating(p))}</b></span>
      <span class="tb-cond-stam"><span class="txt-sec">Stamina ${stam}%</span>${statBar(stam, 'auto', `Stamina ${p.baseName}`)}</span>
      <span class="${moraleCls}">${mb.txt}</span>
    </div>
    <div class="tb-field">
      <span class="tb-lbl">${L('Mainkan di', 'Play him at')}</span>
      <div class="tb-seg tb-seg-lanes" role="group" aria-label="${L('Mainkan di', 'Play him at')}">
        ${ROLES.map((r, i) => {
          const f = fitText(p, r);
          return `<button type="button" class="tb-seg-btn tb-fit-${f.cls} ${slot === i ? 'active' : ''}" data-action="tb-move" data-to="${i}" aria-pressed="${slot === i}" title="${r}: ${f.text}">${r}<small>${f.cls === 'natural' ? icon('check', 11) : f.text}</small></button>`;
        }).join('')}
        <button type="button" class="tb-seg-btn ${slot >= LANES ? 'active' : ''}" data-action="tb-move" data-to="99" aria-pressed="${slot >= LANES}">${L('Bangku', 'Bench')}</button>
      </div>
    </div>
    <label class="tb-field"><span class="tb-lbl">${L('Latihan individu', 'Individual training')}</span>
      <select class="form-input tb-select" data-tb-focus="${p.id}">${INDIV_FOCUSES.map((f) => `<option value="${f.id}" ${(p.indivFocus ?? 'NONE') === f.id ? 'selected' : ''}>${stripEmoji(L(f.idName, f.enName))}</option>`).join('')}</select>
    </label>
    ${profile(`
      <button type="button" class="btn-sm" data-action="dash-open-player" data-slot="${slot}">${L('Profil', 'Profile')}</button>
      ${
        persuade
          ? `<button type="button" class="btn-sm dt-act-warn" data-action="future-open" data-player-id="${p.id}">${L('Bujuk', 'Persuade')}</button>`
          : complain
            ? `<button type="button" class="btn-sm dt-act-warn" data-action="squad-talk" data-slot="${slot}">${L('Tanggapi keluhan', 'Answer complaint')}</button>`
            : `<button type="button" class="btn-sm" data-action="chat-open-player" data-player-id="${p.id}">${L('Ajak bicara', 'Talk')}</button>`
      }
      ${p.contract?.isLoan ? '' : `<button type="button" class="btn-sm" data-action="squad-renew" data-slot="${slot}">${L('Perpanjang', 'Renew')}</button>${listButton(p)}`}
      ${slot >= LANES && squadCount() > LANES && !p.contract?.isLoan ? `<button type="button" class="btn-sm" data-action="squad-demote" data-slot="${slot}">${L('Turunkan ke MDL', 'Send to MDL')}</button>` : ''}`)}`;
}

function lineupPane(): string {
  const subs = STATE.roster.slice(LANES).filter(Boolean).length;
  return `
    <div class="tb-pane tb-pane-lineup">
      <div class="tb-map" id="tbMap">
        ${laneMapSvg()}
        ${enemies()}
        ${ROLES.map((_, i) => token(i)).join('')}
      </div>
      <div class="tb-side">
        <section class="tb-box tb-bench" data-bench="1" aria-label="${L('Bangku cadangan dan akademi', 'Bench and academy')}">
          ${renderSubTabs({ groupId: 'tb-bench', activeId: bench, action: 'tb-bench', ariaLabel: L('Pemain di luar lima inti', 'Players outside the five'), tabs: [{ id: 'SUBS', label: L('Cadangan', 'Bench'), count: subs }, { id: 'ACADEMY', label: L('Akademi', 'Academy'), count: academy().length }] })}
          <div class="tb-rows">${benchRows()}</div>
        </section>
        <section class="tb-box tb-card" aria-label="${L('Pemain terpilih', 'Selected player')}">${playerCard()}</section>
      </div>
    </div>`;
}

// ===== Plan =====

const opt = (o: { on: boolean; action: string; data: string; name: string; desc: string; mark?: string }): string => `
  <button type="button" class="tb-opt ${o.on ? 'active' : ''}" data-action="${o.action}" ${o.data} aria-pressed="${o.on}" title="${o.desc}">
    <span class="tb-opt-name">${o.name}${o.mark ?? ''}</span><small>${o.desc}</small>
  </button>`;

function planPane(): string {
  const next = getNextUserMatch();
  const match = next ? getTacticalMatchup(STATE.stance, next.opp.style) : null;
  const ratings = calcUserTeamStats().roleRatings;
  const cur = PHASES.find((x) => x.key === phase)!;
  const fam = (k: keyof Familiarity): number => Math.round(STATE.fam[k]);
  const chosen = (k: PlanCategory): string => {
    const o = GAMEPLAN_OPTS[k].find((x) => x.id === STATE.plan[k]);
    return o ? stripEmoji(L(o.idName, o.enName)) : '–';
  };
  return `
    <div class="tb-block">
      <div class="tb-block-head"><span class="tb-lbl">${L('Gaya main', 'Style')}</span>${
        next && match ? `<span class="${match.bonus > 1 ? 'txt-win' : match.bonus < 0 ? 'txt-loss' : 'txt-sec'}">${L('Lawan', 'Against')} ${next.opp.short}: ${match.bonus > 0 ? '+' : ''}${match.bonus.toFixed(1)}</span>` : ''
      }</div>
      <div class="tb-opts tb-opts-2">${STYLES_ARR.map((s) => opt({ on: STATE.stance === s, action: 'tac-stance', data: `data-stance="${s}"`, name: t('styles')[s].name, desc: t('styles')[s].desc })).join('')}</div>
    </div>
    <div class="tb-block">
      <div class="tb-block-head"><span class="tb-lbl">${L('Fokus lane', 'Focus lane')}</span></div>
      <div class="tb-seg">${ROLES.map((r) => `<button type="button" class="tb-seg-btn ${STATE.focusRole === r ? 'active' : ''}" data-action="tac-focus" data-role="${r}" aria-pressed="${STATE.focusRole === r}">${r}<small class="num">${Math.round(ratings[r] ?? 0) || '–'}</small></button>`).join('')}</div>
    </div>
    <div class="tb-block tb-grow">
      <div class="tb-phases" role="tablist" aria-label="${L('Fase permainan', 'Game phases')}">
        ${PHASES.map(
          (x) => `<button type="button" role="tab" class="tb-phase ${x.key === phase ? 'active' : ''}" aria-selected="${x.key === phase}" tabindex="${x.key === phase ? 0 : -1}" data-action="tb-phase" data-phase="${x.key}">
            <span class="tb-phase-name">${L(x.id, x.en)}</span><span class="tb-phase-pick">${chosen(x.key)}</span>${statBar(fam(x.fam), fam(x.fam) >= 75 ? 'win' : fam(x.fam) >= 50 ? 'info' : 'warn', L('Pemahaman tim', 'Team familiarity'))}
          </button>`
        ).join('')}
      </div>
      <p class="tb-hint num">${cur.time}. ${L(`Pemahaman tim ${fam(cur.fam)}%, naik lewat latihan.`, `Team familiarity ${fam(cur.fam)}%, grows in training.`)}</p>
      <div class="tb-opts">${GAMEPLAN_OPTS[phase].map((o) => opt({ on: STATE.plan[phase] === o.id, action: 'tac-plan', data: `data-cat="${phase}" data-opt="${o.id}"`, name: stripEmoji(L(o.idName, o.enName)), desc: stripEmoji(L(o.idDesc, o.enDesc)) })).join('')}</div>
    </div>`;
}

// ===== Instructions per lane =====

function instructionLane(): number {
  const slot = selected() ? slotOf(selected()!.id) : 0;
  return slot >= 0 && slot < LANES ? slot : 0;
}

function instrPane(): string {
  const active = userInstructions();
  const next = getNextUserMatch();
  const canRead = Boolean(next) && STATE.scout + staffMatchPrepBonus() >= READ_LEVEL;
  const theirs = next && canRead ? teamInstructions(next.opp) : null;
  const opp = next ? getMatchStarters(next.opp) : [];
  const est = opp.map((p) => (p ? estOvr(p) : 0));
  const star = est.length ? est.indexOf(Math.max(...est)) : -1;
  const lane = instructionLane();
  const role = ROLES[lane];
  const chosen = STATE.playerInstructions?.[role] ?? 'AUTO';
  const fit = (i: number, d: (typeof active)[number]): string => {
    const v = instructionFit(STATE.roster[i], d);
    return v >= 2 ? `<span class="txt-win">${L('Sangat cocok', 'Great fit')}</span>` : v >= -1 ? `<span class="txt-sec">${L('Cocok', 'Fits')}</span>` : `<span class="${v >= -4 ? 'txt-warn' : 'txt-loss'}">${v >= -4 ? L('Kurang cocok', 'Poor fit') : L('Tidak cocok', 'Misfit')}</span>`;
  };
  const duel = (i: number): string => {
    const o = theirs?.[i];
    if (!o) return '';
    return active[i].beats === o.id ? `<span class="txt-win">${L('Menang duel', 'Wins duel')}</span>` : o.beats === active[i].id ? `<span class="txt-loss">${L('Kalah duel', 'Loses duel')}</span>` : `<span class="txt-muted">${L('Imbang', 'Even')}</span>`;
  };
  return `
    <div class="tb-block">
      <div class="tb-lanes" role="tablist" aria-label="${L('Lane', 'Lane')}">
        ${ROLES.map((r, i) => {
          const p = STATE.roster[i];
          return `<button type="button" role="tab" class="tb-lane-row ${i === lane ? 'active' : ''}" aria-selected="${i === lane}" data-action="tb-select" data-player-id="${p?.id ?? ''}" ${p ? '' : 'disabled'}>
            ${roleTag(r)}<span class="tb-row-name">${p?.baseName ?? L('Kosong', 'Empty')}</span>
            <span class="tb-lane-instr">${instructionName(active[i])}${(STATE.playerInstructions?.[r] ?? 'AUTO') === 'AUTO' ? ` <span class="txt-muted">${L('(staf)', '(staff)')}</span>` : ''}</span>
            <span class="tb-lane-fit">${duel(i) || fit(i, active[i])}</span>
          </button>`;
        }).join('')}
      </div>
    </div>
    <div class="tb-block tb-grow">
      <div class="tb-block-head"><span class="tb-lbl">${L(`Tugas ${STATE.roster[lane]?.baseName ?? role}`, `${STATE.roster[lane]?.baseName ?? role}'s job`)}</span>${theirs?.[lane] ? `<span class="txt-sec">${L('Lawan', 'Opponent')}: ${instructionName(theirs[lane])}</span>` : ''}</div>
      <div class="tb-opts">
        ${opt({ on: chosen === 'AUTO', action: 'pi-set', data: `data-role="${role}" data-instr="AUTO"`, name: L('Serahkan ke staf', 'Leave it to the staff'), desc: L(`Staf memilih yang paling cocok: ${instructionName(active[lane])}.`, `The staff pick the best fit: ${instructionName(active[lane])}.`) })}
        ${instructionsFor(role)
          .map((d) => opt({ on: chosen === d.id, action: 'pi-set', data: `data-role="${role}" data-instr="${d.id}"`, name: instructionName(d), mark: ` <span class="tb-opt-fit">${fit(lane, d)}</span>`, desc: `${instructionDesc(d)} ${L('Mengalahkan', 'Beats')} ${instructionName(getInstruction(d.beats)!)}.` }))
          .join('')}
      </div>
    </div>
    <div class="tb-block">
      <div class="tb-block-head"><span class="tb-lbl">${L('Tekan pemain lawan', 'Press an opponent')}${next ? ` (${next.opp.short})` : ''}</span></div>
      ${
        next
          ? `<div class="tb-seg tb-seg-wrap"><button type="button" class="tb-seg-btn ${STATE.oppTarget ? '' : 'active'}" data-action="pi-target" data-role="NONE" aria-pressed="${!STATE.oppTarget}">${L('Tidak ada', 'Nobody')}</button>${ROLES.map((r, i) => `<button type="button" class="tb-seg-btn ${STATE.oppTarget === r ? 'active' : ''}" data-action="pi-target" data-role="${r}" aria-pressed="${STATE.oppTarget === r}">${opp[i]?.baseName ?? r}${i === star ? ` ${icon('star', 11)}` : ''}</button>`).join('')}</div>
             <p class="tb-hint">${canRead ? L('Bintang menandai pemain terbaik mereka. Menekannya paling menguntungkan.', 'The star marks their best player. Pressing him pays most.') : L('Tugas lawan belum terbaca. Tambah sesi bedah rekaman atau perkuat analis.', 'Their jobs are unknown. Add video sessions or a better analyst.')}</p>`
          : `<p class="tb-hint">${L('Belum ada lawan berikutnya.', 'No next opponent yet.')}</p>`
      }
    </div>`;
}

// ===== Page =====

export function renderTacticsTab(): string {
  const stats = calcUserTeamStats();
  const quota = checkImportQuota(STATE.roster);
  const empty = emptyLanes();
  const active: Pane = pane === 'LINEUP' ? side : pane;
  const tabs = (ids: Pane[], id: Pane, action: string, group: string): string =>
    renderSubTabs({ groupId: group, activeId: id, action, ariaLabel: L('Bagian taktik', 'Tactics sections'), tabs: ids.map((x) => ({ id: x, label: { LINEUP: L('Susunan', 'Line-up'), PLAN: L('Rencana tim', 'Team plan'), INSTR: L('Tugas pemain', 'Player jobs') }[x] })) });
  const note = message || (empty.length ? L(`Lane ${empty.join(', ')} kosong. Seret pemain ke sana atau pakai Susun otomatis.`, `Nobody plays ${empty.join(', ')}. Drag someone there or use Auto pick.`) : L('Seret pemain untuk memindahkannya. Klik untuk mengatur satu pemain.', 'Drag a player to move him. Click to manage one player.'));
  const cls = message || empty.length ? 'txt-warn' : 'txt-sec';
  message = '';
  return `
    <section class="tb" data-pane="${pane}">
      <header class="tb-head">
        <h1 class="page-title">${L('Taktik', 'Tactics')}</h1>
        <p class="tb-note ${cls}" role="status">${note}</p>
        <div class="tb-metrics num">
          <span><span class="txt-sec">${t('power')}</span> ${ratingValue(stats.total)}</span>
          <span><span class="txt-sec">Chemistry</span> <b>${STATE.teamChemistry ?? 72}%</b></span>
          <span class="${quota.ok ? '' : 'txt-loss'}"><span class="txt-sec">${L('Asing', 'Imports')}</span> <b>${quota.starterForeign}/2</b></span>
          <button type="button" class="btn-sm" data-action="tb-auto">${icon('zap', 13)} ${L('Susun otomatis', 'Auto pick')}</button>
        </div>
      </header>
      <div class="tb-switch">${tabs(['LINEUP', 'PLAN', 'INSTR'], pane, 'tb-pane', 'tb-pane')}</div>
      <div class="tb-body">
        ${lineupPane()}
        <div class="tb-pane tb-pane-plan tb-box">
          <div class="tb-plan-tabs">${tabs(['PLAN', 'INSTR'], active, 'tb-side', 'tb-side')}</div>
          <div class="tb-plan-body">${active === 'PLAN' ? planPane() : instrPane()}</div>
        </div>
      </div>
    </section>`;
}

function move(from: number, to: number): void {
  const r = movePlayer(from, to);
  if (!r.ok && r.reason) message = stripEmoji(r.reason);
  if (r.ok) void autoSaveCareer();
  requestRender();
}

// ===== Drag and drop (mouse, pen and touch) =====

interface Drag {
  from: number;
  x: number;
  y: number;
  ghost: HTMLElement | null;
  el: HTMLElement;
}
let drag: Drag | null = null;
let justDragged = false;
const DRAG_START = 6;

function targetAt(x: number, y: number): { slot: number; el: HTMLElement } | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const tok = el?.closest<HTMLElement>('.tb-token');
  if (tok) return { slot: Number(tok.dataset.slot), el: tok };
  const b = el?.closest<HTMLElement>('[data-bench]');
  if (b && drag && drag.from < LANES) return { slot: 99, el: b };
  // Anywhere on the map: the nearest lane
  const map = el?.closest<HTMLElement>('.tb-map');
  if (!map) return null;
  const near = [...map.querySelectorAll<HTMLElement>('.tb-token')]
    .map((k) => ({ k, r: k.getBoundingClientRect() }))
    .map(({ k, r }) => ({ k, d: Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) }))
    .sort((a, c) => a.d - c.d)[0];
  return near ? { slot: Number(near.k.dataset.slot), el: near.k } : null;
}

function startGhost(d: Drag): void {
  const p = STATE.roster[d.from];
  if (!p) return;
  const g = document.createElement('div');
  g.className = 'tb-ghost';
  g.innerHTML = `${roleTag(p.role)}<b>${p.baseName}</b>`;
  document.body.appendChild(g);
  d.ghost = g;
  d.el.classList.add('tb-lifted');
  const board = document.querySelector('.tb');
  board?.classList.add('tb-dragging');
  document.querySelectorAll<HTMLElement>('.tb-map .tb-token').forEach((k) => {
    const f = fitText(p, ROLES[Number(k.dataset.slot)]);
    k.dataset.drop = f.cls;
    const label = k.querySelector('.tb-fit');
    if (label) label.textContent = f.text;
  });
}

function endDrag(): void {
  drag?.ghost?.remove();
  drag?.el.classList.remove('tb-lifted');
  document.querySelector('.tb')?.classList.remove('tb-dragging');
  document.querySelectorAll('.tb-over').forEach((x) => x.classList.remove('tb-over'));
  drag = null;
}

function bindDrag(): void {
  document.addEventListener('pointerdown', (ev) => {
    const el = (ev.target as HTMLElement | null)?.closest<HTMLElement>('.tb [data-drag]');
    if (!el || ev.button !== 0) return;
    justDragged = false;
    drag = { from: Number(el.dataset.drag), x: ev.clientX, y: ev.clientY, ghost: null, el };
  });
  document.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < DRAG_START) return;
      startGhost(drag);
    }
    if (!drag.ghost) return;
    drag.ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px)`;
    const over = targetAt(ev.clientX, ev.clientY)?.el ?? null;
    document.querySelectorAll('.tb-over').forEach((x) => x !== over && x.classList.remove('tb-over'));
    over?.classList.add('tb-over');
  });
  document.addEventListener('pointerup', (ev) => {
    if (!drag) return;
    const { from, ghost } = drag;
    const to = ghost ? targetAt(ev.clientX, ev.clientY) : null;
    const id = STATE.roster[from]?.id ?? null;
    endDrag();
    if (!ghost) return;
    justDragged = true;
    // The click that follows a drag must not select anything
    setTimeout(() => (justDragged = false), 0);
    if (!to || to.slot === from) return;
    selectedId = id;
    move(from, to.slot);
  });
  document.addEventListener('pointercancel', endDrag);
}

let ready = false;
export function initTacticsBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'tb-select': (el) => {
      if (justDragged || !el.dataset.playerId) return;
      selectedId = el.dataset.playerId;
      requestRender();
    },
    'tb-move': (el) => {
      const p = selected();
      if (p) move(slotOf(p.id), Number(el.dataset.to));
    },
    'tb-auto': () => {
      autoLineup();
      void autoSaveCareer();
      requestRender();
    },
    'tb-bench': (el) => {
      bench = el.dataset.tabId as BenchTab;
      requestRender();
    },
    'tb-phase': (el) => {
      phase = el.dataset.phase as PlanCategory;
      requestRender();
    },
    'tb-side': (el) => {
      side = el.dataset.tabId as typeof side;
      requestRender();
    },
    'tb-pane': (el) => {
      pane = el.dataset.tabId as Pane;
      if (pane !== 'LINEUP') side = pane;
      requestRender();
    }
  });
  if (typeof document === 'undefined') return;
  document.addEventListener('change', (ev) => {
    const el = ev.target as HTMLSelectElement | null;
    const p = el?.dataset?.tbFocus ? STATE.roster.find((x) => x?.id === el.dataset.tbFocus) : null;
    if (!el || !p) return;
    p.indivFocus = el.value as IndivFocusId;
    void autoSaveCareer();
    requestRender();
  });
  bindDrag();
}
