import { getDockApi, openOwnGroupPanel, focusPanel } from './dockActions';
import { showPanes } from './activeView';

/** Claude's tab type (src/features/claude-terminal); kept here so other features can open a chat without importing it. */
const CLAUDE_TAB = 'claude-terminal';

/**
 * Opens a feature's own Claude chat (a project's): continues `sessionId` when it has one, or
 * starts one with `prefill` typed in the box. `onSessionId` hears the new chat's id once Claude
 * has started it, so the feature can remember the conversation.
 */
export function openLinkedClaudeChat(options: { key: string; title: string; sessionId?: string; prefill?: string; folder?: string; onSessionId: (id: string) => void }): void {
  showPanes();
  const api = getDockApi();
  const open = api?.panels.find((panel) => panel.view.contentComponent === CLAUDE_TAB && (panel.params as { sessionId?: string } | undefined)?.sessionId === options.sessionId && options.sessionId);
  if (open) return focusPanel(open.id);
  const id = `claude:${options.key}`;
  const existing = api?.getPanel(id);
  if (existing) {
    // The chat may have started after VISION restarted (no listener then): remember it now.
    const started = (existing.params as { sessionId?: unknown } | undefined)?.sessionId;
    if (typeof started === 'string' && started !== options.sessionId) options.onSessionId(started);
    return focusPanel(id);
  }
  openOwnGroupPanel(CLAUDE_TAB, id, options.title, options.sessionId ? { sessionId: options.sessionId } : { prefill: options.prefill ?? '', ...(options.folder ? { folder: options.folder } : {}) });
  const panel = getDockApi()?.getPanel(id);
  if (!panel || options.sessionId) return;
  const listener = panel.api.onDidParametersChange((params) => {
    const sessionId = (params as { sessionId?: unknown }).sessionId;
    if (typeof sessionId === 'string') {
      options.onSessionId(sessionId);
      listener.dispose();
    }
  });
}
