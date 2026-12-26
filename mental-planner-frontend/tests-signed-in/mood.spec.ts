import type { Page } from '@playwright/test';
import { expect, test } from '../tests/fixtures';
import { API_URL } from './environment';
import { savedMoodEntries } from './planner';

async function writeEntry(page: Page, notes: string) {
  await page.getByRole('button', { name: 'Select mood: Good' }).click();
  await page.getByLabel('Mood notes').fill(notes);
  await page.getByRole('button', { name: 'Save mood entry' }).click();
}

const savedWith = async (page: Page, notes: string) =>
  (await savedMoodEntries(page)).filter((entry) => entry.notes === notes);

test('a mood entry is saved, and can be deleted from the journal', async ({ page }) => {
  const notes = `A good walk ${Date.now()}`;
  await page.goto('/mood-tracker');
  await writeEntry(page, notes);
  await expect(page.getByText('Mood entry saved.')).toBeVisible();
  expect(await savedWith(page, notes)).toMatchObject([{ moodScore: 4 }]);

  await page.getByRole('button', { name: 'View journal history' }).click();
  const entry = page.getByRole('listitem').filter({ hasText: notes });
  await entry.getByRole('button', { name: 'Delete' }).click();
  await expect(entry).toHaveCount(0);
  expect(await savedWith(page, notes)).toEqual([]);
});

test('a mood entry written offline survives a reload and is saved once', async ({ page }) => {
  const notes = `Written on the train ${Date.now()}`;
  await page.goto('/mood-tracker');
  await page.route(`${API_URL}/**`, (route) => route.abort());
  await writeEntry(page, notes);
  await expect(page.getByText("1 mood entry isn't saved yet")).toBeVisible();

  await page.goto('/mood-tracker/history');
  const entry = page.getByRole('listitem').filter({ hasText: notes });
  await expect(entry.getByText('Not saved yet')).toBeVisible();

  await page.unroute(`${API_URL}/**`);
  await expect(entry.getByRole('button', { name: 'Delete' })).toBeVisible({ timeout: 20_000 });
  await expect(entry).toHaveCount(1);
  expect(await savedWith(page, notes)).toHaveLength(1);
});

test('a mood entry is saved once when only the reply is lost', async ({ page }) => {
  const notes = `Lost reply ${Date.now()}`;
  await page.goto('/mood-tracker');
  let posts = 0;
  await page.route(`${API_URL}/api/mood`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posts += 1;
    await route.fetch();
    await route.abort();
  });
  await writeEntry(page, notes);
  await expect(page.getByText('Mood entry saved.')).toBeVisible({ timeout: 20_000 });
  expect(posts).toBe(1);
  expect(await savedWith(page, notes)).toHaveLength(1);
});
