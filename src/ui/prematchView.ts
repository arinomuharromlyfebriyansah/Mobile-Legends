import type { ActiveMatchState, Familiarity, PlanCategory, Player, Role, TacticalStyle } from '../types';
import { L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { ROLES, STYLES_ARR } from '../data/rosters';
import { GAMEPLAN_OPTS, INDIV_TALKS, INTER_TALKS, optLabel, PRE_TALKS } from '../data/tactics';
import { counterOption, getStaffAdvice, type AdviceChange } from '../engine/gameplanAdvice';
import { ensureSeasonalPatch } from '../engine/heroDraft';
import { deliverIndivTalk, deliverInterTalk, deliverPreTalk, liveChangeFocus, liveChangePlan, liveChangeStance, swapStarterInMatch } from '../engine/liveMatch';
import { checkImportQuota, natFlag, validateSwapImportQuota } from '../engine/ovr';
import { getMatchStarters } from '../engine/playerPerformance';
import { guessFor, opponentReport, type Sure } from '../engine/oppReport';
import { estOvr } from '../engine/scouting';
import { laneRead, powerRead } from '../engine/oppScout';
import { guessLine, sureText } from './staffNotesView';
import { playerDuel, playerDuelHead } from './matchCharts';
import { calcUserTeamStats, effRating, evalPhaseMatchup, getTacticalMatchup, moraleBadge } from '../engine/team';
import { talkQuote } from '../engine/teamTalk';
import { playerPhoto } from './components/packImage';
import { ratingValue, roleTag, statBar } from './components/primitives';
import { teamPlate } from './components/scoreboard';
import { renderSubTabs } from './components/tabs';
import { renderTile } from './components/tile';
import { exPlayerNote } from './dramaView';
import { registerActions } from './events';
import { icon, stripEmoji, type IconName } from './icons';

/**
 * Before the match, on one screen: both clubs, then the three decisions side by side in the order they
 * are made (who plays, how, and what to say). What we know about the opponent stands next to the choice
 * it matters for. Anything with more detail opens inside its own column, never below it.
 */

type Pane = 'LINEUP' | 'PLAN' | 'TALK';
type PlanRow = 'stance' | 'focus' | PlanCategory;

/** Small screens show one column at a time. */
let pane: Pane = 'LINEUP';
let swapping: number | null = null;
let editing: PlanRow | null = null;
let talkTo: 'TEAM' | 'ONE' = 'TEAM';
let talkSlot = 0;
let openFor = '';

/** A new match, game or break starts with every panel closed. */
export function resetPanels(m: ActiveMatchState): void {
  const key = `${STATE.calDay}:${m.label}:${m.phase}:${m.gameNum}`;
  if (openFor === key) return;
  openFor = key;
  pane = 'LINEUP';
  swapping = null;
  editing = null;
  talkTo = 'TEAM';
  talkSlot = 0;
}

const PANES: [Pane, string, string][] = [
  ['LINEUP', 'Susunan', 'Line-up'],
  ['PLAN', 'Rencana', 'Plan'],
  ['TALK', 'Arahan', 'Team talk']
];

export interface Panel {
  title: string;
  iconName: IconName;
  action: string;
  body: string;
}

const club = (name: string): string => name.replace(/ \(S\d+\)$/, '');
const verdict = (bonus: number): string =>
  bonus > 0 ? `<em class="txt-win">${L('Unggul', 'We win this')}</em>` : bonus < 0 ? `<em class="txt-loss">${L('Kalah', 'We lose this')}</em>` : `<em>${L('Imbang', 'Even')}</em>`;

// ===== Both clubs =====

function matchTile(m: ActiveMatchState, power: number): string {
  const tac = getTacticalMatchup(STATE.stance, m.enemyPlan.stance);
  const styles = t('styles');
  return renderTile({
    title: `${L('Persiapan laga', 'Pre-match briefing')} · ${m.label} (Bo${m.bestOf})`,
    iconName: 'megaphone',
    size: 'full',
    accent: 'club',
    cls: 'pm-top',
    action: `
      <span class="pm-meta" title="${stripEmoji(L(m.mapMechanic.descId, m.mapMechanic.descEn))}">${icon('map', 13)} <b>${L(m.mapMechanic.nameId, m.mapMechanic.nameEn)}</b></span>
      <span class="pm-meta">${icon('flask', 13)} ${ensureSeasonalPatch().version}</span>
      <span class="pm-meta">Coach: <b>${STATE.coach?.name ?? '–'}</b></span>
<span class="tag" title="${L('Naik lewat sesi bedah rekaman di Kalender. Makin tinggi, makin tepat perkiraan analis.', 'Grows with video sessions in the Calendar. The higher, the better the analyst reads them.')}">${icon('eye', 12)} Scouting <span class="num">${STATE.scout}%</span></span>`,
    body: `
      <div class="pm-board">
        <div>${teamPlate({ teamId: 'USER', nameHtml: club(m.uTeam.name), side: 'u' })}</div>
        <div class="score-num sb-vs">VS</div>
        <div>${teamPlate({ teamId: m.opp.id, nameHtml: `<button type="button" class="link-btn match-opp-link" data-action="match-open-club" data-club="${m.opp.id}" data-subtab="TACTICS">${club(m.opp.name)}</button>`, side: 'o' })}</div>
        <div class="pm-under num">${t('power')} ${ratingValue(power)} · ${styles[STATE.stance].name}</div>
        <div class="pm-under"><span class="tag ${tac.bonus > 0 ? 'green' : tac.bonus < 0 ? 'red' : ''}">${stripEmoji(tac.note)}</span></div>
        <div class="pm-under pm-under-o num">${t('power')} ± ${ratingValue(powerRead(m.opp))} · ${styles[m.enemyPlan.stance].name}</div>
      </div>`
  });
}

// ===== Who plays =====

/** Between games the last game of our players says more than the men opposite. */
export function lineup(m: ActiveMatchState, between = false): Panel {
  const mine = calcUserTeamStats().roleRatings;
  const their = getMatchStarters(m.opp);
  const subs = STATE.roster.map((p, i) => ({ p, i })).filter((x): x is { p: Player; i: number } => Boolean(x.p && x.i >= 5));
  const quota = checkImportQuota(STATE.roster);
  const picked = swapping === null ? null : STATE.roster[swapping];
  const rows = ROLES.map((role, i) => {
    const p = STATE.roster[i];
    const opp = their[i];
    const a = Math.round(mine[role] ?? 0);
    const b = Math.round(laneRead(m.opp, role));
    const name = opp?.baseName ?? m.opp.rosterNames?.[i]?.split(':')[1] ?? '–';
    const stam = p?.stamina ?? 92;
    const mood = moraleBadge(p?.morale ?? 74);
    const moodCls = { green: 'txt-win', cyan: 'txt-info', gold: 'txt-warn', red: 'txt-loss' }[mood.cls] ?? 'txt-sec';
    const can = Boolean(p && subs.length);
    if (between) {
      const last = m.lastGame?.pStats?.find((x) => x.name === p?.baseName);
      const bar = `<span class="pd-stam num" title="Stamina ${stam}%, ${mood.txt}">${statBar(stam, 'auto', `Stamina ${p?.baseName ?? ''}`)}${stam}%</span>`;
      return `
      <li>
        <button type="button" class="pm-duel pd ${swapping === i ? 'active' : ''}" data-action="pm-swap" data-slot="${i}" aria-pressed="${swapping === i}" ${can ? '' : 'disabled'} title="${can ? L(`Ganti ${p!.baseName}`, `Replace ${p!.baseName}`) : ''}">
          ${playerDuel(role, p?.baseName ?? L('Kosong', 'Empty'), last, m.lastGame?.oppPStats?.[i], p ? bar : '')}
        </button>
      </li>`;
    }
    return `
      <li>
        <button type="button" class="pm-duel ${swapping === i ? 'active' : ''}" data-action="pm-swap" data-slot="${i}" aria-pressed="${swapping === i}" ${can ? '' : 'disabled'} title="${can ? L(`Ganti ${p!.baseName}`, `Replace ${p!.baseName}`) : ''}">
          ${roleTag(role)}
          <span class="pm-man">${p ? `${natFlag(p.nationality)}${playerPhoto(p.baseName, 26)}` : ''}<b>${p?.baseName ?? L('Kosong', 'Empty')}</b></span>
          <span class="pm-cond"><span class="pm-stam num">${statBar(stam, 'auto', `Stamina ${p?.baseName ?? ''}`)}${stam}%</span><span class="${moodCls}">${mood.txt}</span></span>
          <span class="pm-num">${a ? ratingValue(a) : '–'}</span>
          <span class="pm-vs">vs</span>
          <span class="pm-num">${ratingValue(b)}</span>
          <span class="pm-foe">${name}</span>
        </button>
      </li>`;
  }).join('');
  const bench = subs
    .map(({ p, i }) => {
      const check = picked && STATE.config.gameType === 'CAREER_S18' ? validateSwapImportQuota(STATE.roster, swapping!, i) : { ok: true, reason: '' };
      const label = `<b>${p.baseName}</b><small>${p.role} <span class="num">${Math.round(effRating(p))}</span>, <span class="num">${p.stamina ?? 92}%</span></small>`;
      return picked
        ? `<button type="button" class="opt-btn pm-sub ${p.role === ROLES[swapping!] ? 'pm-fit' : ''}" data-action="pm-swap-in" data-sub="${i}" ${check.ok ? '' : `disabled title="${stripEmoji(check.reason ?? '')}"`}>${label}</button>`
        : `<span class="pm-sub">${label}</span>`;
    })
    .join('');
  return {
    title: L('Susunan pemain', 'Starting line-up'),
    iconName: 'users',
    action: `<span class="tag ${quota.ok ? 'cyan' : 'red'} num">${L('Asing', 'Imports')} ${quota.starterForeign}/2</span>`,
    body: `
    ${between ? playerDuelHead({ u: m.uTeam.short, o: m.opp.short }) : ''}
    <ul class="pm-duels">${rows}</ul>
    <div class="pm-bench">
      <p>${picked ? L(`Ganti ${picked.baseName} dengan`, `Replace ${picked.baseName} with`) : subs.length ? L('Cadangan. Klik pemain inti untuk menggantinya.', 'Bench. Click a starter to replace him.') : L('Tidak ada cadangan. Promosikan pemain akademi di Taktik.', 'No reserves. Promote an academy player in Tactics.')}</p>
      ${bench ? `<div class="pm-subs">${bench}${picked ? `<button type="button" class="btn-sm pm-cancel" data-action="pm-swap" data-slot="${swapping}">${L('Batal', 'Cancel')}</button>` : ''}</div>` : ''}
    </div>
    ${between ? '' : exPlayerNote(m.opp)}`
  };
}

// ===== How we play =====

interface Choice {
  id: string;
  name: string;
  desc: string;
}
interface PlanLine {
  key: PlanRow;
  label: string;
  /** What we have chosen */
  value: string;
  /** What they do, when we know it or our analyst expects it */
  foe: string;
  foeId?: string;
  /** Set while it is only expected. */
  guess?: Sure;
  bonus: number | null;
  options: Choice[];
  current: string;
  /** The choice the staff would make, and why */
  tip: Choice | null;
  why: string;
}

function planLines(m: ActiveMatchState, advice: AdviceChange[], blind = false): PlanLine[] {
  const ep = m.enemyPlan;
  const styles = t('styles');
  const mine = calcUserTeamStats().roleRatings;
  const lead = (r: Role): number => (mine[r] ?? 0) - laneRead(m.opp, r);
  const gap = (r: Role): string => (Math.abs(lead(r)) < 1 ? L('Menurut perkiraan, lane ini seimbang', 'Our estimate has this lane even') : lead(r) > 0 ? L(`Perkiraan: unggul sekitar ${Math.round(lead(r))} poin`, `Our estimate: ahead by about ${Math.round(lead(r))}`) : L(`Perkiraan: tertinggal sekitar ${Math.round(-lead(r))} poin`, `Our estimate: behind by about ${Math.round(-lead(r))}`));
  const out: PlanLine[] = [];
  const report = blind ? null : opponentReport(m.opp);
  const line = (key: PlanRow, label: string, current: string, options: Choice[], foe: string, bonus: number | null, foeId?: string, guess?: Sure): void => {
    const c = advice.find((x) => x.kind === key);
    const tip = c ? (options.find((o) => o.id === c.to) ?? null) : null;
    const why = !c ? '' : c.kind === 'focus' ? gap(c.to) : L(`unggul lawan ${foe}`, `beats ${foe}`);
    out.push({ key, label, value: options.find((o) => o.id === current)?.name ?? current, foe, foeId, guess, bonus, options, current, tip, why });
  };
  line('stance', L('Gaya main', 'Style'), STATE.stance, STYLES_ARR.map((s) => ({ id: s, name: styles[s].name, desc: styles[s].desc })), blind ? '' : styles[ep.stance].name, blind ? null : getTacticalMatchup(STATE.stance, ep.stance).bonus);
  line('focus', L('Fokus lane', 'Focus lane'), STATE.focusRole, ROLES.map((r) => ({ id: r, name: r, desc: gap(r) })), '', null);
  const phases: [PlanCategory, string, string][] = [
    ['early', 'Fase awal', 'Early'],
    ['mid', 'Fase tengah', 'Mid'],
    ['late', 'Fase akhir', 'Late'],
    ['turtle', 'Turtle', 'Turtle'],
    ['lord', 'Lord', 'Lord']
  ];
  phases.forEach(([key, id, en]) => {
    const g = guessFor(report, key);
    line(key, L(id, en), STATE.plan[key], GAMEPLAN_OPTS[key].map((o) => ({ id: o.id, name: stripEmoji(L(o.idName, o.enName)), desc: stripEmoji(L(o.idDesc, o.enDesc)) })), g ? stripEmoji(optLabel(key, g.id)) : '', null, g?.id, g?.sure);
  });
  return out;
}

function planChoices(m: ActiveMatchState, x: PlanLine): Panel {
  const beats = (id: string): boolean => {
    if (!x.foe) return false;
    if (x.key === 'stance') return getTacticalMatchup(id as TacticalStyle, m.enemyPlan.stance).bonus > 1;
    if (x.key === 'focus' || !x.foeId) return false;
    if (x.key === 'early' || x.key === 'mid' || x.key === 'late') return counterOption(x.key, x.foeId) === id;
    return evalPhaseMatchup(x.key, id, x.foeId).bonus > 0;
  };
  return {
    title: x.label,
    iconName: 'map',
    action: `<button type="button" class="btn-sm" data-action="pm-edit" data-row="">${icon('chevronLeft', 13)} ${L('Semua rencana', 'Whole plan')}</button>`,
    body: `
    <p class="pm-note">${x.guess ? guessLine(m.opp, x.guess, x.foe) : x.foe ? L(`${club(m.opp.name)} memilih ${x.foe}.`, `${club(m.opp.name)} go for ${x.foe}.`) : x.key === 'focus' ? L('Roam dan Mid lebih sering membantu lane ini.', 'Roam and Mid help this lane more often.') : L('Pilihan mereka belum terbaca.', 'We do not know their choice.')}</p>
    <div class="pm-choices">
      ${x.options
        .map(
          (o) => `
        <button type="button" class="opt-btn pm-choice ${o.id === x.current ? 'active' : ''}" data-action="pm-set" data-row="${x.key}" data-value="${o.id}" aria-pressed="${o.id === x.current}">
          <b>${o.name}${beats(o.id) ? `<em class="txt-win">${x.guess ? L('Mengalahkan perkiraan itu', 'Beats that guess') : L('Mengalahkan pilihan mereka', 'Beats their choice')}</em>` : x.tip?.id === o.id ? `<em class="txt-win">${L('Saran staf', 'Staff pick')}</em>` : ''}</b>
          ${o.desc ? `<small>${o.desc}</small>` : ''}
        </button>`
        )
        .join('')}
    </div>`
  };
}

function drilled(key: PlanRow): string {
  if (key === 'stance' || key === 'focus') return '';
  const fam = Math.round(STATE.fam[(key === 'turtle' || key === 'lord' ? 'obj' : key) as keyof Familiarity]);
  return `<span title="${L('Pemahaman tim', 'How well drilled')}" class="num pm-drill">${statBar(fam, 'auto', L('Pemahaman tim', 'How well drilled'))}${fam}%</span>`;
}

/** `blind`: once a game has been played nobody knows whether they keep their plan, so we show how well ours is drilled. */
export function plan(m: ActiveMatchState, blind = false): Panel {
  const advice = blind ? [] : getStaffAdvice(m);
  const lines = planLines(m, advice, blind);
  const open = lines.find((x) => x.key === editing);
  if (open) return planChoices(m, open);
  return {
    title: L('Rencana main', 'Gameplan'),
    iconName: 'map',
    action: blind
      ? `<span class="txt-sec">${L('Pemahaman tim', 'How well drilled')}</span>`
      : advice.length
        ? `<button type="button" class="btn-sm" data-action="match-apply-advice">${icon('check', 13)} ${L(`Pakai ${advice.length} saran staf`, `Use ${advice.length} staff ${advice.length === 1 ? 'tip' : 'tips'}`)}</button>`
        : `<span class="tag green">${icon('check', 12)} ${L('Staf setuju', 'Staff agree')}</span>`,
    body: `
    <ul class="pm-plan">
      ${lines
        .map(
          (x) => `
        <li>
          <button type="button" class="pm-line" data-action="pm-edit" data-row="${x.key}" ${x.why ? `title="${L('Saran staf', 'Staff')}: ${x.tip?.name}, ${x.why}"` : ''}>
            <span class="pm-key">${x.label}</span>
            <span class="pm-our"><b>${x.value}</b>${x.tip ? `<small class="pm-tip">${L('Staf', 'Staff')}: ${x.tip.name}</small>` : ''}</span>
            <span class="pm-their">${blind ? drilled(x.key) : x.guess ? `<span class="pm-guess">${L('mungkin', 'maybe')} ${x.foe}</span><em class="${x.guess === 'HIGH' ? 'txt-win' : x.guess === 'FAIR' ? '' : 'txt-warn'}">${sureText(x.guess)}</em>` : x.foe ? `<span>${L('lawan', 'v')} ${x.foe}</span>${x.bonus === null ? '' : verdict(x.bonus)}` : ''}</span>
            ${icon('chevronRight', 14)}
          </button>
        </li>`
        )
        .join('')}
    </ul>`
  };
}

// ===== What to say =====

function reactions(list: ActiveMatchState['preTalkReactions']): string {
  return `
    <ul class="pm-reacts">
      ${list
        .map((r) => {
          const now = STATE.roster.find((p) => p?.baseName === r.name)?.morale;
          return `
        <li>
          ${roleTag(r.slot)}
          <span><b>${r.name}</b>${r.moodTxt ? `<small title="${r.moodTxt.replace(/"/g, '&quot;')}">${r.moodTxt}</small>` : ''}</span>
          ${now === undefined ? '<span></span>' : `<span class="pm-mor num">${statBar(now, 'auto', `Morale ${r.name}`)}${Math.round(now)}</span>`}
          <span class="num ${r.delta > 0 ? 'txt-win' : r.delta < 0 ? 'txt-loss' : ''}" title="Morale">${r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}${Math.abs(r.delta)}${r.extra ? `<small>${r.extra}</small>` : ''}</span>
        </li>`;
        })
        .join('')}
    </ul>`;
}

export function talk(m: ActiveMatchState, between = false): Panel {
  const teamDone = between ? m.interTalkDone : m.preTalkDone;
  const oneDone = between ? m.interIndivUsed : m.indivTalkUsed;
  const said = between ? m.interTalkReactions : m.preTalkReactions;
  const talks = between ? INTER_TALKS[m.uScore > m.oScore ? 'LEADING' : m.uScore < m.oScore ? 'TRAILING' : 'TIED'] : PRE_TALKS;
  const one = talkTo === 'ONE' && !oneDone;
  const p = STATE.roster[talkSlot] ?? STATE.roster.find(Boolean);
  const slot = p ? STATE.roster.indexOf(p) : 0;
  const tab = (id: 'TEAM' | 'ONE', label: string): string => `<button type="button" class="btn-sm pm-seg ${(one ? 'ONE' : 'TEAM') === id ? 'active' : ''}" data-action="pm-talk-to" data-to="${id}" aria-pressed="${(one ? 'ONE' : 'TEAM') === id}">${label}</button>`;
  const body = one
    ? `
      <p class="pm-note">${L('Hanya satu pemain setiap kali.', 'One player at a time only.')}</p>
      <div class="pm-people">
        ${STATE.roster
          .map((x, i) => (x ? `<button type="button" class="opt-btn pm-person ${i === slot ? 'active' : ''}" data-action="pm-talk-slot" data-slot="${i}" aria-pressed="${i === slot}"><b>${x.baseName}</b><small>Morale <span class="num ${(x.morale ?? 74) < 45 ? 'txt-loss' : ''}">${Math.round(x.morale ?? 74)}</span></small></button>` : ''))
          .join('')}
      </div>
      <div class="pm-choices">
        ${INDIV_TALKS.map((tk) => {
          const note = tk.id === 'CHAL' ? L('Paling membakar, tetapi menjatuhkan pemain yang moralnya rendah.', 'The strongest push, but it crushes a player with low morale.') : tk.id === 'RELAX' ? L('Moralnya naik dan staminanya pulih sedikit.', 'Lifts his morale and gives back a little stamina.') : L('Aman untuk siapa pun.', 'Safe with anybody.');
          return `<button type="button" class="opt-btn pm-choice" data-action="pm-talk-one" data-between="${between ? 1 : 0}" data-talk-id="${tk.id}" data-slot="${slot}"><b>${stripEmoji(L(tk.idName, tk.enName))} ${p?.baseName ?? ''}</b><small>${note}</small></button>`;
        }).join('')}
      </div>`
    : teamDone
      ? reactions(said)
      : `
      <div class="pm-choices">
        ${talks.map((tk) => `<button type="button" class="opt-btn pm-choice" data-action="pm-talk-team" data-between="${between ? 1 : 0}" data-talk-id="${tk.id}"><b>${L(tk.idName, tk.enName)}</b><small>${talkQuote(m, tk)}</small></button>`).join('')}
      </div>
      ${oneDone ? reactions(said) : ''}`;
  return {
    title: between ? L('Arahan', 'Team talk') : L('Arahan sebelum laga', 'Team talk'),
    iconName: 'message',
    action: oneDone
      ? `<span class="txt-sec">${teamDone ? L('Perubahan morale', 'Morale change') : L('Opsional', 'Optional')}</span>`
      : `<div class="pm-segs" role="group" aria-label="${L('Bicara kepada', 'Talk to')}">${tab('TEAM', L('Satu tim', 'The team'))}${tab('ONE', L('Satu pemain', 'One player'))}</div>`,
    body
  };
}

// ===== Page =====

export function renderPreMatch(m: ActiveMatchState): string {
  resetPanels(m);
  const col = (id: Pane, x: Panel): string => renderTile({ ...x, size: 'full', cls: `pm-col ${pane === id ? 'pm-shown' : ''}` });
  return `
    <div class="pm">
      ${matchTile(m, calcUserTeamStats().total)}
      <div class="pm-tabs">${renderSubTabs({ groupId: 'prematch', activeId: pane, action: 'pm-pane', ariaLabel: L('Persiapan laga', 'Match preparation'), tabs: PANES.map(([id, idName, en]) => ({ id, label: L(idName, en) })) })}</div>
      <div class="pm-cols">${col('LINEUP', lineup(m))}${col('PLAN', plan(m))}${col('TALK', talk(m))}</div>
      <div class="pm-go">
        <button type="button" class="btn-sm" data-action="match-quick-draft">${icon('zap', 14)} ${L('Draft otomatis & main', 'Auto-draft & play')}</button>
        <button type="button" class="btn-primary" data-action="match-enter-draft">${icon('target', 15)} ${L('Lanjut ke draft hero', 'Go to hero draft')}</button>
      </div>
    </div>`;
}

const focusOn = (selector: string): void => document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });

let ready = false;
export function initPrematchBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'pm-pane': (el) => {
      pane = el.dataset.tabId as Pane;
      requestRender();
    },
    'pm-swap': (el) => {
      const slot = Number(el.dataset.slot);
      swapping = swapping === slot ? null : slot;
      requestRender();
      focusOn(swapping === null ? `.pm-duel[data-slot="${slot}"]` : '.pm-sub.pm-fit, .pm-sub');
    },
    'pm-swap-in': (el) => {
      const slot = swapping;
      swapping = null;
      if (slot !== null) swapStarterInMatch(slot, Number(el.dataset.sub));
      requestRender();
      focusOn(`.pm-duel[data-slot="${slot}"]`);
    },
    'pm-edit': (el) => {
      const was = editing;
      editing = (el.dataset.row || null) as PlanRow | null;
      requestRender();
      focusOn(editing ? '.pm-choice.active, .pm-choice' : `.pm-line[data-row="${was}"]`);
    },
    'pm-set': (el) => {
      const row = el.dataset.row as PlanRow;
      const value = el.dataset.value!;
      editing = null;
      if (row === 'stance') liveChangeStance(value as TacticalStyle);
      else if (row === 'focus') liveChangeFocus(value as Role);
      else liveChangePlan(row, value);
      requestRender();
      focusOn(`.pm-line[data-row="${row}"]`);
    },
    'pm-talk-to': (el) => {
      talkTo = el.dataset.to as typeof talkTo;
      requestRender();
      focusOn(`.pm-seg[data-to="${talkTo}"]`);
    },
    'pm-talk-slot': (el) => {
      talkSlot = Number(el.dataset.slot);
      requestRender();
      focusOn(`.pm-person[data-slot="${talkSlot}"]`);
    },
    'pm-talk-team': (el) => (el.dataset.between === '1' ? deliverInterTalk : deliverPreTalk)(el.dataset.talkId!),
    'pm-talk-one': (el) => {
      talkTo = 'TEAM';
      deliverIndivTalk(Number(el.dataset.slot), el.dataset.talkId!, el.dataset.between === '1');
    }
  });
}

