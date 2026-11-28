/**
 * Apps (Dani, 2026-11-28: "id like to work on my apps, all of them are on my repo. That is my
 * development environment"): his GitHub repos next to the clones on this Mac. Pure parts, unit tested.
 */

export interface AppRepo {
  name: string;
  description: string;
  url: string;
  language: string | null;
  /** Milliseconds; last push to GitHub. */
  pushedAt: number;
  /** The clone on this Mac, if there is one. */
  local: LocalClone | null;
}

export interface LocalClone {
  path: string;
  branch: string | null;
  /** Files changed and not committed. */
  changes: number;
  lastCommit: { message: string; at: number } | null;
}

export interface AppsState {
  githubUser: string;
  repos: AppRepo[];
  error: string | null;
}

export interface AppsApi {
  list(force?: boolean): Promise<AppsState>;
  /** Clones the repo into ~/Apps/<name> and returns the new state. */
  clone(name: string): Promise<AppsState>;
  setUser(user: string): Promise<AppsState>;
}

export const APPS_CHANNELS = {
  appsList: 'apps:list',
  appsClone: 'apps:clone',
  appsSetUser: 'apps:setUser',
} as const;

export const DEFAULT_GITHUB_USER = 'greenducktape';

export function isGithubUser(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(value);
}

export function isRepoName(value: unknown): value is string {
  return typeof value === 'string' && /^[\w.-]{1,100}$/.test(value) && value !== '.' && value !== '..';
}

/** "owner/name" from a git remote URL (https or ssh), lower-cased; null for other hosts. */
export function repoFromRemote(remote: string): string | null {
  const match = remote.trim().match(/github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  return match ? `${match[1]}/${match[2]}`.toLowerCase() : null;
}

/** Counts changed files and reads the branch from `git status --porcelain -b`. */
export function parseStatus(output: string): { branch: string | null; changes: number } {
  const lines = output.split('\n').filter(Boolean);
  const head = lines[0]?.startsWith('## ') ? lines.shift() : undefined;
  const branch = head ? (head.slice(3).split('...')[0]?.replace(/^No commits yet on /, '') ?? null) : null;
  return { branch: branch && !branch.startsWith('HEAD') ? branch : null, changes: lines.length };
}

/** Repos with a clone first (most recently worked on), then the rest by last push. */
export function sortRepos(repos: AppRepo[]): AppRepo[] {
  const worked = (repo: AppRepo) => Math.max(repo.pushedAt, repo.local?.lastCommit?.at ?? 0);
  return [...repos].sort((a, b) => Number(Boolean(b.local)) - Number(Boolean(a.local)) || worked(b) - worked(a));
}
