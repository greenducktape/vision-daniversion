/** A post's files as its project view lists them (Dani, 2026-12-05, after Workbench's deal view). Pure and unit tested. */

export interface PostFile {
  path: string;
  name: string;
  /** The folder inside the post's folder ("Export", "Arbeit/frames"), "" at the top. */
  dir: string;
  size: number;
  modifiedAt: number;
}

export const FILE_KINDS = ['Videos', 'Bilder', 'PDF', 'Audio', 'Texte', 'Web', 'Sonstige'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const KIND_PATTERNS: [FileKind, RegExp][] = [
  ['Videos', /\.(mp4|mov|m4v|webm|mkv|avi)$/i],
  ['Bilder', /\.(png|jpe?g|gif|webp|heic|tiff?|svg)$/i],
  ['PDF', /\.pdf$/i],
  ['Audio', /\.(mp3|m4a|wav|aac|flac|aiff?)$/i],
  ['Texte', /\.(md|txt|rtf|docx?|srt|vtt|ass|json|csv)$/i],
  ['Web', /\.html?$/i],
];

export function fileKind(name: string): FileKind {
  return KIND_PATTERNS.find(([, pattern]) => pattern.test(name))?.[0] ?? 'Sonstige';
}

/** The top folders of a post with how many files each holds, Rohmaterial/Arbeit/Export first. */
export function folderCounts(files: readonly PostFile[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const file of files) {
    const top = file.dir.split('/')[0];
    if (top) counts.set(top, (counts.get(top) ?? 0) + 1);
  }
  const order = ['Rohmaterial', 'Arbeit', 'Export'];
  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, 'de'));
}

/** "12.4 MB", "830 KB". */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
