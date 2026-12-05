import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, ipcMain, type DownloadItem } from 'electron';
import { isSong, SONG_CHANNELS, type Song, type SongDownload } from '../../../shared/songs';
import { projectsRoot } from '../../../main/finderFolders';

export function songsFolder(): string {
  return join(projectsRoot(), 'Lieder');
}

function listSongs(): Song[] {
  let names: string[];
  try {
    names = readdirSync(songsFolder());
  } catch {
    return [];
  }
  const songs: Song[] = [];
  for (const name of names.filter(isSong)) {
    try {
      const info = statSync(join(songsFolder(), name));
      if (info.isFile()) songs.push({ path: join(songsFolder(), name), name, size: info.size, addedAt: info.birthtimeMs || info.mtimeMs });
    } catch {
      // gone meanwhile
    }
  }
  return songs.sort((a, b) => b.addedAt - a.addedAt);
}

function tell(download: SongDownload): void {
  for (const window of BrowserWindow.getAllWindows()) if (!window.isDestroyed()) window.webContents.send(SONG_CHANNELS.songsDownload, download);
}

let nextId = 0;

/** Reports a song download's progress to every window, so the Sound page can show it. */
export function trackSongDownload(item: DownloadItem): void {
  const id = `song-${++nextId}`;
  const name = item.getFilename();
  const report = (state: SongDownload['state']) => tell({ id, name, received: item.getReceivedBytes(), total: item.getTotalBytes(), state });
  report('progress');
  item.on('updated', () => report('progress'));
  item.once('done', (_event, state) => report(state === 'completed' ? 'done' : 'failed'));
}

export function registerSongs(): void {
  ipcMain.handle(SONG_CHANNELS.songsList, () => listSongs());
}
