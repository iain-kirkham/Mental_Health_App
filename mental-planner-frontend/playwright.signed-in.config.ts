import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';
import { API_URL, APP_URL, AUTH_FILE } from './tests-signed-in/environment';

/** A time zone where it is now between 12:00 and 13:00. The tests move the clock forward, and the
 * planner rightly shows another day once that passes midnight. */
function middayTimeZone() {
  const hoursAhead = 12 - new Date().getUTCHours();
  // These zones are named the other way round: Etc/GMT-3 is three hours ahead.
  return `Etc/GMT${hoursAhead > 0 ? '-' : '+'}${Math.abs(hoursAhead)}`;
}

/**
 * Signed-in end-to-end tests: a real Clerk sign-in, the real backend, and a throwaway database.
 *
 * They run on their own ports, so they never use your dev servers or dev database. Docker must be
 * running, and the Clerk development keys must be in `.env.local`.
 */
export default defineConfig({
  testDir: './tests-signed-in',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  /* Every test shares one Clerk user and one database. */
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'html',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: APP_URL,
    timezoneId: middayTimeZone(),
    trace: 'retain-on-failure',
  },

  projects: [
    { name: 'sign in', testMatch: /sign-in\.setup\.ts/ },
    {
      name: 'signed in',
      dependencies: ['sign in'],
      use: { storageState: AUTH_FILE },
    },
  ],

  /* Never reuse a running server: it could be pointed at a database with real data in it. */
  webServer: [
    {
      name: 'backend',
      // Without the daemon, so stopping this command also stops the backend it started.
      command: process.platform === 'win32'
        ? '.\\gradlew.bat --no-daemon bootTestRun'
        : './gradlew --no-daemon bootTestRun',
      cwd: '../mental-planner-backend',
      url: `${API_URL}/api/tasks`, // 401 until signed in, which Playwright counts as ready
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        PORT: new URL(API_URL).port,
        CORS_ALLOWED_ORIGINS: APP_URL,
        APP_MASTER_KEY: randomBytes(32).toString('base64'),
        // Required by application.properties; the throwaway database supplies its own.
        DB_USERNAME: 'unused',
        DB_PASSWORD: 'unused',
      },
    },
    {
      name: 'frontend',
      command: `pnpm exec next dev --turbopack -p ${new URL(APP_URL).port}`,
      url: APP_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: API_URL,
        NEXT_DIST_DIR: '.next-signed-in',
      },
    },
  ],
});
