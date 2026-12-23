/**
 * Player-supplied images (club logos, player photos, hero art).
 * They live only in this browser's IndexedDB: never bundled, uploaded, or written to save files.
 */
export type ImageKind = 'club' | 'player' | 'hero';

const DB_NAME = 'mpl_id_image_pack';
const STORE = 'images';
const MAX_PX = 192;

const urls = new Map<string, string>();

/** "Yu Zhong", "yu-zhong" and "YuZhong (1)" all become "yuzhong". */
export function normalizeName(name: string): string {
  return name
    .replace(/\(\d+\)\s*$/, '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function keyOf(kind: ImageKind, name: string): string {
  return `${kind}:${normalizeName(name)}`;
}

export function getPackImage(kind: ImageKind, name: string): string | null {
  return urls.get(keyOf(kind, name)) ?? null;
}

export function countPackImages(kind: ImageKind): number {
  let n = 0;
  for (const k of urls.keys()) if (k.startsWith(`${kind}:`)) n++;
  return n;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(mode: IDBTransactionMode, run: (s: IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function setUrl(key: string, blob: Blob): void {
  const old = urls.get(key);
  if (old) URL.revokeObjectURL(old);
  urls.set(key, URL.createObjectURL(blob));
}

export async function loadImagePack(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await withStore('readonly', (s) => {
    const req = s.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      setUrl(String(cur.key), cur.value as Blob);
      cur.continue();
    };
  });
}

/** Shrinks to at most 192px so a full pack stays small and the live match stays smooth. */
async function shrink(file: File): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const w = img.naturalWidth || MAX_PX;
    const h = img.naturalHeight || MAX_PX;
    const scale = Math.min(1, MAX_PX / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/webp', 0.9)
    );
  } finally {
    URL.revokeObjectURL(src);
  }
}

export interface PackEntry {
  kind: ImageKind;
  name: string;
  file: File;
}

/** Stores the entries and returns the names of files that could not be read as images. */
export async function addToImagePack(entries: PackEntry[]): Promise<string[]> {
  const failed: string[] = [];
  const ready: { key: string; blob: Blob }[] = [];
  for (const e of entries) {
    try {
      ready.push({ key: keyOf(e.kind, e.name), blob: await shrink(e.file) });
    } catch {
      failed.push(e.file.name);
    }
  }
  if (ready.length) {
    await withStore('readwrite', (s) => ready.forEach((x) => s.put(x.blob, x.key)));
    ready.forEach((x) => setUrl(x.key, x.blob));
  }
  return failed;
}

export async function clearImagePack(): Promise<void> {
  await withStore('readwrite', (s) => s.clear());
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}
