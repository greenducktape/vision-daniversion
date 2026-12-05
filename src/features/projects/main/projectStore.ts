import { app, ipcMain, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, renameSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { IPC } from '../../../shared/ipc';
import {
  addChat,
  applyChange,
  cleanChange,
  isProjectKind,
  isProjectStatus,
  MAX_PROJECTS,
  mergeCodaRows,
  normalizeProjects,
  type Project,
  type ProjectsSync,
} from '../../../shared/projects';
import { createDocumentStore } from '../../../main/documentStore';
import { createJsonListStore } from '../../../main/jsonListStore';
import { decryptSecret, encryptSecret } from '../../../main/secrets';
import { logError } from '../../../main/log';
import { CodaError, fetchBoardRows, insertRow, updateRowCells } from './codaClient';
import { projectFolderName } from '../../../shared/projectPlaces';
import { projectsRoot } from '../../../main/finderFolders';

const AUTO_SYNC_MS = 5 * 60_000;

const projects = createJsonListStore<Project>('projects.json', normalizeProjects, IPC.projectsChanged);

interface Settings {
  codaToken?: string;
  /** Coda rows Dani deleted in VISION: the sync doesn't bring them back. */
  ignoredRows?: string[];
  lastSync?: number;
  lastError?: string;
}

const settings = createDocumentStore<Settings>({
  path: () => join(app.getPath('userData'), 'projects-settings.json'),
  read: (raw) => (typeof raw === 'object' && raw !== null ? (raw as Settings) : {}),
});

function token(): string | null {
  return decryptSecret(settings.get().codaToken);
}

function syncState(): ProjectsSync {
  const { lastSync, lastError } = settings.get();
  return { connected: token() !== null, lastSync: lastSync ?? null, error: lastError ?? null };
}

function saveSettings(change: Partial<Settings>): void {
  settings.set({ ...settings.get(), ...change }).catch((error: unknown) => logError('Could not save projects-settings.json', error));
}

async function syncFromCoda(): Promise<ProjectsSync> {
  const key = token();
  if (!key) return syncState();
  try {
    const ignored = new Set(settings.get().ignoredRows ?? []);
    const rows = (await fetchBoardRows(key)).filter((row) => !ignored.has(row.rowId));
    projects.commit(mergeCodaRows(projects.load(), rows, Date.now(), randomUUID));
    saveSettings({ lastSync: Date.now(), lastError: undefined });
  } catch (error) {
    if (!(error instanceof CodaError)) logError('Coda sync failed', error);
    saveSettings({ lastError: error instanceof CodaError ? error.message : 'Could not reach Coda. Check the internet connection.' });
  }
  return syncState();
}

function registerSync(): void {
  ipcMain.handle(IPC.projectsSyncState, () => syncState());
  ipcMain.handle(IPC.projectsSync, () => syncFromCoda());
  ipcMain.handle(IPC.projectsSetToken, async (_event, value: unknown) => {
    if (value === null) {
      saveSettings({ codaToken: undefined, lastError: undefined });
      return syncState();
    }
    if (typeof value !== 'string' || value.trim().length < 10) return { ...syncState(), error: 'That does not look like a Coda API token.' };
    const clean = value.trim();
    try {
      await fetchBoardRows(clean);
    } catch (error) {
      return { ...syncState(), error: error instanceof CodaError ? error.message : 'Could not reach Coda.' };
    }
    saveSettings({ codaToken: encryptSecret(clean), lastError: undefined });
    return syncFromCoda();
  });
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Google Drive for desktop's folders on this Mac (My Drive, Shared drives), where the post media live. */
function driveFolders(): string[] {
  const root = join(homedir(), 'Library', 'CloudStorage');
  try {
    return readdirSync(root)
      .filter((name) => name.startsWith('GoogleDrive-'))
      .flatMap((name) => readdirSync(join(root, name)).filter((child) => !child.startsWith('.')).map((child) => join(root, name, child)));
  } catch {
    return [];
  }
}

/** A new folder in ~/Projekte named after the project. */
function makeProjectFolder(title: string): string {
  const root = projectsRoot();
  const folder = join(root, projectFolderName(title, readdirSync(root)));
  mkdirSync(folder, { recursive: true });
  return folder;
}

/**
 * A renamed project's folder takes the new name ("New post" → "Interview Präsident"), until a
 * chat has been told where it is; after that it stays, so the chat's paths keep working.
 */
function followTitle(project: Project, before: Project): Project {
  if (project.title === before.title || !before.folder || project.chats.length > 0 || !isDirectory(before.folder)) return project;
  const root = projectsRoot();
  if (dirname(before.folder) !== root) return project;
  const others = readdirSync(root).filter((name) => name !== basename(before.folder as string));
  const folder = join(root, projectFolderName(project.title, others));
  try {
    if (folder !== before.folder) renameSync(before.folder, folder);
    return { ...project, folder };
  } catch {
    return project;
  }
}

export function registerProjects(): void {
  ipcMain.handle(IPC.projectsDriveFolders, () => driveFolders());
  const { load, commit } = projects;
  ipcMain.handle(IPC.projectsList, () => load());

  ipcMain.handle(IPC.projectsAdd, (_event, title: unknown, kind: unknown) => {
    const now = Date.now();
    const project: Project = {
      id: randomUUID(),
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 300) : 'New post',
      kind: isProjectKind(kind) ? kind : 'post',
      status: 'In Arbeit',
      driveLinks: [],
      caption: '',
      chats: [],
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    // Its folder comes with it, ready for the raw videos and the exports (Dani, 2026-11-30).
    return commit([...load(), { ...project, folder: makeProjectFolder(project.title) }].slice(-MAX_PROJECTS));
  });

  ipcMain.handle(IPC.projectsUpdate, async (_event, id: unknown, change: unknown) => {
    const valid = cleanChange(change);
    if (typeof id !== 'string' || !valid) return load();
    const project = load().find((item) => item.id === id);
    // A linked post's status and caption live in Coda: change them there first, so the team sees
    // them and the next sync doesn't undo them. If Coda refuses, nothing changes here either.
    const cells = {
      ...(valid.status && isProjectStatus(valid.status) && valid.status !== project?.status ? { status: valid.status } : {}),
      ...(valid.caption !== undefined && valid.caption !== project?.caption ? { caption: valid.caption } : {}),
    };
    if (project?.codaRowId && Object.keys(cells).length > 0) {
      const key = token();
      if (!key) throw new CodaError('Connect Coda first: this post lives on the Coda board.');
      await updateRowCells(key, project.codaRowId, cells);
    }
    const updated = applyChange(load(), id, valid, Date.now());
    return commit(project && valid.title ? updated.map((item) => (item.id === id ? followTitle(item, project) : item)) : updated);
  });

  ipcMain.handle(IPC.projectsAddChat, (_event, id: unknown, sessionId: unknown) => {
    if (typeof id !== 'string' || typeof sessionId !== 'string') return load();
    return commit(addChat(load(), id, sessionId, Date.now()));
  });

  // One folder per project in ~/Projekte for its raw files, where Claude works too (Dani, 2026-11-30).
  ipcMain.handle(IPC.projectsFolder, (_event, id: unknown) => {
    const project = load().find((item) => item.id === id);
    if (!project) return load();
    if (project.folder && isDirectory(project.folder)) return load();
    const folder = makeProjectFolder(project.title);
    return commit(load().map((item) => (item.id === project.id ? { ...item, folder, updatedAt: Date.now() } : item)));
  });

  // Dani, 2026-12-05: a post made here has to reach the board, its caption above all.
  ipcMain.handle(IPC.projectsAddToCoda, async (_event, id: unknown) => {
    const project = load().find((item) => item.id === id);
    if (!project || project.codaRowId) return load();
    const key = token();
    if (!key) throw new CodaError('Connect Coda first (Sync → Connect).');
    const rowId = await insertRow(key, { title: project.title, status: project.status, caption: project.caption, link: project.driveLinks[0] ?? '' });
    return commit(load().map((item) => (item.id === project.id ? { ...item, codaRowId: rowId, updatedAt: Date.now() } : item)));
  });

  ipcMain.on(IPC.projectsRevealFolder, (_event, id: unknown) => {
    const folder = load().find((item) => item.id === id)?.folder;
    if (folder && isDirectory(folder)) void shell.openPath(folder);
  });

  ipcMain.handle(IPC.projectsRemove, (_event, id: unknown) => {
    if (typeof id !== 'string') return load();
    const rowId = load().find((project) => project.id === id)?.codaRowId;
    if (rowId) saveSettings({ ignoredRows: [...new Set([...(settings.get().ignoredRows ?? []), rowId])].slice(-2000) });
    return commit(load().filter((project) => project.id !== id));
  });

  registerSync();
  // Keeps statuses and new posts current without pressing Sync: shortly after start, then every 5 minutes.
  setTimeout(() => void syncFromCoda(), 5_000);
  setInterval(() => void syncFromCoda(), AUTO_SYNC_MS);
}
