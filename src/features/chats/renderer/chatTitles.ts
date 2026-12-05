import type { PastConversation } from '../../../shared/claudeChat';

/** Chat names Dani set himself (Dani, 2026-12-05: Workbench lets you rename chats). Kept in this Mac's VISION storage. */
const KEY = 'vision.chatTitles';

function read(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return value && typeof value === 'object' ? (value as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function chatTitle(chat: Pick<PastConversation, 'sessionId' | 'title'>): string {
  return read()[chat.sessionId] ?? chat.title;
}

export function renameChat(sessionId: string, title: string): void {
  const titles = read();
  const clean = title.trim().slice(0, 120);
  if (clean) titles[sessionId] = clean;
  else delete titles[sessionId];
  try {
    localStorage.setItem(KEY, JSON.stringify(titles));
  } catch {
    // Not saved; the old name stays.
  }
}

const DAY_MS = 24 * 60 * 60_000;

/** Heute, Gestern, Diese Woche, Diesen Monat, Älter: chats by when they were last used. */
export function chatGroups<T extends { updatedAt: number }>(chats: readonly T[], now: number): { label: string; chats: T[] }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const bounds: [string, number][] = [['Heute', today], ['Gestern', today - DAY_MS], ['Diese Woche', today - 6 * DAY_MS], ['Diesen Monat', today - 30 * DAY_MS], ['Älter', -Infinity]];
  const groups = bounds.map(([label]) => ({ label, chats: [] as T[] }));
  for (const chat of chats) {
    const index = bounds.findIndex(([, from]) => chat.updatedAt >= from);
    groups[index]?.chats.push(chat);
  }
  return groups.filter((group) => group.chats.length > 0);
}

/** Every word typed appears in the name, the folder or the last prompt; case and accents ignored. */
export function matchesChat(chat: PastConversation, query: string): boolean {
  const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const haystack = fold(`${chatTitle(chat)} ${chat.folder ?? ''} ${chat.prompt ?? ''}`);
  return fold(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}
