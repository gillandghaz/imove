// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, test, type Page } from '@playwright/test';

/** Blokir permintaan ke luar (YouTube, GitHub) supaya uji stabil dan offline. */
async function siapkan(page: Page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.goto('/');
}
const tabAktif = (page: Page) => page.locator('.menu-item[aria-current="page"]').getAttribute('data-tab');
const judul = (page: Page) => page.locator('.bilah-atas h2').innerText();

test.describe('navigasi tab', () => {
  test('fitur tetap di tab tempat dibuka, Darurat tidak memindahkan halaman', async ({ page }) => {
    await siapkan(page);
    await page.locator('.isi [data-layar="kuis"]').click();
    expect(await tabAktif(page)).toBe('beranda');
    expect(await judul(page)).toBe('Kuis Seru');
    await page.locator('[data-aksi="darurat"]').click();
    await expect(page.locator('.lembar-darurat.buka')).toBeVisible();
    await expect(page.locator('.lembar-darurat .kartu-nomor')).toHaveCount(6);
    await page.locator('[data-aksi="darurat"]').click();
    expect(await judul(page)).toBe('Kuis Seru');
    await page.locator('[data-tab="lainnya"]').click();
    await page.locator('.isi [data-layar="panduan"]').click();
    expect(await tabAktif(page)).toBe('lainnya');
    await page.locator('[data-tab="beranda"]').click();
    expect(await judul(page)).toBe('Kuis Seru');
    await page.locator('[data-tab="beranda"]').click();
    await expect(page.locator('.sapa')).toBeVisible();
  });
});

test.describe('peta', () => {
  test('cari tempat, zoom dan sorot, Rute, lalu Simulasi navigasi', async ({ page }) => {
    await siapkan(page);
    await page.locator('[data-tab="peta"]').click();
    await page.locator('[data-aksi="buka-cari"]').click();
    await page.keyboard.type('smpn 1 caringin');
    await expect(page.locator('.baris-hasil').first()).toContainText('SMP Negeri 1 Caringin', { timeout: 20_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.kepala-tempat h2')).toHaveText('SMP Negeri 1 Caringin');
    await expect(page.locator('.pin-merah')).toBeVisible();
    await expect(page.locator('[data-aksi="rute"]')).toBeVisible();
    await expect(page.locator('[data-aksi="mulai"]')).toBeVisible();
    await page.locator('[data-aksi="rute"]').click();
    await expect(page.locator('.ringkas-gm')).toContainText('mnt', { timeout: 30_000 });
    await page.locator('[data-aksi="simulasi"]').click();
    await expect(page.locator('.kartu-nav')).toBeVisible();
    await expect(page.locator('.menu-bawah')).toBeHidden();
    await expect(page.locator('.pengguna.nav .panah-nav')).toBeVisible();
    await page.locator('[data-aksi="henti-nav"]').click();
    await expect(page.locator('.menu-bawah')).toBeVisible();
    await page.locator('[data-aksi="keluar-arah"]').click();
    await page.locator('[data-aksi="tutup-tempat"]').click();
    await expect(page.locator('.pin-merah')).toHaveCount(0);
  });

  test('memilih kecamatan menyorot batasnya sampai kartu ditutup', async ({ page }) => {
    await siapkan(page);
    await page.locator('[data-tab="peta"]').click();
    await page.locator('[data-aksi="buka-cari"]').click();
    await page.keyboard.type('kecamatan ciawi');
    await expect(page.locator('.baris-hasil').first()).toContainText('Kecamatan Ciawi', { timeout: 20_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.kepala-tempat h2')).toHaveText('Kecamatan Ciawi');
    await expect(page.locator('.pin-merah')).toHaveCount(0);
    await page.locator('[data-aksi="tutup-tempat"]').click();
    await expect(page.locator('.lembar-peta')).toBeHidden();
  });
});
