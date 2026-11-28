import { ACTIVE_STATUSES, sortProjects } from '../../../shared/projects';
import { useActiveViewStore } from '../../../renderer/core/activeView';
import { KindIcon } from './projectLook';
import { displayTitle, openProject, useProjects, useProjectsPage } from './projectsStore';
import './projects.css';

const MAX_ROWS = 8;

/** Under Projects in the menu: the posts being worked on, corrections first, one click away. */
export function ProjectsMenu() {
  const { projects } = useProjects();
  const selectedId = useProjectsPage((state) => state.selectedId);
  const onProjects = useActiveViewStore((state) => state.stored === 'projects');
  const active = sortProjects(projects ?? []).filter((project) => ACTIVE_STATUSES.includes(project.status)).slice(0, MAX_ROWS);
  if (active.length === 0) return null;
  return (
    <div className="menu-sub" role="list" aria-label="Posts in progress">
      {active.map((project) => (
        <button
          key={project.id}
          role="listitem"
          className="menu-subrow"
          data-selected={onProjects && project.id === selectedId}
          data-status={project.status}
          title={`${project.title} · ${project.status}`}
          onClick={() => openProject(project.id)}
        >
          <KindIcon kind={project.kind} size={13} />
          <span className="truncate">{displayTitle(project.title)}</span>
          <span className="menu-subrow-dot" aria-hidden />
        </button>
      ))}
    </div>
  );
}
