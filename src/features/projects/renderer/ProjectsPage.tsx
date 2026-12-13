import { useState } from 'react';
import { FolderKanban, Plus, Search } from 'lucide-react';
import { ACTIVE_STATUSES, PROJECT_KINDS, sortProjects, type Project } from '../../../shared/projects';
import { CodaConnect } from './CodaConnect';
import { ProjectBoard } from './ProjectBoard';
import { Thumbnail } from './Thumbnail';
import { ProjectDetail } from './ProjectDetail';
import { KIND_LABELS, KindIcon, StatusTag, turnLabel } from './projectLook';
import { displayTitle, useProjects, useProjectsPage, type KindFilter, type StageFilter } from './projectsStore';
import './projects.css';

const STAGES: { value: StageFilter; label: string }[] = [
  { value: 'active', label: 'In progress' },
  { value: 'done', label: 'Posted' },
  { value: 'all', label: 'All' },
];

function visible(projects: Project[], kind: KindFilter, stage: StageFilter, query: string): Project[] {
  const needle = query.trim().toLowerCase();
  return sortProjects(projects).filter((project) => {
    if (kind !== 'all' && project.kind !== kind) return false;
    if (stage === 'active' && !ACTIVE_STATUSES.includes(project.status) && project.status !== 'Idee') return false;
    if (stage === 'done' && project.status !== 'Posted') return false;
    return !needle || `${project.title} ${project.caption} ${project.notes}`.toLowerCase().includes(needle);
  });
}

function ProjectCard({ project, selected, onOpen }: { project: Project; selected: boolean; onOpen: () => void }) {
  const turn = turnLabel(project.status);
  return (
    <button className="project-card" data-selected={selected} data-status={project.status} onClick={onOpen}>
      <Thumbnail project={project} className="project-card-thumb" />
      <span className="project-card-body">
        <span className="project-card-top">
          <span className="proj-kind">
            <KindIcon kind={project.kind} size={13} /> {KIND_LABELS[project.kind]}
          </span>
          <span className="flex-1" />
          <StatusTag status={project.status} />
        </span>
        <span className="project-card-title">{displayTitle(project.title)}</span>
        {project.caption && <span className="project-card-caption">{project.caption}</span>}
        <span className="project-card-links caption">
          {turn && <span className="project-card-turn">{turn}</span>}
          <span className="flex-1" />
          {project.plannedFor && <span title="Planned for">{new Date(`${project.plannedFor}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</span>}
          {project.chats.length > 0 && <span title="Claude chats">{project.chats.length === 1 ? '1 chat' : `${project.chats.length} chats`}</span>}
          {project.metricoolLink && <span title="Scheduled in Metricool">Metricool</span>}
        </span>
      </span>
    </button>
  );
}

function Filters({ projects }: { projects: Project[] }) {
  const { kind, stage, query, layout, set } = useProjectsPage();
  const count = (value: KindFilter) => visible(projects, value, stage, '').length;
  return (
    <div className="projects-filters">
      <div className="proj-tabs" role="radiogroup" aria-label="View">
        {(['cards', 'board'] as const).map((value) => (
          <button key={value} className="proj-tab" role="radio" aria-checked={layout === value} onClick={() => set({ layout: value })}>
            {value === 'cards' ? 'Cards' : 'Board'}
          </button>
        ))}
      </div>
      {layout === 'cards' && (
        <div className="proj-tabs" role="radiogroup" aria-label="Stage">
          {STAGES.map(({ value, label }) => (
            <button key={value} className="proj-tab" role="radio" aria-checked={stage === value} onClick={() => set({ stage: value })}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="proj-tabs" role="radiogroup" aria-label="Kind">
        <button className="proj-tab" role="radio" aria-checked={kind === 'all'} onClick={() => set({ kind: 'all' })}>
          Everything <span className="caption">{count('all')}</span>
        </button>
        {PROJECT_KINDS.map((value) => (
          <button key={value} className="proj-tab" role="radio" aria-checked={kind === value} onClick={() => set({ kind: value })}>
            <KindIcon kind={value} /> {KIND_LABELS[value]}s <span className="caption">{count(value)}</span>
          </button>
        ))}
      </div>
      <label className="projects-search">
        <Search size={14} strokeWidth={1.5} aria-hidden />
        <input value={query} placeholder="Search posts, captions, notes" onChange={(event) => set({ query: event.target.value })} />
      </label>
    </div>
  );
}

/** Every post Dani works on, with its Coda row, Drive files, Claude chat and Metricool post in one place. */
export function ProjectsPage() {
  const { projects, error, run } = useProjects();
  const { kind, stage, query, layout } = useProjectsPage();
  // Its own pick, apart from the post unfolded in the sidebar (Dani, 2026-12-13: the board is a tab now).
  const [selectedId, select] = useState<string | null>(null);
  const list = projects ? visible(projects, kind, stage, query) : [];
  const selected = projects?.find((project) => project.id === selectedId) ?? null;

  const add = () =>
    void window.vision.projects.add('New post').then((next) => {
      run(Promise.resolve(next));
      select(next[next.length - 1]?.id ?? null);
    });

  return (
    <div className="projects-page">
      <div className="projects-main">
        <div className="projects-head">
          <FolderKanban size={30} strokeWidth={1.5} className="proj-icon" aria-hidden />
          <div className="projects-title-row">
            <h1 className="page-title">Projects</h1>
            <span className="flex-1" />
            <CodaConnect />
            <button className="proj-new" onClick={add}>
              <Plus size={14} strokeWidth={2} /> New post
            </button>
          </div>
          {projects && <Filters projects={projects} />}
        </div>
        {error && <div className="proj-error" role="alert">{error}</div>}
        {projects === null && !error && <div className="spinner mx-auto mt-6" aria-label="Loading projects" />}
        {projects && layout === 'cards' && list.length === 0 && (
          <p className="projects-empty caption">
            {projects.length === 0 ? 'No projects yet. Connect the Coda board to bring in every post, or start one with New post.' : 'Nothing matches these filters.'}
          </p>
        )}
        {projects && layout === 'board' ? (
          <ProjectBoard projects={visible(projects, kind, 'all', query)} selectedId={selectedId} onOpen={select} run={run} />
        ) : (
          <div className="projects-grid">
            {list.map((project) => (
              <ProjectCard key={project.id} project={project} selected={project.id === selectedId} onOpen={() => select(project.id)} />
            ))}
          </div>
        )}
      </div>
      {selected && <ProjectDetail key={selected.id} project={selected} run={run} onClose={() => select(null)} />}
    </div>
  );
}
