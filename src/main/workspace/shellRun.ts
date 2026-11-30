import { execFile } from 'node:child_process';
import { ipcMain } from 'electron';
import { IPC } from '../../shared/ipc';
import type { ShellRunResult } from '../../shared/shellRun';
import { childProcessEnv } from '../shellEnv';
import { windowContextFor } from '../windows';

const TIMEOUT_MS = 120_000;
const MAX_OUTPUT = 20_000;

/** Runs a command Dani clicked Run on, in the window's folder; never on its own. */
export function registerShellRun(): void {
  ipcMain.handle(IPC.shellRun, async (event, command: unknown): Promise<ShellRunResult> => {
    if (typeof command !== 'string' || command.trim() === '' || command.length > 10_000) return { code: 1, output: 'Nothing to run.' };
    const folder = windowContextFor(event.sender)?.folder ?? undefined;
    const env = await childProcessEnv();
    const shell = process.env['SHELL'] ?? '/bin/zsh';
    return new Promise((done) => {
      execFile(shell, ['-lc', command], { cwd: folder, env, timeout: TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
        const output = `${stdout}${stderr}`.trimEnd();
        const code = error ? (typeof error.code === 'number' ? error.code : null) : 0;
        done({ code, output: output.length > MAX_OUTPUT ? `…${output.slice(-MAX_OUTPUT)}` : output });
      });
    });
  });
}
