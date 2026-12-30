// BL-63: the Runner page (#/run): the whole-run bar, one bar per batch and the end-time guess, from RUNNER_STATUS.md in
// the /api/projects answer. Against the built site, GitHub mocked, the page's clock fixed (Playwright's clock).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BATCH_FILES, batchData } from '../tests/batch-fixtures';
import { cutOffStatus, runnerStatusText, type RunnerStatus, type StatusLine } from '../lib/runner-status.mjs';
import { runnerCheckText } from '../lib/runner-check.mjs';

const live = !!process.env.LIVE_URL;
const LIST = '# Run list\n\n- alpha Batch A: AL-1, AL-2\n- alpha Batch B: AL-4\n- alpha AL-5\n';
// 10 s past the minute, so a few seconds of real time passing never changes a whole minute
const at = (hhmm: string) => new Date(`2026-12-17T${hhmm}:00`);
const T = new Date(at('02:30').getTime() + 10_000);
const iso = (hhmm: string) => at(hhmm).toISOString();
const line = (letter: string | null, ids: string[], state: StatusLine['state'], detail: string | null, guess?: number | null, took?: number | null): StatusLine => ({
  entry: { repo: 'alpha', letter, ids },
  state,
  detail,
  ...(guess !== undefined ? { guess, took: took ?? null } : {}),
});
/** 4 batches, guesses 45 + 30 + 60 + 40 = 175 min; the third building since 02:00. */
const running = (over: Partial<RunnerStatus> = {}): RunnerStatus => ({
  state: 'running',
  startedAt: iso('00:45'),
  updatedAt: iso('02:00'),
  endedAt: null,
  timeoutMinutes: 180,
  lines: [
    line('A', ['AL-1', 'AL-2'], 'built', '1.4.0', 45, 37),
    line('C', ['AL-6'], 'skipped', 'already built (v1.3.0).', 30, 0),
    line('B', ['AL-4'], 'building', iso('02:00'), 60),
    line(null, ['AL-5'], 'waiting', null, 40),
  ],
  ...over,
});
const check = runnerCheckText({ checkedAt: iso('00:44'), model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['alpha'], button: true, repos: [{ repo: 'alpha', state: 'ready' }] });

/** The site with the clock at `now`; `files()` is read on every /api/projects request, which are counted. */
async function site(page: Page, files: () => Record<string, string>, now = T) {
  const asked = { n: 0 };
  await page.clock.install({ time: now });
  await page.route('**/api/projects', async (r) => {
    asked.n++;
    await r.fulfill({ json: await batchData({ ...BATCH_FILES, backlogkit: { 'RUN_LIST.md': LIST, ...files() } }) });
  });
  return asked;
}
const width = async (page: Page, testId: string, n = 0) => Number(/width:\s*([\d.]+)%/.exec((await page.getByTestId(testId).nth(n).getAttribute('style')) ?? '')?.[1]);
/** The Start link has the button's border and size: it once showed as plain text on this page. */
const looksLikeAButton = async (start: Locator) => {
  await expect(start).toHaveAttribute('href', 'backlogkit-runner:start');
  expect(await start.evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopWidth, s.height, s.textDecorationLine]; })).toEqual(['1px', '22px', 'none']);
};
const words = (page: Page) => page.getByTestId('runner-row-words');

test.describe('The Runner page (BL-63)', () => {
  test.skip(live, 'local only');

  test('the Runner tab opens the page; the Run list box links to it', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': check }));
    await page.goto('/');
    await page.getByTestId('run-list').getByTestId('run-see-bars').click();
    await expect(page).toHaveURL(/#\/run$/);
    await expect(page.getByTestId('runner-page')).toBeVisible();
    await page.getByTestId('where-board').click();
    await page.getByTestId('where-run').click();
    await expect(page).toHaveTitle('BacklogKit · Runner');
    await expect(page.getByTestId('where-run')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('runner-bar-text')).toBeVisible();
  });

  test('BL-83: a batch that changed after it was picked says so in plain words, and shows the items it is built with', async ({ page }) => {
    const s = running();
    s.lines[2]!.nowIds = ['AL-4', 'AL-5'];
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-row').nth(2).getByTestId('runner-row-note')).toHaveText('AL-5 was added to this batch after you picked it.');
    await expect(page.getByTestId('runner-row-name').nth(2)).toHaveText('alpha Batch B · AL-4, AL-5');
    await expect(page.getByTestId('runner-row-note')).toHaveCount(1);
  });

  test('BL-84: a built batch says which item was left out and why', async ({ page }) => {
    const s = running();
    s.lines[0]!.leftOut = [{ id: 'AL-7', why: 'blocked' }];
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-row').nth(0)).toHaveAttribute('data-kind', 'built');
    await expect(page.getByTestId('runner-row').nth(0).getByTestId('runner-row-note')).toHaveText("AL-7 was left out: it is stuck, so it can't be built yet.");
  });

  test('running: the whole bar, each batch’s bar and words, the end-time guess; the clock moves the bars, asks once a minute at most', async ({ page }) => {
    const asked = await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-said')).toHaveText('The runner is working: batch 3 of 4 · alpha Batch B · started 02:00. Last report 02:00.');
    // done 45 + 30, building 30 of 60 min: (75 + 30) / 175 = 60%
    await expect(page.getByTestId('runner-bar-text')).toHaveText('2 of 4 batches done · about 60%');
    expect(await width(page, 'runner-bar-fill')).toBeCloseTo(60, 0);
    await expect(page.getByTestId('runner-end')).toHaveText('Should end around 03:40 · about 1 h 10 min left (a guess)');
    await expect(page.getByTestId('runner-row-name')).toHaveText(['alpha Batch A · AL-1, AL-2', 'alpha Batch C · AL-6', 'alpha Batch B · AL-4', 'alpha AL-5']);
    await expect(words(page)).toHaveText([
      'built v1.4.0 · took 37 min (guess was 45)',
      'skipped: already built (v1.3.0).',
      'building · 30 min so far (since 02:00) · guess 60 min',
      'waiting · guess 40 min',
    ]);
    expect(await width(page, 'runner-row-bar-fill', 0)).toBe(100);
    expect(await width(page, 'runner-row-bar-fill', 2)).toBe(50);
    expect(await width(page, 'runner-row-bar-fill', 3)).toBe(0);
    await expect(page.getByTestId('runner-how')).toContainText('the bars move by the clock');
    expect(asked.n).toBe(1);
    // 10 minutes later, no report: the building bar moved by the clock; at most one ask a minute
    await page.clock.runFor(10 * 60_000);
    await expect(words(page).nth(2)).toHaveText('building · 40 min so far (since 02:00) · guess 60 min');
    expect(await width(page, 'runner-row-bar-fill', 2)).toBeCloseTo(66.7, 0);
    await expect(page.getByTestId('runner-bar-text')).toHaveText('2 of 4 batches done · about 65%');
    expect(asked.n).toBeGreaterThanOrEqual(2);
    expect(asked.n).toBeLessThanOrEqual(11);
  });

  test('BL-90: running: the Start button stays, for after a power cut; no button when it is not set up on the PC', async ({ page }) => {
    let c = check;
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()), 'RUNNER_CHECK.md': c }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-page')).toHaveAttribute('data-phase', 'running');
    const start = page.getByTestId('runner-page').getByTestId('run-start-button');
    await expect(start).toHaveText('Start the runner');
    await expect(start).toHaveAttribute('href', 'backlogkit-runner:start');
    await expect(page.getByTestId('run-start-note')).toHaveText('PC went off or the window was closed? Start it again. If a run is still going, nothing happens.');
    expect(await start.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px'); // looks like a button, not like text
    c = runnerCheckText({ checkedAt: iso('00:44'), model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['alpha'], button: false, repos: [{ repo: 'alpha', state: 'ready' }] });
    await page.reload();
    await expect(page.getByTestId('runner-said')).toBeVisible();
    await expect(start).toHaveCount(0);
  });

  test('over its guess: the bar waits at 95% in the warning colour and says by how much; it is not an error', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()) }), new Date(at('03:14').getTime() + 10_000));
    await page.goto('/#/run');
    const row = page.getByTestId('runner-row').nth(2);
    await expect(row).toHaveAttribute('data-over', 'true');
    await expect(row.getByTestId('runner-row-words')).toHaveText('building · 74 min so far (since 02:00) · guess 60 min · over the guess by 14 min');
    expect(await width(page, 'runner-row-bar-fill', 2)).toBe(95);
    const colour = await row.getByTestId('runner-row-bar-fill').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(colour).toBe('rgb(232, 176, 75)'); // --warn
    await expect(page.getByTestId('runner-how')).toContainText('Over the guess is not an error');
    await expect(page.getByTestId('runner-end')).toHaveText('Should end around 03:54 · about 40 min left (a guess)');
  });

  test('BL-89: a batch with no time estimate: the end time is still there, right under the bar, in large type', async ({ page }) => {
    const s = running();
    s.lines[3]!.guess = null;
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    const end = page.getByTestId('runner-end');
    await expect(end).toHaveText('At least: should end around 03:00 · about 30 min left (a guess) · not counting alpha AL-5: no time known');
    const [bar, line, text] = await Promise.all([page.getByTestId('runner-bar').boundingBox(), end.boundingBox(), page.getByTestId('runner-bar-text').boundingBox()]);
    expect(line!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
    expect(line!.y + line!.height).toBeLessThanOrEqual(text!.y);
    expect(await end.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(20);
  });

  test('no word for too long: says so, with the Start button; no end-time guess', async ({ page }) => {
    let c = check;
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running({ timeoutMinutes: 20 })), 'RUNNER_CHECK.md': c }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-page')).toHaveAttribute('data-phase', 'stale');
    await expect(page.getByTestId('runner-said')).toHaveText('No word from the runner since 02:00. It may have been closed. If its window is gone, start it again. Last report 02:00.');
    await expect(page.getByTestId('runner-end')).toHaveCount(0);
    const start = page.getByTestId('runner-page').getByTestId('run-start-button');
    await looksLikeAButton(start);
    await expect(page.getByTestId('run-start-note')).toHaveText('Works only on the PC where the runner is set up.');
    c = runnerCheckText({ checkedAt: iso('00:44'), model: { text: 'Opus 5.5', state: 'accepted' }, listed: ['alpha'], button: false, repos: [{ repo: 'alpha', state: 'ready' }] });
    await page.reload();
    await expect(page.getByTestId('runner-said')).toBeVisible();
    await expect(start).toHaveCount(0);
  });

  test('BL-65: a cut-off run: says when and where, with the Start button; the bar stops there; the row says how to go on', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(cutOffStatus(running(), iso('02:20'))!), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-page')).toHaveAttribute('data-phase', 'cut off');
    await expect(page.getByTestId('runner-said')).toHaveText('The last run was cut off at 02:00 (the PC went off or the runner was closed) while building alpha Batch B. Start the runner to go on.');
    await looksLikeAButton(page.getByTestId('runner-page').getByTestId('run-start-button'));
    await expect(page.getByTestId('runner-stopped')).toHaveText('The run was cut off at alpha Batch B.');
    await expect(page.getByTestId('runner-end')).toHaveCount(0);
    await expect(words(page).nth(2)).toHaveText('cut off (building since 02:00). Start the runner to go on: it builds this again first.');
    await expect(words(page).nth(3)).toHaveText('not reached');
  });

  test('BL-65: a batch built again after a cut-off says so on its row', async ({ page }) => {
    const s = running();
    s.lines[2]!.continued = true;
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    await expect(words(page).nth(2)).toContainText('continued after a cut-off');
  });

  test('ended with a stopped batch: the bar stops where it stopped and names it; the stop says why in full', async ({ page }) => {
    const s = running({
      state: 'ended',
      updatedAt: iso('02:20'),
      endedAt: iso('02:20'),
      lines: [line('A', ['AL-1', 'AL-2'], 'built', '1.4.0', 45, 37), line('B', ['AL-4'], 'stopped', 'Tests failed in the e2e suite.', 60, 20), line(null, ['AL-5'], 'not reached', 'alpha stopped at alpha · Batch B · AL-4.', 40)],
    });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-said')).toHaveText('Last run ended 02:20: 1 built, 1 stopped (alpha Batch B), 1 not reached. Last report 02:20.');
    await expect(page.getByTestId('runner-bar-text')).toHaveText('1 of 3 batches done · about 31%'); // 45 / 145
    await expect(page.getByTestId('runner-stopped')).toHaveText('The run stopped at alpha Batch B.');
    await expect(page.getByTestId('runner-needs-you')).toHaveText('1 batch stopped and needs you: alpha Batch B'); // it asks something
    await expect(page.getByTestId('runner-end')).toHaveText('Ended 02:20 · took 1 h 35 min (the first guess was 2 h 25)'); // BL-89
    await expect(words(page).nth(1)).toHaveText('Stopped in the last run (today 02:20) · the runner will try it again · Waiting on your answer: which colour should it be? · took 20 min (guess was 60)');
    // BL-67: the last words are in a fold, closed by default; an old file names no built / not built IDs
    const stop = page.getByTestId('runner-row').nth(1).getByTestId('runner-stop');
    await expect(stop.getByTestId('runner-stop-words-text')).toBeHidden();
    await stop.getByText("The session's last words").click();
    await expect(stop.locator('details p')).toHaveText(['This batch stopped · the run ended here', 'Tests failed in the e2e suite.']); // BL-85
    await expect(stop.getByTestId('runner-stop-built')).toHaveCount(0);
    await expect(words(page).nth(2)).toHaveText('not reached: alpha stopped at alpha · Batch B · AL-4.');
  });

  test('BL-67: a batch that stopped while the run goes on: went on, not built IDs, the question or the report, the fold, needs you', async ({ page }) => {
    const cut = 'Playwright run locally (271) passed. **Needs your attention:** - GitHub' + "'s ".padEnd(200, 'x');
    const stopped: StatusLine = { ...line('B', ['AL-3', 'AL-4'], 'stopped', cut, null, 17), notBuilt: ['AL-3', 'AL-4'], builtIds: [] };
    const s = running({ lines: [line('A', ['AL-1', 'AL-2'], 'built', '1.4.0', 45, 37), stopped, line(null, ['AL-5'], 'building', iso('02:00'), 40)] });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    const row = page.getByTestId('runner-row').nth(1);
    await expect(row.getByTestId('runner-row-words')).toHaveText('This batch stopped · the runner went on to the next one · took 17 min (no guess)');
    await expect(row.getByTestId('runner-stop-built')).toHaveText('Not built: AL-3, AL-4.');
    // AL-3 asks a question (its Blocked line in alpha's FEATURE_BACKLOG.md); AL-4 asks nothing: read the report
    const needs = row.getByTestId('runner-stop-need');
    await expect(needs.nth(0)).toContainText('Waiting on your answer: which colour should it be?');
    await expect(needs.nth(1)).toContainText('No question found. Read the report');
    await expect(needs.nth(1).getByTestId('runner-stop-report')).toHaveAttribute('href', /\/alpha\/blob\/main\/REPORTS\.md$/);
    // the last words: folded, plain text, cut short
    await row.getByText("The session's last words").click();
    const said = row.getByTestId('runner-stop-words-text');
    await expect(said).toContainText('Needs your attention:');
    await expect(said).not.toContainText('**');
    await expect(said).toHaveText(/… \(cut short\)$/);
    // the count line: a stopped batch is not done, and one sentence names it with a link to its row
    await expect(page.getByTestId('runner-bar-text')).toContainText('1 of 3 batches done');
    await expect(page.getByTestId('runner-needs-you')).toHaveText('1 batch stopped and needs you: alpha Batch B');
    await page.getByTestId('runner-needs-you-link').click();
    await expect(row).toBeInViewport();
    // the Answer link opens the home page at that item's card under Your turn › Answer these
    await needs.nth(0).getByTestId('runner-stop-answer').click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('#stuck-alpha-AL-3')).toBeInViewport();
    // the Run list box mark says the same, never a bare stopped
    await expect(page.getByTestId('run-list').getByTestId('run-mark').filter({ hasText: '■' })).toHaveText('■ This batch stopped · the runner went on to the next one');
  });

  test('BL-85: an old stop the runner simply tries again is grey, not a warning', async ({ page }) => {
    const s = running({ state: 'ended', endedAt: iso('02:20'), lines: [line('A', ['AL-1', 'AL-2'], 'stopped', null, 45, 37)] });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    await expect(words(page)).toHaveText('Stopped in the last run (today 02:20) · the runner will try it again · took 37 min (guess was 45)');
    expect(await words(page).evaluate((el) => getComputedStyle(el).color)).toBe('rgb(139, 147, 163)'); // --muted
    await expect(page.getByTestId('runner-needs-you')).toHaveCount(0); // it does not need the owner
    await page.getByText('What happened in that run').click(); // no last words: the fold still says what happened
    await expect(page.getByTestId('runner-stop-was')).toHaveText('This batch stopped · the run ended here');
    await expect(page.getByTestId('runner-stop-was')).toBeVisible();
  });

  test('ended, all built: 100%', async ({ page }) => {
    const s = running({ state: 'ended', endedAt: iso('02:20'), lines: [line('A', ['AL-1', 'AL-2'], 'built', '1.4.0', 45, 37), line('B', ['AL-4'], 'built', '1.5.0', 60, 50)] });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-bar-text')).toHaveText('2 of 2 batches done · 100%');
    expect(await width(page, 'runner-bar-fill')).toBe(100);
    await expect(page.getByTestId('runner-stopped')).toHaveCount(0);
  });

  test('an old status file without minutes: batches only', async ({ page }) => {
    const s = running({ lines: [line('A', ['AL-1', 'AL-2'], 'built', '1.4.0'), line('B', ['AL-4'], 'building', iso('02:00')), line(null, ['AL-5'], 'waiting', null)] });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s) }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-bar-text')).toHaveText('1 of 3 batches done · 33%');
    await expect(page.getByTestId('runner-end')).toHaveCount(0);
    await expect(page.getByTestId('runner-how')).toContainText('no time guesses, so the bar counts batches only');
    expect(await width(page, 'runner-row-bar-fill', 1)).toBe(0);
  });

  test('no run ever: says so, with the Start button', async ({ page }) => {
    await site(page, () => ({ 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-never')).toHaveText('The runner has not run yet.');
    await expect(page.getByTestId('runner-page').getByTestId('run-start-button')).toBeVisible();
  });

  test('BL-66: the last sign of life under the top line, said to be the runner’s last report; an old file shows none', async ({ page }) => {
    let text = runnerStatusText(running({ saveEveryMinutes: 10, updatedAt: iso('02:20'), lastSignAt: iso('02:26') }));
    await site(page, () => ({ 'RUNNER_STATUS.md': text }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-life')).toContainText('Building alpha · Batch B · 30 min so far · last sign of life 4 min ago.');
    await expect(page.getByTestId('runner-life-note')).toContainText("This is the runner's last report, not a live view");
    await expect(page.getByTestId('runner-how')).toContainText('The runner tells this page when a batch starts, every 10 min while it builds, and when it ends.');
    text = runnerStatusText(running());
    await page.reload();
    await expect(page.getByTestId('runner-said')).toBeVisible();
    await expect(page.getByTestId('runner-life')).toHaveCount(0);
    await expect(page.getByTestId('runner-how')).toContainText('The runner tells this page only when a batch starts and when it ends.');
  });

  test('BL-78: standing in line for the full check: its own words and colour, never "over the guess"; a check of 41 min is named; also on the Run list', async ({ page }) => {
    const s = running({ saveEveryMinutes: 10, updatedAt: iso('02:28'), lastSignAt: iso('02:09'), fullCheck: { repo: 'gauntlet', since: iso('01:47') } });
    s.lines[2] = { ...s.lines[2]!, guess: 12, waitingSince: iso('02:09'), waitingFor: 'gauntlet' };
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    await expect(words(page).nth(2)).toHaveText('waiting for the full check · gauntlet has it · 21 min in line · built for 9 min · guess 12 min');
    const row = page.getByTestId('runner-row').nth(2);
    await expect(row).toHaveAttribute('data-in-line', 'true');
    await expect(row).not.toHaveAttribute('data-over');
    const colour = (n: number) => words(page).nth(n).evaluate((el) => getComputedStyle(el).color);
    expect(await colour(2)).toBe('rgb(183, 155, 255)');
    expect(await colour(3)).not.toBe('rgb(183, 155, 255)');
    await expect(page.getByTestId('runner-life')).toContainText('alpha · Batch B is waiting for the full check · gauntlet has it · 21 min in line · built for 9 min.');
    await expect(page.getByTestId('runner-long-check')).toContainText("gauntlet's full check has been running 41 min.");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.goto('/#/');
    await expect(page.getByTestId('run-mark').nth(1)).toHaveText('⧗ waiting for the full check · gauntlet has it · 21 min in line');
    await expect(page.getByTestId('run-mark').nth(1)).toHaveAttribute('data-mark', 'in-line');
  });

  test('BL-80: a stopped batch with work left on the PC: what is finished, the sentence to copy, the files; the Run list says it too', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const s = running();
    s.lines[2] = { ...s.lines[2]!, state: 'stopped', detail: 'Stopped: too long.', took: 180, notBuilt: ['AL-4'], builtIds: [], left: { commits: 2, ids: ['AL-4'], files: ['?? notes.txt'] } };
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(s), 'RUNNER_CHECK.md': check }));
    await page.goto('/#/run');
    const say = 'AL-4 is committed locally but not pushed. Some changed files are not committed: read them first. Run the full check and push.';
    await expect(page.getByTestId('runner-stop-left')).toContainText('AL-4 is committed on this PC but not pushed (2 commits). 1 changed file is not committed. To finish: open Claude Code in alpha and say');
    await expect(page.getByTestId('runner-stop-say')).toHaveText(say);
    await expect(page.getByTestId('runner-stop-file')).toHaveText(['?? notes.txt']);
    await expect(page.getByTestId('runner-stop-need')).toHaveCount(0); // it waits for the push, not for an answer
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    await page.getByRole('button', { name: 'Copy what to say in alpha' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(say);
    await page.goto('/#/');
    await expect(page.getByTestId('run-mark').nth(1)).toContainText('AL-4 is committed on this PC but not pushed');
  });

  test('phone width: rows stack, bars full width, no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await site(page, () => ({ 'RUNNER_STATUS.md': runnerStatusText(running()) }));
    await page.goto('/#/run');
    await expect(page.getByTestId('runner-row')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const row = await page.getByTestId('runner-row').nth(2).boundingBox();
    const bar = await page.getByTestId('runner-row-bar').nth(2).boundingBox();
    expect(bar!.width).toBeGreaterThan(row!.width * 0.85);
  });
});
