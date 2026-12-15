// BL-47: the Going public page, against the built site with GitHub mocked.
import { expect, test } from '@playwright/test';
import { fixtureData } from './fixture-data';

test.describe('Going public (BL-47)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');

  test('the header link opens it; counts, order, who and the folded done steps show; "Your turn" is unchanged', async ({ page }) => {
    const data = await fixtureData();
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    await expect(page.getByTestId('your-turn')).not.toContainText('say go');
    await expect(page.getByTestId('your-turn')).not.toContainText('post the link');

    await page.getByTestId('where-public').click();
    await expect(page).toHaveURL(/#\/public$/);
    await expect(page).toHaveTitle('BacklogKit · Going public');
    await expect(page.getByTestId('go-public').locator('article')).toHaveCount(3); // demo, alpha and zulu; not the dead tomb
    await expect(page.getByTestId('gp-tomb')).toHaveCount(0);

    const demo = page.getByTestId('gp-demo');
    await expect(demo.getByTestId('gp-public-name')).toHaveText('Demo Live');
    await expect(demo.getByTestId('gp-status')).toHaveText('Status: getting there');
    await expect(demo.getByTestId('gp-left')).toHaveText('3 steps left');
    // BL-53: his own steps first, in a "Waiting on you" block, then the build steps.
    await expect(page.getByTestId('gp-waiting')).toHaveText('Waiting on you: 2 steps across 1 site');
    await expect(demo.locator('h3')).toHaveText(['Waiting on you (2)', 'Build steps (1)']);
    await expect(demo.getByTestId('gp-mine').getByTestId('gp-step')).toHaveText([/^You say go\s*Why \/ details/, 'You post the link (notes section not found: Gone heading)']);
    await expect(demo.getByTestId('gp-build').getByTestId('gp-step')).toHaveText(['Claude Code build the launch page']);
    const why = demo.getByTestId('gp-why');
    await expect(why).toHaveCount(1);
    await expect(why.getByText('Because it is ready.')).toBeHidden(); // closed by default
    await why.locator('summary').click();
    await expect(why.getByText('Because it is ready.')).toBeVisible();
    await expect(why.locator('h4')).toHaveText(['Why go']); // that one section only
    await expect(why).not.toContainText('Keep it small.');
    await expect(why).not.toContainText('Not now.');
    const done = demo.getByTestId('gp-done');
    await expect(done.locator('summary')).toHaveText('Done (2)');
    await expect(done.getByTestId('gp-done-step').first()).toBeHidden(); // folded
    await done.locator('summary').click();
    await expect(done.getByTestId('gp-done-step')).toHaveText(['Claude chat check the rules', 'You pick a name']);
    await demo.getByTestId('gp-notes').locator('summary').click();
    await expect(demo.getByTestId('gp-notes')).toContainText('Keep it small.');

    const alpha = page.getByTestId('gp-alpha');
    await expect(alpha.getByTestId('gp-left')).toHaveText('Ready to post');
    await expect(alpha.getByTestId('gp-step')).toHaveCount(0);
    await expect(alpha.getByTestId('gp-done').locator('summary')).toHaveText('Done (2)');

    const zulu = page.getByTestId('gp-zulu'); // no step of his: no "Waiting on you" block
    await expect(zulu.getByTestId('gp-mine')).toHaveCount(0);
    await expect(zulu.locator('h3')).toHaveText(['Build steps (1)']);
  });
});
