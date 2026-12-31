// SPDX-License-Identifier: GPL-3.0-or-later
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Lewati layar sambutan dan blokir semua permintaan ke luar supaya uji stabil dan offline. */
async function siapkan(page: Page, keadaan: Record<string, unknown> = {}) {
  await page.addInitScript((k) => {
    localStorage.setItem('imove:keadaan', JSON.stringify({ versi: 1, sudahSambutan: true, nama: 'Rani', ...k }));
  }, keadaan);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
}

async function cekAksesibilitas(page: Page) {
  const hasil = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const berat = hasil.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(berat.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

test.describe('Beranda', () => {
  test('menyapa pengguna dan menampilkan empat menu', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/beranda');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Rani');
    const menu = page.getByRole('navigation', { name: 'Menu belajar' }).getByRole('link');
    await expect(menu).toHaveCount(4);
    await expect(menu.nth(0)).toContainText('Panduan Lalu Lintas');
    await expect(menu.nth(1)).toContainText('Kamus Rambu');
    await expect(menu.nth(2)).toContainText('Kuis Seru');
    await expect(menu.nth(3)).toContainText('Doa Perjalanan');
    await cekAksesibilitas(page);
  });

  test('sambutan muncul sekali untuk pengguna baru', async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await page.goto('./#/beranda');
    const dialog = page.getByRole('dialog', { name: 'Selamat datang di iMove' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Siapa nama panggilanmu?').fill('Bima');
    await dialog.getByRole('button', { name: 'Mulai' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bima');
    await page.reload();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('tombol darurat membuka nomor penting dan bisa ditutup dengan Esc', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/beranda');
    await page.getByRole('button', { name: 'Darurat' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Darurat' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: /112/ })).toHaveAttribute('href', 'tel:112');
    await cekAksesibilitas(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('kontak keluarga tersimpan di perangkat', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/beranda');
    await page.getByRole('button', { name: 'Darurat' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Darurat' });
    await dialog.getByLabel('Nama').fill('Ibu');
    await dialog.getByLabel('Nomor HP').fill('0812 3456 7890');
    await dialog.getByRole('button', { name: 'Simpan kontak' }).click();
    await expect(dialog.getByRole('link', { name: '0812 3456 7890' })).toHaveAttribute('href', 'tel:081234567890');
  });
});

test.describe('Navigasi', () => {
  test('rel lampu menandai halaman aktif', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/beranda');
    const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
    for (const [label, judul] of [
      ['Peta Aman', 'Peta Aman'],
      ['Edukasi', 'Edukasi'],
      ['Lainnya', 'Lainnya'],
    ]) {
      await nav.getByRole('link', { name: label }).click();
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
      if (judul === 'Peta Aman') await expect(page.locator('[data-peta]')).toBeVisible();
      else await expect(page.getByRole('heading', { level: 1, name: judul })).toBeVisible();
    }
  });

  test('klik di satu halaman tidak menjalankan tombol halaman yang dibuka sebelumnya', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/edukasi');
    await expect(page.getByRole('heading', { level: 1, name: 'Edukasi' })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Navigasi utama' })
      .getByRole('link', { name: 'Beranda', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Rani');
    // Kartu video di Beranda dulu juga memicu pendengar milik Edukasi, sehingga layar berpindah ke Edukasi.
    await page.locator('main [data-video]').first().click();
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/beranda$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Rani');
  });
});

test.describe('Peta Aman', () => {
  test('alur seperti aplikasi peta: cari, kartu tempat, rute, lalu titik berangkat', async ({ page }) => {
    test.setTimeout(90_000);
    await siapkan(page);
    await page.goto('./#/peta');
    const petunjuk = page.locator('.panel-petunjuk');
    await expect(petunjuk).toContainText(/[1-9][0-9]* sekolah ditampilkan/, { timeout: 30_000 });
    const awal = await petunjuk.textContent();
    await page.getByRole('button', { name: 'SD/MI' }).click();
    await expect(petunjuk).not.toHaveText(awal!, { timeout: 15_000 });

    const cari = page.getByLabel('Cari sekolah, toko, jalan, atau desa');
    await cari.fill('jalan 2');
    await expect(page.locator('.baris-saran').first()).toContainText(/II/);
    await cari.fill('smpn 1 caringin');
    await cari.press('Enter');
    await expect(page.locator('.kartu-tempat')).toContainText('Kec. Caringin', { timeout: 15_000 });
    await expect(page.locator('.kartu-tempat')).toContainText('Jawa Barat');
    // Kartu keterangan punya Rute, Mulai, dan tombol X yang mengembalikan peta ke tampilan Caringin.
    await expect(page.getByRole('button', { name: 'Mulai navigasi dari lokasi saya ke sini' })).toBeVisible();
    await page.getByRole('button', { name: 'Tutup keterangan tempat' }).click();
    await expect(page.locator('.kartu-tempat')).toHaveCount(0);
    await expect(petunjuk).toContainText('sekolah ditampilkan');
    await cari.fill('smpn 1 caringin');
    await cari.press('Enter');
    await expect(page.locator('.kartu-tempat')).toContainText('Kec. Caringin', { timeout: 15_000 });

    await page.getByRole('button', { name: 'Rute' }).first().click();
    await expect(page.locator('#kolom-ke')).toHaveValue(/SMP Negeri 1 Caringin/);
    const peta = await page.locator('[data-peta]').boundingBox();
    await page.locator('[data-peta]').click({ position: { x: peta!.width * 0.7, y: peta!.height * 0.35 } });
    await expect(page.locator('.ringkasan-rute')).toContainText('menit', { timeout: 15_000 });
    await expect(page.locator('.baris-petunjuk').last()).toContainText('Tiba di');
    await page.getByRole('button', { name: 'Sepeda' }).click();
    await expect(page.locator('.ringkasan-rute')).toContainText('bersepeda', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Pratinjau', exact: true }).click();
    await expect(page.locator('.pratinjau-kendali')).toContainText('Langkah 1 dari');
    await cekAksesibilitas(page);
    await page.locator('[data-tutup-pratinjau]').click();

    // Navigasi realtime, disimulasikan tanpa GPS.
    await page.getByRole('button', { name: 'Simulasi' }).click();
    await expect(page.locator('[data-nav-atas]')).toContainText('lagi', { timeout: 10_000 });
    await expect(page.locator('[data-nav-bawah]')).toContainText('simulasi');
    await cekAksesibilitas(page);
    await page.getByRole('button', { name: 'Selesai' }).click();
    await expect(page.locator('[data-nav-atas]')).toBeHidden();
  });

  test('menemukan toko dan menyimpan tempat dengan blok dan nomor rumah', async ({ page }) => {
    test.setTimeout(90_000);
    await siapkan(page);
    await page.goto('./#/peta');
    const cari = page.getByLabel('Cari sekolah, toko, jalan, atau desa');
    await expect(page.locator('.panel-petunjuk')).toContainText(/sekolah ditampilkan/, { timeout: 30_000 });
    await expect(async () => {
      await cari.fill('');
      await cari.fill('indomaret');
      await expect(page.locator('.baris-saran').first()).toContainText('Indomaret', { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await cari.press('Enter');
    await expect(page.locator('.kartu-tempat h2')).toContainText('Indomaret');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await page.getByLabel('Nama tempat').fill('Rumah Nenek');
    await page.getByLabel('Detail alamat (blok, nomor, RT/RW)').fill('Perum Griya Blok C No. 5');
    await cekAksesibilitas(page);
    await page.locator('[data-form-simpan] button[type="submit"]').click();
    await expect(page.locator('.kartu-tempat')).toContainText('Perum Griya Blok C No. 5');
    await page.getByRole('button', { name: 'Tutup', exact: true }).click();
    await cari.fill('blok c');
    await expect(page.locator('.baris-saran').first()).toContainText('Rumah Nenek');
    // Tersimpan di perangkat (localStorage), bukan dikirim ke mana pun.
    const tersimpan = await page.evaluate(() => localStorage.getItem('imove:keadaan') ?? '');
    expect(tersimpan).toContain('Perum Griya Blok C No. 5');
  });

  test('tetap bisa dipakai tanpa internet', async ({ page, context }) => {
    await siapkan(page);
    await page.goto('./#/peta');
    // Peta dibuka dalam mode ringkas supaya ringan; peta detail hanya bila dipilih.
    await expect(page.locator('[data-peta]')).toHaveAttribute('data-jenis-peta', 'ringkas', { timeout: 20_000 });
    await expect(page.locator('.leaflet-overlay-pane canvas').first()).toBeAttached({ timeout: 20_000 });
    await context.setOffline(true);
    await expect(page.locator('[data-offline]')).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('Edukasi', () => {
  test('video dikelompokkan per topik dan menampilkan durasi', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/edukasi');
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4);
    await expect(page.locator('.kartu-video .durasi').first()).toHaveText(/\d+:\d{2}/);
    const semua = await page.getByRole('button', { name: 'Semua topik' }).boundingBox();
    await page.getByRole('button', { name: /Memahami Rambu/ }).click();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Memahami Rambu/ })).toHaveAttribute('aria-pressed', 'true');
    // Deretan tag topik tidak bergeser saat topik diganti.
    expect(await page.getByRole('button', { name: 'Semua topik' }).boundingBox()).toEqual(semua);
    await cekAksesibilitas(page);
  });
});

test.describe('Kamus Rambu', () => {
  test('pencarian menyaring rambu dan detail bisa dibuka', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/rambu');
    await page.getByLabel('Cari rambu').fill('sepeda');
    await expect(page.locator('.kartu-rambu')).toHaveCount(2);
    await page.locator('.kartu-rambu').first().click();
    await expect(page.getByRole('dialog')).toContainText('Artinya');
    await cekAksesibilitas(page);
  });
});

test.describe('Kuis Seru', () => {
  test('bisa diselesaikan dengan keyboard dan menyimpan skor', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/kuis');
    await page.getByRole('button', { name: 'Mulai kuis' }).click();
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Soal ${i + 1} dari 10`)).toBeVisible();
      await page.keyboard.press('1');
      await expect(page.locator('.umpan')).toBeVisible();
      await page.locator('[data-lanjut]').click();
    }
    await expect(page.getByRole('heading', { name: /Lampu (hijau|kuning|merah)/ })).toBeVisible();
    await cekAksesibilitas(page);
    const k = await page.evaluate(() => JSON.parse(localStorage.getItem('imove:keadaan') ?? '{}'));
    expect(k.kuisDimainkan).toBe(1);
  });
});

test.describe('Doa dan Lainnya', () => {
  test('doa tampil dengan teks Arab', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/doa');
    await expect(page.locator('.arab[lang="ar"]')).toHaveCount(4);
    await cekAksesibilitas(page);
  });

  test('ukuran teks dan tema bisa diubah', async ({ page }) => {
    await siapkan(page);
    await page.goto('./#/lainnya');
    await page.getByRole('button', { name: 'Sangat besar' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-ukuran', 'sangat-besar');
    await page.getByRole('button', { name: 'Gelap' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'gelap');
    await cekAksesibilitas(page);
  });
});
