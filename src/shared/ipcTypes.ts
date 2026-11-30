/** Small IPC types, kept out of ipc.ts so it stays under 300 lines; re-exported there. */

export interface FsChangeEvent {
  path: string;
  kind: 'add' | 'addDir' | 'change' | 'unlink' | 'unlinkDir';
}

export type PtyStartResult =
  | { ok: true; id: number }
  | { ok: false; reason: 'not-found' | 'no-folder' | 'spawn-failed'; message: string };
