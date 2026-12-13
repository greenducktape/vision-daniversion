import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { Project, ProjectChange, ProjectKind, ProjectsSync } from '../../../shared/projects';
import { useActiveViewStore } from '../../../renderer/core/activeView';
import type { PostSort } from '../../../shared/projectGroups';
import { openPageTab } from '../../../renderer/core/dockActions';

/** Main's own message ("Coda refused…") without Electron's "Error invoking remote method" wrapper. */
export function errorText(reason: unknown): string {
  const message = reason instanceof Error ? reason.message : '';
  const own = message.match(/Error: (Co(?:da|nnect)[^]*)$/)?.[1];
  return own ?? 'That did not save. Try again.';
}

/** A post's name without the file extension the board uses as title ("Recap Bretten.mp4" → "Recap Bretten"). */
export function displayTitle(title: string): string {
  return title.replace(/\.(mp4|mov|pdf|png|jpe?g|zip)$/i, '').trim() || title;
}

/** The saved projects, kept in sync with every window. Null while loading. */
export function useProjects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    window.vision.projects.list().then(setProjects, () => setError('Could not load your projects.'));
    return window.vision.projects.onChange(setProjects);
  }, []);
  const run = (action: Promise<Project[]>) => {
    setError(null);
    action.then(setProjects, (reason: unknown) => setError(errorText(reason)));
  };
  return { projects, error, run };
}

export function updateProject(id: string, change: ProjectChange): Promise<Project[]> {
  return window.vision.projects.update(id, change);
}

export type KindFilter = ProjectKind | 'all';
export type StageFilter = 'active' | 'all' | 'done';
export type ProjectsLayout = 'cards' | 'board';
const LAYOUT_KEY = 'vision.projectsLayout';

function readLayout(): ProjectsLayout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'board' ? 'board' : 'cards';
  } catch {
    return 'cards';
  }
}

const SORT_KEY = 'vision.projectsSort';

function readSort(): PostSort {
  try {
    const value = localStorage.getItem(SORT_KEY);
    return value === 'recent' || value === 'name' ? value : 'stage';
  } catch {
    return 'stage';
  }
}

interface PageState {
  selectedId: string | null;
  kind: KindFilter;
  stage: StageFilter;
  query: string;
  /** Cards (filterable list) or the Coda-style board; remembered across launches. */
  layout: ProjectsLayout;
  /** The sidebar's order (Dani, 2026-12-13): by stage, last change or name; remembered. */
  sort: PostSort;
  /** Groups Dani opened or closed by hand, by group id. */
  groupOpen: Record<string, boolean>;
  select: (id: string | null) => void;
  set: (change: Partial<Pick<PageState, 'kind' | 'stage' | 'query' | 'layout' | 'sort' | 'groupOpen'>>) => void;
}

/** Which project is open and how the list is filtered (kept while switching views). */
export const useProjectsPage = create<PageState>((set) => ({
  selectedId: null,
  kind: 'all',
  stage: 'active',
  query: '',
  layout: readLayout(),
  sort: readSort(),
  groupOpen: {},
  select: (selectedId) => set({ selectedId }),
  set: (change) => {
    if (change.sort) {
      try {
        localStorage.setItem(SORT_KEY, change.sort);
      } catch {
        // Not remembered; fine.
      }
    }
    if (change.layout) {
      try {
        localStorage.setItem(LAYOUT_KEY, change.layout);
      } catch {
        // Not remembering the view is fine; it still switches.
      }
    }
    set(change);
  },
}));

/** Opens the Projects page on one project (from the menu). */
export function openProject(id: string): void {
  useProjectsPage.getState().select(id);
  useActiveViewStore.getState().select('projects');
}

/** The Coda connection state, refreshed after each sync. */
export function useProjectsSync() {
  const [sync, setSync] = useState<ProjectsSync | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void window.vision.projects.syncState().then(setSync);
  }, []);
  const runSync = async (action: () => Promise<ProjectsSync>) => {
    setBusy(true);
    try {
      const next = await action();
      setSync(next);
      return next;
    } finally {
      setBusy(false);
    }
  };
  return { sync, busy, runSync };
}

/** Opens a post from elsewhere (Today, search): the Projects page with its details. */
export const PROJECT_TAB = 'project-details';
export const BOARD_TAB = 'projects-board';

/** A post's full details (status, caption, links, notes) as a tab on the right, next to the chat. */
export function openProjectDetails(id: string, title: string): void {
  openPageTab(`project:${id}`, PROJECT_TAB, displayTitle(title), { id });
}

/** Opens a post from elsewhere (Heute, ⌘K): the Projects sidebar with it unfolded, and its details on the right. */
export function showProject(id: string, title = 'Post'): void {
  useProjectsPage.getState().select(id);
  useActiveViewStore.getState().select('projects');
  openProjectDetails(id, title);
}
