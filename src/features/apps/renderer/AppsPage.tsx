import { useState } from 'react';
import { Code2, Download, ExternalLink, FolderOpen, GitBranch, RefreshCw, Search } from 'lucide-react';
import { sortRepos, type AppRepo } from '../../../shared/apps';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { cloneApp, openApp, refreshApps, useApps } from './appsStore';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import './apps.css';

function AppCard({ repo, busy }: { repo: AppRepo; busy: boolean }) {
  const local = repo.local;
  const lastWork = Math.max(repo.pushedAt, local?.lastCommit?.at ?? 0);
  return (
    <article className="apps-card" data-local={Boolean(local)}>
      <div className="apps-card-top">
        <span className="apps-card-name">{repo.name}</span>
        {repo.language && <span className="apps-lang">{repo.language}</span>}
      </div>
      {repo.description && <p className="apps-desc caption">{repo.description}</p>}
      <div className="apps-meta caption">
        {local ? (
          <>
            <span className="apps-local">
              <GitBranch size={12} strokeWidth={1.75} /> {local.branch ?? 'detached'}
            </span>
            {local.changes > 0 && <span className="apps-changes">{local.changes === 1 ? '1 change' : `${local.changes} changes`}</span>}
            {local.lastCommit && <span className="truncate" title={local.lastCommit.message}>“{local.lastCommit.message}”</span>}
          </>
        ) : (
          <span>Not on this Mac yet</span>
        )}
      </div>
      <div className="apps-card-foot">
        <span className="caption">{lastWork ? `Worked on ${timeAgo(lastWork)}` : ''}</span>
        <span className="flex-1" />
        <a className="icon-button" href={repo.url} target="_blank" rel="noreferrer" title="Open on GitHub" aria-label={`Open ${repo.name} on GitHub`}>
          <ExternalLink size={14} strokeWidth={1.5} />
        </a>
        {local ? (
          <>
            <button className="apps-btn" onClick={() => openApp(local.path)} title={`Show the files of ${local.path}`}>
              <FolderOpen size={14} strokeWidth={1.75} /> Files
            </button>
            <button className="apps-btn apps-btn-primary" onClick={() => openApp(local.path, true)} title="Open the app with a new Claude chat in it">
              <ClaudeLogo size={13} /> Chat
            </button>
          </>
        ) : (
          <button className="apps-btn" disabled={busy} onClick={() => void cloneApp(repo.name)} title="Download it to ~/Apps">
            <Download size={14} strokeWidth={1.75} /> {busy ? 'Cloning…' : 'Clone'}
          </button>
        )}
      </div>
    </article>
  );
}

/** Dani's development environment: every app from his GitHub, the ones on this Mac first. */
export function AppsPage() {
  const { state, busy } = useApps();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const repos = sortRepos(state?.repos ?? []).filter((repo) => !needle || `${repo.name} ${repo.description} ${repo.language ?? ''}`.toLowerCase().includes(needle));
  const local = repos.filter((repo) => repo.local);
  const remote = repos.filter((repo) => !repo.local);

  return (
    <div className="apps-page">
      <div className="apps-head">
        <Code2 size={30} strokeWidth={1.5} className="apps-icon" aria-hidden />
        <div className="apps-title-row">
          <h1 className="page-title">Apps</h1>
          <span className="flex-1" />
          {state && <span className="caption">github.com/{state.githubUser}</span>}
          <button className="icon-button" title="Refresh" aria-label="Refresh" disabled={busy === 'refresh'} onClick={() => void refreshApps()}>
            <RefreshCw size={14} strokeWidth={1.5} className={busy === 'refresh' ? 'proj-spin' : undefined} />
          </button>
        </div>
        <label className="projects-search">
          <Search size={14} strokeWidth={1.5} aria-hidden />
          <input value={query} placeholder="Search apps" onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {state?.error && <p className="proj-error" role="alert">{state.error}</p>}
      {!state && <div className="spinner mx-auto mt-6" aria-label="Loading apps" />}
      {local.length > 0 && (
        <>
          <h2 className="section-label apps-section">On this Mac · {local.length}</h2>
          <div className="apps-grid">{local.map((repo) => <AppCard key={repo.name} repo={repo} busy={busy === repo.name} />)}</div>
        </>
      )}
      {remote.length > 0 && (
        <>
          <h2 className="section-label apps-section">On GitHub · {remote.length}</h2>
          <div className="apps-grid">{remote.map((repo) => <AppCard key={repo.name} repo={repo} busy={busy === repo.name} />)}</div>
        </>
      )}
    </div>
  );
}
