import { test as base, expect, Page } from '@playwright/test';

/**
 * Wait until React has hydrated the page, so clicks aren't lost on SSR'd markup.
 *
 * React tags each hydrated host element with a `__reactFiber$<id>` property. We check
 * the first h1 (every page has one) and fall back to <body>.
 */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const el = document.querySelector('h1') ?? document.body;
    return !!el && Object.keys(el).some((k) => k.startsWith('__reactFiber$'));
  });
}

/**
 * `page.goto`/`page.reload` default to waiting for the `load` event, which third-party
 * scripts (Clerk) can hold up long enough to time tests out. Wait for DOMContentLoaded
 * plus hydration instead. An explicit `waitUntil` is still respected.
 */
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);

    page.goto = async (url, options) => {
      const response = await goto(url, { waitUntil: 'domcontentloaded', ...options });
      await waitForHydration(page);
      return response;
    };
    page.reload = async (options) => {
      const response = await reload({ waitUntil: 'domcontentloaded', ...options });
      await waitForHydration(page);
      return response;
    };

    await runTest(page);
  },
});

export { expect };
