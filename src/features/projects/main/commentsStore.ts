import { app, ipcMain } from 'electron';
import { join } from 'node:path';
import { IPC } from '../../../shared/ipc';
import { isThreadUri, type CommentsState, type CommentThread } from '../../../shared/comments';
import { createDocumentStore } from '../../../main/documentStore';
import { decryptSecret, encryptSecret } from '../../../main/secrets';
import { logError } from '../../../main/log';
import { cancelSuperhumanSignIn, freshLogin, SignInNeededError, signInToSuperhuman, SuperhumanError, type SuperhumanLogin } from './superhumanAuth';
import { readThreads, replyToThread } from './superhumanMcp';

/** The Superhuman login, encrypted as a whole (it holds the client secret and tokens). */
const saved = createDocumentStore<{ login?: string }>({
  path: () => join(app.getPath('userData'), 'coda-comments.json'),
  read: (raw) => (typeof raw === 'object' && raw !== null ? (raw as { login?: string }) : {}),
});

function loadLogin(): SuperhumanLogin | null {
  const text = decryptSecret(saved.get().login);
  if (!text) return null;
  try {
    return JSON.parse(text) as SuperhumanLogin;
  } catch {
    return null;
  }
}

async function storeLogin(login: SuperhumanLogin | null): Promise<void> {
  await saved.set(login ? { login: encryptSecret(JSON.stringify(login)) } : {});
}

/** A usable access token, refreshing and saving the login when needed. */
async function token(): Promise<string | null> {
  const login = loadLogin();
  if (!login) return null;
  const fresh = await freshLogin(login);
  if (fresh !== login) await storeLogin(fresh);
  return fresh.accessToken;
}

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; threads: CommentThread[] }>();

function problem(error: unknown): string {
  if (error instanceof SuperhumanError) return error.message;
  logError('Coda comments failed', error);
  return 'Could not reach Coda. Check the internet connection.';
}

async function commentsFor(rowId: string, force: boolean): Promise<CommentsState> {
  const cached = cache.get(rowId);
  if (cached && !force && Date.now() - cached.at < CACHE_MS) return { connected: true, threads: cached.threads, error: null };
  try {
    const key = await token();
    if (!key) return { connected: false, threads: [], error: null };
    const threads = (await readThreads(key, [rowId])).get(rowId) ?? [];
    cache.set(rowId, { at: Date.now(), threads });
    return { connected: true, threads, error: null };
  } catch (error) {
    if (error instanceof SignInNeededError) {
      cache.clear();
      await storeLogin(null);
      return { connected: false, threads: [], error: error.message };
    }
    return { connected: loadLogin() !== null, threads: cached?.threads ?? [], error: problem(error) };
  }
}

const isRowId = (value: unknown): value is string => typeof value === 'string' && /^i-[\w-]+$/.test(value);

export function registerComments(): void {
  ipcMain.handle(IPC.commentsRead, (_event, rowId: unknown, force: unknown) => {
    if (!isRowId(rowId)) return { connected: loadLogin() !== null, threads: [], error: null };
    return commentsFor(rowId, force === true);
  });

  ipcMain.handle(IPC.commentsSignIn, async (_event, rowId: unknown) => {
    try {
      await storeLogin(await signInToSuperhuman());
    } catch (error) {
      return { connected: false, threads: [], error: problem(error) };
    }
    return isRowId(rowId) ? commentsFor(rowId, true) : { connected: true, threads: [], error: null };
  });

  ipcMain.handle(IPC.commentsCancelSignIn, () => cancelSuperhumanSignIn());

  ipcMain.handle(IPC.commentsSignOut, async () => {
    cache.clear();
    await storeLogin(null);
    return { connected: false, threads: [], error: null };
  });

  // Only after Dani pressed Send on his own text: the reply notifies whoever it mentions.
  ipcMain.handle(IPC.commentsReply, async (_event, rowId: unknown, threadUri: unknown, text: unknown) => {
    if (!isRowId(rowId) || !isThreadUri(threadUri) || typeof text !== 'string' || !text.trim() || text.length > 5000) {
      return { connected: loadLogin() !== null, threads: cache.get(String(rowId))?.threads ?? [], error: 'That reply could not be sent.' };
    }
    try {
      const key = await token();
      if (!key) return { connected: false, threads: [], error: 'Sign in to Coda comments first.' };
      await replyToThread(key, threadUri, text.trim());
    } catch (error) {
      if (error instanceof SignInNeededError) await storeLogin(null);
      return { connected: !(error instanceof SignInNeededError), threads: cache.get(rowId)?.threads ?? [], error: problem(error) };
    }
    return commentsFor(rowId, true);
  });
}
