// SPDX-License-Identifier: GPL-3.0-or-later
// Gerbang akun tanpa server sungguhan: jawaban Supabase ditiru dengan page.route.
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

async function siapkan(page: Page, pendaftaranDibuka: boolean) {
  await page.route(/^https:\/\/api\.github\.com\//, (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route(/\/rest\/v1\/rpc\/pendaftaran_dibuka/, (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pendaftaranDibuka) }),
  );
  await page.route(/\/auth\/v1\/signup/, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 500, msg: 'Database error saving new user' }),
    }),
  );
  await page.goto('/');
}

test('layar masuk tampil sebelum aplikasi, lengkap dengan Google', async ({ page }) => {
  await siapkan(page, true);
  await expect(page.locator('.tab-akun')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-form-akun="masuk"] input[name="email"]')).toBeVisible();
  await expect(page.locator('[data-g="google"]')).toContainText('Google');
  await expect(page.locator('.menu-bawah')).toBeHidden();
});

test('pendaftaran ditutup admin: formulir Daftar dan Google daftar hilang', async ({ page }) => {
  await siapkan(page, false);
  await page.locator('[data-g="ke-daftar"]').click();
  await expect(page.locator('.kotak-tutup')).toContainText('Pendaftaran sedang ditutup');
  await expect(page.locator('[data-form-akun="daftar"]')).toHaveCount(0);
  await expect(page.locator('[data-g="google"]')).toHaveCount(0);
});

test('daftar: sandi harus sama, dan penolakan database tampil sebagai pendaftaran ditutup', async ({ page }) => {
  await siapkan(page, true);
  await page.locator('[data-g="ke-daftar"]').click();
  const f = page.locator('[data-form-akun="daftar"]');
  await f.locator('[name="email"]').fill('siswa@example.com');
  await f.locator('[name="sandi"]').fill('rahasia123');
  await f.locator('[name="sandi2"]').fill('rahasia124');
  await f.locator('button[type="submit"]').click();
  await expect(page.locator('.pesan-akun')).toContainText('belum sama');
  await f.locator('[name="sandi2"]').fill('rahasia123');
  await f.locator('button[type="submit"]').click();
  await expect(page.locator('.pesan-akun')).toContainText('ditutup');
});
