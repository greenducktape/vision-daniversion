import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

// Dani, 2026-11-30: a video opened as "This file can't be read" or took ages; it now plays in its tab.
test('a video opens in a player tab, streamed from disk', async () => {
  const { folder, userData } = makeFixture();
  writeFileSync(join(folder, 'clip.mp4'), Buffer.alloc(1024));
  const { app, page } = await launch(userData);
  try {
    await menu(page).getByRole('tab', { name: 'Finder' }).click();
    await page.getByRole('treeitem', { name: /clip\.mp4/ }).dblclick();
    const video = page.locator('.image-view video');
    await expect(video).toBeVisible({ timeout: 15_000 });
    expect(await video.getAttribute('src')).toContain('clip.mp4');
    await expect(page.getByText("This file can't be read.")).toHaveCount(0);
  } finally {
    await app.close();
  }
});
