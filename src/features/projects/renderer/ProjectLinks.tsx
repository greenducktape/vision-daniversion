import { useState, type ReactNode } from 'react';
import { HardDrive, X } from 'lucide-react';
import { extractLinks, type Project, type ProjectChange } from '../../../shared/projects';

export function LinkRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="proj-link-row">
      <span className="proj-link-label">
        {icon}
        <span>{label}</span>
      </span>
      <div className="proj-link-body">{children}</div>
    </div>
  );
}

/** A short name for a Drive link: "Drive file 1a2b…" or "Drive folder". */
function driveName(link: string): string {
  if (link.includes('/folders/')) return 'Drive folder';
  const id = link.match(/\/d\/([\w-]+)/)?.[1] ?? new URL(link).searchParams.get('id');
  return id ? `Drive file ${id.slice(0, 6)}…` : link.replace(/^https:\/\//, '').slice(0, 40);
}

/** The post's media in Drive: open each in the browser, paste more (several at once work). */
export function DriveLinks({ project, change }: { project: Project; change: (next: ProjectChange) => void }) {
  const [pasting, setPasting] = useState('');
  const add = () => {
    const links = extractLinks(pasting);
    if (links.length > 0) change({ driveLinks: [...new Set([...project.driveLinks, ...links])] });
    setPasting('');
  };
  return (
    <LinkRow icon={<HardDrive size={15} strokeWidth={1.5} />} label="Drive files">
      <div className="proj-drive-list">
        {project.driveLinks.map((link) => (
          <span key={link} className="proj-chip">
            <a href={link} target="_blank" rel="noreferrer" title={link}>{driveName(link)}</a>
            <button aria-label="Remove link" title="Remove link" onClick={() => change({ driveLinks: project.driveLinks.filter((item) => item !== link) })}>
              <X size={12} strokeWidth={1.5} />
            </button>
          </span>
        ))}
        <input className="proj-input" value={pasting} placeholder="Paste a Drive link" onChange={(event) => setPasting(event.target.value)} onBlur={add} onKeyDown={(event) => event.key === 'Enter' && add()} />
      </div>
    </LinkRow>
  );
}
