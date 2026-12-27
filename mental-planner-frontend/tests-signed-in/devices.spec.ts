import { expect, test } from '../tests/fixtures';
import { addTask, openTask, openToday, savedEntries, savedTask } from './planner';

test('a Run started on one device can be paused, resumed and stopped from another', async ({ page: laptop, browser }) => {
  await openToday(laptop);
  const id = await addTask(laptop, 'Follow me around');
  const onLaptop = await openTask(laptop, 'Follow me around');
  const started = laptop.waitForResponse((response) => response.url().includes('/api/runs/') && response.request().method() === 'PUT');
  await onLaptop.getByRole('button', { name: 'Start stopwatch' }).click();
  expect((await started).ok()).toBe(true);

  // Its own browser storage, but signed in as the same user.
  const phoneContext = await browser.newContext();
  const phone = await phoneContext.newPage();
  await openToday(phone);
  const onPhone = await openTask(phone, 'Follow me around');
  await phone.clock.fastForward('06:00');
  await onPhone.getByRole('button', { name: 'Pause' }).click();
  await expect.poll(async () => (await savedTask(phone, id)).actualMinutes).toBe(6);

  await laptop.clock.fastForward('10:00'); // it checks every 30s
  await expect(onLaptop.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(onLaptop.getByRole('button', { name: '6m spent', exact: true })).toBeVisible();
  await onLaptop.getByRole('button', { name: 'Resume' }).click();
  await laptop.clock.fastForward('04:00');
  await onLaptop.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect.poll(async () => (await savedTask(laptop, id)).actualMinutes).toBe(10);

  await phone.clock.fastForward('01:00');
  await expect(onPhone.getByRole('button', { name: 'Stop', exact: true })).toBeHidden();
  await expect(onPhone.getByRole('button', { name: '10m spent', exact: true })).toBeVisible();
  expect((await savedEntries(phone)).filter((entry) => entry.taskId === id)).toEqual([
    expect.objectContaining({ source: 'STOPWATCH', minutes: 10 }),
  ]);
  await phoneContext.close();
});
