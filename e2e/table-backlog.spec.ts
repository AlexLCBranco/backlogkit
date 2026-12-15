// BL-48: a repo that writes its plan as a table (selfchat, from a saved copy of its real FEATURE_BACKLOG.md) shows its
// items like every other repo's, against the built site with GitHub mocked.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loadAll } from '../lib/github.mjs';
import { mockGithub, projectsJson } from '../tests/fixtures';

const SELFCHAT = readFileSync(new URL('../tests/selfchat-backlog.md', import.meta.url), 'utf8');
const SELFCHAT_1215 = readFileSync(new URL('../tests/selfchat-backlog-2026-12-15.md', import.meta.url), 'utf8');

async function searchAll(page: Page, words: string) {
  await page.keyboard.press('Control+k');
  await page.getByTestId('go-input').fill(words);
  await page.getByTestId('go-item').filter({ hasText: `Search everything for “${words}”` }).click();
}

async function tableData(backlog = SELFCHAT) {
  const { fetchImpl } = mockGithub({
    repos: [{ name: 'selfchat', backlog_changed: '2026-12-13T10:00:00Z', created_at: '2026-01-01T00:00:00Z' }],
    files: { selfchat: { 'FEATURE_BACKLOG.md': backlog, 'BUILT.md': '# Built\n\n## 2026-12-10\n- SC-22 — SelfChat on the phone (v3.4.0)\n' } },
    projectsJson: projectsJson([{ repo: 'selfchat', description: 'Notes to self', url: null, status: 'active', devices: ['desktop'] }]),
  });
  return loadAll({ token: 'e2e-secret-token-value', fetchImpl });
}

test.describe('A plan written as a table (BL-48)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');

  test('searching "SC-36" shows its box; its items are in "Will be built next"; nothing is reported unread', async ({ page }) => {
    const data = await tableData();
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    await expect(page.getByTestId('lane-next')).toContainText('SC-29');
    await expect(page.getByTestId('lane-next')).toContainText('SC-37');
    await expect(page.locator('[data-kind="unread"]')).toHaveCount(0);

    await searchAll(page, 'SC-36');
    const box = page.getByTestId('code-box');
    await expect(box.getByTestId('code-id')).toHaveText('SC-36');
    await expect(box.getByTestId('code-title')).toHaveText('SelfChat is laggy: measure, then fix');
    await expect(box.getByTestId('code-repo')).toHaveText('selfchat');
    await expect(box.getByTestId('code-short')).toHaveText('SelfChat is laggy: measure, then fix') // BL-51: the Feature cell;
    // A table row has no heading to jump to: the link opens the file.
    await expect(box.getByTestId('code-link')).toHaveAttribute('href', /\/selfchat\/blob\/[^#]+\/FEATURE_BACKLOG\.md$/);
  });

  test('BL-51: selfchat rows show their names in their batches, none says only "Approved" and a date', async ({ page }) => {
    const data = await tableData(SELFCHAT_1215);
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const lane = page.getByTestId('lane-next');
    await expect(lane).toContainText('Several pictures in one message');
    await expect(lane).toContainText('Stickers on messages with pictures');
    await expect(lane).toContainText('Chat powers: the batch tools belong to the Backlog chat only');
    await expect(lane).toContainText('Batch A · 2 items');
    await expect(lane).not.toContainText('Not in a batch yet');
    const lines = (await lane.innerText()).split('\n').map((l) => l.trim());
    expect(lines.filter((l) => /^Approved\.?( \d{4}-\d{2}-\d{2}\.?)?$/.test(l))).toEqual([]);
  });
});
