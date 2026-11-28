import { shell } from 'electron';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Signs VISION in to the Superhuman Docs (Coda) MCP server, which can read and answer comments;
 * Coda's REST API can't (Dani, 2026-11-28). Standard MCP sign-in: VISION registers itself
 * (dynamic client registration), the browser shows Superhuman's sign-in (Google works there,
 * unlike inside VISION), and the page sends a one-time code back to 127.0.0.1 (PKCE).
 */
export const MCP_URL = 'https://docs.superhuman.com/apis/mcp';
const AUTH = 'https://id.superhuman.com/tokens/v4/api/oauth2';
const SCOPE = 'mcp:all';
const SIGN_IN_TIMEOUT_MS = 3 * 60_000;

export class SuperhumanError extends Error {}
/** The sign-in ran out or was revoked: Dani has to sign in again (the Comments box shows the button again). */
export class SignInNeededError extends SuperhumanError {}

export interface SuperhumanLogin {
  clientId: string;
  clientSecret: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

const PAGE = (message: string) =>
  `<!doctype html><meta charset="utf-8"><title>VISION</title><body style="font:16px -apple-system;display:grid;place-items:center;height:90vh;color:#37352F"><p>${message}</p></body>`;

async function post(url: string, body: URLSearchParams | object): Promise<Record<string, unknown>> {
  const json = !(body instanceof URLSearchParams);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': json ? 'application/json' : 'application/x-www-form-urlencoded' },
    body: json ? JSON.stringify(body) : body,
    signal: AbortSignal.timeout(20_000),
  });
  const reply = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) throw new SuperhumanError(`Superhuman refused the sign-in (${String(reply.error ?? response.status)}).`);
  return reply;
}

function toLogin(reply: Record<string, unknown>, clientId: string, clientSecret: string, previousRefresh?: string): SuperhumanLogin {
  if (typeof reply.access_token !== 'string') throw new SuperhumanError('Superhuman did not give VISION a sign-in. Try again.');
  const refresh = typeof reply.refresh_token === 'string' ? reply.refresh_token : previousRefresh;
  return {
    clientId,
    clientSecret,
    accessToken: reply.access_token,
    ...(refresh ? { refreshToken: refresh } : {}),
    expiresAt: Date.now() + (Number(reply.expires_in) || 3600) * 1000,
  };
}

let cancelWaiting: (() => void) | null = null;

export function cancelSuperhumanSignIn(): void {
  cancelWaiting?.();
}

function waitForCode(state: string) {
  const server = createServer();
  let timer: NodeJS.Timeout | undefined;
  const code = new Promise<string>((resolve, reject) => {
    timer = setTimeout(() => reject(new SuperhumanError('The sign-in never came back to VISION. Try again.')), SIGN_IN_TIMEOUT_MS);
    cancelWaiting = () => reject(new SuperhumanError('Sign-in cancelled.'));
    server.on('request', (request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/callback') {
        response.writeHead(404).end();
        return;
      }
      const value = url.searchParams.get('code');
      const valid = url.searchParams.get('state') === state && !url.searchParams.get('error') && value;
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(PAGE(valid ? 'Signed in. You can close this tab and go back to VISION.' : 'Sign-in did not finish. Go back to VISION and try again.'));
      if (valid) resolve(value);
      else reject(new SuperhumanError('Sign-in did not finish. Try again.'));
    });
  });
  const listening = new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)));
  const close = () => {
    clearTimeout(timer);
    cancelWaiting = null;
    server.close();
  };
  return { code, listening, close };
}

/** Opens Superhuman's sign-in in the default browser and returns VISION's login. */
export async function signInToSuperhuman(): Promise<SuperhumanLogin> {
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(16).toString('base64url');
  const wait = waitForCode(state);
  try {
    const redirectUri = `http://127.0.0.1:${await wait.listening}/callback`;
    const client = await post(`${AUTH}/register`, {
      client_name: 'VISION',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
      scope: SCOPE,
    });
    const clientId = String(client.client_id ?? '');
    const clientSecret = String(client.client_secret ?? '');
    if (!clientId) throw new SuperhumanError('Superhuman did not register VISION. Try again later.');
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPE,
      resource: MCP_URL,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      state,
    });
    await shell.openExternal(`${AUTH}/authorize?${query}`);
    const code = await wait.code;
    const reply = await post(
      `${AUTH}/token`,
      new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret, resource: MCP_URL }),
    );
    return toLogin(reply, clientId, clientSecret);
  } finally {
    wait.close();
  }
}

/** The login with a usable access token: refreshed when it is about to run out; throws when a new sign-in is needed. */
export async function freshLogin(login: SuperhumanLogin): Promise<SuperhumanLogin> {
  if (login.expiresAt > Date.now() + 60_000) return login;
  if (!login.refreshToken) throw new SignInNeededError('The Coda comments sign-in ran out. Sign in again.');
  const reply = await post(
    `${AUTH}/token`,
    new URLSearchParams({ grant_type: 'refresh_token', refresh_token: login.refreshToken, client_id: login.clientId, client_secret: login.clientSecret, resource: MCP_URL }),
  );
  return toLogin(reply, login.clientId, login.clientSecret, login.refreshToken);
}
