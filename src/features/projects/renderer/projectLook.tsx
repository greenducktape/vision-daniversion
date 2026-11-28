import { Clapperboard, GalleryHorizontalEnd, Image } from 'lucide-react';
import type { ProjectKind, ProjectStatus } from '../../../shared/projects';

export const KIND_LABELS: Record<ProjectKind, string> = { carousel: 'Carousel', post: 'Post', video: 'Video' };

export function KindIcon({ kind, size = 16 }: { kind: ProjectKind; size?: number }) {
  const Icon = kind === 'video' ? Clapperboard : kind === 'carousel' ? GalleryHorizontalEnd : Image;
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}

/** Coda's statuses as Notion tag colors: whose turn it is at a glance. */
const STATUS_TAG: Record<ProjectStatus, string> = {
  Idee: 'gray',
  'In Arbeit': 'blue',
  Prüfen: 'yellow',
  Korrektur: 'red',
  Freigegeben: 'green',
  Posted: 'purple',
  Canceled: 'brown',
};

export function StatusTag({ status }: { status: ProjectStatus }) {
  const color = STATUS_TAG[status];
  return (
    <span className="project-tag" style={{ background: `var(--color-tag-${color})`, color: `var(--color-tag-${color}-text)` }}>
      {status}
    </span>
  );
}

/** "Korrektur" means Dani owes something; "Prüfen" means the client does. */
export function turnLabel(status: ProjectStatus): string | null {
  if (status === 'Korrektur') return 'Your turn: corrections';
  if (status === 'In Arbeit') return 'Your turn: in progress';
  if (status === 'Prüfen') return 'Waiting for the client';
  if (status === 'Freigegeben') return 'Approved: schedule it';
  return null;
}
