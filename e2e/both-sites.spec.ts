// BL-82: the "Public vs private" page, against the built site with GitHub and both sites' versions answered here.
import { expect, test } from '@playwright/test';
import { addSiteChange } from '../lib/moves.mjs';
import { CK_IDEAS, bothData } from '../tests/both-sites-fixtures';

test.describe('Public vs private (BL-82)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');

  test('the red line for 1.218.2 against 1.181.0, the three lists, and "change this" saves the quoted line', async ({ page }) => {
    let ideas = CK_IDEAS;
    const sent: Record<string, string>[] = [];
    const asked: string[] = [];
    page.on('request', (r) => asked.push(r.url()));
    await page.route('**/api/projects', async (r) => r.fulfill({ json: { ...(await bothData(ideas)), canMove: true } }));
    await page.route('**/api/versions', (r) => r.fulfill({ json: { versions: { calendarkit: { private: '1.218.2', public: '1.181.0' }, rotationkit: { private: '0.28.0', public: null } } } }));
    await page.route('**/api/move', async (r) => {
      const b = r.request().postDataJSON();
      if (b.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(b);
      if (sent.length === 1) return r.fulfill({ status: 409, json: { error: 'Not saved. Try again.' } });
      const out = addSiteChange({ ideasText: ideas, backlog: null, built: null, repo: b.repo, list: b.list, line: b.line, words: b.answer, date: '2026-12-26' });
      ideas = out.ideas;
      const p = (await bothData(ideas)).projects.find((x) => x.repo === b.repo)!;
      return r.fulfill({ json: { ok: true, message: `Saved in ${b.repo}'s ideas as ${out.id}, for Claude chat to turn into a backlog item.`, undo: { repo: b.repo, before: 'a', after: 'b' }, updates: [{ repo: b.repo, ideas: p.ideas }] } });
    });

    await page.goto('/');
    await page.getByTestId('where-sites').click();
    await expect(page).toHaveURL(/#\/sites$/);
    await expect(page).toHaveTitle('BacklogKit · Public vs private');

    const ck = page.locator('#both-sites-calendarkit');
    await expect(ck.getByTestId('both-versions')).toHaveText('Private v1.218.2 ↗ · Public v1.181.0 ↗ · public is 57 versions behind');
    await expect(ck.getByTestId('both-gap')).toHaveCSS('color', 'rgb(239, 107, 107)');
    await expect(ck.locator('.both-lists h3')).toHaveText(['Only on the private site 2', 'Only on the public site', 'Different on each site 1']);
    await expect(ck.getByTestId('both-coming-item')).toHaveCount(2);
    await expect(page.locator('#both-sites-rotationkit').getByTestId('both-versions')).toHaveText('Private v0.28.0 ↗ · Public: not live yet');
    await expect(page.locator('#both-sites-tomb')).toHaveCount(0);

    // Locked: no buttons, and the page says how to get them.
    await expect(ck.getByTestId('change-this')).toHaveCount(0);
    await expect(page.getByTestId('both-locked')).toBeVisible();
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw');
    await page.keyboard.press('Enter');
    await expect(ck.getByTestId('change-this')).toHaveCount(3);

    await ck.getByTestId('both-different').getByTestId('change-this').click();
    const box = ck.getByTestId('change-box');
    await expect(box).toContainText('What should change about “The team calendar: small squares on the public one”?');
    await page.keyboard.type('Same squares on both');
    await page.keyboard.press('Enter');
    await expect(box.getByTestId('answer-error')).toHaveText('Not saved. Try again.'); // the words are still there
    await page.keyboard.press('Enter');
    await expect(box).toHaveCount(0);
    expect(sent[1]).toEqual({ action: 'site-change', repo: 'calendarkit', list: 'Different on each site', line: 'The team calendar: small squares on the public one', answer: 'Same squares on both' });
    await expect(page.getByTestId('notice')).toContainText("Saved in calendarkit's ideas as I-2");
    await expect(page.getByTestId('undo')).toBeVisible();

    await page.getByTestId('where-ideas').click();
    await expect(page.locator('main')).toContainText('"The team calendar: small squares on the public one" → Same squares on both');
    expect(asked.filter((u) => u.includes('example.com'))).toEqual([]); // the browser itself asks neither site
  });

  test('phone width: no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await bothData() }));
    await page.route('**/api/versions', (r) => r.fulfill({ status: 502, json: { error: 'down' } }));
    await page.goto('/#/sites');
    await expect(page.locator('#both-sites-calendarkit').getByTestId('both-gap')).toHaveText(["could not read the private site's version", "could not read the public site's version"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
