import type { ActiveMatchState, CompGrade, DraftPickSlot, HeroMetaTier, Role, TacticalStyle } from '../types';
import { getLang, L, t } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { getEffectiveMetaTier, getHeroArchetypeLabel, getHeroById, HEROES } from '../data/heroes';
import { ROLES, STYLES_ARR } from '../data/rosters';
import {
  buildDraftSequence,
  delegateDraftToCoach,
  ensureSeasonalPatch,
  getCurrentDraftStep,
  getHeroDraftHints,
  getUsedHeroIds,
  getUserDraftPlayers,
  selectHeroInDraft,
  setDraftRoleFilter,
  setDraftSearch,
  setDraftStance,
  swapDraftRoles
} from '../engine/heroDraft';
import { draftAdvice, poolWarning, STYLE_NAME, type DraftAdvice, type DraftReason } from '../engine/draftAdvisor';
import { beginLiveGame } from '../engine/liveMatch';
import { getMatchStarters } from '../engine/playerPerformance';
import { heroImage } from './components/packImage';
import { roleTag, statBar } from './components/primitives';
import { teamPlate } from './components/scoreboard';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { icon, stripEmoji } from './icons';
import { clubName, headSwitch, paneCls, paneOf, paneTabs, seriesTitle, startPanes } from './matchLayout';

/**
 * The hero draft on one screen. Whose turn it is and all bans stay on top; both line-ups face each other
 * lane by lane beside the hero pool, which is the only thing that scrolls.
 */

let draftBindingsReady = false;
let swapFrom: number | null = null;

export function initDraftBindings(): void {
  if (draftBindingsReady) return;
  draftBindingsReady = true;

  registerActions({
    'draft-stance': (el) => {
      const stance = el.dataset.stance as TacticalStyle | undefined;
      if (stance) setDraftStance(stance);
    },
    // First click takes a hero, the second one names the lane he trades with
    'draft-swap-roles': (el) => {
      const idx = Number(el.dataset.idx);
      if (Number.isNaN(idx)) return;
      const from = swapFrom;
      swapFrom = from === null ? idx : null;
      if (from !== null && from !== idx) swapDraftRoles(from, idx);
      requestRender();
    },
    'draft-delegate': () => {
      delegateDraftToCoach();
    },
    'draft-begin-live': () => {
      beginLiveGame();
    },
    'draft-role-filter': (el) => {
      const role = el.dataset.role as 'ALL' | Role | undefined;
      if (role) setDraftRoleFilter(role);
    },
    'draft-select-hero': (el) => {
      const heroId = el.dataset.heroId;
      if (!heroId) return;
      selectHeroInDraft(heroId);
      // A new turn has new recommendations, and they stand at the top
      document.querySelector('.dr-pool')?.scrollTo({ top: 0 });
    }
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLInputElement | null;
      if (!el || el.dataset?.draftSearch !== '1') return;
      const pos = el.selectionStart ?? el.value.length;
      setDraftSearch(el.value);
      const refreshed = document.getElementById('draftHeroSearch') as HTMLInputElement | null;
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

function tierClass(tier: HeroMetaTier): string {
  if (tier === 'S') return 'tier-s';
  if (tier === 'A') return 'tier-a';
  if (tier === 'B') return 'tier-b';
  return 'tier-c';
}

const gradeTone = (g: CompGrade): string => (g === 'S' || g === 'A' ? 'green' : g === 'B' ? 'cyan' : g === 'C' ? 'gold' : 'red');
const signed = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

type Draft = NonNullable<ActiveMatchState['heroDraft']>;

// ===== On top: whose turn, all bans =====

function bans(ids: string[], side: 'U' | 'O', active: boolean, short: string): string {
  return `
    <ul class="dr-bans dr-bans-${side.toLowerCase()}" aria-label="${`Ban ${short}`}">
      ${Array.from({ length: 5 }, (_, i) => {
        const h = ids[i] ? getHeroById(ids[i]) : null;
        const next = active && i === ids.length;
        return `<li class="${h ? 'dr-ban-full' : ''} ${next ? 'dr-next' : ''}">${h ? `${heroImage(h.name, 20)}<span title="${h.name}">${h.name}</span>` : next ? 'Ban' : '–'}</li>`;
      }).join('')}
    </ul>`;
}

function topTile(m: ActiveMatchState, draft: Draft): string {
  const step = getCurrentDraftStep(draft);
  const patch = ensureSeasonalPatch();
  const mine = step?.side === 'U';
  const seq = buildDraftSequence(draft.firstPickSide);
  const target = draft.enemyCarryTargetBan && !getUsedHeroIds(draft).has(draft.enemyCarryTargetBan) ? getHeroById(draft.enemyCarryTargetBan) : null;
  const turn = draft.completed
    ? L('Draft selesai', 'Draft complete')
    : step?.action === 'BAN'
      ? mine ? L('Pilih hero untuk di-ban', 'Ban a hero') : L(`${m.opp.short} sedang mem-ban`, `${m.opp.short} are banning`)
      : mine ? L('Pilih hero untuk timmu', 'Pick a hero') : L(`${m.opp.short} sedang memilih`, `${m.opp.short} are picking`);
  const sub = draft.completed
    ? L('Periksa susunan, lalu mulai.', 'Check the line-up, then start.')
    : target && step?.action === 'BAN'
      ? L(`Saran: ban ${target.name}, hero terbaik mereka di game lalu.`, `Tip: ban ${target.name}, their best hero last game.`)
      : L(`Langkah ${step?.step ?? 20} dari 20, ${draft.firstPickSide === 'U' ? m.uTeam.short : m.opp.short} pilih pertama`, `Step ${step?.step ?? 20} of 20, ${draft.firstPickSide === 'U' ? m.uTeam.short : m.opp.short} pick first`);
  return renderTile({
    title: `${L('Draft hero', 'Hero draft')} · Game ${m.gameNum} · ${seriesTitle(m)}`,
    iconName: 'target',
    size: 'full',
    accent: 'club',
    cls: 'pm-top',
    action: `
      <span class="pm-meta" title="${stripEmoji(L(m.mapMechanic.descId, m.mapMechanic.descEn))}">${icon('map', 13)} <b>${L(m.mapMechanic.nameId, m.mapMechanic.nameEn)}</b></span>
      <span class="pm-meta">${icon('flask', 13)} ${patch.version}</span>
      ${draft.completed ? '' : `<button type="button" class="btn-sm" data-action="draft-delegate">${icon('cpu', 13)} ${L('Serahkan ke staf', 'Leave it to the staff')}</button>`}`,
    body: `
      <div class="pm-board">
        <div>${teamPlate({ teamId: 'USER', nameHtml: clubName(m.uTeam.name), side: 'u', series: { won: m.uScore, needed: m.winsNeeded } })}</div>
        <div class="dr-turn ${draft.completed ? 'dr-done' : step?.action === 'BAN' ? 'dr-is-ban' : 'dr-is-pick'}" role="status"><b>${turn}</b><small>${sub}</small></div>
        <div>${teamPlate({ teamId: m.opp.id, nameHtml: clubName(m.opp.name), side: 'o', series: { won: m.oScore, needed: m.winsNeeded } })}</div>
        ${bans(draft.userBans, 'U', step?.action === 'BAN' && mine, m.uTeam.short)}
        <ol class="dr-steps" aria-hidden="true">${seq.map((x, i) => `<li class="dr-step-${x.side.toLowerCase()} ${x.action === 'BAN' ? 'dr-step-ban' : ''} ${i < draft.stepIdx || draft.completed ? 'is-past' : i === draft.stepIdx ? 'is-now' : ''}"></li>`).join('')}</ol>
        ${bans(draft.oppBans, 'O', step?.action === 'BAN' && !mine, m.opp.short)}
      </div>`
  });
}

// ===== Beside the pool: both line-ups by lane =====

const inLane = (picks: DraftPickSlot[], role: Role): DraftPickSlot | undefined => picks.find((p) => p.role === role);

function side(m: ActiveMatchState, draft: Draft, who: 'U' | 'O'): string {
  const picks = who === 'U' ? draft.userPicks : draft.oppPicks;
  const step = getCurrentDraftStep(draft);
  const choosing = !draft.completed && step?.action === 'PICK' && step.side === who;
  const patch = ensureSeasonalPatch();
  const names = who === 'U' ? STATE.roster.slice(0, 5).map((p) => p?.baseName) : getMatchStarters(m.opp).map((p) => p?.baseName);
  const canSwap = who === 'U' && draft.completed;
  const rows = ROLES.map((role, i) => {
    const pk = inLane(picks, role);
    const h = pk ? getHeroById(pk.heroId) : null;
    if (!h || !pk) return `<li class="dr-slot dr-open">${roleTag(role)}<span class="dr-who"><b>${choosing ? L('Belum dipilih', 'Still open') : '–'}</b><small>${names[i] ?? ''}</small></span></li>`;
    const tier = getEffectiveMetaTier(h, patch);
    const off = !h.primaryRoles.includes(role) && !h.flexRoles.includes(role);
    const idx = picks.indexOf(pk);
    const facts = `${h.damageType}, CC ${h.ccScore}${h.isFrontline ? ', frontline' : ''}`;
    const inner = `
      ${roleTag(role)}
      ${heroImage(h.name, 34)}
      <span class="dr-who"><b>${h.name}</b><small>${pk.playerName}${pk.isSig ? `, <em class="txt-warn">${L('andalan', 'signature')}</em>` : off ? `, <em class="txt-loss">${L('bukan rolenya', 'wrong role')}</em>` : ''}</small></span>
      <span class="tier-badge ${tierClass(tier)}">${tier}</span>`;
    return `<li>${canSwap ? `<button type="button" class="dr-slot ${swapFrom === idx ? 'active' : ''}" data-action="draft-swap-roles" data-idx="${idx}" aria-pressed="${swapFrom === idx}" title="${facts}">${inner}</button>` : `<div class="dr-slot" title="${facts}">${inner}</div>`}</li>`;
  }).join('');
  return renderTile({
    title: who === 'U' ? L(`Pilihan ${m.uTeam.short}`, `${m.uTeam.short} picks`) : L(`Pilihan ${m.opp.short}`, `${m.opp.short} picks`),
    size: 'full',
    cls: `pm-col dr-side dr-side-${who.toLowerCase()} ${choosing ? 'dr-choosing' : ''} ${paneCls('draft', 'TEAMS')}`,
    action: `<span class="num txt-sec">${picks.length}/5</span>`,
    body: `<ul class="dr-slots">${rows}</ul>${canSwap ? `<p class="pm-note dr-swap-note">${swapFrom === null ? L('Klik dua hero untuk menukar pemainnya.', 'Click two heroes to trade their players.') : L('Klik hero kedua untuk menukar.', 'Click the second hero to trade.')}</p>` : ''}`
  });
}

// ===== In the middle =====

/** The short facts below a hero, each on its own label and never cut off. */
function hintText(raw: string): { kind: string; text: string } {
  const sig = /^(.+) Sig$/.exec(raw);
  if (sig) return { kind: 'sig', text: L(`Andalan ${sig[1]}`, `${sig[1]}'s favourite`) };
  if (raw.startsWith('+')) return { kind: 'combo', text: L(`Kombo ${raw.slice(1)}`, `Combo ${raw.slice(1)}`) };
  return { kind: raw.startsWith('Counter ') ? 'counter' : 'sig', text: raw };
}

function pool(m: ActiveMatchState, draft: Draft): string {
  const patch = ensureSeasonalPatch();
  const used = getUsedHeroIds(draft);
  const hints = getHeroDraftHints(m, draft);
  const q = draft.searchQuery.trim().toLowerCase();
  const place = (id: string): number => {
    const i = draftAdvice(m, draft)?.tips.findIndex((x) => x.heroId === id) ?? -1;
    return i < 0 ? 9 : i;
  };
  const heroes = HEROES.filter((h) => (draft.roleFilter === 'ALL' || h.roles.includes(draft.roleFilter)) && (!q || h.name.toLowerCase().includes(q) || h.roles.some((r) => r.toLowerCase().includes(q)))).sort(
    (a, b) => Number(used.has(a.id)) - Number(used.has(b.id)) || place(a.id) - place(b.id) || (hints[b.id]?.score ?? 0) - (hints[a.id]?.score ?? 0)
  );
  const banning = getCurrentDraftStep(draft)?.action === 'BAN';
  const advice = draftAdvice(m, draft);
  const users = getUserDraftPlayers();
  const tile = (h: (typeof HEROES)[number]): string => {
    const gone = used.has(h.id);
    const tier = getEffectiveMetaTier(h, patch);
    const change = patch.buffedIds.includes(h.id) ? '+' : patch.nerfedIds.includes(h.id) ? '−' : '';
    const rank = gone ? -1 : (advice?.tips.findIndex((x) => x.heroId === h.id) ?? -1);
    const roles = `${h.primaryRoles.join('/')}${h.flexRoles.length ? ` (${h.flexRoles.join('/')})` : ''}`;
    const dmg = h.damageType === 'PHYSICAL' ? 'Physical' : h.damageType === 'MAGIC' ? 'Magic' : h.damageType === 'TRUE' ? 'True damage' : 'Hybrid';
    const unused = gone || banning ? null : poolWarning(h, draft, users);
    const facts = (hints[h.id]?.badges ?? []).map((x) => hintText(stripEmoji(x)));
    return `
      <button type="button" class="dr-hero ${rank >= 0 ? 'dr-best' : ''}" data-action="draft-select-hero" data-hero-id="${h.id}" ${gone ? 'disabled' : ''} title="${gone ? L('Sudah di-ban atau dipilih', 'Already banned or picked') : `${h.name}: ${roles}, ${dmg}, CC ${h.ccScore}${h.isFrontline ? ', frontline' : ''}`}">
        <span class="dr-hero-top">${heroImage(h.name, 34)}<b>${h.name}</b><span class="tier-badge ${tierClass(tier)}">${tier}${change}</span></span>
        <small>${[...h.primaryRoles, ...h.flexRoles].join(', ')} · ${dmg}${h.isFrontline ? ', tank' : ''}</small>
        ${gone ? '' : `${rank >= 0 ? `<em class="dr-tag dr-tag-staff">${L(`Saran staf ${rank + 1}`, `Staff pick ${rank + 1}`)}</em>` : ''}${facts.map((x) => `<em class="dr-tag dr-tag-${x.kind}">${x.text}</em>`).join('')}${unused ? `<em class="dr-tag dr-tag-bad">${L(`${unused} belum terbiasa`, `New to ${unused}`)}</em>` : ''}`}
      </button>`;
  };
  return renderTile({
    title: banning ? L('Hero yang bisa di-ban', 'Heroes to ban') : L('Hero yang bisa dipilih', 'Heroes to pick'),
    iconName: 'layers',
    size: 'full',
    cls: `pm-col dr-center ${paneCls('draft', 'HEROES')}`,
    action: `<span class="num txt-sec">${heroes.filter((h) => !used.has(h.id)).length} ${L('tersedia', 'available')}</span>`,
    body: `
      <div class="dr-tools">
        <div class="pm-segs" role="group" aria-label="${L('Saring menurut role', 'Filter by role')}">
          ${(['ALL', ...ROLES] as const).map((r) => `<button type="button" class="btn-sm pm-seg ${draft.roleFilter === r ? 'active' : ''}" aria-pressed="${draft.roleFilter === r}" data-action="draft-role-filter" data-role="${r}">${r === 'ALL' ? L('Semua', 'All') : r}</button>`).join('')}
        </div>
        <input type="text" id="draftHeroSearch" class="draft-search-input" data-draft-search="1" placeholder="${L('Cari hero', 'Search hero')}" aria-label="${L('Cari hero di draft', 'Search hero in draft')}" value="${draft.searchQuery.replace(/"/g, '&quot;')}" />
      </div>
      <div class="dr-pool" tabindex="-1">
        ${heroes.length ? `<div class="dr-heroes">${heroes.map(tile).join('')}</div>` : renderTileEmpty(L('Tidak ada hero yang cocok.', 'No heroes match.'), L('Coba role atau kata kunci lain.', 'Try another role or search term.'))}
      </div>`
  });
}

interface Note {
  good: boolean;
  text: string;
}

/** Everything the analysts say about both line-ups, sorted by what helps us and what hurts. */
function draftNotes(draft: Draft): Note[] {
  const ev = draft.evaluation;
  if (!ev) return [];
  const id = (x: string): string => (getLang() === 'en' ? x : x.replace(' counters ', ' mengalahkan ').replace(' exploits ', ' unggul atas '));
  return [
    ...ev.userComp.warnings.map((w) => ({ good: false, text: stripEmoji(L(w.textId, w.textEn)) })),
    ...ev.counterAlerts.map((c) => ({ good: c.startsWith('\u2705'), text: id(stripEmoji(c).replace(/^!\s*/, '')) })),
    ...ev.synergyNotes.map((x) => ({ good: true, text: `${L('Sinergi', 'Synergy')}: ${stripEmoji(x)}` })),
    ...(draft.userPicks.length >= 4 ? ev.userComp.strengths.map((x) => ({ good: true, text: stripEmoji(x) })) : [])
  ];
}

const noteList = (list: Note[]): string => `<ul class="dr-notes">${list.map((x) => `<li class="${x.good ? 'txt-win' : 'txt-loss'}">${icon(x.good ? 'check' : 'alert', 13)}<span>${x.text}</span></li>`).join('')}</ul>`;

/** After the last pick the pool makes room for the verdict and the way on. */
function result(m: ActiveMatchState, draft: Draft): string {
  const ev = draft.evaluation;
  const notes = draftNotes(draft);
  const half = (good: boolean, title: string, none: string): string => {
    const list = notes.filter((x) => x.good === good);
    return `<div><h3 class="${good ? 'txt-win' : 'txt-loss'}">${title}</h3>${list.length ? noteList(list) : `<p class="pm-note">${none}</p>`}</div>`;
  };
  return renderTile({
    title: L('Hasil draft', 'Draft result'),
    iconName: 'barChart',
    size: 'full',
    cls: `pm-col dr-center dr-result ${paneCls('draft', 'HEROES')}`,
    action: ev ? `<span class="tag ${gradeTone(ev.userComp.grade)}">${m.uTeam.short} ${ev.userComp.grade}</span><span class="tag ${gradeTone(ev.oppComp.grade)}">${m.opp.short} ${ev.oppComp.grade}</span>` : '',
    body: `
      ${
        ev
          ? `<p class="dr-verdict ${ev.advantage >= 0.4 ? 'txt-win' : ev.advantage <= -0.4 ? 'txt-loss' : ''}">${stripEmoji(L(ev.summaryId, ev.summaryEn))}</p>
      <div class="dr-halves">${half(true, L(`Kelebihan ${m.uTeam.short}`, `What helps ${m.uTeam.short}`), L('Tidak ada yang menonjol.', 'Nothing stands out.'))}${half(false, L('Perlu diwaspadai', 'Watch out'), L('Tidak ada masalah besar.', 'No big problem.'))}</div>`
          : renderTileEmpty(L('Evaluasi draft tidak tersedia.', 'Draft evaluation unavailable.'))
      }
      <button type="button" class="btn-primary dr-start" data-action="draft-begin-live">${icon('play', 15)} ${L(`Mulai Game ${m.gameNum}`, `Start Game ${m.gameNum}`)}</button>`
  });
}

// ===== What the staff advise =====

const REASON_ICON: Record<DraftReason['kind'], Parameters<typeof icon>[0]> = { META: 'star', POOL: 'users', COUNTER: 'swords', SYNERGY: 'layers', PLAN: 'map', NEED: 'check', DENY: 'shield', RISK: 'alert' };

function advicePanel(m: ActiveMatchState, a: DraftAdvice): string {
  const patch = ensureSeasonalPatch();
  const says = (post: string, x: { name: string; text: string }): string => `<p><b>${x.name || post}</b>${x.name ? ` <small>${post}</small>` : ''}<span>${x.text}</span></p>`;
  const post = { ASSISTANT: L('Asisten', 'Assistant'), ANALYST: L('Analis', 'Analyst') };
  const tips = a.tips
    .map((t, i) => {
      const h = getHeroById(t.heroId)!;
      const tier = getEffectiveMetaTier(h, patch);
      const by = t.by.length === 2 ? L('Pilihan keduanya', 'Both agree') : t.by.length ? L(`Pilihan ${post[t.by[0]].toLowerCase()}`, `${post[t.by[0]]}'s choice`) : '';
      return `
      <li>
        <button type="button" class="ad-tip ${i === 0 ? 'ad-first' : ''}" data-action="draft-select-hero" data-hero-id="${t.heroId}">
          <span class="ad-top">${heroImage(h.name, 30)}<b>${a.action === 'BAN' ? 'Ban ' : ''}${h.name}</b><span class="tier-badge ${tierClass(tier)}">${tier}</span></span>
          <span class="ad-for">${roleTag(t.role)} ${a.action === 'BAN' ? L(`${m.opp.short}, ${t.player}`, `${m.opp.short}, ${t.player}`) : t.player}${by ? `<em>${by}</em>` : ''}</span>
          <span class="ad-why">${t.reasons.map((x) => `<span class="${x.good ? 'ad-good' : 'ad-bad'}">${icon(x.good ? REASON_ICON[x.kind] : 'alert', 12)}<span>${x.text}</span></span>`).join('')}</span>
        </button>
      </li>`;
    })
    .join('');
  return `
    <div class="ad">
      <div class="ad-says">${says(post.ASSISTANT, a.assistant)}${says(post.ANALYST, a.analyst)}</div>
      <div class="ad-needs"><h3>${L('Kebutuhan susunan', 'What the line-up needs')}</h3>
      <div class="ad-chips">${a.needs.map((n) => `<span class="${n.done ? 'ad-done' : 'ad-miss'}">${icon(n.done ? 'check' : 'x', 11)} ${n.text}</span>`).join('')}</div></div>
      <ol class="ad-tips">${tips}</ol>
      ${a.style ? `<button type="button" class="ad-style" data-action="draft-stance" data-stance="${a.style.id}">${icon('zap', 13)}<span>${L(`Hero kita lebih cocok untuk gaya ${STYLE_NAME[a.style.id][0]}. Klik untuk mengganti.`, `Our heroes suit ${STYLE_NAME[a.style.id][1]} better. Click to change.`)}</span></button>` : ''}
    </div>`;
}

// ===== What the draft is worth =====

function analysis(m: ActiveMatchState, draft: Draft): string {
  const ev = draft.evaluation;
  const cls = `pm-col dr-read ${paneCls('draft', 'READ')}`;
  if (!ev) return renderTile({ title: L('Analisis draft', 'Draft analysis'), iconName: 'activity', size: 'full', cls, body: renderTileEmpty(L('Analisis muncul setelah hero dipilih.', 'The analysis starts with the first pick.')) });
  const u = ev.userComp;
  const o = ev.oppComp;
  const n = draft.userPicks.length;
  const phase = (label: string, a: number, b: number): string => `
    <div class="dr-phase"><span>${label}</span><span class="num"><b class="tU">${a}</b> <small>vs</small> <b class="tO">${b}</b></span>
      <span class="dr-phase-bars">${statBar(Math.min(100, a), 'info', `${label} ${m.uTeam.short}`)}${statBar(Math.min(100, b), 'loss', `${label} ${m.opp.short}`)}</span></div>`;
  const row = (label: string, value: string, tone = ''): string => `<div class="kv-row"><span class="kv-lbl">${label}</span><span class="kv-val num ${tone}">${value}</span></div>`;
  const notes = draft.completed ? [] : draftNotes(draft).slice(0, 6);
  const advice = draftAdvice(m, draft);
  const tabs = advice ? headSwitch('staff', paneOf('staff'), L('Saran atau analisis', 'Advice or analysis'), [['ADVICE', L('Saran', 'Advice')], ['READ', L('Analisis', 'Analysis')]]) : '';
  if (advice && paneOf('staff') === 'ADVICE') return renderTile({ title: L('Staf', 'Staff'), iconName: 'message', size: 'full', cls, action: tabs, body: advicePanel(m, advice) });
  return renderTile({
    title: advice ? 'Draft' : L('Analisis draft', 'Draft analysis'),
    iconName: 'activity',
    size: 'full',
    cls,
    action: `${tabs}<span class="num ${ev.advantage >= 0.4 ? 'txt-win' : ev.advantage <= -0.4 ? 'txt-loss' : 'txt-sec'}" title="${L('Selisih kekuatan dari draft', 'Strength won or lost in the draft')}"><b>${signed(ev.advantage)}</b></span>`,
    body: `
      <div class="dr-phases">
        ${phase(L('Awal', 'Early'), u.powerCurve.early, o.powerCurve.early)}
        ${phase(L('Tengah', 'Mid'), u.powerCurve.mid, o.powerCurve.mid)}
        ${phase(L('Akhir', 'Late'), u.powerCurve.late, o.powerCurve.late)}
      </div>
      <div class="kv-list dr-kv">
        ${row(L('Karakter tim', 'Team character'), stripEmoji(getHeroArchetypeLabel(u.dominantArchetype, getLang())))}
        ${row('Physical / Magic', `${u.physicalCount} / ${u.magicCount}${u.trueHybridCount ? ` + ${u.trueHybridCount}` : ''}`)}
        ${row('Frontline', `${u.frontlineCount}`, u.frontlineCount === 0 && n >= 3 ? 'txt-loss' : '')}
        ${row('Crowd control', `${u.totalCC}`, u.totalCC < 9 && n >= 4 ? 'txt-loss' : u.totalCC >= 12 ? 'txt-win' : '')}
        ${row(L('Bersihkan wave / turret', 'Wave clear / turrets'), `${u.avgWaveClear.toFixed(1)} / ${u.avgPushPower.toFixed(1)}`)}
      </div>
      <div class="dr-style" role="group" aria-label="${L('Gaya main', 'Style')}">
        ${STYLES_ARR.map((s) => `<button type="button" class="btn-sm pm-seg ${STATE.stance === s ? 'active' : ''}" aria-pressed="${STATE.stance === s}" data-action="draft-stance" data-stance="${s}">${t('styles')[s].name}</button>`).join('')}
      </div>
      <p class="dr-fit ${u.strategyAlignmentDelta > 0 ? 'txt-win' : u.strategyAlignmentDelta < 0 ? 'txt-loss' : 'txt-sec'}">${stripEmoji(L(u.strategyAlignmentLabelId, u.strategyAlignmentLabelEn))}</p>
      ${notes.length ? noteList(notes) : ''}`
  });
}

export function renderHeroDraftView(m: ActiveMatchState): string {
  const draft = m.heroDraft;
  if (!draft) return '';
  if (!draft.completed) swapFrom = null;
  startPanes('draft', `${STATE.calDay}:${m.gameNum}`, 'HEROES');
  startPanes('staff', `${STATE.calDay}:${m.gameNum}`, 'ADVICE');
  return `
    <div class="pm dr ${draft.completed ? 'dr-complete' : ''}">
      ${topTile(m, draft)}
      <div class="pm-tabs">${paneTabs('draft', L('Bagian draft', 'Parts of the draft'), [
        { id: 'HEROES', label: draft.completed ? L('Hasil', 'Result') : L('Hero', 'Heroes') },
        { id: 'TEAMS', label: L('Susunan', 'Line-ups'), count: `${draft.userPicks.length}–${draft.oppPicks.length}` },
        { id: 'READ', label: draft.completed ? L('Analisis', 'Analysis') : L('Saran', 'Advice') }
      ])}</div>
      <div class="pm-cols dr-cols">
        ${side(m, draft, 'U')}
        ${draft.completed ? result(m, draft) : pool(m, draft)}
        ${side(m, draft, 'O')}
        ${analysis(m, draft)}
      </div>
    </div>`;
}
