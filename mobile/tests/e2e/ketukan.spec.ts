// SPDX-License-Identifier: GPL-3.0-or-later
// Ketukan jari asli butuh waktu antara menekan dan mengangkat. Tombol selama navigasi harus tetap bisa diketuk
// walau posisi diperbarui berkali-kali per detik.
import { expect, test, type Locator, type Page } from '@playwright/test';

async function ketukLambat(page: Page, tombol: Locator) {
  const kotak = (await tombol.boundingBox())!;
  await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await page.mouse.up();
}

test('tombol X dan suara bisa diketuk selama simulasi navigasi', async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.goto('/');
  await page.locator('[data-tab="peta"]').click();
  await page.locator('[data-aksi="buka-cari"]').click();
  await page.keyboard.type('smpn 1 caringin');
  await expect(page.locator('.baris-hasil').first()).toContainText('SMP Negeri 1 Caringin', { timeout: 20_000 });
  await page.keyboard.press('Enter');
  await page.locator('[data-aksi="rute"]').click();
  await expect(page.locator('.ringkas-gm')).toContainText('mnt', { timeout: 30_000 });
  await page.locator('[data-aksi="simulasi"]').click();
  await expect(page.locator('.kartu-nav')).toBeVisible();
  await page.waitForTimeout(1500);
  const suara = page.locator('[data-aksi="suara-nav"]');
  const awal = await suara.getAttribute('aria-pressed');
  await ketukLambat(page, suara);
  await expect(suara).not.toHaveAttribute('aria-pressed', awal!);
  await ketukLambat(page, page.locator('[data-aksi="henti-nav"]'));
  await expect(page.locator('.kartu-nav')).toBeHidden();
  await expect(page.locator('.menu-bawah')).toBeVisible();
});
