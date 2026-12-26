import { expect, test } from '../tests/fixtures';
import { addTask, openToday } from './planner';

test('on a phone, the queue drawer steps aside for whatever is opened from it', async ({ page }) => {
  const title = `Phone call ${Date.now()}`;
  await openToday(page);
  await addTask(page, title);
  await page.setViewportSize({ width: 375, height: 667 });

  const queue = page.getByRole('button', { name: 'Tasks', exact: true });
  const card = page.getByText(title, { exact: true });
  await queue.click();
  await card.click();
  await expect(page.getByLabel('Task title')).toHaveValue(title);
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Task title')).toBeHidden();
  await expect(card).toBeHidden();

  await queue.click();
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByLabel('Task title')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});
