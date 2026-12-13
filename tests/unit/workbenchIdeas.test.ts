import { describe, expect, it } from 'vitest';
import { postFolderName, postName } from '../../src/shared/projectPlaces';
import { fileKind, fileSize, folderCounts, type PostFile } from '../../src/shared/postFiles';
import { chatGroups, matchesChat } from '../../src/features/chats/renderer/chatTitles';
import { eventsToday, isoWeek, todayLists } from '../../src/features/today/renderer/todayLists';
import { parseConnectorLine, skillFrontMatter } from '../../src/shared/claudeSetup';
import { asksForVideo, videoPostTitle } from '../../src/shared/videoChat';
import type { Project } from '../../src/shared/projects';
import type { CalendarEvent } from '../../src/shared/calendar';

describe('post folders', () => {
  it('drops the file extension and the month tag', () => {
    expect(postName('(Okt) Recap Bretten.mp4')).toBe('Recap Bretten');
    expect(postName('Aalener Sportallianz Liga-Motion.mp4')).toBe('Aalener Sportallianz Liga-Motion');
    expect(postName('.mp4')).toBe('.mp4');
  });
  it('starts with the month the post began, numbered when taken', () => {
    const december = new Date(2026, 11, 5).getTime();
    expect(postFolderName('Recap Bretten.mov', december, [])).toBe('2026-12 Recap Bretten');
    expect(postFolderName('Recap Bretten', december, ['2026-12 Recap Bretten'])).toBe('2026-12 Recap Bretten (2)');
  });
});

describe('post files', () => {
  const file = (dir: string, name: string): PostFile => ({ path: `/p/${dir}/${name}`, name, dir, size: 1, modifiedAt: 1 });
  it('sorts files into kinds', () => {
    expect(fileKind('clip.MOV')).toBe('Videos');
    expect(fileKind('cover.jpeg')).toBe('Bilder');
    expect(fileKind('slides.pdf')).toBe('PDF');
    expect(fileKind('untertitel.srt')).toBe('Texte');
    expect(fileKind('projekt.prproj')).toBe('Sonstige');
  });
  it('counts top folders, Rohmaterial, Arbeit and Export first', () => {
    const files = [file('Export', 'a.mp4'), file('Zeug', 'b'), file('Rohmaterial/Tag 1', 'c.mov'), file('Rohmaterial', 'd.mov'), file('', 'e.txt')];
    expect(folderCounts(files)).toEqual([{ name: 'Rohmaterial', count: 2 }, { name: 'Export', count: 1 }, { name: 'Zeug', count: 1 }]);
  });
  it('shows sizes readably', () => {
    expect(fileSize(500)).toBe('1 KB');
    expect(fileSize(12.4 * 1024 * 1024)).toBe('12.4 MB');
  });
});

describe('chat list', () => {
  const now = new Date(2026, 11, 5, 15).getTime();
  const at = (days: number) => ({ sessionId: String(days), title: `t${days}`, updatedAt: now - days * 86_400_000 });
  it('groups chats by when they were last used', () => {
    const groups = chatGroups([at(0), at(1), at(3), at(20), at(90)], now);
    expect(groups.map((group) => group.label)).toEqual(['Heute', 'Gestern', 'Diese Woche', 'Diesen Monat', 'Älter']);
  });
  it('finds chats by title, folder or last prompt, ignoring case and accents', () => {
    const chat = { sessionId: 's', title: 'Interview schneiden', updatedAt: now, folder: '/Users/x/Projekte/BWTV/2026-12 Präsident', prompt: 'Untertitel brennen' };
    expect(matchesChat(chat, 'praesident')).toBe(false);
    expect(matchesChat(chat, 'prasident interview')).toBe(true);
    expect(matchesChat(chat, 'untertitel')).toBe(true);
    expect(matchesChat(chat, 'metricool')).toBe(false);
  });
});

describe('Heute', () => {
  const post = (id: string, status: string, updatedAt = 1) => ({ id, title: id, status, updatedAt }) as unknown as Project;
  it('sorts the posts by whose turn it is', () => {
    const lists = todayLists([post('a', 'Korrektur'), post('b', 'Posted'), post('c', 'In Arbeit', 1), post('d', 'In Arbeit', 5), post('e', 'Freigegeben'), post('f', 'Prüfen')]);
    expect(lists.corrections.map((p) => p.id)).toEqual(['a']);
    expect(lists.inProgress.map((p) => p.id)).toEqual(['d', 'c']);
    expect(lists.toSchedule.map((p) => p.id)).toEqual(['e']);
    expect(lists.waiting.map((p) => p.id)).toEqual(['f']);
  });
  it("keeps today's events that haven't ended, all-day ones first", () => {
    const now = new Date(2026, 11, 5, 12).getTime();
    const hour = 3_600_000;
    const event = (id: string, start: number, end: number, allDay = false) => ({ id, title: id, start, end, allDay }) as CalendarEvent;
    const day = new Date(2026, 11, 5).getTime();
    const list = eventsToday([event('past', now - 3 * hour, now - hour), event('later', now + hour, now + 2 * hour), event('allday', day, day + 24 * hour, true), event('tomorrow', now + 20 * hour, now + 21 * hour)], now);
    expect(list.map((e) => e.id)).toEqual(['allday', 'later']);
  });
  it('knows the calendar week', () => {
    expect(isoWeek(new Date(2026, 11, 5).getTime())).toBe(49);
    expect(isoWeek(new Date(2027, 0, 1).getTime())).toBe(53);
  });
});

describe('Claude-Setup', () => {
  it('reads `claude mcp list` lines', () => {
    expect(parseConnectorLine('claude.ai Metricool: https://ai.metricool.com/mcp - ✔ Connected')).toEqual({ name: 'Metricool', source: 'claude.ai', status: 'connected' });
    expect(parseConnectorLine('claude.ai Notion: https://mcp.notion.com/mcp - ! Needs authentication')).toEqual({ name: 'Notion', source: 'claude.ai', status: 'auth' });
    expect(parseConnectorLine('plugin:design:gmail:  (HTTP) - - Not configured')).toEqual({ name: 'gmail', source: 'design', status: 'off' });
    expect(parseConnectorLine('Checking MCP server health…')).toBeNull();
  });
  it('reads a skill front matter', () => {
    expect(skillFrontMatter('---\nname: bwtv-wochenreport\ndescription: "Montags"\n---\nText')).toEqual({ name: 'bwtv-wochenreport', description: 'Montags' });
  });
});

describe('video chats', () => {
  it('spots a request for a video', () => {
    expect(asksForVideo('Mach mir ein Reel aus den Clips von Bretten')).toBe(true);
    expect(asksForVideo('Kannst du Untertitel für das Interview erstellen?')).toBe(true);
    expect(asksForVideo('Wie viele Follower hat BWTV?')).toBe(false);
  });
  it('makes a short title', () => {
    expect(videoPostTitle('kannst du ein reel aus Bretten machen?')).toBe('Ein reel aus Bretten machen');
    expect(videoPostTitle('a'.repeat(10) + ' ' + 'b'.repeat(30) + ' ' + 'c'.repeat(40)).endsWith('…')).toBe(true);
  });
});

import { isSong, songTitle } from '../../src/shared/songs';

describe('songs', () => {
  it('knows song files and names them without the extension', () => {
    expect(isSong('Summer Vibes.mp3')).toBe(true);
    expect(isSong('notes.txt')).toBe(false);
    expect(isSong('.DS_Store')).toBe(false);
    expect(songTitle('Upbeat_Summer.m4a')).toBe('Upbeat Summer');
  });
});

import { matchesPost, postGroups } from '../../src/shared/projectGroups';

describe('Projects sidebar groups', () => {
  const now = new Date(2026, 11, 13, 15).getTime();
  const post = (id: string, status: string, daysAgo = 0, title = id) => ({ id, title, status, caption: '', notes: '', updatedAt: now - daysAgo * 86_400_000 }) as unknown as Project;
  const posts = [post('a', 'In Arbeit', 0, 'Recap Bretten'), post('b', 'Korrektur', 2, 'Reel Erbach'), post('c', 'Prüfen', 9, 'Podium'), post('d', 'Posted', 40, 'Gala')];
  it('puts Korrektur and Prüfen first and folds finished stages', () => {
    const groups = postGroups(posts, 'stage', now);
    expect(groups.map((group) => [group.label, group.openByDefault])).toEqual([['Korrektur', true], ['Prüfen', true], ['In Arbeit', true], ['Posted', false]]);
  });
  it('orders by last change in day groups, or by name', () => {
    expect(postGroups(posts, 'recent', now).map((group) => group.label)).toEqual(['Heute', 'Diese Woche', 'Diesen Monat', 'Älter']);
    expect(postGroups(posts, 'name', now)[0]!.posts.map((p) => p.title)).toEqual(['Gala', 'Podium', 'Recap Bretten', 'Reel Erbach']);
  });
  it('searches title and status, and opens every group while searching', () => {
    expect(matchesPost(posts[1]!, 'erbach korrektur')).toBe(true);
    const found = postGroups(posts, 'stage', now, 'gala');
    expect(found.map((group) => [group.label, group.openByDefault])).toEqual([['Posted', true]]);
  });
});
