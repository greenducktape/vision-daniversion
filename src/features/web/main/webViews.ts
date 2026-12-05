import { app, session, shell, type WebContents } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { WEB_PARTITION, isAllowedWebPage } from '../../../shared/webPages';
import { projectsRoot } from '../../../main/finderFolders';
import { registerSongs, trackSongDownload } from './songs';

/**
 * Coda and Metricool open inside VISION in a <webview> (Dani, 2026-11-28: "have the coda board
 * directly there"). Each is a separate, sandboxed page in its own saved session (`persist:web`),
 * so sign-ins stay between launches and the pages can never reach the app or `window.vision`.
 */
function chromeUserAgent(): string {
  // Some sign-in pages (Google) refuse browsers that name themselves Electron.
  return session.defaultSession.getUserAgent().replace(/\s(Electron|vision|VISION)\/\S+/g, '');
}

function guardWebview(contents: WebContents): void {
  contents.on('will-attach-webview', (event, preferences, params) => {
    delete preferences.preload;
    preferences.nodeIntegration = false;
    preferences.contextIsolation = true;
    preferences.sandbox = true;
    if (params.partition !== WEB_PARTITION || !isAllowedWebPage(params.src)) event.preventDefault();
  });
}

function guardGuest(contents: WebContents): void {
  // Sign-in popups (Google, Microsoft) open as small windows in the same session; anything else opens in the browser.
  contents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith('https://')) return { action: 'deny' };
    if (/^https:\/\/(accounts\.google\.com|login\.microsoftonline\.com|appleid\.apple\.com)\//.test(url) || isAllowedWebPage(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, webPreferences: { partition: WEB_PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    }
    void shell.openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * What the web apps may ask for. Electron allows every permission unless told otherwise, so without
 * this Coda, Metricool or any page they open could use the camera, microphone or location silently.
 * Copying to the clipboard (Copy link, Copy text) and full screen (videos) are all they need.
 */
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen']);

function guardPermissions(): void {
  const web = session.fromPartition(WEB_PARTITION);
  web.setPermissionRequestHandler((_contents, permission, callback) => callback(ALLOWED_PERMISSIONS.has(permission)));
  web.setPermissionCheckHandler((_contents, permission) => ALLOWED_PERMISSIONS.has(permission));
  // No USB, serial, HID or Bluetooth devices for web pages.
  web.setDevicePermissionHandler(() => false);
}

/** A free number taken in `folder`: "Song.mp3", else "Song (2).mp3". */
function freePath(folder: string, name: string): string {
  const clean = basename(name).replace(/[/\\:]/g, ' ').trim() || 'Lied.mp3';
  const dot = clean.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [clean.slice(0, dot), clean.slice(dot)] : [clean, ''];
  let path = join(folder, clean);
  for (let number = 2; existsSync(path); number += 1) path = join(folder, `${stem} (${number})${ext}`);
  return path;
}

/** Songs downloaded on Facebook Sound land in ~/Projekte/Lieder, a folder just for songs (Dani, 2026-12-05). */
function routeSongDownloads(): void {
  session.fromPartition(WEB_PARTITION).on('will-download', (_event, item, contents) => {
    let host = '';
    try {
      host = new URL(contents?.getURL() ?? '').hostname;
    } catch {
      // No page: an ordinary download.
    }
    if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return;
    const folder = join(projectsRoot(), 'Lieder');
    mkdirSync(folder, { recursive: true });
    item.setSavePath(freePath(folder, item.getFilename()));
    trackSongDownload(item);
  });
}

export function registerWebViews(): void {
  registerSongs();
  app.whenReady().then(() => {
    session.fromPartition(WEB_PARTITION).setUserAgent(chromeUserAgent());
    guardPermissions();
    routeSongDownloads();
  }).catch(() => undefined);
  app.on('web-contents-created', (_event, contents) => {
    // The web pages and the sign-in popups they open (same session) all follow the same rules for new windows.
    if (contents.getType() === 'webview' || contents.session === session.fromPartition(WEB_PARTITION)) guardGuest(contents);
    if (contents.getType() !== 'webview') guardWebview(contents);
  });
}
