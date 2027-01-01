// BL-91: every page at the windows the owner uses (docs/NARROW.md): his 1280 x 1024 monitor, half of it, half of the big
// screen, two sizes between, and the big window. Nothing sideways, no text over text or cut, a header of two lines, every
// control in reach, also with a menu, a panel or a dialog open.
import { expect, test, type Page } from '@playwright/test';
import { FIT_NOW, fitData } from '../tests/fit-fixtures';
import { misfits } from './fit';

const live = !!process.env.LIVE_URL;
const SIZES: [number, number][] = [[1900, 870], [1536, 890], [1366, 890], [1280, 890], [1280, 650], [960, 870], [960, 650], [640, 870], [640, 650]];

/** Every page and state: its address, what shows it is drawn, and what to click on it first (test ids). */
const PAGES: Record<string, { at: string; ready: string; run?: 'running'; press?: string[]; locked?: true }> = {
  Home: { at: '/#/', ready: 'run-list' },
  'Home, not unlocked': { at: '/#/', ready: 'run-list', locked: true },
  'Home, a run going': { at: '/#/', ready: 'run-working', run: 'running' },
  'Home, the folds and an "i" open': { at: '/#/', ready: 'run-list', press: ['fold-left-out', 'fold-unstick', 'items-btn'] },
  'Home, an old stop open': { at: '/#/', ready: 'run-list', press: ['run-old-stop'] },
  'Home, a batch menu open': { at: '/#/', ready: 'run-list', press: ['batch-menu-button'] },
  'Home, a whole report open': { at: '/#/', ready: 'run-list', press: ['report-row'] },
  'Home, one project': { at: '/#/?p=excalidraw-slideshow', ready: 'page-rows' },
  'Home, words searched': { at: '/#/?q=board', ready: 'answer-box' },
  'Home, a code searched': { at: '/#/?q=GT-160', ready: 'code-box' },
  'Go anywhere': { at: '/#/', ready: 'run-list', press: ['go-anywhere'] },
  'The password box': { at: '/#/', ready: 'run-list', press: ['owner'], locked: true },
  Runner: { at: '/#/run', ready: 'runner-rows' },
  'Runner, a run going': { at: '/#/run', ready: 'runner-rows', run: 'running', press: ['items-btn'] },
  'Runner, last words open': { at: '/#/run', ready: 'runner-rows', press: ['runner-stop-words'] },
  Projects: { at: '/#/projects', ready: 'sort-field' },
  Ideas: { at: '/#/ideas', ready: 'idea' },
  Built: { at: '/#/built', ready: 'page-rows' },
  'Build order': { at: '/#/order', ready: 'page-rows' },
  'Build order, a batch menu open': { at: '/#/order', ready: 'page-rows', press: ['batch-menu-button'] },
  'Going public': { at: '/#/public', ready: 'go-public' },
  'Public vs private': { at: '/#/sites', ready: 'both-table' },
  'Public vs private, a row menu open': { at: '/#/sites', ready: 'both-table', press: ['row-menu-button'] },
  Graveyard: { at: '/#/graveyard', ready: 'tomb-open', press: ['tomb-open'] },
};

async function open(page: Page, p: (typeof PAGES)[string]) {
  const data = await fitData(p.run);
  await page.clock.setFixedTime(FIT_NOW);
  await page.route('**/api/projects', (r) => r.fulfill({ json: { ...data, canMove: true } }));
  await page.route('**/api/versions', (r) => r.fulfill({ json: { versions: { calendarkit: { private: '1.236.1', public: '1.181.0' }, rotationkit: { private: '0.49.1', public: null } } } }));
  await page.route('**/api/move', (r) => r.fulfill({ json: { ok: true } }));
  if (!p.locked) await page.addInitScript(() => localStorage.setItem('backlogkit.owner', 'pw-e2e'));
  await page.goto(p.at);
  await expect(page.getByTestId(p.ready).first()).toBeVisible();
}
/** A <details> opens by its summary, anything else by a click on it. */
async function press(page: Page, id: string) {
  const el = page.getByTestId(id).first();
  const summary = el.locator('summary').first();
  // the words at the row's start, never a link in it
  await ((await summary.count()) ? summary.click({ position: { x: 4, y: 8 } }) : el.click());
}

test.describe('Smaller windows (BL-91)', () => {
  test.skip(live, 'local only');
  test.describe.configure({ mode: 'parallel' });

  for (const [name, p] of Object.entries(PAGES))
    test(`${name}: fits every window the owner uses`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 890 });
      await open(page, p);
      for (const id of p.press ?? []) await press(page, id);
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await expect.configure({ soft: true }).poll(() => misfits(page), { message: `${name} at ${width} x ${height}`, timeout: 4_000 }).toEqual([]);
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(/[^\w]+/g, '-')}-${width}x${height}.png` });
      }
    });

  test('a row stays one row in half a screen: the run list, the batch headings, the built lines of the Runner page; what never goes is there', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 890 });
    await open(page, PAGES.Home!);
    for (const width of [960, 640]) {
      await page.setViewportSize({ width, height: 870 });
      for (const [what, rows, parts] of [['run list', '.run-entry', '.run-label, .items-btn, .run-buttons'], ['batch heading', '.batch-head', '.batch-name, .copy-msg, .run-add, .batch-order']] as const) {
        const tops = await page.locator(rows).evaluateAll((els, parts) => els.map((e) => [...e.querySelectorAll(parts)].map((x) => { const r = x.getBoundingClientRect(); return { mid: r.top + r.height / 2, w: r.width }; })), parts);
        expect(tops.length).toBeGreaterThan(3);
        for (const row of tops) {
          expect(row.every((x) => x.w > 0), `${what} at ${width}: nothing gone`).toBe(true);
          expect(Math.max(...row.map((x) => x.mid)) - Math.min(...row.map((x) => x.mid)), `${what} at ${width}`).toBeLessThan(8);
        }
      }
      // four IDs, whole, on one line; the lines are still numbered
      const labels = page.getByTestId('run-label');
      await expect(labels.first()).toHaveText('bettracker · Batch I · BT-358, BT-359, BT-360, BT-361');
      // at 640 it fits with the owner's Windows letters; GitHub's Linux has wider ones, where it may take two lines in its own cell
      if (width > 640 || process.platform === 'win32') expect(await labels.evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().height))), `the highest label at ${width}`).toBeLessThan(26);
      expect(await page.locator('.run-entry').nth(1).evaluate((e) => getComputedStyle(e, '::before').content)).toContain('counter(');
    }
    await page.goto('/#/run');
    const built = page.locator('[data-testid="runner-row"][data-kind="built"]').first();
    await expect(built.getByTestId('runner-row-name')).toBeVisible();
    expect((await built.boundingBox())!.height).toBeLessThan(44);
  });

  test('the version has its own strip: no row is ever under it in a smaller window', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 890 });
    await open(page, PAGES.Home!);
    for (const width of [1280, 960, 640]) {
      await page.setViewportSize({ width, height: 870 });
      const v = page.getByTestId('site-version');
      const box = (await v.boundingBox())!;
      expect([box.x, Math.round(box.x + box.width), Math.round(box.y + box.height)]).toEqual([0, await page.evaluate(() => document.documentElement.clientWidth), 870]);
      await expect(v).toHaveCSS('background-color', 'rgb(15, 17, 21)');
      await expect(v).toHaveCSS('opacity', '1');
    }
  });
});
