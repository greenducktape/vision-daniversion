import { registerAgents } from '../features/agents/main/registerAgents';
import { registerClaudeChat } from '../features/claude-terminal/main/chatProcess';
import { registerClaudeTerminal } from '../features/claude-terminal/main/ptyHandlers';
import { registerTranscripts } from './claude/transcripts';
import { registerEmbedFrames } from '../features/board/main/embedFrames';
import { registerCalendar } from '../features/calendar/main/calendarStore';
import { registerPlan } from '../features/calendar/main/planStore';
import { registerContent } from '../features/content/main/contentStore';
import { registerFocus } from '../features/focus/main/focusStore';
import { registerInbox } from '../features/inbox/main/inboxStore';
import { registerProjects } from '../features/projects/main/projectStore';
import { registerApps } from '../features/apps/main/appsStore';
import { registerComments } from '../features/projects/main/commentsStore';
import { registerThumbnails } from '../features/projects/main/thumbnails';
import { registerSetup } from '../features/setup/main/setupStore';
import { registerWebViews } from '../features/web/main/webViews';
import { registerTodos } from '../features/todo/main/todoStore';
import { registerDatabases } from '../features/notion/main/databaseStore';
import { registerPages } from '../features/notion/main/pageStore';

/**
 * Main-process parts of features. Adding a feature with a main side = one line here.
 * (Renderer parts are listed in src/features/registry.ts.)
 */
export const mainFeatures: Array<() => void> = [registerClaudeTerminal, registerClaudeChat, registerTranscripts, registerAgents, registerInbox, registerTodos, registerProjects, registerComments, registerApps, registerThumbnails, registerDatabases, registerPages, registerCalendar, registerPlan, registerFocus, registerContent, registerEmbedFrames, registerWebViews, registerSetup];
