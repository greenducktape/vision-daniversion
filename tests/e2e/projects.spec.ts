import { expect, test } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

const SHOTS = process.env['VISION_SHOTS'];
/** Optional: a copy of real projects.json, to look at the pages with real posts. */
const REAL = process.env['VISION_REAL_PROJECTS'];

test('Projects: menu, a post with its links, the sidebar on the left', async () => {
  const { userData } = makeFixture();
  const now = Date.now();
  writeFileSync(
    join(userData, 'projects.json'),
    JSON.stringify([
      { id: 'a', title: 'Reel Erbach Saison-Momente', kind: 'video', status: 'Korrektur', driveLinks: ['https://drive.google.com/file/d/abc123/view'], caption: 'Was für ein Rennen in Erbach!', notes: '', createdAt: now, updatedAt: now },
      { id: 'b', title: 'Podium Frauenliga', kind: 'carousel', status: 'Prüfen', driveLinks: [], caption: '', notes: '', createdAt: now, updatedAt: now - 1 },
    ]),
  );
  const { app, page } = await launch(userData);
  await page.setViewportSize({ width: 1440, height: 900 });
  const nav = menu(page);
  for (const gone of ['Dashboard', 'Content', 'Agents', 'Inbox']) await expect(nav.getByRole('tab', { name: gone })).toHaveCount(0);
  await expect(nav.getByRole('tab', { name: 'Coda Board' })).toBeVisible();

  // Only the main rows in the menu, no posts or folders under them (Dani, 2026-11-30).
  await expect(nav.getByRole('listitem')).toHaveCount(0);
  await nav.getByRole('tab', { name: 'Projects' }).click();
  // Since 2026-12-13 a list beside the chat: a post unfolds there, its details open as a tab on the right.
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await sidebar.getByRole('button', { name: /Reel Erbach/ }).click();
  await sidebar.getByRole('button', { name: 'Details' }).click();
  const detail = page.getByRole('complementary', { name: 'Reel Erbach Saison-Momente' });
  await expect(detail.getByText('Your turn: corrections')).toBeVisible();

  // VISION's own dropdown: the kind changes.
  await detail.getByRole('button', { name: 'Kind' }).click();
  await detail.getByRole('option', { name: 'Carousel' }).click();
  await expect(detail.getByRole('button', { name: 'Kind' })).toContainText('Carousel');

  // The project's folder for raw files: made when a post still being worked on is opened (Dani, 2026-12-05).
  await expect(detail.getByRole('button', { name: 'Reel Erbach Saison-Momente' })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Show in Finder' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'projects.png') });

  // Board: drag a post to another status column.
  await detail.getByRole('button', { name: 'Close' }).click();
  await sidebar.getByRole('button', { name: 'Board' }).click();
  await page.getByRole('radio', { name: 'Board' }).click();
  const board = page.locator('.proj-board-tab');
  const approved = board.getByRole('region', { name: 'Freigegeben' });
  await board.getByRole('region', { name: 'Prüfen' }).getByRole('button', { name: /Podium Frauenliga/ }).dragTo(approved);
  await expect(approved.getByRole('button', { name: /Podium Frauenliga/ })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'board.png') });
  await page.getByRole('radio', { name: 'Cards' }).click();

  await nav.getByRole('tab', { name: 'Finder' }).click();
  const menuBox = await nav.boundingBox();
  const sidebarBox = await page.getByRole('complementary', { name: 'Sidebar' }).boundingBox();
  expect(sidebarBox && menuBox && sidebarBox.x >= menuBox.x + menuBox.width - 1).toBe(true);
  expect(sidebarBox && sidebarBox.x < 400).toBe(true);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'workspace.png') });
  await app.close();
});

// Dani, 2026-11-30: a new post had no folder for its videos until "Create folder" was clicked.
test('A new post gets its folder in ~/Projekte/BWTV at once, named after its month and title', async () => {
  const { userData } = makeFixture();
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const post = (title: string) => join(projekte, 'BWTV', `${month} ${title}`);
  const { app, page } = await launch(userData, undefined, { VISION_PROJECTS_ROOT: projekte });
  try {
    await menu(page).getByRole('tab', { name: 'Projects' }).click();
    await page.getByRole('button', { name: 'New post' }).click();
    const detail = page.getByRole('complementary', { name: 'New post' });
    await expect(detail.getByRole('button', { name: 'Show in Finder' })).toBeVisible();
    expect(existsSync(post('New post'))).toBe(true);

    await detail.getByRole('textbox', { name: 'Title' }).fill('Interview Gala');
    await detail.getByRole('textbox', { name: 'Title' }).press('Tab');
    await expect.poll(() => existsSync(post('Interview Gala'))).toBe(true);
    expect(existsSync(post('New post'))).toBe(false);

    // Not on the Coda board yet: the caption says how it gets there (Dani, 2026-12-05).
    const renamed = page.getByRole('complementary', { name: 'Interview Gala' });
    await expect(renamed.getByRole('button', { name: 'Add to Coda board' })).toBeVisible();
    await expect(renamed.getByText(/Not on the Coda board yet/)).toBeVisible();

    // Its chat works in its folder, so its files land there.
    await renamed.getByRole('button', { name: 'New chat' }).click();
    const box = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(box).toBeEnabled({ timeout: 15_000 });
    await box.fill('where');
    await box.press('Enter');
    await expect(page.getByText(`I work in ${post('Interview Gala')}`)).toBeVisible({ timeout: 15_000 });
  } finally {
    await app.close();
  }
});

test('Projects with real posts (screenshots only)', async () => {
  test.skip(!REAL || !SHOTS, 'Set VISION_REAL_PROJECTS and VISION_SHOTS');
  const { userData } = makeFixture();
  writeFileSync(join(userData, 'projects.json'), readFileSync(REAL as string));
  const { app, page } = await launch(userData);
  await page.setViewportSize({ width: 1440, height: 900 });
  await menu(page).getByRole('tab', { name: 'Projects' }).click();
  await page.getByRole('radio', { name: 'Board' }).click();
  await page.locator('.proj-board-thumb img').first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS as string, 'real-board.png') });
  await page.getByRole('radio', { name: 'Cards' }).click();
  await page.getByRole('radio', { name: 'All' }).click();
  await page.locator('.project-card').first().click();
  await page.locator('.proj-preview img').waitFor({ timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS as string, 'real-cards.png') });
  await app.close();
});

test('Apps page with the real GitHub repos (screenshot only)', async () => {
  test.skip(!SHOTS, 'Set VISION_SHOTS');
  const { userData } = makeFixture();
  const { app, page } = await launch(userData);
  await page.setViewportSize({ width: 1440, height: 900 });
  await menu(page).getByRole('tab', { name: 'Apps' }).click();
  await page.locator('.apps-card').first().waitFor({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS as string, 'apps.png') });
  await app.close();
});
