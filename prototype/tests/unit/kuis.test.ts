// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { bankSoal } from '../../src/data';
import { acakDenganBenih, buatPutaran, kocok, nilai } from '../../src/kuis/logika';

describe('kocok', () => {
  it('tidak menghilangkan atau menggandakan isi', () => {
    const asal = [1, 2, 3, 4, 5, 6];
    const hasil = kocok(asal, acakDenganBenih(7));
    expect([...hasil].sort()).toEqual(asal);
    expect(asal).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('bisa diulang dengan benih yang sama', () => {
    expect(kocok([1, 2, 3, 4, 5], acakDenganBenih(3))).toEqual(kocok([1, 2, 3, 4, 5], acakDenganBenih(3)));
  });
});

describe('buatPutaran', () => {
  it('mengambil jumlah soal yang diminta tanpa duplikat', () => {
    const putaran = buatPutaran(bankSoal, 10, acakDenganBenih(1));
    expect(putaran).toHaveLength(10);
    expect(new Set(putaran.map((s) => s.id)).size).toBe(10);
  });

  it('jawaban benar tetap menunjuk pilihan yang sama setelah dikocok', () => {
    const putaran = buatPutaran(bankSoal, bankSoal.length, acakDenganBenih(42));
    for (const s of putaran) {
      const asli = bankSoal.find((b) => b.id === s.id)!;
      expect(s.pilihan[s.benar]).toBe(asli.pilihan[asli.benar]);
    }
  });
});

describe('nilai', () => {
  const soal = buatPutaran(bankSoal, 10, acakDenganBenih(5));

  it('semua benar mendapat lampu hijau', () => {
    const h = nilai(
      soal.map((s) => s.benar),
      soal,
    );
    expect(h).toMatchObject({ benar: 10, total: 10, persen: 100, predikat: 'Lampu hijau' });
  });

  it('jawaban kosong dihitung salah', () => {
    const h = nilai(
      soal.map(() => null),
      soal,
    );
    expect(h.benar).toBe(0);
    expect(h.predikat).toBe('Lampu merah');
  });
});
