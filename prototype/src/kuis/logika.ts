// SPDX-License-Identifier: GPL-3.0-or-later
// Logika Kuis Seru tanpa tampilan, supaya mudah diuji.

import type { Soal } from '../data/tipe';

export type Acak = () => number;

/** Generator acak dengan benih (mulberry32), supaya urutan bisa diulang saat pengujian. */
export function acakDenganBenih(benih: number): Acak {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function kocok<T>(daftar: readonly T[], acak: Acak): T[] {
  const hasil = [...daftar];
  for (let i = hasil.length - 1; i > 0; i--) {
    const j = Math.floor(acak() * (i + 1));
    [hasil[i], hasil[j]] = [hasil[j]!, hasil[i]!];
  }
  return hasil;
}

/** Soal yang pilihannya sudah dikocok; `benar` menunjuk posisi baru. */
export interface SoalPutaran extends Soal {
  asli: number[];
}

export function buatPutaran(bank: readonly Soal[], jumlah: number, acak: Acak = Math.random): SoalPutaran[] {
  return kocok(bank, acak)
    .slice(0, Math.min(jumlah, bank.length))
    .map((s) => {
      const urutan = kocok(
        s.pilihan.map((_, i) => i),
        acak,
      );
      return {
        ...s,
        pilihan: urutan.map((i) => s.pilihan[i]!),
        benar: urutan.indexOf(s.benar),
        asli: urutan,
      };
    });
}

export interface HasilKuis {
  benar: number;
  total: number;
  persen: number;
  predikat: string;
  pesan: string;
}

export function nilai(jawaban: readonly (number | null)[], soal: readonly SoalPutaran[]): HasilKuis {
  const benar = soal.reduce((n, s, i) => n + (jawaban[i] === s.benar ? 1 : 0), 0);
  const total = soal.length;
  const persen = total ? Math.round((benar / total) * 100) : 0;
  if (persen >= 90)
    return { benar, total, persen, predikat: 'Lampu hijau', pesan: 'Kamu siap jadi contoh tertib lalu lintas.' };
  if (persen >= 60)
    return {
      benar,
      total,
      persen,
      predikat: 'Lampu kuning',
      pesan: 'Sudah bagus. Baca lagi penjelasan soal yang salah.',
    };
  return { benar, total, persen, predikat: 'Lampu merah', pesan: 'Berhenti sebentar, buka Panduan, lalu coba lagi.' };
}
