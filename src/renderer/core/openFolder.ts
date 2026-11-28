import { showPanes } from './activeView';
import { useWorkspace } from './workspaceStore';

/** Asked before switching this window to another folder: true when that would cut off work, e.g. Claude mid-answer. */
type BusyCheck = () => boolean;
const busyChecks: BusyCheck[] = [];

export function registerBusyCheck(check: BusyCheck): void {
  busyChecks.push(check);
}

/** Workspace saves the layout a moment after each change; this saves it right away, before the page goes. */
export const SAVE_LAYOUT_NOW = 'vision:save-layout-now';

/**
 * A folder or app clicked in the menu: shows its files (Dani, 2026-11-28: the links seemed to do
 * nothing, because a new window opened behind on the Projects page). The current folder just shows
 * its files; another one replaces this window's folder, or opens in its own window while Claude
 * is working here.
 */
export function openFolderFromMenu(path: string): void {
  showPanes();
  const workspace = useWorkspace.getState();
  if (workspace.sidebarCollapsed) workspace.toggleSidebar();
  if (path === workspace.folder) return;
  const here = !busyChecks.some((check) => check());
  if (here) window.dispatchEvent(new Event(SAVE_LAYOUT_NOW));
  void window.vision.app.openFolder(path, { here }).then((result) => {
    if (!result.ok) window.alert(result.error);
  });
}
