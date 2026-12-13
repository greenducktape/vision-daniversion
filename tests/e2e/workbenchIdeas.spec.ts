import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

/** A stand-in ~/.claude with one skill and one scheduled task. */
function claudeHome(): string {
  const home = mkdtempSync(join(tmpdir(), 'vision-claude-home-'));
  mkdirSync(join(home, 'skills', 'untertitel'), { recursive: true });
  writeFileSync(join(home, 'skills', 'untertitel', 'SKILL.md'), '---\nname: bwtv-video-untertitel\ndescription: Brennt Untertitel ein\n---\n');
  mkdirSync(join(home, 'scheduled-tasks', 'report'), { recursive: true });
  writeFileSync(join(home, 'scheduled-tasks', 'report', 'SKILL.md'), '---\nname: bwtv-wochenreport\ndescription: Montags der Report\n---\n');
  return home;
}

// Dani, 2026-12-05: "take the best parts of the workbench app" → ABC.
test('Heute, post folders with Rohmaterial/Arbeit/Export, the Files section, ⌘K and Claude-Setup', async () => {
  const { userData } = makeFixture();
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const { app, page } = await launch(userData, undefined, { VISION_PROJECTS_ROOT: projekte, VISION_START_VIEW: 'today', VISION_CLAUDE_HOME: claudeHome() });
  try {
    // VISION starts on Heute.
    await expect(page.getByRole('heading', { name: /Dani\./ })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Neuer Post' }).click();

    // The new post opens with its folder: ~/Projekte/BWTV/YYYY-MM New post/{Rohmaterial,Arbeit,Export}.
    const details = page.getByRole('complementary', { name: 'New post' });
    await expect(details.getByRole('region', { name: 'Dateien' })).toBeVisible({ timeout: 15_000 });
    const bwtv = join(projekte, 'BWTV');
    await expect.poll(() => (existsSync(bwtv) ? readdirSync(bwtv) : [])).toEqual([expect.stringMatching(/^\d{4}-\d{2} New post$/)]);
    const folder = join(bwtv, readdirSync(bwtv)[0]!);
    expect(readdirSync(folder).sort()).toEqual(['Arbeit', 'Export', 'Rohmaterial']);
    writeFileSync(join(folder, 'Export', 'final.mp4'), 'x');
    const files = details.getByRole('region', { name: 'Dateien' });
    await files.getByRole('button', { name: 'Reload files' }).click();
    await files.getByRole('button', { name: /Export/ }).click();
    await expect(files.getByText('final.mp4')).toBeVisible({ timeout: 10_000 });

    // Back on Heute, it is listed under In Arbeit.
    await menu(page).getByRole('tab', { name: 'Heute' }).click();
    await expect(page.getByRole('region', { name: 'In Arbeit' }).getByRole('button', { name: /New post/ })).toBeVisible();

    // ⌘K finds the post.
    await page.keyboard.press('Meta+K');
    await page.keyboard.type('New post');
    await expect(page.getByRole('option', { name: /New post.*Post/ }).first()).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');

    // Claude-Setup: connectors from `claude mcp list`, skills and scheduled tasks.
    await menu(page).getByRole('tab', { name: 'Claude-Setup' }).click();
    const cloud = page.getByRole('list', { name: 'claude.ai connectors' });
    await expect(cloud.getByRole('listitem', { name: 'Metricool' })).toContainText('Verbunden', { timeout: 30_000 });
    await expect(cloud.getByRole('listitem', { name: 'Notion' })).toContainText('Neu anmelden');
    await expect(page.getByText('Notion: auf claude.ai neu anmelden')).toBeVisible();
    await page.getByRole('tab', { name: 'Skills' }).click();
    await expect(page.getByText('bwtv-video-untertitel')).toBeVisible();
    await page.getByRole('tab', { name: 'Geplante Aufgaben' }).click();
    await expect(page.getByText('bwtv-wochenreport')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('a free chat that asks for a video gets its own post and works in its folder', async () => {
  const { userData } = makeFixture();
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const { app, page } = await launch(userData, undefined, { VISION_PROJECTS_ROOT: projekte });
  try {
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    await page.getByRole('button', { name: 'New chat' }).click();
    const box = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(box).toBeEnabled({ timeout: 15_000 });
    await box.fill('Mach ein Reel aus Bretten, where');
    await box.press('Enter');
    const working = page.getByText(new RegExp(`I work in ${join(projekte, 'BWTV').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/\\d{4}-\\d{2} Mach ein Reel aus Bretten, where`));
    await expect(working).toBeVisible({ timeout: 20_000 });
    const post = readdirSync(join(projekte, 'BWTV')).find((name) => name.endsWith('Mach ein Reel aus Bretten, where'));
    expect(readdirSync(join(projekte, 'BWTV', post!)).sort()).toEqual(['Arbeit', 'Export', 'Rohmaterial']);
  } finally {
    await app.close();
  }
});
