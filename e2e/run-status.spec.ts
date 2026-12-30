// BL-62: the Run list box while the build runner works, when it went quiet, and after it ended (RUNNER_STATUS.md in
// the /api/projects answer), and the page asking for news once a minute. Against the built site, GitHub mocked.
import { expect, test, type Page } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';
import { cutOffStatus, runnerStatusText, type RunnerStatus } from '../lib/runner-status.mjs';
import { runnerCheckText } from '../lib/runner-check.mjs';

const live = !!process.env.LIVE_URL;
const LIST = '# Run list\n\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n';
// The clock is fixed at noon, here and in the page: with the real one, "30 min ago" is "yesterday 23:59" just after
// midnight, and these tests failed then (GitHub's machines run in UTC).
const NOW = new Date('2026-12-17T12:00:00');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const hm = (iso: string) => new Date(iso).toTimeString().slice(0, 5);
const e = (letter: string | null, ...ids: string[]) => ({ repo: 'alpha', letter, ids });
const running = (updated = 1): RunnerStatus => ({
  state: 'running',
  startedAt: ago(30),
  updatedAt: ago(updated),
  endedAt: null,
  timeoutMinutes: 20,
  lines: [
    { entry: e('A', 'AL-1', 'AL-2'), state: 'built', detail: '1.4.0' },
    { entry: e('B', 'AL-4'), state: 'building', detail: ago(updated) },
    { entry: e(null, 'AL-5'), state: 'waiting', detail: null },
  ],
});
const check = (ready: boolean, at: string, button = true) => runnerCheckText({ checkedAt: at, model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['alpha'], button, repos: [{ repo: 'alpha', state: ready ? 'ready' : 'dirty' }] });

/** The site, owner unlocked; `files()` is read on every /api/projects request, which are counted. */
async function site(page: Page, files: () => Record<string, string>) {
  const asked = { n: 0 };
  await page.clock.install({ time: NOW });
  await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.route('**/api/projects', async (r) => {
    asked.n++;
    await r.fulfill({ json: { ...(await batchData({ ...BATCH_FILES, backlogkit: { 'RUN_LIST.md': LIST, ...files() } })), canMove: true } });
  });
  return asked;
}
const box = (page: Page) => page.getByTestId('run-list');
const row = (page: Page, n: number) => box(page).getByTestId('run-entry').nth(n);

test.describe('The runner’s run in the Run list box (BL-62)', () => {
  test.skip(live, 'local only');

  test('running: big plain words instead of "If you start…"; a mark per line; done and building lines can’t be moved', async ({ page }) => {
    const s = running();
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-status')).toHaveText(`The runner is working: batch 2 of 3 · alpha Batch B · started ${hm(s.updatedAt)}. Last report ${hm(s.updatedAt)}.`);
    await expect(box(page).getByTestId('run-now')).toHaveCount(0);
    // BL-90: a power cut leaves this same report behind, so the button (BL-59's link) stays, with its own words
    const start = box(page).getByTestId('run-start-button');
    await expect(start).toHaveText('Start the runner');
    await expect(start).toHaveAttribute('href', 'backlogkit-runner:start');
    await expect(box(page).getByTestId('run-start-note')).toHaveText('PC went off or the window was closed? Start it again. If a run is still going, nothing happens.');
    expect((await start.boundingBox())!.height).toBeLessThan(22); // smaller than when no run is going
    await expect(box(page).getByTestId('run-edits-later')).toHaveText('The runner read this list when it started: changes here count from its next run.');
    await expect(box(page).getByTestId('run-mark')).toHaveText(['✓ built (v1.4.0)', `▶ building now (since ${hm(s.updatedAt)})`]);
    for (const n of [0, 1]) for (const b of ['run-up', 'run-down', 'run-remove']) await expect(row(page, n).getByTestId(b)).toBeDisabled();
    await expect(row(page, 1).getByTestId('run-remove')).toHaveAttribute('title', 'The runner is building this one now');
    await expect(row(page, 2).getByTestId('run-mark')).toHaveCount(0); // waiting: no mark
    await expect(row(page, 2).getByTestId('run-up')).toBeEnabled();
    await expect(row(page, 2).getByTestId('run-remove')).toBeEnabled();
  });

  test('BL-90: running, but the button is not set up on the PC: no button', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': check(true, ago(31), false) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-working')).toBeVisible();
    await expect(box(page).getByTestId('run-start-button')).toHaveCount(0);
    await expect(box(page).getByTestId('run-start-note')).toHaveCount(0);
  });

  // Not at 1366×768: while a run is going the box is taller than that screen, also without the button.
  test('BL-90: at 1909×898 the top batch box is still on the first screen while running, with the button', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.setViewportSize({ width: 1909, height: 898 });
    await page.goto('/');
    await expect(box(page).getByTestId('run-start-button')).toBeVisible();
    const b = (await page.getByTestId('lane-next').getByTestId('next-project').first().getByTestId('batch').first().boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(898 - (process.platform === 'win32' ? 16 : 0)); // Linux fonts: see BL-57's test
  });

  test('BL-81: while running, a repo’s ✕ leaves the lines the runner holds; after the run a stopped line the runner tries again stays', async ({ page }) => {
    const sent: { lines: string[]; note: string }[] = [];
    let status = running();
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(status) }));
    await page.route('**/api/move', async (r) => {
      sent.push(r.request().postDataJSON());
      await r.fulfill({ status: 409, json: { error: 'not saved in this test' } });
    });
    await page.goto('/');
    const off = box(page).getByTestId('run-chip-off');
    await expect(off).toHaveAttribute('title', 'Take the 1 batch of alpha off the run list. It stays in the plan.');
    await expect(box(page).getByTestId('run-cant')).toHaveCount(0);
    await off.click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]!.lines).toEqual(['- alpha Batch A: AL-1, AL-2', '- alpha Batch B: AL-4']);
    expect(sent[0]!.note).toBe('alpha: 1 batch taken off. 2 stay: the runner is on them or has done them in this run');
    await expect(box(page).getByTestId('run-taken-off')).toHaveCount(0); // it was not saved
    status = { ...status, state: 'ended', endedAt: ago(1), lines: [status.lines[0]!, { ...status.lines[1]!, state: 'stopped', detail: 'No.' }, status.lines[2]!] };
    await page.reload();
    await expect(box(page).getByTestId('run-mark').filter({ hasText: 'the runner will try it again' })).toHaveCount(1);
    await expect(box(page).getByTestId('run-cant')).toHaveCount(0); // it can be built: nothing to take off
  });

  test('no word for longer than the session limit + 10 min: says so, and the Start button comes back', async ({ page }) => {
    const s = running(31); // limit 20 + 10
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-status')).toHaveText(`No word from the runner since ${hm(s.updatedAt)}. It may have been closed. If its window is gone, start it again.`);
    await expect(box(page).getByTestId('run-start-button')).toBeVisible();
    await expect(box(page).getByTestId('run-start-note')).toHaveText('Works only on the PC where the runner is set up.');
    await expect(box(page).getByTestId('run-now')).toBeVisible();
    await expect(row(page, 1).getByTestId('run-mark')).toHaveText('▶ building at the last report');
    await expect(row(page, 1).getByTestId('run-remove')).toBeEnabled();
  });

  test('BL-65: a cut-off run: one sentence with when, which batch and how to go on, with the Start button; its line is marked and can be moved', async ({ page }) => {
    const s = cutOffStatus(running(3))!;
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-status')).toHaveText(`The last run was cut off at ${hm(ago(3))} (the PC went off or the runner was closed) while building alpha Batch B. Start the runner to go on.`);
    await expect(box(page).getByTestId('run-start-button')).toBeVisible();
    await expect(row(page, 1).getByTestId('run-mark')).toHaveText('✗ cut off');
    await expect(row(page, 1).getByTestId('run-remove')).toBeEnabled();
    await expect(row(page, 2).getByTestId('run-mark')).toHaveCount(0); // not reached: no mark
  });

  test('BL-65: the next run building it again: "continued after a cut-off" on its line and in the sentence', async ({ page }) => {
    const r = running();
    const s: RunnerStatus = { ...r, lines: r.lines.map((l) => (l.state === 'building' ? { ...l, continued: true } : l)) };
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-status')).toHaveText(`The runner is working: batch 2 of 3 · alpha Batch B (continued after a cut-off) · started ${hm(s.updatedAt)}. Last report ${hm(s.updatedAt)}.`);
    await expect(row(page, 1).getByTestId('run-mark')).toHaveText(`▶ building now (since ${hm(s.updatedAt)}), continued after a cut-off`);
  });

  test('ended: one sentence with what happened; a stopped line says when it stopped, what happens next, and why in its fold; Hide keeps it hidden until the next run', async ({ page }) => {
    const s: RunnerStatus = { ...running(), state: 'ended', endedAt: ago(5), updatedAt: ago(5), lines: [{ entry: e('A', 'AL-1', 'AL-2'), state: 'built', detail: '1.4.0' }, { entry: e('B', 'AL-4'), state: 'stopped', detail: 'Tests failed in the e2e suite.' }, { entry: e(null, 'AL-5'), state: 'not reached', detail: null }] };
    let text = runnerStatusText(s);
    await site(page, () => ({ 'RUNNER_STATUS.md': text }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-status')).toContainText(`Last run ended ${hm(s.endedAt!)}: 1 built, 1 stopped (alpha Batch B), 1 not reached.`);
    await expect(row(page, 1).getByTestId('run-mark')).toHaveText(`■ Stopped in the last run (today ${hm(s.endedAt!)}) · the runner will try it again · Waiting on your answer: which colour should it be?`);
    // BL-85: what it said during the run, and the last words, are in the fold; the question comes with its button
    const fold = row(page, 1).getByTestId('run-old-stop');
    await expect(fold.getByTestId('run-old-stop-was')).toBeHidden();
    await fold.getByTestId('run-mark').click();
    await expect(fold.locator('p')).toHaveText(['This batch stopped · the run ended here', "The session's last words: Tests failed in the e2e suite."]);
    await expect(fold.locator('p').first()).toBeVisible();
    await row(page, 1).getByTestId('run-old-stop-answer').click();
    await expect(page.locator('#stuck-alpha-AL-3')).toBeInViewport();
    await expect(box(page).getByTestId('run-now')).toBeVisible(); // not running: the usual sentence
    await box(page).getByTestId('run-hide').click();
    await expect(box(page).getByTestId('run-status')).toHaveCount(0);
    await expect(box(page).getByTestId('run-mark')).toHaveCount(0);
    await expect(box(page).getByTestId('run-cant-see')).toBeVisible();
    await page.reload();
    await expect(box(page).getByTestId('run-cant-see')).toBeVisible();
    // the next run brings it back
    text = runnerStatusText({ ...running(), startedAt: ago(1) });
    await page.reload();
    await expect(box(page).getByTestId('run-status')).toContainText('The runner is working');
  });

  test('BL-85: an old stop that is simply tried again is a grey note; one that waits on the owner is orange; a stuck one says it is skipped', async ({ page }) => {
    const stop = (repo: string, letter: string, ...ids: string[]) => ({ entry: { repo, letter, ids }, state: 'stopped' as const, detail: 'No.' });
    const s: RunnerStatus = { ...running(), state: 'ended', endedAt: ago(13 * 60), updatedAt: ago(13 * 60), lines: [stop('alpha', 'A', 'AL-1', 'AL-2'), stop('gamma', 'A', 'GA-1'), stop('beta', 'A', 'BE-1', 'BE-2')] };
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUN_LIST.md': '# Run list\n\n- beta Batch A: BE-1, BE-2\n- alpha Batch A: AL-1, AL-2\n- gamma Batch A: GA-1\n' }));
    await page.goto('/');
    const marks = box(page).getByTestId('run-mark');
    await expect(marks).toHaveText([
      '■ Stopped in the last run (yesterday 23:00) · stuck, it will be skipped',
      '■ Stopped in the last run (yesterday 23:00) · the runner will try it again',
      '■ Stopped in the last run (yesterday 23:00) · Waiting on your answer: big or small?',
    ]);
    // only gamma's batch waits on the owner: the button takes that one, not the ones that are tried again or stuck
    await expect(box(page).getByTestId('run-cant')).toHaveText("Take off the 1 that can't be built");
    await expect(box(page).getByTestId('run-cant')).toHaveAttribute('title', 'Built already, not in the plan any more, or stopped and waiting for you: gamma · Batch A · GA-1');
    const colour = (n: number) => marks.nth(n).evaluate((el) => getComputedStyle(el).color);
    expect(await colour(1)).toBe('rgb(139, 147, 163)'); // --muted
    expect(await colour(2)).toBe('rgb(232, 176, 75)'); // --warn
    if (process.env.SHOT) await box(page).screenshot({ path: process.env.SHOT });
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('BL-66: a runner that saves every 10 min: what is being built, for how long, the last sign of life; "no word" after 25 min', async ({ page }) => {
    const s: RunnerStatus = { ...running(2), timeoutMinutes: 180, saveEveryMinutes: 10, lastSignAt: ago(4) };
    s.lines[1] = { ...s.lines[1]!, detail: ago(27) };
    let text = runnerStatusText(s);
    await site(page, () => ({ 'RUNNER_STATUS.md': text, 'RUNNER_CHECK.md': check(true, ago(31)) }));
    await page.goto('/');
    await expect(box(page).getByTestId('run-life')).toContainText('Building alpha · Batch B · 27 min so far · last sign of life 4 min ago.');
    await expect(box(page).getByTestId('run-life-note')).toHaveText('This is the runner\'s last report, not a live view: it saves one every 10 min while a batch builds. "Last sign of life" is when Claude last did a step.');
    // no report for 26 min: no word, with the Start button
    text = runnerStatusText({ ...s, updatedAt: ago(26) });
    await page.reload();
    await expect(box(page).getByTestId('run-status')).toHaveText(`No word from the runner since ${hm(ago(26))}. It may have been closed. If its window is gone, start it again.`);
    await expect(box(page).getByTestId('run-start-button')).toBeVisible();
    await expect(box(page).getByTestId('run-life')).toHaveCount(0);
    // an old status file (no saves between) 26 min old: still working, as before, with no such line
    text = runnerStatusText({ ...running(26), timeoutMinutes: 180 });
    await page.reload();
    await expect(box(page).getByTestId('run-status')).toContainText('The runner is working: batch 2 of 3');
    await expect(box(page).getByTestId('run-life')).toHaveCount(0);
  });

  test('no status file: the box is as before', async ({ page }) => {
    await site(page, () => ({}));
    await page.goto('/');
    await expect(box(page).getByTestId('run-cant-see')).toHaveText("This page can't see whether the runner is running.");
    await expect(box(page).getByTestId('run-status')).toHaveCount(0);
    await expect(box(page).getByTestId('run-mark')).toHaveCount(0);
  });

  test('while running the page asks for news once a minute; a newer ready check takes the "not ready" lines away; nothing asked when not running', async ({ page }) => {
    let files: Record<string, string> = { 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': check(false, ago(10)) };
    const asked = await site(page, () => files);
    await page.goto('/');
    await expect(box(page).getByTestId('pc-line')).toContainText('alpha: changes not committed, the runner will skip it');
    expect(asked.n).toBe(1);
    // the runner reports again, and the PC was checked again (ready)
    files = { 'RUNNER_STATUS.md': runnerStatusText({ ...running(0), state: 'ended', endedAt: ago(0) }), 'RUNNER_CHECK.md': check(true, ago(0)) };
    await page.clock.runFor(30_000);
    expect(asked.n).toBe(1); // not before a minute
    await page.clock.runFor(31_000);
    await expect.poll(() => asked.n).toBe(2);
    await expect(box(page).getByTestId('pc-line')).toHaveText(/^PC ready for every repo on the list/);
    await expect(box(page).getByTestId('pc-line')).not.toHaveAttribute('data-warn');
    await expect(box(page).getByTestId('run-status')).toContainText('Last run ended');
    // ended: no more asking
    await page.clock.runFor(5 * 60_000);
    expect(asked.n).toBe(2);
  });
});
