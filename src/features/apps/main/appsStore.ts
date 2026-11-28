import { app, ipcMain } from 'electron';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { IPC } from '../../../shared/ipc';
import { DEFAULT_GITHUB_USER, isGithubUser, isRepoName, parseStatus, repoFromRemote, type AppRepo, type AppsState, type LocalClone } from '../../../shared/apps';
import { createDocumentStore } from '../../../main/documentStore';
import { getAppState } from '../../../main/stateStore';
import { logError } from '../../../main/log';

const run = promisify(execFile);
const CACHE_MS = 10 * 60_000;
/** New clones go here. */
const CLONE_ROOT = join(homedir(), 'Apps');
/** Folders macOS guards with a permission prompt: never scanned, so looking for apps asks for nothing. */
const PROTECTED = new Set(['Desktop', 'Documents', 'Downloads', 'Library', 'Pictures', 'Music', 'Movies', 'Public', 'Applications']);

const settings = createDocumentStore<{ githubUser?: string }>({
  path: () => join(app.getPath('userData'), 'apps.json'),
  read: (raw) => (typeof raw === 'object' && raw !== null ? (raw as { githubUser?: string }) : {}),
});

const user = () => (isGithubUser(settings.get().githubUser) ? (settings.get().githubUser as string) : DEFAULT_GITHUB_USER);

interface RemoteRepo {
  name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  pushed_at: string;
}

let remoteCache: { user: string; at: number; repos: RemoteRepo[] } | null = null;

async function remoteRepos(force: boolean): Promise<RemoteRepo[]> {
  const who = user();
  if (!force && remoteCache?.user === who && Date.now() - remoteCache.at < CACHE_MS) return remoteCache.repos;
  const response = await fetch(`https://api.github.com/users/${who}/repos?per_page=100&sort=pushed`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'VISION' },
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 404) throw new Error(`GitHub has no user "${who}".`);
  if (!response.ok) throw new Error(`GitHub answered ${response.status}. Try again in a minute.`);
  const repos = (await response.json()) as RemoteRepo[];
  remoteCache = { user: who, at: Date.now(), repos };
  return repos;
}

/** Folders that may hold clones: home's own subfolders, ~/Apps, Android Studio's, and recently opened folders. */
function candidateFolders(): string[] {
  const home = homedir();
  const children = (dir: string) => {
    try {
      return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => join(dir, entry.name));
    } catch {
      return [];
    }
  };
  const homeChildren = children(home).filter((dir) => !PROTECTED.has(dir.slice(home.length + 1)));
  return [...new Set([...homeChildren, ...children(CLONE_ROOT), ...children(join(home, 'AndroidStudioProjects')), ...getAppState().recentFolders])];
}

async function git(path: string, args: string[]): Promise<string> {
  const { stdout } = await run('git', ['-C', path, ...args], { timeout: 10_000 });
  return stdout;
}

async function readClone(path: string): Promise<{ repo: string; clone: LocalClone } | null> {
  if (!existsSync(join(path, '.git'))) return null;
  try {
    const repo = repoFromRemote(await git(path, ['config', '--get', 'remote.origin.url']));
    if (!repo) return null;
    const { branch, changes } = parseStatus(await git(path, ['status', '--porcelain', '-b']));
    const log = (await git(path, ['log', '-1', '--format=%s%x00%ct']).catch(() => '')).trim();
    const [message, seconds] = log.split('\0');
    return { repo, clone: { path, branch, changes, lastCommit: message ? { message, at: Number(seconds) * 1000 } : null } };
  } catch {
    return null;
  }
}

async function state(force = false): Promise<AppsState> {
  const who = user();
  const clones = new Map<string, LocalClone>();
  for (const found of await Promise.all(candidateFolders().map(readClone))) {
    if (found && !clones.has(found.repo)) clones.set(found.repo, found.clone);
  }
  try {
    const repos: AppRepo[] = (await remoteRepos(force)).map((repo) => ({
      name: repo.name,
      description: repo.description ?? '',
      url: repo.html_url,
      language: repo.language,
      pushedAt: Date.parse(repo.pushed_at) || 0,
      local: clones.get(`${who}/${repo.name}`.toLowerCase()) ?? null,
    }));
    return { githubUser: who, repos, error: null };
  } catch (error) {
    if (!(error instanceof Error && /GitHub/.test(error.message))) logError('Could not list GitHub repos', error);
    return { githubUser: who, repos: [], error: error instanceof Error && /GitHub/.test(error.message) ? error.message : 'Could not reach GitHub. Check the internet connection.' };
  }
}

export function registerApps(): void {
  ipcMain.handle(IPC.appsList, (_event, force: unknown) => state(force === true));
  ipcMain.handle(IPC.appsSetUser, async (_event, value: unknown) => {
    if (isGithubUser(value)) await settings.set({ githubUser: value });
    return state(true);
  });
  ipcMain.handle(IPC.appsClone, async (_event, name: unknown) => {
    if (!isRepoName(name)) return state();
    const target = join(CLONE_ROOT, name);
    if (!existsSync(target)) {
      try {
        await run('git', ['clone', '--', `https://github.com/${user()}/${name}.git`, target], { timeout: 5 * 60_000 });
      } catch (error) {
        logError(`Could not clone ${name}`, error);
        return { ...(await state()), error: `Could not clone ${name}. Is git installed and the repo still there?` };
      }
    }
    return state();
  });
}
