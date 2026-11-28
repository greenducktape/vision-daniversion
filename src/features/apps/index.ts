import { createElement } from 'react';
import { Code2 } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { AppsPage } from './renderer/AppsPage';
import { AppsMenu } from './renderer/AppsMenu';

/** Dani's apps: his GitHub repos and their clones on this Mac, one click from working on them with Claude (2026-11-28). */
export const appsFeature: Feature = {
  id: 'apps',
  name: 'Apps',
  sidebarViews: [{ id: 'apps', title: 'Apps', icon: createElement(Code2, { size: 16, strokeWidth: 1.5 }), main: AppsPage, menuSection: AppsMenu }],
};
