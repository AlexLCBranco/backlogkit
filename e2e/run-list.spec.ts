// BL-55: the Run list box in "Will be built next", against the built site with GitHub and /api/move mocked. The mock
// keeps RUN_LIST.md like GitHub would (the real loader reads it back on every page load).
import { expect, test, type Page } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';
import { parseRunList, runListText } from '../lib/run-list.mjs';

const live = !!process.env.LIVE_URL;
const SELF = { 'FEATURE_BACKLOG.md': '## Ready\n\n### BL-1 — Own thing\n**In short:** Own thing in plain words.\n**Batch:** A\nText.\n' };

/** The site, owner unlocked, with RUN_LIST.md kept by the mock. */
async function site(page: Page, start = '', extra: Record<string, Record<string, string>> = {}) {
  let text = start;
  const history: string[] = [];
  const sent: { lines: string[]; note: string }[] = [];
  const files = () => ({ ...BATCH_FILES, ...extra, backlogkit: { ...SELF, ...(extra.backlogkit ?? {}), ...(text ? { 'RUN_LIST.md': text } : {}) } });
  await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.route('**/api/projects', async (r) => r.fulfill({ json: { ...(await batchData(files())), canMove: true } }));
  await page.route('**/api/move', async (r) => {
    const body = r.request().postDataJSON();
    if (body.action === 'check') return r.fulfill({ json: { ok: true } });
    if (body.action === 'undo') {
      if (body.after !== `c${history.length}` || body.branch !== 'runner-state') return r.fulfill({ status: 409, json: { error: 'changed' } });
      text = history.pop()!;
      return r.fulfill({ json: { ok: true, message: 'Undone: the run list is back as it was.', updates: [], runList: parseRunList(text).entries } });
    }
    if (body.action !== 'run-list') return r.fulfill({ status: 409, json: { error: 'unexpected' } });
    sent.push({ lines: body.lines, note: body.note });
    history.push(text);
    text = runListText(parseRunList(body.lines.join('\n')).entries);
    return r.fulfill({ json: { ok: true, message: body.note, updates: [], runList: parseRunList(text).entries, undo: { repo: 'backlogkit', before: `c${history.length - 1}`, after: `c${history.length}`, branch: 'runner-state' } } });
  });
  return { sent, text: () => text };
}

const box = (page: Page) => page.getByTestId('run-list');
const entries = (page: Page) => box(page).getByTestId('run-label').allTextContents();
const addButton = (page: Page, repo: string, batch: string) => page.getByTestId('lane-next').locator(`[data-testid="next-project"][data-repo="${repo}"] [data-testid="batch"][data-batch="${batch}"] [data-testid="run-add"]`);

test.describe('Run list (BL-55)', () => {
  test.skip(live, 'local only');

  test('empty: says so, and says how to start the runner and that the page can’t see it', async ({ page }) => {
    await site(page);
    await page.goto('/');
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds nothing: the run list is empty.');
    await expect(box(page).getByTestId('run-start')).toHaveText('Start the runner on your PC: build-runner.cmd in the backlogkit folder.');
    await expect(box(page).getByTestId('run-cant-see')).toHaveText("This page can't see whether the runner is running.");
    await expect(box(page).getByTestId('run-cant-promise')).toHaveText("A batch that does not ship stops that repo's later batches.");
    // BL-58: no check yet: says how to check
    await expect(box(page).getByTestId('pc-line')).toContainText('The PC has not been checked yet. Run scripts\\build-runner.cmd --check, or just start a run.');
    await expect(box(page).getByTestId('pc-line')).toHaveAttribute('data-warn', 'true');
    // the fix sits beside the warning (owner unlocked); nothing to clear
    await expect(box(page).locator('.run-now').getByTestId('run-add-all')).toBeEnabled();
    await expect(box(page).getByTestId('run-clear')).toHaveCount(0);
  });

  test('BL-57: the sentence follows every add, remove and clear; a batch not on the list says the runner will not build it', async ({ page }) => {
    await site(page);
    await page.goto('/');
    const now = box(page).getByTestId('run-now');
    const off = (batch: string) => page.getByTestId('lane-next').locator(`[data-testid="next-project"][data-repo="alpha"] [data-testid="batch"][data-batch="${batch}"] [data-testid="run-off"]`);
    await expect(off('B')).toHaveText('Not on the run list: the runner will not build it.');
    await expect(off('A')).toBeVisible();
    await addButton(page, 'alpha', 'B').click();
    await expect(now).toHaveText('If you start the runner now it builds 1 batch, starting with alpha Batch B.');
    await expect(off('B')).toHaveCount(0);
    await expect(addButton(page, 'alpha', 'B')).toHaveText('On the run list ✓');
    await expect(off('A')).toBeVisible();
    await addButton(page, 'alpha', 'A').click();
    await expect(now).toHaveText('If you start the runner now it builds 2 batches, starting with alpha Batch B.');
    await box(page).getByTestId('run-entry').nth(1).getByTestId('run-up').click();
    await expect(now).toHaveText('If you start the runner now it builds 2 batches, starting with alpha Batch A.');
    await box(page).getByTestId('run-entry').nth(0).getByTestId('run-remove').click();
    await expect(now).toHaveText('If you start the runner now it builds 1 batch, starting with alpha Batch B.');
    await expect(off('A')).toBeVisible();
    await box(page).getByTestId('run-clear').click();
    await expect(now).toHaveText('If you start the runner now it builds nothing: the run list is empty.');
    await expect(off('B')).toBeVisible();
  });

  test('BL-57: a stuck entry counts as skipped; only stuck or built entries: builds nothing', async ({ page }) => {
    await site(page, '# Run list\n\n- gamma Batch A: GA-1\n- alpha Batch A: AL-1, AL-2\n');
    await page.goto('/');
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds 1 batch, starting with alpha Batch A. 1 will be skipped.');
    await box(page).getByTestId('run-entry').nth(1).getByTestId('run-remove').click();
    await expect(box(page).getByTestId('run-now')).toHaveText("If you start the runner now it builds nothing: every batch on the list is built or can't be built now.");
  });

  test('pick two batches: they show in order with a sentence and Undo; after a reload they are still there; the file has their lines', async ({ page }) => {
    const { sent, text } = await site(page);
    await page.goto('/');
    await addButton(page, 'alpha', 'B').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · Batch B · AL-4 is on the run list now, number 1.');
    await expect(addButton(page, 'alpha', 'B')).toHaveText('On the run list ✓');
    await expect(addButton(page, 'alpha', 'B')).toBeDisabled();
    await addButton(page, 'alpha', 'A').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · Batch A · AL-1, AL-2 is on the run list now, number 2.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch B · AL-4', 'alpha · Batch A · AL-1, AL-2']);
    expect(sent.at(-1)!.lines).toEqual(['- alpha Batch B: AL-4', '- alpha Batch A: AL-1, AL-2']);
    expect(text()).toMatch(/\n- alpha Batch B: AL-4\n- alpha Batch A: AL-1, AL-2\n$/);
    await page.reload();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch B · AL-4', 'alpha · Batch A · AL-1, AL-2']);
    // Undo of the last add
    await addButton(page, 'alpha', '').click(); // AL-5, in no batch (data-batch is empty)
    await expect(page.getByTestId('notice')).toContainText('alpha · AL-5 is on the run list now, number 3.');
    await page.getByTestId('undo').click();
    await expect(page.getByTestId('notice')).toContainText('Undone: the run list is back as it was.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch B · AL-4', 'alpha · Batch A · AL-1, AL-2']);
  });

  test('add every batch, move up and down, remove, clear: each saved at once with Undo', async ({ page }) => {
    const { sent } = await site(page);
    await page.goto('/');
    await box(page).getByTestId('run-add-all').click();
    await expect(page.getByTestId('notice')).toContainText('Added 3 batches to the run list.');
    // the page's order, top to bottom; stuck batches (beta, gamma) and backlogkit's own are left out
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4', 'alpha · AL-5']);
    await expect(box(page).getByTestId('run-add-all')).toBeDisabled();

    const row = (n: number) => box(page).getByTestId('run-entry').nth(n);
    await expect(row(0).getByTestId('run-up')).toBeDisabled();
    await expect(row(2).getByTestId('run-down')).toBeDisabled();
    await row(2).getByTestId('run-up').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · AL-5 is number 2 on the run list now.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · AL-5', 'alpha · Batch B · AL-4']);
    await row(0).getByTestId('run-down').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · Batch A · AL-1, AL-2 is number 2 on the run list now.');
    await expect.poll(() => entries(page)).toEqual(['alpha · AL-5', 'alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4']);
    await page.getByTestId('undo').click();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · AL-5', 'alpha · Batch B · AL-4']);

    await row(1).getByTestId('run-remove').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · AL-5 is off the run list. It stays in the plan.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4']);
    await page.getByTestId('undo').click();
    await expect.poll(() => entries(page)).toHaveLength(3);

    await box(page).getByTestId('run-clear').click();
    await expect(page.getByTestId('notice')).toContainText('The run list is empty now.');
    await expect(box(page).getByTestId('run-entry')).toHaveCount(0);
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds nothing: the run list is empty.');
    expect(sent.at(-1)!.lines).toEqual([]);
    await page.getByTestId('undo').click();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · AL-5', 'alpha · Batch B · AL-4']);
  });

  test('backlogkit’s own batch can’t be added: the button says why', async ({ page }) => {
    await site(page);
    await page.goto('/');
    const own = addButton(page, 'backlogkit', 'A');
    await expect(own).toBeDisabled();
    await expect(own).toHaveAttribute('title', "Build backlogkit's own batches in a normal Claude Code chat: the runner can't rebuild itself while it runs.");
  });

  test('a built entry shows “built ✓ (v…)” and leaves the list on the next save; a stuck one says why', async ({ page }) => {
    const built = { alpha: { ...BATCH_FILES.alpha, 'BUILT.md': '# Built\n\n## 2026-12-14\n- AL-9 — Older (v1.4.0)\n' } };
    const { sent } = await site(page, '# Run list\n\n- alpha Batch Q: AL-9\n- gamma Batch A: GA-1\n', built);
    await page.goto('/');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch Q · AL-9', 'gamma · Batch A · GA-1']);
    await expect(box(page).getByTestId('run-entry').nth(0).getByTestId('run-state')).toHaveText('built ✓ (v1.4.0)');
    await expect(box(page).getByTestId('run-entry').nth(1).getByTestId('run-state')).toHaveText('⚠ It is stuck: GA-1 needs your answer.');
    await addButton(page, 'alpha', 'A').click();
    await expect(page.getByTestId('notice')).toContainText('Built, so off the list: alpha · Batch Q · AL-9.');
    expect(sent.at(-1)!.lines).toEqual(['- gamma Batch A: GA-1', '- alpha Batch A: AL-1, AL-2']);
    await expect.poll(() => entries(page)).toEqual(['gamma · Batch A · GA-1', 'alpha · Batch A · AL-1, AL-2']);
  });

  test('locked: the list shows, with no buttons', async ({ page }) => {
    await site(page, '# Run list\n\n- alpha Batch A: AL-1, AL-2\n');
    await page.addInitScript(() => localStorage.removeItem('backlogkit.owner'));
    await page.goto('/');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2']);
    await expect(page.getByTestId('run-add')).toHaveCount(0);
    // BL-57: everyone sees which batches the runner will not build, and the sentence
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds 1 batch, starting with alpha Batch A.');
    await expect(page.getByTestId('run-off')).toHaveCount(2); // alpha B and AL-5, not A (on the list), never a stuck one
    await expect(box(page).getByTestId('run-add-all')).toHaveCount(0);
    await expect(box(page).getByTestId('run-remove')).toHaveCount(0);
  });

  for (const size of [{ width: 1909, height: 898 }, { width: 1366, height: 768 }]) {
    test(`BL-57: at ${size.width}×${size.height} the top batch box is still on the first screen, list empty or full`, async ({ page }) => {
      for (const start of ['', '# Run list\n\n- gamma Batch A: GA-1\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n']) {
        await page.unrouteAll();
        await site(page, start);
        await page.setViewportSize(size);
        await page.goto('/');
        await expect(box(page).getByTestId('run-now')).toBeVisible();
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        const top = page.getByTestId('lane-next').getByTestId('next-project').first().getByTestId('batch').first();
        const b = (await top.boundingBox())!;
        expect(b.y).toBeGreaterThanOrEqual(0);
        // CI's Linux fonts put the box ~15 px lower than Windows does (2026-12-16: 781 there, 766 here), so on Windows
        // the box must leave that much room: a box that only just fits here fails locally, not first in CI.
        const room = process.platform === 'win32' ? 16 : 0;
        expect(b.y + b.height).toBeLessThanOrEqual(size.height - room);
      }
    });
  }
});

// BL-58: the runner's last check of the PC (RUNNER_CHECK.md, read in the same /api/projects answer).
test.describe('PC check in the Run list box (BL-58)', () => {
  test.skip(live, 'local only');
  const checkFile = (repos: string, ago = 0) =>
    `# Runner check\n\nChecked: ${new Date(Date.now() - ago).toISOString()}\nModel: Opus 5.5 (accepted by Claude Code)\nOn the run list: alpha\n\n${repos}`;

  test('ready: one line with when it was checked, and that it is not live', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n', { backlogkit: { 'RUNNER_CHECK.md': checkFile('- alpha: ready\n') } });
    await page.goto('/');
    const line = box(page).getByTestId('pc-line');
    await expect(line).toHaveCount(1);
    await expect(line).toContainText(/^PC ready for every repo on the list · checked (today|yesterday) \d\d:\d\d/);
    await expect(line).not.toHaveAttribute('data-warn');
    await expect(box(page).getByTestId('pc-not-live')).toHaveText("(the runner's last report, not live)");
    await expect(line.locator('button.copy')).toHaveCount(0);
  });

  test('not ready: the reason in the warning style, with the check command to copy; a repo not covered says so', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n', {
      backlogkit: { 'RUNNER_CHECK.md': checkFile('- alpha: not ready: the folder has changes that are not committed\n') },
    });
    await page.goto('/');
    const lines = box(page).getByTestId('pc-line');
    await expect(lines).toHaveCount(1);
    await expect(lines).toContainText(/^alpha: changes not committed, the runner will skip it and look again at the end · checked (today|yesterday) \d\d:\d\d/);
    await expect(lines).toHaveAttribute('data-warn', 'true');
    await expect(lines.getByRole('button', { name: 'Copy the check command: scripts\\build-runner.cmd --check' })).toBeVisible();
  });

  test('BL-64: not committed: the changed files are listed under the warning, with what the runner does', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n', {
      backlogkit: { 'RUNNER_CHECK.md': checkFile('- alpha: not ready: the folder has changes that are not committed\n  changed:  M src/App.tsx\n  changed: ?? notes.txt\n  and 4 more\n') },
    });
    await page.goto('/');
    const files = box(page).getByTestId('pc-files');
    await expect(files).toContainText('Commit or remove these changed files in alpha, and the runner builds it in its turn:');
    await expect(files.getByTestId('pc-file')).toHaveText(['M src/App.tsx', '?? notes.txt', 'and 4 more']);
    await expect(box(page).getByTestId('pc-line').getByRole('button', { name: 'Copy the check command: scripts\\build-runner.cmd --check' })).toBeVisible();
  });

  test('a repo on the list that the check did not cover: "not checked yet"', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n', { backlogkit: { 'RUNNER_CHECK.md': checkFile('- beta: ready\n') } });
    await page.goto('/');
    await expect(box(page).getByTestId('pc-line')).toContainText(/^alpha: not checked yet\. Run the check\. · last checked/);
  });

  test('an old check turns into "2 days ago", in the warning style', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n', { backlogkit: { 'RUNNER_CHECK.md': checkFile('- alpha: ready\n', 2.5 * 86_400_000) } });
    await page.goto('/');
    const line = box(page).getByTestId('pc-line');
    await expect(line).toContainText(/^PC ready for every repo on the list · checked 2 days ago/);
    await expect(line).toHaveAttribute('data-warn', 'true');
  });
});

// BL-59: the "Start the runner" button, shown only when the runner's check says it is set up on the PC.
test.describe('Start the runner button (BL-59)', () => {
  test.skip(live, 'local only');
  const checkFile = (button: boolean) =>
    `# Runner check\n\nChecked: ${new Date().toISOString()}\nModel: Opus 5.5 (accepted by Claude Code)\nOn the run list: alpha\nStart button: ${button ? 'set up' : 'not set up'}\n\n- alpha: ready\n`;
  const startButton = (page: Page) => box(page).getByTestId('run-start-button');

  test('set up: the button opens exactly backlogkit-runner:start, says what happens after the click, and asks the server nothing', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n', { backlogkit: { 'RUNNER_CHECK.md': checkFile(true) } });
    await page.goto('/');
    await expect(startButton(page)).toHaveText('Start the runner');
    await expect(startButton(page)).toHaveAttribute('href', 'backlogkit-runner:start');
    await expect(box(page).getByTestId('run-start-note')).toHaveText('Works only on the PC where the runner is set up.');
    await expect(box(page).getByTestId('run-start-how')).toHaveCount(0);
    await expect(box(page).getByTestId('run-start')).toBeVisible(); // the double-click line stays
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    // the PC's link type does not exist in the test browser: stop the navigation, keep the click
    await page.evaluate(() => document.querySelector('[data-testid="run-start-button"]')!.addEventListener('click', (e) => e.preventDefault()));
    await startButton(page).click();
    await expect(box(page).getByTestId('run-start-note')).toHaveText("Asked your PC to start the runner. Your browser asks first: choose Open. A window opens on the PC. This page can't see whether it started.");
    expect(requests).toEqual([]);
  });

  test('not set up, or no check yet: no button, and one line with what to do', async ({ page }) => {
    for (const files of [{ 'RUNNER_CHECK.md': checkFile(false) }, {}] as Record<string, string>[]) {
      await page.unrouteAll();
      await site(page, '- alpha Batch A: AL-1, AL-2\n', { backlogkit: files });
      await page.goto('/');
      await expect(startButton(page)).toHaveCount(0);
      await expect(box(page).getByTestId('run-start-how')).toContainText('Want a Start button here? Run scripts\\build-runner.cmd --install-button once on your PC.');
      await expect(box(page).getByRole('button', { name: 'Copy the setup command: scripts\\build-runner.cmd --install-button' })).toBeVisible();
      await expect(box(page).getByTestId('run-start')).toHaveText('Start the runner on your PC: build-runner.cmd in the backlogkit folder.');
    }
  });

  test('empty run list: the button is greyed out and says why', async ({ page }) => {
    await site(page, '', { backlogkit: { 'RUNNER_CHECK.md': checkFile(true) } });
    await page.goto('/');
    await expect(startButton(page)).toBeDisabled();
    await expect(box(page).getByTestId('run-start-note')).toHaveText('The run list is empty.');
  });

  for (const size of [{ width: 1909, height: 898 }, { width: 1366, height: 768 }]) {
    test(`at ${size.width}×${size.height} the top batch box is still on the first screen with the button`, async ({ page }) => {
      await site(page, '# Run list\n\n- gamma Batch A: GA-1\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n', { backlogkit: { 'RUNNER_CHECK.md': checkFile(true) } });
      await page.setViewportSize(size);
      await page.goto('/');
      await expect(startButton(page)).toBeVisible();
      const top = page.getByTestId('lane-next').getByTestId('next-project').first().getByTestId('batch').first();
      const b = (await top.boundingBox())!;
      expect(b.y + b.height).toBeLessThanOrEqual(size.height - (process.platform === 'win32' ? 16 : 0)); // Linux fonts: see BL-57's test
    });
  }
});

// BL-61: under the list, what is ready but left out, and what the list frees.
test.describe('Run list folds (BL-61)', () => {
  test.skip(live, 'local only');
  const fold = (page: Page, id: string) => box(page).getByTestId(id);

  test('Add moves a batch from "Ready, not in the list" into the list without a reload, and Undo puts it back', async ({ page }) => {
    const { sent } = await site(page, '# Run list\n\n- alpha Batch A: AL-1, AL-2\n');
    await page.goto('/');
    const left = fold(page, 'fold-left-out');
    await expect(left).toHaveText(/Can be built, not in the list \(2\)/);
    await expect(box(page).getByTestId('left-out')).toHaveCount(0); // closed by default
    await left.click();
    await expect(box(page).getByTestId('left-out-label')).toHaveText(['alpha · Batch B · AL-4', 'alpha · AL-5']);
    await expect(box(page).getByTestId('left-out-self')).toContainText("backlogkit's own batches are not here");
    await box(page).getByTestId('left-out').first().getByTestId('left-out-add').click();
    await expect(page.getByTestId('notice')).toContainText('alpha · Batch B · AL-4 is on the run list now, number 2.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4']);
    await expect(box(page).getByTestId('left-out-label')).toHaveText(['alpha · AL-5']);
    expect(sent.at(-1)!.lines).toEqual(['- alpha Batch A: AL-1, AL-2', '- alpha Batch B: AL-4']);
    await page.getByTestId('undo').click();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2']);
    await expect(box(page).getByTestId('left-out-label')).toHaveText(['alpha · Batch B · AL-4', 'alpha · AL-5']);
    // all in: the empty sentence, and the greyed "Add every…" button says why it is grey
    await box(page).getByTestId('run-add-all').click();
    await expect(box(page).getByTestId('left-out-none')).toHaveText('Every batch that can be built is in the list.');
    await expect(box(page).getByTestId('run-add-all')).toBeDisabled();
    await expect(box(page).getByTestId('run-add-all-why')).toHaveAttribute('title', /^Grey because every batch that can be built is on the list already/);
  });

  test('"Will come unstuck": the line that frees it; a warning with its fix when it is built too early or not at all', async ({ page }) => {
    await site(page, '# Run list\n\n- alpha Batch A: AL-1, AL-2\n');
    await page.goto('/');
    const un = fold(page, 'fold-unstick');
    await expect(un).toHaveText(/Will come unstuck \(1\)/);
    await un.click();
    await expect(box(page).getByTestId('unstick-text')).toHaveText(['beta BE-2 · waits for AL-1 · built by line 1 of this list']);
    await expect(box(page).getByTestId('unstick-why')).toHaveText('⚠ Its own batch, beta Batch A, is not in the list, so it is not built.');
    // BE-1 waits for AL-4, which is not on the list
    await expect(box(page).getByTestId('unstick-more')).toHaveText('1 more stuck item waits for things that are not in this list');
    await box(page).getByTestId('unstick-add').click();
    await expect(page.getByTestId('notice')).toContainText('beta Batch A is on the run list now, right below line 1.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'beta · Batch A · BE-1, BE-2']);
    await expect(box(page).getByTestId('unstick')).not.toHaveAttribute('data-warn');
    // the line says it is freed by line 1, and the runner sentence counts it
    await expect(box(page).getByTestId('run-entry').nth(1).getByTestId('run-state')).toHaveText('⏳ stuck now; free once line 1 is built');
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds 2 batches, starting with alpha Batch A.');
    // too early: beta above alpha B, and BE-1 waits for AL-4
    await box(page).getByTestId('run-entry').nth(1).getByTestId('run-up').click();
    await page.getByTestId('fold-left-out').click();
    await box(page).getByTestId('left-out').first().getByTestId('left-out-add').click(); // alpha B, at the bottom
    await expect.poll(() => entries(page)).toEqual(['beta · Batch A · BE-1, BE-2', 'alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4']);
    const early = box(page).getByTestId('unstick').filter({ hasText: 'BE-1' });
    await expect(early).toHaveAttribute('data-warn', 'before');
    await expect(early.getByTestId('unstick-fix')).toHaveText('Move beta Batch A below Batch B');
    await early.getByTestId('unstick-fix').click();
    await expect(page.getByTestId('notice')).toContainText('beta Batch A is below Batch B now, so it is built after the thing it waits for.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4', 'beta · Batch A · BE-1, BE-2']);
    await page.getByTestId('undo').click();
    await expect.poll(() => entries(page)).toEqual(['beta · Batch A · BE-1, BE-2', 'alpha · Batch A · AL-1, AL-2', 'alpha · Batch B · AL-4']);
  });

  test('both folds remember open or closed in this browser; a visitor sees them without buttons', async ({ page }) => {
    await site(page, '# Run list\n\n- alpha Batch A: AL-1, AL-2\n');
    await page.goto('/');
    await fold(page, 'fold-left-out').click();
    await fold(page, 'fold-unstick').click();
    await page.reload();
    await expect(fold(page, 'fold-left-out')).toHaveAttribute('data-open', 'true');
    await expect(fold(page, 'fold-unstick')).toHaveAttribute('data-open', 'true');
    await fold(page, 'fold-unstick').click();
    await page.reload();
    await expect(fold(page, 'fold-left-out')).toHaveAttribute('data-open', 'true');
    await expect(fold(page, 'fold-unstick')).not.toHaveAttribute('data-open');
    // locked: the folds show, the buttons do not
    await page.evaluate(() => localStorage.removeItem('backlogkit.owner'));
    await page.unrouteAll();
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await batchData({ ...BATCH_FILES, backlogkit: { 'RUN_LIST.md': '# Run list\n\n- alpha Batch A: AL-1, AL-2\n' } }) }));
    await page.addInitScript(() => localStorage.removeItem('backlogkit.owner'));
    await page.reload();
    await expect(box(page).getByTestId('left-out')).toHaveCount(2);
    await expect(box(page).getByTestId('left-out-add')).toHaveCount(0);
  });
});

// BL-81: a whole repo off the list (or onto it) in one click.
test.describe('Run list, one repo at once (BL-81)', () => {
  test.skip(live, 'local only');
  const THREE = '# Run list\n\n- alpha Batch B: AL-4\n- gamma Batch A: GA-1\n- alpha Batch A: AL-1, AL-2\n- beta Batch A: BE-1, BE-2\n- alpha AL-5\n';
  const ALL = ['alpha · Batch B · AL-4', 'gamma · Batch A · GA-1', 'alpha · Batch A · AL-1, AL-2', 'beta · Batch A · BE-1, BE-2', 'alpha · AL-5'];
  const chip = (page: Page, repo: string) => box(page).locator(`[data-testid="run-chip"][data-repo="${repo}"]`);
  const line = (page: Page) => box(page).getByTestId('run-taken-off');

  test('✕ takes the repo’s lines off in one save, the line says so, and Undo puts each one back in its place', async ({ page }) => {
    const { sent } = await site(page, THREE);
    await page.goto('/');
    await expect(box(page).getByTestId('run-chip-name')).toHaveText(['alpha 3', 'gamma 1', 'beta 1']);
    await expect(line(page)).toHaveCount(0);
    await chip(page, 'alpha').getByTestId('run-chip-off').click();
    await expect(line(page)).toHaveText('alpha: 3 batches taken off · Undo');
    await expect.poll(() => entries(page)).toEqual([ALL[1], ALL[3]]);
    expect(sent.map((s) => s.lines)).toEqual([['- gamma Batch A: GA-1', '- beta Batch A: BE-1, BE-2']]);
    await expect(box(page).getByTestId('run-now')).toHaveText("If you start the runner now it builds nothing: every batch on the list is built or can't be built now.");
    // it stays when the message at the bottom is closed
    await page.getByRole('button', { name: 'Close this message' }).click();
    await expect(line(page)).toBeVisible();
    await box(page).getByTestId('run-taken-off-undo').click();
    await expect.poll(() => entries(page)).toEqual(ALL);
    await expect(line(page)).toHaveCount(0);
    await expect(box(page).getByTestId('run-now')).toHaveText('If you start the runner now it builds 4 batches, starting with alpha Batch B. 1 will be skipped.');
    expect(sent).toHaveLength(1);
  });

  test('the line goes away at the next change to the list, and shows also when the list is empty now', async ({ page }) => {
    await site(page, '- alpha Batch A: AL-1, AL-2\n');
    await page.goto('/');
    await chip(page, 'alpha').getByTestId('run-chip-off').click();
    await expect(line(page)).toHaveText('alpha: 1 batch taken off · Undo');
    await expect(box(page).getByTestId('run-chip')).toHaveCount(0);
    await addButton(page, 'alpha', 'B').click();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch B · AL-4']);
    await expect(line(page)).toHaveCount(0);
  });

  test('a click on the name lights that repo’s lines and changes nothing; a visitor has the names but no ✕', async ({ page }) => {
    const { sent } = await site(page, THREE);
    await page.goto('/');
    const lit = box(page).locator('[data-testid="run-entry"][data-lit]');
    await chip(page, 'alpha').getByTestId('run-chip-name').click();
    await expect(lit.getByTestId('run-label')).toHaveText([ALL[0]!, ALL[2]!, ALL[4]!]);
    await chip(page, 'beta').getByTestId('run-chip-name').click();
    await expect(lit.getByTestId('run-label')).toHaveText([ALL[3]!]);
    await chip(page, 'beta').getByTestId('run-chip-name').click();
    await expect(lit).toHaveCount(0);
    expect(sent).toHaveLength(0);
    await page.addInitScript(() => localStorage.removeItem('backlogkit.owner'));
    await page.reload();
    await expect(box(page).getByTestId('run-chip-name')).toHaveCount(3);
    await expect(box(page).getByTestId('run-chip-off')).toHaveCount(0);
  });

  test('"Add all of …" adds only that repo’s batches, in one save', async ({ page }) => {
    const omega = { 'FEATURE_BACKLOG.md': '## Ready\n\n### OM-1 — One\n**In short:** One.\n**Batch:** A\nText.\n' };
    const { sent } = await site(page, '- alpha Batch B: AL-4\n', { omega });
    await page.goto('/');
    await box(page).getByTestId('fold-left-out').click();
    const add = (repo: string) => box(page).locator(`[data-testid="left-out-add-repo"][data-repo="${repo}"]`);
    await expect(add('omega')).toHaveText('Add all of omega (1)');
    await expect(add('alpha')).toHaveText('Add all of alpha (2)');
    await add('alpha').click();
    await expect(page.getByTestId('notice')).toContainText('alpha: 2 batches added to the run list.');
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch B · AL-4', 'alpha · Batch A · AL-1, AL-2', 'alpha · AL-5']);
    await expect(box(page).getByTestId('left-out-label')).toHaveText(['omega · Batch A · OM-1']);
    await expect(add('alpha')).toHaveCount(0);
    expect(sent).toHaveLength(1);
  });

  test('"Take off the 2 that can’t be built": built and gone lines, one save, with Undo; no button when there is nothing to take', async ({ page }) => {
    const built = { alpha: { ...BATCH_FILES.alpha, 'BUILT.md': '# Built\n\n## 2026-12-14\n- AL-9 — Older (v1.4.0)\n' } };
    const { sent } = await site(page, '- alpha Batch Q: AL-9\n- gamma Batch A: GA-1\n- alpha Batch Z: AL-77\n- alpha Batch A: AL-1, AL-2\n', built);
    await page.goto('/');
    await expect(box(page).getByTestId('run-cant')).toHaveText("Take off the 2 that can't be built");
    await box(page).getByTestId('run-cant').click();
    await expect(line(page)).toHaveText("2 batches that can't be built taken off · Undo");
    await expect.poll(() => entries(page)).toEqual(['gamma · Batch A · GA-1', 'alpha · Batch A · AL-1, AL-2']);
    await expect(box(page).getByTestId('run-cant')).toHaveCount(0);
    expect(sent).toHaveLength(1);
    await box(page).getByTestId('run-taken-off-undo').click();
    await expect.poll(() => entries(page)).toEqual(['alpha · Batch Q · AL-9', 'gamma · Batch A · GA-1', 'alpha · Batch Z · AL-77', 'alpha · Batch A · AL-1, AL-2']);
  });
});
