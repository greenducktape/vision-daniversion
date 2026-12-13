import { createElement } from 'react';
import { MessagesSquare } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { ChatsPage } from './renderer/ChatsPage';
import { allChatsSearch } from './renderer/chatsSearch';

function ChatsHeader() {
  return createElement('span', { className: 'title truncate' }, 'Chats');
}

/** Every Claude chat in one place: start a free one, or pick up a recent one wherever it ran (Dani, 2026-12-05). */
export const chatsFeature: Feature = {
  id: 'chats',
  name: 'Chats',
  sidebarViews: [{ id: 'chats', title: 'Chats', icon: createElement(MessagesSquare, { size: 16, strokeWidth: 1.5 }), component: ChatsPage, header: ChatsHeader }],
  searchProviders: [allChatsSearch],
};
