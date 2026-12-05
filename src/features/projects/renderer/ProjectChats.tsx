import { useEffect, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { projectBrief, type Project } from '../../../shared/projects';
import { openLinkedClaudeChat } from '../../../renderer/core/claudeChat';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { timeAgo } from '../../../renderer/core/timeAgo';

/** Names of saved chats, as Claude Code titled them. */
function useChatTitles(): Map<string, string> {
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    void window.vision.chat.recent().then((list) => setTitles(new Map(list.map((chat) => [chat.sessionId, chat.title]))), () => undefined);
  }, []);
  return titles;
}

/** Every Claude chat about this post: continue one, or start a new one with the post's brief typed in. */
export function ProjectChats({ project }: { project: Project }) {
  const titles = useChatTitles();
  const remember = (sessionId: string) => void window.vision.projects.addChat(project.id, sessionId);
  const open = (sessionId: string) => openLinkedClaudeChat({ key: `chat-${sessionId}`, title: titles.get(sessionId) ?? project.title, sessionId, onSessionId: remember });
  // The project's folder is made first, so Claude knows where the raw files go.
  const start = async () => {
    const withFolder = (await window.vision.projects.folder(project.id)).find((item) => item.id === project.id) ?? project;
    openLinkedClaudeChat({ key: `project-${project.id}-${Date.now().toString(36)}`, title: project.title, prefill: `${projectBrief(withFolder)}\n\n`, folder: withFolder.folder, onSessionId: remember });
  };
  const chats = [...project.chats].reverse();

  return (
    <div className="proj-chats">
      <div className="proj-section-head">
        <ClaudeLogo size={14} />
        <span className="section-label">Claude chats</span>
        <span className="flex-1" />
        <button className="pill-button" onClick={() => void start()} title="New chat with the post's details typed in">
          <MessageSquarePlus size={14} strokeWidth={1.5} /> New chat
        </button>
      </div>
      {chats.length === 0 && <p className="caption">No chats yet. A new chat starts with the post's Coda row, Drive links, caption and notes.</p>}
      {chats.map((chat, index) => (
        <button key={chat.sessionId} className="proj-chat-row" onClick={() => open(chat.sessionId)}>
          <span className="truncate">{titles.get(chat.sessionId) ?? (index === 0 ? 'Latest chat' : 'Chat')}</span>
          <span className="caption">{chat.startedAt ? timeAgo(chat.startedAt) : ''}</span>
        </button>
      ))}
    </div>
  );
}
