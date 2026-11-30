import { showPanes } from './activeView';
import { runCommand } from './commands';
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
export function openFolderFromMenu(path: string, options: { chat?: boolean } = {}): void {
  showPanes();
  const workspace = useWorkspace.getState();
  if (workspace.sidebarCollapsed) workspace.toggleSidebar();
  if (options.chat) askChatOnOpen(path);
  if (path === workspace.folder) {
    startAskedChat(path);
    return;
  }
  const here = !busyChecks.some((check) => check());
  if (here) window.dispatchEvent(new Event(SAVE_LAYOUT_NOW));
  void window.vision.app.openFolder(path, { here }).then((result) => {
    if (!result.ok) window.alert(result.error);
  });
}

/** An app opened to chat in (Apps, Dani 2026-11-30: "start chatting with Claude right away"); read once its window is ready. */
const CHAT_ON_OPEN = 'vision.chatOnOpen';

function askChatOnOpen(path: string): void {
  try {
    localStorage.setItem(CHAT_ON_OPEN, path);
  } catch {
    // Without storage the folder still opens, just without the chat.
  }
}

/** Once the panes are ready (Dock): starts the Claude chat that opening this folder asked for. */
export function startAskedChat(folder: string): void {
  try {
    if (localStorage.getItem(CHAT_ON_OPEN) !== folder) return;
    localStorage.removeItem(CHAT_ON_OPEN);
  } catch {
    return;
  }
  runCommand('claude.new');
}
