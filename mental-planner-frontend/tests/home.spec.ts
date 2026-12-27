import { test, expect } from './fixtures';

const HEADING = 'A calmer way to get through the day.';

test.describe('Home Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.getByRole('heading', { level: 1, name: HEADING }).waitFor({ state: 'visible', timeout: 10000 });
  });

  test('should display the main heading and tagline', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible();
    await expect(page.getByText(/Built for brains that don't do rigid time-blocking/)).toBeVisible();
  });

  test('should give shared links a preview card', async ({ page, request }) => {
    const og = (name: string) => page.locator(`meta[property="og:${name}"]`);
    await expect(og('title')).toHaveAttribute('content', 'ADHD Focus Companion');
    await expect(og('image:alt')).toHaveAttribute('content', /Food shop/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');

    const image = new URL((await og('image').getAttribute('content'))!);
    const response = await request.get(image.pathname + image.search);
    expect(response.headers()['content-type']).toBe('image/png');

    // Other pages share the picture but keep their own title.
    await page.goto('/privacy');
    await expect(og('title')).toHaveAttribute('content', 'Privacy policy - ADHD Focus Companion');
    await expect(og('image')).toHaveCount(1);
  });

  test('should display both tool links', async ({ page }) => {
    const main = page.getByRole('main');

    await expect(main.getByRole('link', { name: /Planner/ })).toHaveAttribute('href', '/planner');
    await expect(main.getByText('Lay tasks across the week')).toBeVisible();

    await expect(main.getByRole('link', { name: /Focus sessions/ })).toHaveAttribute('href', '/timer');
    await expect(main.getByText('Run a focus timer against a task')).toBeVisible();
  });

  test('should navigate to the focus timer when clicking Focus sessions', async ({ page }) => {
    const link = page.getByRole('main').getByRole('link', { name: /Focus sessions/ });

    await Promise.all([page.waitForURL('**/timer'), link.click()]);

    await expect(page.getByRole('heading', { level: 1, name: 'Timer', exact: true })).toBeVisible();
  });

  test('should offer the demo to a signed-out visitor', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Try the demo' })).toBeEnabled();
    await expect(page.getByText('No sign-up needed.')).toBeVisible();
  });

  test('should let a visitor drag a sample task to another day', async ({ page }) => {
    const today = page.getByRole('region', { name: 'Today', exact: true });
    const tomorrow = page.getByRole('region', { name: 'Tomorrow', exact: true });
    await expect(today.getByText('2h 35m')).toBeVisible();

    await today.getByText('Food shop').hover();
    await page.mouse.down();
    const target = (await tomorrow.getByText('Long walk').boundingBox())!;
    await page.mouse.move(target.x + 20, target.y + 10, { steps: 15 });
    await expect(tomorrow.getByText('Food shop')).toBeVisible(); // it makes room before the drop
    await page.mouse.up();

    await expect(tomorrow.getByText('Food shop')).toBeVisible();
    await expect(today.getByText('Food shop')).toHaveCount(0);
    await expect(today.getByText('1h 55m')).toBeVisible();
  });

  test('should let a visitor move a sample task with the keyboard', async ({ page }) => {
    const tomorrow = page.getByRole('region', { name: 'Tomorrow', exact: true });

    await page.getByRole('button', { name: /Food shop/ }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByText('Food shop is over Today.')).toBeAttached();
    await page.keyboard.press('ArrowRight');
    await expect(tomorrow.getByText('Food shop')).toBeVisible();
    await page.keyboard.press('Space');

    await expect(page.getByText('Food shop was moved to Tomorrow.')).toBeAttached();
    await expect(tomorrow.getByText('Food shop')).toBeVisible();
  });

  test('should not lose a sample task to the day that phones hide', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByText('Food shop').scrollIntoViewIfNeeded();
    await page.getByText('Food shop').hover();
    await page.mouse.down();
    await page.mouse.move(2, 2, { steps: 15 });
    await page.mouse.up();

    await expect(page.getByRole('button', { name: /Food shop/ })).toBeVisible();
  });

  test('should display the footer note', async ({ page }) => {
    await expect(page.getByText('Made by one ADHD brain, for others like it.')).toBeVisible();
  });

  test('should link to the privacy policy without signing in', async ({ page }) => {
    const link = page.getByRole('main').getByRole('link', { name: 'Privacy policy' });

    await Promise.all([page.waitForURL('**/privacy'), link.click()]);

    await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
  });

  test('should link to the terms of use without signing in', async ({ page }) => {
    const link = page.getByRole('main').getByRole('link', { name: 'Terms of use' });

    await Promise.all([page.waitForURL('**/terms'), link.click()]);

    await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible();
  });

  test('should clear unsent entries left by the old mood tracker', async ({ page }) => {
    const leftover = () => page.evaluate(() => window.localStorage.getItem('mood-entry-v1:1'));
    await page.evaluate(() => window.localStorage.setItem('mood-entry-v1:1', '{}'));
    expect(await leftover()).toBe('{}');

    await page.reload();

    await expect.poll(leftover).toBeNull();
  });

  test('should show an icon on each tool link', async ({ page }) => {
    const main = page.getByRole('main');
    for (const name of [/Planner/, /Focus sessions/]) {
      await expect(main.getByRole('link', { name }).locator('svg').first()).toBeVisible();
    }
  });

  test('should be responsive and display properly on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.reload();

    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible();

    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Planner' })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Focus sessions' })).toBeVisible();
  });
});
