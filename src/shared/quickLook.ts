/**
 * macOS Quick Look in VISION (Dani, 2026-11-30): small previews of files (video frames, photos,
 * PDFs, web pages) in the file tree and in chats, and the real Quick Look window on the space bar.
 */
export const QUICK_LOOK_CHANNELS = {
  quickLookThumbnail: 'quickLook:thumbnail',
  quickLookToggle: 'quickLook:toggle',
} as const;

export interface QuickLookApi {
  /** A small preview image (data URL) of the file, as Finder shows it; null when macOS has none. */
  thumbnail(path: string, size: number): Promise<string | null>;
  /** Opens Quick Look on the file, or closes it when it already shows this file. */
  toggle(path: string): void;
}

/** Files worth a picture instead of an icon. */
const PICTURE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'tif', 'tiff', 'bmp', 'avif', 'svg', 'mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', 'pdf', 'html', 'htm', 'psd', 'ai']);

export function hasPicture(path: string): boolean {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') && PICTURE_EXTENSIONS.has(path.slice(dot + 1).toLowerCase());
}
