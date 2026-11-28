import { create } from 'zustand';
import { useActiveViewStore } from './activeView';

/**
 * Asks a web page view (Coda, Metricool) to show a link, e.g. a project's Coda row. Lives in core
 * so the Projects feature can open a row without importing the web feature.
 */
export const useWebNav = create<{ requests: Record<string, { url: string; at: number } | undefined> }>(() => ({ requests: {} }));

export function openInWebView(viewId: string, url: string): void {
  useWebNav.setState((state) => ({ requests: { ...state.requests, [viewId]: { url, at: Date.now() } } }));
  useActiveViewStore.getState().select(viewId);
}
