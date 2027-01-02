// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { bangunGraf, cariRute, type DataJaringan } from '../../src/peta/rute';
import { siapkanNavigasi, statusNavigasi, titikPadaJarak } from '../../src/peta/navigasi';

const e5 = (n: number) => Math.round(n * 1e5);
const garis = (...p: [number, number][]) => p.flatMap(([a, b]) => [e5(a), e5(b)]);

// Jalan berbentuk L: ke timur 444 m, lalu ke utara 444 m.
const data: DataJaringan = {
  kelas: ['raya', 'tol', 'sedang', 'kecil', 'setapak'],
  simpul: 3,
  ruas: [
    { a: 0, b: 1, k: 3, c: garis([0, 0], [0, 0.004]) },
    { a: 1, b: 2, k: 3, c: garis([0, 0.004], [0.004, 0.004]) },
  ],
  zebra: [],
};

describe('navigasi', () => {
  const g = bangunGraf(data);
  const hasil = cariRute(g, [0, 0], [0.004, 0.004], 'pejalan', 'Sekolah')!;
  const rute = siapkanNavigasi(hasil);

  it('panjang rute sama dengan jarak hasil pencarian', () => {
    expect(Math.abs(rute.total - hasil.jarak)).toBeLessThan(2);
  });

  it('di awal, petunjuk berikutnya adalah belokan dan jaraknya sekitar 444 m', () => {
    const s = statusNavigasi(rute, [0, 0.0001], [0.004, 0.004]);
    expect(hasil.petunjuk[s.langkah]!.jenis).toMatch(/kiri|kanan/);
    expect(s.jarakKeLangkah).toBeGreaterThan(420);
    expect(s.jarakKeLangkah).toBeLessThan(450);
    expect(s.keluarJalur).toBe(false);
  });

  it('setelah belokan, petunjuk berikutnya adalah tiba', () => {
    const s = statusNavigasi(rute, [0.001, 0.004], [0.004, 0.004]);
    expect(hasil.petunjuk[s.langkah]!.jenis).toBe('tiba');
    expect(s.sisaJarak).toBeGreaterThan(300);
  });

  it('mendeteksi keluar jalur bila lebih dari 40 m dari rute', () => {
    expect(statusNavigasi(rute, [0.001, 0.0015], [0.004, 0.004]).keluarJalur).toBe(true);
  });

  it('mendeteksi tiba di dekat tujuan', () => {
    expect(statusNavigasi(rute, [0.0039, 0.004], [0.004, 0.004]).tiba).toBe(true);
  });

  it('simulasi menghasilkan titik di sepanjang rute', () => {
    const p = titikPadaJarak(rute, 444 + 100);
    expect(p[1]).toBeCloseTo(0.004, 4);
    expect(p[0]).toBeGreaterThan(0.0008);
  });
});
