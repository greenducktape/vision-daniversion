import type { Feature } from '../renderer/core/feature';
import { boardFeature } from './board';
import { claudeTerminalFeature } from './claude-terminal';
import { editorFeature } from './editor';
import { explorerFeature } from './explorer';
import { calendarFeature } from './calendar';
import { focusFeature } from './focus';
import { settingsFeature } from './settings';
import { todoFeature } from './todo';
import { notionFeature } from './notion';
import { projectsFeature } from './projects';
import { appsFeature } from './apps';
import { webFeature } from './web';
import { chatsFeature } from './chats';
import { todayFeature } from './today';
import { setupFeature } from './setup';

/**
 * Renderer parts of every feature. Adding a feature = a new folder in src/features/
 * and one line here (plus src/main/registry.ts if it has a main-process part).
 * Order matters: the menu and the Workspace tabs (Files, Claude, Calendar) follow this order (Workspace first, Dan's order 2026-11-19), and the first file handler
 * that matches a file wins, so the editor (matches everything) stays last.
 */
// Dani's menu (2026-11-28): his posts first, then Coda and Metricool, his Apps (development), then the workspace tools. Dashboard, Content, Agents and Inbox are off the menu (their folders stay, so they can come back).
export const features: Feature[] = [todayFeature, projectsFeature, chatsFeature, webFeature, appsFeature, explorerFeature, todoFeature, boardFeature, notionFeature, claudeTerminalFeature, calendarFeature, focusFeature, setupFeature, settingsFeature, editorFeature];
