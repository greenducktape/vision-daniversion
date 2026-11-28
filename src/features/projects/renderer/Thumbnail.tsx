import { useEffect, useState } from 'react';
import type { Project } from '../../../shared/projects';
import { KindIcon } from './projectLook';

/** Thumbnails already fetched in this window, so scrolling back doesn't ask again. */
const seen = new Map<string, string | null>();

/** The preview of the post's first Drive file (video frame, photo, first carousel page). */
export function useThumbnail(link: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (link ? (seen.get(link) ?? null) : null));
  useEffect(() => {
    if (!link || seen.has(link)) return;
    let live = true;
    void window.vision.projects.thumbnail(link).then((value) => {
      // Only keep found previews: a miss (offline, private file) is tried again next time the card shows.
      if (value) seen.set(link, value);
      if (live) setUrl(value);
    });
    return () => {
      live = false;
    };
  }, [link]);
  return link ? (seen.get(link) ?? url) : null;

}

export function Thumbnail({ project, className }: { project: Project; className: string }) {
  const url = useThumbnail(project.driveLinks[0]);
  return (
    <span className={className} data-kind={project.kind} aria-hidden>
      {url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <KindIcon kind={project.kind} size={22} />}
    </span>
  );
}
