// BL-25: batches on the home page and the Build order page, against the built site with GitHub mocked.
import { expect, test, type Page } from '@playwright/test';
import { BATCH_FILES, GAUNTLET_FILES, batchData } from '../tests/batch-fixtures';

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
    await expect(heads.nth(1)).toContainText('2nd');
    await expect(heads.nth(2)).toContainText('Not in a batch yet · gets its own session');
    // BL-43: one plain line under that heading, and only there; the old words are gone.
    await expect(alpha.getByTestId('batch-note')).toHaveText(['Nobody picked a batch for this one. Pick one with the button on the right, or leave it and it is built by itself.']);
    await expect(alpha.getByTestId('batch').nth(2).getByTestId('batch-note')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/no batch yet|built alone|(no batch)/i);
    // Items sit under their batch, in file order.
    const ids = (n: number) => alpha.getByTestId('batch').nth(n).locator('summary .id').allTextContents();
    expect(await ids(0)).toEqual(['AL-1', 'AL-2']);
    expect(await ids(1)).toEqual(['AL-4']);
    expect(await ids(2)).toEqual(['AL-5']);
    // The next session's batch is drawn stronger; the no-letter one is amber.
    const border = (n: number) => alpha.getByTestId('batch').nth(n).evaluate((e) => getComputedStyle(e).borderTopColor);
    expect(await border(0)).toBe('rgb(78, 161, 255)');
    expect(await alpha.getByTestId('batch').nth(2).locator('.batch-name').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(232, 176, 75)');

    // BL-36: the button says the short text; it copies the batch and its IDs too.
    await expect(heads.nth(0).getByTestId('copy-message')).toHaveText('Build the backlog.');
    await heads.nth(0).getByTestId('copy-message').click();
    await expect(heads.nth(0).getByTestId('copy-message')).toHaveText('Copied');
    expect(await clipboard(page)).toBe('Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. If you read a different top batch or different items on main, build nothing and tell me the difference.');
    await expect(heads.nth(1).getByTestId('copy-message')).toHaveText('Build Batch B.');
    await heads.nth(1).getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build Batch B. BacklogKit says Batch B is AL-4. If you read different items on main, build nothing and tell me the difference.');
    await heads.nth(2).getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build AL-5. BacklogKit says AL-5 is built alone (no batch). If you read different items on main, build nothing and tell me the difference.');
  });

  test('BL-86: "Copy: build every batch" copies one message for all of them; a repo with one waiting batch has no such button', async ({ page }) => {
    const only = { 'FEATURE_BACKLOG.md': '## Ready\n\n### EP-1 — One\n**In short:** One.\n**Batch:** A\nText.\n' };
    const data = await batchData({ ...BATCH_FILES, epsilon: only });
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const repo = (r: string) => page.getByTestId('lane-next').locator(`[data-testid="next-project"][data-repo="${r}"]`);
    const button = repo('alpha').getByTestId('copy-chain');
    await expect(button).toHaveText('Copy: build every batch');
    await expect(button).toHaveAttribute('title', /^A Claude Code chat cannot open another chat\. It can start a helper/);
    await button.click();
    await expect(button).toHaveText('Copied');
    expect(await clipboard(page)).toMatch(/^Build these batches one after another: Batch A: AL-1, AL-2\. Batch B: AL-4\. AL-5 \(in no batch, built by itself\)\. Left out because they are stuck: AL-3 \(Batch B\)\. For each one start a fresh sub-agent /);
    await expect(repo('epsilon').getByTestId('copy-message')).toHaveCount(1);
    await expect(repo('epsilon').getByTestId('copy-chain')).toHaveCount(0);
  });

  test('a stuck Ready item shows its batch; the Build order page tags Ready items and not Held ones', async ({ page }) => {
    await page.goto('/');
    const stuck = page.getByTestId('turn-answer').getByTestId('stuck-card').filter({ hasText: 'AL-3' }); // it asks the owner something (BL-33)
    await expect(stuck.getByTestId('batch-tag')).toHaveText('Batch B');

    await page.getByTestId('where-order').click();
    const row = (id: string) => page.locator(`[data-testid="order-row"][data-id="${id}"]`);
    await expect(row('AL-1').getByTestId('batch-tag')).toHaveText('Batch A');
    await expect(row('AL-5').getByTestId('batch-tag')).toHaveText('Not in a batch yet');
    await expect(row('AL-6')).toBeVisible();
    await expect(row('AL-6').getByTestId('batch-tag')).toHaveCount(0);
  });
});

test.describe('Your turn: Run these (BL-26, BL-33)', () => {
  test.skip(live, 'local only');

  test('rows, copy, "Nothing to run yet", and the Started tick (kept on reload, gone with its batch)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const data = await batchData();
    let served = data;
    await page.route('**/api/projects', (r) => r.fulfill({ json: served }));
    await page.goto('/');
    await expect(page.getByTestId('your-turn').locator('h2')).toHaveText('Your turn');
    const box = page.getByTestId('turn-run');
    await expect(box.locator('h3').first()).toHaveText('Run these (1)');
    // It sits above the lanes, below "Answer these".
    const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
    expect(await y('turn-answer')).toBeLessThan(await y('turn-run'));
    expect(await y('turn-run')).toBeLessThan(await y('lane-stuck'));
    await expect(page.getByTestId('turn-answer').locator('h3')).toHaveText('Answer these (2)');
    await expect(page.getByTestId('turn-answer').getByTestId('stuck-card').locator('summary .id')).toHaveText(['AL-3', 'GA-1']);

    const row = box.getByTestId('session-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('alpha');
    await expect(row).toContainText('Batch A');
    await expect(row.getByTestId('session-ids')).toHaveText('AL-1, AL-2');
    await expect(row.getByTestId('session-time')).toHaveText('about 30–40 min');
    await expect(row.getByTestId('session-unblocks')).toHaveText('Unblocks: beta BE-2');
    await expect(row.getByTestId('session-item').first()).toBeHidden();
    await row.locator('summary').click();
    await expect(row.getByTestId('session-item')).toHaveText(['AL-1 First of A in plain words.', 'AL-2 Second of A in plain words.']);

    await expect(row.getByTestId('copy-message')).toHaveText('Build the backlog.');
    await row.getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build the backlog. BacklogKit says the top batch is Batch A: AL-1, AL-2. If you read a different top batch or different items on main, build nothing and tell me the difference.');

    const waiting = box.getByTestId('sessions-waiting');
    await expect(waiting.getByTestId('waiting-project')).toHaveCount(2);
    await expect(waiting.locator('[data-repo="beta"]').getByTestId('waiting-reason')).toHaveText([
      'BE-1 waits for alpha AL-4 → run alpha Batch B first',
      'BE-2 waits for alpha AL-1 → run alpha Batch A first',
    ]);
    await expect(waiting.locator('[data-repo="gamma"]').getByTestId('waiting-reason')).toHaveText('GA-1 needs your answer' + 'Go to it');
    await expect(waiting.locator('[data-repo="delta"]')).toHaveCount(0);

    // Started: greyed, says when, survives a reload.
    await row.getByTestId('started').check();
    await expect(row).toHaveClass(/is-started/);
    expect(Number(await row.evaluate((e) => getComputedStyle(e).opacity))).toBeLessThan(1);
    await expect(row.getByTestId('started-at')).toHaveText(/^Started \d\d:\d\d$/);
    await page.reload();
    await expect(page.getByTestId('session-row')).toHaveClass(/is-started/);

    // Batch A built: AL-1 and AL-2 leave the backlog, so the tick is gone; Batch B is next.
    served = structuredClone(data);
    served.projects.find((p) => p.repo === 'alpha')!.planned[0]!.items.splice(0, 2);
    await page.reload();
    await expect(page.getByTestId('session-row')).toContainText('Batch B');
    await expect(page.getByTestId('session-row')).not.toHaveClass(/is-started/);
    expect(await page.evaluate(() => localStorage.getItem('backlogkit.sessions.started'))).toBe('{}');
  });

  test('with nothing planned anywhere each part says so in one line', async ({ page }) => {
    const data = await batchData();
    for (const p of data.projects) p.planned = [];
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    await expect(page.getByTestId('sessions-empty')).toHaveText('Nothing to run yet.');
    await expect(page.getByTestId('answers-empty')).toHaveText('No questions for you.');
    await expect(page.getByTestId('sessions-waiting')).toHaveCount(0);
  });
});

test.describe('items ready to go again (BL-31)', () => {
  test.skip(live, 'local only');
  test('the ready item is built with Batch A: A is the next session, in Sessions to run and in Will be built next', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const data = await batchData(GAUNTLET_FILES);
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const row = page.getByTestId('session-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Batch A');
    await expect(row).toContainText('GT-14');
    const g = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="gauntlet"]');
    const heads = g.getByTestId('batch-head');
    await expect(heads.nth(0)).toContainText('Batch A · 1 item');
    await expect(heads.nth(0)).toContainText('Next session');
    await expect(heads.nth(1)).toContainText('Batch C · 1 item');
    await expect(heads.nth(1)).toContainText('2nd');
    const first = g.getByTestId('batch').nth(0).getByTestId('board-item');
    await expect(first).toHaveCount(1);
    await expect(first.locator('summary .id')).toHaveText('GT-14');
    await expect(first.getByTestId('again-tag')).toHaveText('ready to go again');
    // BL-36: the copied text names the ready item, not the ones still blocked.
    await row.getByTestId('copy-message').click();
    expect(await clipboard(page)).toBe('Build the backlog. BacklogKit says the top batch is Batch A: GT-14. If you read a different top batch or different items on main, build nothing and tell me the difference.');
    // It is still in Stuck, under "Ready to go again".
    await expect(page.getByTestId('lane-stuck')).toContainText('GT-14');
  });
});
