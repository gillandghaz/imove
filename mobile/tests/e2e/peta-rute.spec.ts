// SPDX-License-Identifier: GPL-3.0-or-later
// Layar Peta: rute di seluruh Jawa Barat, titik berangkat di luar Jawa Barat, Dari/Ke yang bisa diubah, Pilih di
// peta, rumah, tempat tersimpan, dan sorotan Sekolahku.
import { expect, test, type Page } from '@playwright/test';

const SEKOLAHKU = {
  id: 'manual-milbos',
  nama: 'MILBoS (MTs dan MA)',
  jenjang: 'SMP/SMA',
  posisi: [-6.7442, 106.8667],
  wilayah: 'Kec. Caringin, Kab. Bogor',
};

async function bukaPeta(page: Page, keadaan: Record<string, unknown> = {}) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript((k) => {
    if (sessionStorage.getItem('siap')) return;
    sessionStorage.setItem('siap', '1');
    localStorage.setItem('imove-mobile:keadaan', JSON.stringify(k));
  }, keadaan);
  await page.goto('/');
  await page.locator('[data-tab="peta"]').click();
  await expect(page.locator('[data-aksi="buka-cari"]')).toBeVisible();
}

async function cari(page: Page, kueri: string) {
  await page.locator('[data-aksi="buka-cari"]').click();
  await page.keyboard.type(kueri);
  await expect(page.locator('.baris-hasil').first()).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Enter');
  await expect(page.locator('.kepala-tempat h2')).toBeVisible();
}

test.describe('rute di seluruh Jawa Barat', () => {
  test('lokasi di luar Jawa Barat: pesan jelas, lalu pilih titik berangkat sendiri', async ({ page, context }) => {
    await context.setGeolocation({ latitude: -6.2, longitude: 106.83, accuracy: 10 }); // Jakarta
    await bukaPeta(page);
    await cari(page, 'milbos');
    await page.locator('[data-aksi="rute"]').click();
    await expect(page.locator('.masalah-arah')).toHaveAttribute('data-masalah', 'lokasi-luar', { timeout: 30_000 });
    await expect(page.locator('.masalah-arah')).toContainText('di luar Provinsi Jawa Barat');
    await expect(page.locator('.kolom[data-aksi="isi-dari"]')).toContainText('Pilih titik berangkat');

    // Dari: cari kota lain di Jawa Barat.
    await page.locator('.masalah-arah [data-aksi="isi-dari"]').click();
    await expect(page.locator('.baris-hasil').first()).toContainText('Lokasi saya');
    await expect(page.locator('.baris-hasil').nth(1)).toContainText('Pilih di peta');
    await page.keyboard.type('sukabumi');
    await expect(page.locator('.baris-hasil').first()).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('.ringkas-gm')).toContainText('km', { timeout: 60_000 });
    const sebelum = await page.locator('.kolom[data-aksi="isi-dari"]').innerText();

    // Tukar Dari dan Ke.
    await page.locator('[data-aksi="tukar"]').click();
    await expect(page.locator('.kolom[data-aksi="isi-ke"]')).toHaveText(sebelum);
    await expect(page.locator('.ringkas-gm')).toContainText('km', { timeout: 60_000 });
  });

  test('Pilih di peta sebagai titik berangkat', async ({ page, context }) => {
    await context.setGeolocation({ latitude: -2.99, longitude: 104.76, accuracy: 10 }); // Palembang
    await bukaPeta(page);
    await cari(page, 'milbos');
    await page.locator('[data-aksi="rute"]').click();
    await expect(page.locator('.masalah-arah')).toBeVisible({ timeout: 30_000 });
    await page.locator('.masalah-arah [data-aksi="pilih-peta"]').click();
    await expect(page.locator('.bidik-peta')).toBeVisible();
    await expect(page.locator('.isi-pilih')).toContainText('Geser peta ke titik berangkat');
    // Geser peta sedikit menjauh dari tujuan, lalu pilih titik di bawah penanda.
    const kanvas = page.locator('.maplibregl-canvas');
    const kotak = (await kanvas.boundingBox())!;
    await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 3);
    await page.mouse.down();
    await page.mouse.move(kotak.x + kotak.width / 2 - 150, kotak.y + kotak.height / 3 - 150, { steps: 8 });
    await page.mouse.up();
    await page.locator('[data-aksi="pakai-titik-peta"]').click();
    await expect(page.locator('.bidik-peta')).toBeHidden();
    await expect(page.locator('.ringkas-gm')).toContainText('mnt', { timeout: 60_000 });
  });

  test('rumah, Pulang ke rumah, tempat tersimpan, dan Sekolahku', async ({ page }) => {
    await bukaPeta(page, { sekolahPilihan: SEKOLAHKU });
    // Sekolah pilihan digambar dengan penanda sendiri.
    const fitur = await page.evaluate(() => {
      const el = document.querySelector('.wadah-peta') as HTMLElement;
      return el.dataset['mode'];
    });
    expect(fitur).toBe('jelajah');

    // Atur rumah dari kartu tempat.
    await cari(page, 'pasar caringin');
    await page.locator('[data-aksi="atur-rumah"]').click();
    await expect(page.locator('.lencana-sekolahku')).toContainText('Rumah kamu');
    const rumah = await page.evaluate(
      () => (JSON.parse(localStorage.getItem('imove-mobile:keadaan')!) as { rumah: unknown }).rumah,
    );
    expect(rumah).toBeTruthy();

    // Simpan tempat lain dengan nama dan catatan.
    await page.locator('[data-aksi="tutup-tempat"]').click();
    await cari(page, 'smpn 1 caringin');
    await page.locator('[data-aksi="simpan-tempat"]').click();
    await page.locator('[data-form-simpan] input[name="nama"]').fill('Sekolah adik');
    await page.locator('[data-form-simpan] input[name="catatan"]').fill('Gerbang samping');
    await page.locator('[data-form-simpan] button[type="submit"]').click();
    await expect(page.locator('[data-aksi="simpan-tempat"]')).toContainText('Tersimpan');

    // Pulang ke rumah dari kartu sekolah.
    await page.locator('[data-aksi="pulang"]').click();
    await expect(page.locator('.kolom[data-aksi="isi-ke"]')).toHaveText('Rumah');
    await expect(page.locator('.kolom[data-aksi="isi-dari"]')).toContainText('Sekolah adik');
    await expect(page.locator('.ringkas-gm')).toContainText('mnt', { timeout: 60_000 });
    await page.locator('[data-aksi="keluar-arah"]').click();
    await page.locator('[data-aksi="tutup-tempat"]').click();

    // Chip di pencarian dan daftar tersimpan: ubah nama lalu hapus (dua ketukan).
    await page.locator('[data-aksi="buka-cari"]').click();
    await expect(page.locator('[data-chip-cari]')).toContainText('Sekolahku');
    await page.locator('[data-aksi="chip-cari"][data-chip="kelola"]').click();
    const kelola = page.locator('[data-kelola]');
    await expect(kelola).toContainText('Rumah');
    await expect(kelola).toContainText('MILBoS');
    await expect(kelola).toContainText('Sekolah adik');
    await kelola.locator('[data-aksi="kelola-ubah"]:not([data-id="rumah"])').click();
    await kelola.locator('[data-form-kelola] input[name="nama"]').fill('Sekolah Dina');
    await kelola.locator('[data-form-kelola] button[type="submit"]').click();
    await expect(kelola).toContainText('Sekolah Dina');
    const hapus = kelola.locator('[data-aksi="kelola-hapus"]:not([data-id="rumah"])');
    await hapus.click();
    await expect(hapus).toHaveText('Yakin hapus?');
    await hapus.click();
    await expect(kelola).not.toContainText('Sekolah Dina');
    await page.locator('[data-aksi="tutup-cari"]').click();

    // Sekolahku: chip cepat membuka rute ke sekolah pilihan; kartunya berlencana Sekolahku.
    await page.locator('[data-aksi="cepat-sekolah"]').click();
    await expect(page.locator('.kolom[data-aksi="isi-ke"]')).toContainText('MILBoS');
    await expect(page.locator('.ringkas-gm')).toContainText('mnt', { timeout: 60_000 });
    await page.locator('[data-aksi="keluar-arah"]').click();
    await expect(page.locator('.lencana-sekolahku')).toContainText('Sekolahku');
  });
});
