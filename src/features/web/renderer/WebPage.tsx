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

/** "coda.io/x" → "https://coda.io/x"; only web links are opened. */
export function toWebUrl(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * The page's address, editable like a browser's: paste a sign-in link from an email (Coda's
 * email login, Dani 2026-11-28, after Google refused its sign-in inside VISION) and press Enter.
 */
function AddressBar({ url, onGo }: { url: string; onGo: (url: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      className="web-url no-drag"
      aria-label="Address"
      spellCheck={false}
      value={typed ?? url.replace(/^https:\/\//, '')}
      onFocus={(event) => {
        setTyped(url);
        requestAnimationFrame(() => event.target.select());
      }}
      onBlur={() => setTyped(null)}
      onChange={(event) => setTyped(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.currentTarget.blur();
        if (event.key !== 'Enter') return;
        const next = toWebUrl(event.currentTarget.value);
        if (next) onGo(next);
        event.currentTarget.blur();
      }}
    />
  );
}

/**
 * A web app (Coda, Metricool) inside VISION, signed in once and kept signed in (`persist:web`).
 * Stays mounted while other views show (`keepAlive`), so it is where it was left.
 */
export function WebPage({ viewId, title, home }: Props) {
  const ref = useRef<WebviewTag>(null);
  const request = useWebNav((state) => state.requests[viewId]);
  // Opened from a project for the first time: start right on the requested row, not the start page.
  const [startUrl] = useState(() => request?.url ?? home);
  const [url, setUrl] = useState(startUrl);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const handled = useRef<number | null>(request?.at ?? null);

  useEffect(() => {
    const view = ref.current;
    if (!view) return;
    const onNavigate = (event: { url: string }) => setUrl(event.url);
    const onStart = () => setLoading(true);
    const onStop = () => setLoading(false);
    // loadURL throws until the page's first dom-ready; links asked for before then wait for it.
    const onReady = () => setReady(true);
    view.addEventListener('dom-ready', onReady);
    view.addEventListener('did-navigate', onNavigate);
    view.addEventListener('did-navigate-in-page', onNavigate);
    view.addEventListener('did-start-loading', onStart);
    view.addEventListener('did-stop-loading', onStop);
    return () => {
      view.removeEventListener('dom-ready', onReady);
      view.removeEventListener('did-navigate', onNavigate);
      view.removeEventListener('did-navigate-in-page', onNavigate);
      view.removeEventListener('did-start-loading', onStart);
      view.removeEventListener('did-stop-loading', onStop);
    };
  }, []);

  useEffect(() => {
    if (!request || !ready || !ref.current || handled.current === request.at) return;
    handled.current = request.at;
    void ref.current.loadURL(request.url).catch(() => undefined);
  }, [request, ready]);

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
          <button className="icon-button" title={`${title} start page`} aria-label="Start page" onClick={act((view) => ready && void view.loadURL(home).catch(() => undefined))}>
            <Home size={14} strokeWidth={1.5} />
          </button>
        </div>
        <AddressBar url={url} onGo={(next) => ready && ref.current && void ref.current.loadURL(next).catch(() => undefined)} />
        <button className="icon-button no-drag" title="Open in browser" aria-label="Open in browser" onClick={() => window.open(url, '_blank')}>
          <ExternalLink size={14} strokeWidth={1.5} />
        </button>
      </div>
      <webview ref={ref as unknown as Ref<HTMLWebViewElement>} className="web-frame" src={startUrl} partition={WEB_PARTITION} allowpopups={'true' as unknown as boolean} />
    </div>
  );
}
