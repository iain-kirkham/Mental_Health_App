export const APP_URL = 'http://localhost:3100';
export const API_URL = 'http://localhost:8081';

/** The signed-in browser state every spec starts from. Gitignored: it holds a session. */
export const AUTH_FILE = 'playwright/.auth/user.json';

/** Clerk never sends email to a `+clerk_test` address. */
export const TEST_USER_EMAIL = 'e2e+clerk_test@example.com';
