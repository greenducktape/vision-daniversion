import { sortRepos } from '../../../shared/apps';
import { useWorkspace } from '../../../renderer/core/workspaceStore';
import { openApp, useApps } from './appsStore';
import './apps.css';

const MAX_ROWS = 6;

/** Under Apps in the menu: the apps on this Mac, most recently worked on first; a click opens one. */
export function AppsMenu() {
  const { state } = useApps();
  const folder = useWorkspace((current) => current.folder);
  const local = sortRepos(state?.repos ?? []).filter((repo) => repo.local).slice(0, MAX_ROWS);
  if (local.length === 0) return null;
  return (
    <div className="menu-sub" role="list" aria-label="Apps on this Mac">
      {local.map((repo) => (
        <button key={repo.name} role="listitem" className="menu-subrow" data-selected={repo.local?.path === folder} title={repo.local?.path} onClick={() => repo.local && openApp(repo.local.path)}>
          <span className="apps-dot" data-changes={(repo.local?.changes ?? 0) > 0} aria-hidden />
          <span className="truncate">{repo.name}</span>
        </button>
      ))}
    </div>
  );
}
