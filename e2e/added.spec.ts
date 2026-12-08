// BL-41: "Added today" on top of Home and on each project's card, from mocked data (local only).
import { expect, test } from '@playwright/test';
import { MORNING, addedData, snapshotOf } from '../tests/added-fixtures';
import type { Data } from '../src/types';

test.describe('added today (BL-41)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');
  test.use({ timezoneId: 'Europe/Lisbon' });
  const show = async (page: import('@playwright/test').Page, data: Data, path = '/') => {
    await page.clock.setFixedTime(new Date('2026-12-08T15:00:00Z'));
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto(path);
  };

  test('the Home line counts the new items; opening it lists them by project with "built", the time and the help', async ({ page }) => {
    await show(page, await addedData());
    const box = page.getByTestId('added-today');
    await expect(box.getByTestId('added-line')).toHaveText('Added today: 4 in 2 projects · Ideas added today: 1');
    await expect(box.getByTestId('added-item').first()).toBeHidden(); // one line until it is opened
    const health = await page.getByTestId('list-health').boundingBox();
    expect((await box.boundingBox())!.y).toBeGreaterThanOrEqual(health!.y + health!.height - 1); // right under the health line
    await box.getByTestId('added-line').click();
    await expect(box.getByTestId('added-since')).toHaveText('Since 09:17 today (the last daily snapshot)');
    await expect(box.getByTestId('added-help')).toHaveText('ⓘ Count these against what you sent to the chat. A missing one was never written down.');
    const bt = box.locator('[data-testid="added-group"][data-repo="bettracker"]');
    await expect(bt.locator('h3')).toHaveText('bettracker · 3');
    await expect(bt.getByTestId('added-item')).toHaveText(['BT-4 — New plan', 'BT-6 — New held plan', 'BT-5 — New and already built (v1.2.0)built']);
    await expect(bt.getByTestId('added-built')).toHaveCount(1);
    await expect(bt.getByTestId('added-ideas-head')).toHaveText('Ideas · 1');
    await expect(bt.getByTestId('added-idea')).toHaveText(['I-2 — New idea']);
    await expect(box.locator('[data-testid="added-group"][data-repo="gauntlet"]').getByTestId('added-item')).toHaveText(['GT-2 — New gauntlet plan']);
    await expect(box).not.toContainText('BT-3'); // moved from the plan to built: not new
    await expect(box.getByTestId('added-stale')).toHaveCount(0);
  });

  test('a snapshot from two days ago: the list says it holds more than today, with the link that makes a new one', async ({ page }) => {
    await show(page, await addedData({ at: '2026-12-06T17:57:51Z' }));
    await page.getByTestId('added-line').click();
    await expect(page.getByTestId('added-since')).toHaveText('Since 17:57 on 6 Dec (the last daily snapshot)');
    await expect(page.getByTestId('added-stale')).toContainText('That is more than a day ago, so this list holds more than today.');
    await expect(page.getByTestId('added-stale').getByTestId('added-fix')).toHaveAttribute('href', /all-built.yml$/);
  });

  test('a project’s own page and its card show its own count', async ({ page }) => {
    const data = await addedData();
    await show(page, data, '/#/?p=gauntlet');
    await expect(page.getByTestId('added-line')).toHaveText('Added today: 1 in 1 project');
    await page.getByRole('link', { name: 'Projects' }).click();
    const card = page.getByTestId('card-bettracker').getByTestId('card-added');
    await expect(card.getByTestId('card-added-line')).toHaveText('Added today: 3 · Ideas added today: 1');
    await card.getByTestId('card-added-line').click();
    await expect(card.getByTestId('added-item')).toHaveCount(3);
    await expect(page).toHaveURL(/#\/projects/); // opening the list does not leave the page
  });

  test('nothing added: the line is hidden', async ({ page }) => {
    await show(page, await addedData({ now: MORNING }));
    await expect(page.getByTestId('list-health')).toBeVisible();
    await expect(page.getByTestId('added-today')).toHaveCount(0);
  });

  test('the snapshot can’t be read: a plain sentence with its fix, never 0', async ({ page }) => {
    await show(page, await addedData({ snapshot: {} }));
    const box = page.getByTestId('added-today');
    await expect(box).toContainText('Can’t tell what was added today: this morning’s copy of every list could not be read.');
    await expect(box).not.toContainText('Added today: 0');
    await expect(box.getByTestId('added-fix')).toHaveAttribute('href', 'https://github.com/AlexLCBranco/backlogkit/actions/workflows/all-built.yml');
  });

  test('no ideas snapshot yet: the items are counted and the ideas say they can’t be told', async ({ page }) => {
    const snapshot = await snapshotOf(MORNING);
    delete snapshot['ALL_IDEAS.md'];
    await show(page, await addedData({ snapshot }));
    await expect(page.getByTestId('added-line')).toHaveText('Added today: 4 in 2 projects');
    await page.getByTestId('added-line').click();
    await expect(page.getByTestId('added-ideas-unknown')).toHaveText('Can’t tell which ideas were added today yet. That starts with the next daily snapshot.');
  });
});
