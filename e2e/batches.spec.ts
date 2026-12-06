// BL-25: batches on the home page and the Build order page, against the built site with GitHub mocked.
import { expect, test, type Page } from '@playwright/test';
import { batchData } from '../tests/batch-fixtures';

const live = !!process.env.LIVE_URL;
const clipboard = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');

test.describe('batches (BL-25)', () => {
  test.skip(live, 'local only');

  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const data = await batchData();
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
  });

  test('Will be built next: batch headings, the next session, copy messages, no-letter in amber', async ({ page }) => {
    await page.goto('/');
    const lane = page.getByTestId('lane-next');
    await expect(lane.getByTestId('batch-help')).toHaveText('ⓘ A batch is what one Claude Code chat builds. Open a new chat for each batch.');
    const alpha = lane.locator('[data-testid="next-project"][data-repo="alpha"]');
    await expect(alpha.getByTestId('sessions-left')).toHaveText('4 items · 3 sessions');
    const heads = alpha.getByTestId('batch-head');
    await expect(heads).toHaveCount(3);
    await expect(heads.nth(0)).toContainText('Batch A · 2 items');
    await expect(heads.nth(0)).toContainText('Next session');
    await expect(heads.nth(1)).toContainText('Batch B · 1 item');
    await expect(heads.nth(1)).toContainText('Later session');
    await expect(heads.nth(2)).toContainText('No batch yet · built alone');
    // Items sit under their batch, in file order.
    const ids = (n: number) => alpha.getByTestId('batch').nth(n).locator('summary .id').allTextContents();
    expect(await ids(0)).toEqual(['AL-1', 'AL-2']);
    expect(await ids(1)).toEqual(['AL-4']);
    expect(await ids(2)).toEqual(['AL-5']);
    // The next session's batch is drawn stronger; the no-letter one is amber.
    const border = (n: number) => alpha.getByTestId('batch').nth(n).evaluate((e) => getComputedStyle(e).borderTopColor);
    expect(await border(0)).toBe('rgb(78, 161, 255)');
    expect(await alpha.getByTestId('batch').nth(2).locator('.batch-name').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(232, 176, 75)');

    await heads.nth(0).getByTestId('copy-message').click();
    await expect(heads.nth(0).getByTestId('copy-message')).toHaveText('Copied');
    expect(await clipboard(page)).toBe('Build the backlog.');
    await heads.nth(1).getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build Batch B.');
    await heads.nth(2).getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build AL-5.');
  });

  test('a stuck Ready item shows its batch; the Build order page tags Ready items and not Held ones', async ({ page }) => {
    await page.goto('/');
    const stuck = page.getByTestId('lane-stuck').getByTestId('stuck-card').filter({ hasText: 'AL-3' });
    await expect(stuck.getByTestId('batch-tag')).toHaveText('Batch B');

    await page.getByTestId('where-order').click();
    const row = (id: string) => page.locator(`[data-testid="order-row"][data-id="${id}"]`);
    await expect(row('AL-1').getByTestId('batch-tag')).toHaveText('Batch A');
    await expect(row('AL-5').getByTestId('batch-tag')).toHaveText('No batch yet');
    await expect(row('AL-6')).toBeVisible();
    await expect(row('AL-6').getByTestId('batch-tag')).toHaveCount(0);
  });
});
