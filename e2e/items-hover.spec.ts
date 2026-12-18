// BL-68 / BL-69: resting the mouse on a Run list line, or a Runner page line, shows what its items are. Against the built site, GitHub mocked.
import { expect, test, type Page } from '@playwright/test';
import { batchData } from '../tests/batch-fixtures';
import { runnerStatusText, type RunnerStatus } from '../lib/runner-status.mjs';

const live = !!process.env.LIVE_URL;
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const long = 'You see a much longer sentence here, so the box has to wrap it onto more than one line and still fit inside a small window.';
const FILES = {
  alpha: {
    'FEATURE_BACKLOG.md': [
      '## Ready\n',
      '### AL-1 — First of A\n**In short:** First in plain words.\n**Batch:** A\nText.\n',
      '### AL-2 — Second of A\n**Batch:** A\nNo summary.\n',
      '### AL-4 — Open in B\n**In short:** Fourth in plain words.\n**Batch:** B\nText.\n',
      ...[5, 6, 7, 8].map((n) => `### AL-${n} — Long one ${n}\n**In short:** ${long}\n**Batch:** C\nText.\n`),
    ].join('\n'),
    'BUILT.md': '# Built — alpha\n\n## 2026-12-01\n- AL-3 — Done thing (v1.4.0)\n',
  },
};
const LIST = '# Run list\n\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-3, AL-4\n- alpha Batch D: AL-3\n- alpha Batch E: AL-99\n- alpha Batch C: AL-5, AL-6, AL-7, AL-8\n';
const e = (letter: string, ...ids: string[]) => ({ repo: 'alpha', letter, ids });
const status: RunnerStatus = {
  state: 'running',
  startedAt: ago(30),
  updatedAt: ago(1),
  endedAt: null,
  timeoutMinutes: 180,
  lines: [
    { entry: e('D', 'AL-3'), state: 'built', detail: '1.4.0' },
    { entry: e('A', 'AL-1', 'AL-2'), state: 'building', detail: ago(1) },
    { entry: e('E', 'AL-99'), state: 'skipped', detail: 'gone.' },
    { entry: e('C', 'AL-5', 'AL-6', 'AL-7', 'AL-8'), state: 'waiting', detail: null },
  ],
};

/** The site, owner unlocked, the runner at work; every request is kept. */
async function site(page: Page, path = '/', run = status) {
  const asked: string[] = [];
  await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.route('**/api/projects', async (r) => r.fulfill({ json: { ...(await batchData({ ...FILES, backlogkit: { 'RUN_LIST.md': LIST, 'RUNNER_STATUS.md': runnerStatusText(run) } } as Record<string, Record<string, string>>)), canMove: true } }));
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(path);
  return asked;
}
const box = (page: Page) => page.getByTestId('items-box');
const heads = (page: Page) => box(page).getByTestId('items-box-head');
const texts = (page: Page) => box(page).getByTestId('items-box-text');
async function insideWindow(page: Page) {
  const b = (await box(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(width);
  expect(b.y + b.height).toBeLessThanOrEqual(height);
  return b;
}

test.describe('Hover a Run list line (BL-68)', () => {
  test.skip(live, 'local only');
  const label = (page: Page, n: number) => page.getByTestId('run-list').getByTestId('run-label').nth(n);

  test('each ID with its title and sentence; a dash for none; built already; not in the plan any more; leaving closes it; no request', async ({ page }) => {
    const asked = await site(page);
    const rows = page.getByTestId('run-entry');
    await expect(rows).toHaveCount(5);
    await expect(box(page)).toHaveCount(0);
    const height = (await rows.nth(0).boundingBox())!.height;
    const before = asked.length;
    // the line being built now
    await expect(rows.nth(0).getByTestId('run-mark')).toContainText('building now');
    await label(page, 0).hover();
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await expect(texts(page)).toHaveText(['First in plain words.', '—']);
    expect((await rows.nth(0).boundingBox())!.height).toBe(height);
    await page.mouse.move(1, 1);
    await expect(box(page)).toHaveCount(0);
    // one item of the batch shipped since the list was saved
    await label(page, 1).hover();
    await expect(heads(page)).toHaveText(['AL-3 — built already', 'AL-4 — Open in B']);
    await expect(texts(page)).toHaveText(['Done thing', 'Fourth in plain words.']);
    await page.screenshot({ path: 'test-results/screens/bl68-run-list.png' });
    // a built line, and one that is gone
    await label(page, 2).hover();
    await expect(heads(page)).toHaveText(['AL-3 — built already']);
    await label(page, 3).hover();
    await expect(heads(page)).toHaveText(['AL-99 — not in the plan any more']);
    await expect(texts(page)).toHaveCount(0);
    expect(asked.slice(before)).toEqual([]);
  });

  test('Remove and the arrows do not open it; keyboard focus does, and one box shows at a time', async ({ page }) => {
    await site(page);
    const last = page.getByTestId('run-entry').nth(4);
    for (const b of ['run-up', 'run-remove']) {
      await last.getByTestId(b).hover();
      await expect(last.getByTestId(b)).toHaveAttribute('title', /.+/);
      await expect(box(page)).toHaveCount(0);
    }
    await page.mouse.move(1, 1);
    await label(page, 0).focus();
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await label(page, 3).hover();
    await expect(box(page)).toHaveCount(1);
    await expect(heads(page)).toHaveText(['AL-99 — not in the plan any more']);
    await page.mouse.move(1, 1);
    // Tab goes on to the last line's own buttons: closed
    await label(page, 4).focus();
    await expect(box(page)).toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(last.getByTestId('run-up')).toBeFocused();
    await expect(box(page)).toHaveCount(0);
  });

  test('1366×768: the last line’s box is inside the window, also with the line at the very bottom, and does not cover the line', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await site(page);
    await label(page, 4).hover();
    await expect(heads(page)).toHaveCount(4);
    await insideWindow(page);
    await page.mouse.move(1, 1);
    // a window that ends right under the line
    const l = (await label(page, 4).boundingBox())!;
    await page.setViewportSize({ width: 1366, height: Math.ceil(l.y + l.height + 12) });
    await label(page, 4).hover();
    const b = await insideWindow(page);
    const now = (await label(page, 4).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(now.y);
  });
});

test.describe('Hover a Runner page line (BL-69)', () => {
  test.skip(live, 'local only');
  const row = (page: Page, n: number) => page.getByTestId('runner-row').nth(n);
  const label = (page: Page, n: number) => row(page, n).getByTestId('runner-row-label');

  test('built, building, skipped and waiting lines show the same box; the bar and the words do not; leaving closes it; no request', async ({ page }) => {
    const asked = await site(page, '/#/run');
    await expect(page.getByTestId('runner-row')).toHaveCount(4);
    const before = asked.length;
    await label(page, 0).hover();
    await expect(heads(page)).toHaveText(['AL-3 — built already']);
    await expect(texts(page)).toHaveText(['Done thing']);
    await row(page, 0).getByTestId('runner-row-bar').hover();
    await expect(box(page)).toHaveCount(0);
    await label(page, 1).hover();
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await expect(texts(page)).toHaveText(['First in plain words.', '—']);
    await row(page, 1).getByTestId('runner-row-words').hover();
    await expect(box(page)).toHaveCount(0);
    await label(page, 2).hover();
    await expect(heads(page)).toHaveText(['AL-99 — not in the plan any more']);
    await label(page, 3).hover();
    await expect(heads(page)).toHaveText([5, 6, 7, 8].map((n) => `AL-${n} — Long one ${n}`));
    await expect(texts(page)).toHaveText([long, long, long, long]);
    await page.mouse.move(1, 1);
    await expect(box(page)).toHaveCount(0);
    expect(asked.slice(before)).toEqual([]);
  });

  test('a stopped line shows it too', async ({ page }) => {
    await site(page, '/#/run', { ...status, state: 'ended', endedAt: ago(1), lines: [{ entry: e('A', 'AL-1', 'AL-2'), state: 'stopped', detail: 'It stopped.' }] });
    await label(page, 0).hover();
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
  });

  test('1366×768: the last line’s box is inside the window', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await site(page, '/#/run');
    await label(page, 3).hover();
    await expect(heads(page)).toHaveCount(4);
    await insideWindow(page);
    await page.mouse.move(1, 1);
    const l = (await label(page, 3).boundingBox())!;
    await page.setViewportSize({ width: 1366, height: Math.ceil(l.y + l.height + 12) });
    await label(page, 3).hover();
    await insideWindow(page);
  });
});
