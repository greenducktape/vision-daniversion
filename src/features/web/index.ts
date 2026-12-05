import { createElement } from 'react';
import { CalendarClock, MessagesSquare, Music } from 'lucide-react';
import type { Feature } from '../../renderer/core/feature';
import { CODA_BOARD_URL, FACEBOOK_SOUND_URL, METRICOOL_PLANNER_URL } from '../../shared/webPages';
import { WebPage } from './renderer/WebPage';
import { SongsPanel } from './renderer/SongsPanel';

function CodaPage() {
  return createElement(WebPage, { viewId: 'coda', title: 'Coda', home: CODA_BOARD_URL });
}

function MetricoolPage() {
  return createElement(WebPage, { viewId: 'metricool', title: 'Metricool', home: METRICOOL_PLANNER_URL });
}

function SoundPage() {
  return createElement('div', { className: 'sound-page' }, createElement(WebPage, { viewId: 'sound', title: 'Sound', home: FACEBOOK_SOUND_URL }), createElement(SongsPanel));
}

/** The BWTV board in Coda and Metricool's planner, inside VISION (Dani, 2026-11-28). */
export const webFeature: Feature = {
  id: 'web',
  name: 'Web apps',
  sidebarViews: [
    { id: 'coda', title: 'Coda Board', icon: createElement(MessagesSquare, { size: 16, strokeWidth: 1.5 }), main: CodaPage, ownTopBar: true, keepAlive: true },
    { id: 'metricool', title: 'Metricool', icon: createElement(CalendarClock, { size: 16, strokeWidth: 1.5 }), main: MetricoolPage, ownTopBar: true, keepAlive: true },
    { id: 'sound', title: 'Sound', icon: createElement(Music, { size: 16, strokeWidth: 1.5 }), main: SoundPage, ownTopBar: true, keepAlive: true },
  ],
};
