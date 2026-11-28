import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

const SHOTS = process.env['VISION_SHOTS'];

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

  await nav.getByRole('listitem', { name: /Reel Erbach/ }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
  const detail = page.getByRole('complementary', { name: 'Reel Erbach Saison-Momente' });
  await expect(detail.getByText('Your turn: corrections')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'projects.png') });

  await nav.getByRole('tab', { name: 'Workspace' }).click();
  const menuBox = await nav.boundingBox();
  const sidebarBox = await page.getByRole('complementary', { name: 'Sidebar' }).boundingBox();
  expect(sidebarBox && menuBox && sidebarBox.x >= menuBox.x + menuBox.width - 1).toBe(true);
  expect(sidebarBox && sidebarBox.x < 400).toBe(true);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'workspace.png') });
  await app.close();
});
