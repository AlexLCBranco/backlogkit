// BL-45: at the owner's window size (1909×898) the whole "Will be built next" list is on the first screen, without
// scrolling. Built site, GitHub mocked: 2 chats to run, 9 ready items; then the same with 3 questions for the owner.
import { expect, test, type Page } from '@playwright/test';
import { waitData } from '../tests/wait-fixtures';

const live = !!process.env.LIVE_URL;
const item = (id: string, title: string, batch: string) => `### ${id} — ${title}\n**In short:** ${title} changes.\n**Batch:** ${batch}\nText.\n**Estimate:** build ~20 min · suite ~3 min\n`;
const question = (id: string) => `### ${id} — Needs a choice\n**In short:** Something waits for you.\nBlocked: should ${id} be blue or green?\n`;
const backlog = (items: string[], questions: string[] = []) => `# Feature backlog\n\n## Ready\n\n${[...questions, ...items].join('\n')}\n## Held\n`;
const ONE = ['ON-1 Home tidy A', 'ON-2 Home tidy B', 'ON-3 Search speed B', 'ON-4 Card colours C', 'ON-5 Footer links C'].map((s) => s.split(' '));
const TWO = ['TW-1 Calendar week A', 'TW-2 Calendar month A', 'TW-3 Reminders B', 'TW-4 Export file B'].map((s) => s.split(' '));
const items = (rows: string[][]) => rows.map(([id, ...rest]) => item(id!, rest.slice(0, -1).join(' '), rest.at(-1)!));
const files = (qs: number) => ({
  oneapp: { 'FEATURE_BACKLOG.md': backlog(items(ONE), Array.from({ length: qs }, (_, n) => question(`ON-${10 + n}`))) },
  twoapp: { 'FEATURE_BACKLOG.md': backlog(items(TWO)) },
});

async function open(page: Page, qs: number) {
  const data = await waitData(files(qs));
  await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
  await page.setViewportSize({ width: 1909, height: 898 });
  await page.goto('/');
  await expect(page.getByTestId('next-up-row')).not.toHaveCount(0);
  await expect(page.getByTestId('session-row')).toHaveCount(2);
}

test.describe('Home: "Will be built next" on the first screen (BL-45)', () => {
  test.skip(live, 'local only');

  test('2 chats to run, no questions, 9 ready items: the last one is inside the window without scrolling', async ({ page }) => {
    await open(page, 0);
    await expect(page.getByTestId('answers-empty')).toHaveText('No questions for you.');
    const rows = page.getByTestId('next-up-row');
    await expect(rows).toHaveCount(9);
    await expect(page.getByTestId('next-up-more')).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const last = (await rows.last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(898);
    // Each "Run these" row is one line.
    for (const r of await page.getByTestId('session-row').all()) expect((await r.boundingBox())!.height).toBeLessThan(40);
    // The numbers come after the list, as one thin line.
    const strip = page.getByTestId('strip').locator('button');
    const tops = new Set(await strip.evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top))));
    expect(tops.size).toBe(1);
    expect((await page.getByTestId('strip').boundingBox())!.y).toBeGreaterThan(last.y);
  });

  test('3 questions: "Your turn" grows, and the list still starts on the first screen', async ({ page }) => {
    await open(page, 3);
    await expect(page.getByTestId('turn-answer').locator('h3')).toContainText('Answer these (3)');
    const head = (await page.getByTestId('next-up').locator('h2').boundingBox())!;
    const first = (await page.getByTestId('next-up-row').first().boundingBox())!;
    expect(first.y + first.height).toBeLessThanOrEqual(898);
    expect(head.y).toBeGreaterThan((await page.getByTestId('your-turn').boundingBox())!.y);
    // What does not fit is behind "+ n more"; nothing below the window is listed.
    const more = page.getByTestId('next-up-more');
    if (await more.count()) {
      const shown = await page.getByTestId('next-up-row').count();
      await expect(more).toHaveText(`+ ${9 - shown} more`);
      await more.click();
      await expect(page.getByTestId('next-up-row')).toHaveCount(9);
    } else await expect(page.getByTestId('next-up-row')).toHaveCount(9);
  });

  test('a click on an ID opens that item', async ({ page }) => {
    await open(page, 0);
    await page.getByTestId('next-up-id').first().click();
    await expect(page).toHaveURL(/q=/);
    await expect(page.getByTestId('next-up')).toHaveCount(0); // a search shows the item, not the list
  });
});
