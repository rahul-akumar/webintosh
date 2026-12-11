import { defineConfig, devices } from '@playwright/test'

// A non-default port, so the e2e webServer never collides with an unrelated
// dev server the developer might already have running on :3000.
const PORT = 4319
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',

  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    // --bypass-lock: Vite 8 refuses a second dev server for the same
    // project, which would fail every local run while `bun run dev` is open.
    // This server has its own port and lives only for the test run.
    command: `bunx vite --port ${PORT} --strictPort --bypass-lock`,
    env: { E2E: '1' },
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
