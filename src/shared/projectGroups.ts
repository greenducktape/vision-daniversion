import type { Project, ProjectStatus } from './projects';

/** How the Projects sidebar orders posts (Dani, 2026-12-13, like Workbench's deals): by stage, by last change, or by name. */
export type PostSort = 'stage' | 'recent' | 'name';

export interface PostGroup {
  id: string;
  label: string;
  posts: Project[];
  /** Open unless Dani closed it; finished stages start closed. */
  openByDefault: boolean;
  status?: ProjectStatus;
}

/** Whose turn first: the client's corrections, then what waits for the client, then the rest. */
export const STAGE_ORDER: ProjectStatus[] = ['Korrektur', 'Prüfen', 'In Arbeit', 'Freigegeben', 'Idee', 'Posted', 'Canceled'];
const CLOSED_STAGES: ProjectStatus[] = ['Posted', 'Canceled'];
const DAY_MS = 86_400_000;

const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Every word appears in the title, caption, notes, status or folder; case and accents ignored. */
export function matchesPost(project: Project, query: string): boolean {
  const haystack = fold(`${project.title} ${project.caption} ${project.notes} ${project.status} ${project.folder ?? ''}`);
  return fold(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

const byName = (a: Project, b: Project) => a.title.localeCompare(b.title, 'de');

export function postGroups(projects: readonly Project[], sort: PostSort, now: number, query = ''): PostGroup[] {
  const found = projects.filter((project) => matchesPost(project, query));
  if (sort === 'name') return found.length ? [{ id: 'name', label: 'A–Z', posts: [...found].sort(byName), openByDefault: true }] : [];
  if (sort === 'recent') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const today = start.getTime();
    const bounds: [string, number][] = [['Heute', today], ['Gestern', today - DAY_MS], ['Diese Woche', today - 6 * DAY_MS], ['Diesen Monat', today - 30 * DAY_MS], ['Älter', -Infinity]];
    const sorted = [...found].sort((a, b) => b.updatedAt - a.updatedAt);
    return bounds
      .map(([label, from], index) => ({
        id: `recent:${label}`,
        label,
        posts: sorted.filter((post) => post.updatedAt >= from && (index === 0 || post.updatedAt < bounds[index - 1]![1])),
        openByDefault: index < 3 || query.trim() !== '',
      }))
      .filter((group) => group.posts.length > 0);
  }
  return STAGE_ORDER.map((status) => ({
    id: `stage:${status}`,
    label: status,
    status,
    posts: found.filter((post) => post.status === status).sort((a, b) => b.updatedAt - a.updatedAt),
    openByDefault: !CLOSED_STAGES.includes(status) || query.trim() !== '',
  })).filter((group) => group.posts.length > 0);
}
