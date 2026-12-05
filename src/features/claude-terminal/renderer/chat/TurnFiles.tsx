import '../../../../renderer/styles/turn-files.css';
import { useEffect, useRef, useState } from 'react';
import { FileText, FolderOpen } from 'lucide-react';
import type { PostFile } from '../../../../shared/postFiles';
import type { ChatState } from '../../../../shared/chat/chatTypes';
import { openFile } from '../../../../renderer/core/dockActions';
import { startTreeDrag } from '../../../../renderer/core/treeDrag';
import { useFileThumb } from '../../../../renderer/core/useFileThumb';

/** Time between a file's change and the turn's start that still counts (clocks, rounding). */
const SLACK_MS = 1500;

/**
 * After each answer: the files Claude made or changed in the chat's folder, by the last item of that
 * turn (Dani, 2026-12-05, after Workbench). Found by change time, so a video a script rendered shows too.
 */
export function useTurnFiles(state: ChatState, folder: string | null): Map<string, PostFile[]> {
  const [cards, setCards] = useState<Map<string, PostFile[]>>(new Map());
  const started = useRef<number | null>(null);
  const lastKey = state.items.at(-1)?.key;
  useEffect(() => {
    if (state.phase === 'working' && started.current === null) started.current = Date.now();
    if (state.phase !== 'idle' || started.current === null || !folder || !lastKey) return;
    const since = started.current - SLACK_MS;
    started.current = null;
    void window.vision.chat.changedFiles(folder, since).then((files) => {
      if (files.length > 0) setCards((current) => new Map(current).set(lastKey, files));
    });
  }, [state.phase, folder, lastKey]);
  return cards;
}

function TurnFile({ file }: { file: PostFile }) {
  const thumb = useFileThumb(file.path, 44);
  return (
    <button
      className="turn-file"
      title={`${file.path}\nDoppelklick: öffnen · Leertaste: Vorschau · Ziehen: in andere Apps`}
      draggable
      onDragStart={(event) => {
        event.preventDefault();
        startTreeDrag([file.path]);
      }}
      onDoubleClick={() => openFile(file.path)}
      onKeyDown={(event) => {
        if (event.key === ' ') {
          event.preventDefault();
          window.vision.quickLook.toggle(file.path);
        } else if (event.key === 'Enter') openFile(file.path);
      }}
    >
      {thumb ? <img src={thumb} alt="" /> : <span className="turn-file-icon"><FileText size={16} strokeWidth={1.5} /></span>}
      <span className="turn-file-text">
        <b className="truncate">{file.name}</b>
        <span className="truncate">{file.dir || 'im Chat-Ordner'}</span>
      </span>
    </button>
  );
}

export function TurnFilesCard({ files }: { files: PostFile[] }) {
  return (
    <div className="turn-files enter" role="group" aria-label="Dateien dieser Runde">
      <div className="turn-files-head">
        <FolderOpen size={14} strokeWidth={1.5} />
        {files.length === 1 ? '1 Datei erstellt oder geändert' : `${files.length} Dateien erstellt oder geändert`}
        <span className="flex-1" />
        <span className="caption">Leertaste: Vorschau · Doppelklick: öffnen</span>
      </div>
      <div className="turn-files-list">{files.slice(0, 12).map((file) => <TurnFile key={file.path} file={file} />)}</div>
    </div>
  );
}
