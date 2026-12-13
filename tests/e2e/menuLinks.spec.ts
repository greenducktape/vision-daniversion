import { expect, test } from '@playwright/test';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

// Dani, 2026-11-28/30: folder links seemed broken (a second window opened on the Projects page);
// the folders are now pinned in the Finder view and open in this window.
test('Finder pins switch this window to the folder and show its files', async () => {
  const { folder, userData } = makeFixture();
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'vision-other-')));
  writeFileSync(join(other, 'README.md'), '# Other\n');
  writeFileSync(join(userData, 'state.json'), JSON.stringify({ windows: [{ folder, bounds: null }], recentFolders: [folder], pinnedFolders: [folder, other] }));
  const { app, page } = await launch(userData);
  try {
    const nav = menu(page);
    await nav.getByRole('tab', { name: 'Finder' }).click();
    const pins = page.getByRole('region', { name: 'Pinned folders' });
    await expect(pins.getByRole('listitem')).toHaveCount(2);

    await pins.locator('.finder-pin-open', { hasText: 'vision-other-' }).click();
    await expect.poll(() => page.title()).toContain('vision-other-');
    expect(app.windows()).toHaveLength(1);
    await expect(menu(page).getByRole('tab', { name: 'Finder' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('treeitem', { name: 'README.md' })).toBeVisible();

    // Unpin the other folder.
    const pinsAgain = page.getByRole('region', { name: 'Pinned folders' });
    await pinsAgain.getByRole('button', { name: /Unpin vision-folder-/ }).click();
    await expect(pinsAgain.getByRole('listitem')).toHaveCount(1);

    // The panel closes with its own button (Dani, 2026-11-30).
    await page.getByRole('button', { name: 'Close panel' }).click();
    await expect(page.getByRole('complementary', { name: 'Sidebar' })).toHaveAttribute('data-collapsed', 'true');
  } finally {
    await app.close();
  }
});

test('VISION starts on Projects, in ~/Projekte, without asking for a folder', async () => {
  const { userData } = makeFixture();
  writeFileSync(join(userData, 'state.json'), JSON.stringify({ windows: [], recentFolders: [] }));
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const { app, page } = await launch(userData, undefined, { VISION_START_VIEW: 'projects', VISION_PROJECTS_ROOT: projekte });
  try {
    // Projects on the left, the chat open beside it (Dani, 2026-12-13, like Workbench).
    await expect(page.getByRole('tabpanel', { name: 'Projects' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Message Claude' }).first()).toBeVisible();
    await expect.poll(() => page.title()).toBe(projekte);
  } finally {
    await app.close();
  }
});
