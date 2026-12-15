// BL-27 / BL-28: changing an item's batch and the batches' order from the site, against the built site with GitHub and /api/move mocked (the mock
// runs the real text edit, lib/moves.mjs).
import { expect, test, type Page } from '@playwright/test';
import { BATCH_FILES, batchData, orderFile } from '../tests/batch-fixtures';
import { fixBatch, orderBatch, setBatch } from '../lib/moves.mjs';

const live = !!process.env.LIVE_URL;

/** The site with moves on and the owner unlocked; GitHub's backlog of `repo` changes with every move. */
async function ownerSite(page: Page, repo = 'alpha', files: Record<string, Record<string, string>> = BATCH_FILES) {
  let backlog = files[repo]!['FEATURE_BACKLOG.md']!;
  const history: string[] = [];
  const sent: Record<string, unknown>[] = [];
  const data = async () => ({ ...(await batchData({ ...files, [repo]: { 'FEATURE_BACKLOG.md': backlog } })), canMove: true });
  const alphaUpdate = async () => {
    const p = (await data()).projects.find((x) => x.repo === repo)!;
    return { repo, planned: p.planned, ideas: p.ideas, counts: p.counts };
  };
  await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.route('**/api/projects', async (r) => r.fulfill({ json: await data() }));
  await page.route('**/api/move', async (r) => {
    const body = r.request().postDataJSON();
    if (body.action === 'check') return r.fulfill({ json: { ok: true } });
    sent.push(body);
    if (body.action === 'undo') {
      if (body.after !== `c${history.length}`) return r.fulfill({ status: 409, json: { error: 'changed' } });
      backlog = history.pop()!;
      return r.fulfill({ json: { ok: true, message: 'Undone: the backlog is back as it was.', updates: [await alphaUpdate()] } });
    }
    try {
      const out =
        body.action === 'batch-order'
          ? orderBatch({ backlog, batch: body.batch, to: body.to })
          : body.action === 'batch-fix'
            ? { warnings: [], ...fixBatch({ backlog, batch: body.batch, fix: body.fix }) }
            : { warnings: [], ...setBatch({ backlog, id: body.id, batch: body.batch }) };
      history.push(backlog);
      backlog = out.backlog;
      const message = [out.message, ...out.warnings].join('\n');
      return r.fulfill({ json: { ok: true, message, updates: [await alphaUpdate()], undo: { repo, before: `c${history.length - 1}`, after: `c${history.length}` } } });
    } catch (e) {
      return r.fulfill({ status: 409, json: { error: (e as Error).message } });
    }
  });
  return { sent, backlog: () => backlog };
}

const alphaBatches = (page: Page) =>
  page
    .getByTestId('lane-next')
    .locator('[data-testid="next-project"][data-repo="alpha"] [data-testid="batch"]')
    .evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.batch || '-'}: ${[...e.querySelectorAll('summary .id')].map((x) => x.textContent).join(' ')}`));

test.describe('change an item\'s batch (BL-27)', () => {
  test.skip(live, 'local only');

  test('the menu moves the card under its new batch with a message; Undo puts it back', async ({ page }) => {
    const { sent, backlog } = await ownerSite(page);
    const before = backlog();
    await page.goto('/');
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-1 AL-2', 'B: AL-4', '-: AL-5']);
    const card = page.getByTestId('lane-next').getByTestId('board-item').filter({ has: page.locator('summary .id', { hasText: /^AL-1$/ }) });
    await card.getByTestId('batch-menu-button').click();
    const menu = card.getByTestId('batch-menu');
    await expect(menu).toBeVisible();
    await expect(card).not.toHaveAttribute('open'); // the card did not open
    await expect(menu.getByTestId('batch-choice')).toHaveCount(4);
    await expect(menu.locator('[data-batch="A"]')).toContainText('Batch A · 2 items · AL-1 is here now');
    await expect(menu.locator('[data-batch="A"]')).toBeDisabled();
    await expect(menu.locator('[data-batch="B"]')).toContainText('Batch B · 2 items');
    await expect(menu.locator('[data-batch="B"]')).toContainText('AL-3 Stuck in B · AL-4 Open in B');
    await expect(menu.locator('[data-batch="new"]')).toContainText('New batch');
    await expect(menu.locator('[data-batch="none"]')).toContainText('On its own (not in a batch)');

    await menu.locator('[data-batch="B"]').click();
    await expect(page.getByTestId('notice')).toContainText('AL-1 is now in Batch B.');
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-2', 'B: AL-4 AL-1', '-: AL-5']);
    expect(sent).toEqual([{ action: 'batch', repo: 'alpha', id: 'AL-1', batch: 'B' }]);
    expect(backlog()).toContain('### AL-1 — First of A\n**In short:** First of A in plain words.\n**Batch:** B\n');

    await page.getByTestId('undo').click();
    await expect(page.getByTestId('notice')).toContainText('Undone: the backlog is back as it was.');
    await expect(page.getByTestId('undo')).toHaveCount(0);
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-1 AL-2', 'B: AL-4', '-: AL-5']);
    expect(backlog()).toBe(before);

    // "New batch" and Escape closes the menu without a move.
    await card.getByTestId('batch-menu-button').click();
    await page.keyboard.press('Escape');
    await expect(card.getByTestId('batch-menu')).toHaveCount(0);
    await card.getByTestId('batch-menu-button').click();
    await card.locator('[data-batch="new"]').click();
    await expect(page.getByTestId('notice')).toContainText('AL-1 is now in a new batch, Batch C.');
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-2', 'B: AL-4', '-: AL-5', 'C: AL-1']);
  });

  test('dragging a card onto another batch sends the same move', async ({ page }) => {
    const { sent } = await ownerSite(page);
    await page.goto('/');
    const lane = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="alpha"]');
    const al5 = lane.getByTestId('board-item').filter({ has: page.locator('summary .id', { hasText: /^AL-5$/ }) });
    await expect(al5).toHaveAttribute('draggable', 'true');
    await al5.dragTo(lane.locator('[data-testid="batch"][data-batch="A"] [data-testid="batch-head"]'));
    await expect(page.getByTestId('notice')).toContainText('AL-5 is now in Batch A.');
    expect(sent).toEqual([{ action: 'batch', repo: 'alpha', id: 'AL-5', batch: 'A' }]);
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-1 AL-2 AL-5', 'B: AL-4']);
  });

  test('the Build order page has the same menu; locked, the plain tag stays', async ({ page }) => {
    const { sent } = await ownerSite(page);
    await page.goto('/#/order');
    const row = (id: string) => page.locator(`[data-testid="order-row"][data-id="${id}"]`);
    await expect(row('AL-5').getByTestId('batch-menu-button')).toHaveText('Pick a batch ▾'); // BL-43
    await expect(page.locator('body')).not.toContainText(/no batch yet|built alone|(no batch)/i);
    await row('AL-5').getByTestId('batch-menu-button').click();
    await row('AL-5').locator('[data-batch="B"]').click();
    await expect(page.getByTestId('notice')).toContainText('AL-5 is now in Batch B.');
    await expect(row('AL-5').getByTestId('batch-menu-button')).toHaveText('Batch B ▾');
    expect(sent).toEqual([{ action: 'batch', repo: 'alpha', id: 'AL-5', batch: 'B' }]);
    await expect(row('AL-6').getByTestId('batch-menu-button')).toHaveCount(0); // Held: no batch

    await page.getByTestId('owner').click(); // lock
    await expect(row('AL-5').getByTestId('batch-menu-button')).toHaveCount(0);
    await expect(row('AL-5').getByTestId('batch-tag')).toHaveText('Batch B');
  });
});

test.describe('choose which batch runs next (BL-28)', () => {
  test.skip(live, 'local only');
  const FILES = { demo: { 'FEATURE_BACKLOG.md': orderFile(['DM-1', 'DM-2', 'DM-3', 'DM-4', 'DM-7', 'DM-5']) } };
  const heads = (page: Page) =>
    page
      .getByTestId('lane-next')
      .locator('[data-testid="batch-head"]')
      .evaluateAll((els) => els.map((e) => `${e.querySelector('.batch-name')!.textContent} | ${e.querySelector('[data-testid="batch-place"]')!.textContent}`));

  test('"Run this next" puts a batch first; its copy text and the Sessions row follow; Undo restores', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { sent } = await ownerSite(page, 'demo', FILES);
    await page.goto('/');
    await expect.poll(() => heads(page)).toEqual(['Batch A · 2 items | Next session', 'Batch B · 1 item | 2nd', 'Batch C · 1 item | 3rd', 'Not in a batch yet · gets its own session | 4th']);
    const head = (letter: string) => page.getByTestId('lane-next').locator(`[data-testid="batch"][data-batch="${letter}"] [data-testid="batch-head"]`);
    await expect(head('A').getByTestId('run-next')).toHaveCount(0); // already first
    await expect(head('A').getByTestId('batch-up')).toBeDisabled();
    await expect(page.getByTestId('lane-next').locator('[data-testid="batch"][data-batch=""] [data-testid="batch-down"]')).toBeDisabled();

    await head('C').getByTestId('run-next').click();
    await expect(page.getByTestId('notice')).toContainText('Batch C runs next.');
    expect(sent).toEqual([{ action: 'batch-order', repo: 'demo', batch: 'C', to: 'top' }]);
    await expect.poll(() => heads(page)).toEqual(['Batch C · 1 item | Next session', 'Batch A · 2 items | 2nd', 'Batch B · 1 item | 3rd', 'Not in a batch yet · gets its own session | 4th']);
    await head('C').getByTestId('copy-message').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Build the backlog. BacklogKit says the top batch is Batch C: DM-7. If you read a different top batch or different items on main, build nothing and tell me the difference.');
    await head('A').getByTestId('copy-message').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Build Batch A. BacklogKit says Batch A is DM-1, DM-2. If you read different items on main, build nothing and tell me the difference.');
    await expect(page.getByTestId('session-row')).toContainText('Batch C');
    await expect(page.getByTestId('session-row').getByTestId('session-ids')).toHaveText('DM-7');

    await page.getByTestId('undo').click();
    await expect(page.getByTestId('notice')).toContainText('Undone');
    await expect.poll(() => heads(page)).toEqual(['Batch A · 2 items | Next session', 'Batch B · 1 item | 2nd', 'Batch C · 1 item | 3rd', 'Not in a batch yet · gets its own session | 4th']);
    await expect(page.getByTestId('session-row')).toContainText('Batch A');
  });

  test('moving a batch above what it waits for warns in plain words; the move still happens; ▼ moves one place', async ({ page }) => {
    const { sent } = await ownerSite(page, 'demo', FILES);
    await page.goto('/');
    const head = (letter: string) => page.getByTestId('lane-next').locator(`[data-testid="batch"][data-batch="${letter}"] [data-testid="batch-head"]`);
    await head('B').getByTestId('batch-up').click();
    await expect(page.getByTestId('notice')).toHaveText(/Batch B runs next\.\s*DM-3 waits for DM-1 \(Batch A\)\. It will be skipped if Batch B runs first\./);
    await expect.poll(() => heads(page)).toEqual(['Batch B · 1 item | Next session', 'Batch A · 2 items | 2nd', 'Batch C · 1 item | 3rd', 'Not in a batch yet · gets its own session | 4th']);
    await head('C').getByTestId('batch-down').click();
    await expect(page.getByTestId('notice')).toContainText('Batch C is now 4th.');
    await expect.poll(() => heads(page)).toEqual(['Batch B · 1 item | Next session', 'Batch A · 2 items | 2nd', 'Not in a batch yet · gets its own session | 3rd', 'Batch C · 1 item | 4th']);
    expect(sent).toEqual([{ action: 'batch-order', repo: 'demo', batch: 'B', to: 'up' }, { action: 'batch-order', repo: 'demo', batch: 'C', to: 'down' }]);
  });

  test('BL-49: a move GitHub did not keep leaves the old order, the old copy text and a red "Not saved" line; a reload shows main', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { sent } = await ownerSite(page, 'demo', FILES);
    const NOT_SAVED = 'Not saved: GitHub still has the old order. Nothing changed. Try again. (Why: demo main is still at 08e65f9)';
    let answer: 'error' | 'no-lists' = 'error';
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      // no-lists: an answer that says ok but carries no new lists is never shown as saved either
      return answer === 'error' ? r.fulfill({ status: 409, json: { error: NOT_SAVED } }) : r.fulfill({ json: { ok: true, message: 'Batch C runs next.' } });
    });
    await page.goto('/');
    const before = ['Batch A · 2 items | Next session', 'Batch B · 1 item | 2nd', 'Batch C · 1 item | 3rd', 'Not in a batch yet · gets its own session | 4th'];
    await expect.poll(() => heads(page)).toEqual(before);
    const head = (letter: string) => page.getByTestId('lane-next').locator(`[data-testid="batch"][data-batch="${letter}"] [data-testid="batch-head"]`);
    const copied = async (letter: string) => {
      await head(letter).getByTestId('copy-message').click();
      return page.evaluate(() => navigator.clipboard.readText());
    };
    const copyA = await copied('A');
    const copyC = await copied('C');
    expect(copyA).toContain('top batch is Batch A');

    await head('C').getByTestId('run-next').click();
    const notice = page.getByTestId('notice');
    await expect(notice).toHaveText(new RegExp(`^${NOT_SAVED.replace(/[.()]/g, '\\$&')}`));
    await expect(notice).toHaveClass(/notice-error/);
    await expect(notice).toHaveAttribute('role', 'alert');
    await expect(notice.getByTestId('undo')).toHaveCount(0);
    await expect.poll(() => heads(page)).toEqual(before);
    expect(await copied('A')).toBe(copyA);
    expect(await copied('C')).toBe(copyC);
    await expect(page.getByTestId('session-row')).toContainText('Batch A');

    answer = 'no-lists';
    await head('B').getByTestId('batch-up').click();
    await expect(notice).toContainText('Not saved');
    await expect(notice).toHaveClass(/notice-error/);
    await expect(notice.getByTestId('undo')).toHaveCount(0);
    await expect.poll(() => heads(page)).toEqual(before);
    expect(sent.map((s) => s.batch)).toEqual(['C', 'B']);

    await page.reload(); // the page always opens with the order on main
    await expect.poll(() => heads(page)).toEqual(before);
  });

  test('locked: no order buttons', async ({ page }) => {
    await ownerSite(page, 'demo', FILES);
    await page.addInitScript(() => localStorage.removeItem('backlogkit.owner'));
    await page.goto('/');
    await expect(page.getByTestId('batch-head')).toHaveCount(4);
    await expect(page.getByTestId('run-next')).toHaveCount(0);
    await expect(page.getByTestId('batch-up')).toHaveCount(0);
  });
});

// BL-29: a batch too big for one chat, or in two places, says so with the button that fixes it.
const fixItem = (id: string, l: string) => `### ${id} — Title ${id}\n**In short:** ${id} in plain words.\n**Batch:** ${l}\nText.\n`;
const FIX_FILES = {
  ...BATCH_FILES,
  alpha: {
    'FEATURE_BACKLOG.md': [
      '## Ready\n',
      ...['AL-1', 'AL-2', 'AL-3', 'AL-4', 'AL-5'].map((id) => fixItem(id, 'A')),
      fixItem('AL-6', 'B'),
      fixItem('AL-7', 'C'),
      fixItem('AL-8', 'B'),
    ].join('\n'),
  },
};

test.describe('batch warnings (BL-29)', () => {
  test.skip(live, 'local only');

  test('"Too big for one chat": Split in two fixes it, on the heading and the Sessions row; Undo brings it back', async ({ page }) => {
    const { sent } = await ownerSite(page, 'alpha', FIX_FILES);
    await page.goto('/');
    const head = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="alpha"] [data-testid="batch"][data-batch="A"]');
    await expect(head.getByTestId('warn-too-big')).toHaveText(/Too big for one chat: Batch A has 5 items\. One chat should build 2 to 4\./);
    const row = page.locator('[data-testid="session-row"][data-repo="alpha"]');
    await expect(row.getByTestId('warn-too-big')).toBeVisible();
    await row.getByTestId('fix-split').click();
    await expect(page.getByTestId('notice')).toContainText('Batch A is split in two: Batch A has AL-1, AL-2, AL-3; Batch D has AL-4, AL-5.');
    expect(sent.at(-1)).toEqual({ action: 'batch-fix', repo: 'alpha', batch: 'A', fix: 'split' });
    await expect(page.getByTestId('warn-too-big')).toHaveCount(0);
    await expect.poll(() => alphaBatches(page)).toEqual(['A: AL-1 AL-2 AL-3', 'D: AL-4 AL-5', 'B: AL-6 AL-8', 'C: AL-7']);
    await page.getByTestId('undo').click();
    await expect(head.getByTestId('warn-too-big')).toBeVisible();
  });

  test('"Batch B is in two places": Put together fixes it; Undo brings it back', async ({ page }) => {
    await ownerSite(page, 'alpha', FIX_FILES);
    await page.goto('/');
    const b = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="alpha"] [data-testid="batch"][data-batch="B"]');
    await expect(b.getByTestId('warn-split')).toHaveText(/Batch B is in two places: its items are not next to each other in the list\./);
    await b.getByTestId('fix-together').click();
    await expect(page.getByTestId('notice')).toContainText('Batch B is in one place again.');
    await expect(page.getByTestId('warn-split')).toHaveCount(0);
    await page.getByTestId('undo').click();
    await expect(b.getByTestId('warn-split')).toBeVisible();
  });

  test('locked: the warning shows and says how to fix it, with no button', async ({ page }) => {
    await page.route('**/api/projects', async (r) => r.fulfill({ json: { ...(await batchData(FIX_FILES)), canMove: true } }));
    await page.goto('/');
    const head = page.getByTestId('lane-next').locator('[data-testid="next-project"][data-repo="alpha"] [data-testid="batch"][data-batch="A"]');
    await expect(head.getByTestId('warn-too-big')).toBeVisible();
    await expect(head.getByTestId('batch-warnings')).toContainText('Press “Owner” at the top to fix it with one click.');
    await expect(page.getByTestId('fix-split')).toHaveCount(0);
  });
});
