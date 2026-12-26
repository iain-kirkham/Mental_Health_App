import type { Page } from '@playwright/test';
import { addDays, format, startOfWeek } from 'date-fns';
import { expect, test } from '../tests/fixtures';

/** Picks a day in the open dialog's calendar. */
async function pickDay(page: Page, to: Date) {
  await page.getByRole('dialog').getByRole('button', { name: 'Pick a date' }).click();
  const day = page.getByRole('gridcell').getByRole('button', { name: format(to, 'EEEE, MMMM do, yyyy') });
  await expect(page.getByRole('grid')).toBeVisible();
  if (!(await day.isVisible())) await page.getByRole('button', { name: /next month/i }).click();
  await day.click();
}

test('Tasks added or moved to another week go after the ones already there', async ({ page }) => {
  const run = Date.now();
  const titles = ['First', 'Second', 'Third', 'Fourth'].map((name) => `${name} ${run}`);
  const today = new Date();
  const later = addDays(startOfWeek(today, { weekStartsOn: 1 }), 7);
  await page.goto('/planner');
  page.setDefaultTimeout(10_000);

  const addIn = async (column: Date, title: string, day = column) => {
    const index = (column.getDay() + 6) % 7;
    await page.getByRole('button', { name: 'Add task' }).nth(index).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Task title').fill(title);
    if (day !== column) await pickDay(page, day);
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/tasks') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Add task' }).click();
    expect((await saved).status()).toBe(201);
  };

  await page.getByRole('button', { name: 'Next week' }).click();
  await addIn(later, titles[0]);
  await addIn(later, titles[1]);

  await page.getByRole('button', { name: 'Previous week' }).click();
  await addIn(today, titles[2], later);
  await addIn(today, titles[3]);
  await page.getByText(titles[3], { exact: true }).click();
  const moved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/api/tasks/'));
  await pickDay(page, later);
  expect((await moved).ok()).toBe(true);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(page.getByText(new RegExp(`^(First|Second|Third|Fourth) ${run}$`))).toHaveText(titles);
});
