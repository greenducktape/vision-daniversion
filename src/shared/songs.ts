/** Songs Dani downloads from facebook.com/sound, kept in ~/Projekte/Lieder (Dani, 2026-12-05). */

export interface Song {
  path: string;
  name: string;
  size: number;
  addedAt: number;
}

export interface SongDownload {
  id: string;
  name: string;
  received: number;
  /** 0 when the server didn't say. */
  total: number;
  state: 'progress' | 'done' | 'failed';
}

export const SONG_CHANNELS = {
  songsList: 'songs:list',
  songsDownload: 'songs:download',
} as const;

export interface SongsApi {
  /** ~/Projekte/Lieder, newest first. */
  list(): Promise<Song[]>;
  /** Progress of a song being downloaded on the Sound page. */
  onDownload(callback: (download: SongDownload) => void): () => void;
}

export const SONG_EXTENSIONS = ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'flac', 'mp4'];

export function isSong(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return name.includes('.') && !name.startsWith('.') && SONG_EXTENSIONS.includes(ext);
}

/** "Upbeat Summer – Artist.mp3" → "Upbeat Summer – Artist". */
export function songTitle(name: string): string {
  return name.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim() || name;
}
