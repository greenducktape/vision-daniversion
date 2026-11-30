import { createElement } from 'react';
import { Files, FolderOpen } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { WorkspacePanel, WorkspaceTabStrip } from '../../renderer/components/WorkspacePanel';
import { setRevealHandler } from '../../renderer/core/reveal';
import { ExplorerView, startCreate } from './renderer/ExplorerView';
import { useFileSearch } from './renderer/FileSearch';
import { revealPath, showFilesPanel } from './renderer/revealPath';
import { fileSearchProvider } from './renderer/fileSearchProvider';

setRevealHandler((path) => void revealPath(path));

export const explorerFeature: Feature = {
  id: 'explorer',
  name: 'Explorer',
  // "Finder" (Dani, 2026-11-30): pinned folders on top (projects, Reels drafts, skills), the open folder's files below.
  sidebarViews: [{ id: 'explorer', title: 'Finder', icon: createElement(FolderOpen, { size: 16, strokeWidth: 1.5 }), component: WorkspacePanel, header: WorkspaceTabStrip }],
  workspaceTabs: [{ id: 'files', title: 'Files', icon: createElement(Files, { size: 16, strokeWidth: 1.5 }), component: ExplorerView }],
  searchProviders: [fileSearchProvider],
  commands: [
    { id: 'explorer.newFile', title: 'New File', run: () => startCreate('newFile') },
    { id: 'explorer.newFolder', title: 'New Folder', run: () => startCreate('newDir') },
    {
      id: 'explorer.search',
      title: 'Search Files',
      shortcut: 'Mod+P',
      run: () => {
        showFilesPanel();
        useFileSearch.getState().show();
      },
    },
  ],
};
