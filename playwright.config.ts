import { defineConfig } from '@playwright/test';

// End to end tests in a real browser at the two widths every page must work at: a phone (375) and a desktop (1440).
// scripts/e2e.ts builds nothing itself: it starts the built standalone server on a fresh database with the fake
// adapters (hub, auth, storage, phone gateway), then runs these specs against E2E_BASE_URL. Written for CI
// (`npm run e2e`, after `npm run build`). A test that passes only on a retry counts as a failure, so retries are 0.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  retries: 0,
  forbidOnly: true,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3104', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'phone-375', use: { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'desktop-1440', testIgnore: /phone-panels/, use: { viewport: { width: 1440, height: 900 } } }
  ]
});
