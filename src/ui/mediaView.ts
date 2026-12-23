import { getLang, L } from '../core/i18n';
import { renderWindowNews } from './transferView';
import { requestRender, STATE } from '../core/state';
import { fmtDay } from '../engine/calendar';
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
          <section class="press-q" aria-label="${L('Pertanyaan wartawan', 'Reporter question')}">
            ${q.reporter ? `<p class="press-reporter">${q.reporter}</p>` : ''}
            <p class="press-question">${L(q.textId, q.textEn)}</p>
            <div class="press-answers">
              ${q.answers
                .filter((a) => !chosen || chosen === a.id)
                .map((a) =>
                  chosen
                    ? `<div class="press-said"><span>${L(a.textId, a.textEn)}</span><small>${effectHint(a.eff)}</small></div>`
                    : `<button type="button" class="opt-btn press-answer" data-action="press-answer" data-q="${q.id}" data-a="${a.id}"><span>${L(a.textId, a.textEn)}</span><small>${effectHint(a.eff)}</small></button>`
                )
                .join('')}
            </div>
          </section>`;
            })
            .join('')
        : `<p class="txt-muted">${L('Tidak ada konferensi pers yang menunggu. Wartawan datang setelah setiap seri dan sebelum laga klasik.', 'No press conference pending. The media call after every series and before derbies.')}</p>`
  });

  const voices = getLang() === 'id' && m.voices?.season === (STATE.seasonNum || 18) && m.voices.items.length ? m.voices : null;
  const voicesTile = voices
    ? renderTile({
        title: 'Suara pendukung',
        iconName: 'users',
        size: 'm',
        body: `
      <p class="news-meta">${voices.about}, ${fmtDay(voices.day)}</p>
      <ul class="fan-voices">${voices.items.map((v) => `<li><b>${v.name}</b><p>${v.text}</p></li>`).join('')}</ul>`
      })
    : '';

  const headlines = m.headlines.filter((h) => h.season === (STATE.seasonNum || 18)).slice(0, 15);
  const newsTile = renderTile({
    title: L('Berita', 'News'),
    iconName: 'fileText',
    size: voices ? 'l' : 'full',
    body: headlines.length
      ? `<ul class="news-list">${headlines
          .map(
            (h) => `
          <li class="news-item ${h.tone}">
            <p class="news-title">${L(h.textId, h.textEn)}</p>
            ${h.deckId && getLang() === 'id' ? `<p class="news-deck">${h.deckId}</p>` : ''}
            <p class="news-meta">${h.outlet ? `${h.outlet}, ` : ''}${fmtDay(h.day)}</p>
          </li>`
          )
          .join('')}</ul>`
      : `<p class="txt-muted">${L('Belum ada berita musim ini.', 'No stories this season yet.')}</p>`
  });

  return `
    <section class="page-panel staff-page">
      <div class="page-head">
        <div>
          <h1 class="page-title">${L('Media & Fans', 'Media & Fans')}</h1>
          <div class="page-subtitle">${L('Ucapan di depan media memengaruhi skuad, pendukung, manajemen, dan lawan. Sebagian akan ditanyakan lagi.', 'What you say to the media affects your squad, fans, board and opponents.')}</div>
        </div>
      </div>
      <div class="tile-grid">
        ${moodTile}
        ${pressTile}
        ${voicesTile}
        ${renderWindowNews()}
        ${newsTile}
      </div>
    </section>
  `;
}
