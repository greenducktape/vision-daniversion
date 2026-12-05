import { ipcMain } from 'electron';
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { IPC } from '../../shared/ipc';
import { isSessionId, type PastConversation } from '../../shared/claudeChat';
import { windowContextFor } from '../windows';
import { isInsideFolder } from '../paths';
import { isWorkFolder } from '../workspace/quickLook';
import { filesChangedSince } from './changedFiles';

/** Where Claude Code keeps its transcripts. Tests point it at a fixture folder. */
const PROJECTS_DIR = process.env['VISION_CLAUDE_PROJECTS_DIR'] ?? join(homedir(), '.claude', 'projects');
const MAX_LISTED = 20;
const TITLE_SCAN_BYTES = 64 * 1024;
const MAX_TRANSCRIPT_BYTES = 50 * 1024 * 1024;

/** Claude Code names a folder's transcript directory after its path, with every other character as "-". */
export function transcriptDirFor(folder: string): string {
  return join(PROJECTS_DIR, folder.replace(/[^a-zA-Z0-9]/g, '-'));
}

/** The conversation's name: Claude's own title if there is one, else the last prompt. */
/** The last thing typed in the chat, for searching (Claude Code saves it as "last-prompt"). */
export function lastPromptFromTail(tail: string): string | null {
  let prompt: string | null = null;
  for (const line of tail.split('\n')) {
    if (!line.includes('"last-prompt"')) continue;
    try {
      const entry = JSON.parse(line) as Record<string, unknown>;
      if (typeof entry['lastPrompt'] === 'string') prompt = entry['lastPrompt'];
    } catch {
      // A cut line.
    }
  }
  return prompt ? prompt.slice(0, 400) : null;
}

export function titleFromTail(tail: string): string | null {
  let aiTitle: string | null = null;
  let lastPrompt: string | null = null;
  for (const line of tail.split('\n')) {
    if (!line.includes('"ai-title"') && !line.includes('"last-prompt"')) continue;
    try {
      const entry = JSON.parse(line) as Record<string, unknown>;
      if (entry['type'] === 'ai-title' && typeof entry['aiTitle'] === 'string') aiTitle = entry['aiTitle'];
      if (entry['type'] === 'last-prompt' && typeof entry['lastPrompt'] === 'string') lastPrompt = entry['lastPrompt'];
    } catch {
      // A line cut by the scan window; ignore it.
    }
  }
  const title = aiTitle ?? lastPrompt;
  return title ? title.slice(0, 120) : null;
}

async function readTail(path: string, size: number): Promise<string> {
  const handle = await open(path, 'r');
  try {
    const length = Math.min(size, TITLE_SCAN_BYTES);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally {
    await handle.close();
  }
}

export async function listConversations(folder: string): Promise<PastConversation[]> {
  return listConversationsIn(transcriptDirFor(folder));
}

async function listConversationsIn(dir: string): Promise<PastConversation[]> {
  let names: string[];
  try {
    names = (await readdir(dir)).filter((name) => isSessionId(name.replace(/\.jsonl$/, '')) && name.endsWith('.jsonl'));
  } catch {
    return [];
  }
  const withTimes = await Promise.all(
    names.map(async (name) => ({ name, info: await stat(join(dir, name)) })),
  );
  const recent = withTimes.sort((a, b) => b.info.mtimeMs - a.info.mtimeMs).slice(0, MAX_LISTED);
  return Promise.all(
    recent.map(async ({ name, info }) => {
      const tail = await readTail(join(dir, name), info.size);
      const prompt = lastPromptFromTail(tail);
      return {
        sessionId: name.replace(/\.jsonl$/, ''),
        title: titleFromTail(tail) ?? 'Untitled conversation',
        updatedAt: info.mtimeMs,
        ...(prompt ? { prompt } : {}),
      };
    }),
  );
}

/** The messages of a saved conversation, in the same shape as live stream events. */
export function messagesFromTranscript(text: string): unknown[] {
  const events: unknown[] = [];
  for (const line of text.split('\n')) {
    if (!line.includes('"message"')) continue;
    try {
      const entry = JSON.parse(line) as Record<string, unknown>;
      const type = entry['type'];
      if ((type !== 'user' && type !== 'assistant') || entry['isSidechain'] === true || entry['isMeta'] === true) continue;
      events.push({ type, message: entry['message'], history: true });
    } catch {
      // Skip lines that aren't JSON.
    }
  }
  return events;
}

/** Where a saved conversation's file is, whatever folder it ran in. */
export async function findTranscript(sessionId: string, folder?: string | null): Promise<string | null> {
  const name = `${sessionId}.jsonl`;
  const dirs = folder ? [transcriptDirFor(folder)] : [];
  try {
    dirs.push(...(await readdir(PROJECTS_DIR)).map((dir) => join(PROJECTS_DIR, dir)));
  } catch {
    // No transcripts at all yet.
  }
  for (const dir of dirs) {
    const path = join(dir, name);
    if (await stat(path).then((info) => info.isFile(), () => false)) return path;
  }
  return null;
}

/** The folder a conversation ran in, from the "cwd" Claude Code writes on its lines. */
export async function folderOfTranscript(path: string): Promise<string | null> {
  const handle = await open(path, 'r').catch(() => null);
  if (!handle) return null;
  try {
    const buffer = Buffer.alloc(TITLE_SCAN_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, TITLE_SCAN_BYTES, 0);
    const match = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(buffer.toString('utf8', 0, bytesRead));
    return match ? (JSON.parse(`"${match[1]}"`) as string) : null;
  } finally {
    await handle.close();
  }
}

const MAX_RECENT = 300;
const RECENT_FOLDERS = 40;

/** The newest chats across every folder, with the folder each ran in. */
export async function listRecentConversations(): Promise<PastConversation[]> {
  let dirs: { dir: string; mtimeMs: number }[];
  try {
    const names = await readdir(PROJECTS_DIR);
    dirs = (await Promise.all(names.map(async (name) => ({ dir: join(PROJECTS_DIR, name), mtimeMs: (await stat(join(PROJECTS_DIR, name)).catch(() => null))?.mtimeMs ?? 0 })))).filter((entry) => entry.mtimeMs > 0);
  } catch {
    return [];
  }
  const newest = dirs.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, RECENT_FOLDERS);
  return chatsWithFolders(newest.map(({ dir }) => dir));
}

/** Every saved chat that ran in `folder` or a folder inside it (a post's chats, Dani 2026-12-05). */
export async function listConversationsUnder(folder: string): Promise<PastConversation[]> {
  const prefix = transcriptDirFor(folder).slice(PROJECTS_DIR.length + 1);
  const names = await readdir(PROJECTS_DIR).catch(() => [] as string[]);
  const chats = await chatsWithFolders(names.filter((name) => name === prefix || name.startsWith(`${prefix}-`)).map((name) => join(PROJECTS_DIR, name)));
  return chats.filter((chat) => chat.folder === folder || chat.folder?.startsWith(`${folder}/`));
}

async function chatsWithFolders(dirs: string[]): Promise<PastConversation[]> {
  const lists = await Promise.all(
    dirs.map(async (dir) => {
      const chats = await listConversationsIn(dir);
      const first = chats[0];
      const folder = first ? await folderOfTranscript(join(dir, `${first.sessionId}.jsonl`)) : null;
      return folder ? chats.map((chat) => ({ ...chat, folder })) : [];
    }),
  );
  return lists.flat().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_RECENT);
}

export async function readConversation(folder: string | null, sessionId: string): Promise<unknown[]> {
  const path = await findTranscript(sessionId, folder);
  if (!path) return [];
  try {
    if ((await stat(path)).size > MAX_TRANSCRIPT_BYTES) return [];
    return messagesFromTranscript(await readFile(path, 'utf8'));
  } catch {
    return [];
  }
}

/** Read-only access to Claude Code's saved conversations for the window's folder. */
export function registerTranscripts(): void {
  ipcMain.handle(IPC.chatList, (event) => {
    const folder = windowContextFor(event.sender)?.folder;
    return folder ? listConversations(folder) : [];
  });
  ipcMain.handle(IPC.chatHistory, (event, sessionId: unknown) => {
    const folder = windowContextFor(event.sender)?.folder ?? null;
    return isSessionId(sessionId) ? readConversation(folder, sessionId) : [];
  });
  // Only chats in folders that still exist, not the Claude app's own scratch folders in ~/Library.
  ipcMain.handle(IPC.chatChangedFiles, (_event, folder: unknown, since: unknown) => filesChangedSince(folder, since));
  ipcMain.handle(IPC.chatInFolder, (_event, folder: unknown) => (isWorkFolder(folder) ? listConversationsUnder(folder) : []));
  ipcMain.handle(IPC.chatRecent, async () =>
    (await listRecentConversations()).filter((chat) => isWorkFolder(chat.folder) && !isInsideFolder(join(homedir(), 'Library'), chat.folder as string)),
  );
}
