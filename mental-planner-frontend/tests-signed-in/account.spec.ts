import { createClerkClient } from '@clerk/backend';
import { clerk } from '@clerk/testing/playwright';
import { expect, test } from '../tests/fixtures';
import { API_URL, TEST_USER_EMAIL } from './environment';
import { addTask, openToday } from './planner';

test('the backend refuses requests without a valid sign-in', async ({ request }) => {
  expect((await request.get(`${API_URL}/api/tasks`)).status()).toBe(401);
  const forged = await request.get(`${API_URL}/api/tasks`, { headers: { Authorization: 'Bearer not-a-token' } });
  expect(forged.status()).toBe(401);
});

test('a Task is still there after a reload', async ({ page }) => {
  await openToday(page);
  await addTask(page, 'Water the plants');

  // Without the browser's cached copy, so the Task can only come from the backend.
  await page.evaluate(() => window.localStorage.removeItem('mha-query-cache'));
  await page.reload();

  await expect(page.getByText('Water the plants', { exact: true })).toBeVisible();
});

test.describe('deleting an account', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('removes its data, its sign-in and what this browser kept', async ({ page, request }) => {
    // A user of its own, as the other tests still need theirs.
    const emailAddress = `e2e-delete-${Date.now()}+clerk_test@example.com`;
    const { users } = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    const user = await users.createUser({
      emailAddress: [emailAddress], firstName: 'E2E', lastName: 'Delete', skipPasswordRequirement: true,
    });
    try {
      await page.goto('/');
      await clerk.signIn({ page, emailAddress });
      await openToday(page);
      await addTask(page, 'Soon to be gone');
      const token = await page.evaluate(() => window.Clerk.session?.getToken() ?? null);

      await page.getByRole('link', { name: 'Your account' }).or(page.locator('a[href="/account"]')).first().click();
      await page.getByRole('button', { name: 'Delete account' }).click();
      const confirm = page.getByRole('button', { name: 'Delete everything' });
      await expect(confirm).toBeDisabled();
      await page.getByRole('dialog').getByRole('textbox').fill('delete');
      await confirm.click();

      await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible({ timeout: 30_000 });
      expect((await users.getUserList({ emailAddress: [emailAddress] })).totalCount).toBe(0);
      expect(await page.evaluate(() => JSON.stringify(window.localStorage))).not.toContain('Soon to be gone');
      // Another device's token would still be valid for a moment.
      const late = await request.get(`${API_URL}/api/tasks`, { headers: { Authorization: `Bearer ${token}` } });
      expect(late.status()).toBe(401);
    } finally {
      await users.deleteUser(user.id).catch(() => {}); // only there if the test failed
    }
  });
});

test.describe('signing out', () => {
  // Signing out ends the session, so use a separate one from the other tests.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("removes the user's Tasks from the browser", async ({ page }) => {
    await page.goto('/');
    await clerk.signIn({ page, emailAddress: TEST_USER_EMAIL });
    await openToday(page);
    await addTask(page, 'Private plans');
    const cachedTasks = () => page.evaluate(() => window.localStorage.getItem('mha-query-cache') ?? '');
    await page.clock.runFor(2_000); // the cache is written on a short delay
    await expect.poll(cachedTasks).toContain('Private plans');

    await page.getByRole('button', { name: 'Sign Out' }).click();

    await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
    await expect.poll(cachedTasks).not.toContain('Private plans');
    await expect(page.getByText('Private plans', { exact: true })).toHaveCount(0);
  });
});
