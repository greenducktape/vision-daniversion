import { describe, expect, it } from 'vitest';
import { FRESH_EDIT_MS, cleanChange, extractLinks, guessKind, mergeCodaRows, normalizeProjects, sortProjects, type CodaRow, type Project } from '../../src/shared/projects';
import { cellText, toCodaRow } from '../../src/features/projects/main/codaClient';

const row = (change: Partial<CodaRow> = {}): CodaRow => ({
  rowId: 'i-1',
  title: 'Reel Erbach',
  status: 'Prüfen',
  link: 'https://drive.google.com/file/d/abc123/view',
  caption: 'Was für ein Rennen!',
  browserLink: 'https://coda.io/d/_dadITb5Jd06#_rui-1',
  ...change,
});

let counter = 0;
const newId = () => `p${(counter += 1)}`;

describe('mergeCodaRows', () => {
  it('makes a project for a new row, guessing the kind', () => {
    const [project] = mergeCodaRows([], [row()], 100, newId);
    expect(project).toMatchObject({ title: 'Reel Erbach', kind: 'video', status: 'Prüfen', codaRowId: 'i-1', driveLinks: ['https://drive.google.com/file/d/abc123/view'] });
  });

  it('updates what Coda owns and keeps what only VISION knows', () => {
    const first = mergeCodaRows([], [row()], 100, newId)[0] as Project;
    const linked: Project = { ...first, kind: 'carousel', chatSessionId: 'chat-1', notes: 'mine', metricoolLink: 'https://app.metricool.com/x' };
    const later = 100 + FRESH_EDIT_MS + 1;
    const [updated] = mergeCodaRows([linked], [row({ status: 'Korrektur', caption: 'Neu' })], later, newId);
    expect(updated).toMatchObject({ status: 'Korrektur', caption: 'Neu', kind: 'carousel', chatSessionId: 'chat-1', notes: 'mine', updatedAt: later });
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
