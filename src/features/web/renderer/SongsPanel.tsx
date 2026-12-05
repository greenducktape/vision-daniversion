import { useEffect, useRef, useState } from 'react';
import { Download, FolderSearch, Pause, Play } from 'lucide-react';
import type { Song, SongDownload } from '../../../shared/songs';
import { songTitle } from '../../../shared/songs';
import { imageUrl } from '../../../shared/markdownImages';
import { fileSize } from '../../../shared/postFiles';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { startTreeDrag } from '../../../renderer/core/treeDrag';

function DownloadRow({ download }: { download: SongDownload }) {
  const percent = download.total > 0 ? Math.round((download.received / download.total) * 100) : null;
  const text = download.state === 'done' ? 'Gespeichert' : download.state === 'failed' ? 'Fehlgeschlagen' : percent === null ? fileSize(download.received) : `${percent} %`;
  return (
    <li className={`songs-download songs-${download.state}`} aria-label={`Download ${download.name}`}>
      <Download size={14} strokeWidth={1.75} className={download.state === 'progress' ? 'songs-pulse' : undefined} />
      <span className="truncate">{songTitle(download.name)}</span>
      <span className="caption">{text}</span>
      {download.state === 'progress' && <span className="songs-bar" style={{ width: `${percent ?? 40}%` }} />}
    </li>
  );
}

/** The songs already in ~/Projekte/Lieder, beside facebook.com/sound, with downloads as they run (Dani, 2026-12-05). */
export function SongsPanel() {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [downloads, setDownloads] = useState<SongDownload[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const load = () => {
      setNow(Date.now());
      void window.vision.songs.list().then(setSongs, () => setSongs([]));
    };
    load();
    const off = window.vision.songs.onDownload((download) => {
      setDownloads((list) => [download, ...list.filter((item) => item.id !== download.id)].slice(0, 5));
      if (download.state === 'done') load();
    });
    window.addEventListener('focus', load);
    return () => {
      off();
      window.removeEventListener('focus', load);
      audio.current?.pause();
    };
  }, []);

  const toggle = (song: Song) => {
    if (playing === song.path) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    audio.current?.pause();
    const player = new Audio(imageUrl(song.path));
    player.onended = () => setPlaying(null);
    void player.play().catch(() => setPlaying(null));
    audio.current = player;
    setPlaying(song.path);
  };

  const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const shown = (songs ?? []).filter((song) => fold(song.name).includes(fold(query.trim())));
  const folder = songs?.[0]?.path.replace(/\/[^/]+$/, '');

  return (
    <aside className="songs-panel" aria-label="Meine Lieder">
      <div className="songs-head">
        <span className="section-label">Meine Lieder {songs && <span className="caption">{songs.length}</span>}</span>
        {folder && (
          <button className="icon-button" title="Ordner im Finder zeigen" aria-label="Lieder im Finder zeigen" onClick={() => window.vision.fs.revealInFinder(folder)}>
            <FolderSearch size={14} strokeWidth={1.5} />
          </button>
        )}
      </div>
      {downloads.length > 0 && <ul className="songs-downloads">{downloads.map((download) => <DownloadRow key={download.id} download={download} />)}</ul>}
      {songs && songs.length > 6 && <input className="songs-search" placeholder="Lieder durchsuchen" value={query} onChange={(event) => setQuery(event.target.value)} />}
      {songs === null ? null : songs.length === 0 ? (
        <p className="caption songs-empty">Noch keine Lieder. Lade links ein Lied herunter, es landet hier und in ~/Projekte/Lieder.</p>
      ) : (
        <ul className="songs-list">
          {shown.map((song) => (
            <li
              key={song.path}
              className={`songs-row${playing === song.path ? ' songs-playing' : ''}`}
              draggable
              onDragStart={(event) => {
                event.preventDefault();
                startTreeDrag([song.path]);
              }}
              title={`${song.name}\nIn ein anderes Programm ziehen, z. B. CapCut oder Premiere`}
            >
              <button className="icon-button" aria-label={`${playing === song.path ? 'Pause' : 'Play'} ${songTitle(song.name)}`} onClick={() => toggle(song)}>
                {playing === song.path ? <Pause size={14} strokeWidth={1.75} /> : <Play size={14} strokeWidth={1.75} />}
              </button>
              <span className="songs-name truncate">{songTitle(song.name)}</span>
              <span className="caption">{timeAgo(song.addedAt, now)}</span>
              <button className="icon-button songs-reveal" title="Im Finder zeigen" aria-label={`${songTitle(song.name)} im Finder zeigen`} onClick={() => window.vision.fs.revealInFinder(song.path)}>
                <FolderSearch size={13} strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
