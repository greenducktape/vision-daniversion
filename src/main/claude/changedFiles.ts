import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { PostFile } from '../../shared/postFiles';
import { isWorkFolder } from '../workspace/quickLook';

const MAX_FILES = 40;
const MAX_FOLDERS = 3000;
const SKIPPED = new Set(['node_modules', 'dist', 'out', 'build', '.git']);

/**
 * Files in a chat's folder changed since a turn began, newest first (Dani, 2026-12-05, after Workbench):
 * what Claude made, also through scripts (a rendered video), not only through its Write tool.
 */
export async function filesChangedSince(folder: unknown, since: unknown): Promise<PostFile[]> {
  if (!isWorkFolder(folder) || typeof since !== 'number' || !Number.isFinite(since)) return [];
  const found: PostFile[] = [];
  const queue: [string, string][] = [[folder, '']];
  let visited = 0;
  while (queue.length > 0 && visited < MAX_FOLDERS) {
    const [dir, rel] = queue.shift() as [string, string];
    visited += 1;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.') || SKIPPED.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) queue.push([path, rel ? `${rel}/${entry.name}` : entry.name]);
      else if (entry.isFile()) {
        const info = await stat(path).catch(() => null);
        if (info && info.mtimeMs >= since) found.push({ path, name: entry.name, dir: rel, size: info.size, modifiedAt: info.mtimeMs });
      }
    }
  }
  return found.sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, MAX_FILES);
}
