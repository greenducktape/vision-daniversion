import { useEffect, useState } from 'react';
import { Cloud, Folder, FolderKanban, Pin, PinOff, Plus, Sparkles } from 'lucide-react';
import { openFolderFromMenu } from '../../../renderer/core/openFolder';
import { baseName, useWorkspace } from '../../../renderer/core/workspaceStore';
import './finder.css';

/** What a pinned folder is called and shown as: Claude's skills folder and Drive folders get their own look. */
function look(path: string): { label: string; Icon: typeof Folder } {
  if (path.endsWith('/.claude/skills')) return { label: 'Claude Skills', Icon: Sparkles };
  if (path.includes('/Library/CloudStorage/GoogleDrive-')) return { label: baseName(path), Icon: Cloud };
  if (path.endsWith('/Projekte')) return { label: 'Projekte', Icon: FolderKanban };
  return { label: baseName(path), Icon: Folder };
}

/**
 * The Finder view's top (Dani, 2026-11-30): the folders he works from, one click away. The current
 * folder can be pinned with the pin button, any other with +; hover a pin to take it off.
 */
export function PinnedFolders() {
  const folder = useWorkspace((state) => state.folder);
  const [pins, setPins] = useState<string[]>([]);
  useEffect(() => {
    void window.vision.app.pinnedFolders().then(setPins);
  }, []);
  const pinned = pins.includes(folder);
  const save = (next: string[]) => void window.vision.app.setPinnedFolders(next).then(setPins);

  return (
    <section className="finder-pins" aria-label="Pinned folders">
      <div className="finder-pins-head">
        <span className="section-label">Pinned</span>
        <span className="flex-1" />
        <button
          className="icon-button"
          title={pinned ? 'Unpin this folder' : 'Pin this folder'}
          aria-label={pinned ? 'Unpin this folder' : 'Pin this folder'}
          onClick={() => save(pinned ? pins.filter((path) => path !== folder) : [...pins, folder])}
        >
          {pinned ? <PinOff size={13} strokeWidth={1.5} /> : <Pin size={13} strokeWidth={1.5} />}
        </button>
        <button className="icon-button" title="Pin another folder…" aria-label="Pin another folder" onClick={() => void window.vision.app.pinFolderDialog().then(setPins)}>
          <Plus size={14} strokeWidth={1.5} />
        </button>
      </div>
      <div role="list">
        {pins.map((path) => {
          const { label, Icon } = look(path);
          return (
            <div key={path} role="listitem" className="finder-pin" data-selected={path === folder}>
              <button className="finder-pin-open" title={path} onClick={() => openFolderFromMenu(path)}>
                <Icon size={14} strokeWidth={1.5} aria-hidden />
                <span className="truncate">{label}</span>
              </button>
              <button className="icon-button finder-pin-remove" title="Unpin" aria-label={`Unpin ${label}`} onClick={() => save(pins.filter((item) => item !== path))}>
                <PinOff size={12} strokeWidth={1.5} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
