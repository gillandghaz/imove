// SPDX-License-Identifier: GPL-3.0-or-later
// Penyimpanan lokal bertipe. Semua data hanya disimpan di perangkat ini.

export type UkuranTeks = 'normal' | 'besar' | 'sangat-besar';
export type Tema = 'sistem' | 'terang' | 'gelap';

export interface KontakKeluarga {
  nama: string;
  nomor: string;
}

/** Tempat yang disimpan pengguna, misalnya rumah dengan blok dan nomornya. Hanya ada di perangkat ini. */
export interface TempatKu {
  id: string;
  nama: string;
  catatan: string;
  posisi: [number, number];
}

export interface Keadaan {
  versi: 1;
  nama: string;
  peran: 'siswa' | 'orang-tua' | null;
  sudahSambutan: boolean;
  ukuranTeks: UkuranTeks;
  tema: Tema;
  kurangiGerak: boolean;
  videoDitonton: string[];
  babDibaca: string[];
  kuisTerbaik: number;
  kuisDimainkan: number;
  kontak: KontakKeluarga[];
  /** Id sekolah yang dipilih di Peta Aman. */
  sekolahKu: string | null;
  /** Jenjang yang ditampilkan di daftar sekolah. */
  jenjangPeta: ('smp' | 'sma' | 'sd')[];
  /** Tempat tersimpan di Peta Aman. */
  tempatKu: TempatKu[];
}

export const AWAL: Keadaan = {
  versi: 1,
  nama: '',
  peran: null,
  sudahSambutan: false,
  ukuranTeks: 'normal',
  tema: 'sistem',
  kurangiGerak: false,
  videoDitonton: [],
  babDibaca: [],
  kuisTerbaik: 0,
  kuisDimainkan: 0,
  kontak: [],
  sekolahKu: null,
  jenjangPeta: ['smp', 'sma'],
  tempatKu: [],
};

const KUNCI = 'imove:keadaan';
type Pendengar = (k: Keadaan) => void;

export class Simpanan {
  private keadaan: Keadaan;
  private pendengar = new Set<Pendengar>();

  constructor(private readonly gudang: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.keadaan = this.muat();
  }

  private muat(): Keadaan {
    try {
      const teks = this.gudang?.getItem(KUNCI);
      if (!teks) return structuredClone(AWAL);
      const data = JSON.parse(teks) as Partial<Keadaan>;
      return { ...structuredClone(AWAL), ...data, versi: 1 };
    } catch {
      return structuredClone(AWAL);
    }
  }

  get(): Readonly<Keadaan> {
    return this.keadaan;
  }

  ubah(perubahan: Partial<Keadaan> | ((k: Keadaan) => Partial<Keadaan>)): void {
    const tambahan = typeof perubahan === 'function' ? perubahan(this.keadaan) : perubahan;
    this.keadaan = { ...this.keadaan, ...tambahan };
    try {
      this.gudang?.setItem(KUNCI, JSON.stringify(this.keadaan));
    } catch {
      // Penyimpanan penuh atau dimatikan: aplikasi tetap jalan tanpa menyimpan.
    }
    for (const p of this.pendengar) p(this.keadaan);
  }

  dengar(p: Pendengar): () => void {
    this.pendengar.add(p);
    return () => this.pendengar.delete(p);
  }

  /** Tambah id ke daftar tanpa duplikat. */
  tandai(kunci: 'videoDitonton' | 'babDibaca', id: string): void {
    if (this.keadaan[kunci].includes(id)) return;
    this.ubah({ [kunci]: [...this.keadaan[kunci], id] });
  }

  hapusSemua(): void {
    this.ubah(structuredClone(AWAL));
  }
}

function gudangBrowser(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export const simpanan = new Simpanan(gudangBrowser());
