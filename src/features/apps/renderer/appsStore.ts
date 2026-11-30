import { useEffect } from 'react';
import { create } from 'zustand';
import type { AppsState } from '../../../shared/apps';
import { openFolderFromMenu } from '../../../renderer/core/openFolder';

/** Shared by the page and the menu: one GitHub request for both. */
export const useAppsState = create<{ state: AppsState | null; busy: string | null; set: (state: AppsState) => void; setBusy: (busy: string | null) => void }>((set) => ({
  state: null,
  busy: null,
  set: (state) => set({ state }),
  setBusy: (busy) => set({ busy }),
}));

let started = false;

/** The apps, loaded once per window (Refresh asks GitHub again). */
export function useApps() {
  const store = useAppsState();
  useEffect(() => {
    if (started) return;
    started = true;
    void window.vision.apps.list().then(useAppsState.getState().set);
  }, []);
  return store;
}

export async function refreshApps(force = true): Promise<void> {
  const { set, setBusy } = useAppsState.getState();
  setBusy('refresh');
  try {
    set(await window.vision.apps.list(force));
  } finally {
    setBusy(null);
  }
}

export async function cloneApp(name: string): Promise<void> {
  const { set, setBusy } = useAppsState.getState();
  setBusy(name);
  try {
    set(await window.vision.apps.clone(name));
  } finally {
    setBusy(null);
  }
}

/** Opens the app's folder in VISION, in this window: files on the left, and with `chat` a new Claude chat beside them. */
export function openApp(path: string, chat = false): void {
  openFolderFromMenu(path, { chat });
}
