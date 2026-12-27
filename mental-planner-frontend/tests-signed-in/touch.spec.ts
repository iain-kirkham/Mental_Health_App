import type { Locator, Page } from '@playwright/test';
import { addDays, format, startOfWeek } from 'date-fns';
import { expect, test } from '../tests/fixtures';
import { addTask, openToday, savedTask } from './planner';

test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

type Point = { x: number; y: number };

const centreOf = async (target: Locator): Promise<Point> => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** One finger, going from one place to another after holding still for a while. */
async function touch(page: Page, from: Point, to: Point, holdMs: number) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [from]);
  await page.waitForTimeout(holdMs);
  for (let step = 1; step <= 10; step++) {
    await send('touchMove', [{ x: from.x + ((to.x - from.x) * step) / 10, y: from.y + ((to.y - from.y) * step) / 10 }]);
    await page.waitForTimeout(20);
  }
  await send('touchEnd', []);
}

const HOLD = 500;

test('on a phone, holding a Task picks it up to move it to another day', async ({ page }) => {
  const title = `Move me by touch ${Date.now()}`;
  const wednesday = addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 16); // a week no other test uses
  await page.goto('/planner');
  await page.getByRole('button', { name: 'Next week' }).click();
  await page.getByRole('button', { name: 'Next week' }).click();
  const day = (date: Date) => page.getByRole('region', { name: format(date, 'EEEE d MMMM') });
  await day(wednesday).getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('dialog').getByLabel('Task title').fill(title);
  await page.getByRole('dialog').getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  const card = page.getByText(title, { exact: true });
  await card.scrollIntoViewIfNeeded();
  const thursday = day(addDays(wednesday, 1));

  const moved = page.waitForResponse((response) => response.request().method() !== 'GET' && response.url().includes('/api/tasks/'));
  await touch(page, await centreOf(card), await centreOf(thursday.getByRole('heading')), HOLD);
  expect((await moved).ok()).toBe(true);
  await expect(thursday.getByText(title, { exact: true })).toBeVisible();

  await expect(card).toHaveCount(1); // once the card that follows the finger is gone
  await card.tap(); // a tap still opens it
  await expect(page.getByLabel('Task title')).toHaveValue(title);
});

test('on a phone, a Task can be put on the timeline and stretched, and swiping over it scrolls', async ({ page }) => {
  const title = `Time-box me by touch ${Date.now()}`;
  await page.setViewportSize({ width: 1280, height: 800 }); // adding it is quicker with the list in view
  await openToday(page);
  const id = await addTask(page, title);
  await page.setViewportSize({ width: 375, height: 667 });
  const startOf = async () => (await savedTask(page, id)).startTime;

  await page.getByRole('button', { name: 'Tasks', exact: true }).tap();
  const card = page.getByRole('dialog').getByText(title, { exact: true });
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500); // for the drawer to finish sliding in
  await touch(page, await centreOf(card), { x: 200, y: 350 }, HOLD);
  await expect.poll(startOf).not.toBeNull();

  const block = page.getByRole('button', { name: new RegExp(`^${title}`) }).last();
  await expect(block).toBeVisible();
  const boxed = await savedTask(page, id);
  const handle = await centreOf(page.getByLabel(`Resize ${title}`));
  await touch(page, handle, { x: handle.x, y: handle.y + 64 }, HOLD);
  await expect.poll(async () => (await savedTask(page, id)).plannedMinutes).toBe(boxed.plannedMinutes! + 60);

  const before = await centreOf(block);
  await touch(page, before, { x: before.x, y: before.y - 150 }, 0);
  await expect.poll(async () => (await centreOf(block)).y).toBeLessThan(before.y - 50);
  expect(await startOf()).toBe(boxed.startTime);
});
