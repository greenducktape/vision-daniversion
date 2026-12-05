import { useEffect, useRef, useState } from 'react';
import { CalendarClock, Copy, MessagesSquare, Trash2, X } from 'lucide-react';
import { PROJECT_KINDS, PROJECT_STATUSES, isProjectStatus, isWebLink, type Project, type ProjectChange } from '../../../shared/projects';
import { CODA_BOARD_URL, METRICOOL_PLANNER_URL, isAllowedWebPage } from '../../../shared/webPages';
import { openInWebView } from '../../../renderer/core/webNav';
import { DriveLinks, FolderLink, LinkRow } from './ProjectLinks';
import { codaRowLink } from '../../../shared/projectPlaces';
import { ProjectChats } from './ProjectChats';
import { ProjectComments } from './ProjectComments';
import { ProjectFiles } from './ProjectFiles';
import { Thumbnail } from './Thumbnail';
import { KIND_LABELS, KindIcon, StatusTag, turnLabel } from './projectLook';
import { Select } from '../../../renderer/components/Select';
import { displayTitle, updateProject } from './projectsStore';

type Run = (action: Promise<Project[]>) => void;

const STATUS_OPTIONS = PROJECT_STATUSES.map((status) => ({ value: status, label: <StatusTag status={status} /> }));
const KIND_OPTIONS = PROJECT_KINDS.map((kind) => ({ value: kind, label: <><KindIcon kind={kind} size={14} /> {KIND_LABELS[kind]}</> }));

/**
 * A text that saves when you leave the box (and not on every key). While you aren't typing in it,
 * it follows the saved value, so a Coda sync shows up and an old draft never overwrites it.
 */
function useDraftField(value: string, save: (next: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (next: string) => setDraft(next),
    onBlur: () => {
      if (draft !== null && draft !== value) save(draft);
      setDraft(null);
    },
  };
}

/** One post: preview, status, links, the client's comments, its Claude chats, caption and notes. */
export function ProjectDetail({ project, run, onClose }: { project: Project; run: Run; onClose: () => void }) {
  const change = (next: ProjectChange) => run(updateProject(project.id, next));
  const title = useDraftField(project.title, (next) => change({ title: next.trim() || 'Untitled' }));
  const caption = useDraftField(project.caption, (next) => change({ caption: next }));
  const notes = useDraftField(project.notes, (next) => change({ notes: next }));
  const metricool = useDraftField(project.metricoolLink ?? '', (next) => change({ metricoolLink: next.trim() }));
  const turn = turnLabel(project.status);
  // Posts from the Coda board get their folder too, once you open one that is still being worked on (Dani, 2026-12-05).
  const needsFolder = !project.folder && project.status !== 'Posted' && project.status !== 'Canceled';
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!needsFolder || asked.current === project.id) return;
    asked.current = project.id;
    run(window.vision.projects.folder(project.id));
  });

  const remove = () => {
    if (window.confirm(`Delete "${project.title}" from VISION? Coda, Drive and Metricool stay as they are.`)) {
      run(window.vision.projects.remove(project.id));
      onClose();
    }
  };

  return (
    <aside className="proj-detail" aria-label={project.title} onKeyDown={(event) => event.key === 'Escape' && event.target === event.currentTarget && onClose()} tabIndex={-1}>
      <div className="proj-detail-top">
        <span className="proj-kind"><KindIcon kind={project.kind} size={14} /> {KIND_LABELS[project.kind]}</span>
        <span className="flex-1" />
        <button className="icon-button" title="Delete project" aria-label="Delete project" onClick={remove}><Trash2 size={14} strokeWidth={1.5} /></button>
        <button className="icon-button" title="Close" aria-label="Close" onClick={onClose}><X size={15} strokeWidth={1.5} /></button>
      </div>
      {project.codaRowId ? (
        <h2 className="proj-title" title="The title comes from the Coda board">{displayTitle(project.title)}</h2>
      ) : (
        <input className="proj-title proj-title-input" value={title.value} onChange={(event) => title.onChange(event.target.value)} onBlur={title.onBlur} aria-label="Title" />
      )}
      {turn && <p className="caption proj-turn">{turn}</p>}
      {project.driveLinks[0] && (
        <a className="proj-preview-link" href={project.driveLinks[0]} target="_blank" rel="noreferrer" title="Open in Google Drive">
          <Thumbnail project={project} className="proj-preview" />
        </a>
      )}

      <div className="proj-props">
        <div className="proj-prop">
          <span className="caption">Status{project.codaRowId ? ' (Coda)' : ''}</span>
          <Select label="Status" value={project.status} options={STATUS_OPTIONS} onChange={(status) => isProjectStatus(status) && change({ status })} />
        </div>
        <div className="proj-prop">
          <span className="caption">Kind</span>
          <Select label="Kind" value={project.kind} options={KIND_OPTIONS} onChange={(kind) => change({ kind })} />
        </div>
        <label className="proj-prop">
          <span className="caption">Planned for</span>
          <input type="date" value={project.plannedFor ?? ''} onChange={(event) => change({ plannedFor: event.target.value })} />
        </label>
      </div>

      <div className="proj-links">
        <LinkRow icon={<MessagesSquare size={15} strokeWidth={1.5} />} label="Coda">
          <button className="pill-button" onClick={() => openInWebView('coda', project.codaRowId ? codaRowLink(project.codaRowId) : CODA_BOARD_URL)}>
            {project.codaRowId ? 'Open row in Coda' : 'Open board'}
          </button>
          {!project.codaRowId && (
            <button className="pill-button pill-primary" onClick={() => run(window.vision.projects.addToCoda(project.id))} title="Adds a row with the title, status, Drive link and caption">
              Add to Coda board
            </button>
          )}
        </LinkRow>
        <DriveLinks project={project} change={change} />
        <FolderLink project={project} run={run} />
        <LinkRow icon={<CalendarClock size={15} strokeWidth={1.5} />} label="Metricool">
          <input
            className="proj-input"
            value={metricool.value}
            placeholder="Paste the scheduled post's link"
            aria-invalid={metricool.value.trim() !== '' && !isWebLink(metricool.value.trim())}
            title={metricool.value.trim() !== '' && !isWebLink(metricool.value.trim()) ? 'Needs a full link starting with https://' : undefined}
            onChange={(event) => metricool.onChange(event.target.value)}
            onBlur={metricool.onBlur}
          />
          <button
            className="pill-button"
            onClick={() => {
              const link = project.metricoolLink ?? METRICOOL_PLANNER_URL;
              // The Metricool view only opens Metricool (and Coda) pages; another site's link opens in the browser.
              if (isAllowedWebPage(link)) openInWebView('metricool', link);
              else window.open(link, '_blank');
            }}
          >
            {project.metricoolLink ? 'Open post' : 'Planner'}
          </button>
        </LinkRow>
      </div>

      <section className="proj-box">
      <div className="proj-section-head">
        <span className="section-label">Caption</span>
        <span className="flex-1" />
        <button className="icon-button" title="Copy caption" aria-label="Copy caption" onClick={() => void navigator.clipboard.writeText(caption.value)}><Copy size={13} strokeWidth={1.5} /></button>
      </div>
      <textarea className="proj-text" rows={8} value={caption.value} placeholder="Text für den Post" onChange={(event) => caption.onChange(event.target.value)} onBlur={caption.onBlur} />
      <p className="caption proj-hint">
        {project.codaRowId ? 'Saved to the Coda board ("Text für den Post") when you leave the box.' : 'Not on the Coda board yet: "Add to Coda board" above sends the post with this caption.'}
      </p>
      </section>

      <ProjectFiles project={project} />

      <section className="proj-box">
        <ProjectComments project={project} />
      </section>

      <section className="proj-box">
        <ProjectChats project={project} />
      </section>


      <section className="proj-box">
        <div className="proj-section-head"><span className="section-label">Notes</span></div>
        <textarea className="proj-text" rows={4} value={notes.value} placeholder="Your to-dos and ideas for this post…" onChange={(event) => notes.onChange(event.target.value)} onBlur={notes.onBlur} />
      </section>
    </aside>
  );
}
