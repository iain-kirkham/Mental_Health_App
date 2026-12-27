import { expect, test } from '../tests/fixtures';
import { API_URL } from './environment';
import { addTask, openTask, openToday } from './planner';

test("a category's color is saved to the account, not just this browser", async ({ page }) => {
  await openToday(page);
  await addTask(page, 'Repot the fern');
  const task = await openTask(page, 'Repot the fern');
  await task.getByRole('button', { name: 'Add category' }).click();
  await task.getByLabel('Category', { exact: true }).fill('garden');
  await task.getByLabel('Category', { exact: true }).press('Enter');

  await task.getByRole('button', { name: /^Category colour/ }).click();
  const saved = page.waitForResponse(
    (response) => response.url() === `${API_URL}/api/category-colors` && response.request().method() === 'PUT'
  );
  await page.getByRole('button', { name: 'Flamingo' }).click();
  expect((await saved).status()).toBe(200);

  // Without the browser's cached copy, so the color can only come from the backend.
  await page.evaluate(() => window.localStorage.clear());
  await openToday(page);
  await openTask(page, 'Repot the fern');
  await expect(page.getByRole('button', { name: 'Category colour: Flamingo' })).toBeVisible();
});
