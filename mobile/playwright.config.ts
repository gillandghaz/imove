// SPDX-License-Identifier: GPL-3.0-or-later
import { defineConfig, devices } from '@playwright/test';

const diCI = !!process.env['CI'];
const saluran = process.env['PW_CHANNEL'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  retries: diCI ? 1 : 0,
  reporter: diCI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4174',
    locale: 'id-ID',
    geolocation: { latitude: -6.7155, longitude: 106.8215, accuracy: 12 },
    permissions: ['geolocation'],
    ...(saluran ? { channel: saluran } : {}),
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4174 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !diCI,
    timeout: 240_000,
  },
});
