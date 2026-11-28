import { useState } from 'react';
import { CalendarClock, Copy, MessagesSquare, Trash2, X } from 'lucide-react';
import { PROJECT_KINDS, PROJECT_STATUSES, isProjectStatus, isWebLink, projectBrief, type Project, type ProjectChange } from '../../../shared/projects';
import { CODA_BOARD_URL, METRICOOL_PLANNER_URL } from '../../../shared/webPages';
import { openInWebView } from '../../../renderer/core/webNav';
import { openLinkedClaudeChat } from '../../../renderer/core/claudeChat';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { DriveLinks, LinkRow } from './ProjectLinks';
import { KIND_LABELS, KindIcon, turnLabel } from './projectLook';
import { displayTitle, updateProject } from './projectsStore';

type Run = (action: Promise<Project[]>) => void;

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

function Chat({ project, change }: { project: Project; change: (next: ProjectChange) => void }) {
  const open = () =>
    openLinkedClaudeChat({
      key: `project-${project.id}`,
      title: project.title,
      sessionId: project.chatSessionId,
      prefill: `${projectBrief(project)}\n\n`,
      onSessionId: (chatSessionId) => change({ chatSessionId }),
    });
  return (
    <LinkRow icon={<ClaudeLogo size={15} />} label="Claude">
      <button className="pill-button" onClick={open}>{project.chatSessionId ? 'Continue chat' : 'Start chat with brief'}</button>
      {project.chatSessionId && (
        <button className="icon-button" title="Forget this chat (start a new one next time)" aria-label="Forget chat" onClick={() => change({ chatSessionId: '' })}>
          <X size={14} strokeWidth={1.5} />
        </button>
      )}
    </LinkRow>
  );
}

/** One post: its Coda row and comments, Drive files, Claude chat, Metricool post, caption and notes. */
export function ProjectDetail({ project, run, onClose }: { project: Project; run: Run; onClose: () => void }) {
  const change = (next: ProjectChange) => run(updateProject(project.id, next));
  const title = useDraftField(project.title, (next) => change({ title: next.trim() || 'Untitled' }));
  const caption = useDraftField(project.caption, (next) => change({ caption: next }));
  const notes = useDraftField(project.notes, (next) => change({ notes: next }));
  const metricool = useDraftField(project.metricoolLink ?? '', (next) => change({ metricoolLink: next.trim() }));
  const turn = turnLabel(project.status);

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

      <div className="proj-props">
        <label className="proj-prop">
          <span className="caption">Status{project.codaRowId ? ' (Coda)' : ''}</span>
          <select value={project.status} onChange={(event) => isProjectStatus(event.target.value) && change({ status: event.target.value })}>
            {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="proj-prop">
          <span className="caption">Kind</span>
          <select value={project.kind} onChange={(event) => change({ kind: event.target.value as Project['kind'] })}>
            {PROJECT_KINDS.map((kind) => <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>)}
          </select>
        </label>
        <label className="proj-prop">
          <span className="caption">Planned for</span>
          <input type="date" value={project.plannedFor ?? ''} onChange={(event) => change({ plannedFor: event.target.value })} />
        </label>
      </div>

      <div className="proj-links">
        <LinkRow icon={<MessagesSquare size={15} strokeWidth={1.5} />} label="Coda">
          <button className="pill-button" onClick={() => openInWebView('coda', project.codaLink ?? CODA_BOARD_URL)}>
            {project.codaLink ? 'Open row & comments' : 'Open board'}
          </button>
        </LinkRow>
        <DriveLinks project={project} change={change} />
        <Chat project={project} change={change} />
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
          <button className="pill-button" onClick={() => openInWebView('metricool', project.metricoolLink ?? METRICOOL_PLANNER_URL)}>Planner</button>
        </LinkRow>
      </div>

      <div className="proj-section-head">
        <span className="section-label">Caption</span>
        <span className="flex-1" />
        <button className="icon-button" title="Copy caption" aria-label="Copy caption" onClick={() => void navigator.clipboard.writeText(caption.value)}><Copy size={13} strokeWidth={1.5} /></button>
      </div>
      <textarea className="proj-text" rows={8} value={caption.value} placeholder="Text für den Post" onChange={(event) => caption.onChange(event.target.value)} onBlur={caption.onBlur} />
      {project.codaRowId && <p className="caption proj-hint">Saved to the Coda board ("Text für den Post") when you leave the box.</p>}

      <div className="proj-section-head"><span className="section-label">Notes & client feedback</span></div>
      <textarea className="proj-text" rows={6} value={notes.value} placeholder="Paste Julia's and Dave's comments, your to-dos for this post…" onChange={(event) => notes.onChange(event.target.value)} onBlur={notes.onBlur} />
    </aside>
  );
}
