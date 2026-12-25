import { ensureCoachCarousel } from '../engine/coachCarousel';
import type { GameState, SaveSlotMeta } from '../types';
import { L } from './i18n';
import { hashSeed } from './rng';
import { getSaveSlotsCache, requestRender, resetState, setSaveSlotsCache, STATE } from './state';
import { settleEverybody } from '../engine/settling';
import { clearTransferList } from '../engine/transferList';
import { migrateCalendar, migrateWindow } from './saveMigration';
import { fmtDay } from '../engine/calendar';
import { ensureBoardState, ensureManagerCareer } from '../engine/boardEngine';
import { ensureClubFinances } from '../engine/financeEngine';
import { getS18ClubProfile } from '../data/clubs';
import { tidyLineup } from '../engine/lineup';
import { listDay } from '../engine/mplList';
import { ensureSeasonalPatch } from '../engine/heroDraft';

const DB_NAME = 'mpl_id_fm_manager_v1';
const STORE_NAME = 'saves';
const LS_PREFIX = 'mpl_fm_save_';
const SAVE_VERSION = 1;

export type SerializedState = Omit<GameState, 'rng'>;

export interface SaveRecord {
  id: string;
  version: number;
  meta: SaveSlotMeta;
  state: SerializedState;
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(rec: SaveRecord): Promise<void> {
  const db = await openDB();
  if (!db) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_PREFIX + rec.id, JSON.stringify(rec));
    }
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    // A full disk aborts the transaction without an error event
    tx.onabort = () => reject(tx.error);
  });
}

async function idbGet(id: string): Promise<SaveRecord | null> {
  const db = await openDB();
  if (!db) {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_PREFIX + id) : null;
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SaveRecord;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as SaveRecord) || null);
    req.onerror = () => resolve(null);
  });
}

async function idbGetAll(): Promise<SaveRecord[]> {
  const db = await openDB();
  if (!db) {
    if (typeof localStorage === 'undefined') return [];
    const list: SaveRecord[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_PREFIX)) {
        try {
          list.push(JSON.parse(localStorage.getItem(k) || '') as SaveRecord);
        } catch {
          // skip corrupt
        }
      }
    }
    return list;
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as SaveRecord[]) || []);
    req.onerror = () => resolve([]);
  });
}

async function idbDelete(id: string): Promise<void> {
  const db = await openDB();
  if (!db) {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LS_PREFIX + id);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

const LEGACY_AUTOSAVE = 'autosave';

export const isAutoSlot = (id: string): boolean => id.startsWith(LEGACY_AUTOSAVE);

/** Every career has its own autosave, so a new career never overwrites another one. */
export const autoSlotId = (): string => (STATE.careerId ? `${LEGACY_AUTOSAVE}_${STATE.careerId}` : LEGACY_AUTOSAVE);

export const newCareerId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The most recent save first. */
const sortMetas = (list: SaveSlotMeta[]): SaveSlotMeta[] =>
  list.sort((a, b) => (b.savedAtMs ?? 0) - (a.savedAtMs ?? 0) || Number(isAutoSlot(b.id)) - Number(isAutoSlot(a.id)) || a.id.localeCompare(b.id));

function buildSaveRecord(slotId: string, label: string): SaveRecord {
  const { rng: _omitRng, ...rest } = STATE;
  const clone = JSON.parse(JSON.stringify(rest)) as SerializedState;
  const userTeam = STATE.teams.find((tm) => tm.isUser);
  const record = userTeam ? `${userTeam.wins}-${userTeam.losses}` : '0-0';
  const dayLabel = STATE.summary && !STATE.offSeason ? L('Akhir musim', 'Season end') : fmtDay(STATE.calDay, true);

  return {
    id: slotId,
    version: SAVE_VERSION,
    meta: {
      id: slotId,
      label,
      teamName: STATE.config.teamName || 'My Squad',
      gameType: STATE.config.gameType,
      seasonNum: STATE.seasonNum || 18,
      dayLabel,
      record,
      savedAt: new Date().toLocaleString(),
      savedAtMs: Date.now()
    },
    state: clone
  };
}

/** In the save the squad is stored twice; from here on both lists must hold the same objects again. */
function relinkRoster(): void {
  const mine = new Map(STATE.roster.filter(Boolean).map((p) => [p!.id, p!]));
  STATE.worldPlayers = (STATE.worldPlayers || []).map((p) => mine.get(p.id) ?? p);
}

/** A series that goes on after loading must not draw the same luck again in every game. */
const matchMark = (): string => (STATE.match ? `_${STATE.match.gameNum}_${STATE.match.phase}_${STATE.match.live?.sec ?? 0}` : '');

function applyLoadedState(rec: SaveRecord): void {
  const s = rec.state;
  // Fields that the save does not have must not keep the value of the career played before it
  resetState();
  Object.assign(STATE, s);
  STATE.calendarVersion = s.calendarVersion ?? 1;
  if (!STATE.seasonNum) STATE.seasonNum = 18;
  if (!STATE.config.gameType) STATE.config.gameType = 'WHEEL_DRAFT';
  if (typeof STATE.teamChemistry !== 'number') STATE.teamChemistry = 72;
  if (!STATE.aiClubs || typeof STATE.aiClubs !== 'object') STATE.aiClubs = {};
  if (!STATE.userStanceLog || typeof STATE.userStanceLog !== 'object') STATE.userStanceLog = {};
  if (!STATE.scoutKnowledge || typeof STATE.scoutKnowledge !== 'object') STATE.scoutKnowledge = {};
  if (!Array.isArray(STATE.scoutAssignments)) STATE.scoutAssignments = [];
  if (STATE.clubStaff === undefined) STATE.clubStaff = null;
  STATE.staffCareer = s.staffCareer ?? null;
  if (!STATE.playerInstructions || typeof STATE.playerInstructions !== 'object') STATE.playerInstructions = {};
  if (STATE.oppTarget === undefined) STATE.oppTarget = null;
  if (!Array.isArray(STATE.matchLog)) STATE.matchLog = [];
  if (s.seasonStats === undefined) STATE.seasonStats = null;
  STATE.statsArchive = s.statsArchive ?? {};
  if (s.media === undefined) STATE.media = null;
  if (s.narrative === undefined) STATE.narrative = null;
  STATE.promises = s.promises ?? [];
  STATE.managerTrust = s.managerTrust ?? null;
  STATE.delegated = s.delegated ?? [];
  STATE.passedTasks = s.passedTasks ?? null;
  STATE.squadQuestions = s.squadQuestions ?? [];
  STATE.rumourRecord = s.rumourRecord ?? {};
  if (!Array.isArray(STATE.inbox)) STATE.inbox = [];
  if (!STATE.inboxFilter) STATE.inboxFilter = 'ALL';
  if (!STATE.leagueSubTab) STATE.leagueSubTab = 'MPL';
  if (STATE.config.gameType === 'CAREER_S18' && !STATE.finances) ensureClubFinances();
  // Careers from before the caps matched the real squads were over the cap from the first day
  if (STATE.config.gameType === 'CAREER_S18' && STATE.finances) {
    STATE.finances.wageBudgetMonthlyJt = Math.max(STATE.finances.wageBudgetMonthlyJt ?? 0, getS18ClubProfile(STATE.config.franchiseId).wageBudgetJt);
  }
  if (STATE.config.gameType === 'CAREER_S18' && !STATE.board) ensureBoardState();
  if (!STATE.playerChats || typeof STATE.playerChats !== 'object') STATE.playerChats = {};
  if (STATE.managerProfile === undefined) STATE.managerProfile = null;
  if (STATE.config.gameType === 'CAREER_S18') ensureCoachCarousel();
  // Avoid landing mid-live-tick if someone exported during match
  if (STATE.screen === 'MATCH' && !STATE.match) STATE.screen = 'SEASON';
  relinkRoster();
  if (STATE.config.gameType === 'CAREER_S18') tidyLineup();
  // Before the list was manual, the data and complaints put players on it
  if (!s.manualList) clearTransferList();
  STATE.manualList = true;
  // Saves from before players had to settle in: everybody is at home where he is
  if (!s.settlingReady) settleEverybody();
  migrateCalendar();
  migrateWindow();
  // Seasons that were already past the day had no list to hand in
  if (s.listSeason === undefined) STATE.listSeason = !STATE.offSeason && STATE.calDay > listDay() ? STATE.seasonNum : null;
  ensureManagerCareer();
  ensureSeasonalPatch();
  STATE.livePaused = true;
  STATE.rng = hashSeed(`${STATE.seed || 'SAVE'}_${STATE.calDay}_${STATE.playoffs?.round || 0}_${STATE.intl?.round || 0}${matchMark()}`);
  requestRender();
}

export async function refreshSaveSlots(shouldRender = true): Promise<SaveSlotMeta[]> {
  const all = await idbGetAll();
  const metas = sortMetas(all.map((r) => r.meta));
  setSaveSlotsCache(metas);
  if (shouldRender) requestRender();
  return metas;
}

export async function saveToSlot(slotId: string, label?: string): Promise<void> {
  if (STATE.screen === 'SETUP' || STATE.screen === 'DRAFT') return;
  const slotLabel = label || (slotId === 'autosave' ? L('Auto-Save Otomatis', 'Automatic Auto-Save') : slotId.toUpperCase());
  const rec = buildSaveRecord(slotId, slotLabel);
  await idbPut(rec);
  await refreshSaveSlots(true);
}

let warnedSave = false;

export async function autoSaveCareer(): Promise<void> {
  if (STATE.screen === 'SETUP' || STATE.screen === 'DRAFT') return;
  if (typeof indexedDB === 'undefined' && typeof localStorage === 'undefined') return;
  const rec = buildSaveRecord(autoSlotId(), L('Auto-Save Terakhir', 'Latest Auto-Save'));
  try {
    await idbPut(rec);
    setSaveSlotsCache(sortMetas([...getSaveSlotsCache().filter((m) => m.id !== rec.id), rec.meta]));
  } catch {
    if (warnedSave) return;
    warnedSave = true;
    alert(
      L(
        'Progres tidak bisa disimpan di browser ini. Penyimpanan mungkin penuh. Pakai Export di menu Save / Load supaya karier tidak hilang.',
        'Progress cannot be saved in this browser. Storage may be full. Use Export under Save / Load to keep your career.'
      )
    );
  }
}

const MATCH_SAVE_MS = 1500;
let matchSaveTimer: ReturnType<typeof setTimeout> | null = null;
let matchSaveKey = '';

/**
 * Called after every render of a match. A new phase or score is saved at once, the rest (draft picks,
 * talks, the running game) shortly after, so a refresh neither loses the series nor undoes a defeat.
 */
export function autoSaveMatch(): void {
  const m = STATE.match;
  if (STATE.screen !== 'MATCH' || !m) return;
  const key = [STATE.careerId, STATE.calDay, m.label, m.phase, m.gameNum, m.uScore, m.oScore].join();
  if (key !== matchSaveKey) {
    matchSaveKey = key;
    void autoSaveCareer();
    return;
  }
  matchSaveTimer ??= setTimeout(() => {
    matchSaveTimer = null;
    if (STATE.screen === 'MATCH' && STATE.match) void autoSaveCareer();
  }, MATCH_SAVE_MS);
}

export async function loadFromSlot(slotId: string): Promise<boolean> {
  const rec = await idbGet(slotId);
  if (!rec || !rec.state) return false;
  if (!rec.state.careerId && slotId !== LEGACY_AUTOSAVE) {
    // A manual save from before careers had their own autosave: name it once, so it does not write into another career's
    rec.state.careerId = newCareerId();
    await idbPut(rec);
  }
  applyLoadedState(rec);
  return true;
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  await idbDelete(slotId);
  await refreshSaveSlots(true);
}

export function exportSaveJson(): void {
  if (STATE.screen === 'SETUP' || STATE.screen === 'DRAFT') return;
  const rec = buildSaveRecord('export', 'Exported Career');
  const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (STATE.config.teamName || 'mpl-career').replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = `MPL_FM_${safeName}_S${STATE.seasonNum}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importSaveJsonFile(inputEl: HTMLInputElement): void {
  const file = inputEl.files?.[0];
  if (!file) return;
  // The same file can be chosen again
  inputEl.value = '';
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '')) as SaveRecord;
      if (!parsed || !parsed.state || !Array.isArray(parsed.state.roster)) {
        alert(L('File save JSON tidak valid!', 'Invalid save JSON file!'));
        return;
      }
      // An imported career is one more career; it never replaces one that is already here
      parsed.state.careerId = newCareerId();
      applyLoadedState(parsed);
      await autoSaveCareer();
    } catch {
      alert(L('Gagal membaca file JSON save!', 'Failed to read save JSON file!'));
    }
  };
  reader.readAsText(file);
}
