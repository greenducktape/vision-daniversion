import { useEffect, useState } from 'react';
import { MessageSquarePlus, MessagesSquare, Pencil, RefreshCw, Search } from 'lucide-react';
import { FREE_CHATS_FOLDER, type PastConversation } from '../../../shared/claudeChat';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { openLinkedClaudeChat } from '../../../renderer/core/claudeChat';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { baseName } from '../../../renderer/core/workspaceStore';
import { chatGroups, chatTitle, matchesChat, renameChat } from './chatTitles';
import './chats.css';

const ignore = () => undefined;

/** A chat about nothing in particular: Claude works in ~/Projekte/Chats, so its files land there. */
export function startFreeChat(): void {
  openLinkedClaudeChat({ key: `free-${Date.now().toString(36)}`, title: 'Chat', folder: FREE_CHATS_FOLDER, onSessionId: ignore });
}

export function openPastChat(chat: PastConversation): void {
  openLinkedClaudeChat({ key: `chat-${chat.sessionId}`, title: chatTitle(chat), sessionId: chat.sessionId, onSessionId: ignore });
}

function ChatRow({ chat, onRenamed }: { chat: PastConversation; onRenamed: () => void }) {
  const [editing, setEditing] = useState(false);
  const title = chatTitle(chat);
  if (editing) {
    const done = (value: string | null) => {
      if (value !== null) renameChat(chat.sessionId, value);
      setEditing(false);
      onRenamed();
    };
    return (
      <li className="chats-row chats-editing">
        <ClaudeLogo size={15} dim />
        <input
          className="chats-rename"
          defaultValue={title}
          aria-label="Chat name"
          autoFocus
          onBlur={(event) => done(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') done(event.currentTarget.value);
            if (event.key === 'Escape') done(null);
          }}
        />
      </li>
    );
  }
  return (
    <li className="chats-item">
      <button className="chats-row" onClick={() => openPastChat(chat)} title={[chat.folder, chat.prompt].filter(Boolean).join('\n\n')}>
        <ClaudeLogo size={15} dim />
        <span className="chats-row-title truncate">{title}</span>
        {chat.folder && <span className="chats-folder truncate">{baseName(chat.folder)}</span>}
        <span className="caption chats-time">{timeAgo(chat.updatedAt)}</span>
      </button>
      <button className="icon-button chats-edit" title="Umbenennen" aria-label={`Rename ${title}`} onClick={() => setEditing(true)}>
        <Pencil size={13} strokeWidth={1.5} />
      </button>
    </li>
  );
}

/** Free chats and every recent chat from every folder, by day (Dani, 2026-12-05, after Workbench). */
export function ChatsPage() {
  const [chats, setChats] = useState<PastConversation[] | null>(null);
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState('');
  const [, setVersion] = useState(0);
  const load = () => void window.vision.chat.recent().then(setChats, () => setChats([]));
  useEffect(load, []);
  const shown = (chats ?? []).filter((chat) => !query.trim() || matchesChat(chat, query));
  const groups = chatGroups(shown, now);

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
          <input value={query} placeholder={chats ? `${chats.length} Chats durchsuchen` : 'Search chats'} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {chats === null && <div className="spinner mx-auto mt-6" aria-label="Loading chats" />}
      {chats && shown.length === 0 && <p className="caption">{chats.length === 0 ? 'No chats yet. Start one with New chat.' : 'No chat matches.'}</p>}
      <div aria-label="Recent chats" role="list" className="chats-groups">
        {groups.map((group) => (
          <section key={group.label} role="listitem" aria-label={group.label}>
            <h2 className="section-label chats-group">{group.label} <span className="caption">{group.chats.length}</span></h2>
            <ul className="chats-list">
              {group.chats.map((chat) => <ChatRow key={chat.sessionId} chat={chat} onRenamed={() => setVersion((value) => value + 1)} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
