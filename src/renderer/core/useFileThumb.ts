import { useEffect, useState } from 'react';
import { hasPicture } from '../../shared/quickLook';

/** Thumbnails already made in this window, by path and size. */
const seen = new Map<string, string | null>();

/** macOS's small preview of a photo, video, PDF or web page (null while loading, or when there is none). */
export function useFileThumb(path: string | null, size: number): string | null {
  const key = path && hasPicture(path) ? `${path}|${size}` : null;
  const [url, setUrl] = useState<string | null>(() => (key ? (seen.get(key) ?? null) : null));
  useEffect(() => {
    if (!key || !path || seen.has(key)) return;
    let live = true;
    void window.vision.quickLook.thumbnail(path, size * 2).then((value) => {
      seen.set(key, value);
      if (live) setUrl(value);
    });
    return () => {
      live = false;
    };
  }, [key, path, size]);
  return key ? (seen.get(key) ?? url) : null;
}
