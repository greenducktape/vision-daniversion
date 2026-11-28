import { app, ipcMain } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IPC } from '../../../shared/ipc';
import { driveFileId } from '../../../shared/projects';

/**
 * Preview images of a post's Drive file (Dani, 2026-11-28: "see the thumbnail of the video, foto,
 * caroussel"). Drive serves them without sign-in for files shared by link, which BWTV's are
 * (Metricool needs that). Saved in userData/thumbnails so each is fetched once.
 */
const WIDTH = 480;
const failed = new Map<string, number>();
const RETRY_FAILED_MS = 30 * 60_000;
const pending = new Map<string, Promise<string | null>>();

/** At most a few downloads at a time: "All" asks for 100+ previews at once, Google slows down a burst. */
const MAX_PARALLEL = 4;
let running = 0;
const queue: Array<() => void> = [];

async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => queue.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    queue.shift()?.();
  }
}

const folder = () => join(app.getPath('userData'), 'thumbnails');
const toDataUrl = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString('base64')}`;

async function fetchThumbnail(id: string): Promise<string | null> {
  const path = join(folder(), `${id}.jpg`);
  try {
    return toDataUrl(await readFile(path), 'image/jpeg');
  } catch {
    // Not saved yet.
  }
  if ((failed.get(id) ?? 0) > Date.now() - RETRY_FAILED_MS) return null;
  return limited(() => download(id, path));
}

async function download(id: string, path: string): Promise<string | null> {
  try {
    const response = await fetch(`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${WIDTH}`, { signal: AbortSignal.timeout(20_000) });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.startsWith('image/')) throw new Error(`no image (${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await mkdir(folder(), { recursive: true });
    await writeFile(path, bytes, { mode: 0o600 });
    return toDataUrl(bytes, type);
  } catch {
    // Private file, folder link or offline: no preview, try again later.
    failed.set(id, Date.now());
    return null;
  }
}

export function registerThumbnails(): void {
  ipcMain.handle(IPC.projectsThumbnail, (_event, link: unknown) => {
    const id = typeof link === 'string' ? driveFileId(link) : null;
    if (!id) return null;
    const task = pending.get(id) ?? fetchThumbnail(id).finally(() => pending.delete(id));
    pending.set(id, task);
    return task;
  });
}
