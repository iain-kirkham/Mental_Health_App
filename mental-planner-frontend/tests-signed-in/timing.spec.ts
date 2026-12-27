import { expect, test } from '../tests/fixtures';
import { API_URL } from './environment';
import { addTask, openTask, openToday, savedEntries, savedTask } from './planner';

test('pausing then stopping a Stopwatch run saves one entry for the whole Run', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Write the report');
  const task = await openTask(page, 'Write the report');

  await task.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('10:00');
  await task.getByRole('button', { name: 'Pause' }).click();
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(10);

  await page.clock.fastForward('30:00'); // a break doesn't count
  await task.getByRole('button', { name: 'Resume' }).click();
  await page.clock.fastForward('05:00');
  await task.getByRole('button', { name: 'Stop', exact: true }).click();

  await expect(task.getByRole('button', { name: 'Stop', exact: true })).toBeHidden();
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(15);
  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => entry.taskId === id))
    .toEqual([expect.objectContaining({ source: 'STOPWATCH', minutes: 15 })]);

  await task.getByRole('button', { name: 'Time history' }).click();
  await expect(task.getByRole('button', { name: 'Delete time entry' })).toHaveCount(1);
});

test('completing a Task while it is being timed keeps its time', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Reply to emails');
  const task = await openTask(page, 'Reply to emails');

  await task.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('15:00');
  await task.getByRole('checkbox').first().click();

  await expect
    .poll(async () => {
      const { completed, actualMinutes } = await savedTask(page, id);
      return { completed, actualMinutes };
    })
    .toEqual({ completed: true, actualMinutes: 15 });
  await expect(task.getByRole('button', { name: 'Stop', exact: true })).toBeHidden();
  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => entry.taskId === id))
    .toEqual([expect.objectContaining({ source: 'STOPWATCH', minutes: 15 })]);
});

test('deleting a Task while it is being timed keeps the time without a Task', async ({ page }) => {
  await openToday(page);
  await addTask(page, 'Abandoned idea');
  const before = (await savedEntries(page)).map((entry) => entry.id);
  const task = await openTask(page, 'Abandoned idea');

  await task.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('07:00');
  await task.getByRole('button', { name: 'Delete', exact: true }).click();

  await expect(page.getByText('Abandoned idea', { exact: true })).toHaveCount(0);
  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => !before.includes(entry.id)))
    .toEqual([expect.objectContaining({ source: 'STOPWATCH', minutes: 7, taskId: null })]);

  await page.goto('/timer/history');
  await page.getByRole('button', { name: 'All entries' }).click();
  const run = page.getByRole('listitem').filter({ hasText: '7 minute stopwatch run' }).filter({ hasText: 'No Task' }).first();
  await expect(run).toBeVisible();
  await page.getByRole('button', { name: 'Focus sessions' }).click();
  await expect(run).toBeHidden();
});

test('a finished Focus session is saved with its reflection and listed in the history', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Study chapter three');
  const task = await openTask(page, 'Study chapter three');

  await task.getByRole('button', { name: '10 min' }).click();
  await task.getByRole('button', { name: 'Start session' }).click();
  await page.clock.fastForward('10:01');

  await expect(page.getByRole('heading', { name: 'How did that session go?' })).toBeVisible();
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(10);
  const prompt = page.getByRole('dialog', { name: 'How did that session go?' }); // over Task detail, still open
  await expect(prompt).toContainText('10 minutes on Study chapter three');
  await prompt.getByText('Good', { exact: true }).click();
  await prompt.getByLabel('Notes').fill('Phone in another room');
  await prompt.getByRole('button', { name: 'Save' }).click();
  await expect(prompt).toBeHidden();
  await expect(task.getByLabel('Task title')).toHaveValue('Study chapter three');

  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => entry.taskId === id))
    .toEqual([expect.objectContaining({ source: 'FOCUS', minutes: 10, score: 4, notes: 'Phone in another room' })]);
  await page.goto('/timer/history');
  const row = page.getByRole('listitem').filter({ hasText: 'Study chapter three' });
  await expect(row).toContainText('10m, no estimate');
  await row.getByRole('button').click();
  await expect(row).toContainText('Phone in another room');
  await page.getByRole('button', { name: 'All entries' }).click();
  const session = page.getByRole('listitem').filter({ hasText: 'Phone in another room' });
  await expect(session).toContainText('10 minute focus session');
  await expect(session).toContainText('Study chapter three');
});

test('editing a Task never overwrites time this page has not heard about', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Draft the talk');
  const task = await openTask(page, 'Draft the talk');

  await task.getByRole('button', { name: '0m spent' }).click();
  await task.getByRole('spinbutton').fill('45');
  await task.getByRole('spinbutton').press('Enter');
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(45);
  await expect(task.getByRole('button', { name: '45m spent', exact: true })).toBeVisible();

  // More time is saved from another device, while this page still shows 45.
  const token = await page.evaluate(() => window.Clerk.session?.getToken() ?? null);
  const saved = await page.request.put(`${API_URL}/api/tasks/${id}/actual-minutes`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { actualMinutes: 60 },
  });
  expect(saved.ok()).toBe(true);

  await task.getByLabel('Task title').fill('Draft the keynote');
  await task.getByLabel('Task title').blur();
  await expect.poll(async () => (await savedTask(page, id)).title).toBe('Draft the keynote');
  expect((await savedTask(page, id)).actualMinutes).toBe(60);
});
