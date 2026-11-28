import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw } from 'lucide-react';
import { useProjectsSync } from './projectsStore';
import { timeAgo } from '../../../renderer/core/timeAgo';

/** Syncs the Coda board, or asks for an API token the first time. */
export function CodaConnect() {
  const { sync, busy, runSync } = useProjectsSync();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  if (!sync) return null;

  const save = () =>
    void runSync(() => window.vision.projects.setToken(token)).then((next) => {
      if (next.connected && !next.error) {
        setToken('');
        setOpen(false);
      }
    });

  if (sync.connected && !open) {
    return (
      <div className="proj-sync">
        {sync.error && <span className="proj-sync-error caption" role="alert" title={sync.error}>{sync.error}</span>}
        {!sync.error && sync.lastSync && <span className="caption">Synced {timeAgo(sync.lastSync)}</span>}
        <button className="pill-button" disabled={busy} onClick={() => void runSync(() => window.vision.projects.sync())} title="Bring in new posts and statuses from the Coda board">
          <RefreshCw size={14} strokeWidth={1.5} className={busy ? 'proj-spin' : undefined} /> Sync Coda
        </button>
        <button className="icon-button" title="Coda settings" aria-label="Coda settings" onClick={() => setOpen(true)}>⋯</button>
      </div>
    );
  }

  return (
    <>
      <button className="pill-button" onClick={() => setOpen(true)}>Connect Coda</button>
      {open &&
        createPortal(
          <div className="proj-dialog-backdrop" onClick={() => setOpen(false)}>
            <div className="proj-dialog" role="dialog" aria-label="Connect the Coda board" onClick={(event) => event.stopPropagation()}>
              <h2 className="title">Connect the Coda board</h2>
              <p className="caption">
                VISION reads the "Posts Prüfen" board in BWTV 2.0 and makes a project for every post: title, status, Drive link and caption. Changing a status here changes it in Coda too.
              </p>
              <ol className="proj-steps caption">
                <li>Open Coda → your avatar → Account settings → API settings.</li>
                <li>Generate an API token (read and write), copy it.</li>
                <li>Paste it here. It is kept in the Mac's Keychain.</li>
              </ol>
              <input className="proj-input" type="password" autoFocus value={token} placeholder="Coda API token" onChange={(event) => setToken(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && save()} />
              {sync.error && <p className="proj-sync-error caption" role="alert">{sync.error}</p>}
              <div className="proj-dialog-buttons">
                {sync.connected && (
                  <button className="pill-button" onClick={() => void runSync(() => window.vision.projects.setToken(null)).then(() => setOpen(false))}>
                    Disconnect
                  </button>
                )}
                <span className="flex-1" />
                <button className="pill-button" onClick={() => setOpen(false)}>Cancel</button>
                <button className="proj-new" disabled={busy || token.trim() === ''} onClick={save}>{busy ? 'Checking…' : 'Connect'}</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
