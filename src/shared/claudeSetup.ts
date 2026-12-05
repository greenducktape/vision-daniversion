/** Claude's own setup as VISION shows it: connectors, skills, scheduled tasks (Dani, 2026-12-05, after Workbench). */

export type ConnectorStatus = 'connected' | 'auth' | 'failed' | 'off';

export interface Connector {
  name: string;
  /** "claude.ai", a plugin name, or "local". */
  source: string;
  status: ConnectorStatus;
}

export interface SkillInfo {
  name: string;
  description: string;
  path: string;
}

export const SETUP_CHANNELS = {
  setupConnectors: 'setup:connectors',
  setupSkills: 'setup:skills',
  setupTasks: 'setup:tasks',
} as const;

export interface SetupApi {
  /** `claude mcp list`, parsed; `fresh` asks again instead of using the last answer. */
  connectors(fresh?: boolean): Promise<Connector[] | { error: string }>;
  /** ~/.claude/skills. */
  skills(): Promise<SkillInfo[]>;
  /** ~/.claude/scheduled-tasks. */
  tasks(): Promise<SkillInfo[]>;
}

const STATUS: Record<string, ConnectorStatus> = { '✔': 'connected', '!': 'auth', '✘': 'failed', '✗': 'failed', '-': 'off' };

/** One line of `claude mcp list` ("claude.ai Notion: https://… - ! Needs authentication"), or null. */
export function parseConnectorLine(line: string): Connector | null {
  const match = /^(.+?): .*? - (✔|!|✘|✗|-) /.exec(line.trim());
  if (!match) return null;
  const label = match[1]!;
  const status = STATUS[match[2]!] ?? 'failed';
  if (label.startsWith('claude.ai ')) return { name: label.slice('claude.ai '.length), source: 'claude.ai', status };
  const plugin = /^plugin:([^:]+):(.+)$/.exec(label);
  if (plugin) return { name: plugin[2]!, source: plugin[1]!, status };
  return { name: label, source: 'local', status };
}

/** Name and description from a SKILL.md's front matter. */
export function skillFrontMatter(text: string): { name?: string; description?: string } {
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
  const field = (key: string) => new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block)?.[1]?.trim().replace(/^["']|["']$/g, '');
  return { name: field('name'), description: field('description') };
}
