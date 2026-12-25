import { playerPhoto } from './components/packImage';
import type { ChatTone, ChatTopic, Player } from '../types';
import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { PERSONALITY_INFO, TONE_INFO, TOPIC_INFO } from '../data/chatLines';
import { managerShortName } from '../engine/coachCarousel';
import { natFlag } from '../engine/ovr';
import {
  canChatToday,
  ensurePersonality,
  getDefaultManagerLine,
  getPlayerChat,
  getRapport,
  sendPlayerChat
} from '../engine/playerChat';
import { moraleBadge } from '../engine/team';
import { roleTag, statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';
import { futureLevel, hasFutureTopic, promiseOf, wantsOut } from '../engine/playerFuture';
import { futureStatus, futureTag } from './futureView';
import { icon } from './icons';

const TOPICS: ChatTopic[] = ['PRAISE', 'CRIT_PERF', 'CRIT_ATTITUDE', 'TRAINING', 'MOTIVATE', 'REASSURE'];
const TONES: ChatTone[] = ['CALM', 'FIRM', 'HARSH'];

let selTopic: ChatTopic = 'PRAISE';
let selTone: ChatTone = 'CALM';
let draftText = '';
let bindingsReady = false;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function rosterEntries(): { p: Player; idx: number }[] {
  return STATE.roster
    .map((p, idx) => (p ? { p, idx } : null))
    .filter((x): x is { p: Player; idx: number } => x !== null);
}

function selected(): { p: Player; idx: number } | null {
  const list = rosterEntries();
  if (!list.length) return null;
  return list.find((e) => e.p.id === STATE.chatSelectedId) || list[0];
}

export function initPlayerChatBindings(): void {
  if (bindingsReady) return;
  bindingsReady = true;
  registerActions({
    'chat-select': (el) => {
      const id = el.dataset.playerId;
      if (!id) return;
      STATE.chatSelectedId = id;
      requestRender();
    },
    'chat-topic': (el) => {
      selTopic = (el.dataset.topic as ChatTopic) || 'PRAISE';
      requestRender();
    },
    'chat-tone': (el) => {
      selTone = (el.dataset.tone as ChatTone) || 'CALM';
      requestRender();
    },
    'chat-send': () => {
      const s = selected();
      if (!s) return;
      const res = sendPlayerChat(s.idx, selTopic, selTone, draftText);
      if (res) draftText = '';
    },
    'chat-open-player': (el) => {
      const id = el.dataset.playerId;
      if (id) STATE.chatSelectedId = id;
      // The psychologist's advice opens the talk as he would hold it
      if (el.dataset.topic) selTopic = el.dataset.topic as ChatTopic;
      if (el.dataset.tone) selTone = el.dataset.tone as ChatTone;
      STATE.hubTab = 'CHAT';
      requestRender();
    }
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('input', (ev) => {
      const el = ev.target as HTMLTextAreaElement | null;
      if (el && el.id === 'chatDraftText') draftText = el.value;
    });
  }
}

function renderPlayerList(cur: Player | null): string {
  return `
    <ul class="chat-player-list" role="listbox" aria-label="${L('Pilih pemain', 'Select player')}">
      ${rosterEntries()
        .map(({ p, idx }) => {
          const trait = ensurePersonality(p);
          const mb = moraleBadge(p.morale ?? 70);
          const active = cur?.id === p.id;
          return `
            <li>
              <button type="button" class="chat-player ${active ? 'active' : ''}" role="option" aria-selected="${active}" data-action="chat-select" data-player-id="${p.id}">
                <span class="chat-player-top">
                  ${roleTag(idx < 5 ? p.role : 'SUB', idx >= 5)}
                  ${playerPhoto(p.baseName)}<span class="txt-bold">${p.baseName}</span>
                  ${futureTag(p) || (p.unhappy ? `<span class="tag red">${L('Kecewa', 'Unhappy')}</span>` : '')}
                </span>
                <span class="chat-player-meta">
                  <span class="tag purple">${L(PERSONALITY_INFO[trait].id, PERSONALITY_INFO[trait].en)}</span>
                  <span class="tag ${mb.cls}">${mb.txt}</span>
                  ${canChatToday(p) ? '' : `<span class="tag">${L('Sudah bicara', 'Talked today')}</span>`}
                </span>
              </button>
            </li>
          `;
        })
        .join('')}
    </ul>
  `;
}

function renderThread(p: Player): string {
  const msgs = getPlayerChat(p.id);
  if (!msgs.length) {
    return renderTileEmpty(
      L(`Belum pernah bicara berdua dengan ${p.baseName}.`, `No conversation with ${p.baseName} yet.`),
      L('Pilih topik dan nada bicara. Kalimatnya bisa ditulis sendiri atau dibiarkan otomatis.', 'Pick a topic and tone, then send a message.')
    );
  }
  return `
    <div class="chat-thread" aria-live="polite">
      ${msgs
        .slice(-16)
        .map((m) => {
          if (m.from === 'SYSTEM') return `<div class="chat-msg from-system">${esc(m.text)}</div>`;
          const isMgr = m.from === 'MANAGER';
          const who = isMgr ? managerShortName(STATE.managerProfile) : p.baseName;
          const meta = isMgr
            ? `${m.topic ? L(TOPIC_INFO[m.topic].id, TOPIC_INFO[m.topic].en) : ''}${m.tone ? ` · ${L(TONE_INFO[m.tone].id, TONE_INFO[m.tone].en)}` : ''}`
            : '';
          const outCls = m.outcome === 'POSITIVE' ? 'green' : m.outcome === 'NEGATIVE' ? 'red' : '';
          const outLbl =
            m.outcome === 'POSITIVE' ? L('Diterima baik', 'Positive') : m.outcome === 'NEGATIVE' ? L('Ditolak', 'Negative') : L('Netral', 'Neutral');
          return `
            <div class="chat-msg ${isMgr ? 'from-manager' : 'from-player'}">
              <div class="chat-msg-head">
                <span class="txt-bold">${esc(who)}</span>
                <span class="txt-muted">${m.dayLabel}${meta ? ` · ${meta}` : ''}</span>
              </div>
              <div class="chat-msg-text">${esc(m.text)}</div>
              ${!isMgr && m.outcome ? `<div class="chat-msg-effect"><span class="tag ${outCls}">${outLbl}</span> <span class="txt-sec num">${m.effectTxt ?? ''}</span></div>` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderChatTab(): string {
  const s = selected();
  if (!s) return `<div class="tile-grid">${renderTile({ title: L('Obrolan Pemain', 'Player Chat'), size: 'full', body: renderTileEmpty(L('Skuad kosong.', 'Squad is empty.')) })}</div>`;
  const { p } = s;
  const trait = ensurePersonality(p);
  const info = PERSONALITY_INFO[trait];
  const rapport = getRapport(p);
  const can = canChatToday(p);

  const listTile = renderTile({
    title: L('Skuad', 'Squad'),
    iconName: 'users',
    size: 'm',
    body: renderPlayerList(p)
  });

  const composer = `
    <div class="chat-composer">
      <div class="lbl-sm">${L('Topik', 'Topic')}</div>
      <div class="opt-group opt-group-tight" role="radiogroup" aria-label="${L('Topik obrolan', 'Chat topic')}">
        ${TOPICS.map((t) => `<button type="button" class="opt-btn mini ${selTopic === t ? 'active' : ''}" role="radio" aria-checked="${selTopic === t}" data-action="chat-topic" data-topic="${t}">${L(TOPIC_INFO[t].id, TOPIC_INFO[t].en)}</button>`).join('')}
      </div>
      <div class="lbl-sm">${L('Nada Bicara', 'Tone')}</div>
      <div class="opt-group opt-group-tight" role="radiogroup" aria-label="${L('Nada bicara', 'Tone')}">
        ${TONES.map((t) => `<button type="button" class="opt-btn mini ${selTone === t ? 'active' : ''}" role="radio" aria-checked="${selTone === t}" data-action="chat-tone" data-tone="${t}">${L(TONE_INFO[t].id, TONE_INFO[t].en)}</button>`).join('')}
      </div>
      <label class="form-field">
        <span class="lbl-sm">${L('Tulis sendiri, atau biarkan kosong untuk memakai kalimat ini', 'Write your own, or leave empty to use this line')}</span>
        <textarea id="chatDraftText" class="form-input chat-textarea" rows="2" maxlength="280" placeholder="${esc(getDefaultManagerLine(p, selTopic, selTone))}">${esc(draftText)}</textarea>
      </label>
      <button type="button" class="btn-primary btn-full" data-action="chat-send" ${can ? '' : 'disabled'}>
        ${icon('message', 14)} ${can ? L(`Sampaikan kepada ${p.baseName}`, `Send to ${p.baseName}`) : L('Sudah bicara hari ini', 'Already talked today')}
      </button>
    </div>
  `;

  const threadTile = renderTile({
    title: L(`Bicara berdua dengan ${p.baseName}`, `1-on-1 with ${p.baseName}`),
    iconName: 'message',
    size: 'l',
    action: `<button type="button" class="btn-sm" data-action="dash-open-player" data-slot="${s.idx}">${icon('barChart', 12)} ${L('Profil', 'Profile')}</button>`,
    body: `
      <div class="chat-profile">
        <div class="chat-profile-id">
          ${natFlag(p.nationality)} <span class="txt-bold">${p.baseName}</span>
          <span class="txt-muted">${p.role} · ${p.age ?? '-'} ${L('thn', 'y/o')}</span>
        </div>
        <div class="chat-profile-trait">
          <span class="tag purple">${L(info.id, info.en)}</span>
          <span class="txt-sec">${L(info.descId, info.descEn)}</span>
        </div>
        <div class="chat-profile-stats">
          <span class="kv-lbl">Morale</span>${statBar(p.morale ?? 70, 'auto', 'Morale')}<span class="num">${Math.round(p.morale ?? 70)}</span>
          <span class="kv-lbl">${L('Hubungan', 'Rapport')}</span>${statBar(rapport, 'info', L('Hubungan', 'Rapport'))}<span class="num">${Math.round(rapport)}</span>
          <span class="kv-lbl">${L('Ketajaman', 'Sharpness')}</span>${statBar(p.sharpness ?? 62, 'auto', 'Sharpness')}<span class="num">${Math.round(p.sharpness ?? 62)}</span>
        </div>
        ${futureLevel(p) !== 'CALM' || promiseOf(p.id) || hasFutureTopic(p) ? futureStatus(p) : ''}
        ${p.unhappy && p.unhappyReason && !wantsOut(p) ? `<div class="match-callout callout-loss">${esc(p.unhappyReason)}</div>` : ''}
      </div>
      ${renderThread(p)}
      ${composer}
    `
  });

  return `<div class="tile-grid">${listTile}${threadTile}</div>`;
}
