// SPDX-License-Identifier: GPL-3.0-or-later
// Uji data tempat se-Jawa Barat: berkas ubin tempat bisa diurai, indeks sekolah lengkap dan bisa dicari, dan data
// peta memuat ubin tempat sesuai permintaan (ikut pencarian dan titik di peta).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import dataSekolah from '@data/peta/sekolah.json';
import { cariTempat, type JenisTempat } from '@proto/peta/cari';
import { muatDataPeta, uraiUbinTempat, type BerkasUbinTempat } from '../src/peta/data-peta';
import { aturPosisiSekolah, cariSekolahJabar, sekolahDenganId, semuaSekolahJabar } from '../src/peta/sekolah-jabar';

const folder = resolve(process.cwd(), '../data/peta');
const bacaJson = async <T>(nama: string) => JSON.parse(await readFile(resolve(folder, nama), 'utf8')) as T;

beforeAll(() => {
  // Aplikasi mengambil berkas peta lewat fetch('./peta/...'); di sini dibaca langsung dari data/peta.
  vi.stubGlobal('fetch', async (url: string) => {
    const nama = String(url).replace(/^\.\/peta\//, '');
    try {
      const isi = await readFile(resolve(folder, nama), 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(isi) as unknown };
    } catch {
      return { ok: false, status: 404, json: async () => null };
    }
  });
});

// Ubin pusat Kota Bandung (lintang -6,9, bujur 107,6).
const UBIN_BANDUNG = '-139_2152';

describe('ubin tempat se-Jawa Barat', () => {
  it('diurai dengan posisi di dalam ubinnya dan jenis yang dikenal peta', async () => {
    const daftar = await bacaJson<{ jenis: JenisTempat[]; ubin: Record<string, number> }>('tempat-jabar.json');
    expect(Object.keys(daftar.ubin).length).toBeGreaterThan(1000);
    const b = await bacaJson<BerkasUbinTempat>(`tempat/${UBIN_BANDUNG}.json`);
    const isi = uraiUbinTempat(UBIN_BANDUNG, b, daftar.jenis);
    expect(isi.length).toBe(daftar.ubin[UBIN_BANDUNG]);
    for (const t of isi) {
      // Hitungan bilangan bulat (×1e5) supaya titik tepat di tepi ubin tidak meleset karena pembulatan.
      const k = t.posisi.map((v) => Math.floor(Math.round(v * 1e5) / 5000)).join('_');
      expect(k).toBe(UBIN_BANDUNG);
      expect(t.nama.length).toBeGreaterThanOrEqual(3);
      if (t.jenis === 'sekolah') expect(t.sekolahId).toMatch(/^(osm|ovt|npsn|manual)-/);
    }
    expect(isi.some((t) => /indomaret|alfamart/i.test(t.nama) && t.kata?.includes('minimarket'))).toBe(true);
  });
});

describe('sekolah se-Jawa Barat', () => {
  it('memuat semua sekolah sekitar Caringin dengan id yang sama', async () => {
    const semua = await semuaSekolahJabar();
    expect(semua.length).toBeGreaterThan(20000);
    for (const s of (dataSekolah as unknown as { sekolah: { id: string; nama: string }[] }).sekolah)
      expect((await sekolahDenganId(s.id))?.nama).toBe(s.nama);
  });

  it('mencari berdasarkan nama, singkatan, dan wilayah', async () => {
    // Ada Kecamatan Caringin di Kab. Bogor, Sukabumi, dan Garut: tanpa posisi, semuanya termasuk hasil teratas.
    const hasil = await cariSekolahJabar('smp negeri 1 caringin', 5);
    expect(hasil.slice(0, 3).every((s) => /^smp(n| negeri) 1 caringin$/i.test(s.nama))).toBe(true);
    expect(hasil.map((s) => s.wilayah)).toContain('Kec. Caringin, Kab. Bogor');
    aturPosisiSekolah(() => [-6.71, 106.83]); // dekat Caringin, Kab. Bogor
    expect((await cariSekolahJabar('smpn 1 caringin', 5))[0]?.wilayah).toBe('Kec. Caringin, Kab. Bogor');
    aturPosisiSekolah(() => null);
    const singkat = await cariSekolahJabar('sman 3 bandung', 5);
    expect(singkat.length).toBeGreaterThan(0);
    expect(singkat[0]!.nama).toMatch(/sma.*3.*bandung|sman 3 bandung/i);
    expect((await cariSekolahJabar('sd garut', 50)).every((s) => /garut/i.test(`${s.nama} ${s.wilayah}`))).toBe(true);
    expect(await cariSekolahJabar('   ')).toEqual([]);
  });

  it('mendahulukan sekolah terdekat bila posisi diketahui', async () => {
    const km = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 110);
    for (const p of [
      [-7.2, 107.9], // Garut
      [-6.6, 106.8], // Bogor
    ] as [number, number][]) {
      aturPosisiSekolah(() => p);
      const hasil = await cariSekolahJabar('smk negeri', 5);
      expect(hasil.length).toBe(5);
      for (const s of hasil) expect(km(s.posisi, p)).toBeLessThan(30);
    }
    aturPosisiSekolah(() => null);
  });
});

describe('data peta', () => {
  it('memuat ubin tempat sesuai permintaan untuk peta dan pencarian', async () => {
    const data = await muatDataPeta(() => []);
    await data.jabarSiap;
    // Sekolah dan tempat penting se-Jawa Barat langsung bisa dicari.
    expect(cariTempat(data.indeks, 'smkn 1 garut', 5)[0]?.sekolahId).toBeTruthy();
    expect(cariTempat(data.indeks, 'rsud', 50).some((t) => t.jenis === 'kesehatan')).toBe(true);
    const awal = data.tempatGeo().features.length;

    expect(await data.muatUbinTempat([UBIN_BANDUNG])).toBe(true);
    const fitur = data.tempatGeo().features;
    expect(fitur.length).toBeGreaterThan(awal + 1000);
    const contoh = fitur.find((f) => f.properties?.['jenis'] === 'belanja');
    expect(Object.keys(contoh!.properties!)).toEqual(
      expect.arrayContaining(['nama', 'namaAsli', 'jenis', 'prioritas', 'warna', 'warnaTeks', 'z', 'zl']),
    );
    const dekat: [number, number] = [-6.92, 107.61];
    const minimarket = cariTempat(data.indeks, 'indomaret', 10, dekat);
    expect(minimarket.length).toBe(10);
    expect(minimarket.some((t) => Math.abs(t.posisi[0] - dekat[0]) < 0.05)).toBe(true);
    // Sekolah dari ubin tidak muncul dua kali di pencarian (sudah ada dari indeks se-Jawa Barat).
    const ids = cariTempat(data.indeks, 'sdn', 200, dekat)
      .map((t) => t.sekolahId)
      .filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);

    // Pencarian cepat memberi hasil yang sama dengan pencarian di seluruh indeks (termasuk salah ketik kecil).
    for (const q of ['indomaret', 'indomarte', 'sdn 1 ban', 'rsud', 'masjid agung', 'stasiun', 'kopi dago', 'bank bri'])
      expect(
        data.cari(q, 10, dekat).map((t) => `${t.nama}|${t.posisi.join(',')}`),
        q,
      ).toEqual(cariTempat(data.indeks, q, 10, dekat).map((t) => `${t.nama}|${t.posisi.join(',')}`));

    // Ubin yang tidak terlihat lagi tidak digambar dan tidak ikut pencarian (kecuali di sekitar pengguna).
    expect(await data.muatUbinTempat([])).toBe(true);
    expect(data.tempatGeo().features.length).toBe(awal);
    expect(data.cari('indomaret', 10, dekat).every((t) => !/Sukajadi/.test(t.desa ?? ''))).toBe(true);
    expect(await data.muatUbinTempat([UBIN_BANDUNG], false)).toBe(false);
    expect(data.tempatGeo().features.length).toBe(awal);
    expect(data.cari('indomaret', 10, dekat).length).toBe(10);
  });
});
