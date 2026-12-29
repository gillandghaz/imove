// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig, devices } from '@playwright/test';

const diCI = Boolean(process.env.CI);
// Di komputer lokal boleh memakai browser yang sudah terpasang, misalnya PW_CHANNEL=msedge.
const kanal = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: diCI,
  retries: diCI ? 1 : 0,
  reporter: diCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1366, height: 860 },
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 860 }, channel: kanal } },
    { name: 'sempit', use: { ...devices['Pixel 7'], channel: kanal } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !diCI,
    timeout: 120_000,
  },
});
