// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import dataTempat from '@data/peta/tempat.json';
import dataSekolah from '@data/peta/sekolah.json';
import { bangunIndeks, cariTempat, token, type Tempat } from '../../src/peta/cari';

describe('token', () => {
  it('memperluas singkatan dan angka Romawi', () => {
    expect(token('Jl. Veteran III')).toEqual(['jalan', 'veteran', '3']);
    expect(token('SDN Caringin 01')).toEqual(['sd', 'negeri', 'caringin', '01']);
    expect(token('Gg. Sawah')).toEqual(['gang', 'sawah']);
  });
});

describe('cariTempat', () => {
  const kecil = bangunIndeks([
    { nama: 'Jalan Veteran II', jenis: 'jalan', posisi: [0, 0], desa: 'Citapen' },
    { nama: 'Jalan Veteran III', jenis: 'jalan', posisi: [0, 0], desa: 'Citapen' },
    { nama: 'Gang Sawah', jenis: 'jalan', posisi: [0, 0] },
    { nama: 'Tangkil', jenis: 'desa', posisi: [0, 0] },
    { nama: 'SMP Negeri 1 Caringin', jenis: 'sekolah', posisi: [0, 0] },
  ]);

  it('mengenali "jalan 2" sebagai Jalan Veteran II', () => {
    expect(cariTempat(kecil, 'jalan 2')[0]!.nama).toBe('Jalan Veteran II');
  });

  it('cocok dengan singkatan dan huruf kecil', () => {
    expect(cariTempat(kecil, 'jl veteran 3')[0]!.nama).toBe('Jalan Veteran III');
    expect(cariTempat(kecil, 'smpn 1')[0]!.nama).toBe('SMP Negeri 1 Caringin');
  });

  it('toleran terhadap salah ketik kecil', () => {
    expect(cariTempat(kecil, 'tangkel')[0]!.nama).toBe('Tangkil');
  });

  it('mencari juga lewat nama desa', () => {
    expect(cariTempat(kecil, 'citapen').map((t) => t.nama)).toContain('Jalan Veteran II');
  });

  it('kosong bila tidak ada yang cocok', () => {
    expect(cariTempat(kecil, 'zzzz')).toEqual([]);
  });
});

describe('cariTempat pada data Caringin', () => {
  const tempat: Tempat[] = [
    ...dataTempat.tempat.map((t) => ({
      nama: t.n,
      jenis: t.j as Tempat['jenis'],
      posisi: [t.p[0]! / 1e5, t.p[1]! / 1e5] as [number, number],
      desa: (t as { d?: string }).d,
    })),
    ...dataSekolah.sekolah.map((s) => ({
      nama: s.nama,
      jenis: 'sekolah' as const,
      posisi: s.posisi as [number, number],
      sekolahId: s.id,
    })),
  ];
  const indeks = bangunIndeks(tempat);

  it('menemukan desa Tangkil dan MILBoS', () => {
    expect(cariTempat(indeks, 'tangkil').some((t) => t.jenis === 'desa' && t.nama === 'Tangkil')).toBe(true);
    expect(cariTempat(indeks, 'milbos')[0]!.jenis).toBe('sekolah');
  });

  it('menemukan jalan raya', () => {
    expect(cariTempat(indeks, 'jalan raya sukabumi')[0]!.nama).toMatch(/Jalan Raya Sukabumi/);
  });
});

describe('alamat lengkap', () => {
  it('menemukan desa, kecamatan, kabupaten, dan kode pos di Caringin', async () => {
    const { default: dataWilayah } = await import('@data/peta/wilayah.json');
    const { bangunPencariAlamat, cariWilayah, susunAlamat } = await import('../../src/peta/alamat');
    const p = bangunPencariAlamat(dataWilayah as never);
    const a = cariWilayah(p, [-6.7442, 106.8667]);
    expect(a.kecamatan).toBe('Kec. Caringin');
    expect(a.kabupaten).toBe('Kab. Bogor');
    expect(a.desa).toMatch(/^(Desa|Kelurahan) /);
    expect(a.kodePos).toMatch(/^\d{5}$/);
    expect(susunAlamat(a).lengkap).toContain('Jawa Barat');
  });
});

describe('tempat usaha dan tempat tersimpan', () => {
  const indeks = bangunIndeks([
    { nama: 'Indomaret Caringin', jenis: 'belanja', posisi: [0, 0], kata: 'toko belanja minimarket' },
    { nama: 'Warung Sate Pak Kumis', jenis: 'makan', posisi: [0, 0], kata: 'tempat makan warung' },
    { nama: 'Rumah Makan Sederhana', jenis: 'makan', posisi: [0, 0], alamat: 'Jalan Raya Sukabumi No. 12' },
    { nama: 'Rumah', jenis: 'simpanan', posisi: [0, 0], alamat: 'Perum Griya Blok C No. 5' },
  ]);

  it('menemukan minimarket lewat jenisnya', () => {
    expect(cariTempat(indeks, 'minimarket')[0]!.nama).toBe('Indomaret Caringin');
  });

  it('mencari lewat alamat, termasuk blok dan nomor', () => {
    expect(cariTempat(indeks, 'blok c').map((t) => t.nama)).toContain('Rumah');
    expect(cariTempat(indeks, 'raya sukabumi 12')[0]!.nama).toBe('Rumah Makan Sederhana');
  });

  it('tempat tersimpan didahulukan', () => {
    expect(cariTempat(indeks, 'rumah')[0]!.jenis).toBe('simpanan');
  });

  it('data tempat berisi minimarket dan restoran di sekitar Caringin', async () => {
    const { default: d } = await import('@data/peta/poi.json');
    const nama = (d.poi as unknown[][]).map((e) => String(e[0]));
    expect(nama.filter((n) => /indomaret/i.test(n)).length).toBeGreaterThan(10);
    expect(nama.filter((n) => /alfamart/i.test(n)).length).toBeGreaterThan(10);
    expect(d.poi.length).toBeGreaterThan(3000);
  });
});
