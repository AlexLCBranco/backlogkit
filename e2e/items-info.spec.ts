// BL-73: the "i" button on a Run list line, or a Runner page line, opens what its items are in a panel that pushes the
// lines below down; hovering opens nothing. Against the built site, GitHub mocked.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { batchData } from '../tests/batch-fixtures';
import { parseRunList, runListText } from '../lib/run-list.mjs';
import { runnerStatusText, type RunnerStatus } from '../lib/runner-status.mjs';

const live = !!process.env.LIVE_URL;
// The clock is fixed at noon (see run-status.spec.ts).
const NOW = new Date('2026-12-17T12:00:00');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const long = 'You see a much longer sentence here, so the panel has to wrap it onto more than one line when the window is small.';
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

/** The site, owner unlocked, the runner at work (or no run: null); the run list is kept by the mock; every request is kept. */
async function site(page: Page, path = '/', run: RunnerStatus | null = status) {
  const asked: string[] = [];
  let list = LIST;
  await page.clock.install({ time: NOW });
  await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.route('**/api/projects', async (r) => {
    const own: Record<string, string> = { 'RUN_LIST.md': list, ...(run ? { 'RUNNER_STATUS.md': runnerStatusText(run) } : {}) };
    await r.fulfill({ json: { ...(await batchData({ ...FILES, backlogkit: own } as Record<string, Record<string, string>>)), canMove: true } });
  });
  await page.route('**/api/move', async (r) => {
    const body = r.request().postDataJSON();
    if (body.action === 'check') return r.fulfill({ json: { ok: true } });
    if (body.action !== 'run-list') return r.fulfill({ status: 409, json: { error: 'unexpected' } });
    list = runListText(parseRunList(body.lines.join('\n')).entries);
    return r.fulfill({ json: { ok: true, message: body.note, updates: [], runList: parseRunList(list).entries } });
  });
  page.on('request', (r) => asked.push(r.url()));
  await page.goto(path);
  return asked;
}
const box = (page: Page) => page.getByTestId('items-box');
const heads = (page: Page) => box(page).getByTestId('items-box-head');
const texts = (page: Page) => box(page).getByTestId('items-box-text');
const info = (row: Locator) => row.getByRole('button', { name: 'What is in this batch', exact: true });
const rect = async (l: Locator) => (await l.boundingBox())!;

/** The open panel is inside its own line, as wide as it, under its text, and the next line starts below the panel. */
async function pushesDown(page: Page, row: Locator, next: Locator) {
  await expect(row.getByTestId('items-box')).toHaveCount(1);
  const [b, l, i, n] = [await rect(box(page)), await rect(row), await rect(info(row)), await rect(next)];
  expect(b.y).toBeGreaterThanOrEqual(i.y + i.height);
  expect(n.y).toBeGreaterThanOrEqual(b.y + b.height);
  expect(b.width).toBeGreaterThan(l.width - 30); // the line's own padding
  expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test.describe('Run list: the "i" button (BL-73)', () => {
  test.skip(live, 'local only');
  const rows = (page: Page) => page.getByTestId('run-entry');

  test('hovering opens nothing; the "i" opens the panel under its line and pushes the next one down; one at a time; no request', async ({ page }) => {
    const asked = await site(page);
    await expect(rows(page)).toHaveCount(5);
    const before = asked.length;
    for (const l of [rows(page).nth(0).getByTestId('run-label'), info(rows(page).nth(0))]) {
      await l.hover();
      await page.clock.runFor(1000);
      await expect(box(page)).toHaveCount(0);
    }
    // the button sits right after the text, before the status
    const [t, i, m] = [await rect(rows(page).nth(0).getByTestId('run-label')), await rect(info(rows(page).nth(0))), await rect(rows(page).nth(0).getByTestId('run-mark'))];
    expect(i.x).toBeGreaterThanOrEqual(t.x + t.width);
    expect(m.x).toBeGreaterThanOrEqual(i.x + i.width);

    await info(rows(page).nth(0)).click();
    await expect(info(rows(page).nth(0))).toHaveAttribute('aria-expanded', 'true');
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await expect(texts(page)).toHaveText(['First in plain words.', '—']);
    await pushesDown(page, rows(page).nth(0), rows(page).nth(1));
    await page.screenshot({ path: 'test-results/screens/bl73-run-list.png' });
    // another line: the first closes. One item of this batch shipped since the list was saved.
    await info(rows(page).nth(1)).click();
    await expect(box(page)).toHaveCount(1);
    await expect(heads(page)).toHaveText(['AL-3 — built already', 'AL-4 — Open in B']);
    await expect(texts(page)).toHaveText(['Done thing', 'Fourth in plain words.']);
    await pushesDown(page, rows(page).nth(1), rows(page).nth(2));
    await info(rows(page).nth(2)).click();
    await expect(heads(page)).toHaveText(['AL-3 — built already']);
    await info(rows(page).nth(3)).click();
    await expect(heads(page)).toHaveText(['AL-99 — not in the plan any more']);
    await expect(texts(page)).toHaveCount(0);
    // a second click closes it
    await info(rows(page).nth(3)).click();
    await expect(box(page)).toHaveCount(0);
    await expect(info(rows(page).nth(3))).toHaveAttribute('aria-expanded', 'false');
    expect(asked.slice(before)).toEqual([]);
  });

  test('keyboard: Enter and Space open and close it, Escape closes it, and the focus stays on the button', async ({ page }) => {
    await site(page);
    const i = info(rows(page).nth(0));
    await i.focus();
    await expect(box(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(box(page)).toHaveCount(1);
    await expect(i).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(box(page)).toHaveCount(0);
    await expect(i).toBeFocused();
    await page.keyboard.press('Space');
    await expect(box(page)).toHaveCount(1);
    await page.keyboard.press('Space');
    await expect(box(page)).toHaveCount(0);
    await expect(i).toBeFocused();
  });

  test('moving a line with ▲ or ▼ closes it', async ({ page }) => {
    await site(page, '/', null);
    for (const b of ['run-down', 'run-up']) {
      await info(rows(page).nth(1)).click();
      await expect(box(page)).toHaveCount(1);
      await rows(page).nth(1).getByTestId(b).click();
      await expect(box(page)).toHaveCount(0);
      await expect(rows(page).nth(1).getByTestId(b)).toBeEnabled(); // saved
      await expect(box(page)).toHaveCount(0);
    }
  });

  test('it stays open when the page asks for news by itself', async ({ page }) => {
    const asked = await site(page);
    await info(rows(page).nth(4)).click();
    const news = () => asked.filter((u) => u.includes('/api/projects')).length;
    expect(news()).toBe(1);
    const answer = page.waitForResponse('**/api/projects');
    await page.clock.runFor(61_000);
    await (await answer).finished();
    expect(news()).toBe(2);
    await page.clock.runFor(1000);
    await expect(heads(page)).toHaveText([5, 6, 7, 8].map((n) => `AL-${n} — Long one ${n}`));
    await expect(rows(page).nth(4).getByTestId('items-box')).toHaveCount(1);
  });

  test('phone: the panel fits and the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await site(page);
    await info(rows(page).nth(0)).click();
    await pushesDown(page, rows(page).nth(0), rows(page).nth(1));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe('Runner page: the "i" button (BL-73)', () => {
  test.skip(live, 'local only');
  const row = (page: Page, n: number) => page.getByTestId('runner-row').nth(n);

  test('hovering opens nothing; built, building, skipped and waiting lines open the same panel; one at a time; Escape closes', async ({ page }) => {
    const asked = await site(page, '/#/run');
    await expect(page.getByTestId('runner-row')).toHaveCount(4);
    const before = asked.length;
    await row(page, 0).getByTestId('runner-row-name').hover();
    await page.clock.runFor(1000);
    await expect(box(page)).toHaveCount(0);
    await info(row(page, 0)).click();
    await expect(heads(page)).toHaveText(['AL-3 — built already']);
    await expect(texts(page)).toHaveText(['Done thing']);
    await pushesDown(page, row(page, 0), row(page, 1));
    await info(row(page, 1)).click();
    await expect(box(page)).toHaveCount(1);
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await expect(texts(page)).toHaveText(['First in plain words.', '—']);
    await pushesDown(page, row(page, 1), row(page, 2));
    await page.screenshot({ path: 'test-results/screens/bl73-runner.png' });
    await info(row(page, 2)).click();
    await expect(heads(page)).toHaveText(['AL-99 — not in the plan any more']);
    await info(row(page, 3)).click();
    await expect(heads(page)).toHaveText([5, 6, 7, 8].map((n) => `AL-${n} — Long one ${n}`));
    await expect(texts(page)).toHaveText([long, long, long, long]);
    await page.keyboard.press('Escape');
    await expect(box(page)).toHaveCount(0);
    await expect(info(row(page, 3))).toBeFocused();
    expect(asked.slice(before)).toEqual([]);
  });

  test('a stopped line opens it too, above what it says about the stop', async ({ page }) => {
    await site(page, '/#/run', { ...status, state: 'ended', endedAt: ago(1), lines: [{ entry: e('A', 'AL-1', 'AL-2'), state: 'stopped', detail: 'It stopped.' }] });
    await info(row(page, 0)).click();
    await expect(heads(page)).toHaveText(['AL-1 — First of A', 'AL-2 — Second of A']);
    await pushesDown(page, row(page, 0), row(page, 0).getByTestId('runner-stop'));
  });

  test('it stays open when the page asks for news by itself', async ({ page }) => {
    await site(page, '/#/run');
    await info(row(page, 1)).click();
    const answer = page.waitForResponse('**/api/projects');
    await page.clock.runFor(61_000);
    await (await answer).finished();
    await page.clock.runFor(1000);
    await expect(row(page, 1).getByTestId('items-box')).toHaveCount(1);
  });

  test('phone: the panel fits and the page does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await site(page, '/#/run');
    await info(row(page, 3)).click();
    await expect(heads(page)).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
