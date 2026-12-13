import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, makeFixture, menu } from './helpers';

const OLD_CHAT = '5b0c8d7e-1111-4222-8333-944455556666';

/** A saved chat that ran in `folder`, as Claude Code writes it. */
function savedChat(projectsDir: string, folder: string): void {
  const dir = join(projectsDir, folder.replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(dir, { recursive: true });
  const lines = [
    { type: 'user', cwd: folder, sessionId: OLD_CHAT, message: { role: 'user', content: 'Schnitt für das Interview' } },
    { type: 'assistant', cwd: folder, sessionId: OLD_CHAT, message: { role: 'assistant', content: [{ type: 'text', text: 'Teil 1 ist fertig geschnitten.' }] } },
    { type: 'ai-title', aiTitle: 'Interview schneiden', sessionId: OLD_CHAT },
  ];
  writeFileSync(join(dir, `${OLD_CHAT}.jsonl`), `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
}

// Dani, 2026-12-05: "Freie Chats", "list of recent chats?", "where are my past chats?"
test('Chats: recent chats from every folder continue where they ran; free chats work in ~/Projekte/Chats', async () => {
  const { userData } = makeFixture();
  const projectsDir = mkdtempSync(join(tmpdir(), 'vision-transcripts-'));
  const projekte = realpathSync(mkdtempSync(join(tmpdir(), 'vision-projekte-')));
  const interview = join(projekte, 'Interview President');
  mkdirSync(interview);
  savedChat(projectsDir, interview);
  const { app, page } = await launch(userData, projectsDir, { VISION_PROJECTS_ROOT: projekte });
  try {
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    const list = page.getByRole("list", { name: "Recent chats" });
    const row = list.getByRole('button', { name: /^Interview schneiden/ });
    await expect(row).toContainText('Interview President');

    // The old chat opens with its history and keeps working in its own folder, not the window's.
    await row.click();
    await expect(page.getByText('Teil 1 ist fertig geschnitten.')).toBeVisible({ timeout: 15_000 });
    const box = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(box).toBeEnabled({ timeout: 15_000 });
    await box.fill('where are you');
    await box.press('Enter');
    await expect(page.getByText(`I work in ${interview}`)).toBeVisible({ timeout: 15_000 });

    // Chats can be renamed; they sit under day groups.
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    await expect(list.getByRole('listitem', { name: 'Heute' })).toBeVisible();
    // The pencil shows when the pointer is on the row.
    await list.getByRole('button', { name: /^Interview schneiden/ }).hover();
    await list.getByRole('button', { name: 'Rename Interview schneiden' }).click();
    const rename = list.getByRole('textbox');
    await rename.fill('Präsident Interview');
    await rename.press('Enter');
    await expect(list.getByRole('button', { name: /^Präsident Interview/ })).toBeVisible();

    // A free chat runs in ~/Projekte/Chats.
    await menu(page).getByRole('tab', { name: 'Chats' }).click();
    await page.getByRole('button', { name: 'New chat' }).click();
    const freeBox = page.getByRole('textbox', { name: 'Message Claude' }).last();
    await expect(freeBox).toBeEnabled({ timeout: 15_000 });
    await freeBox.fill('where now');
    await freeBox.press('Enter');
    await expect(page.getByText(`I work in ${join(projekte, 'Chats')}`)).toBeVisible({ timeout: 15_000 });
  } finally {
    await app.close();
  }
});
