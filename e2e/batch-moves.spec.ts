// BL-27: changing an item's batch from the site, against the built site with GitHub and /api/move mocked (the mock
// runs the real text edit, lib/moves.mjs).
import { expect, test, type Page } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';
import { setBatch } from '../lib/moves.mjs';

const live = !!process.env.LIVE_URL;

/** The site with moves on and the owner unlocked; GitHub's alpha backlog changes with every move. */
async function ownerSite(page: Page) {
  let backlog = BATCH_FILES.alpha['FEATURE_BACKLOG.md'];
  const history: string[] = [];
  const sent: Record<string, unknown>[] = [];
  const data = async () => ({ ...(await batchData({ ...BATCH_FILES, alpha: { 'FEATURE_BACKLOG.md': backlog } })), canMove: true });
  const alphaUpdate = async () => {
    const p = (await data()).projects.find((x) => x.repo === 'alpha')!;
    return { repo: 'alpha', planned: p.planned, ideas: p.ideas, counts: p.counts };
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
      const out = setBatch({ backlog, id: body.id, batch: body.batch });
      history.push(backlog);
      backlog = out.backlog;
      return r.fulfill({ json: { ok: true, message: out.message, updates: [await alphaUpdate()], undo: { repo: 'alpha', before: `c${history.length - 1}`, after: `c${history.length}` } } });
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
    await expect(menu.locator('[data-batch="none"]')).toContainText('Built alone (no batch)');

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
