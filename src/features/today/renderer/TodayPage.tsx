import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDays, FilePlus2, MessageSquarePlus, Search } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/calendar';
import type { PastConversation } from '../../../shared/claudeChat';
import type { Project } from '../../../shared/projects';
import { ClaudeLogo } from '../../../renderer/components/ClaudeLogo';
import { timeAgo } from '../../../renderer/core/timeAgo';
import { baseName } from '../../../renderer/core/workspaceStore';
import { runCommand } from '../../../renderer/core/commands';
import { displayTitle, showProject } from '../../projects/renderer/projectsStore';
import { Thumbnail } from '../../projects/renderer/Thumbnail';
import { openPastChat, startFreeChat } from '../../chats/renderer/ChatsPage';
import { chatTitle } from '../../chats/renderer/chatTitles';
import { eventsToday, greeting, isoWeek, todayLists } from './todayLists';
import './today.css';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="today-section" aria-label={title}>
      <h2 className="section-label">{title} {hint && <span className="caption">{hint}</span>}</h2>
      {children}
    </section>
  );
}

function PostRows({ projects, empty }: { projects: Project[]; empty: string }) {
  if (projects.length === 0) return <p className="caption today-empty">{empty}</p>;
  return (
    <ul className="today-list">
      {projects.map((project) => (
        <li key={project.id}>
          <button className="today-row" onClick={() => showProject(project.id, project.title)}>
            <span className="today-thumb"><Thumbnail project={project} className="today-thumb-img" /></span>
            <span className="today-row-title truncate">{displayTitle(project.title)}</span>
            <span className="caption">{timeAgo(project.updatedAt)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function newPost(): void {
  void window.vision.projects.add('New post').then((projects) => {
    const created = projects.at(-1);
    if (created) showProject(created.id, created.title);
  });
}

/** VISION's start page (Dani, 2026-12-05): today's posts by whose turn it is, appointments, and the last chats. */
export function TodayPage() {
  const [now] = useState(() => Date.now());
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [chats, setChats] = useState<PastConversation[]>([]);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  useEffect(() => {
    void window.vision.projects.list().then(setProjects, () => setProjects([]));
    const off = window.vision.projects.onChange(setProjects);
    void window.vision.chat.recent().then((list) => setChats(list.slice(0, 6)), () => undefined);
    void window.vision.calendar.state().then((state) => setEvents(state.kind === 'ready' ? state.events : null), () => setEvents(null));
    return off;
  }, []);
  const lists = todayLists(projects ?? []);
  const today = events ? eventsToday(events, now) : [];
  const date = new Date(now).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  const due = lists.corrections.length + lists.toSchedule.length;

  return (
    <div className="today-page">
      <header className="today-head">
        <span className="section-label">{date} · KW {isoWeek(now)}</span>
        <h1 className="today-title">
          {greeting(now)}, Dani.
          <br />
          <span>{due === 0 ? 'Womit fangen wir an?' : due === 1 ? 'Eine Sache wartet auf dich.' : `${due} Sachen warten auf dich.`}</span>
        </h1>
        <div className="today-chips">
          <button className="apps-btn apps-btn-primary" onClick={startFreeChat}><MessageSquarePlus size={14} strokeWidth={1.75} /> Freier Chat</button>
          <button className="apps-btn" onClick={newPost}><FilePlus2 size={14} strokeWidth={1.75} /> Neuer Post</button>
          <button className="apps-btn" onClick={() => runCommand('search.open')}><Search size={14} strokeWidth={1.75} /> Suchen ⌘K</button>
        </div>
      </header>
      <div className="today-grid">
        <Section title="Korrekturen" hint="der Kunde wünscht Änderungen">
          <PostRows projects={lists.corrections} empty="Keine offenen Korrekturen." />
        </Section>
        <Section title="Einplanen" hint="freigegeben, ab in Metricool">
          <PostRows projects={lists.toSchedule} empty="Nichts freigegeben, das wartet." />
        </Section>
        <Section title="In Arbeit">
          <PostRows projects={lists.inProgress} empty="Gerade nichts in Arbeit." />
        </Section>
        <Section title="Beim Kunden" hint="zur Prüfung">
          <PostRows projects={lists.waiting} empty="Nichts beim Kunden." />
        </Section>
        <Section title="Termine heute">
          {events === null ? (
            <p className="caption today-empty">Kalender nicht verbunden (Menü → Calendar).</p>
          ) : today.length === 0 ? (
            <p className="caption today-empty">Keine Termine mehr heute.</p>
          ) : (
            <ul className="today-list">
              {today.map((event) => (
                <li key={event.id} className="today-row today-event">
                  <CalendarDays size={14} strokeWidth={1.5} style={{ color: event.color }} />
                  <span className="today-time">{event.allDay ? 'ganztägig' : new Date(event.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="today-row-title truncate">{event.title}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Zuletzt">
          {chats.length === 0 ? (
            <p className="caption today-empty">Noch keine Chats.</p>
          ) : (
            <ul className="today-list">
              {chats.map((chat) => (
                <li key={chat.sessionId}>
                  <button className="today-row" onClick={() => openPastChat(chat)} title={chat.folder}>
                    <ClaudeLogo size={14} dim />
                    <span className="today-row-title truncate">{chatTitle(chat)}</span>
                    {chat.folder && <span className="chats-folder truncate">{baseName(chat.folder)}</span>}
                    <span className="caption">{timeAgo(chat.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
