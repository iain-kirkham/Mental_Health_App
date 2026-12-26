import { expect, type Page } from '@playwright/test';
import type { MoodEntryResponseDTO, TaskResponseDTO, TaskTimeEntryResponseDTO } from '../src/types';
import { API_URL } from './environment';

/** Opens the planner on today's Tasks, with a clock the test can move forward. */
export async function openToday(page: Page) {
  await page.clock.install();
  await page.goto('/planner');
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Today' }).click();
  await expect(page.getByRole('button', { name: 'Add task' })).toBeEnabled();
}

/** Adds a Task to today, waits until the backend has it, and returns its id. */
export async function addTask(page: Page, title: string): Promise<number> {
  await page.getByRole('button', { name: 'Add task' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Task title').fill(title);
  const created = page.waitForResponse(
    (response) => response.url() === `${API_URL}/api/tasks` && response.request().method() === 'POST'
  );
  await dialog.getByRole('button', { name: 'Add task' }).click();
  const response = await created;
  expect(response.status()).toBe(201);
  await expect(dialog).toBeHidden();
  return ((await response.json()) as TaskResponseDTO).id;
}

/** Opens the newest Task with this title: a retried test finds its earlier attempt's Task too. */
export async function openTask(page: Page, title: string) {
  await page.getByText(title, { exact: true }).last().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Task title')).toHaveValue(title);
  return dialog;
}

/** Reads what the backend has stored, as the signed-in user. */
async function get<T>(page: Page, path: string): Promise<T | null> {
  await page.waitForFunction(() => window.Clerk?.session); // not there yet just after a reload
  const token = await page.evaluate(() => window.Clerk.session?.getToken() ?? null);
  const response = await page.request.get(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  expect(response.ok(), `GET ${path} returned ${response.status()}`).toBe(true);
  return response.status() === 204 ? null : ((await response.json()) as T);
}

export async function savedTask(page: Page, id: number) {
  return (await get<TaskResponseDTO>(page, `/api/tasks/${id}`))!;
}

export async function savedTasksToday(page: Page) {
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA')); // YYYY-MM-DD
  return (await get<TaskResponseDTO[]>(page, `/api/tasks?date=${today}`)) ?? [];
}

export async function savedEntries(page: Page) {
  return (await get<TaskTimeEntryResponseDTO[]>(page, '/api/time-entries?from=1970-01-01&to=2999-12-31')) ?? [];
}

export async function savedMoodEntries(page: Page) {
  return (await get<MoodEntryResponseDTO[]>(page, '/api/mood')) ?? [];
}
