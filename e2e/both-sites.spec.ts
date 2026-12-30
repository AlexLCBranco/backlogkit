// BL-82: the "Public vs private" page, against the built site with GitHub and both sites' versions answered here.
import { expect, test } from '@playwright/test';
import { addSiteChange } from '../lib/moves.mjs';
import { CK_IDEAS, bothData } from '../tests/both-sites-fixtures';

test.describe('Public vs private (BL-82)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');

  test('the red line for 1.218.2 against 1.181.0, the table, its filters, and a row’s menu saves the wish, with Undo (BL-88)', async ({ page }) => {
    let ideas = CK_IDEAS;
    const sent: Record<string, string>[] = [];
    const asked: string[] = [];
    page.on('request', (r) => asked.push(r.url()));
    await page.route('**/api/projects', async (r) => r.fulfill({ json: { ...(await bothData(ideas)), canMove: true } }));
    await page.route('**/api/versions', (r) => r.fulfill({ json: { versions: { calendarkit: { private: '1.218.2', public: '1.181.0' }, rotationkit: { private: '0.28.0', public: null } } } }));
    await page.route('**/api/move', async (r) => {
      const b = r.request().postDataJSON();
      if (b.action === 'check') return r.fulfill({ json: { ok: true } });
      if (b.action === 'undo') {
        ideas = CK_IDEAS;
        return r.fulfill({ json: { ok: true, message: 'Undone: your words are taken out of the ideas again.', updates: [{ repo: b.repo, ideas: (await bothData(ideas)).projects.find((x) => x.repo === b.repo)!.ideas }] } });
      }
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
    await expect(ck.getByTestId('both-row')).toHaveCount(9);
    await expect(ck.locator('.both-group-name')).toHaveText(['Slate', 'Cup', 'Schedule', 'Site', 'Other']);
    await expect(page.locator('#both-sites-rotationkit').getByTestId('both-versions')).toHaveText('Private v0.28.0 ↗ · Public: not live yet');
    await expect(page.locator('#both-sites-tomb')).toHaveCount(0);

    // The filters: one click, a step of ← →, no jump to the top, and as you left it when you come back.
    const chips = ck.locator('.both-filters button');
    await expect(chips).toHaveText(['All 9', 'Only private 5', 'Only public 2', 'Different 2']);
    await page.setViewportSize({ width: 1280, height: 400 });
    await page.evaluate(() => scrollTo(0, 60));
    await chips.nth(3).click();
    await expect(ck.getByTestId('both-row')).toHaveCount(2);
    await expect(page).toHaveURL(/#\/sites\?show=calendarkit:different$/);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await chips.nth(1).click();
    await expect(ck.getByTestId('both-row')).toHaveCount(5);
    await page.getByTestId('back').click();
    await expect(ck.getByTestId('both-row')).toHaveCount(2);
    await page.getByTestId('back').click();
    await expect(ck.getByTestId('both-row')).toHaveCount(9);
    await page.getByTestId('forward').click();
    await expect(ck.getByTestId('both-row')).toHaveCount(2);
    await page.getByTestId('where-built').click();
    await page.getByTestId('where-sites').click();
    await expect(ck.getByTestId('both-row')).toHaveCount(2);
    await chips.nth(0).click();
    await page.reload();
    await expect(ck.getByTestId('both-row')).toHaveCount(9);

    // Locked: no buttons, and the page says how to get them.
    await expect(ck.getByTestId('row-menu-button')).toHaveCount(0);
    await expect(page.getByTestId('both-locked')).toBeVisible();
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw');
    await page.keyboard.press('Enter');
    await expect(ck.getByTestId('row-menu-button')).toHaveCount(9);
    await expect(page.getByTestId('both-help')).toHaveText(' These buttons (⋯) change no site. They save your wish as an idea in that project, for Claude chat to plan.');

    // A ready-made sentence: refused once, then saved; the row is marked until Undo.
    const add = ck.getByTestId('both-row').filter({ hasText: 'Add to my calendar' });
    const pick = async (words: string) => {
      await add.getByTestId('row-menu-button').click();
      await expect(add.getByRole('menuitem')).toHaveText(['Take this off the public site', 'Make it private only', 'Something else…']);
      await add.getByRole('menuitem', { name: words }).click();
    };
    await pick('Make it private only');
    await expect(page.getByTestId('notice')).toContainText('Not saved. Try again.');
    await expect(add.getByTestId('both-asked')).toHaveCount(0);
    await pick('Make it private only');
    await expect(add.getByTestId('both-asked')).toHaveText('asked 26 Dec');
    await expect(ck.getByTestId('both-asked')).toHaveCount(1);
    expect(sent[1]).toEqual({ action: 'site-change', repo: 'calendarkit', list: 'Only on the public site', line: '"Add to my calendar" in a game\'s menu: Google Calendar, or a file for any other calendar', answer: 'Make it private only' });
    await expect(page.getByTestId('notice')).toContainText("Saved in calendarkit's ideas as I-2");
    await page.getByTestId('undo').click();
    await expect(add.getByTestId('both-asked')).toHaveCount(0);

    // His own words.
    const cal = ck.getByTestId('both-row').filter({ hasText: 'The team calendar' });
    await cal.getByTestId('row-menu-button').click();
    await cal.getByRole('menuitem', { name: 'Something else…' }).click();
    const box = ck.getByTestId('change-box');
    await expect(box).toContainText('What should change about “The team calendar: small squares on the public one”?');
    await page.keyboard.type('Same squares on both');
    await page.keyboard.press('Enter');
    await expect(box).toHaveCount(0);
    await expect(cal.getByTestId('both-asked')).toHaveText('asked 26 Dec');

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

  test('1900 px wide: nothing in a row is cut (BL-88)', async ({ page }) => {
    await page.setViewportSize({ width: 1900, height: 1000 });
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await bothData() }));
    await page.route('**/api/versions', (r) => r.fulfill({ status: 502, json: { error: 'down' } }));
    await page.goto('/#/sites');
    const cells = page.locator('#both-sites-calendarkit tbody :is(th, td)');
    await expect(cells).toHaveCount(5 + 9 * 3);
    expect(await cells.evaluateAll((all) => all.filter((c) => c.scrollWidth > c.clientWidth || c.scrollHeight > c.clientHeight + 1 || getComputedStyle(c).textOverflow === 'ellipsis').map((c) => c.textContent))).toEqual([]);
    // and every row is as tall as the others; the longest line may wrap (it does with Linux's fonts)
    const heights = await page.locator('#both-sites-calendarkit').getByTestId('both-row').filter({ hasNotText: 'Live scores' }).evaluateAll((all) => all.map((r) => Math.round(r.getBoundingClientRect().height)));
    expect(heights).toHaveLength(8);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  });
});
