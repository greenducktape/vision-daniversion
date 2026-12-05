import type { CalendarEvent } from '../../../shared/calendar';
import type { Project } from '../../../shared/projects';

/** What Today shows from the posts (pure, unit tested). */
export interface TodayLists {
  /** The client asked for changes. */
  corrections: Project[];
  /** Being made. */
  inProgress: Project[];
  /** Approved: to schedule in Metricool. */
  toSchedule: Project[];
  /** With the client for review. */
  waiting: Project[];
}

export function todayLists(projects: readonly Project[]): TodayLists {
  const by = (status: string) => projects.filter((project) => project.status === status).sort((a, b) => b.updatedAt - a.updatedAt);
  return { corrections: by('Korrektur'), inProgress: by('In Arbeit'), toSchedule: by('Freigegeben'), waiting: by('Prüfen') };
}

/** Events still to come today, all-day ones first. */
export function eventsToday(events: readonly CalendarEvent[], now: number): CalendarEvent[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = start.getTime() + 24 * 60 * 60_000;
  return events
    .filter((event) => event.start < end && event.end > now && event.end > start.getTime())
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
}

export function greeting(now: number): string {
  const hour = new Date(now).getHours();
  return hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
}

/** ISO week number ("KW 49"). */
export function isoWeek(now: number): number {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const firstThursday = new Date(date.getFullYear(), 0, 4);
  return 1 + Math.round(((date.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}
