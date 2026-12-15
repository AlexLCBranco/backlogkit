// BL-50: Home opens on the real "Will be built next" section (batch boxes, copy buttons): its heading and the first
// batch box's copy button are on the first screen, without scrolling. Above it only the search box and one "Your turn"
// line (none when there is nothing). BL-45's one-line list is gone. Built site, GitHub mocked.
import { expect, test, type Page } from '@playwright/test';
import { waitData } from '../tests/wait-fixtures';

const live = !!process.env.LIVE_URL;
const item = (id: string, title: string, batch: string) => `### ${id} — ${title}\n**In short:** ${title} changes.\n**Batch:** ${batch}\nText.\n**Estimate:** build ~20 min · suite ~3 min\n`;
const question = (id: string) => `### ${id} — Needs a choice\n**In short:** Something waits for you.\nBlocked: should ${id} be blue or green?\n`;
const backlog = (items: string[], questions: string[] = []) => `# Feature backlog\n\n## Ready\n\n${[...questions, ...items].join('\n')}\n## Held\n`;
const ONE = ['ON-1 Home tidy A', 'ON-2 Home tidy A', 'ON-3 Search speed A', 'ON-4 Card colours B', 'ON-5 Footer links C'].map((s) => s.split(' '));
const TWO = ['TW-1 Calendar week A', 'TW-2 Calendar month A', 'TW-3 Reminders B', 'TW-4 Export file B'].map((s) => s.split(' '));
const items = (rows: string[][]) => rows.map(([id, ...rest]) => item(id!, rest.slice(0, -1).join(' '), rest.at(-1)!));
const files = (qs: number, run = true) => ({
  oneapp: { 'FEATURE_BACKLOG.md': run ? backlog(items(ONE), Array.from({ length: qs }, (_, n) => question(`ON-${10 + n}`))) : backlog([], Array.from({ length: qs }, (_, n) => question(`ON-${10 + n}`))) },
  twoapp: { 'FEATURE_BACKLOG.md': run ? backlog(items(TWO)) : backlog([]) },
});

async function open(page: Page, size: { width: number; height: number }, qs: number, run = true) {
  const data = await waitData(files(qs, run));
  await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.getByTestId('lane-next')).toBeVisible();
}

/** Is the whole box inside the window, with no scrolling? */
async function onScreen(page: Page, testId: string | ReturnType<Page['getByTestId']>, height: number) {
  const el = typeof testId === 'string' ? page.getByTestId(testId).first() : testId;
  const b = (await el.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(height);
}

// 1920×1080 with the bookmarks bar on leaves the owner a 1909×898 page; 1366×768 is the small laptop size.
for (const size of [{ width: 1909, height: 898 }, { width: 1366, height: 768 }]) {
  test.describe(`Home at ${size.width}×${size.height}: "Will be built next" on the first screen (BL-50)`, () => {
    test.skip(live, 'local only');

    for (const qs of [0, 3]) {
      test(`${qs} questions: the heading and the whole top batch box, copy button included, show without scrolling`, async ({ page }) => {
        await open(page, size, qs);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        const lane = page.getByTestId('lane-next');
        await expect(lane.locator('h2')).toContainText('Will be built next');
        await onScreen(page, lane.locator('h2'), size.height);
        const top = lane.getByTestId('next-project').first().locator('.batch-top');
        await expect(top.getByTestId('board-item')).toHaveCount(3);
        await onScreen(page, top, size.height); // its items, "Next session" and its copy button
        await expect(top.getByTestId('batch-place')).toContainText('Next session');
        await onScreen(page, top.getByTestId('batch-head').getByRole('button').first(), size.height);
        // "Your turn" on top is one line: the counts and a link to the whole box under the numbers.
        const line = page.getByTestId('your-turn-line');
        await expect(page.getByTestId('your-turn-counts')).toHaveText(qs ? `${qs} questions for you · 2 chats to run` : '2 chats to run');
        expect((await line.boundingBox())!.height).toBeLessThan(30);
        expect((await line.boundingBox())!.y).toBeLessThan((await lane.boundingBox())!.y);
        // The numbers and the whole "Your turn" box come after the section.
        const after = (await lane.boundingBox())!;
        expect((await page.getByTestId('strip').boundingBox())!.y).toBeGreaterThan(after.y + after.height - 1);
        expect((await page.getByTestId('your-turn').boundingBox())!.y).toBeGreaterThan(after.y + after.height - 1);
        // BL-45's one-line list is gone.
        await expect(page.getByTestId('next-up')).toHaveCount(0);
        await page.screenshot({ path: `test-results/screens/bl50-home-${size.width}-${qs}q.png` });
      });
    }
  });
}

test.describe('Home: the "Your turn" line (BL-50)', () => {
  test.skip(live, 'local only');

  test('with nothing to answer and no chat to run there is no line and no empty band above the section', async ({ page }) => {
    await open(page, { width: 1909, height: 898 }, 0, false);
    await expect(page.getByTestId('your-turn-line')).toHaveCount(0);
    const search = (await page.getByTestId('big-search').boundingBox())!;
    const lane = (await page.getByTestId('lane-next').boundingBox())!;
    expect(lane.y - (search.y + search.height)).toBeLessThanOrEqual(16); // just the normal gap
  });

  test('"Show them" goes to the whole "Your turn" box, with the questions and the chats to run', async ({ page }) => {
    await open(page, { width: 1909, height: 898 }, 2);
    await page.getByTestId('your-turn-go').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.getByTestId('turn-answer').locator('h3')).toContainText('Answer these (2)');
    await expect(page.getByTestId('turn-answer')).toBeInViewport();
  });
});
