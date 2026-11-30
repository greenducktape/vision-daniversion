import { BrowserWindow, dialog, ipcMain } from 'electron';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { IPC } from '../shared/ipc';
import { getAppState, updateAppState } from './stateStore';

/**
 * The folders Dani works from (2026-11-30): one folder per project with the raw videos and photos
 * (~/Projekte, also where VISION opens without asking), the "Entwürfe Reels" Drive folder with the
 * files for review, and Claude's skills. Pinned in the Finder view; he can pin more.
 */
const REELS_FOLDER_ID = '1jSmpazXQKT63aG0I3l4rltHqFkYTUkMM';
const MAX_PINS = 30;

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** ~/Projekte (VISION_PROJECTS_ROOT in tests), made when missing. */
export function projectsRoot(): string {
  const root = process.env['VISION_PROJECTS_ROOT'] || join(homedir(), 'Projekte');
  mkdirSync(root, { recursive: true });
  return root;
}

/** "Entwürfe Reels" as Google Drive for desktop puts a shared folder on this Mac (a shortcut target). */
function reelsFolder(): string | null {
  const cloud = join(homedir(), 'Library', 'CloudStorage');
  try {
    for (const account of readdirSync(cloud).filter((name) => name.startsWith('GoogleDrive-'))) {
      const target = join(cloud, account, '.shortcut-targets-by-id', REELS_FOLDER_ID);
      const name = readdirSync(target).find((child) => !child.startsWith('.') && isDirectory(join(target, child)));
      if (name) return join(target, name);
    }
  } catch {
    // Drive for desktop isn't set up, or the folder isn't on this Mac.
  }
  return null;
}

function defaultPins(): string[] {
  if (process.env['VISION_PROJECTS_ROOT']) return [projectsRoot()];
  const skills = join(homedir(), '.claude', 'skills');
  return [projectsRoot(), reelsFolder(), isDirectory(skills) ? skills : null].filter((path): path is string => path !== null);
}

export function pinnedFolders(): string[] {
  return (getAppState().pinnedFolders ?? defaultPins()).filter(isDirectory);
}

function savePins(pins: string[]): string[] {
  const clean = [...new Set(pins.filter((path) => typeof path === 'string' && isDirectory(path)))].slice(0, MAX_PINS);
  updateAppState((state) => ({ ...state, pinnedFolders: clean }));
  return clean;
}

export function registerFinderFolders(): void {
  ipcMain.handle(IPC.pinnedFolders, () => pinnedFolders());
  ipcMain.handle(IPC.setPinnedFolders, (_event, pins: unknown) => (Array.isArray(pins) ? savePins(pins as string[]) : pinnedFolders()));
  ipcMain.handle(IPC.pinFolderDialog, async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const options = { title: 'Pin a folder', buttonLabel: 'Pin', properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'> };
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
    const folder = result.filePaths[0];
    return result.canceled || !folder ? pinnedFolders() : savePins([...pinnedFolders(), folder]);
  });
}
