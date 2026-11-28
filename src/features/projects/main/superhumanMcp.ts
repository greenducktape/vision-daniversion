import { MCP_URL, SignInNeededError, SuperhumanError } from './superhumanAuth';
import { CODA_DOC_ID, CODA_TABLE_ID } from './codaClient';
import { parseRowThreads, type CommentThread } from '../../../shared/comments';

const TABLE_URI = `superhuman://docs/${CODA_DOC_ID}/tables/${CODA_TABLE_ID}`;
const DOC_URI = `superhuman://docs/${CODA_DOC_ID}`;

/** The MCP server's answer: JSON, or one or more server-sent events whose data is JSON. */
async function readReply(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if ((response.headers.get('content-type') ?? '').includes('text/event-stream')) {
    const events = text.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim());
    for (const data of events.reverse()) {
      try {
        const parsed = JSON.parse(data) as Record<string, unknown>;
        if ('result' in parsed || 'error' in parsed) return parsed;
      } catch {
        // Not JSON: keep looking.
      }
    }
    return {};
  }
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

/** One MCP conversation: initialize, then calls on the same session. */
class McpSession {
  private sessionId: string | null = null;
  private nextId = 1;

  constructor(private readonly token: string) {}

  private async send(method: string, params: object, notification = false): Promise<Record<string, unknown>> {
    const response = await fetch(MCP_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(this.sessionId ? { 'Mcp-Session-Id': this.sessionId } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', method, params, ...(notification ? {} : { id: this.nextId++ }) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 401) throw new SignInNeededError('The Coda comments sign-in ran out. Sign in again.');
    if (!response.ok && response.status !== 202) throw new SuperhumanError(`Coda comments are unavailable right now (${response.status}).`);
    this.sessionId = response.headers.get('mcp-session-id') ?? this.sessionId;
    return notification ? {} : readReply(response);
  }

  async start(): Promise<void> {
    await this.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'VISION', version: '0.1.0' } });
    await this.send('notifications/initialized', {}, true);
  }

  /** Calls a tool; returns its reply parsed from the JSON text it sends. */
  async call(name: string, args: object): Promise<unknown> {
    const reply = await this.send('tools/call', { name, arguments: args });
    const result = reply.result as { content?: Array<{ type?: string; text?: string }>; isError?: boolean } | undefined;
    const text = result?.content?.find((part) => part.type === 'text')?.text ?? '';
    if (reply.error || result?.isError) throw new SuperhumanError(`Coda answered: ${text.slice(0, 200) || 'error'}`);
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
}

async function session(token: string): Promise<McpSession> {
  const mcp = new McpSession(token);
  await mcp.start();
  return mcp;
}

/** The comment threads of these rows of the BWTV board. */
export async function readThreads(token: string, rowIds: string[]): Promise<Map<string, CommentThread[]>> {
  const mcp = await session(token);
  const reply = await mcp.call('table_rows_read', {
    uri: TABLE_URI,
    rowNumbersOrIds: rowIds,
    includeComments: true,
    columnsToInclude: ['c-qsaWksK99o'],
    rowLimit: Math.min(200, Math.max(1, rowIds.length)),
  });
  return parseRowThreads(reply);
}

/** Posts Dani's reply under a thread (it notifies whoever is mentioned). */
export async function replyToThread(token: string, threadUri: string, content: string): Promise<void> {
  const mcp = await session(token);
  await mcp.call('comment_add', { uri: DOC_URI, data: { action: 'add_reply', threadUri, content } });
}
