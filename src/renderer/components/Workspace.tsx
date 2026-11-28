import { useEffect, useRef, useState } from 'react';
import type { FolderLayout } from '../../shared/ipc';
import { Dock } from '../core/Dock';
import { useWorkspace } from '../core/workspaceStore';
import { SAVE_LAYOUT_NOW } from '../core/openFolder';
import { FeatureMenu } from './FeatureMenu';
import { Sidebar } from './Sidebar';
import { useActiveView } from './SidebarViews';
import { ErrorBoundary } from './ErrorBoundary';
import { allSidebarViews } from '../core/featureIndex';
import { CommandPalette } from '../core/palette/CommandPalette';

const SAVE_LAYOUT_DELAY_MS = 500;

/** Watches exactly what features asked for (expanded folders, open files). */
function useWatchSync(): void {
  useEffect(() => {
    let last = '';
    return useWorkspace.subscribe((state) => {
      const paths = [...new Set(Object.values(state.watchedByFeature).flat())].sort();
      const key = paths.join('\n');
      if (key === last) return;
      last = key;
      window.vision.fs.watch(paths);
    });
  }, []);
}

/** Saves the pane layout and sidebar state for this folder, shortly after each change. */
function useLayoutSaver(initialDock: unknown) {
  const dockRef = useRef<unknown>(initialDock);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const save = () => {
    const { sidebarWidth, sidebarCollapsed, menuCollapsed, showHidden } = useWorkspace.getState();
    window.vision.app.saveLayout({ dock: dockRef.current, sidebarWidth, sidebarCollapsed, menuCollapsed, showHidden });
  };
  const scheduleSave = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(save, SAVE_LAYOUT_DELAY_MS);
  };

  useEffect(() => {
    const unsubscribe = useWorkspace.subscribe((state, previous) => {
      const changed =
        state.sidebarWidth !== previous.sidebarWidth ||
        state.sidebarCollapsed !== previous.sidebarCollapsed ||
        state.menuCollapsed !== previous.menuCollapsed ||
        state.showHidden !== previous.showHidden;
      if (changed) scheduleSave();
    });
    // Before this window switches to another folder (openFolderFromMenu).
    const saveNow = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      save();
    };
    window.addEventListener(SAVE_LAYOUT_NOW, saveNow);
    return () => {
      unsubscribe();
      window.removeEventListener(SAVE_LAYOUT_NOW, saveNow);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (dock: unknown) => {
    dockRef.current = dock;
    scheduleSave();
  };
}

/** Keep-alive views opened at least once in this window. */
function useOpenedKeepAlive(activeView: string, keepAlive: boolean): Set<string> {
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  // Adjusting state while rendering (React's pattern for state derived from a change), not in an effect.
  if (keepAlive && !opened.has(activeView)) setOpened(new Set([...opened, activeView]));
  return opened;
}

export function Workspace({ layout }: { layout: FolderLayout | null }) {
  useWatchSync();
  const onLayoutChange = useLayoutSaver(layout?.dock ?? null);
  const sidebarCollapsed = useWorkspace((state) => state.sidebarCollapsed);
  const menuCollapsed = useWorkspace((state) => state.menuCollapsed);
  // Hidden panels leave room in the top row for the traffic lights and the buttons that bring them back.
  const views = allSidebarViews();
  const [activeView] = useActiveView(views);
  const takeoverView = views.find((view) => view.id === activeView);
  // Both panels sit on the left now: the page touches the window's left edge (and needs room for the
  // traffic lights and the two panel buttons) only when the menu and the sidebar are both out of the way.
  const sidebarAway = sidebarCollapsed || !takeoverView?.component;
  const mainClass = `min-w-0 flex-1 ${menuCollapsed && sidebarAway ? 'menu-collapsed' : ''}`;
  const Takeover = takeoverView?.main;
  const openedKeepAlive = useOpenedKeepAlive(activeView, Boolean(takeoverView?.keepAlive));

  return (
    <div className="app-shell relative flex h-full">
      <FeatureMenu />
      <Sidebar />
      {/* The panes stay mounted while a view takes over, so Claude chats and terminals keep running. */}
      <main className={mainClass} hidden={Boolean(Takeover)}>
        <Dock savedLayout={layout?.dock ?? null} onLayoutChange={onLayoutChange} />
      </main>
      {Takeover && !takeoverView?.keepAlive && (
        <main className={`${mainClass} flex flex-col`}>
          {!takeoverView?.ownTopBar && <div className="drag-region h-(--title-bar-height) shrink-0" />}
          <ErrorBoundary name="Page">
            <Takeover />
          </ErrorBoundary>
        </main>
      )}
      {/* Web pages stay mounted once opened, so Coda and Metricool keep their place. */}
      {views.filter((view) => view.keepAlive && view.main && (view.id === activeView || openedKeepAlive.has(view.id))).map((view) => {
        const Page = view.main as NonNullable<typeof view.main>;
        return (
          <main key={view.id} className={`${mainClass} flex flex-col`} hidden={view.id !== activeView} style={{ display: view.id === activeView ? undefined : 'none' }}>
            <ErrorBoundary name={view.title}>
              <Page />
            </ErrorBoundary>
          </main>
        );
      })}
      <CommandPalette />
    </div>
  );
}
