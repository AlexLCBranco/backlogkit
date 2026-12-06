// BL-30: "Last sessions": each project's last Claude Code report (REPORTS.md), against the built site with GitHub mocked.
import { expect, test } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';

const live = !!process.env.LIVE_URL;
const day = (back: number) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test.describe('last sessions (BL-30)', () => {
  test.skip(live, 'local only');

  test('a report shows under "Last sessions", opens to the full text, and marks a left-over item', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const files = {
      ...BATCH_FILES,
      alpha: {
        ...BATCH_FILES.alpha,
        'BUILT.md': `# Built — alpha\n\n## ${day(0)}\n- AL-9 — Shipped thing (v1.2.0)\n  You see the shipped thing.\n`,
        'REPORTS.md': `# Reports — alpha\n\n## ${day(0)} — Batch A: AL-9, AL-1\n\n**Built**\n- AL-9 — Shipped thing (v1.2.0).\n\n**Blocked:** AL-1 needs a colour.\n**Test by hand:** nothing.\n\n## ${day(3)} — AL-8\n\nOlder.\n`,
      },
      // BL-35: a heading with no batch and no IDs shows the heading, cut at a word.
      beta: { ...BATCH_FILES.beta, 'REPORTS.md': `# Reports — beta\n\n## ${day(1)} — Moved the tests around and fixed the flaky marquee check in the end-to-end suite\n\nA long report text that must not be in the row.\n` },
    };
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await batchData(files) }));
    await page.goto('/');
    const part = page.getByTestId('last-sessions');
    await expect(part.locator('h2')).toHaveText('Last sessions 2');
    // BL-35: its own box, right under the number strip and above the lanes; not inside "Your turn".
    const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
    expect(await y('strip')).toBeLessThan(await y('last-sessions'));
    expect(await y('last-sessions')).toBeLessThan(await y('lane-stuck'));
    await expect(page.getByTestId('your-turn').getByTestId('last-sessions')).toHaveCount(0);
    const rows = part.getByTestId('report-row');
    await expect(rows).toHaveCount(2); // gamma, delta have no REPORTS.md: no row
    const row = rows.first();
    await expect(row).toHaveAttribute('data-repo', 'alpha');
    await expect(row).toContainText('today');
    await expect(row).toContainText('Batch A');
    await expect(row.getByTestId('report-ids')).toHaveText('AL-9, AL-1');
    await expect(row.getByTestId('report-still')).toHaveText('Still to build: AL-1');
    // One line each, no report text in the row; a heading with no batch or IDs shows itself, cut at a word.
    await expect(row.locator('summary')).not.toContainText('Shipped thing');
    await expect(row.getByTestId('report-heading')).toHaveCount(0);
    const beta = rows.nth(1);
    await expect(beta).toContainText('yesterday');
    await expect(beta.getByTestId('report-heading')).toHaveText('Moved the tests around and fixed the flaky marquee check in…');
    await expect(beta.locator('summary')).not.toContainText('must not be in the row');
    for (const w of [1440, 700]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const r of [row, beta]) expect((await r.locator('summary').boundingBox())!.height).toBeLessThan(30);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    const text = row.getByTestId('report-text');
    await expect(text).toBeHidden();
    await row.locator('summary').click();
    await expect(text).toBeVisible();
    await expect(text).toContainText('Blocked: AL-1 needs a colour.\nTest by hand: nothing.');
    await expect(text).not.toContainText('**');
    // A shipped ID links to its card: the search for that code.
    await row.getByTestId('report-id-link').click();
    await expect(page).toHaveURL(/q=AL-9/);
    await expect(page.getByTestId('code-box')).toContainText('Shipped thing');
    expect(errors).toEqual([]);
  });

  test('no project has a report: one plain line, no rows, no error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await batchData() }));
    await page.goto('/');
    await expect(page.getByTestId('last-sessions-empty')).toHaveText('No chat wrote a report in the last 7 days.');
    await expect(page.getByTestId('report-row')).toHaveCount(0);
    await expect(page.locator('.warning.banner')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
