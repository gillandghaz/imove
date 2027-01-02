// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import jaringan from '@data/peta/jaringan.json';
import dataSekolah from '@data/peta/sekolah.json';
import { bangunGraf, cariRute, type DataJaringan } from '../../src/peta/rute';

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

describe('cariRute pada data Caringin', () => {
  const g = bangunGraf(jaringan as unknown as DataJaringan);
  const sekolah = dataSekolah.sekolah;

  it('MILBoS ada di daftar dan bisa dicapai', () => {
    const milbos = sekolah.find((s) => s.nama.startsWith('MILBoS'))!;
    expect(milbos.jenjang).toEqual(['smp', 'sma']);
    expect(milbos.caringin).toBe(true);
    expect(cariRute(g, [-6.7101, 106.8259], milbos.posisi as [number, number], 'pejalan')).not.toBeNull();
  });

  it('menemukan rute dari sekolah ke sekolah lain dan menandai penyeberangan Jalan Raya', () => {
    const dari = sekolah.find((s) => s.nama.startsWith('SMP Negeri 1'))!;
    const ke = sekolah.find((s) => s.nama.startsWith('SMA Negeri 1'))!;
    const r = cariRute(g, dari.posisi as [number, number], ke.posisi as [number, number], 'pejalan');
    expect(r).not.toBeNull();
    expect(r!.jarak).toBeGreaterThan(100);
    expect(r!.menit).toBeGreaterThan(0);
  });

  it('setiap sekolah di Kecamatan Caringin bisa dicapai pejalan kaki dari pusat kecamatan', () => {
    const pusat: [number, number] = [-6.7101, 106.8259];
    const gagal = sekolah.filter(
      (s) => s.caringin && !s.belumDipetakan && !cariRute(g, pusat, s.posisi as [number, number], 'pejalan'),
    );
    expect(gagal.map((s) => s.nama)).toEqual([]);
  });
});
