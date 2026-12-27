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

test('on a phone, Focus mode fits, and its queue steps aside for the Task picked from it', async ({ page }) => {
  const [first, second] = [`Phone focus ${Date.now()}`, `Phone focus next ${Date.now()}`];
  await openToday(page);
  await addTask(page, first);
  await addTask(page, second);
  await page.setViewportSize({ width: 375, height: 667 });

  await page.getByRole('button', { name: 'Focus mode' }).click();
  const focus = page.getByRole('dialog');
  const start = focus.getByRole('button', { name: 'Start session' });
  await expect(start).toBeInViewport({ ratio: 1 });
  expect((await start.boundingBox())!.width).toBeGreaterThan(200);

  await focus.getByRole('button', { name: "Show today's tasks" }).click();
  await focus.getByRole('button', { name: second }).click();

  await expect(focus.getByRole('heading', { name: second, exact: true })).toBeVisible();
  await expect(focus.getByRole('button', { name: "Show today's tasks" })).toBeVisible();
  await expect(start).toBeInViewport({ ratio: 1 });
});

test('on a phone, the week opens at today', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/planner');
  const today = page.locator('section[aria-current="date"]');
  await expect(today.getByRole('button', { name: 'Add task' })).toBeEnabled();
  await expect(today.getByRole('heading')).toBeInViewport({ ratio: 1 });
});
