import { expect, test } from '../tests/fixtures';
import { API_URL } from './environment';
import { addTask, openTask, openToday, savedTask } from './planner';

test('Tasks are sorted from their category and due date, and the user can overrule it', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Book a check-up');
  const task = await openTask(page, 'Book a check-up');
  await task.getByRole('button', { name: 'Add category' }).click();
  await task.getByLabel('Category', { exact: true }).fill('wellbeing');
  await task.getByLabel('Category', { exact: true }).press('Enter');

  // Important by hand, then for everything in the category.
  await task.getByRole('button', { name: 'Important' }).click();
  await expect(task.getByRole('button', { name: 'Important: your choice' })).toBeVisible();
  const saved = page.waitForResponse(
    (response) => response.url() === `${API_URL}/api/important-categories` && response.request().method() === 'PUT'
  );
  await task.getByRole('button', { name: '#wellbeing is always important' }).click();
  expect((await saved).status()).toBe(200);

  // Due today, so urgent without being told.
  await task.getByRole('button', { name: 'Add due date' }).click();
  await page.getByRole('button', { name: /^Today,/ }).click();
  await expect(task.getByRole('button', { name: 'Urgent: due today' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await savedTask(page, id)).dueDate).not.toBeNull();
  expect((await savedTask(page, id)).urgent).toBeNull();

  await task.getByRole('button', { name: 'Urgent: due today' }).click();
  await expect.poll(async () => (await savedTask(page, id)).urgent).toBe(false);

  // Another Task in the category is important from the start, even without the browser's cached copy.
  await page.evaluate(() => window.localStorage.clear());
  await openToday(page);
  await page.getByRole('button', { name: 'Add task' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add category' }).click();
  await dialog.getByLabel('Category', { exact: true }).fill('Wellbeing');
  await dialog.getByLabel('Category', { exact: true }).press('Enter');
  await expect(dialog.getByRole('button', { name: 'Important: #Wellbeing' })).toHaveAttribute('aria-pressed', 'true');
});
