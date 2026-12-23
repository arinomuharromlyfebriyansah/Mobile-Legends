import { L } from '../core/i18n';
import { requestRender, STATE } from '../core/state';
import { answerPress, ensureMedia, fanMoodLabel, mediaRelLabel, skipPressConference } from '../engine/media';
import { statBar } from './components/primitives';
import { renderTile, renderTileEmpty } from './components/tile';
import { registerActions } from './events';

let ready = false;
export function initMediaBindings(): void {
  if (ready) return;
  ready = true;
  registerActions({
    'press-answer': (el) => {
      const q = el.dataset.q;
      const a = el.dataset.a;
      if (q && a) answerPress(q, a);
    },
    'press-skip': () => {
      skipPressConference(false);
      requestRender();
    }
  });
}

function effectHint(eff: { squad?: number; player?: number; fans?: number; media?: number; board?: number; mindGames?: boolean }): string {
  const parts: string[] = [];
  const s = (v: number) => (v > 0 ? '+' : '−');
  if (eff.squad) parts.push(`${L('Skuad', 'Squad')} ${s(eff.squad)}`);
  if (eff.player) parts.push(`${L('Pemain', 'Player')} ${s(eff.player)}`);
  if (eff.fans) parts.push(`${L('Fans', 'Fans')} ${s(eff.fans)}`);
  if (eff.media) parts.push(`${L('Media', 'Media')} ${s(eff.media)}`);
  if (eff.board) parts.push(`Board ${s(eff.board)}`);
  if (eff.mindGames) parts.push(L('Perang urat saraf (berisiko)', 'Mind games (risky)'));
  return parts.join(' · ');
}

export function renderMediaTab(): string {
  if (STATE.config.gameType !== 'CAREER_S18') {
    return `<section class="page-panel">${renderTileEmpty(L('Media & fans tersedia di Mode Career.', 'Media & fans are available in Career Mode.'))}</section>`;
  }
  const m = ensureMedia();

  const moodTile = renderTile({
    title: L('Suasana Fans & Media', 'Fans & Media Climate'),
    iconName: 'megaphone',
    size: 'm',
    body: `
      <div class="kv-list">
        <div class="kv-row"><span class="kv-lbl">${L('Suasana fans', 'Fan mood')}</span><span class="kv-val num">${m.fanMood} · ${fanMoodLabel(m.fanMood)}</span></div>
        ${statBar(m.fanMood, m.fanMood >= 62 ? 'win' : m.fanMood >= 45 ? 'info' : m.fanMood >= 30 ? 'warn' : 'loss', `${L('Suasana fans', 'Fan mood')} ${m.fanMood}`)}
        <div class="kv-row"><span class="kv-lbl">${L('Hubungan media', 'Media relations')}</span><span class="kv-val num">${m.mediaRel} · ${mediaRelLabel(m.mediaRel)}</span></div>
        ${statBar(m.mediaRel, m.mediaRel >= 70 ? 'win' : m.mediaRel >= 45 ? 'info' : m.mediaRel >= 25 ? 'warn' : 'loss', `${L('Hubungan media', 'Media relations')} ${m.mediaRel}`)}
      </div>
      <p class="txt-muted">${L(
        'Fans memengaruhi kepercayaan board setelah setiap seri dan fanbase di akhir musim. Media yang bersahabat bertanya lebih ramah dan menaikkan reputasimu.',
        'Fans sway board confidence after every series and the fanbase at season end. Friendly media ask softer questions and lift your reputation.'
      )}</p>
    `
  });

  const conf = m.press;
  const pressTile = renderTile({
    title: conf && !conf.done ? L(`Konferensi Pers ${conf.kind === 'PRE' ? 'Pra-Match' : 'Pasca-Match'} · ${conf.oppShort}`, `${conf.kind === 'PRE' ? 'Pre-Match' : 'Post-Match'} Press Conference · ${conf.oppShort}`) : L('Konferensi Pers', 'Press Conference'),
    iconName: 'message',
    size: 'l',
    action: conf && !conf.done ? `<button type="button" class="btn-sm" data-action="press-skip" title="${L('Kirim asisten (hubungan media turun)', 'Send your assistant (media relations dip)')}">${L('Kirim Asisten', 'Send Assistant')}</button>` : '',
    body:
      conf && !conf.done
        ? conf.questions
            .map((q) => {
              const chosen = conf.answered[q.id];
              return `
          <div class="plan-sec">
            <p class="txt-bold">${L(q.textId, q.textEn)}</p>
            <div class="kv-list">
              ${q.answers
                .map(
                  (a) => `
                <div class="kv-row">
                  <span class="kv-lbl">${L(a.textId, a.textEn)} <span class="txt-muted">(${effectHint(a.eff)})</span></span>
                  <span class="kv-val">${
                    chosen
                      ? chosen === a.id
                        ? `<span class="tag green">${L('Dijawab', 'Answered')}</span>`
                        : ''
                      : `<button type="button" class="btn-sm" data-action="press-answer" data-q="${q.id}" data-a="${a.id}">${L('Jawab', 'Answer')}</button>`
                  }</span>
                </div>`
                )
                .join('')}
            </div>
          </div>`;
            })
            .join('')
        : `<p class="txt-muted">${L('Tidak ada konferensi pers yang menunggu. Media akan memanggil setelah setiap seri dan sebelum derby.', 'No press conference pending. The media call after every series and before derbies.')}</p>`
  });

  const headlines = m.headlines.filter((h) => h.season === (STATE.seasonNum || 18)).slice(0, 15);
  const newsTile = renderTile({
    title: L('Berita & Headline', 'News & Headlines'),
    iconName: 'fileText',
    size: 'full',
    body: headlines.length
      ? `<div class="kv-list">${headlines
          .map(
            (h) => `<div class="kv-row"><span class="kv-lbl ${h.tone === 'good' ? 'txt-win' : h.tone === 'bad' ? 'txt-loss' : 'txt-sec'}">${L(h.textId, h.textEn)}</span><span class="kv-val txt-muted num">S${h.season} D${h.day + 1}</span></div>`
          )
          .join('')}</div>`
      : `<p class="txt-muted">${L('Belum ada berita musim ini.', 'No stories this season yet.')}</p>`
  });

  return `
    <section class="page-panel staff-page">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Media & Fans', 'Media & Fans')}</h1>
          <div class="page-subtitle">${L('Apa yang kamu katakan di depan media berdampak pada skuad, fans, board, dan lawan.', 'What you say to the media affects your squad, fans, board and opponents.')}</div>
        </div>
      </div>
      <div class="tile-grid">
        ${moodTile}
        ${pressTile}
        ${newsTile}
      </div>
    </section>
  `;
}
