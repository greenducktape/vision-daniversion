import { expect, test } from '@playwright/test';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

// Dani, 2026-12-13: "the chat is always open … the Projects is a side tab on the left (like the deals tab in workbench) …
// when i click on the project, es wird ausgeklappt … the vorschau … i want it to open in the right".
test('Projects sit on the left by stage, unfold into chats, files and comments; the chat stays in the middle, details open on the right', async () => {
  const { userData } = makeFixture();
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const now = Date.now();
  const post = (id: string, title: string, status: string, ago = 0) => ({ id, title, kind: 'video', status, driveLinks: [], caption: '', notes: '', createdAt: now, updatedAt: now - ago });
  writeFileSync(
    join(userData, 'projects.json'),
    JSON.stringify([
      post('a', 'Recap Bretten', 'In Arbeit'),
      post('b', 'Reel Erbach Saison-Momente.mp4', 'Korrektur', 1000),
      post('c', 'Podium Frauenliga', 'Prüfen', 2000),
      post('d', 'Interview Gala', 'Posted', 3000),
    ]),
  );
  const { app, page } = await launch(userData, undefined, { VISION_PROJECTS_ROOT: projekte, VISION_START_VIEW: 'projects' });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
    const groups = sidebar.locator('.ps-group');
    // Korrektur and Prüfen first; Posted folded away.
    await expect(groups.first()).toHaveAccessibleName('Korrektur', { timeout: 15_000 });
    expect(await groups.evaluateAll((list) => list.map((group) => group.getAttribute('aria-label')))).toEqual(['Korrektur', 'Prüfen', 'In Arbeit', 'Posted']);
    await expect(sidebar.getByRole('button', { name: /Interview Gala/ })).toHaveCount(0);
    await expect(sidebar.getByRole('button', { name: /Reel Erbach Saison-Momente/ })).toBeVisible();

    // The chat is open next to the list.
    const box = page.getByRole('textbox', { name: 'Message Claude' }).first();
    await expect(box).toBeVisible();

    // Search filters the list.
    await sidebar.getByRole('textbox', { name: 'Search posts' }).fill('podium');
    await expect(groups).toHaveCount(1);
    await sidebar.getByRole('textbox', { name: 'Search posts' }).fill('');

    // Clicking a post unfolds it: chats, files, comments; its chat opens in the middle with the brief typed in.
    await sidebar.getByRole('button', { name: /Recap Bretten/ }).click();
    const open = sidebar.locator('.ps-item[data-open="true"]');
    await expect(open.getByText('Claude chats')).toBeVisible();
    await expect(open.getByRole('region', { name: 'Dateien' })).toBeVisible();
    const chatBox = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(chatBox).toHaveValue(/Recap Bretten/, { timeout: 15_000 });

    // Details open as a tab on the right of the chat.
    await open.getByRole('button', { name: 'Details' }).click();
    const details = page.getByRole('complementary', { name: 'Recap Bretten' });
    await expect(details).toBeVisible();
    const chatX = (await chatBox.boundingBox())!.x;
    expect((await details.boundingBox())!.x).toBeGreaterThan(chatX);
    await page.screenshot({ animations: 'disabled', path: 'test-results/projects-sidebar.png' });
    // The list scrolls, never the sidebar's or the tab's frame (both once shifted their content out of sight).
    expect(await sidebar.evaluate((element) => [element.scrollTop, element.scrollLeft])).toEqual([0, 0]);
    await expect(details.getByRole('button', { name: 'Close' })).toBeInViewport();

    // Order by name: one A–Z list; back to stages, then unfold the Posted group by hand.
    await sidebar.getByRole('radio', { name: 'Name' }).click();
    await expect.poll(() => groups.evaluateAll((list) => list.map((group) => group.getAttribute('aria-label')))).toEqual(['A–Z']);
    await sidebar.getByRole('radio', { name: 'Phase' }).click();
    await sidebar.getByRole('button', { name: /^Posted/ }).click();
    await expect(sidebar.getByRole('button', { name: /Interview Gala/ })).toBeVisible();
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    await expect(page.getByRole('textbox', { name: 'Message Claude' }).last()).toBeVisible();
  } finally {
    await app.close();
  }
});

// Dani, 2026-12-13: "the vorschau opens right now in the middle, i want it to open in the right".
test('a file opens right of the chat', async () => {
  const { userData } = makeFixture();
  const { app, page } = await launch(userData);
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const chat = page.getByRole('textbox', { name: 'Message Claude' }).first();
    await expect(chat).toBeVisible({ timeout: 15_000 });
    await menu(page).getByRole('tab', { name: 'Finder' }).click();
    await page.getByRole('treeitem', { name: /hello\.md/ }).dblclick();
    const tab = page.locator('.dv-tab', { hasText: 'hello.md' });
    await expect(tab).toBeVisible();
    expect((await tab.boundingBox())!.x).toBeGreaterThan((await chat.boundingBox())!.x + (await chat.boundingBox())!.width - 1);
  } finally {
    await app.close();
  }
});
