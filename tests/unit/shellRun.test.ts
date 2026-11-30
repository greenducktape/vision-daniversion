import { describe, expect, it } from 'vitest';
import { commandText, isCommandLine, isShellBlock } from '../../src/shared/shellRun';
import { hasPicture } from '../../src/shared/quickLook';

describe('runnable commands', () => {
  it('knows a terminal line from a file name or prose', () => {
    expect(isCommandLine('mkdir -p ~/.config/groq && pbpaste > ~/.config/groq/api_key')).toBe(true);
    expect(isCommandLine('$ npm run build')).toBe(true);
    expect(isCommandLine('whisper-large-v3')).toBe(false);
    expect(isCommandLine('/Users/x/Downloads/video.mp4')).toBe(false);
    expect(isCommandLine('open')).toBe(false);
  });

  it('runs bash blocks, and unmarked blocks only when they read like a command', () => {
    expect(isShellBlock('language-bash', 'anything\nat all')).toBe(true);
    expect(isShellBlock('language-ts', 'npm run build')).toBe(false);
    expect(isShellBlock('', 'git status')).toBe(true);
  });

  it('drops the prompt sign', () => {
    expect(commandText('$ git status\n$ ls')).toBe('git status\nls');
  });
});

describe('hasPicture', () => {
  it('is true for photos, videos, PDFs and web pages', () => {
    expect(hasPicture('/a/clip.MOV')).toBe(true);
    expect(hasPicture('/a/page.html')).toBe(true);
    expect(hasPicture('/a/notes.md')).toBe(false);
    expect(hasPicture('/a.b/README')).toBe(false);
  });
});
