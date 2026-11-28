import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { Project, ProjectChange, ProjectKind, ProjectsSync } from '../../../shared/projects';
import { useActiveViewStore } from '../../../renderer/core/activeView';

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
    action.then(setProjects, () => setError('That did not save. Try again.'));
  };
  return { projects, error, run };
}

export function updateProject(id: string, change: ProjectChange): Promise<Project[]> {
  return window.vision.projects.update(id, change);
}

export type KindFilter = ProjectKind | 'all';
export type StageFilter = 'active' | 'all' | 'done';

interface PageState {
  selectedId: string | null;
  kind: KindFilter;
  stage: StageFilter;
  query: string;
  select: (id: string | null) => void;
  set: (change: Partial<Pick<PageState, 'kind' | 'stage' | 'query'>>) => void;
}

/** Which project is open and how the list is filtered (kept while switching views). */
export const useProjectsPage = create<PageState>((set) => ({
  selectedId: null,
  kind: 'all',
  stage: 'active',
  query: '',
  select: (selectedId) => set({ selectedId }),
  set: (change) => set(change),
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
