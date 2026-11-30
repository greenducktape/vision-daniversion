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

/**
 * The whole picture, never cropped (Dani, 2026-11-30: most posts are vertical, and a strip of them
 * didn't say which post it was): contained in a 4:5 frame, a blurred copy fills the sides.
 */
export function Thumbnail({ project, className }: { project: Project; className: string }) {
  const url = useThumbnail(project.driveLinks[0]);
  return (
    <span className={`${className} thumb`} data-kind={project.kind} aria-hidden>
      {url ? (
        <>
          <img className="thumb-fill" src={url} alt="" loading="lazy" draggable={false} />
          <img className="thumb-main" src={url} alt="" loading="lazy" draggable={false} />
        </>
      ) : (
        <KindIcon kind={project.kind} size={22} />
      )}
    </span>
  );
}
