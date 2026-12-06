import { defineConfig, chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const defaultChannel = existsSync(chromium.executablePath()) ? undefined : 'chrome';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  outputDir: join(tmpdir(), 'merchant-reconciler-playwright'),
  workers: 1,
  timeout: 45_000,
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5187',
    reuseExistingServer: true,
    timeout: 20_000,
  },
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:5187',
    channel: process.env.PLAYWRIGHT_CHANNEL || defaultChannel,
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
