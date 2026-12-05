import { createElement } from 'react';
import type { SearchProvider } from '../../../renderer/core/feature';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { baseName } from '../../../renderer/core/workspaceStore';
import { openPastChat } from './ChatsPage';
import { chatTitle, matchesChat } from './chatTitles';

/** ⌘K over every recent chat, in any folder: title, folder and the last thing Dani asked. */
export const allChatsSearch: SearchProvider = {
  id: 'all-chats',
  title: 'Chats',
  search: async (query) => {
    const recent = await window.vision.chat.recent();
    const now = Date.now();
    return recent
      .filter((chat) => matchesChat(chat, query))
      .map((chat) => ({
        id: `chat:${chat.sessionId}`,
        title: chatTitle(chat),
        detail: [chat.folder ? baseName(chat.folder) : '', timeAgo(chat.updatedAt, now)].filter(Boolean).join(' · '),
        kind: 'Chat',
        icon: createElement(ClaudeLogo, { size: 15 }),
        run: () => openPastChat(chat),
      }));
  },
};
