import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 75_000,
  expect: { timeout: 12_000 },
  use: { baseURL: 'http://127.0.0.1:4322', channel: process.env.E2E_BROWSER_CHANNEL || undefined, actionTimeout: 15_000, trace: 'retain-on-failure' },
  // Runs the production Worker build, so security headers and maintenance mode are exercised too.
  webServer: {
    command: 'npx wrangler dev --config wrangler.jsonc --env test --persist-to "$APP_E2E_STATE" --ip 127.0.0.1 --port 4322',
    url: 'http://127.0.0.1:4322/api/v1/health', timeout: 90_000, reuseExistingServer: false,
  },
});
