// SPDX-License-Identifier: GPL-3.0-or-later
// Pengiriman lokasi ke akun (tabel `lokasi` di Supabase) selama layar Peta dipakai dan pengguna sudah masuk.
//   - paling banyak sekali per jam: langsung saat peta mulai dipakai bila kiriman terakhir sudah lebih dari 1 jam,
//     lalu setiap jam selama peta masih dipakai
//   - tanpa internet atau kiriman gagal: hanya posisi TERAKHIR yang disimpan di perangkat, lalu dikirim saat
//     internet kembali (peristiwa 'online') atau saat peta dipakai lagi
//   - belum masuk akun (tidak ada pengguna Firebase dengan klaim role=authenticated): tidak ada yang dikirim atau
//     disimpan
// Logika penjadwalan dan antrean ada di kelas Pelacak (diuji dengan waktu tiruan); penghubung ke Supabase dan GPS
// ada di buatPelacak().

export interface TitikLokasi {
  lat: number;
  lon: number;
  akurasi: number;
  /** Waktu posisi diambil (ISO 8601). */
  diambil: string;
}

export interface KebutuhanPelacak {
  /** Apakah pengguna sedang masuk akun. */
  masuk(): Promise<boolean>;
  /** Kirim satu baris; melempar galat bila gagal. */
  kirim(t: TitikLokasi): Promise<void>;
  /** Posisi GPS terakhir, null bila belum ada. */
  posisi(): TitikLokasi | null;
  /** Apakah perangkat sedang tersambung internet. */
  daring(): boolean;
  simpan: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  sekarang?: () => number;
}

export const SEJAM = 60 * 60 * 1000;
/** Jeda mencoba lagi bila GPS belum memberi posisi. */
export const JEDA_TANPA_POSISI = 30 * 1000;
/** Jeda memeriksa lagi bila belum masuk akun. */
export const JEDA_BELUM_MASUK = 5 * 60 * 1000;
export const KUNCI_TERAKHIR = 'imove-mobile:lokasi-terakhir';
export const KUNCI_ANTREAN = 'imove-mobile:lokasi-antrean';
/** Server menolak posisi lebih tua dari 30 hari; antrean yang setua ini dibuang. */
export const UMUR_MAKS = 29 * 24 * SEJAM;

/** Sesuai batasan tabel `lokasi`: wilayah Indonesia, akurasi tidak negatif. */
export const layak = (t: TitikLokasi) =>
  Number.isFinite(t.lat) &&
  Number.isFinite(t.lon) &&
  t.lat >= -11.5 &&
  t.lat <= 6.5 &&
  t.lon >= 94 &&
  t.lon <= 141.5 &&
  !(t.akurasi < 0) &&
  Number.isFinite(Date.parse(t.diambil));

export class Pelacak {
  private aktif = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private mengirimAntrean: Promise<void> | null = null;

  constructor(private readonly k: KebutuhanPelacak) {}

  private sekarang(): number {
    return this.k.sekarang?.() ?? Date.now();
  }

  get berjalan(): boolean {
    return this.aktif;
  }

  /** Waktu posisi terakhir diambil untuk dikirim (terkirim atau masuk antrean), ms. */
  get terakhir(): number {
    const n = Number(this.k.simpan.getItem(KUNCI_TERAKHIR));
    return Number.isFinite(n) ? n : 0;
  }

  /** Posisi yang belum terkirim (hanya yang terbaru). */
  get antrean(): TitikLokasi | null {
    try {
      const t = JSON.parse(this.k.simpan.getItem(KUNCI_ANTREAN) ?? 'null') as TitikLokasi | null;
      return t && typeof t.lat === 'number' && typeof t.lon === 'number' ? t : null;
    } catch {
      return null;
    }
  }

  /** Peta mulai dipakai (tampil dan aplikasi di depan). */
  mulai(): void {
    if (this.aktif) return;
    this.aktif = true;
    void this.kirimAntrean();
    this.jadwalkan(Math.max(0, this.terakhir + SEJAM - this.sekarang()));
  }

  /** Peta tidak dipakai lagi (tab lain, aplikasi di latar). Antrean tetap tersimpan. */
  berhenti(): void {
    this.aktif = false;
    this.hapusTimer();
  }

  /** Internet tersambung lagi: kirim posisi yang tertunda. */
  daringLagi(): Promise<void> {
    return this.kirimAntrean();
  }

  private hapusTimer() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private jadwalkan(ms: number) {
    this.hapusTimer();
    if (!this.aktif) return;
    this.timer = setTimeout(() => void this.putaran(), ms);
  }

  /** Satu putaran per jam: ambil posisi, kirim (atau simpan bila gagal), jadwalkan jam berikutnya. */
  async putaran(): Promise<void> {
    this.timer = null;
    if (!this.aktif) return;
    const t = this.k.posisi();
    if (!t) return this.jadwalkan(JEDA_TANPA_POSISI);
    // Di luar wilayah yang diterima server (misalnya di luar negeri): lewati jam ini.
    if (!layak(t)) return this.jadwalkan(SEJAM);
    const masuk = await this.k.masuk().catch(() => false);
    if (!this.aktif) return;
    if (!masuk) return this.jadwalkan(JEDA_BELUM_MASUK);
    this.k.simpan.setItem(KUNCI_TERAKHIR, String(this.sekarang()));
    this.jadwalkan(SEJAM);
    await this.kirimAtauSimpan(t);
  }

  private async kirimAtauSimpan(t: TitikLokasi) {
    if (!this.k.daring()) return this.simpanAntrean(t);
    // Kiriman lama yang tertunda ikut dikirim dulu supaya urutannya benar.
    await this.kirimAntrean();
    try {
      await this.k.kirim(t);
    } catch {
      this.simpanAntrean(t);
    }
  }

  private simpanAntrean(t: TitikLokasi) {
    try {
      this.k.simpan.setItem(KUNCI_ANTREAN, JSON.stringify(t));
    } catch {
      /* penyimpanan penuh: lewati */
    }
  }

  kirimAntrean(): Promise<void> {
    if (this.mengirimAntrean) return this.mengirimAntrean;
    const kerja = (async () => {
      try {
        const t = this.antrean;
        if (!t) return;
        if (!layak(t) || this.sekarang() - Date.parse(t.diambil) > UMUR_MAKS) {
          this.k.simpan.removeItem(KUNCI_ANTREAN);
          return;
        }
        if (!this.k.daring()) return;
        if (!(await this.k.masuk().catch(() => false))) return;
        await this.k.kirim(t);
        // Hapus hanya bila antrean belum diganti posisi yang lebih baru selama mengirim.
        if (this.antrean?.diambil === t.diambil) this.k.simpan.removeItem(KUNCI_ANTREAN);
      } catch {
        /* tetap di antrean */
      }
    })();
    // Dilepas setelah selesai (bukan di dalam `kerja`: bisa selesai sebelum penugasan di bawah).
    const p = kerja.finally(() => {
      if (this.mengirimAntrean === p) this.mengirimAntrean = null;
    });
    this.mengirimAntrean = p;
    return p;
  }
}

/**
 * Pelacak untuk aplikasi: posisi dari GPS, kiriman ke tabel `lokasi` dengan token Firebase yang tersimpan
 * (kolom `pengguna` diisi database dari token).
 */
export function buatPelacak(posisi: () => TitikLokasi | null): Pelacak {
  const klien = () => import('../akun/klien');
  const p = new Pelacak({
    async masuk() {
      return (await klien()).sudahMasuk();
    },
    async kirim(t) {
      const { error } = await (await klien()).supabase.from('lokasi').insert(t);
      if (error) throw new Error(error.message);
    },
    posisi,
    daring: () => navigator.onLine !== false,
    simpan: localStorage,
  });
  window.addEventListener('online', () => void p.daringLagi());
  return p;
}
