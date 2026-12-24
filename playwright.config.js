import { defineConfig, devices } from '@playwright/test';

const ORIGIN = 'http://localhost:3100';

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  use: { baseURL: ORIGIN },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node server.js', url: ORIGIN, env: { ORIGIN }, reuseExistingServer: false },
});
