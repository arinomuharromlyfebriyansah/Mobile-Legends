import type { LogEntry } from '../types';
import { getLang, inLang } from './i18n';
import { STATE } from './state';

/**
 * The activity log is stored in both languages, so it follows the language switch.
 * `write` runs once per language: it may read STATE, L() and fmtDay(), but must not change anything.
 */
export function logEntry(type: LogEntry['type'], write: () => string): LogEntry {
  return { type, text: inLang('id', write), textEn: inLang('en', write) };
}

export function addLog(type: LogEntry['type'], write: () => string): void {
  STATE.logs.unshift(logEntry(type, write));
}

/** Entries of older saves only have the language they were written in. */
export const logText = (l: LogEntry): string => (getLang() === 'en' ? l.textEn ?? l.text : l.text);
