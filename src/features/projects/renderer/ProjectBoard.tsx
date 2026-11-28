import { useState, type DragEvent } from 'react';
import { sortProjects, type Project, type ProjectStatus } from '../../../shared/projects';
import { KindIcon, StatusTag } from './projectLook';
import { Thumbnail } from './Thumbnail';
import { displayTitle, updateProject } from './projectsStore';

/** The Coda board's columns, in the order a post moves through them. Posted and Canceled stay in the list view. */
const COLUMNS: { status: ProjectStatus; hint: string }[] = [
  { status: 'Idee', hint: 'Ideas' },
  { status: 'In Arbeit', hint: 'You are working on it' },
  { status: 'Korrektur', hint: 'Client asked for changes' },
  { status: 'Prüfen', hint: 'Waiting for the client' },
  { status: 'Freigegeben', hint: 'Approved: schedule it' },
];

const DRAG_TYPE = 'application/x-vision-project';

interface Props {
  projects: Project[];
  selectedId: string | null;
  onOpen: (id: string) => void;
  run: (action: Promise<Project[]>) => void;
}

/** Like the Coda board: one column per status; dragging a card to another column changes its status (in Coda too). */
export function ProjectBoard({ projects, selectedId, onOpen, run }: Props) {
  const [over, setOver] = useState<ProjectStatus | null>(null);
  const drop = (status: ProjectStatus) => (event: DragEvent) => {
    event.preventDefault();
    setOver(null);
    const id = event.dataTransfer.getData(DRAG_TYPE);
    const project = projects.find((item) => item.id === id);
    if (project && project.status !== status) run(updateProject(id, { status }));
  };
  const sorted = sortProjects(projects);

  return (
    <div className="proj-board">
      {COLUMNS.map(({ status, hint }) => {
        const cards = sorted.filter((project) => project.status === status);
        return (
          <section
            key={status}
            className="proj-board-column"
            data-over={over === status}
            aria-label={status}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
              event.preventDefault();
              setOver(status);
            }}
            onDragLeave={() => setOver((current) => (current === status ? null : current))}
            onDrop={drop(status)}
          >
            <header className="proj-board-head" title={hint}>
              <StatusTag status={status} />
              <span className="caption">{cards.length}</span>
            </header>
            {cards.map((project) => (
              // A div, not a <button>: Chromium doesn't start drags from buttons.
              <div
                key={project.id}
                role="button"
                tabIndex={0}
                aria-label={displayTitle(project.title)}
                className="proj-board-card"
                draggable
                data-selected={project.id === selectedId}
                onDragStart={(event) => {
                  event.dataTransfer.setData(DRAG_TYPE, project.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onClick={() => onOpen(project.id)}
                onKeyDown={(event) => (event.key === 'Enter' || event.key === ' ') && onOpen(project.id)}
              >
                {project.driveLinks[0] && <Thumbnail project={project} className="proj-board-thumb" />}
                <span className="proj-board-card-title">
                  <KindIcon kind={project.kind} size={13} />
                  <span>{displayTitle(project.title)}</span>
                </span>
                {project.caption && <span className="project-card-caption">{project.caption}</span>}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
