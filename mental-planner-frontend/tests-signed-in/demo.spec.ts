import { createClerkClient } from '@clerk/backend';
import { setupClerkTestingToken } from '@clerk/testing/playwright';
import { expect, test } from '../tests/fixtures';

test.use({ storageState: { cookies: [], origins: [] } });

test('a visitor gets a demo account of their own, with something in it', async ({ page }) => {
  const { users } = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  let userId: string | undefined;
  try {
    await setupClerkTestingToken({ page });
    await page.goto('/');
    await page.getByRole('button', { name: 'Try the demo' }).click();

    await page.waitForURL('**/planner', { timeout: 45_000 });
    userId = await page.evaluate(() => window.Clerk.user?.id);
    await expect(page.getByText("Please don't enter anything personal", { exact: false })).toBeVisible();
    await expect(page.getByText('Finish the presentation', { exact: true }).first()).toBeVisible();

    // Coming back opens the same account, without adding everything again.
    await page.goto('/');
    await page.getByRole('button', { name: 'Open the demo' }).click();
    await page.waitForURL('**/planner', { timeout: 45_000 });
    expect(await page.evaluate(() => window.Clerk.user?.id)).toBe(userId);
    await expect(page.getByText('Finish the presentation', { exact: true })).toHaveCount(1);

    // The Focus page suggests the next unfinished Task, for as long as it was planned to take.
    await page.goto('/timer');
    await expect(page.getByLabel('What are you focusing on?').locator('option:checked')).toHaveText('Finish the presentation');
    await expect(page.getByLabel('Session length in minutes')).toHaveValue('90');
  } finally {
    if (userId) await users.deleteUser(userId).catch(() => {});
  }
});
