import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
    plugins: [react()],
    resolve: { tsconfigPaths: true },
    test: {
        environment: 'jsdom',
        // Only run unit/component tests colocated under src by default.
        // Exclude the Playwright E2E tests in the top-level `tests/` directory
        // which import `@playwright/test` and must be run with Playwright.
        include: ['src/**/*.test.{js,ts,jsx,tsx}', 'src/**/*.spec.{js,ts,jsx,tsx}'],
        exclude: ['tests/**', '**/tests/**', 'playwright.config.*'],
    },
})