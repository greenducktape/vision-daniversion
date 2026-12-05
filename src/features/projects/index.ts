import { createElement } from 'react';
import { FolderKanban } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { ProjectsPage } from './renderer/ProjectsPage';
import { projectsSearch } from './renderer/projectsSearch';

/** Every BWTV post as a project: Coda row, Drive files, Claude chat, Metricool (Dani, 2026-11-28). */
export const projectsFeature: Feature = {
  id: 'projects',
  name: 'Projects',
  sidebarViews: [{ id: 'projects', title: 'Projects', icon: createElement(FolderKanban, { size: 16, strokeWidth: 1.5 }), main: ProjectsPage }],
  searchProviders: [projectsSearch],
};
