// SPDX-License-Identifier: GPL-3.0-or-later

export type BagianHari = 'pagi' | 'siang' | 'sore' | 'malam';

/** Bagian hari menurut kebiasaan sapaan bahasa Indonesia. */
export function bagianHari(jam: number): BagianHari {
  if (jam >= 4 && jam < 11) return 'pagi';
  if (jam >= 11 && jam < 15) return 'siang';
  if (jam >= 15 && jam < 18) return 'sore';
  return 'malam';
}

export function sapaan(jam: number): string {
  const b = bagianHari(jam);
  return `Selamat ${b}`;
}

/** 106 detik menjadi "1:46". */
export function formatDurasi(detik: number): string {
  const d = Math.max(0, Math.round(detik));
  const jam = Math.floor(d / 3600);
  const menit = Math.floor((d % 3600) / 60);
  const sisa = String(d % 60).padStart(2, '0');
  return jam > 0 ? `${jam}:${String(menit).padStart(2, '0')}:${sisa}` : `${menit}:${sisa}`;
}

/** Durasi untuk pembaca layar: "1 menit 46 detik". */
export function durasiLisan(detik: number): string {
  const menit = Math.floor(detik / 60);
  const sisa = detik % 60;
  const bagian: string[] = [];
  if (menit) bagian.push(`${menit} menit`);
  if (sisa) bagian.push(`${sisa} detik`);
  return bagian.join(' ') || '0 detik';
}

/** Nomor hari sejak epoch (zona waktu lokal), untuk memilih tips harian. */
export function nomorHari(tanggal: Date): number {
  const lokal = Date.UTC(tanggal.getFullYear(), tanggal.getMonth(), tanggal.getDate());
  return Math.floor(lokal / 86_400_000);
}

export function formatJarak(meter: number): string {
  if (meter < 1000) return `${Math.round(meter / 10) * 10} m`;
  return `${(meter / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km`;
}
