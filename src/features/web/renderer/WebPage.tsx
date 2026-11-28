import { useEffect, useRef, useState, type Ref } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Home, RotateCw } from 'lucide-react';
import { WEB_PARTITION } from '../../../shared/webPages';
import { useWebNav } from '../../../renderer/core/webNav';
import './web.css';

/** The parts of Electron's <webview> element used here (renderer code can't import 'electron'). */
interface WebviewTag {
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
  reload(): void;
  loadURL(url: string): Promise<void>;
  addEventListener(type: string, listener: (event: Event & { url: string }) => void): void;
  removeEventListener(type: string, listener: (event: Event & { url: string }) => void): void;
}

interface Props {
  viewId: string;
  title: string;
  home: string;
}

/**
 * A web app (Coda, Metricool) inside VISION, signed in once and kept signed in (`persist:web`).
 * Stays mounted while other views show (`keepAlive`), so it is where it was left.
 */
export function WebPage({ viewId, title, home }: Props) {
  const ref = useRef<WebviewTag>(null);
  const [url, setUrl] = useState(home);
  const [loading, setLoading] = useState(true);
  const request = useWebNav((state) => state.requests[viewId]);

  useEffect(() => {
    const view = ref.current;
    if (!view) return;
    const onNavigate = (event: { url: string }) => setUrl(event.url);
    const onStart = () => setLoading(true);
    const onStop = () => setLoading(false);
    view.addEventListener('did-navigate', onNavigate);
    view.addEventListener('did-navigate-in-page', onNavigate);
    view.addEventListener('did-start-loading', onStart);
    view.addEventListener('did-stop-loading', onStop);
    return () => {
      view.removeEventListener('did-navigate', onNavigate);
      view.removeEventListener('did-navigate-in-page', onNavigate);
      view.removeEventListener('did-start-loading', onStart);
      view.removeEventListener('did-stop-loading', onStop);
    };
  }, []);

  useEffect(() => {
    if (request && ref.current) void ref.current.loadURL(request.url).catch(() => undefined);
  }, [request]);

  const act = (run: (view: WebviewTag) => void) => () => {
    if (ref.current) run(ref.current);
  };

  return (
    <div className="web-page">
      <div className="web-bar drag-region">
        <div className="web-bar-buttons no-drag">
          <button className="icon-button" title="Back" aria-label="Back" onClick={act((view) => view.canGoBack() && view.goBack())}>
            <ArrowLeft size={15} strokeWidth={1.5} />
          </button>
          <button className="icon-button" title="Forward" aria-label="Forward" onClick={act((view) => view.canGoForward() && view.goForward())}>
            <ArrowRight size={15} strokeWidth={1.5} />
          </button>
          <button className="icon-button" title="Reload" aria-label="Reload" onClick={act((view) => view.reload())}>
            <RotateCw size={14} strokeWidth={1.5} className={loading ? 'web-spin' : undefined} />
          </button>
          <button className="icon-button" title={`${title} start page`} aria-label="Start page" onClick={act((view) => void view.loadURL(home).catch(() => undefined))}>
            <Home size={14} strokeWidth={1.5} />
          </button>
        </div>
        <span className="web-url caption truncate" title={url}>{url.replace(/^https:\/\//, '')}</span>
        <button className="icon-button no-drag" title="Open in browser" aria-label="Open in browser" onClick={() => window.open(url, '_blank')}>
          <ExternalLink size={14} strokeWidth={1.5} />
        </button>
      </div>
      <webview ref={ref as unknown as Ref<HTMLWebViewElement>} className="web-frame" src={home} partition={WEB_PARTITION} allowpopups={'true' as unknown as boolean} />
    </div>
  );
}
