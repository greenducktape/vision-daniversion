import { BrowserWindow, dialog, ipcMain, nativeTheme } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { IPC, type BootState, type FolderLayout, type Result } from '../shared/ipc';
import { normalizeAppState } from './appState';
import { getAppState, updateAppState } from './stateStore';
import { openFolderInWindow, windowContextFor } from './windows';
import { buildAppMenu } from './menu';

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function bootStateFor(folder: string | null, startView: string | null): BootState {
  const state = getAppState();
  const recentFolders = state.recentFolders.filter((item) => existsSync(item));
  if (recentFolders.length !== state.recentFolders.length) {
    updateAppState((current) => ({ ...current, recentFolders }));
    buildAppMenu();
  }
  return {
    folder,
    startView,
    folderExists: folder !== null && isDirectory(folder),
    recentFolders,
    layout: folder ? (state.layouts[folder] ?? null) : null,
  };
}

export async function showOpenFolderDialog(): Promise<void> {
  const window = BrowserWindow.getFocusedWindow() ?? undefined;
  const options = { properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'> };
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
  const folder = result.filePaths[0];
  if (result.canceled || !folder) return;
  openFolderInWindow(folder, window);
  buildAppMenu();
}

export function registerAppHandlers(): void {
  ipcMain.handle(IPC.bootState, (event) => {
    const context = windowContextFor(event.sender);
    const startView = context?.startView ?? null;
    if (context) context.startView = null;
    return bootStateFor(context?.folder ?? null, startView);
  });

  ipcMain.handle(IPC.openFolderDialog, () => showOpenFolderDialog());

  ipcMain.handle(IPC.openFolder, (event, path: unknown, options: unknown): Result<void> => {
    if (typeof path !== 'string' || !isDirectory(path)) return { ok: false, error: `VISION can't open ${typeof path === 'string' ? path : 'that'}: it isn't a folder it can reach.` };
    const replace = typeof options === 'object' && options !== null && (options as { here?: unknown }).here === true;
    openFolderInWindow(path, BrowserWindow.fromWebContents(event.sender) ?? undefined, { replace });
    buildAppMenu();
    return { ok: true, value: undefined };
  });

  ipcMain.handle(IPC.removeRecent, (_event, path: unknown) => {
    updateAppState((state) => ({ ...state, recentFolders: state.recentFolders.filter((item) => item !== path) }));
    buildAppMenu();
    return getAppState().recentFolders;
  });

  ipcMain.on(IPC.saveLayout, (event, layout: unknown) => {
    const context = windowContextFor(event.sender);
    const folder = context?.folder;
    if (!folder || context.switching) return;
    const parsed: FolderLayout | undefined = normalizeAppState({ layouts: { [folder]: layout } }).layouts[folder];
    if (parsed) updateAppState((state) => ({ ...state, layouts: { ...state.layouts, [folder]: parsed } }));
  });

  ipcMain.on(IPC.setScheme, (_event, scheme: unknown) => {
    if (scheme === 'light' || scheme === 'dark') nativeTheme.themeSource = scheme;
  });

  ipcMain.on(IPC.setDirtyFiles, (event, paths: unknown) => {
    const context = windowContextFor(event.sender);
    if (context && Array.isArray(paths)) {
      context.dirtyFiles = paths.filter((item): item is string => typeof item === 'string');
    }
  });
}
