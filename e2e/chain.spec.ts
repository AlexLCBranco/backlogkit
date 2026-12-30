// BL-87: how far a chain of batches got, on the repo's box in "Will be built next" and on the Runner page.
import { expect, test } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';

const live = !!process.env.LIVE_URL;
const at = (hhmm: string) => new Date(`2026-12-30T${hhmm}:00`);
const D = '## 2026-12-30 — ';
const REPORTS = ['# Reports', '', `${D}Chain ended: built A · stopped at B: 2 tests failed.`, '', `${D}Batch A: AL-8`, '', '**Built** the first one.', '', `${D}Chain started: Batch A, Batch B, AL-5`, ''];

test.describe('a chain of batches (BL-87)', () => {
  test.skip(live, 'local only');

  test('the strip: a built piece opens its report, a stopped one has its copy button; the Runner page shows it too', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.install({ time: at('15:00') });
    const lineTimes = { alpha: REPORTS.map((l) => (/ended/.test(l) ? at('14:10') : /Batch A: /.test(l) ? at('12:40') : at('12:00')).toISOString()) };
    const data = await batchData({ ...BATCH_FILES, alpha: { ...BATCH_FILES.alpha, 'REPORTS.md': REPORTS.join('\n') } }, { lineTimes, now: () => at('15:00') });
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const strip = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="alpha"]').getByTestId('chain');
    await expect(strip).toHaveCount(1);
    await expect(strip.getByTestId('chain-piece')).toHaveText(['A built 12:40', 'B stopped: 2 tests failed.', 'AL-5 not started']);
    expect(await strip.getByTestId('chain-piece').nth(0).evaluate((e) => getComputedStyle(e).color)).toBe('rgb(76, 195, 138)');
    expect(await strip.getByTestId('chain-piece').nth(1).evaluate((e) => getComputedStyle(e).color)).toBe('rgb(239, 107, 107)');
    await expect(strip.getByTestId('chain-said')).toHaveText('The chat said the chain ended 14:10.');
    await strip.getByTestId('chain-open').click();
    await expect(strip.getByTestId('chain-report')).toContainText('Built the first one.');
    await strip.getByTestId('copy-go-on').click();
    await expect(strip.getByTestId('copy-go-on')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Build these batches one after another: Batch A: AL-1, AL-2\. Batch B: AL-4\./);
    if (process.env.SHOT) await page.getByTestId('lane-next').screenshot({ path: process.env.SHOT });

    await page.getByTestId('where-run').click();
    const there = page.getByTestId('runner-page').getByTestId('chain');
    await expect(there).toHaveCount(1);
    await expect(there).toContainText('alpha · Chain:');
    await expect(there.getByTestId('copy-go-on')).toBeVisible();
  });
});
