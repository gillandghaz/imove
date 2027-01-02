// SPDX-License-Identifier: GPL-3.0-or-later
// Perhitungan navigasi realtime: menempelkan posisi GPS ke garis rute, menentukan petunjuk berikutnya,
// jarak ke belokan, sisa jarak, keluar jalur, dan tiba. Tanpa tampilan, supaya mudah diuji.

import type { LatLon } from '../data/tipe';
import { jarak, type HasilRute } from './rute';

export interface RuteNavigasi {
  garis: LatLon[];
  /** Jarak kumulatif setiap titik garis dari awal rute, dalam meter. */
  kumulatif: number[];
  /** Posisi setiap petunjuk di sepanjang rute, dalam meter dari awal. */
  posisiPetunjuk: number[];
  total: number;
}

export interface StatusNavigasi {
  /** Jarak yang sudah ditempuh di sepanjang rute. */
  ditempuh: number;
  /** Jarak tegak lurus dari posisi ke garis rute. */
  simpangan: number;
  /** Titik di rute yang paling dekat dengan posisi. */
  titikRute: LatLon;
  /** Indeks petunjuk berikutnya yang harus diikuti. */
  langkah: number;
  jarakKeLangkah: number;
  sisaJarak: number;
  keluarJalur: boolean;
  tiba: boolean;
}

/** Ambang yang dipakai aplikasi peta pada umumnya untuk pejalan kaki. */
export const BATAS_KELUAR_JALUR = 40;
export const BATAS_TIBA = 25;

/** Proyeksi datar lokal (meter) di sekitar sebuah titik, cukup teliti untuk jarak di bawah puluhan kilometer. */
function keMeter(asal: LatLon) {
  const kx = 111320 * Math.cos((asal[0] * Math.PI) / 180);
  const ky = 110540;
  return (p: LatLon): [number, number] => [(p[1] - asal[1]) * kx, (p[0] - asal[0]) * ky];
}

export function siapkanNavigasi(hasil: HasilRute): RuteNavigasi {
  const garis: LatLon[] = [];
  for (const sg of hasil.segmen)
    for (const p of sg.c) if (!garis.length || jarak(garis.at(-1)!, p) > 0.5) garis.push(p);
  const kumulatif = [0];
  for (let i = 1; i < garis.length; i++) kumulatif.push(kumulatif[i - 1]! + jarak(garis[i - 1]!, garis[i]!));
  const rute: RuteNavigasi = { garis, kumulatif, posisiPetunjuk: [], total: kumulatif.at(-1) ?? 0 };
  rute.posisiPetunjuk = hasil.petunjuk.map((p) => tempelKeRute(rute, p.posisi).ditempuh);
  return rute;
}

/** Titik terdekat di garis rute: jarak di sepanjang rute dan jarak tegak lurusnya. */
export function tempelKeRute(rute: RuteNavigasi, p: LatLon): { ditempuh: number; simpangan: number; titik: LatLon } {
  const m = keMeter(p);
  let terbaik = { ditempuh: 0, simpangan: Infinity, titik: rute.garis[0] ?? p };
  for (let i = 1; i < rute.garis.length; i++) {
    const a = rute.garis[i - 1]!;
    const z = rute.garis[i]!;
    const [ax, ay] = m(a);
    const [zx, zy] = m(z);
    const dx = zx - ax;
    const dy = zy - ay;
    const panjang2 = dx * dx + dy * dy;
    const t = panjang2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / panjang2)) : 0;
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d = Math.hypot(px, py);
    if (d < terbaik.simpangan) {
      terbaik = {
        ditempuh: rute.kumulatif[i - 1]! + t * Math.sqrt(panjang2),
        simpangan: d,
        titik: [a[0] + t * (z[0] - a[0]), a[1] + t * (z[1] - a[1])],
      };
    }
  }
  return terbaik;
}

export function statusNavigasi(rute: RuteNavigasi, p: LatLon, tujuan: LatLon): StatusNavigasi {
  const t = tempelKeRute(rute, p);
  // Petunjuk berikutnya: yang pertama masih di depan posisi sekarang (toleransi 8 m).
  let langkah = rute.posisiPetunjuk.findIndex((s) => s > t.ditempuh + 8);
  if (langkah < 0) langkah = rute.posisiPetunjuk.length - 1;
  const sisaJarak = Math.max(0, rute.total - t.ditempuh);
  return {
    ditempuh: t.ditempuh,
    simpangan: t.simpangan,
    titikRute: t.titik,
    langkah,
    jarakKeLangkah: Math.max(0, (rute.posisiPetunjuk[langkah] ?? rute.total) - t.ditempuh),
    sisaJarak,
    keluarJalur: t.simpangan > BATAS_KELUAR_JALUR,
    tiba: jarak(p, tujuan) < BATAS_TIBA || (sisaJarak < BATAS_TIBA && t.simpangan < BATAS_KELUAR_JALUR),
  };
}

/** Titik di sepanjang rute pada jarak tertentu dari awal, untuk simulasi perjalanan. */
export function titikPadaJarak(rute: RuteNavigasi, s: number): LatLon {
  const i = rute.kumulatif.findIndex((k) => k >= s);
  if (i <= 0) return rute.garis[Math.max(0, i)] ?? rute.garis.at(-1)!;
  const a = rute.garis[i - 1]!;
  const z = rute.garis[i]!;
  const bagian = rute.kumulatif[i]! - rute.kumulatif[i - 1]!;
  const f = bagian ? (s - rute.kumulatif[i - 1]!) / bagian : 0;
  return [a[0] + f * (z[0] - a[0]), a[1] + f * (z[1] - a[1])];
}

/** Arah gerak (derajat dari utara) antara dua posisi berurutan. */
export function arahGerak(a: LatLon, b: LatLon): number {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x =
    Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
