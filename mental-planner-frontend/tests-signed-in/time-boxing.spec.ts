import { expect, test } from '../tests/fixtures';
import type { Locator, Page } from '@playwright/test';
import { addTask, openTask, openToday, savedTask } from './planner';

async function drag(page: Page, from: Locator, to: { x: number; y: number }) {
  await from.scrollIntoViewIfNeeded(); // the mouse can't reach what is off screen
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

const minutesBoxed = (task: { startTime: string | null; endTime: string | null }) =>
  task.startTime && task.endTime ? (Date.parse(task.endTime) - Date.parse(task.startTime)) / 60_000 : null;

test('a Task can be time-boxed, stretched and replanned, and its box stays on the timeline', async ({ page }) => {
  const title = `Water the plants ${Date.now()}`; // unique, so a retry can't find an older box
  await openToday(page);
  const id = await addTask(page, title);
  const saved = async () => {
    const task = await savedTask(page, id);
    return { planned: task.plannedMinutes, boxed: minutesBoxed(task) };
  };

  const line = (await page.getByText('9 AM', { exact: true }).boundingBox())!;
  await drag(page, page.getByText(title, { exact: true }), { x: line.x + 300, y: line.y });
  await expect.poll(saved).toEqual({ planned: 30, boxed: 30 });

  const resize = page.getByLabel(`Resize ${title}`);
  const handle = (await resize.boundingBox())!;
  await drag(page, resize, { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 + 64 });
  await expect.poll(saved).toEqual({ planned: 90, boxed: 90 });

  const task = await openTask(page, title);
  await task.getByRole('button', { name: '1h 30m planned' }).click();
  await task.getByRole('spinbutton').fill('0');
  await task.getByRole('spinbutton').press('Enter');
  await expect.poll(saved).toEqual({ planned: 0, boxed: 15 });
  await page.keyboard.press('Escape');
  await expect(resize).toBeVisible();
});
