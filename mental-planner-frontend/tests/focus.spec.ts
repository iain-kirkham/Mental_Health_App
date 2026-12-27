import { test, expect } from './fixtures';

test.describe('Focus Timer Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/timer');
    // Wait for the page heading to ensure the page is ready
    await page.getByRole('heading', { level: 1, name: 'Timer', exact: true }).waitFor({
      state: 'visible',
      timeout: 10000,
    });
  });

  test('should display the page header', async ({ page }) => {
    // Prefer role-based heading selector (robust against emoji/text changes)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Timer', exact: true })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Time history' })).toBeVisible();
  });

  test('should show the time left in whole minutes', async ({ page }) => {
    await page.getByRole('button', { name: 'Start session' }).click();

    await expect(page.getByRole('timer')).toHaveText('About 25 minutes left');
    await expect(page.getByText(/^Until \d/)).toBeVisible();
  });

  test('should offer to start a session, with nothing to cancel yet', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Start session' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel session' })).toHaveCount(0);
  });

  test('should have time input field', async ({ page }) => {
    // Prefer spinbutton role with a label like 'Timer duration in minutes', then fallback
    let timeInput = page.getByRole('spinbutton', { name: /duration|minutes|timer duration/i }).first();
    if ((await timeInput.count()) === 0) {
      timeInput = page.locator('input[type="number"]').first();
    }
    await expect(timeInput).toBeVisible();
  });

  test('should allow changing the timer duration', async ({ page }) => {
    let timeInput = page.getByRole('spinbutton', { name: /duration|minutes|timer duration/i }).first();
    if ((await timeInput.count()) === 0) {
      timeInput = page.locator('input[type="number"]').first();
    }

    // Wait for input to be visible and interactable
    await timeInput.waitFor({ state: 'visible', timeout: 5000 });

    // Click to focus, select all, and type new value
    await timeInput.click();
    await timeInput.selectText();
    await timeInput.pressSequentially('10', { delay: 50 });

    // The input should show the new value
    await expect(timeInput).toHaveValue('10', { timeout: 3000 });
  });

  test('should fill the page as the session goes on', async ({ page }) => {
    await page.clock.install();
    await page.reload();
    await page.getByRole('button', { name: '10 minutes' }).click();
    await page.getByRole('button', { name: 'Start session' }).click();
    await expect(page.getByRole('timer')).toHaveText('About 10 minutes left');

    await page.clock.fastForward('05:00');

    await expect(page.getByRole('timer')).toHaveText('About 5 minutes left');
    await expect(page.getByRole('navigation').getByLabel('Focus session running. About 5 minutes left')).toHaveText('5 min');
    await expect(page.getByTestId('color-wash')).toHaveAttribute('style', /height: ?5\d(\.\d+)?%/);
  });

  test('should stand still while paused', async ({ page }) => {
    await page.clock.install();
    await page.reload();
    await page.getByRole('button', { name: 'Start session' }).click();
    await page.clock.fastForward('05:00');
    await expect(page.getByRole('timer')).toHaveText('About 20 minutes left');

    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByText('Paused', { exact: true })).toBeVisible();
    await page.clock.fastForward('05:00');

    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveText('About 20 minutes left');
  });

  test('should go back to the chosen length when the session is cancelled', async ({ page }) => {
    const length = page.getByRole('spinbutton', { name: 'Session length in minutes' });
    await length.fill('5');
    await page.getByRole('button', { name: 'Start session' }).click();

    await page.getByRole('button', { name: 'Cancel session' }).click();

    await expect(length).toHaveValue('5');
    await expect(page.getByRole('button', { name: 'Start session' })).toBeVisible();
  });

  test('should put the settings away during a session, and while it is paused', async ({ page }) => {
    const length = page.getByRole('spinbutton', { name: 'Session length in minutes' });
    await expect(length).toBeVisible();

    await page.getByRole('button', { name: 'Start session' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect(length).toHaveCount(0);

    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    await expect(length).toHaveCount(0);
  });


  test('should set the length from a preset', async ({ page }) => {
    await page.getByRole('button', { name: '50 minutes' }).click();

    await expect(page.getByRole('button', { name: '50 minutes' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('spinbutton', { name: 'Session length in minutes' })).toHaveValue('50');
  });

  test('should not ask a signed-out visitor which task it is for', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Start session' })).toBeVisible();
    await expect(page.getByLabel('What are you focusing on?')).toHaveCount(0);
  });

  test('should fit a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const start = page.getByRole('button', { name: 'Start session' });
    await expect(start).toBeInViewport({ ratio: 1 });

    await start.click();

    await expect(page.getByRole('button', { name: 'Pause' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Cancel session' })).toBeInViewport({ ratio: 1 });
  });

  test('should have proper visual feedback when timer is running', async ({ page }) => {
    const startButton = page.getByRole('button', { name: /start timer|start/i }).first();
    await expect(startButton).toBeVisible({ timeout: 5000 });
    await expect(startButton).toBeEnabled();

    await startButton.click();

    // After clicking Start, the button should toggle to show a Pause control
    const pauseButton = page.getByRole('button', { name: /pause timer|pause/i }).first();
    await expect(pauseButton).toBeVisible({ timeout: 10000 });
  });

  test('should finish two sessions in a row and ask about each one', async ({ page }) => {
    await page.clock.install();
    await page.reload();
    const timeInput = page.getByRole('spinbutton', { name: /duration|minutes/i }).first();

    for (let session = 0; session < 2; session++) {
      await timeInput.fill('10');
      await page.getByRole('button', { name: /start timer|start/i }).first().click();
      await expect(page.getByRole('button', { name: /pause timer|pause/i }).first()).toBeVisible();

      await page.clock.fastForward('10:01');

      const skip = page.getByRole('button', { name: 'Skip', exact: true });
      await expect(skip).toBeVisible({ timeout: 10000 });
      await skip.click();
      await expect(skip).toBeHidden();
      await expect(page.getByRole('button', { name: /start timer|start/i }).first()).toBeVisible();
    }
  });

  test('should handle navigation back to home', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL('/');
  });
});
