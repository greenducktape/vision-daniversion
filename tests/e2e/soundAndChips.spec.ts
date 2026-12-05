import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

// Dani, 2026-12-05: "a better way to find the downloaded songs … see the already local songs when i click on the sound page"
test('the Sound page lists the songs already in ~/Projekte/Lieder', async () => {
  const { userData } = makeFixture();
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  mkdirSync(join(projekte, 'Lieder'));
  writeFileSync(join(projekte, 'Lieder', 'Summer Vibes.mp3'), 'x');
  writeFileSync(join(projekte, 'Lieder', 'notes.txt'), 'x');
  const { app, page } = await launch(userData, undefined, { VISION_PROJECTS_ROOT: projekte });
  try {
    await menu(page).getByRole('tab', { name: 'Sound' }).click();
    const songs = page.getByRole('complementary', { name: 'Meine Lieder' });
    await expect(songs.getByText('Summer Vibes')).toBeVisible({ timeout: 10_000 });
    await expect(songs.getByText('notes')).toHaveCount(0);
    await expect(songs.getByRole('button', { name: 'Play Summer Vibes' })).toBeVisible();
    await expect(songs.getByRole('button', { name: 'Summer Vibes im Finder zeigen' })).toBeAttached();
  } finally {
    await app.close();
  }
});

// Dani, 2026-12-05: "right clicking on a video link file does not work? i want the show in finder option"
test('right-clicking a video outside the open folder offers Show in Finder', async () => {
  const { userData } = makeFixture();
  const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), 'vision-export-')));
  const video = join(elsewhere, 'final.mp4');
  writeFileSync(video, 'x');
  const { app, page } = await launch(userData);
  try {
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    await page.getByRole('button', { name: 'New chat' }).click();
    const box = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(box).toBeEnabled({ timeout: 15_000 });
    await box.fill(`Fertig: \`${video}\``);
    await box.press('Enter');
    const chip = page.locator('.assistant-text code.file-mention, .markdown code.file-mention').filter({ hasText: 'final.mp4' }).last();
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Show in Finder' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Show in Files' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  } finally {
    await app.close();
  }
});
