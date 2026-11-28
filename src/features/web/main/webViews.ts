import { app, session, shell, type WebContents } from 'electron';
import { WEB_PARTITION, isAllowedWebPage } from '../../../shared/webPages';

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

export function registerWebViews(): void {
  app.whenReady().then(() => {
    session.fromPartition(WEB_PARTITION).setUserAgent(chromeUserAgent());
    guardPermissions();
  }).catch(() => undefined);
  app.on('web-contents-created', (_event, contents) => {
    // The web pages and the sign-in popups they open (same session) all follow the same rules for new windows.
    if (contents.getType() === 'webview' || contents.session === session.fromPartition(WEB_PARTITION)) guardGuest(contents);
    if (contents.getType() !== 'webview') guardWebview(contents);
  });
}
