// BL-42: "Answer these" shows the question, and only real questions. The owner's two rows of 2026-12-08
// (tests/ask-fixtures.ts), against the built site with GitHub mocked.
import { expect, test } from '@playwright/test';
import { answerBlocked } from '../lib/moves.mjs';
import { ASK_FILES, GT24_Q1, GT24_Q3, GT24_Q4, GT_BACKLOG } from '../tests/ask-fixtures';
import { waitData } from '../tests/wait-fixtures';

const live = !!process.env.LIVE_URL;

test.describe('Answer these: the question, and only real questions (BL-42)', () => {
  test.skip(live, 'local only');

  test('BT-46 asks nothing, so it is under "Run these" with the words to say; GT-24 shows its three questions', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const data = await waitData(ASK_FILES);
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');

    const answers = page.getByTestId('turn-answer');
    await expect(answers.locator('h3')).toHaveText('Answer these (1)');
    await expect(answers.getByTestId('stuck-card').locator('summary .id')).toHaveText(['GT-24']);
    await expect(answers).not.toContainText('BT-46');
    const card = answers.getByTestId('stuck-card');
    await expect(card.getByTestId('row-why')).toHaveText('Asks you 3 things');
    await expect(card.getByTestId('question').getByTestId('blocked-note')).toHaveText([GT24_Q1, GT24_Q3, GT24_Q4]);
    // One question per line: each starts under the one before.
    const tops = await card.getByTestId('question').evaluateAll((qs) => qs.map((q) => q.getBoundingClientRect().top));
    expect(tops[1]!).toBeGreaterThan(tops[0]!);
    expect(tops[2]!).toBeGreaterThan(tops[1]!);

    const run = page.getByTestId('turn-run');
    await expect(run.locator('h3')).toHaveText('Run these (3)');
    const rows = run.getByTestId('session-row');
    await expect(rows.locator('.session-label')).toHaveText(['Not in a batch yet · BT-90', 'BT-46 alone', 'Batch A']);
    await expect(rows.getByTestId('row-why')).toHaveText(['First in this project’s plan', 'Everything it waited for is built: gauntlet GT-23', 'First in this project’s plan']);
    const bt46 = rows.nth(1);
    await expect(bt46).toHaveAttribute('data-repo', 'bettracker');
    await expect(bt46.getByTestId('copy-message')).toHaveText('Build BT-46.');
    await bt46.getByTestId('copy-message').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'Build BT-46. BacklogKit says BT-46 waited only for gauntlet GT-23, and that is built now. If you read something else on main, build nothing and tell me the difference.',
    );
    // Nothing is wider than the window.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('answering one question keeps the other two open, without a reload', async ({ page }) => {
    let backlog = GT_BACKLOG;
    const sent: unknown[] = [];
    const load = async () => ({ ...(await waitData({ ...ASK_FILES, gauntlet: { ...ASK_FILES.gauntlet, 'FEATURE_BACKLOG.md': backlog } })), canMove: true });
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await load() }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      backlog = answerBlocked({ backlog, id: body.id, answer: body.answer, date: '2026-12-09', question: body.question }).backlog;
      const g = (await load()).projects.find((p: { repo: string }) => p.repo === 'gauntlet')!;
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [g] } });
    });
    await page.goto('/');
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw-e2e');
    await page.getByRole('button', { name: 'Unlock' }).click();

    const card = page.getByTestId('turn-answer').getByTestId('stuck-card');
    await expect(card.getByTestId('answer')).toHaveCount(3);
    const q3 = card.getByTestId('question').nth(1);
    await q3.getByTestId('answer').click();
    await q3.getByLabel('Answer for GT-24, question 2').fill('No, never freeze.');
    await q3.getByRole('button', { name: 'Send' }).click();
    await expect(card.getByTestId('row-why')).toHaveText('Asks you 2 things');
    await expect(card.getByTestId('question').getByTestId('blocked-note')).toHaveText([GT24_Q1, GT24_Q4]);
    expect(sent).toEqual([{ action: 'answer', repo: 'gauntlet', id: 'GT-24', answer: 'No, never freeze.', question: GT24_Q3 }]);
    expect(backlog).toContain(`**Answered (2026-12-09):** ${GT24_Q3} → No, never freeze.`);
  });

  test('Enter sends the answer once, Shift+Enter makes a new line, an empty Enter asks for an answer (BL-70)', async ({ page }) => {
    const sent: { answer: string }[] = [];
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    const data = { ...(await waitData(ASK_FILES)), canMove: true };
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      await held; // still sending until the test says so
      const backlog = answerBlocked({ backlog: GT_BACKLOG, id: body.id, answer: body.answer, date: '2026-12-18', question: body.question }).backlog;
      const after = await waitData({ ...ASK_FILES, gauntlet: { ...ASK_FILES.gauntlet, 'FEATURE_BACKLOG.md': backlog } });
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [after.projects.find((p: { repo: string }) => p.repo === 'gauntlet')!] } });
    });
    await page.goto('/');
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw-e2e');
    await page.getByRole('button', { name: 'Unlock' }).click();

    const card = page.getByTestId('turn-answer').getByTestId('stuck-card');
    const q3 = card.getByTestId('question').nth(1);
    await q3.getByTestId('answer').click();
    const form = q3.getByTestId('answer-form');
    await expect(form.getByRole('button')).toHaveText(['Send', 'Cancel']);
    const box = q3.getByLabel('Answer for GT-24, question 2');
    await expect(box).toBeFocused();

    await box.press('Enter');
    await expect(q3.getByTestId('answer-error')).toHaveText('Type an answer first.');
    await expect(box).toHaveValue('');
    expect(sent).toEqual([]);

    await box.pressSequentially('No.');
    await box.press('Shift+Enter');
    await box.pressSequentially('Never freeze.');
    await expect(box).toHaveValue('No.\nNever freeze.');
    expect(sent).toEqual([]);

    await box.press('Enter');
    await box.press('Enter'); // still sending: nothing more goes out
    await expect(form.getByRole('button').first()).toBeDisabled();
    await expect(box).toHaveValue('No.\nNever freeze.');
    release();
    await expect(card.getByTestId('row-why')).toHaveText('Asks you 2 things');
    expect(sent.map((s) => s.answer)).toEqual(['No.\nNever freeze.']);
  });
});
