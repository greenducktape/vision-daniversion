/**
 * Where a project lives outside VISION: its row on the Coda board and its folder on this Mac.
 * Pure and unit tested.
 */

const CODA_DOC_URL = 'https://docs.superhuman.com/d/_dadITb5Jd06';
/** The page "Posts prüfen" (section-lSPGl1q62l) and its table. */
const CODA_PAGE = '_sulSPGl1q62l';
const CODA_TABLE = 'grid-Wp6zkn2zbe';

/**
 * Opens the row itself, as Coda's detail view (Dani, 2026-11-30: the API's browserLink only
 * opened the doc). Checked in a browser: Coda turns it into its own slug link and shows the row.
 */
export function codaRowLink(rowId: string): string {
  return `${CODA_DOC_URL}/${CODA_PAGE}#_tu${CODA_TABLE}/_ru${encodeURIComponent(rowId)}&view=modal`;
}

const MAX_NAME = 80;

/**
 * The project's folder name in ~/Projekte: its title without characters macOS or the shell trip
 * over, numbered when another project already has that name ("Interview Gala 1 (2)").
 */
export function projectFolderName(title: string, taken: readonly string[]): string {
  const clean =
    title
      .replace(/[/\\:*?"<>|\p{Cc}]+/gu, ' ')
      .replace(/^[.\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME)
      .trim() || 'Projekt';
  const used = new Set(taken.map((name) => name.toLowerCase()));
  if (!used.has(clean.toLowerCase())) return clean;
  for (let number = 2; ; number += 1) {
    const candidate = `${clean} (${number})`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}
