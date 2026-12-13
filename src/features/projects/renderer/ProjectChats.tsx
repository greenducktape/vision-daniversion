import { useEffect, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import type { PastConversation } from '../../../shared/claudeChat';
import { projectBrief, type Project } from '../../../shared/projects';
import { openLinkedClaudeChat } from '../../../renderer/core/claudeChat';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { chatTitle } from '../../chats/renderer/chatTitles';
import { displayTitle } from './projectsStore';

const SHOWN = 5;

/**
 * The post's chats: every chat that ran in its folder (Dani, 2026-12-05, after Workbench: nothing
 * to remember, a chat started anywhere in the folder counts), plus older ones started from here.
 */
export async function postChats(project: Project): Promise<PastConversation[]> {
  const [inFolder, recent] = await Promise.all([
    project.folder ? window.vision.chat.inFolder(project.folder) : Promise.resolve([]),
    project.chats.length > 0 ? window.vision.chat.recent() : Promise.resolve([]),
  ]);
  const byId = new Map(inFolder.map((chat) => [chat.sessionId, chat]));
  for (const saved of project.chats) {
    if (byId.has(saved.sessionId)) continue;
    const known = recent.find((chat) => chat.sessionId === saved.sessionId);
    byId.set(saved.sessionId, known ?? { sessionId: saved.sessionId, title: 'Chat', updatedAt: saved.startedAt ?? 0 });
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

function rememberChat(project: Project) {
  return (sessionId: string) => void window.vision.projects.addChat(project.id, sessionId);
}

export function openPostChat(project: Project, chat: PastConversation): void {
  openLinkedClaudeChat({ key: `chat-${chat.sessionId}`, title: chatTitle(chat), sessionId: chat.sessionId, onSessionId: rememberChat(project) });
}

/** A new chat in the post's folder with its brief typed in. `key` keeps one draft chat per post when given. */
export async function startPostChat(project: Project, key = `project-${project.id}-${Date.now().toString(36)}`): Promise<void> {
  // The project's folder is made first, so Claude knows where the raw files go.
  const withFolder = (await window.vision.projects.folder(project.id)).find((item) => item.id === project.id) ?? project;
  openLinkedClaudeChat({ key, title: displayTitle(project.title), prefill: `${projectBrief(withFolder)}\n\n`, folder: withFolder.folder, onSessionId: rememberChat(project) });
}

/**
 * Clicking a post (Dani, 2026-12-13, like Workbench's deals): its newest chat opens in the middle;
 * a post still being worked on without one gets a fresh chat with its brief.
 */
export async function openLatestPostChat(project: Project): Promise<void> {
  const [newest] = await postChats(project);
  if (newest) openPostChat(project, newest);
  else if (project.status !== 'Posted' && project.status !== 'Canceled') await startPostChat(project, `project-${project.id}-draft`);
}

function usePostChats(project: Project): PastConversation[] {
  const [chats, setChats] = useState<PastConversation[]>([]);
  const remembered = project.chats.map((chat) => chat.sessionId).join(',');
  useEffect(() => {
    let live = true;
    const load = async () => {
      const found = await postChats(project);
      if (live) setChats(found);
    };
    void load().catch(() => undefined);
    return () => {
      live = false;
    };
    // `remembered` stands for project.chats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.folder, remembered]);
  return chats;
}

/** Every Claude chat about this post: continue one, or start a new one with the post's brief typed in. */
export function ProjectChats({ project }: { project: Project }) {
  const chats = usePostChats(project);
  const [all, setAll] = useState(false);
  const open = (chat: PastConversation) => openPostChat(project, chat);
  const start = () => startPostChat(project);
  const shown = all ? chats : chats.slice(0, SHOWN);

  return (
    <div className="proj-chats">
      <div className="proj-section-head">
        <ClaudeLogo size={14} />
        <span className="section-label">Claude chats</span>
        {chats.length > 0 && <span className="caption">{chats.length}</span>}
        <span className="flex-1" />
        <button className="pill-button" onClick={() => void start()} title="New chat with the post's details typed in">
          <MessageSquarePlus size={14} strokeWidth={1.5} /> New chat
        </button>
      </div>
      {chats.length === 0 && <p className="caption">No chats yet. A new chat starts with the post's Coda row, Drive links, caption and notes, and works in its folder.</p>}
      {shown.map((chat) => (
        <button key={chat.sessionId} className="proj-chat-row" onClick={() => open(chat)} title={chat.prompt}>
          <span className="truncate">{chatTitle(chat)}</span>
          <span className="caption">{chat.updatedAt ? timeAgo(chat.updatedAt) : ''}</span>
        </button>
      ))}
      {!all && chats.length > SHOWN && (
        <button className="pf-back" onClick={() => setAll(true)}>+ {chats.length - SHOWN} older</button>
      )}
    </div>
  );
}
