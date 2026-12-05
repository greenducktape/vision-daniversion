import { describe, expect, it, vi } from 'vitest';
import { FRESH_EDIT_MS, addChat, cleanChange, driveFileId, extractLinks, guessKind, mergeCodaRows, normalizeProjects, sortProjects, type CodaRow, type Project } from '../../src/shared/projects';
import { DANI_USER_ID, isAttachment, isThreadUri, parseRowThreads, readableText, threadTurn, type CommentThread } from '../../src/shared/comments';
import { cellText, insertRow, toCodaRow } from '../../src/features/projects/main/codaClient';

const row = (change: Partial<CodaRow> = {}): CodaRow => ({
  rowId: 'i-1',
  title: 'Reel Erbach',
  status: 'Prüfen',
  link: 'https://drive.google.com/file/d/abc123/view',
  caption: 'Was für ein Rennen!',
  browserLink: 'https://coda.io/d/_dadITb5Jd06#_rui-1',
  ...change,
});

const CHAT = '0b7c8a2e-1f3d-4c5b-9a8e-7d6c5b4a3f21';
let counter = 0;
const newId = () => `p${(counter += 1)}`;

describe('mergeCodaRows', () => {
  it('makes a project for a new row, guessing the kind', () => {
    const [project] = mergeCodaRows([], [row()], 100, newId);
    expect(project).toMatchObject({ title: 'Reel Erbach', kind: 'video', status: 'Prüfen', codaRowId: 'i-1', driveLinks: ['https://drive.google.com/file/d/abc123/view'] });
  });

  it('updates what Coda owns and keeps what only VISION knows', () => {
    const first = mergeCodaRows([], [row()], 100, newId)[0] as Project;
    const linked: Project = { ...first, kind: 'carousel', chats: [{ sessionId: CHAT, startedAt: 1 }], notes: 'mine', metricoolLink: 'https://app.metricool.com/x' };
    const later = 100 + FRESH_EDIT_MS + 1;
    const [updated] = mergeCodaRows([linked], [row({ status: 'Korrektur', caption: 'Neu' })], later, newId);
    expect(updated).toMatchObject({ status: 'Korrektur', caption: 'Neu', kind: 'carousel', chats: [{ sessionId: CHAT, startedAt: 1 }], notes: 'mine', updatedAt: later });
  });

  it('keeps a change made in VISION a moment ago (Coda applies writes late)', () => {
    const first = mergeCodaRows([], [row()], 100, newId)[0] as Project;
    const edited: Project = { ...first, status: 'Freigegeben', updatedAt: 1000 };
    const [kept] = mergeCodaRows([edited], [row({ status: 'Prüfen' })], 1000 + 5_000, newId);
    expect(kept?.status).toBe('Freigegeben');
  });

  it('leaves an unchanged project alone and skips rows without a title', () => {
    const first = mergeCodaRows([], [row()], 100, newId);
    const again = mergeCodaRows(first, [row(), row({ rowId: 'i-2', title: '  ' })], 300, newId);
    expect(again).toHaveLength(1);
    expect(again[0]?.updatedAt).toBe(100);
  });

  it('keeps an unknown status as it was', () => {
    const first = mergeCodaRows([], [row()], 100, newId);
    expect(mergeCodaRows(first, [row({ status: 'Something' })], 200, newId)[0]?.status).toBe('Prüfen');
  });
});

describe('chats', () => {
  it('moves the old single chat into the list and adds new ones once', () => {
    const [project] = normalizeProjects([{ id: 'a', chatSessionId: CHAT, updatedAt: 5 }]);
    expect(project?.chats).toEqual([{ sessionId: CHAT, startedAt: 5 }]);
    const other = '1b7c8a2e-1f3d-4c5b-9a8e-7d6c5b4a3f21';
    const once = addChat(addChat([project as Project], 'a', other, 9), 'a', other, 10);
    expect(once[0]?.chats.map((chat) => chat.sessionId)).toEqual([CHAT, other]);
    expect(addChat([project as Project], 'a', 'not-a-uuid', 9)[0]?.chats).toHaveLength(1);
  });
});

describe('Drive and comments helpers', () => {
  it('finds Drive file ids', () => {
    expect(driveFileId('https://drive.google.com/file/d/1CVHLrS3PajoBNIsz7fYzDyL7RPg3Wrkz/view?usp=sharing')).toBe('1CVHLrS3PajoBNIsz7fYzDyL7RPg3Wrkz');
    expect(driveFileId('https://drive.google.com/open?id=1CVHLrS3PajoBNIsz7fYzD')).toBe('1CVHLrS3PajoBNIsz7fYzD');
    expect(driveFileId('https://drive.google.com/drive/folders/1jSmpazXQKT63aG0I3l4rltHqFkYTUkMM')).toBeNull();
    expect(driveFileId('https://evil.com/file/d/1CVHLrS3PajoBNIsz7fYzD/view')).toBeNull();
  });

  it('reads threads and whose turn it is', () => {
    const reply = { result: { rows: [{ rowId: 'i-1', commentThreads: [{ threadUri: 'threads/r-1', comments: [
      { authorName: 'Julia Heckmann', userId: 46059015, text: 'Bitte @[D. Lizardo](superhuman://users/43332989) ändern', createdAt: 1794839476.006 },
      { authorName: 'D. Lizardo', userId: DANI_USER_ID, text: 'korrigiert', createdAt: 1795281858 },
    ] }] }] } };
    const threads = parseRowThreads(reply).get('i-1') ?? [];
    expect(threads[0]?.comments[0]?.createdAt).toBe(1794839476006);
    expect(readableText(threads[0]?.comments[0]?.text ?? '')).toBe('Bitte @D. Lizardo ändern');
    expect(threadTurn(threads[0] as CommentThread)).toBe('done');
    expect(threadTurn({ threadUri: 't', comments: [{ uri: '', author: 'J', userId: 1, text: 'Bitte ändern', createdAt: 0 }] })).toBe('yours');
    expect(threadTurn({ threadUri: 't', comments: [{ uri: '', author: 'D', userId: DANI_USER_ID, text: 'Passt das so?', createdAt: 0 }] })).toBe('client');
    expect(isAttachment('Screenshot 2026-09-28 072228.png')).toBe(true);
    expect(isThreadUri('threads/r-JwDNZFkAKa')).toBe(true);
    expect(isThreadUri('superhuman://docs/other/threads/r-1')).toBe(false);
  });
});

describe('helpers', () => {
  it('finds web links only', () => {
    expect(extractLinks('a https://x.com/1, javascript:alert(1) http://y.org/2\nhttps://x.com/1')).toEqual(['https://x.com/1', 'http://y.org/2']);
  });

  it('guesses kinds', () => {
    expect(guessKind('Podium Frauenliga')).toBe('carousel');
    expect(guessKind('Saison-Momente Interview')).toBe('video');
    expect(guessKind('Ankündigung Meisterschaft')).toBe('post');
  });

  it('puts corrections first', () => {
    const base = normalizeProjects([{ id: 'a', status: 'Posted', updatedAt: 9 }, { id: 'b', status: 'Korrektur', updatedAt: 1 }]);
    expect(sortProjects(base).map((project) => project.id)).toEqual(['b', 'a']);
  });

  it('cleans changes', () => {
    expect(cleanChange({ status: 'Freigegeben', bogus: 1 })).toEqual({ status: 'Freigegeben' });
    expect(cleanChange({ metricoolLink: '' })).toEqual({ metricoolLink: undefined });
    expect(cleanChange('nope')).toBeNull();
  });

  it('reads Coda cells', () => {
    expect(cellText(['a', { url: 'https://b' }])).toBe('a\nhttps://b');
    expect(toCodaRow({ id: 'i-9', name: 'Fallback', values: {} })?.title).toBe('Fallback');
  });
});

// Dani, 2026-12-05: a post made in VISION goes onto the Coda board with its caption.
describe('insertRow', () => {
  it('sends title, status, caption and Drive link, and returns the new row id', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fake = async (url: string, init: { body: string }) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ requestId: 'r1', addedRowIds: ['i-new'] }), { status: 202 });
    };
    vi.stubGlobal('fetch', fake);
    try {
      const id = await insertRow('token', { title: 'Interview Gala', status: 'In Arbeit', caption: 'Was für ein Abend!', link: 'https://drive.google.com/x' });
      expect(id).toBe('i-new');
      expect(calls[0]?.url).toContain('/tables/grid-Wp6zkn2zbe/rows');
      expect(JSON.stringify(calls[0]?.body)).toContain('"column":"c-VI-1c4G7ia","value":"Was für ein Abend!"');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
