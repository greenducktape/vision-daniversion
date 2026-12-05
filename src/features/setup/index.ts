import { createElement } from 'react';
import { Plug } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { SetupPage } from './renderer/SetupPage';

/** What Claude can reach from VISION: connectors, skills, scheduled tasks (Dani, 2026-12-05, after Workbench). */
export const setupFeature: Feature = {
  id: 'setup',
  name: 'Claude-Setup',
  sidebarViews: [{ id: 'setup', title: 'Claude-Setup', icon: createElement(Plug, { size: 16, strokeWidth: 1.5 }), main: SetupPage }],
};
