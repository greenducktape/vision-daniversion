/**
 * Commands from Claude's replies run with one click (Dani, 2026-11-30: "a playable terminal line
 * where I can just put that in directly"): in the open folder, with the login shell's PATH.
 */
export const SHELL_RUN_CHANNELS = {
  shellRun: 'shell:run',
} as const;

export interface ShellRunResult {
  /** Exit code; null when it was stopped (took too long). */
  code: number | null;
  /** What it printed (stdout and stderr), the end of it when long. */
  output: string;
}

export interface ShellRunApi {
  run(command: string): Promise<ShellRunResult>;
}

/** Code blocks marked as shell, or a one-liner that starts like a command, get a Run button. */
const SHELL_LANGUAGES = /\blanguage-(bash|sh|shell|zsh|console|terminal)\b/;
const COMMAND_START = /^(\$\s+)?(sudo|cd|mkdir|npm|npx|pnpm|yarn|brew|git|gh|pbpaste|pbcopy|open|ls|cp|mv|rm|chmod|echo|curl|python3?|pip3?|node|ffmpeg|ffprobe|claude|cat|touch|export|source|defaults|xattr|uv|vercel)\b/;

export function isShellBlock(languageClass: string, text: string): boolean {
  if (SHELL_LANGUAGES.test(languageClass)) return true;
  return !languageClass.includes('language-') && isCommandLine(text);
}

/** A single line that reads like a terminal command. */
export function isCommandLine(text: string): boolean {
  const line = text.trim();
  return line !== '' && !line.includes('\n') && line.includes(' ') && COMMAND_START.test(line);
}

/** The command to run: without a leading "$ " prompt on each line. */
export function commandText(text: string): string {
  return text
    .trim()
    .split('\n')
    .map((line) => line.replace(/^\$\s+/, ''))
    .join('\n');
}
