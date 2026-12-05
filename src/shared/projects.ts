/**
 * Projects (Dani, 2026-11-28): one social post from first draft to published. A project ties
 * together everything that used to be spread over tabs: its Coda row (status, caption, client
 * comments), its Drive files, its Claude chat, and its Metricool post once it is scheduled.
 * Pure and unit tested; saved by `src/features/projects/main/projectStore.ts`.
 */

import type { PostFile } from './postFiles';
import { codaRowLink } from './projectPlaces';

export const PROJECT_KINDS = ['carousel', 'post', 'video'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

/** The Coda board's status options, spelled exactly as in Coda ("Posts Prüfen" table). */
export const PROJECT_STATUSES = ['Idee', 'In Arbeit', 'Prüfen', 'Korrektur', 'Freigegeben', 'Posted', 'Canceled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** Statuses that count as "being worked on": shown first and in the menu. */
export const ACTIVE_STATUSES: readonly ProjectStatus[] = ['In Arbeit', 'Korrektur', 'Prüfen', 'Freigegeben'];

export interface Project {
  id: string;
  title: string;
  kind: ProjectKind;
  status: ProjectStatus;
  /** The row in Coda; set when the project came from (or was linked to) the board. */
  codaRowId?: string;
  /** Opens the row in Coda, where the client's comments are. */
  codaLink?: string;
  /** Google Drive links of the media (video, slides, folder). */
  driveLinks: string[];
  caption: string;
  /** Every Claude conversation about this post, oldest first; the last one is continued by default. */
  chats: ProjectChat[];
  /** The post in Metricool's planner once it is scheduled. */
  metricoolLink?: string;
  /** Planned publishing day, YYYY-MM-DD. */
  plannedFor?: string;
  /** Its folder in ~/Projekte for the raw videos and photos, made on first use (VISION sets it, not edits). */
  folder?: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectChat {
  sessionId: string;
  startedAt: number;
}

export type ProjectChange = Partial<Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'chats' | 'folder'>>;

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The project's chats, from the list and the older single `chatSessionId` (before 2026-11-28 evening). */
function normalizeChats(value: Record<string, unknown>): ProjectChat[] {
  const list = Array.isArray(value.chats) ? (value.chats as Array<Record<string, unknown>>) : [];
  const chats = list
    .filter((chat) => typeof chat?.sessionId === 'string' && SESSION_ID.test(chat.sessionId))
    .map((chat) => ({ sessionId: chat.sessionId as string, startedAt: typeof chat.startedAt === 'number' ? chat.startedAt : 0 }));
  if (typeof value.chatSessionId === 'string' && SESSION_ID.test(value.chatSessionId) && !chats.some((chat) => chat.sessionId === value.chatSessionId)) {
    chats.unshift({ sessionId: value.chatSessionId, startedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0 });
  }
  return chats.slice(-50);
}

/** Adds a chat to the project (once). */
export function addChat(projects: Project[], id: string, sessionId: string, now: number): Project[] {
  if (!SESSION_ID.test(sessionId)) return projects;
  return projects.map((project) =>
    project.id === id && !project.chats.some((chat) => chat.sessionId === sessionId) ? { ...project, chats: [...project.chats, { sessionId, startedAt: now }].slice(-50), updatedAt: now } : project,
  );
}

/** One row read from the Coda board. */
export interface CodaRow {
  rowId: string;
  title: string;
  status: string;
  link: string;
  caption: string;
  browserLink: string;
}

export const MAX_PROJECTS = 1000;
/** How long a change made in VISION wins over what the Coda board still says. */
export const FRESH_EDIT_MS = 2 * 60_000;
const MAX_TEXT = 20_000;

export function isProjectKind(value: unknown): value is ProjectKind {
  return typeof value === 'string' && (PROJECT_KINDS as readonly string[]).includes(value);
}

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

function text(value: unknown, max = MAX_TEXT): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function optionalText(value: unknown, max = 2000): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : undefined;
}

/** Only web links; anything else (javascript:, file:) is dropped. */
export function isWebLink(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Pulls every web link out of a cell or a pasted block of text. */
export function extractLinks(value: string): string[] {
  const found = value.match(/https?:\/\/[^\s,;"'<>)\]]+/g) ?? [];
  return [...new Set(found.filter(isWebLink))];
}

/** Guesses the kind from the title and the file links ("Reel", ".mp4", "Carousel", "Slides"). */
export function guessKind(title: string, links: string[] = []): ProjectKind {
  const haystack = `${title} ${links.join(' ')}`.toLowerCase();
  if (/\b(reel|video|clip|interview|recap|aftermovie)\b|\.(mp4|mov)\b/.test(haystack)) return 'video';
  if (/\b(carou?ss?el|karussell|slides?|podium|top ?5|ergebnis)\b|\.pdf\b/.test(haystack)) return 'carousel';
  return 'post';
}

export function normalizeProject(raw: unknown): Project | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || value.id === '') return null;
  const driveLinks = Array.isArray(value.driveLinks) ? value.driveLinks.filter(isWebLink).slice(0, 50) : [];
  return {
    id: value.id,
    title: text(value.title, 300) || 'Untitled',
    kind: isProjectKind(value.kind) ? value.kind : 'post',
    status: isProjectStatus(value.status) ? value.status : 'In Arbeit',
    codaRowId: optionalText(value.codaRowId, 200),
    codaLink: isWebLink(value.codaLink) ? value.codaLink : undefined,
    driveLinks,
    caption: text(value.caption),
    chats: normalizeChats(value),
    metricoolLink: isWebLink(value.metricoolLink) ? value.metricoolLink : undefined,
    plannedFor: typeof value.plannedFor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.plannedFor) ? value.plannedFor : undefined,
    folder: typeof value.folder === 'string' && value.folder.startsWith('/') ? value.folder.slice(0, 1000) : undefined,
    notes: text(value.notes),
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : 0,
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
  };
}

export function normalizeProjects(raw: unknown): Project[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeProject).filter((project): project is Project => project !== null).slice(0, MAX_PROJECTS);
}

/** Keeps only valid fields of a change; `null` when nothing valid is left. */
export function cleanChange(raw: unknown): ProjectChange | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const merged = normalizeProject({ id: 'x', ...(raw as object) });
  if (!merged) return null;
  const change: ProjectChange = {};
  for (const key of Object.keys(raw) as Array<keyof ProjectChange>) {
    if (key in merged && !['chats', 'id', 'folder'].includes(key as string)) (change as Record<string, unknown>)[key] = merged[key];
  }
  return Object.keys(change).length > 0 ? change : null;
}

export function applyChange(projects: Project[], id: string, change: ProjectChange, now: number): Project[] {
  return projects.map((project) => (project.id === id ? { ...project, ...change, id, updatedAt: now } : project));
}

/**
 * Brings the Coda board into the projects: rows already linked are updated (title, status,
 * caption, Drive link, Coda link, the things Coda owns); new rows become projects. Things only
 * VISION knows (kind, chat, Metricool link, notes) are kept. Rows without a title are skipped.
 */
export function mergeCodaRows(projects: Project[], rows: CodaRow[], now: number, newId: () => string): Project[] {
  const byRow = new Map(projects.filter((project) => project.codaRowId).map((project) => [project.codaRowId, project]));
  const next = [...projects];
  for (const row of rows) {
    const title = row.title.trim();
    if (!title) continue;
    const links = extractLinks(row.link);
    const status = isProjectStatus(row.status) ? row.status : undefined;
    const existing = byRow.get(row.rowId);
    if (existing) {
      // Coda applies VISION's writes a few seconds late: a change made here just now wins over the board.
      const fresh = now - existing.updatedAt < FRESH_EDIT_MS;
      const updated: Project = {
        ...existing,
        title,
        status: fresh ? existing.status : (status ?? existing.status),
        caption: fresh ? existing.caption : row.caption || existing.caption,
        codaLink: isWebLink(row.browserLink) ? row.browserLink : existing.codaLink,
        driveLinks: [...new Set([...links, ...existing.driveLinks])],
      };
      const changed = JSON.stringify(updated) !== JSON.stringify(existing);
      next[next.indexOf(existing)] = changed ? { ...updated, updatedAt: now } : existing;
      continue;
    }
    next.push({
      id: newId(),
      title,
      kind: guessKind(title, links),
      status: status ?? 'In Arbeit',
      codaRowId: row.rowId,
      codaLink: isWebLink(row.browserLink) ? row.browserLink : undefined,
      driveLinks: links,
      caption: row.caption,
      chats: [],
      notes: '',
      createdAt: now,
      updatedAt: now,
    });
  }
  return next.slice(-MAX_PROJECTS);
}

/** The order on the Projects page: active work first (corrections on top), then newest. */
export function sortProjects(projects: Project[]): Project[] {
  const rank = (project: Project) => {
    const index = ['Korrektur', 'In Arbeit', 'Prüfen', 'Freigegeben', 'Idee', 'Posted', 'Canceled'].indexOf(project.status);
    return index === -1 ? 99 : index;
  };
  return [...projects].sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
}

/** The text handed to Claude when a project's chat starts, so it knows which post this is. */
export function projectBrief(project: Project): string {
  const lines = [
    `Projekt: ${project.title} (${project.kind}, Status ${project.status})`,
    project.codaRowId ? `Coda-Zeile: ${codaRowLink(project.codaRowId)}` : project.codaLink ? `Coda-Zeile: ${project.codaLink}` : '',
    project.folder ? `Projektordner (du arbeitest hier): ${project.folder}\n  Rohmaterial/ = Rohvideos, Fotos, Audio · Arbeit/ = deine Zwischendateien · Export/ = fertige Videos und PDFs` : '',
    project.codaRowId ? `Coda Row-ID: ${project.codaRowId} (Doc adITb5Jd06, Tabelle grid-Wp6zkn2zbe)` : '',
    ...project.driveLinks.map((link) => `Drive: ${link}`),
    project.metricoolLink ? `Metricool: ${project.metricoolLink}` : '',
    project.caption ? `\nCaption:\n${project.caption}` : '',
    project.notes ? `\nNotizen:\n${project.notes}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

/** Whether the Coda board is connected and how the last sync went. */
export interface ProjectsSync {
  connected: boolean;
  lastSync: number | null;
  error: string | null;
}

/** `window.vision.projects`: every call returns the whole list after the change. */
export interface ProjectsApi {
  list(): Promise<Project[]>;
  add(title: string, kind?: ProjectKind): Promise<Project[]>;
  update(id: string, change: ProjectChange): Promise<Project[]>;
  remove(id: string): Promise<Project[]>;
  onChange(callback: (projects: Project[]) => void): () => void;
  syncState(): Promise<ProjectsSync>;
  /** Reads the Coda board into the projects. */
  sync(): Promise<ProjectsSync>;
  /** Checks and saves the Coda API token (encrypted); `null` disconnects. */
  setToken(token: string | null): Promise<ProjectsSync>;
  /** Google Drive for desktop's folders on this Mac (My Drive, Shared drives). */
  driveFolders(): Promise<string[]>;
  /** Makes the project's folder in ~/Projekte, once, and returns the projects. */
  folder(id: string): Promise<Project[]>;
  /** Shows the project's folder in macOS Finder. */
  revealFolder(id: string): void;
  /** Puts a post made in VISION on the Coda board with its caption, and links them. */
  addToCoda(id: string): Promise<Project[]>;
  /** Every file in the post's folder (four levels deep, at most 1500). */
  files(id: string): Promise<PostFile[]>;
  /** Remembers a Claude chat started for the project. */
  addChat(id: string, sessionId: string): Promise<Project[]>;
  /** A preview image (data URL) of a Drive file shared by link, or null. */
  thumbnail(link: string): Promise<string | null>;
}

/** The file id in a Drive link (".../file/d/<id>/view", "open?id=<id>"); null for folders and other sites. */
export function driveFileId(link: string): string | null {
  try {
    const url = new URL(link);
    if (!/(^|\.)google\.com$/.test(url.hostname) || url.pathname.includes('/folders/')) return null;
    const id = url.pathname.match(/\/d\/([\w-]{10,})/)?.[1] ?? url.searchParams.get('id');
    return id && /^[\w-]{10,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
