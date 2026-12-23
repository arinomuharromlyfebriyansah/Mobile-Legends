import { L } from '../core/i18n';
import { addToImagePack, clearImagePack, countPackImages, loadImagePack, normalizeName, type ImageKind, type PackEntry } from '../core/imagePack';
import { requestRender, STATE } from '../core/state';
import { S18_CLUBS } from '../data/clubs';
import { HEROES } from '../data/heroes';
import { registerActions } from './events';
import { icon } from './icons';
import { openModal } from './modals';
import { closeOverflowMenu } from './topbar';

interface Report {
  added: number;
  unmatched: string[];
  failed: string[];
}

const MAX_LISTED = 8;

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function playerNames(): string[] {
  const names = [...STATE.roster, ...STATE.worldPlayers].flatMap((p) => (p ? [p.baseName] : []));
  return [...new Set(names)];
}

/** normalized file name -> canonical name, per kind */
function buildIndex(): Record<ImageKind, Map<string, string>> {
  const club = new Map<string, string>();
  S18_CLUBS.forEach((c) => [c.orgId, c.short, c.name].forEach((n) => club.set(normalizeName(n), c.orgId)));
  const hero = new Map(HEROES.flatMap((h) => [h.name, h.id].map((n) => [normalizeName(n), h.name] as [string, string])));
  const player = new Map(playerNames().map((n) => [normalizeName(n), n]));
  return { club, hero, player };
}

/** A folder called klub/pemain/hero settles names that exist in more than one group. */
function kindFromFolder(path: string): ImageKind | null {
  const dirs = path.toLowerCase().split('/').slice(0, -1).join('/');
  if (/pemain|player/.test(dirs)) return 'player';
  if (/hero/.test(dirs)) return 'hero';
  if (/klub|club|tim|team|logo/.test(dirs)) return 'club';
  return null;
}

async function importFiles(files: File[]): Promise<Report> {
  const index = buildIndex();
  const entries: PackEntry[] = [];
  const unmatched: string[] = [];
  for (const file of files) {
    if (!/\.(png|jpe?g|webp|svg|gif|avif)$/i.test(file.name)) continue;
    const key = normalizeName(file.name.replace(/\.[^.]+$/, ''));
    const hinted = kindFromFolder(file.webkitRelativePath || '');
    const kinds: ImageKind[] = hinted ? [hinted] : ['club', 'hero', 'player'];
    const kind = kinds.find((k) => index[k].has(key));
    if (kind) entries.push({ kind, name: index[kind].get(key)!, file });
    else unmatched.push(file.name);
  }
  const failed = await addToImagePack(entries);
  return { added: entries.length - failed.length, unmatched, failed };
}

function reportHtml(r: Report): string {
  const list = (names: string[]): string =>
    `${names.slice(0, MAX_LISTED).map(esc).join(', ')}${names.length > MAX_LISTED ? L(`, dan ${names.length - MAX_LISTED} lainnya`, `, and ${names.length - MAX_LISTED} more`) : ''}`;
  return `
    <div class="pack-report" role="status">
      <p class="${r.added ? 'txt-win' : 'txt-warn'}">${r.added ? L(`${r.added} gambar dipasang.`, `${r.added} images added.`) : L('Tidak ada gambar yang cocok.', 'No matching images.')}</p>
      ${r.unmatched.length ? `<p>${L('Nama tidak dikenali', 'Names not recognised')}: ${list(r.unmatched)}</p>` : ''}
      ${r.failed.length ? `<p>${L('Tidak bisa dibuka', 'Could not be opened')}: ${list(r.failed)}</p>` : ''}
    </div>`;
}

function openImagePack(report: Report | null = null): void {
  const players = playerNames();
  const own = STATE.roster.flatMap((p) => (p ? [p.baseName] : []));
  const row = (label: string, kind: ImageKind, total: number, names: string): string => `
    <details class="pack-row">
      <summary><span>${label}</span><span class="num txt-bold">${countPackImages(kind)}${total ? ` / ${total}` : ''}</span></summary>
      <p>${names}</p>
    </details>`;
  const total = countPackImages('club') + countPackImages('player') + countPackImages('hero');

  openModal(`
    <div class="modal-head">
      <h2 class="modal-title">${icon('layers', 18)} ${L('Paket gambar', 'Image pack')}</h2>
      <button type="button" class="btn-icon" data-action="modal-close" aria-label="${L('Tutup', 'Close')}">${icon('x', 16)}</button>
    </div>
    <p class="cont-text">${L(
      'Pasang logo tim, foto pemain, dan gambar hero milikmu. Beri nama file sesuai namanya, misalnya EVOS.png, Kairi.jpg, atau Yu Zhong.png. Gambar hanya tersimpan di browser ini dan tidak dikirim ke mana pun.',
      'Add your own club logos, player photos and hero art. Name each file after its subject, such as EVOS.png, Kairi.jpg or Yu Zhong.png. Images stay in this browser and are not sent anywhere.'
    )}</p>
    ${report ? reportHtml(report) : ''}
    <div class="modal-section">
      ${row(L('Logo tim', 'Club logos'), 'club', S18_CLUBS.length, S18_CLUBS.map((c) => c.short).join(', '))}
      ${row('Hero', 'hero', HEROES.length, HEROES.map((h) => h.name).join(', '))}
      ${row(
        L('Foto pemain', 'Player photos'),
        'player',
        players.length,
        own.length
          ? `${L('Skuadmu', 'Your squad')}: ${own.map(esc).join(', ')}. ${L('Pemain lain memakai nama yang tampil di menu Scouting.', 'Other players use the name shown in Scouting.')}`
          : L('Mulai atau muat karier dulu untuk memasang foto pemain.', 'Start or load a career first to add player photos.')
      )}
    </div>
    <div class="modal-footer-actions">
      ${total ? `<button type="button" class="btn-sm" data-action="pack-clear">${icon('trash', 13)} ${L('Hapus semua', 'Remove all')}</button>` : '<span></span>'}
      <div class="cont-actions">
        <label class="btn-sm file-upload-btn pack-folder-btn">${L('Pilih folder', 'Choose folder')}<input type="file" class="sr-file-input" data-pack-input webkitdirectory multiple /></label>
        <label class="btn-primary file-upload-btn">${icon('upload', 14)} ${L('Pilih gambar', 'Choose images')}<input type="file" class="sr-file-input" data-pack-input accept="image/*" multiple /></label>
      </div>
    </div>
  `);
}

let bound = false;

export function initImagePackBindings(): void {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  registerActions({
    'open-image-pack': () => {
      closeOverflowMenu();
      openImagePack();
    },
    'pack-clear': () => {
      if (!confirm(L('Hapus semua gambar dari browser ini?', 'Remove all images from this browser?'))) return;
      void clearImagePack().then(() => {
        requestRender();
        openImagePack();
      });
    }
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target as HTMLInputElement | null;
    if (!el?.matches?.('[data-pack-input]') || !el.files?.length) return;
    const files = [...el.files];
    void importFiles(files)
      .catch((): Report => ({ added: 0, unmatched: [], failed: files.map((f) => f.name) }))
      .then((report) => {
        requestRender();
        openImagePack(report);
      });
  });
  void loadImagePack()
    .then(() => requestRender())
    .catch(() => undefined);
}
