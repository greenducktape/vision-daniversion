import { ipcMain, type WebContents } from 'electron';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { projectsRoot } from '../../../main/finderFolders';
import { IPC } from '../../../shared/ipc';
import {
  DEFAULT_EFFORT,
  DEFAULT_PERMISSION_MODE,
  FREE_CHATS_FOLDER,
  isEffortLevel,
  isModelName,
  isSessionId,
  type ChatStartResult,
} from '../../../shared/claudeChat';
import { onWindowClosed, windowContextFor } from '../../../main/windows';
import { isPermissionMode, startClaude, toClaudeMessage, type ClaudeRun } from '../../../main/claude/claudeProcess';
import { findTranscript, folderOfTranscript } from '../../../main/claude/transcripts';
import { isWorkFolder } from '../../../main/workspace/quickLook';

export { toClaudeMessage };

interface ChatSession {
  run: ClaudeRun;
  owner: WebContents;
}

const sessions = new Map<number, ChatSession>();
let nextId = 1;

/**
 * Where the chat runs: a saved chat where it ran before (so it continues, Dani 2026-12-05: "where
 * are my past chats?"), else the folder asked for (a project's), else the window's folder.
 */
async function chatFolder(owner: WebContents, record: Record<string, unknown>): Promise<string | null> {
  const resume = record['resumeSessionId'];
  if (isSessionId(resume)) {
    const transcript = await findTranscript(resume, windowContextFor(owner)?.folder);
    const ranIn = transcript ? await folderOfTranscript(transcript) : null;
    if (isWorkFolder(ranIn)) return ranIn;
  }
  if (record['folder'] === FREE_CHATS_FOLDER) {
    const free = join(projectsRoot(), 'Chats');
    mkdirSync(free, { recursive: true });
    return free;
  }
  if (isWorkFolder(record['folder'])) return record['folder'];
  return windowContextFor(owner)?.folder ?? null;
}

async function startChat(owner: WebContents, options: unknown): Promise<ChatStartResult> {
  const record = (options ?? {}) as Record<string, unknown>;
  const folder = await chatFolder(owner, record);
  if (!folder) return { ok: false, reason: 'no-folder', message: 'Open a folder first.' };
  const id = nextId++;
  const send = (channel: string, payload: object) => {
    if (!owner.isDestroyed()) owner.send(channel, payload);
  };
  const started = await startClaude({
    folder,
    mode: isPermissionMode(record['permissionMode']) ? record['permissionMode'] : DEFAULT_PERMISSION_MODE,
    resumeId: isSessionId(record['resumeSessionId']) ? record['resumeSessionId'] : null,
    model: isModelName(record['model']) ? record['model'] : null,
    effort: isEffortLevel(record['effort']) ? record['effort'] : DEFAULT_EFFORT,
    onEvent: (event) => send(IPC.chatEvent, { id, event }),
    onExit: (exitCode, errorTail) => {
      sessions.delete(id);
      send(IPC.chatExit, { id, exitCode, errorTail });
    },
  });
  if (!started.ok) return started;
  sessions.set(id, { run: started.run, owner });
  return { ok: true, id, folder };
}

function ownedSession(sender: WebContents, id: unknown): ChatSession | undefined {
  const session = typeof id === 'number' ? sessions.get(id) : undefined;
  return session && session.owner === sender ? session : undefined;
}

function stopSession(id: number, session: ChatSession): void {
  sessions.delete(id);
  session.run.stop();
}

/** Main-process side of the Claude chat: one `claude -p` stream-json process per chat tab. */
export function registerClaudeChat(): void {
  ipcMain.handle(IPC.chatStart, (event, options: unknown) => startChat(event.sender, options));
  ipcMain.on(IPC.chatSend, (event, id: unknown, outgoing: unknown) => {
    const session = ownedSession(event.sender, id);
    const message = toClaudeMessage(outgoing);
    if (session && message) session.run.write(message);
  });
  ipcMain.on(IPC.chatStop, (event, id: unknown) => {
    const session = ownedSession(event.sender, id);
    if (session) stopSession(id as number, session);
  });
  onWindowClosed(({ webContents }) => {
    for (const [id, session] of sessions) if (session.owner === webContents) stopSession(id, session);
  });
}

export function stopAllChats(): void {
  for (const [id, session] of sessions) stopSession(id, session);
}
