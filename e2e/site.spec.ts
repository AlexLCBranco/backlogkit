// The site in a real browser. Locally: the built site with /api/projects mocked (fixture-data.ts). With LIVE_URL:
// the deployed site reading real GitHub, where only shape checks apply (the data changes every day).
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fixtureData } from './fixture-data';
import { BACKLOG, BUILT, IDEAS, mockGithub, projectsJson } from '../tests/fixtures';
import { loadAll } from '../lib/github.mjs';
import { SCREENSHOT_FILES } from '../tests/wait-fixtures';
import { answerBlocked, cutPlanned, heldToReady, ideaToHeld, setWhy } from '../lib/moves.mjs';
import { counts, parseBacklog, parseIdeas } from '../lib/lists.mjs';

const live = !!process.env.LIVE_URL;
const pkgVersion = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;

// The fixture's built days are 2026-11-12 … 2026-11-17; the board's clock is fixed so "last 7 days" stays stable.
const TODAY = new Date('2026-11-19T12:00:00');
// A row as "label | sentence | ID"; a sentence ending in * has the "no summary yet" tag (BL-15).
const lines = (page: Page, lane: string) =>
  page.getByTestId(`lane-${lane}`).getByTestId('board-item').locator('summary').evaluateAll((els) =>
    els.map((s) => {
      const title = s.querySelector('.title')!;
      const text = (title.firstChild!.textContent ?? '') + (title.querySelector('.no-summary') ? '*' : '');
      return [s.querySelector('.tag')!.textContent, text, s.querySelector('.id')?.textContent].filter(Boolean).join(' | ');
    }),
  );
const heads = (page: Page) => page.locator('[data-testid^="lane-"] > h2').allTextContents();
const stripNumbers = (page: Page) => page.getByTestId('strip').locator('b').allTextContents();
/** "Go anywhere" (Ctrl+K), type, and pick "Search everything for …". */
export async function searchAll(page: Page, words: string) {
  await page.keyboard.press('Control+k');
  await page.getByTestId('go-input').fill(words);
  await page.getByTestId('go-item').filter({ hasText: `Search everything for “${words}”` }).click();
}
const LANE_KEYS = ['next', 'stuck', 'waiting', 'ideas', 'done'];
const ALL_HEADS = ['Will be built next 4', 'Waiting 0', 'Waiting for your OK 1', 'Ideas 3', 'Done 4'];
const LONG = 'A very long title that keeps going well past the width of a narrow window so it has to wrap onto a second line';

test.describe('mocked GitHub', () => {
  test.skip(live, 'local only');

  test.beforeEach(async ({ page }) => {
    const data = await fixtureData();
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.clock.setFixedTime(TODAY);
  });

  test('home: five lanes in order, full width, number strip equal to the lane counts (BL-14)', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('BacklogKit · Home');
    await page.getByTestId('search').fill('demo');
    await expect(page).toHaveTitle('BacklogKit · search “demo”'); // BL-46
    await page.goto('/');
    const lanes = page.locator('[data-testid^="lane-"]');
    await expect.poll(() => lanes.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))).toEqual(LANE_KEYS.map((k) => `lane-${k}`));
    const boxes = await Promise.all(LANE_KEYS.map((k) => page.getByTestId(`lane-${k}`).boundingBox()));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i - 1]!.y + boxes[i - 1]!.height).toBeLessThanOrEqual(boxes[i]!.y); // top to bottom
    expect(boxes[0]!.width).toBeGreaterThan(page.viewportSize()!.width - 80);

    expect(await heads(page)).toEqual(ALL_HEADS);
    expect(await stripNumbers(page)).toEqual(['1', '0', '4', '1', '3', '4']);
    await expect(page.getByTestId('strip').locator('span')).toHaveText(['Needs your answer', 'Waiting', 'Will be built next', 'Waiting for your OK', 'Ideas', 'Done']);
    const strip = (await page.getByTestId('strip').boundingBox())!;
    expect(strip.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1); // BL-50: under "Will be built next"
    expect(strip.y).toBeLessThan(boxes[1]!.y); // above the other lanes

    expect(await lines(page, 'stuck')).toEqual([]); // DM-2 asks the owner something: it is in Your turn (BL-33)
    await expect(page.getByTestId('turn-answer').getByTestId('stuck-card').locator('summary .id')).toHaveText('DM-2');
    expect(await lines(page, 'next')).toEqual(['alpha | Alpha gets a plain sentence. | AL-1', 'alpha | Odd estimate* | AL-2', 'demo | First thing* | DM-1', `zulu | ${LONG}* | ZU-2`]);
    expect(await lines(page, 'waiting')).toEqual(['demo | Later thing* | DM-3']);
    await expect(page.getByTestId('lane-ideas').getByTestId('ideas-row')).toHaveText(['Needs your decision 1 Orphan gadget for no repo', 'No reason yet 2 Dark mode toggle']);
    await expect(page.getByTestId('done-summary')).toHaveText('4 new since you last looked'); // first visit: zulu's 11-12 is older than 7 days
    // BL-34: Done is a plain tile; only its number is green while something is new. Only "Needs your answer" is red.
    await expect(page.getByTestId('strip-done')).toHaveCSS('background-color', 'rgb(23, 26, 33)');
    await expect(page.getByTestId('strip-done').locator('b')).toHaveCSS('color', 'rgb(76, 195, 138)');
    await expect(page.getByTestId('strip-answer')).toHaveCSS('background-color', 'rgb(122, 31, 42)');
    for (const k of LANE_KEYS) await expect(page.getByTestId(`strip-${k}`)).toHaveCSS('background-color', 'rgb(23, 26, 33)');

    // BL-33: Waiting is no longer red.
    await expect(page.getByTestId('lane-stuck')).toHaveCSS('background-color', 'rgb(23, 26, 33)');
    await expect(page.getByTestId('lane-stuck').locator('h2')).not.toHaveCSS('color', 'rgb(255, 180, 180)');

    const row = page.getByTestId('lane-next').getByTestId('board-item').nth(2);
    await row.locator('summary').click();
    await expect(row.getByText('Line one of the spec.')).toBeVisible();
    await row.locator('summary').click();
    await expect(row.getByText('Line one of the spec.')).toBeHidden();
  });

  test('clicking a number scrolls to its lane (BL-14)', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 500 });
    await page.goto('/');
    await expect(page.getByTestId('lane-done')).toBeVisible();
    for (const k of ['done', 'ideas', 'stuck']) {
      await page.getByTestId(`strip-${k}`).click();
      // At the top of the window, or (a lane near the end) the page scrolled as far as it goes with the lane in view.
      await expect
        .poll(() => page.getByTestId(`lane-${k}`).evaluate((e) => {
          const r = e.getBoundingClientRect();
          const atEnd = Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 2;
          return r.top >= 0 && (r.top < 120 || (atEnd && scrollY > 0 && r.top < innerHeight));
        }))
        .toBe(true);
      await page.evaluate(() => scrollTo(0, 0));
    }
  });

  test('an empty lane shows its muted line; the Stuck number is grey at 0 (BL-14)', async ({ page }) => {
    await page.goto('/#/?q=AL-1');
    await expect(page.getByTestId('lane-stuck')).toContainText('Nothing is waiting.');
    await expect(page.getByTestId('lane-waiting')).toContainText('Nothing waiting for your OK.');
    await expect(page.getByTestId('lane-done')).toContainText('Nothing built matches.');
    await expect(page.getByTestId('lane-stuck').locator('.empty')).toHaveCSS('color', 'rgb(139, 147, 163)'); // muted
    await expect(page.getByTestId('strip-answer')).toHaveCSS('background-color', 'rgb(42, 45, 53)'); // grey at 0
    await expect(page.getByTestId('strip-done').locator('b')).not.toHaveCSS('color', 'rgb(76, 195, 138)'); // a search is not "new"
  });

  test('cards: project name as text, plain sentence first, ID at the right, no dots (BL-15)', async ({ page }) => {
    await page.goto('/');
    const card = page.getByTestId('lane-next').getByTestId('board-item').first();
    await expect(card).toBeVisible();
    const parts = await card.locator('summary > *').evaluateAll((els) => els.filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => ({ cls: e.className, text: e.textContent, x: e.getBoundingClientRect().x })));
    expect(parts[0]).toMatchObject({ cls: 'tag', text: 'alpha' });
    expect(parts[1]).toMatchObject({ cls: 'title', text: 'Alpha gets a plain sentence.' });
    expect(parts.at(-1)).toMatchObject({ cls: 'id', text: 'AL-1' });
    expect(parts.at(-1)!.x).toBeGreaterThan(page.viewportSize()!.width - 150); // at the right edge
    const plain = page.getByTestId('lane-next').getByTestId('board-item').nth(2);
    await expect(plain.locator('summary .title')).toHaveText('First thingno summary yet');
    await expect(plain.getByTestId('no-summary')).toBeVisible();
    await card.locator('summary').click();
    await expect(card.locator('.spec-title')).toHaveText('Alpha item');
    for (const hash of ['/', '/#/ideas', '/#/built']) {
      await page.goto(hash);
      await expect(page.getByTestId('repo-label').first()).toBeVisible();
      await expect(page.locator('.dot, [data-testid="repo-dot"]')).toHaveCount(0);
    }
  });

  test('a long title wraps instead of being cut off with "…" (BL-12)', async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await page.goto('/');
    const title = page.getByTestId('lane-next').getByTestId('board-item').last().locator('summary .title');
    await expect(title).toHaveText(`${LONG}no summary yet`);
    const m = await title.evaluate((e) => ({ overflow: getComputedStyle(e).textOverflow, lh: parseFloat(getComputedStyle(e).lineHeight), h: e.clientHeight, sh: e.scrollHeight, sw: e.scrollWidth, w: e.clientWidth }));
    expect(m.overflow).not.toBe('ellipsis');
    expect(m.h).toBeGreaterThan(m.lh * 1.5); // on two lines
    expect(m.sh).toBeLessThanOrEqual(m.h + 1); // nothing hidden
    expect(m.sw).toBeLessThanOrEqual(m.w + 1);
  });

  test('Done: new since your last visit, grouped by project; Mark all seen empties it and it stays empty (BL-18)', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-17T12:00:00')); // 7 days: 11-11 … 11-17, so zulu's 11-12 is in
    await page.goto('/');
    const done = page.getByTestId('lane-done');
    await expect(done.getByTestId('done-summary')).toHaveText('5 new since you last looked');
    await expect(done.locator('.done-row')).toHaveText(['▸demo 4 Newest thing (v1.3.0)', '▸zulu 1 Timed thing (v0.2.0)']); // the measured time is not part of the line
    await expect(done.getByTestId('done-item')).toHaveCount(0);
    await done.locator('.done-row').first().click();
    await expect(done.getByTestId('done-item').locator('.done-title')).toHaveText(['Newest thing (v1.3.0)', 'A fix without ID (v1.2.1)', 'v1.2.0: old style line', 'Older thing (v1.1.0)']);
    await expect(done.getByTestId('done-item').first().locator('.done-detail')).toHaveText('What the owner sees now.');
    await expect(done).not.toContainText('secret housekeeping'); // ### Internal left out
    await expect(page.getByTestId('strip-done').locator('b')).toHaveText('5');

    await page.reload(); // a reload marks nothing
    await expect(done.getByTestId('done-summary')).toHaveText('5 new since you last looked');
    await done.getByTestId('mark-seen').click();
    await expect(done.getByTestId('done-summary')).toHaveText('Nothing new · 5 built in the last 7 days');
    await expect(done.getByTestId('done-group')).toHaveCount(0);
    await expect(page.getByTestId('strip-done').locator('b')).toHaveText('0');
    await page.reload();
    await expect(done.getByTestId('done-summary')).toHaveText('Nothing new · 5 built in the last 7 days');
    await expect(done.getByTestId('done-group')).toHaveCount(0);

    await done.getByRole('link', { name: 'Everything built' }).click();
    await expect(page).toHaveURL(/#\/built$/);
    await expect(page.getByTestId('all-built-day').filter({ hasText: '2026-11-12' })).toContainText('ZU-1'); // older than 7 days
  });

  test('project chips: All projects first, at least 32 px tall, filter lanes and strip, kept in the address; cards and old URLs open it filtered', async ({ page }) => {
    await page.goto('/');
    const chips = page.getByRole('group', { name: 'Filter by project' }).getByRole('button');
    await expect(chips).toHaveText(['All projects', 'alpha', 'demo', 'zulu', 'broken']); // card sort order
    for (const h of await chips.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(32);
    const fill = (name: string) => chips.filter({ hasText: name }).evaluate((e) => getComputedStyle(e).backgroundColor);
    const off = await fill('alpha');
    await chips.filter({ hasText: 'alpha' }).click();
    await expect.poll(() => fill('alpha')).not.toBe(off);
    expect(await heads(page)).toEqual(['Will be built next 2', 'Waiting 0', 'Waiting for your OK 0', 'Ideas 0', 'Done 0']);
    expect(await stripNumbers(page)).toEqual(['0', '0', '2', '0', '0', '0']);
    await expect(page).toHaveURL(/#\/\?p=alpha$/);
    await page.reload();
    await expect(chips.filter({ hasText: 'alpha' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => stripNumbers(page)).toEqual(['0', '0', '2', '0', '0', '0']);
    await chips.filter({ hasText: 'All projects' }).click();
    await expect.poll(() => heads(page)).toEqual(ALL_HEADS);

    await page.getByRole('link', { name: 'Projects', exact: true }).click();
    await expect(page).toHaveTitle('BacklogKit · Projects');
    await page.getByTestId('card-demo').click({ position: { x: 200, y: 50 } });
    await expect(page).toHaveURL(/#\/\?p=demo$/);
    await expect(chips.filter({ hasText: 'demo' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => heads(page)).toEqual(['Will be built next 1', 'Waiting 0', 'Waiting for your OK 1', 'Ideas 2', 'Done 4']);

    await page.goto('/#/p/ZULU'); // an old project-page URL, any spelling
    await expect(page).toHaveURL(/#\/\?p=zulu$/);
    await expect(chips.filter({ hasText: 'zulu' })).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/#/all'); // the old All repos view
    await expect(page.getByTestId('lane-next')).toBeVisible();
  });

  test('copy button shows on hover of the line and copies without toggling it', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const clipboard = async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'); // Windows' clipboard reads back CRLF
    await page.goto('/');
    const row = page.getByTestId('lane-next').getByTestId('board-item').nth(2);
    const copy = row.getByRole('button', { name: 'Copy DM-1' });
    await expect(copy).toBeHidden();
    await row.locator('summary').hover();
    await expect(copy).toBeVisible();
    await copy.click();
    await expect(copy).toHaveAttribute('data-copied', 'true');
    expect(await clipboard()).toBe('### DM-1 — First thing\nLine one of the spec.\n- a bullet\n  continued');
    await expect(row).not.toHaveAttribute('open');

    await page.getByTestId('lane-done').locator('.done-row').first().click();
    const built = page.getByTestId('lane-done').getByTestId('done-item').first();
    await built.getByRole('button', { name: 'Copy DM-5' }).click();
    expect(await clipboard()).toBe('- DM-5 — Newest thing (v1.3.0)\n  What the owner sees now.');
  });

  test('search: "Go anywhere" → Search everything, from any page, searches every lane and the ideas', async ({ page }) => {
    await page.goto('/#/projects');
    await expect(page.getByTestId('card-demo')).toBeVisible();
    await searchAll(page, 'DM-5');
    const box = page.getByRole('searchbox', { name: 'Search' });
    await expect(box).toHaveValue('DM-5');
    await expect(page).toHaveTitle('BacklogKit · search “DM-5”');
    await expect(page.getByTestId('board-item')).toHaveCount(1);
    await expect(page.getByTestId('lane-done')).toContainText('Newest thing');
    await box.fill('ZU-1'); // older than 7 days: search looks at every day
    await expect(page.getByTestId('lane-done').getByTestId('board-item')).toHaveCount(1);
    await box.fill('thing');
    await expect.poll(() => heads(page)).toEqual(['Will be built next 1', 'Waiting 0', 'Waiting for your OK 1', 'Ideas 1', 'Done 3']); // "Something long" is an idea; ZU-1 is older than 7 days
    await page.goto('/#/ideas');
    await expect(page.getByTestId('why-decision')).toBeVisible();
    await searchAll(page, 'orphan'); // an idea
    await expect(page.getByTestId('lane-ideas').getByTestId('idea')).toHaveText(['Unassigned U-1 Orphan gadget for no repo']);
    await page.getByTestId('search-clear').click();
    await expect(page).toHaveTitle('BacklogKit · Home');
    await expect.poll(() => heads(page)).toEqual(ALL_HEADS);
  });

  test('the big search box answers "is it planned or built?" in one line per match; it is the same search as Ctrl+K (BL-39)', async ({ page }) => {
    await page.goto('/');
    const box = page.getByTestId('big-search').getByRole('searchbox', { name: 'Search' });
    await expect(box).toBeVisible();
    // On top: above "Your turn", and big.
    expect((await box.boundingBox())!.y).toBeLessThan((await page.getByTestId('your-turn').boundingBox())!.y);
    expect((await page.getByTestId('big-search').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ path: 'test-results/screens/bl39-home.png', fullPage: true }); // for the build report
    await box.fill('thing');
    const answer = page.getByTestId('answer-box');
    await expect(answer.getByTestId('answer-line').first()).toHaveText('demo First thing Planned · not in a batch');
    await expect(answer.getByTestId('answer-state').first()).toHaveCSS('font-weight', '700');
    expect((await answer.boundingBox())!.y).toBeLessThan((await page.getByTestId('lane-stuck').boundingBox())!.y);
    await page.screenshot({ path: 'test-results/screens/bl39-search.png' });
    // Ctrl+K shows what was typed; "Search everything" from there fills the big box.
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('go-input')).toHaveValue('thing');
    await page.getByTestId('go-input').fill('nothing like this');
    await page.getByTestId('go-item').filter({ hasText: 'Search everything for “nothing like this”' }).click();
    await expect(box).toHaveValue('nothing like this');
    await expect(answer.getByTestId('answer-none')).toHaveText('Nothing matches "nothing like this". It is not planned, built or in the ideas of any project.');
    // A line opens its card.
    await box.fill('thing');
    await answer.getByTestId('answer-line').first().click();
    await expect(page.getByTestId('code-box')).toContainText('First thing');
    await expect(page.getByTestId('answer-box')).toHaveCount(0); // an exact code: its own box only
    await page.getByTestId('search-clear').click();
    await expect(box).toHaveValue('');
    await expect(page.getByTestId('answer-box')).toHaveCount(0);
  });

  test('searching a code explains it in a box at the top; an unknown code says so (BL-20)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('lane-done')).toBeVisible();
    await expect(page.getByTestId('code-box')).toHaveCount(0);
    await searchAll(page, 'ck-17');
    const box = page.getByTestId('code-box');
    await expect(box.getByTestId('code-id')).toHaveText('CK-17');
    await expect(box.getByTestId('code-title')).toHaveText('Week view');
    await expect(box.getByTestId('code-repo')).toHaveText('zulu');
    await expect(box.getByTestId('code-state')).toHaveText('Built · v0.1.0 · 2026-10-01');
    await expect(box.getByTestId('code-short')).toHaveText('The calendar shows one week at a time.');
    await expect(box.getByTestId('code-link')).toHaveAttribute('href', 'https://github.com/AlexLCBranco/zulu/blob/main/BUILT.md');
    // Above the results, which stay below with the item in them.
    const top = (await box.boundingBox())!;
    expect(top.y + top.height).toBeLessThanOrEqual((await page.getByTestId('strip').boundingBox())!.y);
    await expect(page.getByTestId('lane-done').getByTestId('board-item')).toHaveCount(1);
    await expect(page.getByTestId('lane-done')).toContainText('Week view');

    const search = page.getByRole('searchbox', { name: 'Search' });
    await search.fill('CK-999');
    await expect(page.getByTestId('code-missing')).toHaveText('No feature has the code CK-999');
    await expect(page.getByTestId('code-hit')).toHaveCount(0);
    await expect(page.locator('[data-testid^="lane-"]')).toHaveCount(5);
    await search.fill('thing'); // ordinary words: no box
    await expect(page.getByTestId('code-box')).toHaveCount(0);
  });

  test('one vocabulary: none of Now, Next, Ready, Held, Planned as labels on any page (BL-14)', async ({ page }) => {
    const data = { ...(await fixtureData()), canMove: true };
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', (r) => r.fulfill({ json: { ok: true } }));
    await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw')); // unlocked: the buttons show too
    for (const hash of ['#/', '#/projects', '#/ideas', '#/built']) {
      await page.goto('/' + hash);
      await expect(page.locator('main')).not.toContainText('Reading GitHub');
      await expect(page.getByTestId('site-version')).toBeVisible();
      const words = await page.evaluate(() => {
        const root = document.body.cloneNode(true) as HTMLElement;
        root.querySelectorAll('.body').forEach((b) => b.remove()); // spec text is the owner's own words
        const attrs = [...root.querySelectorAll('[title],[aria-label],[placeholder]')].map((e) => `${e.getAttribute('title') ?? ''} ${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('placeholder') ?? ''}`);
        return `${root.innerText}\n${attrs.join('\n')}\n${document.title}`;
      });
      expect(words, hash).not.toMatch(/\b(Now|Next|Ready|Held|Planned)\b/);
    }
  });

  test('compact project cards: one-line meta, links, dashes, tooltip (BL-10)', async ({ page }) => {
    await page.goto('/#/projects');
    await expect(page.getByTestId('card-broken').getByRole('alert')).toContainText('HTTP 403');
    await expect(page.getByTestId('group-nofiles').getByTestId('card-bare')).toBeVisible();
    const demo = page.getByTestId('card-demo');
    await expect(demo.getByTestId('meta-line')).toHaveText('v1.3.0 · desktop · pushed 2026-11-17 · built 2026-11-17');
    await expect(demo.getByRole('link', { name: 'demo.vercel.app' })).toHaveAttribute('href', 'https://demo.vercel.app');
    await expect(demo.getByRole('link', { name: 'repo' })).toHaveAttribute('href', 'https://github.com/AlexLCBranco/demo');
    await expect(demo).toHaveAttribute('title', 'Suite time: last 3 min · longest 9 min\nEstimated: — (no estimates yet)');
    await expect(demo).not.toContainText('Backlog changed');
    const meta = (await demo.getByTestId('meta').boundingBox())!;
    expect(meta.height).toBeLessThan(45); // a line or two, not a block of rows
    // BL-60: the site link is on its own short line, so it never makes the meta line wrap
    await expect(demo.getByTestId('sites-line')).toHaveText('One site: demo.vercel.app');
    expect((await demo.getByTestId('sites-line').boundingBox())!.height).toBeLessThan(25);
    const alpha = page.getByTestId('card-alpha');
    await expect(alpha.getByTestId('meta-line')).toHaveText('— · — · pushed 2026-11-17 · built —');
    await expect(alpha.getByTestId('live-link')).toHaveText('—');
    await expect(alpha).toHaveAttribute('title', 'Suite time: —\nEstimated: build ~5 min · suite ~1 min (1 of 2 items estimated)');
  });

  test('sort switches (How) reorder the cards in each group; the order is in the address and survives a reload', async ({ page }) => {
    await page.goto('/#/projects');
    const active = page.getByTestId('group-active');
    const names = () => active.locator('.card').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)));
    const field = page.getByRole('radiogroup', { name: 'Sort projects by' });
    const dir = page.getByRole('radiogroup', { name: 'Sort direction' });
    await expect(field.getByRole('radio', { name: 'Backlog changed' })).toHaveAttribute('aria-checked', 'true'); // default
    await expect(dir.getByRole('radio', { name: 'Newest first' })).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/#\/projects\?sort=backlog-desc$/);
    await expect.poll(names).toEqual(['alpha', 'demo', 'zulu', 'broken']); // unknown date (broken) last

    await field.getByRole('radio', { name: 'Name' }).click();
    await expect.poll(names).toEqual(['alpha', 'broken', 'demo', 'zulu']); // A–Z
    await dir.getByRole('radio', { name: 'Z–A' }).click();
    await expect.poll(names).toEqual(['zulu', 'demo', 'broken', 'alpha']);
    await field.getByRole('radio', { name: 'Created' }).click();
    await dir.getByRole('radio', { name: 'Oldest first' }).click();
    await expect.poll(names).toEqual(['alpha', 'demo', 'broken', 'zulu']); // broken: the mock's default 2026-01-01
    await field.getByRole('radio', { name: 'Backlog changed' }).click();
    await dir.getByRole('radio', { name: 'Oldest first' }).click();
    await expect.poll(names).toEqual(['zulu', 'demo', 'alpha', 'broken']);
    await expect(page).toHaveURL(/#\/projects\?sort=backlog-asc$/);

    await page.reload();
    await expect(dir.getByRole('radio', { name: 'Oldest first' })).toHaveAttribute('aria-checked', 'true');
    await expect.poll(names).toEqual(['zulu', 'demo', 'alpha', 'broken']);
    await page.getByRole('link', { name: 'Home', exact: true }).click(); // the home page groups by the same order
    await expect(page.getByRole('group', { name: 'Filter by project' }).getByRole('button')).toHaveText(['All projects', 'zulu', 'demo', 'alpha', 'broken']);
  });

  test('the tab title follows the page (BL-6)', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('BacklogKit · Home');
    await page.getByRole('link', { name: 'Projects', exact: true }).click();
    await expect(page).toHaveTitle('BacklogKit · Projects');
    await page.getByRole('link', { name: 'Ideas', exact: true }).click();
    await expect(page).toHaveTitle('BacklogKit · Ideas');
    await page.goto('/#/built');
    await expect(page).toHaveTitle('BacklogKit · Built');
    await searchAll(page, 'thing');
    await expect(page).toHaveTitle('BacklogKit · search “thing”');
  });

  test('Ideas page: grouped by reason in order with counts, notes under the idea, copy keeps the whole line (BL-7, BL-17)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await page.getByRole('link', { name: 'Ideas', exact: true }).click();
    await expect(page).toHaveURL(/#\/ideas$/);
    await expect(page.locator('[data-testid^="why-"] h3')).toHaveText(['Needs your decision 1', 'Waiting on something 0', 'Paywall 0', 'Too big, needs splitting 0', 'Not important yet 0', 'No reason yet 2', 'Maybe never 0']);
    const decision = page.getByTestId('why-decision');
    await expect(decision.locator('.idea-main')).toHaveText('Unassigned U-1 Orphan gadget for no repo');
    await expect(decision.getByTestId('idea-note')).toHaveText('2026-11-18');
    await expect(decision.getByTestId('idea-note')).toHaveCSS('font-size', '12px');
    await expect(page.getByTestId('why-none').locator('.idea-main')).toHaveText(['demo I-1 Dark mode toggle', 'demo I-2 Something long that wraps']);
    await expect(page.getByTestId('why-never')).not.toHaveAttribute('open');

    await decision.getByRole('button', { name: 'Copy U-1' }).click();
    expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe('- U-1 — Orphan gadget for no repo (2026-11-18) [why: decision]');

    // A home row opens the Ideas page at its group.
    await page.goto('/');
    await page.getByTestId('lane-ideas').getByTestId('ideas-row').last().click();
    await expect(page).toHaveURL(/#\/ideas\/none$/);
  });

  test('Ideas page: the reason dropdown (owner only) sends the right request and regroups (BL-17)', async ({ page }) => {
    const data = { ...(await fixtureData()), canMove: true };
    let ideas = IDEAS;
    const sent: unknown[] = [];
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      ideas = setWhy(ideas, body.id, body.why).ideas;
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [{ repo: 'demo', ideas: parseIdeas(ideas) }] } });
    });
    await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw'));
    await page.goto('/#/ideas');
    const pick = page.getByLabel('Reason for I-2');
    await expect(pick).toHaveValue('none');
    await pick.selectOption({ label: 'Too big, needs splitting' });
    await expect(page.getByTestId('why-too-big').locator('.idea-main')).toContainText('Something long that wraps');
    await expect(page.locator('[data-testid^="why-"] h3')).toHaveText(['Needs your decision 1', 'Waiting on something 0', 'Paywall 0', 'Too big, needs splitting 1', 'Not important yet 0', 'No reason yet 1', 'Maybe never 0']);
    expect(sent).toEqual([{ action: 'reason', repo: 'demo', id: 'I-2', why: 'too-big' }]);
  });

  test('an idea tagged paywall shows under "Paywall"; the reason picker offers "Paywall" and sends it (BL-22)', async ({ page }) => {
    let ideas = '# Ideas\n\n- I-15 — Bookmaker odds (2026-11-21) [why: paywall]\n- I-16 — Live odds\n  feed (2026-11-21) [why: waiting]\n';
    const { fetchImpl } = mockGithub({
      repos: [{ name: 'footy' }],
      files: { footy: { 'FEATURE_BACKLOG.md': '## Ready\n', 'IDEAS.md': ideas } },
      projectsJson: projectsJson([{ repo: 'footy', description: null, url: null, status: 'active', devices: null }]),
    });
    const data = { ...(await loadAll({ token: 'e2e-secret-token-value', fetchImpl })), canMove: true };
    const sent: unknown[] = [];
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      ideas = setWhy(ideas, body.id, body.why).ideas;
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [{ repo: 'footy', ideas: parseIdeas(ideas) }] } });
    });
    await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw'));
    await page.goto('/#/ideas');
    await expect(page.locator('[data-testid^="why-"] h3')).toHaveText(['Needs your decision 0', 'Waiting on something 1', 'Paywall 1', 'Too big, needs splitting 0', 'Not important yet 0', 'No reason yet 0', 'Maybe never 0']);
    const paywall = page.getByTestId('why-paywall');
    await expect(paywall.getByTestId('reason-hint')).toHaveText('Needs something that costs money.');
    await expect(paywall.locator('.idea-main')).toContainText('I-15 Bookmaker odds');
    await expect(page.getByLabel('Reason for I-15')).toHaveValue('paywall');
    const pick = page.getByLabel('Reason for I-16');
    await expect(pick.locator('option')).toHaveText(['Needs your decision', 'Waiting on something', 'Paywall', 'Too big, needs splitting', 'Not important yet', 'No reason yet', 'Maybe never']);
    await pick.selectOption({ label: 'Paywall' });
    await expect(paywall.locator('h3')).toHaveText('Paywall 2');
    expect(sent).toEqual([{ action: 'reason', repo: 'footy', id: 'I-16', why: 'paywall' }]);
    expect(ideas).toContain('feed (2026-11-21) [why: paywall]');
    // The home page's Ideas lane has a Paywall row that opens the group.
    await page.goto('/');
    await page.getByTestId('lane-ideas').getByTestId('ideas-row').filter({ hasText: 'Paywall' }).click();
    await expect(page).toHaveURL(/#\/ideas\/paywall$/);
  });

  test('time estimates on the home page: item badges, lane totals only where estimated, measured times (BL-8, BL-12)', async ({ page }) => {
    await page.goto('/');
    const now = page.getByTestId('lane-next');
    await expect(now.getByTestId('estimate-total')).toHaveText('Estimated: build ~5 min · suite ~1 min (1 of 4 items estimated)');
    await expect(page.getByTestId('lane-waiting').getByTestId('estimate-total')).toHaveCount(0); // nothing estimated: no line
    const items = now.getByTestId('board-item');
    await items.nth(0).locator('summary').click();
    await expect(items.nth(0).getByTestId('estimate')).toHaveText('build ~5 min · suite ~1 min');
    await items.nth(1).locator('summary').click();
    await expect(items.nth(1).getByTestId('estimate')).toHaveText('estimate unreadable');

    await page.goto('/#/built');
    await expect(page.getByTestId('all-built').getByTestId('took')).toHaveText('took 25 min · suite 4 min');
    await expect(page.getByTestId('all-built')).toContainText('ZU-1 Timed thing (v0.2.0)');
    await expect(page.getByTestId('all-built')).not.toContainText('(took');
  });

  test('one-click moves: hidden until the owner unlocks; Give OK and Plan it move items and stay unlocked (BL-11)', async ({ page }) => {
    // Moves off (the server has no OWNER_PASSWORD / GITHUB_WRITE_TOKEN): no Owner button, no move buttons.
    await page.goto('/');
    await expect(page.getByTestId('lane-next')).toBeVisible();
    await expect(page.getByTestId('owner')).toHaveCount(0);
    await expect(page.getByTestId('move')).toHaveCount(0);

    // Moves on: /api/move answered here with the real text edits; the password is checked like the server does.
    const data = { ...(await fixtureData()), canMove: true };
    const sent: unknown[] = [];
    let backlog = BACKLOG;
    let ideas = IDEAS;
    // GitHub's state as it is now (after the moves so far).
    await page.route('**/api/projects', (r) => {
      const planned = parseBacklog(backlog);
      const list = parseIdeas(ideas);
      r.fulfill({ json: { ...data, projects: data.projects.map((p) => (p.repo === 'demo' ? { ...p, planned, ideas: list, counts: counts(planned, list) } : p)) } });
    });
    await page.route('**/api/move', async (r) => {
      if (r.request().headers()['x-owner-password'] !== 'pw-e2e') return r.fulfill({ status: 401, json: { error: 'Wrong owner password' } });
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      if (body.action === 'ready') backlog = heldToReady({ backlog, id: body.id }).backlog;
      else ({ ideas, backlog } = ideaToHeld({ ideasText: ideas, ideaId: body.id, backlog, built: BUILT }));
      const planned = parseBacklog(backlog);
      const list = parseIdeas(ideas);
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [{ repo: 'demo', planned, ideas: list, counts: counts(planned, list) }] } });
    });
    await page.reload();
    await expect(page.getByTestId('move')).toHaveCount(0); // not unlocked yet
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('wrong');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByTestId('owner-form').getByRole('alert')).toHaveText('Wrong owner password');
    await page.getByLabel('Owner password').fill('pw-e2e');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByTestId('owner')).toHaveText('Owner ✓');

    await expect(page.getByTestId('lane-next').getByTestId('move')).toHaveCount(0);
    const waiting = page.getByTestId('lane-waiting');
    await waiting.getByRole('button', { name: 'Give OK' }).click();
    await expect.poll(() => lines(page, 'next')).toContain('demo | Later thing* | DM-3');
    expect(await lines(page, 'waiting')).toEqual([]);
    await expect(waiting).toContainText('Nothing waiting for your OK.');

    await page.reload(); // still unlocked in this browser
    await page.goto('/#/ideas');
    const demoIdeas = page.getByTestId('why-none');
    await demoIdeas.getByRole('button', { name: /Plan I-1/ }).click();
    await expect(demoIdeas.getByTestId('idea')).toHaveCount(1);
    await expect(demoIdeas).not.toContainText('Dark mode toggle');
    await page.goto('/');
    await expect.poll(() => lines(page, 'waiting')).toEqual(['demo | Dark mode toggle* | DM-6']);
    expect(sent).toEqual([{ action: 'ready', repo: 'demo', id: 'DM-3' }, { action: 'idea', repo: 'demo', id: 'I-1' }]);

    // Lock: buttons gone, and gone after a reload too.
    await page.getByTestId('owner').click();
    await expect(page.getByTestId('owner')).toHaveText('Owner');
    await expect(page.getByTestId('move')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('lane-waiting').getByTestId('board-item')).toHaveCount(1);
    await expect(page.getByTestId('owner')).toHaveText('Owner');
    await expect(page.getByTestId('move')).toHaveCount(0);
  });

  test("the owner's screenshot: Stuck in groups, a ✓/⏳ checklist with no red, Unstick fills the answer and the item goes to Will be built next (BL-24)", async ({ page }) => {
    const repos = Object.keys(SCREENSHOT_FILES);
    let backlog = SCREENSHOT_FILES.gauntlet['FEATURE_BACKLOG.md'];
    const sent: unknown[] = [];
    const load = async () => {
      const { fetchImpl } = mockGithub({
        repos: repos.map((name) => ({ name })),
        files: { ...SCREENSHOT_FILES, gauntlet: { 'FEATURE_BACKLOG.md': backlog } },
        projectsJson: projectsJson(repos.map((repo) => ({ repo, description: null, url: null, status: 'active', devices: null }))),
      });
      return { ...(await loadAll({ token: 'e2e-secret-token-value', fetchImpl })), canMove: true };
    };
    await page.route('**/api/projects', async (r) => r.fulfill({ json: await load() }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      backlog = answerBlocked({ backlog, id: body.id, answer: body.answer, date: '2026-11-24' }).backlog;
      const g = (await load()).projects.find((p: { repo: string }) => p.repo === 'gauntlet')!;
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [g] } });
    });
    await page.goto('/');
    const stuck = page.getByTestId('lane-stuck');
    await expect(stuck.locator('h2')).toHaveText('Waiting 4'); // BL-34: the line is on the tile, not repeated here
    await expect(page.getByTestId('strip-unblock')).toHaveText('3 ready to go again · 1 still waiting');
    await expect(stuck.locator('h3')).toHaveText(['Ready to go again (3)', 'Still waiting (1)']);
    const ready = page.getByTestId('stuck-group-ready');
    await expect(ready.getByTestId('stuck-card').locator('.id')).toHaveText(['GT-14', 'GT-16', 'GT-22']);
    const gt14 = ready.getByTestId('stuck-card').first();
    await expect(gt14.getByTestId('check-row').locator('.check-text')).toHaveText('FK-76 — footykit — built 2026-11-21');
    await expect(gt14.getByTestId('check-row')).toHaveCSS('color', 'rgb(76, 195, 138)'); // green
    await expect(gt14.locator('.check-about')).toHaveText('Live score feed');
    await expect(gt14.locator('.check-about')).toHaveCSS('color', 'rgb(139, 147, 163)'); // small grey
    await expect(ready.locator('.blocked-note, .check-bad')).toHaveCount(0); // no red for things that are fine
    await expect(gt14).toHaveCSS('background-color', 'rgb(20, 41, 31)');
    // GT-21 waits for GT-14, which is stuck but ready: the row says so in amber, and the link scrolls to GT-14.
    const gt21 = page.getByTestId('stuck-group-waiting').getByTestId('stuck-card');
    await expect(gt21.locator('.check-text')).toHaveText('GT-14 — gauntlet — is stuck but ready: unstick it first');
    await expect(gt21.getByTestId('check-row')).toHaveCSS('color', 'rgb(232, 176, 75)');
    await stuck.screenshot({ path: 'test-results/screens/bl24-stuck.png' }); // for the build report
    await page.setViewportSize({ width: 1440, height: 300 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await gt21.getByTestId('go-unstick').click();
    await expect.poll(() => gt14.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; })).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    // The full note is still there when the card is opened.
    await gt14.locator('summary').click();
    await expect(gt14.getByTestId('original-note')).toHaveText('Original note: waits for footykit FK-76.');
    // Locked, then unlocked: Unstick opens the box already filled in; Send; GT-14 moves to Will be built next.
    await expect(gt14.getByTestId('answer-locked')).toHaveText('Unlock as owner to unstick');
    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw-e2e');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await gt14.getByTestId('unstick').click();
    await expect(gt14.getByLabel('Answer for GT-14')).toHaveValue('Everything it waited for is built: FK-76 (footykit, 2026-11-21).');
    await gt14.getByRole('button', { name: 'Send' }).click();
    await expect(stuck.locator('h2')).toHaveText('Waiting 3');
    await expect(page.getByTestId('strip-unblock')).toHaveText('2 ready to go again · 1 still waiting');
    expect(sent).toEqual([{ action: 'answer', repo: 'gauntlet', id: 'GT-14', answer: 'Everything it waited for is built: FK-76 (footykit, 2026-11-21).' }]);
    await expect(page.getByTestId('lane-next').locator('.id')).toContainText(['GT-14']);
    expect(backlog).toContain('**Answered (2026-11-24):**');
    await page.goto('/#/projects');
    await expect(page.getByTestId('card-gauntlet').getByTestId('counts')).toContainText('Stuck 3 (2 ready to go again)');
    await expect(page.getByTestId('card-footykit').getByTestId('card-unblock')).toHaveCount(0);
  });

  test('stuck items: the question shows in red in Your turn; Answer, empty Send refused, Send sends it and it leaves (BL-16, BL-33)', async ({ page }) => {
    const data = { ...(await fixtureData()), canMove: true };
    let backlog = BACKLOG;
    const sent: unknown[] = [];
    const demoWith = (b: string) => {
      const planned = parseBacklog(b);
      const list = parseIdeas(IDEAS);
      return { repo: 'demo', planned, ideas: list, counts: counts(planned, list) };
    };
    await page.route('**/api/projects', (r) => r.fulfill({ json: { ...data, projects: data.projects.map((p) => (p.repo === 'demo' ? { ...p, ...demoWith(backlog) } : p)) } }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      backlog = answerBlocked({ backlog, id: body.id, answer: body.answer, date: '2026-11-19' }).backlog;
      return r.fulfill({ json: { ok: true, message: 'ok', updates: [demoWith(backlog)] } });
    });
    await page.goto('/');
    const stuck = page.getByTestId('turn-answer');
    await expect(stuck.getByTestId('blocked-note')).toHaveText("waiting for the owner's colour choice.");
    await expect(stuck.getByTestId('blocked-note')).toHaveCSS('color', 'rgb(239, 107, 107)'); // the danger colour
    await expect(stuck.getByTestId('answer-locked')).toHaveText('Unlock as owner to answer');
    await expect(stuck.getByTestId('answer')).toHaveCount(0);

    await page.getByTestId('owner').click();
    await page.getByLabel('Owner password').fill('pw-e2e');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await stuck.getByTestId('answer').click();
    await stuck.getByRole('button', { name: 'Send' }).click();
    await expect(stuck.getByTestId('answer-error')).toHaveText('Type an answer first.');
    expect(sent).toEqual([]);
    await stuck.getByLabel('Answer for DM-2').fill('Blue, please.');
    await stuck.getByRole('button', { name: 'Send' }).click();
    await expect(stuck).toContainText('No questions for you.');
    expect(sent).toEqual([{ action: 'answer', repo: 'demo', id: 'DM-2', answer: 'Blue, please.' }]);
    await expect.poll(() => lines(page, 'next')).toContain('demo | Stuck thing* | DM-2'); // back in its normal lane
    await page.reload(); // the data from "GitHub" says the same
    await expect(page.getByTestId('answers-empty')).toHaveText('No questions for you.');
  });

  test('marquee: drag selects the items it touches, Shift adds, Copy and Ctrl+C copy, Esc and empty clicks clear (BL-13)', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const clipboard = async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
    await page.goto('/');
    const next = page.getByTestId('lane-next');
    const rows = next.getByTestId('board-item');
    await expect(rows).toHaveCount(4);
    await next.scrollIntoViewIfNeeded(); // the boxes above it (BL-26, BL-37's health line) can push it below the window
    const lane = (await next.boundingBox())!;
    const third = (await rows.nth(2).boundingBox())!;
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, mod?: 'Shift' | 'Control') => {
      if (mod) await page.keyboard.down(mod);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
      await page.mouse.move(to.x, to.y, { steps: 4 });
      await page.mouse.up();
      if (mod) await page.keyboard.up(mod);
    };
    const selected = () => page.locator('[data-select-key]').evaluateAll((els) => els.filter((e) => getComputedStyle(e).outlineStyle === 'solid').map((e) => e.closest('[data-repo]')?.getAttribute('data-repo') + ':' + (e.querySelector('.id')?.textContent ?? '')));

    // From the lane's empty top-left corner down to the third row: AL-1, AL-2, DM-1.
    await drag({ x: lane.x + 4, y: lane.y + 4 }, { x: lane.x + 300, y: third.y + third.height / 2 });
    await expect(page.getByTestId('selection-count')).toHaveText('3 selected');
    expect(await selected()).toEqual(['alpha:AL-1', 'alpha:AL-2', 'demo:DM-1']);
    await expect(rows.nth(0)).not.toHaveAttribute('open'); // selecting opens nothing
    const want =
      '## alpha\n\n### AL-1 — Alpha item\n**In short:** Alpha gets a plain sentence.\nText.\n**Estimate:** build ~5 min · suite ~1 min\n\n### AL-2 — Odd estimate\n**Estimate:** soon-ish\n\n' +
      '## demo\n\n### DM-1 — First thing\nLine one of the spec.\n- a bullet\n  continued\n';
    await page.getByTestId('copy-selection').click();
    await expect(page.getByTestId('copy-selection')).toHaveText('Copied');
    expect(await clipboard()).toBe(want);
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.keyboard.press('Control+c');
    await expect.poll(clipboard).toBe(want);

    // Shift + drag over the Waiting lane adds DM-3; the copy keeps page order, grouped by project.
    await page.getByTestId('lane-waiting').scrollIntoViewIfNeeded(); // BL-25's batch headings make the lane above taller
    const waiting = (await page.getByTestId('lane-waiting').boundingBox())!;
    await drag({ x: waiting.x + 4, y: waiting.y + 4 }, { x: waiting.x + 300, y: waiting.y + waiting.height - 4 }, 'Shift');
    await expect(page.getByTestId('selection-count')).toHaveText('4 selected');
    await page.getByTestId('copy-selection').click();
    await expect.poll(clipboard).toBe(want.replace('continued\n', 'continued\n\n### DM-3 — Later thing\nHeld text.\n'));
    await next.scrollIntoViewIfNeeded(); // back to where the boxes above were measured

    // Esc clears.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('selection-bar')).toHaveCount(0);

    // A plain click on an item still opens it and selects nothing.
    await rows.nth(2).locator('summary').click();
    await expect(rows.nth(2)).toHaveAttribute('open', '');
    await expect(page.getByTestId('selection-bar')).toHaveCount(0);
    await rows.nth(2).locator('summary').click();

    // A drag that starts on an item selects without opening it; a click on empty space clears.
    // Measured again: the clicks above may have scrolled the page (BL-26's box sits above the lanes).
    await next.scrollIntoViewIfNeeded();
    const first = (await rows.nth(0).boundingBox())!;
    const thirdNow = (await rows.nth(2).boundingBox())!;
    const laneNow = (await next.boundingBox())!;
    await drag({ x: first.x + 200, y: first.y + first.height / 2 }, { x: first.x + 220, y: thirdNow.y + 4 });
    await expect(page.getByTestId('selection-count')).toHaveText('3 selected');
    await expect(rows.nth(0)).not.toHaveAttribute('open');
    await page.mouse.click(laneNow.x + 4, laneNow.y + 4);
    await page.evaluate(() => scrollTo(0, 0)); // the chip drag below uses the first measurements
    await expect(page.getByTestId('selection-bar')).toHaveCount(0);

    // Chips and the number strip never start a marquee.
    await page.evaluate(() => {
      const w = window as unknown as { downs: string[] };
      w.downs = [];
      addEventListener('pointerdown', (e) => w.downs.push(`${(e.target as Element).outerHTML.slice(0, 90)} @${e.clientX},${e.clientY} scrollY=${scrollY}`), true);
    });
    const chip = (await page.getByRole('button', { name: 'All projects' }).boundingBox())!;
    await drag({ x: chip.x + chip.width / 2, y: chip.y + chip.height / 2 }, { x: lane.x + 300, y: third.y + 4 });
    const why = async () => JSON.stringify({ chip, downs: await page.evaluate(() => (window as unknown as { downs: string[] }).downs), selected: await selected() });
    await expect(page.getByTestId('selection-bar'), await why()).toHaveCount(0);
    await expect(page.getByTestId('marquee')).toBeHidden();
  });

  test('the token never reaches the page', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('lane-next')).toBeVisible();
    expect(await page.content()).not.toContain('e2e-secret-token-value');
  });
});

test('version in the bottom-right corner, and /version.json', { tag: '@smoke' }, async ({ page, request }) => {
  await page.route('**/api/projects', async (r) => (live ? r.continue() : r.fulfill({ json: await fixtureData() })));
  await page.goto('/');
  const v = page.getByTestId('site-version');
  await expect(v).toHaveText(/^v\d+\.\d+\.\d+$/);
  const box = (await v.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(vp.width - (box.x + box.width)).toBeLessThan(20);
  expect(vp.height - (box.y + box.height)).toBeLessThan(20);
  const res = await request.get('/version.json');
  const json = (await res.json()) as { version: string; commit: string };
  if (!live) expect(json.version).toBe(pkgVersion);
  await expect(v).toHaveText(`v${json.version}`);
});

test('logo: header and favicon load (BL-5)', async ({ page, request }) => {
  await page.route('**/api/projects', async (r) => (live ? r.continue() : r.fulfill({ json: await fixtureData() })));
  // Locally the logo is served slowly, as the live site sometimes is: the image is visible (it has a size) before it
  // has loaded, so the check has to wait for the load rather than read it once.
  if (!live) await page.route('**/logo.svg', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
  await page.goto('/');
  const logo = page.getByTestId('logo');
  await expect(logo).toBeVisible();
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const href = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(href).toBe('/logo.svg');
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  expect(res.headers()['content-type']).toContain('image/svg+xml');
  expect(await res.text()).toContain('<svg');
});

test('live: real projects load from GitHub', { tag: '@smoke' }, async ({ page }) => {
  test.skip(!live, 'live only');
  await page.goto('/');
  await expect(page.getByTestId('lane-next')).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => heads(page)).toEqual([/^Will be built next \d+$/, /^Waiting \d+$/, /^Waiting for your OK \d+$/, /^Ideas \d+$/, /^Done \d+$/].map((r) => expect.stringMatching(r)));
  await expect(page.getByTestId('strip').locator('b')).toHaveCount(6);
  await page.goto('/#/projects');
  await expect(page.getByTestId('card-backlogkit')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('card-backlogkit').click({ position: { x: 200, y: 50 } });
  await expect(page.getByRole('group', { name: 'Filter by project' }).getByRole('button', { name: 'backlogkit', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('group', { name: 'Filter by project' }).getByRole('button', { name: 'All projects' }).click(); // leave no filter behind
});

test('live: moves are protected: no password, or a wrong one, writes nothing (BL-11)', { tag: '@smoke' }, async ({ request }) => {
  test.skip(!live, 'live only');
  const body = { action: 'ready', repo: 'backlogkit', id: 'BL-1' };
  const none = await request.post('/api/move', { data: body });
  expect([401, 503]).toContain(none.status()); // 503: moves not set up yet
  const wrong = await request.post('/api/move', { data: body, headers: { 'x-owner-password': 'not-the-password' } });
  expect([401, 503]).toContain(wrong.status());
});

test.describe('lists health line (BL-37; BL-32 moved here)', () => {
  test.skip(live, 'local only');
  const IDEAS_BAD = '# Ideas\n\n- I-4 — Odds alerts (2026-11-21) [why: undefined]\n- I-5 — Fine one [why: later]\n';
  const GOOD_BACKLOG = '# Backlog\n\nItem IDs are BT-1.\n\n## Ready\n\n### BT-2 — Still to do\n**In short:** A plain sentence.\n';
  const BAD_BACKLOG = '# Backlog\n\nItem IDs are BT-1.\n\n## Ready\n\n### BT-1 — Shipped already\n**In short:** Done.\n\n### BT-2 — Still to do\n**In short:** A plain sentence.\n';
  const BUILT_ONE = '# Built\n\n## 2026-11-18\n- BT-1 — Shipped already (v1.0.0)\n';
  const load = async (files: Record<string, string>) => {
    const { fetchImpl } = mockGithub({
      repos: [{ name: 'bettracker' }],
      files: { bettracker: files },
      projectsJson: projectsJson([{ repo: 'bettracker', description: null, url: null, status: 'active', devices: null }]),
    });
    return { ...(await loadAll({ token: 'e2e-secret-token-value', fetchImpl })), canMove: true };
  };

  test('no problems: one small green line on top of Home', async ({ page }) => {
    const data = await load({ 'FEATURE_BACKLOG.md': GOOD_BACKLOG, 'BUILT.md': BUILT_ONE, 'IDEAS.md': '# Ideas\n\n- I-5 — Fine one [why: later]\n' });
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    await expect(page.getByTestId('list-health')).toHaveText('✓ Lists: no problems');
    await expect(page.getByTestId('health-row')).toHaveCount(0);
  });

  test('BL-40: an item number in no list is said in one row, with the sentence to paste', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // BT-1 is built, BT-3 is planned, BT-2 is nowhere; BT-4 is on the Dropped line, so it is fine.
    const backlog = '# Backlog\n\nItem IDs are BT-1.\nDropped: BT-4 (not worth it)\n\n## Ready\n\n### BT-3 — Still to do\n**In short:** A plain sentence.\n\n### BT-5 — Later one\n**In short:** Another.\n';
    const data = await load({ 'FEATURE_BACKLOG.md': backlog, 'BUILT.md': BUILT_ONE, 'IDEAS.md': '# Ideas\n' });
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const box = page.getByTestId('list-health');
    await expect(box.getByTestId('list-health-title')).toHaveText('⚠ Lists: 1 problem');
    await expect(box.getByTestId('health-text')).toHaveText(['bettracker BT-2 is in no list.']);
    await expect(box.getByTestId('health-row')).toHaveAttribute('data-kind', 'missing');
    await expect(box.getByTestId('health-id')).toHaveCount(0); // no card to open: it is in no list
    await expect(box.getByTestId('health-how')).toHaveCount(0);
    const copy = box.getByTestId('copy-message');
    await expect(copy).toHaveText('Copy fix');
    await copy.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'In bettracker: BT-2 is not in FEATURE_BACKLOG.md or BUILT.md. Find it in git history (`git log -S"BT-2" -- FEATURE_BACKLOG.md BUILT.md`). If it shipped, add its line to BUILT.md; if it was never built, put its spec back in FEATURE_BACKLOG.md; if I dropped it on purpose, add it to the Dropped line. Then push.',
    );
  });

  test('locked: a red line with one plain row per problem, each with "Copy fix"; the ID opens its card', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const data = await load({ 'FEATURE_BACKLOG.md': BAD_BACKLOG, 'BUILT.md': BUILT_ONE, 'IDEAS.md': IDEAS_BAD });
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    const box = page.getByTestId('list-health');
    await expect(box.getByTestId('list-health-title')).toHaveText('⚠ Lists: 2 problems');
    await expect(box.getByTestId('health-text')).toHaveText(['bettracker BT-1 is in the plan and in the built list.', 'bettracker I-4 has a reason the site doesn\'t know ("undefined").']);
    await expect(box.getByTestId('health-how')).toHaveText('Press “Owner” at the top to fix some of these with one click.');
    await expect(box.getByTestId('fix-unplan')).toHaveCount(0);
    const copy = box.getByTestId('health-row').first().getByTestId('copy-message');
    await expect(copy).toHaveText('Copy fix');
    await copy.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('In bettracker: BT-1 is in FEATURE_BACKLOG.md and in BUILT.md. It has shipped, so cut it from FEATURE_BACKLOG.md and push.');
    await box.getByTestId('health-id').nth(1).click();
    await expect(page).toHaveURL(/q=bettracker(\+|%20)I-4/);
    await expect(page.getByTestId('code-box')).toBeVisible();
  });

  test('owner: "Take it out of the plan" saves at once, the row goes, the message has Undo', async ({ page }) => {
    const data = await load({ 'FEATURE_BACKLOG.md': BAD_BACKLOG, 'BUILT.md': BUILT_ONE, 'IDEAS.md': '# Ideas\n' });
    let backlog = BAD_BACKLOG;
    const sent: unknown[] = [];
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      backlog = cutPlanned({ backlog, built: BUILT_ONE, id: body.id }).backlog;
      const planned = parseBacklog(backlog);
      return r.fulfill({ json: { ok: true, message: 'BT-1 is out of the plan in bettracker. It stays in the built list.', undo: { repo: 'bettracker', before: 'a1', after: 'b2' }, updates: [{ repo: 'bettracker', planned, ideas: [], counts: counts(planned, []) }] } });
    });
    await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw'));
    await page.goto('/');
    await expect(page.getByTestId('health-how')).toHaveCount(0);
    await page.getByTestId('fix-unplan').click();
    await expect(page.getByTestId('list-health')).toHaveText('✓ Lists: no problems');
    await expect(page.getByTestId('notice')).toContainText('BT-1 is out of the plan in bettracker. It stays in the built list.');
    await expect(page.getByTestId('undo')).toBeVisible();
    expect(sent).toEqual([{ action: 'unplan', repo: 'bettracker', id: 'BT-1' }]);
    expect(backlog).not.toContain('### BT-1');
  });

  test('owner: pick a reason, it is saved at once, the row goes away, and the message has Undo', async ({ page }) => {
    const data = await load({ 'FEATURE_BACKLOG.md': GOOD_BACKLOG, 'BUILT.md': BUILT_ONE, 'IDEAS.md': IDEAS_BAD }); // BT-1 built: no number is in no list (BL-40)
    let ideas = IDEAS_BAD;
    const sent: unknown[] = [];
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.route('**/api/move', async (r) => {
      const body = r.request().postDataJSON();
      if (body.action === 'check') return r.fulfill({ json: { ok: true } });
      sent.push(body);
      ideas = setWhy(ideas, body.id, body.why).ideas;
      return r.fulfill({ json: { ok: true, message: 'I-4 now has the reason “Paywall”.', undo: { repo: 'bettracker', before: 'a1', after: 'b2' }, updates: [{ repo: 'bettracker', ideas: parseIdeas(ideas) }] } });
    });
    await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw'));
    await page.goto('/');
    const row = page.getByTestId('health-row');
    await expect(row).toContainText('bettracker I-4 has a reason the site doesn\'t know ("undefined").');
    const pick = row.getByLabel('Reason for I-4');
    await expect(pick).toHaveValue('');
    await pick.selectOption({ label: 'Paywall' });
    await expect(page.getByTestId('list-health')).toHaveText('✓ Lists: no problems');
    await expect(page.getByTestId('notice')).toContainText('I-4 now has the reason “Paywall”.');
    await expect(page.getByTestId('undo')).toBeVisible();
    expect(sent).toEqual([{ action: 'reason', repo: 'bettracker', id: 'I-4', why: 'paywall' }]);
    expect(ideas).toContain('Odds alerts (2026-11-21) [why: paywall]');
  });
});
