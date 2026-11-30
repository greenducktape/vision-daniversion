import { app, BrowserWindow, dialog, shell, type WebContents } from 'electron';
import { join } from 'node:path';
import type { WindowBounds } from './appState';
import { getAppState, updateAppState } from './stateStore';
import { clampZoom, withRecentFolder } from './appState';
import { projectsRoot } from './finderFolders';

export interface WindowContext {
  window: BrowserWindow;
  /** Kept here because window.webContents throws once the window is destroyed. */
  webContents: WebContents;
  folder: string | null;
  dirtyFiles: string[];
  closeConfirmed: boolean;
  /** True from switching to another folder until the page has reloaded: the old page's late layout saves would land on the new folder. */
  switching: boolean;
  /** Handed to the page once at its first load (see BootState.startView). */
  startView: string | null;
}

type WindowClosedListener = (context: WindowContext) => void;

const contexts = new Map<number, WindowContext>();
const closedListeners: WindowClosedListener[] = [];
let isQuitting = false;

const DEFAULT_SIZE = { width: 1440, height: 900 };
/** Background mode for tests: windows render but are never shown. */
const HEADLESS = process.env['VISION_HEADLESS'] === '1';
/** The page VISION starts on; tests set VISION_START_VIEW='' to start where the page would on its own. */
const START_VIEW = process.env['VISION_START_VIEW'] ?? 'projects';
/** See-through, so macOS's frosted glass (vibrancy) shows behind the menus; the page paints its own background. */
const BACKGROUND_COLOR = '#00000000';

export function setQuitting(value: boolean): void {
  isQuitting = value;
}

export function windowContextFor(sender: WebContents): WindowContext | undefined {
  return contexts.get(sender.id);
}

export function allWindowContexts(): WindowContext[] {
  return [...contexts.values()];
}

/** Features use this to clean up (kill processes, close watchers) when a window closes. */
export function onWindowClosed(listener: WindowClosedListener): void {
  closedListeners.push(listener);
}

function saveSession(): void {
  const windows = allWindowContexts().map(({ window, folder }) => ({
    folder,
    bounds: window.isDestroyed() ? null : window.getNormalBounds(),
  }));
  updateAppState((state) => ({ ...state, windows }));
}

function loadRenderer(window: BrowserWindow): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) void window.loadURL(devUrl);
  else void window.loadFile(join(app.getAppPath(), 'out/renderer/index.html'));
}

function lockDownNavigation(window: BrowserWindow): void {
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
}

async function confirmCloseWithUnsavedFiles(context: WindowContext): Promise<void> {
  const count = context.dirtyFiles.length;
  const { response } = await dialog.showMessageBox(context.window, {
    type: 'warning',
    message: count === 1 ? 'You have 1 unsaved file.' : `You have ${count} unsaved files.`,
    detail: 'Closing the window loses those changes.',
    buttons: ['Close Without Saving', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
  });
  if (response === 0) {
    context.closeConfirmed = true;
    context.window.close();
  } else {
    isQuitting = false;
  }
}

function watchWindowEvents(context: WindowContext, webContentsId: number): void {
  const { window } = context;
  window.on('close', (event) => {
    if (context.dirtyFiles.length > 0 && !context.closeConfirmed) {
      event.preventDefault();
      void confirmCloseWithUnsavedFiles(context);
    }
  });
  window.on('closed', () => {
    contexts.delete(webContentsId);
    for (const listener of closedListeners) listener(context);
    if (!isQuitting) saveSession();
  });
  window.on('moved', saveSession);
  window.on('resized', saveSession);
}

/** Zooms every window (⌘+ / ⌘− / ⌘0) and remembers the level. `step` 0 resets to 100%. */
export function changeZoom(step: number): void {
  const zoomLevel = step === 0 ? 0 : clampZoom(getAppState().zoomLevel + step);
  updateAppState((state) => ({ ...state, zoomLevel }));
  for (const { webContents } of allWindowContexts()) {
    if (!webContents.isDestroyed()) webContents.setZoomLevel(zoomLevel);
  }
}

/**
 * A window on `folder`; without one it opens ~/Projekte, so VISION starts right on the Projects
 * page instead of asking for a folder (Dani, 2026-11-30).
 */
export function createWindow(folder: string | null, bounds: WindowBounds | null = null, startView: string | null = START_VIEW): BrowserWindow {
  const window = new BrowserWindow({
    ...(bounds ?? DEFAULT_SIZE),
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: 'VISION',
    titleBarStyle: 'hiddenInset',
    /** Centered in the 36px top row (the lights are 12px tall). */
    trafficLightPosition: { x: 16, y: 12 },
    backgroundColor: BACKGROUND_COLOR,
    vibrancy: 'sidebar',
    // 'active': the menus stay frosted glass when VISION isn't the front app ('followWindow' turned them flat gray; Dan, 2026-11-20).
    visualEffectState: 'active',
    webPreferences: {
      preload: join(app.getAppPath(), 'out/preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Coda and Metricool pages (src/features/web); checked in will-attach-webview.
      webviewTag: true,
    },
  });
  const webContentsId = window.webContents.id;
  const context: WindowContext = { window, webContents: window.webContents, folder: folder ?? projectsRoot(), dirtyFiles: [], closeConfirmed: false, switching: false, startView: startView || null };
  contexts.set(webContentsId, context);
  lockDownNavigation(window);
  watchWindowEvents(context, webContentsId);
  window.webContents.on('did-finish-load', () => {
    context.switching = false;
    window.webContents.setZoomLevel(getAppState().zoomLevel);
  });
  if (!HEADLESS) window.once('ready-to-show', () => window.show());
  loadRenderer(window);
  saveSession();
  return window;
}

/**
 * Opens a folder: focuses the window that already has it, reuses `fromWindow` when it has no
 * folder yet (the Welcome screen) or when `replace` is asked and it has no unsaved files (a click
 * on an app or folder in the menu: Dani, 2026-11-28, a new window each time felt like a broken
 * link), otherwise opens a new window.
 */
export function openFolderInWindow(folder: string, fromWindow?: BrowserWindow, options: { replace?: boolean } = {}): void {
  updateAppState((state) => ({ ...state, recentFolders: withRecentFolder(state.recentFolders, folder) }));
  const existing = allWindowContexts().find((context) => context.folder === folder);
  if (existing) {
    existing.window.focus();
    return;
  }
  const reusable = fromWindow ? windowContextFor(fromWindow.webContents) : undefined;
  if (reusable && (reusable.folder === null || (options.replace && reusable.dirtyFiles.length === 0))) {
    // The old folder's chats, terminals and file watchers end, as if its window closed.
    if (reusable.folder !== null) for (const listener of closedListeners) listener(reusable);
    reusable.folder = folder;
    reusable.dirtyFiles = [];
    reusable.switching = true;
    saveSession();
    reusable.window.webContents.reload();
    return;
  }
  // Opened from a click on a folder: its files, not the Projects page.
  createWindow(folder, null, null);
}

/** Reopens the windows from the last session, or one Welcome window. */
export function restoreSession(): void {
  const { windows } = getAppState();
  if (windows.length === 0) {
    createWindow(null);
    return;
  }
  for (const saved of windows) createWindow(saved.folder, saved.bounds);
}
