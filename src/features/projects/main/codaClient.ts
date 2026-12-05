import type { CodaRow } from '../../../shared/projects';
import { codaRowLink } from '../../../shared/projectPlaces';

/**
 * Reads the BWTV board ("Posts Prüfen") through Coda's REST API with Dani's API token
 * (coda.io/account → API settings). Superhuman Docs is Coda renamed; the API still lives on coda.io.
 * The token never leaves the main process.
 */
export const CODA_DOC_ID = 'adITb5Jd06';
export const CODA_TABLE_ID = 'grid-Wp6zkn2zbe';

/** Column ids of the board, from the BWTV post-manager notes. */
const COLUMNS = {
  title: 'c-qsaWksK99o',
  status: 'c-B4yRObeFOB',
  link: 'c-b1qmqyC9fv',
  caption: 'c-VI-1c4G7ia',
} as const;

const API = process.env.VISION_CODA_TEST_BASE ?? 'https://coda.io/apis/v1';
const MAX_PAGES = 20;

export class CodaError extends Error {}

/** A cell as plain text: strings stay, lists are joined, objects give their url or name. */
export function cellText(value: unknown): string {
  if (typeof value === 'string') return value.replace(/^```|```$/g, '').trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(cellText).filter(Boolean).join('\n');
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return cellText(record.url ?? record.name ?? record.text ?? '');
  }
  return '';
}

interface RawRow {
  id?: unknown;
  name?: unknown;
  browserLink?: unknown;
  values?: Record<string, unknown>;
}

export function toCodaRow(raw: RawRow): CodaRow | null {
  if (typeof raw.id !== 'string') return null;
  const values = raw.values ?? {};
  return {
    rowId: raw.id,
    title: cellText(values[COLUMNS.title] ?? raw.name),
    status: cellText(values[COLUMNS.status]),
    link: cellText(values[COLUMNS.link]),
    caption: cellText(values[COLUMNS.caption]),
    // The API's own browserLink opens only the doc; this one opens the row.
    browserLink: codaRowLink(raw.id),
  };
}

async function getJson(url: string, token: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (response.status === 401 || response.status === 403) throw new CodaError('Coda refused the API token. Create a new one in Coda → Account settings → API.');
  if (response.status === 404) throw new CodaError('Coda could not find the BWTV board with this token (is it from the account that sees "BWTV 2.0"?).');
  if (!response.ok) throw new CodaError(`Coda answered ${response.status}. Try again in a minute.`);
  return (await response.json()) as Record<string, unknown>;
}

/** Every row of the board, following Coda's pages. */
export async function fetchBoardRows(token: string): Promise<CodaRow[]> {
  const rows: CodaRow[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({ valueFormat: 'simpleWithArrays', limit: '200' });
    if (pageToken) params.set('pageToken', pageToken);
    const body = await getJson(`${API}/docs/${CODA_DOC_ID}/tables/${CODA_TABLE_ID}/rows?${params}`, token);
    const items = Array.isArray(body.items) ? (body.items as RawRow[]) : [];
    for (const item of items) {
      const row = toCodaRow(item);
      if (row) rows.push(row);
    }
    pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : undefined;
    if (!pageToken) break;
  }
  return rows;
}

/** The cells VISION can change in Coda. */
export interface CodaCells {
  status?: string;
  caption?: string;
}

/** Writes status and/or caption into the row (Coda applies it a moment later). */
export async function updateRowCells(token: string, rowId: string, cells: CodaCells): Promise<void> {
  const list = [
    ...(cells.status === undefined ? [] : [{ column: COLUMNS.status, value: cells.status }]),
    ...(cells.caption === undefined ? [] : [{ column: COLUMNS.caption, value: cells.caption }]),
  ];
  if (list.length === 0) return;
  const url = `${API}/docs/${CODA_DOC_ID}/tables/${CODA_TABLE_ID}/rows/${encodeURIComponent(rowId)}`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ row: { cells: list } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 401 || response.status === 403) throw new CodaError('Coda refused the change: the API token can only read. Make a token with write access.');
  if (!response.ok) throw new CodaError(`Coda did not take the change (${response.status}).`);
}

/** Puts a post made in VISION on the Coda board, with its caption ("Text für den Post"); returns the new row's id. */
export async function insertRow(token: string, row: { title: string; status: string; caption: string; link: string }): Promise<string> {
  const cells = [
    { column: COLUMNS.title, value: row.title },
    { column: COLUMNS.status, value: row.status },
    { column: COLUMNS.caption, value: row.caption },
    ...(row.link ? [{ column: COLUMNS.link, value: row.link }] : []),
  ];
  const response = await fetch(`${API}/docs/${CODA_DOC_ID}/tables/${CODA_TABLE_ID}/rows`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows: [{ cells }] }),
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 401 || response.status === 403) throw new CodaError('Coda refused the new row: the API token can only read. Make a token with write access.');
  if (!response.ok) throw new CodaError(`Coda did not take the new row (${response.status}).`);
  const body = (await response.json()) as { addedRowIds?: unknown };
  const id = Array.isArray(body.addedRowIds) ? body.addedRowIds[0] : undefined;
  if (typeof id !== 'string') throw new CodaError('Coda took the row but sent no id back. Press Sync in a minute.');
  return id;
}
