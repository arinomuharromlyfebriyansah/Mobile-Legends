import { ensureCoachCarousel } from '../engine/coachCarousel';
import type { GameState, SaveSlotMeta } from '../types';
import { L } from './i18n';
import { hashSeed } from './rng';
import { requestRender, setSaveSlotsCache, STATE, stopLiveTimer } from './state';
import { settleEverybody } from '../engine/settling';
import { clearTransferList } from '../engine/transferList';
import { migrateCalendar, migrateWindow } from './saveMigration';
import { fmtDay } from '../engine/calendar';
import { ensureBoardState, ensureManagerCareer } from '../engine/boardEngine';
import { ensureClubFinances } from '../engine/financeEngine';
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
      savedAt: new Date().toLocaleString()
    },
    state: clone
  };
}

/** In the save the squad is stored twice; from here on both lists must hold the same objects again. */
function relinkRoster(): void {
  const mine = new Map(STATE.roster.filter(Boolean).map((p) => [p!.id, p!]));
  STATE.worldPlayers = (STATE.worldPlayers || []).map((p) => mine.get(p.id) ?? p);
}

function applyLoadedState(rec: SaveRecord): void {
  stopLiveTimer();
  const s = rec.state;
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
  if (!STATE.playerInstructions || typeof STATE.playerInstructions !== 'object') STATE.playerInstructions = {};
  if (STATE.oppTarget === undefined) STATE.oppTarget = null;
  if (!Array.isArray(STATE.matchLog)) STATE.matchLog = [];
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
  if (STATE.config.gameType === 'CAREER_S18' && !STATE.board) ensureBoardState();
  if (!STATE.playerChats || typeof STATE.playerChats !== 'object') STATE.playerChats = {};
  if (STATE.managerProfile === undefined) STATE.managerProfile = null;
  if (STATE.config.gameType === 'CAREER_S18') ensureCoachCarousel();
  // Avoid landing mid-live-tick if someone exported during match
  if (STATE.screen === 'MATCH' && !STATE.match) STATE.screen = 'SEASON';
  relinkRoster();
  // Before the list was manual, the data and complaints put players on it
  if (!s.manualList) clearTransferList();
  STATE.manualList = true;
  // Saves from before players had to settle in: everybody is at home where he is
  if (!s.settlingReady) settleEverybody();
  migrateCalendar();
  migrateWindow();
  ensureManagerCareer();
  ensureSeasonalPatch();
  STATE.livePaused = true;
  STATE.rng = hashSeed(`${STATE.seed || 'SAVE'}_${STATE.calDay}_${STATE.playoffs?.round || 0}_${STATE.intl?.round || 0}`);
  requestRender();
}

export async function refreshSaveSlots(shouldRender = true): Promise<SaveSlotMeta[]> {
  const all = await idbGetAll();
  const metas = all.map((r) => r.meta).sort((a, b) => (a.id === 'autosave' ? -1 : b.id === 'autosave' ? 1 : a.id.localeCompare(b.id)));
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

export async function autoSaveCareer(): Promise<void> {
  if (STATE.screen === 'SETUP' || STATE.screen === 'DRAFT') return;
  const rec = buildSaveRecord('autosave', L('Auto-Save Terakhir', 'Latest Auto-Save'));
  await idbPut(rec);
  await refreshSaveSlots(false);
}

export async function loadFromSlot(slotId: string): Promise<boolean> {
  const rec = await idbGet(slotId);
  if (!rec || !rec.state) return false;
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
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || '')) as SaveRecord;
      if (!parsed || !parsed.state || !Array.isArray(parsed.state.roster)) {
        alert(L('File save JSON tidak valid!', 'Invalid save JSON file!'));
        return;
      }
      parsed.id = 'autosave';
      if (parsed.meta) parsed.meta.id = 'autosave';
      await idbPut(parsed);
      await refreshSaveSlots(false);
      applyLoadedState(parsed);
    } catch {
      alert(L('Gagal membaca file JSON save!', 'Failed to read save JSON file!'));
    }
  };
  reader.readAsText(file);
}
