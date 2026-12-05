/** A free chat whose first message asks for a video becomes a post with its own folder (Dani, 2026-12-05, after Workbench). */

const ACTION = /\b(mach|mache|macht|erstell|erstelle|schneid|schneide|bau|baue|produzier|brenn|create|make|edit|cut|render)\w*/i;
const VIDEO = /\b(video|videos|reel|reels|clip|clips|interview|untertitel|subtitles?|aftermovie|highlight\w*)\b/i;

export function asksForVideo(text: string): boolean {
  return ACTION.test(text) && VIDEO.test(text);
}

/** A short post title from the request: its first line, without "bitte"/"kannst du", at most 60 characters. */
export function videoPostTitle(text: string): string {
  const line = (text.split('\n').find((part) => part.trim()) ?? '').trim();
  const clean = line
    .replace(/^(hey|hi|hallo)\b[,!]?\s*/i, '')
    .replace(/^(kannst du|könntest du|bitte|please|can you)\s+/i, '')
    .replace(/[?!.]+$/, '');
  const title = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (title.length <= 60) return title || 'Neues Video';
  const cut = title.slice(0, 60);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : 60)}…`;
}
