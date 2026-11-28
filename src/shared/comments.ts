/**
 * Client comments on a post's Coda row (Dani, 2026-11-28: "cant we show the comments directly?").
 * Read through the Superhuman Docs MCP server; pure parsing and rules here, unit tested.
 */

export interface PostComment {
  uri: string;
  author: string;
  userId: number | null;
  text: string;
  /** Milliseconds. */
  createdAt: number;
}

export interface CommentThread {
  threadUri: string;
  comments: PostComment[];
}

/** Dani's Coda user id ("D. Lizardo"); his own comments decide whose turn it is. */
export const DANI_USER_ID = 43332989;

/** The people Dani mentions in replies (from the BWTV post-manager notes). */
export const TEAM = [
  { name: 'Julia Heckmann', userId: 46059015 },
  { name: 'Dave Bee1', userId: 46058986 },
] as const;

export function mention(person: { name: string; userId: number }): string {
  return `@[${person.name}](superhuman://users/${person.userId})`;
}

/** "@[Julia Heckmann](superhuman://users/1)" → "@Julia Heckmann" for reading. */
export function readableText(text: string): string {
  return text.replace(/@\[([^\]]+)\]\((?:superhuman|coda):\/\/users\/\d+\)/g, '@$1').trim();
}

/** Comment text that is only a file name ("Screenshot 2026-09-28.png"): an attachment Dani has to open in Coda. */
export function isAttachment(text: string): boolean {
  return /^[^\n]{1,120}\.(png|jpe?g|gif|webp|heic|pdf|mp4|mov)$/i.test(text.trim());
}

export type ThreadTurn = 'yours' | 'client' | 'done';

/**
 * Whose turn it is, judged by the last comment (the team never resolves threads): Dani's
 * "korrigiert" = handled; Dani's question or reminder = waiting on the client; anyone else = Dani's turn.
 */
export function threadTurn(thread: CommentThread): ThreadTurn {
  const last = thread.comments.at(-1);
  if (!last) return 'done';
  if (last.userId !== DANI_USER_ID) return 'yours';
  return /korrigiert|erledigt|angepasst|geändert|done|fixed/i.test(last.text) ? 'done' : 'client';
}

function toComment(raw: unknown): PostComment | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.text !== 'string') return null;
  const seconds = typeof value.createdAt === 'number' ? value.createdAt : 0;
  return {
    uri: typeof value.commentUri === 'string' ? value.commentUri : '',
    author: typeof value.authorName === 'string' ? value.authorName : 'Someone',
    userId: typeof value.userId === 'number' ? value.userId : null,
    text: value.text,
    createdAt: seconds < 1e12 ? seconds * 1000 : seconds,
  };
}

/** The comment threads per row id from a `table_rows_read` reply (with or without its `result` wrapper). */
export function parseRowThreads(reply: unknown): Map<string, CommentThread[]> {
  const threads = new Map<string, CommentThread[]>();
  const root = (typeof reply === 'object' && reply !== null && 'result' in reply ? (reply as { result: unknown }).result : reply) as { rows?: unknown };
  const rows = Array.isArray(root?.rows) ? root.rows : [];
  for (const row of rows as Array<Record<string, unknown>>) {
    if (typeof row.rowId !== 'string') continue;
    const list = Array.isArray(row.commentThreads) ? row.commentThreads : [];
    threads.set(
      row.rowId,
      (list as Array<Record<string, unknown>>)
        .map((thread) => ({
          threadUri: typeof thread.threadUri === 'string' ? thread.threadUri : '',
          comments: (Array.isArray(thread.comments) ? thread.comments : []).map(toComment).filter((item): item is PostComment => item !== null),
        }))
        .filter((thread) => thread.threadUri && thread.comments.length > 0),
    );
  }
  return threads;
}

/** Whether a Coda URI is a thread of the BWTV doc: replies may only go there. */
export function isThreadUri(value: unknown): value is string {
  return typeof value === 'string' && /^(?:(?:coda|superhuman):\/\/docs\/adITb5Jd06\/)?threads\/[\w-]+$/.test(value);
}

/** What the Comments box shows: a sign-in, a loading state, threads, or a problem. */
export interface CommentsState {
  connected: boolean;
  threads: CommentThread[];
  error: string | null;
}

/** `window.vision.comments`: client comments on a post's Coda row (through the Superhuman Docs MCP server). */
export interface CommentsApi {
  read(rowId: string, force?: boolean): Promise<CommentsState>;
  signIn(rowId?: string): Promise<CommentsState>;
  cancelSignIn(): Promise<void>;
  signOut(): Promise<CommentsState>;
  reply(rowId: string, threadUri: string, text: string): Promise<CommentsState>;
}
