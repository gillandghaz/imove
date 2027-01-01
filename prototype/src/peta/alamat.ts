// SPDX-License-Identifier: GPL-3.0-or-later
// Alamat lengkap tanpa internet: jalan terdekat + desa/kelurahan, kecamatan, kabupaten/kota, provinsi, kode pos,
// dari batas wilayah OpenStreetMap (uji titik di dalam poligon).

import type { LatLon } from '../data/tipe';

export interface DataWilayah {
  provinsi: string;
  wilayah: { n: string; l: number; j: string; kp?: string; c: number[][] }[];
}

interface Wilayah {
  nama: string;
  level: number;
  jenis: string;
  kodePos?: string;
  cincin: Float64Array[];
  kotak: [number, number, number, number];
}

export interface Alamat {
  jalan?: string;
  desa?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  kodePos?: string;
}

export interface Pencari {
  wilayah: Wilayah[];
  provinsi: string;
}

export function bangunPencariAlamat(data: DataWilayah): Pencari {
  const wilayah = data.wilayah.map((w) => {
    const cincin = w.c.map((c) => Float64Array.from(c, (v) => v / 1e5));
    let s = Infinity;
    let b = Infinity;
    let u = -Infinity;
    let t = -Infinity;
    for (const r of cincin)
      for (let i = 0; i < r.length; i += 2) {
        s = Math.min(s, r[i]!);
        u = Math.max(u, r[i]!);
        b = Math.min(b, r[i + 1]!);
        t = Math.max(t, r[i + 1]!);
      }
    return {
      nama: w.n,
      level: w.l,
      jenis: w.j,
      kodePos: w.kp,
      cincin,
      kotak: [s, b, u, t] as [number, number, number, number],
    };
  });
  // Level kecil lebih dulu tidak penting; yang penting desa dicek sebelum kecamatan untuk kode pos.
  wilayah.sort((a, b) => b.level - a.level);
  return { wilayah, provinsi: data.provinsi };
}

function dalamCincin(r: Float64Array, lat: number, lon: number): boolean {
  let dalam = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const yi = r[i]!;
    const xi = r[i + 1]!;
    const yj = r[j]!;
    const xj = r[j + 1]!;
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}

/** Desa, kecamatan, dan kabupaten tempat titik ini berada. */
export function cariWilayah(p: Pencari, [lat, lon]: LatLon): Alamat {
  const hasil: Alamat = {};
  for (const w of p.wilayah) {
    const [s, b, u, t] = w.kotak;
    if (lat < s || lat > u || lon < b || lon > t) continue;
    if (!w.cincin.some((r) => dalamCincin(r, lat, lon))) continue;
    if (w.level === 7 && !hasil.desa) {
      hasil.desa = `${w.jenis} ${w.nama}`;
      if (w.kodePos) hasil.kodePos = w.kodePos;
    } else if (w.level === 6 && !hasil.kecamatan) hasil.kecamatan = `Kec. ${w.nama}`;
    else if (w.level === 5 && !hasil.kabupaten) hasil.kabupaten = `${w.jenis === 'Kota' ? 'Kota' : 'Kab.'} ${w.nama}`;
  }
  if (hasil.desa || hasil.kecamatan || hasil.kabupaten) hasil.provinsi = p.provinsi;
  return hasil;
}

/** Baris pertama (jalan atau desa) dan baris kedua (wilayah lengkap dengan kode pos). */
export function susunAlamat(a: Alamat): { utama: string; lengkap: string } {
  const wilayah = [a.desa, a.kecamatan, a.kabupaten, a.provinsi].filter(Boolean).join(', ');
  const lengkap = [wilayah, a.kodePos].filter(Boolean).join(' ');
  return { utama: a.jalan ?? a.desa ?? 'Titik tanpa nama jalan', lengkap };
}
