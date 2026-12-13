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
    await expect(page.getByTestId('go-public').locator('article')).toHaveCount(2); // demo and alpha; not the dead tomb
    await expect(page.getByTestId('gp-tomb')).toHaveCount(0);

    const demo = page.getByTestId('gp-demo');
    await expect(demo.getByTestId('gp-public-name')).toHaveText('Demo Live');
    await expect(demo.getByTestId('gp-status')).toHaveText('Status: getting there');
    await expect(demo.getByTestId('gp-left')).toHaveText('3 steps left');
    await expect(demo.getByTestId('gp-step')).toHaveText(['You say go', 'Claude Code build the launch page', 'You post the link']);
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
  });
});
