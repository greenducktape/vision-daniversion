import { describe, expect, it } from 'vitest';
import { codaRowLink, projectFolderName } from '../../src/shared/projectPlaces';
import { cleanChange, normalizeProjects, projectBrief } from '../../src/shared/projects';

describe('codaRowLink', () => {
  it('opens the row on the "Posts prüfen" page as Coda\'s detail view', () => {
    expect(codaRowLink('i-QElPH-Q_tp')).toBe('https://docs.superhuman.com/d/_dadITb5Jd06/_sulSPGl1q62l#_tugrid-Wp6zkn2zbe/_rui-QElPH-Q_tp&view=modal');
  });
});

describe('projectFolderName', () => {
  it('keeps the title, without characters a folder name trips over', () => {
    expect(projectFolderName('Interview Gala 1', [])).toBe('Interview Gala 1');
    expect(projectFolderName('(Okt) BWTV/Partner: "Carousel"', [])).toBe('(Okt) BWTV Partner Carousel');
    expect(projectFolderName('..hidden', [])).toBe('hidden');
    expect(projectFolderName('   ', [])).toBe('Projekt');
  });

  it('numbers a name another project already has', () => {
    expect(projectFolderName('Recap', ['recap', 'Recap (2)'])).toBe('Recap (3)');
  });
});

describe('project folder', () => {
  it('is kept when saved but cannot be changed like the other fields', () => {
    const [project] = normalizeProjects([{ id: 'a', title: 'Reel', folder: '/Users/x/Projekte/Reel', createdAt: 1, updatedAt: 1 }]);
    expect(project?.folder).toBe('/Users/x/Projekte/Reel');
    expect(cleanChange({ folder: '/etc' })).toBeNull();
    expect(projectBrief({ ...project!, codaRowId: 'i-1' })).toContain('Projektordner');
    expect(projectBrief({ ...project!, codaRowId: 'i-1' })).toContain('_rui-1&view=modal');
  });
});
