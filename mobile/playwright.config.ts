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
    // Uji tampilan melewati gerbang akun (hanya berlaku di build uji, lihat akun.lewati); uji akun sendiri
    // memakai konteks kosong.
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://127.0.0.1:4174', localStorage: [{ name: 'imove-uji:lewati-akun', value: '1' }] }],
    },
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'android', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Build uji di folder terpisah (dist-uji), jadi tidak pernah tercampur dengan build rilis di dist/.
    command:
      'npx vite build --outDir dist-uji && npx vite preview --outDir dist-uji --port 4174 --strictPort --host 127.0.0.1',
    env: { VITE_UJI: '1' },
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !diCI,
    timeout: 240_000,
  },
});
