// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import dataSekolah from '@data/peta/sekolah.json';
import { bangunGraf, cariRute, type DataJaringan } from '../../src/peta/rute';
import { JaringanJabar, gabung, uraiUbin, type BerkasUbin } from '../../src/peta/ubin';

/** Pemuat berkas ubin dari folder data/peta, sama seperti fetch di aplikasi. */
const muat = async (nama: string) =>
  JSON.parse(await readFile(resolve(process.cwd(), '../data/peta', nama), 'utf8')) as unknown;

const e5 = (n: number) => Math.round(n * 1e5);
const garis = (...p: [number, number][]) => p.flatMap(([a, b]) => [e5(a), e5(b)]);

/**
 * Jaringan kecil: A–B lewat Jalan Raya pendek (lurus), atau lewat jalan kampung memutar A–C–B.
 *   A(0,0) ──raya── B(0,0.004)
 *     \             /
 *      C(0.002,0.002)
 */
const kecil: DataJaringan = {
  kelas: ['raya', 'tol', 'sedang', 'kecil', 'setapak'],
  simpul: 3,
  ruas: [
    { a: 0, b: 1, k: 0, c: garis([0, 0], [0, 0.002], [0, 0.004]) },
    { a: 0, b: 2, k: 3, c: garis([0, 0], [0.002, 0.002]) },
    { a: 2, b: 1, k: 3, c: garis([0.002, 0.002], [0, 0.004]) },
  ],
  zebra: [],
};

describe('cariRute pada jaringan kecil', () => {
  const g = bangunGraf(kecil);

  it('pejalan kaki memilih jalan kampung walau sedikit lebih jauh', () => {
    const r = cariRute(g, [0, 0], [0, 0.004], 'pejalan')!;
    expect(r).not.toBeNull();
    expect(r.persenTenang).toBe(100);
    expect(r.segmen.every((s) => s.status === 'aman')).toBe(true);
  });

  it('menyusun petunjuk arah dari mulai sampai tiba', () => {
    const r = cariRute(g, [0, 0], [0, 0.004], 'pejalan', 'Sekolah Contoh')!;
    expect(r.petunjuk[0]!.jenis).toBe('mulai');
    expect(r.petunjuk.at(-1)).toMatchObject({ jenis: 'tiba', teks: 'Tiba di Sekolah Contoh' });
    expect(r.petunjuk.some((p) => p.jenis === 'kanan' || p.jenis === 'kiri')).toBe(true);
  });

  it('jarak dihitung dalam meter', () => {
    const r = cariRute(g, [0, 0], [0, 0.004], 'pejalan')!;
    expect(r.jarak).toBeGreaterThan(600);
    expect(r.jarak).toBeLessThan(650);
  });

  it('titik di tengah ruas yang sama langsung terhubung', () => {
    const r = cariRute(g, [0.0005, 0.0005], [0.0015, 0.0015], 'pejalan')!;
    expect(r.jarak).toBeLessThan(200);
  });
});

describe('rute pada ubin jalan se-Jawa Barat', () => {
  const sekolah = dataSekolah.sekolah;
  const jalan = new JaringanJabar(muat);
  const pusat: [number, number] = [-6.7101, 106.8259];

  it('MILBoS ada di daftar dan bisa dicapai', async () => {
    const milbos = sekolah.find((s) => s.nama.startsWith('MILBoS'))!;
    expect(milbos.jenjang).toEqual(['smp', 'sma']);
    expect(milbos.caringin).toBe(true);
    expect(await jalan.rute(pusat, milbos.posisi as [number, number], 'pejalan')).not.toBeNull();
  });

  it('menemukan rute dari sekolah ke sekolah lain', async () => {
    const dari = sekolah.find((s) => s.nama.startsWith('SMP Negeri 1'))!;
    const ke = sekolah.find((s) => s.nama.startsWith('SMA Negeri 1'))!;
    const r = await jalan.rute(dari.posisi as [number, number], ke.posisi as [number, number], 'pejalan');
    expect(r).not.toBeNull();
    expect(r!.jarak).toBeGreaterThan(100);
    expect(r!.menit).toBeGreaterThan(0);
  });

  it('setiap sekolah di Kecamatan Caringin bisa dicapai pejalan kaki dari pusat kecamatan', async () => {
    const gagal: string[] = [];
    for (const s of sekolah.filter((x) => x.caringin && !x.belumDipetakan))
      if (!(await jalan.rute(pusat, s.posisi as [number, number], 'pejalan'))) gagal.push(s.nama);
    expect(gagal).toEqual([]);
  }, 120_000);

  it('rute jauh antarkota memakai jalan utama: Caringin ke Kota Bandung', async () => {
    const r = await jalan.rute(pusat, [-6.9147, 107.6098], 'sepeda', 'Alun-alun Bandung');
    expect(r).not.toBeNull();
    expect(r!.jarak).toBeGreaterThan(100_000);
    expect(r!.jarak).toBeLessThan(220_000);
    expect(r!.petunjuk.at(-1)!.teks).toContain('Alun-alun Bandung');
  }, 120_000);

  it('rute jauh ke ujung timur Jawa Barat: Caringin ke Kota Cirebon', async () => {
    const r = await jalan.rute(pusat, [-6.7063, 108.5571], 'sepeda', 'Cirebon');
    expect(r).not.toBeNull();
    expect(r!.jarak).toBeGreaterThan(200_000);
  }, 120_000);

  it('titik di luar Jawa Barat tidak punya ubin', async () => {
    expect(await jalan.tersedia([-7.8, 110.4])).toBe(false);
    expect(await jalan.tersedia(pusat)).toBe(true);
  });

  it('nama jalan terdekat terbaca dari ubin yang sudah dimuat', async () => {
    const u = await jalan.ambil('-135_2136');
    expect(u).not.toBeNull();
    const r = u!.ruas.find((x) => x.n && x.n !== 'Jalan Raya')!;
    expect(jalan.namaJalan([r.c[0]! / 1e5, r.c[1]! / 1e5])).toBe(r.n);
  });
});

describe('gabung ubin', () => {
  it('menyambungkan dua ubin lewat nomor simpang global yang sama', () => {
    // Dua ruas di ubin berbeda yang bertemu di simpang global 7.
    const kiri: BerkasUbin = { n: ['Jalan A'], r: [[5, 7, 3, 0, 0, 0, 0, 400]], z: [], l: [], s: [] };
    const kanan: BerkasUbin = { n: [], r: [[7, 9, 3, -1, 0, 400, 0, 400]], z: [], l: [], s: [] };
    const data = gabung([uraiUbin('a', kiri), uraiUbin('b', kanan)]);
    expect(data.simpul).toBe(3);
    const r = cariRute(bangunGraf(data), [0, 0.0001], [0, 0.0079], 'pejalan');
    expect(r).not.toBeNull();
    expect(r!.jarak).toBeGreaterThan(800);
  });
});
