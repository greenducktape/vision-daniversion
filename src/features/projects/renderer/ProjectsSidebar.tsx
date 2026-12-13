import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, FolderSearch, LayoutGrid, MessagesSquare, PanelRight, Plus, Search } from 'lucide-react';
import type { Project } from '../../../shared/projects';
import { postGroups, type PostGroup, type PostSort } from '../../../shared/projectGroups';
import { codaRowLink } from '../../../shared/projectPlaces';
import { CODA_BOARD_URL } from '../../../shared/webPages';
import { openInWebView } from '../../../renderer/core/webNav';
import { getDockApi, openPageTab } from '../../../renderer/core/dockActions';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { CodaConnect } from './CodaConnect';
import { openLatestPostChat, ProjectChats } from './ProjectChats';
import { ProjectComments } from './ProjectComments';
import { ProjectFiles } from './ProjectFiles';
import { Thumbnail } from './Thumbnail';
import { StatusTag, turnLabel } from './projectLook';
import { BOARD_TAB, displayTitle, openProjectDetails, useProjects, useProjectsPage } from './projectsStore';
import './projects.css';
import './projectsSidebar.css';

/** The whole board needs room: it opens maximized; closing or restoring it brings the chat back. */
function openBoard(): void {
  openPageTab('projects:board', BOARD_TAB, 'Board');
  getDockApi()?.getPanel('projects:board')?.api.maximize();
}

const SORTS: [PostSort, string][] = [['stage', 'Phase'], ['recent', 'Zuletzt'], ['name', 'Name']];

/** What an unfolded post shows (Dani, 2026-12-13): its chats, files and the client's Coda comments, plus quick ways out. */
function PostOpen({ project }: { project: Project }) {
  const turn = turnLabel(project.status);
  return (
    <div className="ps-open">
      <div className="ps-open-meta">
        <StatusTag status={project.status} />
        {turn && <span className="caption truncate">{turn}</span>}
      </div>
      <div className="ps-actions">
        <button className="pill-button" onClick={() => openProjectDetails(project.id, project.title)} title="Status, caption, links and notes, on the right">
          <PanelRight size={13} strokeWidth={1.5} /> Details
        </button>
        <button className="pill-button" onClick={() => openInWebView('coda', project.codaRowId ? codaRowLink(project.codaRowId) : CODA_BOARD_URL)}>
          <MessagesSquare size={13} strokeWidth={1.5} /> Coda
        </button>
        {project.folder && (
          <button className="pill-button" onClick={() => window.vision.fs.revealInFinder(project.folder as string)} title={project.folder}>
            <FolderSearch size={13} strokeWidth={1.5} /> Finder
          </button>
        )}
        {project.driveLinks[0] && (
          <a className="pill-button" href={project.driveLinks[0]} target="_blank" rel="noreferrer" title="Open in Google Drive">
            <ExternalLink size={13} strokeWidth={1.5} /> Drive
          </a>
        )}
      </div>
      <ProjectChats project={project} />
      <ProjectFiles project={project} />
      <ProjectComments project={project} />
    </div>
  );
}

function PostRow({ project, open, now }: { project: Project; open: boolean; now: number }) {
  const select = useProjectsPage((state) => state.select);
  const ref = useRef<HTMLLIElement>(null);
  // Only the list scrolls to the unfolded post; scrollIntoView would also shift the sidebar's own frame.
  useEffect(() => {
    const item = ref.current;
    const list = item?.closest<HTMLElement>('.ps-scroll');
    if (!open || !item || !list) return;
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top > list.scrollTop + list.clientHeight - 60) list.scrollTop = top - 8;
  }, [open]);
  const toggle = () => {
    if (open) return select(null);
    select(project.id);
    void openLatestPostChat(project);
  };
  return (
    <li ref={ref} className="ps-item" data-open={open} data-status={project.status}>
      <button className="ps-row" aria-expanded={open} onClick={toggle} title={project.title}>
        <Thumbnail project={project} className="ps-thumb" />
        <span className="ps-title">{displayTitle(project.title)}</span>
        <span className="caption ps-time">{timeAgo(project.updatedAt, now)}</span>
      </button>
      {open && <PostOpen project={project} />}
    </li>
  );
}

function Group({ group, now }: { group: PostGroup; now: number }) {
  const { selectedId, groupOpen, set } = useProjectsPage();
  const open = groupOpen[group.id] ?? group.openByDefault;
  return (
    <section className="ps-group" aria-label={group.label} data-status={group.status}>
      <button className="ps-group-head" aria-expanded={open} onClick={() => set({ groupOpen: { ...groupOpen, [group.id]: !open } })}>
        {open ? <ChevronDown size={13} strokeWidth={1.75} /> : <ChevronRight size={13} strokeWidth={1.75} />}
        <span className="ps-group-label">{group.label}</span>
        <span className="ps-count">{group.posts.length}</span>
      </button>
      {open && (
        <ul className="ps-list">
          {group.posts.map((project) => <PostRow key={project.id} project={project} open={project.id === selectedId} now={now} />)}
        </ul>
      )}
    </section>
  );
}

/**
 * Every post on the left, next to the chat (Dani, 2026-12-13, after Workbench's "Meine Deals"):
 * search, order by stage (Korrektur and Prüfen first), and unfold one to see its chats, files and comments.
 */
export function ProjectsSidebar() {
  const { projects, error, run } = useProjects();
  const { query, sort, select, set } = useProjectsPage();
  const [now] = useState(() => Date.now());
  const groups = projects ? postGroups(projects, sort, now, query) : [];

  const add = () =>
    void window.vision.projects.add('New post').then((next) => {
      run(Promise.resolve(next));
      const created = next[next.length - 1];
      if (!created) return;
      select(created.id);
      openProjectDetails(created.id, created.title);
    });

  return (
    <div className="ps-panel" aria-label="Projects">
      <div className="ps-tools">
        <label className="ps-search">
          <Search size={13} strokeWidth={1.5} aria-hidden />
          <input value={query} placeholder={projects ? `${projects.length} Posts durchsuchen` : 'Posts durchsuchen'} onChange={(event) => set({ query: event.target.value })} aria-label="Search posts" />
        </label>
        <button className="icon-button" title="New post" aria-label="New post" onClick={add}><Plus size={15} strokeWidth={1.75} /></button>
        <button className="icon-button" title="Board: alle Posts als Karten oder Spalten" aria-label="Board" onClick={openBoard}>
          <LayoutGrid size={14} strokeWidth={1.5} />
        </button>
      </div>
      <div className="segmented ps-sort" role="radiogroup" aria-label="Order">
        {SORTS.map(([value, label]) => (
          <button key={value} role="radio" aria-checked={sort === value} data-active={sort === value} onClick={() => set({ sort: value })}>{label}</button>
        ))}
      </div>
      {error && <div className="proj-error" role="alert">{error}</div>}
      <div className="ps-scroll">
        {projects === null && !error && <div className="spinner mx-auto mt-6" aria-label="Loading projects" />}
        {projects && groups.length === 0 && (
          <p className="caption ps-empty">{projects.length === 0 ? 'Noch keine Posts. Verbinde das Coda-Board oder leg mit + einen an.' : 'Kein Post gefunden.'}</p>
        )}
        {groups.map((group) => <Group key={group.id} group={group} now={now} />)}
      </div>
      <div className="ps-foot"><CodaConnect /></div>
    </div>
  );
}
