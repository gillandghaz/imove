// SPDX-License-Identifier: GPL-3.0-or-later
// Apakah sebuah titik ada di Provinsi Jawa Barat? Memakai batas kabupaten/kota se-Jawa Barat (berkas yang sama
// dengan alamat di peta, jadi tidak menambah unduhan). Titik sampai ±450 m di luar batas masih dihitung masuk,
// supaya GPS yang kurang akurat di perbatasan (Depok, Bekasi, Bogor) tidak ditolak.

import type { LatLon } from '@proto/data/tipe';
import { bangunPencariAlamat, cariWilayah, type DataWilayah, type Pencari } from '@proto/peta/alamat';

let pencari: Promise<Pencari | null> | null = null;
function muat(): Promise<Pencari | null> {
  pencari ??= import('@data/peta/jabar.json')
    .then((m) => {
      const batas = (m.default as unknown as { batas?: DataWilayah['wilayah'] }).batas ?? [];
      const kabupaten = batas.filter((w) => w.l === 5);
      return kabupaten.length ? bangunPencariAlamat({ provinsi: 'Jawa Barat', wilayah: kabupaten }) : null;
    })
    .catch(() => null);
  return pencari;
}

const GESER = 0.004;

/** True bila di Jawa Barat, false bila di luar, null bila batas wilayah tidak bisa dimuat (anggap boleh). */
export async function diJawaBarat(p: LatLon): Promise<boolean | null> {
  const c = await muat();
  if (!c) return null;
  for (const [dy, dx] of [
    [0, 0],
    [GESER, 0],
    [-GESER, 0],
    [0, GESER],
    [0, -GESER],
    [GESER, GESER],
    [GESER, -GESER],
    [-GESER, GESER],
    [-GESER, -GESER],
  ] as const)
    if (cariWilayah(c, [p[0] + dy, p[1] + dx]).kabupaten) return true;
  return false;
}
