import { BrowserWindow, ipcMain, nativeImage } from 'electron';
import { statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { IPC } from '../../shared/ipc';
import { isInsideFolder } from '../paths';

const MAX_CACHED = 600;
const MAX_PARALLEL = 4;
const cache = new Map<string, string | null>();
let running = 0;
const waiting: Array<() => void> = [];

/** Files VISION may show: the user's own files and temporary output, never keys or app secrets. */
export function mayShow(path: unknown): path is string {
  if (typeof path !== 'string' || !path.startsWith('/')) return false;
  const home = homedir();
  const secret = ['.ssh', '.gnupg', '.aws', join('Library', 'Keychains')].some((part) => isInsideFolder(join(home, part), path));
  const allowed = isInsideFolder(home, path) || isInsideFolder('/private/tmp', path) || isInsideFolder('/tmp', path) || isInsideFolder('/Volumes', path);
  try {
    return allowed && !secret && statSync(path).isFile();
  } catch {
    return false;
  }
}

async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function thumbnail(path: string, size: number): Promise<string | null> {
  const key = `${path}|${size}|${statSync(path).mtimeMs}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const url = await slot(async () => {
    try {
      const image = await nativeImage.createThumbnailFromPath(path, { width: size, height: size });
      return image.isEmpty() ? null : image.toDataURL();
    } catch {
      return null;
    }
  });
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(key, url);
  return url;
}

let previewing: { window: BrowserWindow; path: string } | null = null;

export function registerQuickLook(): void {
  ipcMain.handle(IPC.quickLookThumbnail, (_event, path: unknown, size: unknown) => {
    if (!mayShow(path)) return null;
    const pixels = Math.min(512, Math.max(16, Math.round(Number(size) || 64)));
    return thumbnail(path, pixels);
  });
  ipcMain.on(IPC.quickLookToggle, (event, path: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window || !mayShow(path)) return;
    if (previewing?.window === window && previewing.path === path) {
      window.closeFilePreview();
      previewing = null;
      return;
    }
    window.previewFile(path);
    previewing = { window, path };
  });
}
