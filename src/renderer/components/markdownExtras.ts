import { hasPicture } from '../../shared/quickLook';
import { commandText, isCommandLine, isShellBlock } from '../../shared/shellRun';
import { startTreeDrag } from '../core/treeDrag';

/**
 * Claude's replies made easier to use (Dani, 2026-11-30): file paths shrink to the file's name
 * with a little picture, and terminal commands get a Run button instead of being copied by hand.
 */

const PLAY_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';

/** The full path a file chip stands for (its text shows only the name). */
export function mentionText(code: HTMLElement): string {
  return code.dataset['mention'] ?? code.textContent ?? '';
}

/** "/a/b/video.mp4" → "video.mp4"; "outputs/images/" → "images/". */
function shortName(path: string): string {
  const trimmed = path.replace(/(?::\d+(?:-\d+)?|#L\d+(?:-L?\d+)?)$/, '');
  const folder = trimmed.endsWith('/');
  const name = trimmed.replace(/\/+$/, '').split('/').pop() || trimmed;
  return folder ? `${name}/` : name;
}

/** A file mention becomes a chip: name only (the path on hover), with the file's own picture when it has one. */
export function makeFileChip(code: HTMLElement, resolve: (text: string) => Promise<string | null>): void {
  if (code.dataset['mention']) return;
  const full = code.textContent ?? '';
  code.dataset['mention'] = full;
  code.textContent = shortName(full);
  code.title = `${full}\nClick to open · Space for Quick Look · Drag it into another app`;
  // Dragging the chip drags the file itself, e.g. a finished video into Drive or WhatsApp (Dani, 2026-12-05).
  code.draggable = true;
  code.addEventListener('dragstart', (event) => {
    const path = code.dataset['path'];
    if (!path) return;
    event.preventDefault();
    startTreeDrag([path]);
  });
  void resolve(full).then(async (path) => {
    if (path) code.dataset['path'] = path;
    if (!path || !hasPicture(full)) return;
    const url = await window.vision.quickLook.thumbnail(path, 40);
    if (!url || code.querySelector('img')) return;
    const img = document.createElement('img');
    img.className = 'mention-thumb';
    img.src = url;
    img.alt = '';
    code.prepend(img);
  });
}

function runButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'run-button';
  button.innerHTML = `${PLAY_ICON}<span>Run</span>`;
  button.title = 'Run this in the open folder';
  return button;
}

async function run(button: HTMLButtonElement, command: string, after: Element): Promise<void> {
  button.disabled = true;
  button.dataset['state'] = 'running';
  button.querySelector('span')!.textContent = 'Running…';
  const result = await window.vision.shell.run(command);
  button.disabled = false;
  button.dataset['state'] = result.code === 0 ? 'done' : 'failed';
  button.querySelector('span')!.textContent = result.code === 0 ? 'Done · Run again' : 'Failed · Run again';
  const old = after.nextElementSibling?.classList.contains('run-output') ? after.nextElementSibling : null;
  const output = document.createElement('pre');
  output.className = 'run-output';
  output.dataset['ok'] = String(result.code === 0);
  output.textContent = result.output || (result.code === 0 ? 'Done, nothing printed.' : `Stopped (exit ${result.code ?? 'timeout'}).`);
  if (old) old.replaceWith(output);
  else after.after(output);
}

/** Shell code blocks and one-line commands in the text get a Run button. */
export function addRunButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.code-wrap').forEach((wrap) => {
    const code = wrap.querySelector('pre > code');
    if (!code || wrap.querySelector('.run-button') || !isShellBlock(code.className, code.textContent ?? '')) return;
    const button = runButton();
    button.addEventListener('click', () => void run(button, commandText(code.textContent ?? ''), wrap));
    wrap.append(button);
    wrap.classList.add('code-runnable');
  });
  root.querySelectorAll<HTMLElement>(':not(pre) > code').forEach((code) => {
    if (code.dataset['mention'] || code.classList.contains('cmd-inline') || !isCommandLine(code.textContent ?? '')) return;
    code.classList.add('cmd-inline');
    const button = runButton();
    button.classList.add('run-inline');
    const block = code.closest('p, li') ?? code;
    button.addEventListener('click', () => void run(button, commandText(code.textContent ?? ''), block));
    code.after(button);
  });
}
