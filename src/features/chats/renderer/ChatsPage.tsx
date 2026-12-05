import { useEffect, useState } from 'react';
import { MessageSquarePlus, MessagesSquare, RefreshCw, Search } from 'lucide-react';
import { FREE_CHATS_FOLDER, type PastConversation } from '../../../shared/claudeChat';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { openLinkedClaudeChat } from '../../../renderer/core/claudeChat';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { baseName } from '../../../renderer/core/workspaceStore';
import './chats.css';

const ignore = () => undefined;

/** A chat about nothing in particular: Claude works in ~/Projekte/Chats, so its files land there. */
export function startFreeChat(): void {
  openLinkedClaudeChat({ key: `free-${Date.now().toString(36)}`, title: 'Chat', folder: FREE_CHATS_FOLDER, onSessionId: ignore });
}

function openChat(chat: PastConversation): void {
  openLinkedClaudeChat({ key: `chat-${chat.sessionId}`, title: chat.title, sessionId: chat.sessionId, onSessionId: ignore });
}

/** Free chats and the latest chats from every folder: projects, apps, free ones. */
export function ChatsPage() {
  const [chats, setChats] = useState<PastConversation[] | null>(null);
  const [query, setQuery] = useState('');
  const load = () => void window.vision.chat.recent().then(setChats, () => setChats([]));
  useEffect(load, []);
  const needle = query.trim().toLowerCase();
  const shown = (chats ?? []).filter((chat) => !needle || `${chat.title} ${chat.folder ?? ''}`.toLowerCase().includes(needle));

  return (
    <div className="chats-page">
      <div className="chats-head">
        <MessagesSquare size={30} strokeWidth={1.5} className="chats-icon" aria-hidden />
        <div className="chats-title-row">
          <h1 className="page-title">Chats</h1>
          <span className="flex-1" />
          <button className="icon-button" title="Refresh" aria-label="Refresh" onClick={load}>
            <RefreshCw size={14} strokeWidth={1.5} />
          </button>
          <button className="apps-btn apps-btn-primary chats-new" onClick={startFreeChat} title="A chat that isn't about a project; its files go to ~/Projekte/Chats">
            <MessageSquarePlus size={14} strokeWidth={1.75} /> New chat
          </button>
        </div>
        <label className="projects-search">
          <Search size={14} strokeWidth={1.5} aria-hidden />
          <input value={query} placeholder="Search chats" onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {chats === null && <div className="spinner mx-auto mt-6" aria-label="Loading chats" />}
      {chats && shown.length === 0 && <p className="caption">{chats.length === 0 ? 'No chats yet. Start one with New chat.' : 'No chat matches.'}</p>}
      <ul className="chats-list" aria-label="Recent chats">
        {shown.map((chat) => (
          <li key={chat.sessionId}>
            <button className="chats-row" onClick={() => openChat(chat)} title={chat.folder}>
              <ClaudeLogo size={15} dim />
              <span className="chats-row-title truncate">{chat.title}</span>
              {chat.folder && <span className="chats-folder truncate">{baseName(chat.folder)}</span>}
              <span className="caption chats-time">{timeAgo(chat.updatedAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
