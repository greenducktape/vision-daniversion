import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ipcMain } from 'electron';
import { parseConnectorLine, SETUP_CHANNELS, skillFrontMatter, type Connector, type SkillInfo } from '../../../shared/claudeSetup';
import { locateClaude } from '../../../main/claude/claudeExecutable';

const CLAUDE_DIR = process.env['VISION_CLAUDE_HOME'] ?? join(homedir(), '.claude');
const LIST_TIMEOUT_MS = 90_000;
let lastList: Promise<Connector[] | { error: string }> | null = null;

async function listConnectors(): Promise<Connector[] | { error: string }> {
  const claude = await locateClaude();
  if (!claude) return { error: 'Claude Code ist nicht installiert.' };
  return new Promise((done) => {
    execFile(claude.executable, ['mcp', 'list'], { env: claude.env, timeout: LIST_TIMEOUT_MS, cwd: homedir() }, (error, stdout) => {
      const found = stdout.split('\n').map(parseConnectorLine).filter((entry): entry is Connector => entry !== null);
      done(found.length === 0 && error ? { error: 'Claude hat die Connectors nicht gelistet. Später nochmal versuchen.' } : found);
    });
  });
}

/** SKILL.md files one level down (folder/SKILL.md) and loose .md files. */
function readSkills(dir: string): SkillInfo[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const skills: SkillInfo[] = [];
  for (const name of names.sort()) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    const file = name.endsWith('.md') ? full : join(full, 'SKILL.md');
    try {
      if (!statSync(file).isFile()) continue;
      const meta = skillFrontMatter(readFileSync(file, 'utf8').slice(0, 8000));
      skills.push({ name: meta.name ?? name.replace(/\.md$/, ''), description: meta.description ?? '', path: file });
    } catch {
      // not a skill
    }
  }
  return skills;
}

export function registerSetup(): void {
  ipcMain.handle(SETUP_CHANNELS.setupConnectors, (_event, fresh: unknown) => {
    if (fresh === true || !lastList) lastList = listConnectors();
    return lastList;
  });
  ipcMain.handle(SETUP_CHANNELS.setupSkills, () => readSkills(join(CLAUDE_DIR, 'skills')));
  ipcMain.handle(SETUP_CHANNELS.setupTasks, () => readSkills(join(CLAUDE_DIR, 'scheduled-tasks')));
}
