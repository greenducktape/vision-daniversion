import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, FileText, Folder, RefreshCw } from 'lucide-react';
import { FILE_KINDS, fileKind, fileSize, folderCounts, type FileKind, type PostFile } from '../../../shared/postFiles';
import type { Project } from '../../../shared/projects';
import { openFile } from '../../../renderer/core/dockActions';
import { startTreeDrag } from '../../../renderer/core/treeDrag';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { useFileThumb } from '../../../renderer/core/useFileThumb';

type Mode = 'folders' | 'kinds';
const MODE_KEY = 'vision.postFilesMode';

function readMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'kinds' ? 'kinds' : 'folders';
  } catch {
    return 'folders';
  }
}

/** One file: its picture, name and where it sits. Click selects, double-click opens, space shows Quick Look, drag takes it out. */
function FileRow({ file, showDir, selected, onSelect }: { file: PostFile; showDir: boolean; selected: boolean; onSelect: () => void }) {
  const thumb = useFileThumb(file.path, 28);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === ' ') {
      event.preventDefault();
      window.vision.quickLook.toggle(file.path);
    } else if (event.key === 'Enter') openFile(file.path);
  };
  return (
    <li>
      <button
        className="pf-row"
        data-selected={selected}
        title={`${file.path}\nDoppelklick: öffnen · Leertaste: Vorschau · Ziehen: in andere Apps`}
        draggable
        onDragStart={(event) => {
          event.preventDefault();
          startTreeDrag([file.path]);
        }}
        onClick={onSelect}
        onDoubleClick={() => openFile(file.path)}
        onKeyDown={onKeyDown}
      >
        {thumb ? <img className="pf-thumb" src={thumb} alt="" /> : <span className="pf-thumb pf-icon"><FileText size={14} strokeWidth={1.5} /></span>}
        <span className="pf-name truncate">{file.name}</span>
        {showDir && file.dir && <span className="pf-dir truncate">{file.dir}</span>}
        <span className="caption pf-meta">{fileSize(file.size)} · {timeAgo(file.modifiedAt)}</span>
      </button>
    </li>
  );
}

/**
 * The post's files (Dani, 2026-12-05, after Workbench): its folders as tiles with how many files each
 * holds, or every file sorted by kind (videos, pictures, PDFs…).
 */
export function ProjectFiles({ project }: { project: Project }) {
  const [files, setFiles] = useState<PostFile[] | null>(null);
  const [mode, setModeState] = useState<Mode>(readMode);
  const [dir, setDir] = useState<string | null>(null);
  const [kind, setKind] = useState<FileKind | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const load = () => void window.vision.projects.files(project.id).then(setFiles, () => setFiles([]));
  useEffect(load, [project.id, project.folder]);
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  });
  if (!project.folder) return null;

  const setMode = (next: Mode) => {
    setModeState(next);
    setDir(null);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // Not remembered; fine.
    }
  };
  const all = [...(files ?? [])].sort((a, b) => b.modifiedAt - a.modifiedAt);
  const row = (file: PostFile, showDir: boolean) => (
    <FileRow key={file.path} file={file} showDir={showDir} selected={selected === file.path} onSelect={() => setSelected(file.path)} />
  );

  let body;
  if (files === null) body = <div className="spinner" aria-label="Loading files" />;
  else if (files.length === 0) body = <p className="caption">Noch keine Dateien. Rohvideos und Fotos gehören in „Rohmaterial“, fertige Videos in „Export“.</p>;
  else if (mode === 'kinds') {
    const kinds = FILE_KINDS.filter((item) => all.some((file) => fileKind(file.name) === item));
    const current = kind && kinds.includes(kind) ? kind : kinds[0];
    body = (
      <>
        <div className="pf-kinds" role="tablist" aria-label="File kinds">
          {kinds.map((item) => (
            <button key={item} role="tab" aria-selected={item === current} className="pf-kind" onClick={() => setKind(item)}>
              {item} <i>{all.filter((file) => fileKind(file.name) === item).length}</i>
            </button>
          ))}
        </div>
        <ul className="pf-list">{all.filter((file) => fileKind(file.name) === current).map((file) => row(file, true))}</ul>
      </>
    );
  } else if (dir) {
    body = (
      <>
        <button className="pf-back" onClick={() => setDir(null)}><ChevronLeft size={14} strokeWidth={1.75} /> {dir}</button>
        <ul className="pf-list">{all.filter((file) => file.dir === dir || file.dir.startsWith(`${dir}/`)).map((file) => row(file, file.dir !== dir))}</ul>
      </>
    );
  } else {
    body = (
      <>
        <div className="pf-tiles">
          {folderCounts(all).map(({ name, count }) => (
            <button key={name} className="pf-tile" onClick={() => setDir(name)} title={`${project.folder}/${name}`}>
              <Folder size={16} strokeWidth={1.5} /> <span className="truncate">{name}</span> <i>{count}</i>
            </button>
          ))}
        </div>
        <ul className="pf-list">{all.filter((file) => !file.dir).map((file) => row(file, false))}</ul>
      </>
    );
  }

  return (
    <section className="proj-box" aria-label="Dateien">
      <div className="proj-section-head">
        <span className="section-label">Dateien</span>
        {files && <span className="caption">{files.length}</span>}
        <span className="flex-1" />
        <div className="segmented" role="radiogroup" aria-label="Show files">
          <button role="radio" aria-checked={mode === 'folders'} data-active={mode === 'folders'} onClick={() => setMode('folders')}>Ordner</button>
          <button role="radio" aria-checked={mode === 'kinds'} data-active={mode === 'kinds'} onClick={() => setMode('kinds')}>Art</button>
        </div>
        <button className="icon-button" title="Neu einlesen" aria-label="Reload files" onClick={load}><RefreshCw size={13} strokeWidth={1.5} /></button>
      </div>
      {body}
    </section>
  );
}
