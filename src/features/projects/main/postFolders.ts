import { mkdirSync, readdirSync, renameSync, rmdirSync, statSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { Project } from '../../../shared/projects';
import type { PostFile } from '../../../shared/postFiles';
import { POST_SUBFOLDERS, postFolderName } from '../../../shared/projectPlaces';
import { projectsRoot } from '../../../main/finderFolders';

/**
 * One folder per post (Dani, 2026-12-05): ~/Projekte/BWTV/2026-12 Recap Bretten/ with Rohmaterial,
 * Arbeit and Export inside. Posts still being worked on get theirs on their own.
 */

export function postsRoot(): string {
  const root = join(projectsRoot(), 'BWTV');
  mkdirSync(root, { recursive: true });
  return root;
}

export function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function addSubfolders(folder: string): void {
  for (const name of POST_SUBFOLDERS) mkdirSync(join(folder, name), { recursive: true });
}

export function makePostFolder(project: Pick<Project, 'title' | 'createdAt'>): string {
  const root = postsRoot();
  const folder = join(root, postFolderName(project.title, project.createdAt, readdirSync(root)));
  mkdirSync(folder, { recursive: true });
  addSubfolders(folder);
  return folder;
}

/** Still being worked on: not posted, not dropped. */
export function isActive(project: Project): boolean {
  return project.status !== 'Posted' && project.status !== 'Canceled';
}

function isEmptyFolder(path: string): boolean {
  try {
    return readdirSync(path).filter((name) => name !== '.DS_Store').length === 0;
  } catch {
    return false;
  }
}

/**
 * Every active post gets its folder; empty folders from before the BWTV/ layout (named like files,
 * "Liga-Motion.mp4") are removed and made again in the new place. A folder with files stays where it is.
 */
export function ensurePostFolders(projects: Project[]): Project[] | null {
  let changed = false;
  const next = projects.map((project) => {
    let current = project;
    const old = current.folder;
    if (old && dirname(old) === projectsRoot() && isEmptyFolder(old)) {
      try {
        rmdirSync(old);
        current = { ...current, folder: undefined };
        changed = true;
      } catch {
        // Still in use: leave it.
      }
    }
    if (current.folder && !isDirectory(current.folder)) {
      current = { ...current, folder: undefined };
      changed = true;
    }
    if (!current.folder && isActive(current)) {
      current = { ...current, folder: makePostFolder(current) };
      changed = true;
    }
    return current;
  });
  return changed ? next : null;
}

/**
 * A renamed post's folder takes the new name ("New post" → "Interview Präsident"), until a chat has
 * been told where it is; after that it stays, so the chat's paths keep working.
 */
export function followTitle(project: Project, before: Project): Project {
  if (project.title === before.title || !before.folder || project.chats.length > 0 || !isDirectory(before.folder)) return project;
  const root = postsRoot();
  if (dirname(before.folder) !== root) return project;
  const others = readdirSync(root).filter((name) => name !== basename(before.folder as string));
  const folder = join(root, postFolderName(project.title, project.createdAt, others));
  try {
    if (folder !== before.folder) renameSync(before.folder, folder);
    return { ...project, folder };
  } catch {
    return project;
  }
}

const MAX_FILES = 1500;
const MAX_DEPTH = 4;

/** Every file in a post's folder, hidden files and node_modules left out. */
export async function listPostFiles(folder: string): Promise<PostFile[]> {
  const files: PostFile[] = [];
  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > MAX_DEPTH || files.length >= MAX_FILES) return;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || files.length >= MAX_FILES) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path, rel ? `${rel}/${entry.name}` : entry.name, depth + 1);
      else if (entry.isFile()) {
        const info = await stat(path).catch(() => null);
        if (info) files.push({ path, name: entry.name, dir: rel, size: info.size, modifiedAt: info.mtimeMs });
      }
    }
  };
  await walk(folder, '', 0);
  return files;
}
