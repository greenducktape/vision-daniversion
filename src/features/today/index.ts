import { createElement } from 'react';
import { Sun } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { TodayPage } from './renderer/TodayPage';

/** Where VISION starts (Dani, 2026-12-05, after Workbench): what is due today and where work stopped. */
export const todayFeature: Feature = {
  id: 'today',
  name: 'Heute',
  sidebarViews: [{ id: 'today', title: 'Heute', icon: createElement(Sun, { size: 16, strokeWidth: 1.5 }), main: TodayPage }],
};
