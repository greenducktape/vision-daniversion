import { createElement } from 'react';
import { FolderKanban, LayoutGrid } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { ProjectsSidebar } from './renderer/ProjectsSidebar';
import { ProjectDetailsTab, ProjectsBoardTab } from './renderer/ProjectTabs';
import { projectsSearch } from './renderer/projectsSearch';
import { BOARD_TAB, PROJECT_TAB } from './renderer/projectsStore';

function ProjectsHeader() {
  return createElement('span', { className: 'title truncate' }, 'Projects');
}

/**
 * Every BWTV post as a project: Coda row, Drive files, Claude chat, Metricool (Dani, 2026-11-28).
 * Since 2026-12-13 a list on the left like Workbench's deals, so the chat stays open in the middle
 * and a post's details and files open on the right.
 */
export const projectsFeature: Feature = {
  id: 'projects',
  name: 'Projects',
  sidebarViews: [{ id: 'projects', title: 'Projects', icon: createElement(FolderKanban, { size: 16, strokeWidth: 1.5 }), component: ProjectsSidebar, header: ProjectsHeader }],
  tabTypes: [
    { id: PROJECT_TAB, component: ProjectDetailsTab, closable: true, icon: () => createElement(FolderKanban, { size: 14, strokeWidth: 1.5 }) },
    { id: BOARD_TAB, component: ProjectsBoardTab, closable: true, icon: () => createElement(LayoutGrid, { size: 14, strokeWidth: 1.5 }) },
  ],
  searchProviders: [projectsSearch],
};
