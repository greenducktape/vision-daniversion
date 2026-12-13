import { expect, test, type Locator } from '@playwright/test';
import { launch, makeFixture, menu } from './helpers';

const width = (panel: Locator) => panel.evaluate((element) => element.getBoundingClientRect().width);
const onScreen = (panel: Locator) =>
  panel.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return box.right > 0 && box.left < window.innerWidth && getComputedStyle(element).opacity === '1';
  });

test('the menu and the open feature both sit left; each hides with its button and peeks out on hover', async () => {
  const { userData } = makeFixture();
  let { app, page } = await launch(userData);
  try {
    const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
    const left = page.locator('.dock-corner .dv-tabs-and-actions-container');
    await expect(page.locator('.dv-tabs-and-actions-container').first()).toHaveCSS('height', '36px');
    const names = await menu(page).getByRole('tab').allTextContents();
    expect(names.slice(0, 8)).toEqual(['Heute', 'Projects', 'Chats', 'Coda Board', 'Metricool', 'Sound', 'Apps', 'Finder']);
    expect(names.at(-1)).toBe('Settings');
    expect(names).not.toContain('Claude');
    await expect(sidebar.getByRole('button', { name: 'Open Folder' })).toBeVisible();
    const menuBox = await menu(page).boundingBox();
    const sidebarBox = await sidebar.boundingBox();
    expect(menuBox!.x).toBe(0);
    // Dani, 2026-11-28: the files panel sits right next to the menu, on the left.
    expect(sidebarBox!.x).toBeCloseTo(menuBox!.x + menuBox!.width, 0);
    // VISION opens on Projects (beside the chat) since 2026-12-13; the Finder holds the folder's files.
    await menu(page).getByRole('tab', { name: 'Finder' }).click();
    await expect(sidebar.getByRole('treeitem', { name: /hello\.md/ })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: 'test-results/layout-open.png' });

    // Menu: button and ⌘\. With the sidebar still open, the page doesn't touch the left edge, so no inset.
    await page.getByRole('button', { name: 'Hide menu' }).click();
    await expect.poll(() => onScreen(menu(page))).toBe(false);
    await expect(left).toHaveCSS('padding-left', '0px');
    await page.keyboard.press('Meta+Backslash');
    await expect.poll(() => onScreen(menu(page))).toBe(true);

    // Sidebar: button; then hovering the menu's right edge slides it out over the page, leaving slides it back.
    await page.getByRole('button', { name: 'Hide sidebar' }).click();
    await expect.poll(() => onScreen(sidebar)).toBe(false);
    const viewport = page.viewportSize() ?? (await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight })));
    const menuWidth = (await menu(page).boundingBox())!.width;
    await page.mouse.move(menuWidth + 3, viewport.height / 2);
    await expect.poll(() => onScreen(sidebar)).toBe(true);
    await expect(sidebar.getByRole('treeitem', { name: /hello\.md/ })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: 'test-results/layout-sidebar-peek.png' });
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    await expect.poll(() => onScreen(sidebar)).toBe(false);

    // Both hidden: the page's top-left strip leaves room for the lights and both buttons.
    await page.getByRole('button', { name: 'Hide menu' }).click();
    await expect(left).toHaveCSS('padding-left', '144px');
    await page.mouse.move(3, viewport.height / 2);
    await expect.poll(() => onScreen(menu(page))).toBe(true);
    await page.screenshot({ animations: 'disabled', path: 'test-results/layout-menu-peek.png' });

    await page.waitForTimeout(800);
    await app.close();
    ({ app, page } = await launch(userData));
    await expect(page.getByRole('button', { name: 'Show menu' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible();
    expect(await width(page.getByRole('complementary', { name: 'Sidebar' }))).toBeGreaterThan(100);
  } finally {
    await app.close();
  }
});

test('the panel buttons come after every draggable area on every page, so the window never swallows their clicks', async () => {
  const { userData } = makeFixture();
  const { app, page } = await launch(userData);
  try {
    // Electron applies drag areas in page order: one placed after a button covers it in the real window (tests can't see that).
    const buttonsLast = () =>
      page.evaluate(() => {
        const buttons = [...document.querySelectorAll('.panel-toggle')];
        const draggable = [...document.querySelectorAll('*')].filter((element) => getComputedStyle(element).getPropertyValue('-webkit-app-region') === 'drag');
        return buttons.length === 2 && draggable.every((area) => buttons.every((button) => area.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING));
      });
    for (const name of ['Projects', 'Coda Board', 'Metricool', 'Apps', 'Finder', 'To-do', 'Boards', 'Database', 'Calendar', 'Settings']) {
      await menu(page).getByRole('tab', { name }).click();
      expect(await buttonsLast(), name).toBe(true);
    }
    await page.getByRole('button', { name: 'Hide menu' }).click();
    expect(await buttonsLast()).toBe(true);
    await page.getByRole('button', { name: 'Show menu' }).click();
    await expect(menu(page).getByRole('tab', { name: 'Projects' })).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Claude's message box still has room to type after VISION starts on a menu page", async () => {
  const { userData } = makeFixture();
  let { app, page } = await launch(userData);
  try {
    await menu(page).getByRole('tab', { name: 'To-do' }).click();
    await app.close();
    ({ app, page } = await launch(userData));
    await menu(page).getByRole('tab', { name: 'Finder' }).click();
    const box = page.getByRole('textbox', { name: 'Message Claude' });
    await expect.poll(async () => (await box.boundingBox())?.height ?? 0).toBeGreaterThan(12);
    await box.fill('still works');
    await expect(box).toHaveValue('still works');
  } finally {
    await app.close();
  }
});

