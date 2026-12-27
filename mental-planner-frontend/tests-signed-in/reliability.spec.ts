import { expect, test } from '../tests/fixtures';
import { API_URL } from './environment';
import { addTask, openTask, openToday, savedEntries, savedTask, savedTasksToday } from './planner';

test('time tracked while the server is unreachable is saved after the page is reopened', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Work on the train');
  const task = await openTask(page, 'Work on the train');

  await page.route(`${API_URL}/**`, (route) => route.abort());
  await task.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('12:00');
  await task.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByText("Your tracked time isn't saved yet")).toBeVisible();

  await page.unroute(`${API_URL}/**`);
  await page.reload();
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(12);
  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => entry.taskId === id))
    .toEqual([expect.objectContaining({ source: 'STOPWATCH', minutes: 12 })]);
});

test('time is saved once when the reply is lost and the connection comes back', async ({ page }) => {
  await openToday(page);
  const id = await addTask(page, 'Patchy signal');
  const task = await openTask(page, 'Patchy signal');

  // Changes reach the server, but the browser never hears back.
  await page.route(`${API_URL}/**`, async (route) => {
    if (['PUT', 'POST'].includes(route.request().method())) await route.fetch();
    await (route.request().method() === 'GET' ? route.continue() : route.abort());
  });
  await task.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('06:00');
  await task.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByText("Your tracked time isn't saved yet")).toBeVisible();

  await page.unroute(`${API_URL}/**`);
  const pending = () =>
    page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('task-run-pending')).length);
  await expect.poll(pending, { timeout: 20_000 }).toBe(0); // it checks for the server every 5s
  expect((await savedTask(page, id)).actualMinutes).toBe(6);
  expect((await savedEntries(page)).filter((entry) => entry.taskId === id)).toHaveLength(1);
});

test('two tabs show and control the same Run, and save it once', async ({ page, context }) => {
  await openToday(page);
  const id = await addTask(page, 'Shared work');
  const first = await openTask(page, 'Shared work');
  const otherPage = await context.newPage();
  await openToday(otherPage);
  const second = await openTask(otherPage, 'Shared work');

  await first.getByRole('button', { name: 'Start stopwatch' }).click();
  await expect(second.getByRole('button', { name: 'Pause' })).toBeVisible();

  await page.clock.fastForward('09:00'); // both tabs share this clock
  await second.getByRole('button', { name: 'Stop', exact: true }).click();

  await expect(first.getByRole('button', { name: 'Stop', exact: true })).toBeHidden();
  await expect.poll(async () => (await savedTask(page, id)).actualMinutes).toBe(9);
  await expect(first.getByRole('button', { name: '9m spent', exact: true })).toBeVisible(); // its total caught up
  await expect
    .poll(async () => (await savedEntries(page)).filter((entry) => entry.taskId === id))
    .toEqual([expect.objectContaining({ source: 'STOPWATCH', minutes: 9 })]);
});

test('a Task can be edited, and another tab opened, before the server has confirmed it', async ({ page, context }) => {
  await openToday(page);
  let confirm = () => {};
  const held = new Promise<void>((resolve) => (confirm = resolve));
  await page.route(`${API_URL}/api/tasks`, async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });

  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('dialog').getByLabel('Task title').fill('Not saved yet');
  await page.getByRole('dialog').getByRole('button', { name: 'Add task' }).click();
  const task = await openTask(page, 'Not saved yet');
  await task.getByLabel('Task title').fill('Renamed early');
  await task.getByLabel('Task title').blur();

  const otherPage = await context.newPage();
  await openToday(otherPage);
  await expect(otherPage.getByText('Not saved yet', { exact: true })).toHaveCount(0);

  const renamed = page.waitForResponse((response) => response.request().method() === 'PUT');
  confirm();
  const response = await renamed;
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ id: expect.any(Number), title: 'Renamed early' });
  await expect(task.getByLabel('Task title')).toHaveValue('Renamed early'); // still open on the same Task

  await otherPage.reload();
  await expect(otherPage.getByText('Renamed early', { exact: true }).last()).toBeVisible();
});

test('Task changes and time tracked while the server is unreachable survive closing the page', async ({ page, context }) => {
  await openToday(page);
  const existing = await addTask(page, 'Known to the server');
  await context.route(`${API_URL}/**`, (route) => route.abort());

  await page.getByRole('button', { name: 'Add task' }).click();
  await page.getByRole('dialog').getByLabel('Task title').fill('Added offline');
  await page.getByRole('dialog').getByRole('button', { name: 'Add task' }).click();
  const added = await openTask(page, 'Added offline');
  await added.getByRole('button', { name: 'Start stopwatch' }).click();
  await page.clock.fastForward('08:00');
  await added.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(added).toBeHidden();
  const known = await openTask(page, 'Known to the server');
  await known.getByLabel('Task title').fill('Renamed offline');
  await known.getByLabel('Task title').blur();
  await expect(page.getByText('Renamed offline', { exact: true }).last()).toBeVisible();
  await page.close();

  // Two tabs reopen, still offline, then the connection comes back for both.
  const tabs = [await context.newPage(), await context.newPage()];
  for (const tab of tabs) {
    await openToday(tab);
    await expect(tab.getByText('Added offline', { exact: true })).toHaveCount(1);
    await expect(tab.getByText('Renamed offline', { exact: true })).toHaveCount(1);
  }
  await context.unroute(`${API_URL}/**`);
  for (const tab of tabs) await tab.clock.runFor(15_000);

  const [tab] = tabs;
  const unsaved = () =>
    tab.evaluate(() => Object.keys(localStorage).filter((key) => /^task-(change|run-pending)-v1:/.test(key)).length);
  await expect.poll(unsaved, { timeout: 30_000 }).toBe(0);
  expect((await savedTask(tab, existing)).title).toBe('Renamed offline');
  const newTasks = (await savedTasksToday(tab)).filter((task) => task.title === 'Added offline');
  expect(newTasks).toEqual([expect.objectContaining({ actualMinutes: 8 })]);
  expect((await savedEntries(tab)).filter((entry) => entry.taskId === newTasks[0].id)).toHaveLength(1);
});
