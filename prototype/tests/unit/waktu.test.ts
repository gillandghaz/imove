// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { bagianHari, durasiLisan, formatDurasi, formatJarak, sapaan } from '../../src/lib/waktu';

describe('sapaan', () => {
  it.each([
    [5, 'pagi'],
    [10, 'pagi'],
    [11, 'siang'],
    [14, 'siang'],
    [15, 'sore'],
    [17, 'sore'],
    [18, 'malam'],
    [2, 'malam'],
  ])('jam %i adalah %s', (jam, bagian) => {
    expect(bagianHari(jam)).toBe(bagian);
  });

  it('menyusun kalimat sapaan', () => {
    expect(sapaan(7)).toBe('Selamat pagi');
  });
});

describe('format', () => {
  it('durasi video', () => {
    expect(formatDurasi(106)).toBe('1:46');
    expect(formatDurasi(59)).toBe('0:59');
    expect(formatDurasi(3725)).toBe('1:02:05');
  });

  it('durasi untuk pembaca layar', () => {
    expect(durasiLisan(106)).toBe('1 menit 46 detik');
    expect(durasiLisan(120)).toBe('2 menit');
  });

  it('jarak', () => {
    expect(formatJarak(580)).toBe('580 m');
    expect(formatJarak(2434)).toBe('2,4 km');
  });
});
