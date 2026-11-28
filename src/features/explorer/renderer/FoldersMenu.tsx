import { useEffect, useState } from 'react';
import { Cloud, Folder } from 'lucide-react';
import { baseName, useWorkspace } from '../../../renderer/core/workspaceStore';
import { openFolderFromMenu } from '../../../renderer/core/openFolder';

const MAX_RECENT = 6;

/**
 * Under Workspace in the menu (Dani, 2026-11-28: "my folders and projects on the left"): Google
 * Drive's folders on this Mac, where the videos and carousels are, and the recently opened folders.
 */
export function FoldersMenu() {
  const folder = useWorkspace((state) => state.folder);
  const [recent, setRecent] = useState<string[]>([]);
  const [drive, setDrive] = useState<string[]>([]);
  useEffect(() => {
    void window.vision.app.getBootState().then((state) => setRecent(state.recentFolders));
    void window.vision.projects.driveFolders().then(setDrive);
  }, [folder]);
  const rows = [
    ...drive.map((path) => ({ path, drive: true })),
    ...recent.filter((path) => !drive.includes(path)).slice(0, MAX_RECENT).map((path) => ({ path, drive: false })),
  ];
  if (rows.length === 0) return null;
  return (
    <div className="menu-sub" role="list" aria-label="Folders">
      {rows.map(({ path, drive: isDrive }) => (
        <button
          key={path}
          role="listitem"
          className="menu-subrow"
          data-selected={path === folder}
          title={path}
          onClick={() => openFolderFromMenu(path)}
        >
          {isDrive ? <Cloud size={13} strokeWidth={1.5} /> : <Folder size={13} strokeWidth={1.5} />}
          <span className="truncate">{isDrive ? `Drive · ${baseName(path)}` : baseName(path)}</span>
        </button>
      ))}
    </div>
  );
}
