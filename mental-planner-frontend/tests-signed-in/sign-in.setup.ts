import { createClerkClient } from '@clerk/backend';
import { clerk, clerkSetup } from '@clerk/testing/playwright';
import { expect, test as setup } from '../tests/fixtures';
import { AUTH_FILE, TEST_USER_EMAIL } from './environment';

setup('sign in as the test user', async ({ page }) => {
  setup.setTimeout(120_000); // the first page load compiles the app

  await clerkSetup(); // also loads .env.local
  await ensureTestUserExists();

  await page.goto('/');
  await clerk.signIn({ page, emailAddress: TEST_USER_EMAIL });
  await expect(page.getByRole('button', { name: 'Sign Out' })).toBeVisible();

  await page.context().storageState({ path: AUTH_FILE });
});

async function ensureTestUserExists() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey?.startsWith('sk_test_')) {
    throw new Error('Signed-in tests need a Clerk development key (sk_test_...) in CLERK_SECRET_KEY.');
  }

  const { users } = createClerkClient({ secretKey });
  const existing = await users.getUserList({ emailAddress: [TEST_USER_EMAIL] });
  if (existing.totalCount > 0) return;

  await users.createUser({
    emailAddress: [TEST_USER_EMAIL],
    firstName: 'E2E',
    lastName: 'Test',
    skipPasswordRequirement: true,
  });
}
