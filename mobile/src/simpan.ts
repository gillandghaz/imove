// SPDX-License-Identifier: GPL-3.0-or-later
// Penyimpanan lokal. Semua data hanya ada di perangkat ini dan tidak pernah dikirim.

import type { LatLon } from '@proto/data/tipe';
import type { SekolahRingkas } from './peta/sekolah-jabar';

export interface KontakKeluarga {
  nama: string;
  nomor: string;
}
export interface TempatKu {
  id: string;
  nama: string;
  catatan: string;
  posisi: LatLon;
}
export interface Riwayat {
  nama: string;
  jenis: string;
  posisi: LatLon;
  desa?: string;
}
export interface Keadaan {
  versi: 1;
  nama: string;
  /** Foto profil kecil (JPEG data URL, 256 piksel), hanya di perangkat ini. */
  foto: string | null;
  tema: 'sistem' | 'terang' | 'gelap';
  skala: number;
  suaraNav: boolean;
  kontak: KontakKeluarga[];
  tempatKu: TempatKu[];
  riwayatCari: Riwayat[];
  sekolahKu: string | null;
  /** Sekolah yang dipilih di profil (bisa diganti di Pengaturan); hanya sekolah ini yang disorot di peta. */
  sekolahPilihan: SekolahRingkas | null;
  /** Alamat rumah untuk tombol "Pulang ke rumah". */
  rumah: { nama: string; posisi: LatLon } | null;
  /** Jenis peta: peta jalan atau satelit dengan jalan dan nama tempat di atasnya. */
  jenisPeta: 'jalan' | 'satelit';
}

const AWAL: Keadaan = {
  versi: 1,
  nama: '',
  foto: null,
  tema: 'sistem',
  skala: 1,
  suaraNav: true,
  kontak: [],
  tempatKu: [],
  riwayatCari: [],
  sekolahKu: null,
  sekolahPilihan: null,
  rumah: null,
  jenisPeta: 'jalan',
};
const KUNCI = 'imove-mobile:keadaan';

class Simpanan {
  private k: Keadaan;
  private pendengar = new Set<(k: Keadaan) => void>();
  constructor() {
    try {
      this.k = {
        ...structuredClone(AWAL),
        ...(JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as Partial<Keadaan>),
        versi: 1,
      };
    } catch {
      this.k = structuredClone(AWAL);
    }
  }
  get(): Readonly<Keadaan> {
    return this.k;
  }
  ubah(p: Partial<Keadaan> | ((k: Keadaan) => Partial<Keadaan>)) {
    this.k = { ...this.k, ...(typeof p === 'function' ? p(this.k) : p) };
    try {
      localStorage.setItem(KUNCI, JSON.stringify(this.k));
    } catch {
      /* penyimpanan penuh: tetap jalan */
    }
    for (const f of this.pendengar) f(this.k);
  }
  dengar(f: (k: Keadaan) => void): () => void {
    this.pendengar.add(f);
    return () => this.pendengar.delete(f);
  }
}

export const simpanan = new Simpanan();
