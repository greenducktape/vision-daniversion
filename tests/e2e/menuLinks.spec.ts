import { expect, test } from '@playwright/test';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

// Dani, 2026-11-28: the folder and app links in the menu seemed broken: the current folder did
// nothing, another one opened a second window that showed the Projects page.
test('menu folder links show the files and switch this window to another folder', async () => {
  const { folder, userData } = makeFixture();
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'vision-other-')));
  writeFileSync(join(other, 'README.md'), '# Other\n');
  writeFileSync(join(userData, 'state.json'), JSON.stringify({ windows: [{ folder, bounds: null }], recentFolders: [folder, other] }));
  const { app, page } = await launch(userData);
  try {
    const nav = menu(page);
    const folders = nav.getByRole('list', { name: 'Folders' });

    await nav.getByRole('tab', { name: 'Projects' }).click();
    await folders.getByRole('listitem', { name: /vision-folder-/ }).click();
    await expect(nav.getByRole('tab', { name: 'Workspace' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('treeitem', { name: 'hello.md' })).toBeVisible();

    await nav.getByRole('tab', { name: 'Projects' }).click();
    await folders.getByRole('listitem', { name: /vision-other-/ }).click();
    await expect.poll(() => page.title()).toContain('vision-other-');
    expect(app.windows()).toHaveLength(1);
    await expect(menu(page).getByRole('tab', { name: 'Workspace' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('treeitem', { name: 'README.md' })).toBeVisible();
  } finally {
    await app.close();
  }
});
