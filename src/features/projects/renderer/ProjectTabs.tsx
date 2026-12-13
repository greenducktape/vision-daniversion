import type { IDockviewPanelProps } from 'dockview-react';
import type { TabParams } from '../../../renderer/core/feature';
import { closePanelById } from '../../../renderer/core/dockActions';
import { ProjectDetail } from './ProjectDetail';
import { ProjectsPage } from './ProjectsPage';
import { useProjects } from './projectsStore';

/** A post's details in a tab right of the chat (Dani, 2026-12-13: "like in Workbench"). */
export function ProjectDetailsTab({ params }: IDockviewPanelProps<TabParams>) {
  const { projects, error, run } = useProjects();
  const project = projects?.find((item) => item.id === params['id']);
  if (error) return <p className="proj-error" role="alert">{error}</p>;
  if (!projects) return <div className="spinner mx-auto mt-6" aria-label="Loading project" />;
  if (!project) return <p className="caption p-4">This post is gone (deleted, or removed from the Coda board).</p>;
  return (
    <div className="proj-tab">
      <ProjectDetail key={project.id} project={project} run={run} onClose={() => closePanelById(`project:${project.id}`)} />
    </div>
  );
}

/** The whole board (cards or Coda-style columns) as a tab, for an overview beside the chat. */
export function ProjectsBoardTab() {
  return (
    <div className="proj-tab proj-board-tab">
      <ProjectsPage />
    </div>
  );
}
