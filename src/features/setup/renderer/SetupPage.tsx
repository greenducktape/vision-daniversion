import { useEffect, useState } from 'react';
import { ExternalLink, FolderOpen, RefreshCw } from 'lucide-react';
import type { Connector, ConnectorStatus, SkillInfo } from '../../../shared/claudeSetup';
import './setup.css';

const CONNECTORS_URL = 'https://claude.ai/settings/connectors';
const STATUS_TEXT: Record<ConnectorStatus, string> = { connected: 'Verbunden', auth: 'Neu anmelden', failed: 'Fehler', off: 'Nicht eingerichtet' };
type Tab = 'connectors' | 'skills' | 'tasks';

function ConnectorRow({ connector }: { connector: Connector }) {
  return (
    <li className="setup-row" aria-label={connector.name}>
      <span className={`setup-dot setup-${connector.status}`} />
      <span className="setup-name truncate">{connector.name}</span>
      <span className={`setup-status setup-${connector.status}`}>{STATUS_TEXT[connector.status]}</span>
    </li>
  );
}

function Connectors() {
  const [list, setList] = useState<Connector[] | { error: string } | null>(null);
  const load = (fresh: boolean) => window.vision.setup.connectors(fresh).then(setList, () => setList({ error: 'Konnte Claude nicht fragen.' }));
  useEffect(() => {
    void load(false);
  }, []);
  if (list === null) return <p className="caption setup-hint">Frage Claude nach den Connectors… (dauert ein paar Sekunden)</p>;
  if ('error' in list) return <p className="caption setup-hint">{list.error}</p>;
  const cloud = list.filter((entry) => entry.source === 'claude.ai');
  const other = list.filter((entry) => entry.source !== 'claude.ai' && entry.status !== 'off');
  const broken = cloud.filter((entry) => entry.status !== 'connected');
  return (
    <>
      <div className="setup-bar">
        <p className="caption">
          {broken.length === 0 ? 'Alle claude.ai-Connectors sind verbunden.' : `${broken.map((entry) => entry.name).join(', ')}: auf claude.ai neu anmelden, dann hier neu prüfen.`}
        </p>
        <a className="apps-btn apps-btn-primary" href={CONNECTORS_URL} target="_blank" rel="noreferrer"><ExternalLink size={14} strokeWidth={1.75} /> claude.ai Connectors</a>
        <button className="apps-btn" onClick={() => {
          setList(null);
          void load(true);
        }}><RefreshCw size={14} strokeWidth={1.75} /> Neu prüfen</button>
      </div>
      <h2 className="section-label">claude.ai</h2>
      <ul className="setup-list" aria-label="claude.ai connectors">{cloud.map((entry) => <ConnectorRow key={entry.name} connector={entry} />)}</ul>
      {other.length > 0 && (
        <>
          <h2 className="section-label">Plugins und lokal <span className="caption">Anmeldung mit /mcp im Terminal</span></h2>
          <ul className="setup-list">{other.map((entry) => <ConnectorRow key={`${entry.source}:${entry.name}`} connector={entry} />)}</ul>
        </>
      )}
    </>
  );
}

function Skills({ kind }: { kind: 'skills' | 'tasks' }) {
  const [list, setList] = useState<SkillInfo[] | null>(null);
  useEffect(() => {
    void (kind === 'skills' ? window.vision.setup.skills() : window.vision.setup.tasks()).then(setList, () => setList([]));
  }, [kind]);
  if (list === null) return null;
  if (list.length === 0) return <p className="caption setup-hint">{kind === 'skills' ? 'Keine eigenen Skills in ~/.claude/skills.' : 'Keine geplanten Aufgaben in ~/.claude/scheduled-tasks.'}</p>;
  return (
    <ul className="setup-list" aria-label={kind === 'skills' ? 'Skills' : 'Geplante Aufgaben'}>
      {list.map((skill) => (
        <li key={skill.path} className="setup-skill">
          <div className="setup-skill-head">
            <span className="setup-name">{skill.name}</span>
            <button className="icon-button" title="Im Finder zeigen" aria-label={`${skill.name} im Finder zeigen`} onClick={() => window.vision.fs.revealInFinder(skill.path)}>
              <FolderOpen size={14} strokeWidth={1.5} />
            </button>
          </div>
          {skill.description && <p className="caption setup-desc">{skill.description}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Claude's connectors, skills and scheduled tasks, so Dani sees at a glance why a chat can't reach Metricool. */
export function SetupPage() {
  const [tab, setTab] = useState<Tab>('connectors');
  const tabs: Array<[Tab, string]> = [['connectors', 'Connectors'], ['skills', 'Skills'], ['tasks', 'Geplante Aufgaben']];
  return (
    <div className="setup-page">
      <h1 className="setup-title">Claude-Setup</h1>
      <div className="setup-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'connectors' ? <Connectors /> : <Skills kind={tab} />}
    </div>
  );
}
