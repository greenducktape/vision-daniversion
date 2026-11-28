import { app, ipcMain } from 'electron';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { IPC } from '../../../shared/ipc';
import {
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
import { CodaError, fetchBoardRows, setRowStatus } from './codaClient';

const projects = createJsonListStore<Project>('projects.json', normalizeProjects, IPC.projectsChanged);

interface Settings {
  codaToken?: string;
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
    const rows = await fetchBoardRows(key);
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
      notes: '',
      createdAt: now,
      updatedAt: now,
    };
    return commit([...load(), project].slice(-MAX_PROJECTS));
  });

  ipcMain.handle(IPC.projectsUpdate, async (_event, id: unknown, change: unknown) => {
    const valid = cleanChange(change);
    if (typeof id !== 'string' || !valid) return load();
    const project = load().find((item) => item.id === id);
    const key = token();
    // A linked post's status lives in Coda: change it there too, so the team sees it.
    if (project?.codaRowId && key && valid.status && isProjectStatus(valid.status) && valid.status !== project.status) {
      try {
        await setRowStatus(key, project.codaRowId, valid.status);
      } catch (error) {
        logError('Could not set the status in Coda', error);
      }
    }
    return commit(applyChange(load(), id, valid, Date.now()));
  });

  ipcMain.handle(IPC.projectsRemove, (_event, id: unknown) => {
    if (typeof id !== 'string') return load();
    return commit(load().filter((project) => project.id !== id));
  });

  registerSync();
}
