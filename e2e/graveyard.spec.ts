// BL-44: a dead project shows only on the Graveyard, against the built site with GitHub mocked.
import { expect, test } from '@playwright/test';
import { fixtureData } from './fixture-data';

test.describe('Graveyard (BL-44)', () => {
  test.skip(!!process.env.LIVE_URL, 'local only');

  test('the dead project is on no page but the Graveyard, where clicking its tombstone shows its lists', async ({ page }) => {
    const data = await fixtureData();
    await page.route('**/api/projects', (r) => r.fulfill({ json: data }));
    await page.goto('/');
    await expect(page.getByTestId('lane-next')).toBeVisible();
    for (const where of ['board', 'projects', 'ideas', 'built', 'order']) {
      await page.getByTestId(`where-${where}`).click();
      await expect(page.locator('main')).not.toContainText('tomb');
      await expect(page.locator('main')).not.toContainText('Ghost');
    }
    await page.getByTestId('where-graveyard').click();
    await expect(page).toHaveURL(/#\/graveyard$/);
    await expect(page).toHaveTitle('backlogkit · Graveyard');
    const t = page.getByTestId('tomb-tomb');
    await expect(t.getByTestId('tomb-killed')).toHaveText('Killed by: The ghost season ended.');
    await expect(t.getByTestId('tomb-counts')).toHaveText('1 planned, 1 built, 0 ideas. None will be built.');
    await t.getByTestId('tomb-open').click();
    await expect(t.getByTestId('tomb-planned')).toHaveText('TB-1 Ghost featureA ghost walks.');

    await page.goto('/#/?q=TB-1');
    await expect(page.getByTestId('code-graveyard')).toHaveText('🪦 tomb is in the Graveyard.');
    await page.getByTestId('code-graveyard').locator('a').click();
    await expect(page).toHaveURL(/#\/graveyard$/);
    await expect(page.getByTestId('tomb-tomb')).toBeVisible();
  });
});
