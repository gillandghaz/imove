// SPDX-License-Identifier: GPL-3.0-or-later
// Pemeriksaan pembaruan, alurnya sama dengan Clichat:
//   - setiap kali aplikasi dibuka, periksa rilis terbaru di GitHub (sekali); tidak ada yang diunduh sebelum pengguna
//     menekan Perbarui. Bila gagal (misalnya offline) tetap diam dan dicoba lagi saat aplikasi dibuka berikutnya.
//   - di Lainnya ada baris "Periksa pembaruan" yang selalu menampilkan hasilnya, termasuk sudah terbaru dan gagal.
// Perbarui: di Android membuka berkas APK rilis (dipasang oleh sistem), di iPhone membuka halaman rilis, di browser
// memuat ulang halaman (versi web selalu yang terbaru).

import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export const VERSI = __VERSI__;
const API = 'https://api.github.com/repos/gillandghaz/imove/releases/latest';

export type StatusPembaruan = 'diam' | 'memeriksa' | 'terbaru' | 'tersedia' | 'membuka' | 'gagal';

export interface Rilis {
  versi: string;
  catatan: string[];
  apk?: string;
  halaman: string;
}

/** Bandingkan versi semver sederhana: positif bila a lebih baru dari b. */
export function bandingVersi(a: string, b: string): number {
  const x = a
    .replace(/^v/, '')
    .split(/[.-]/)
    .map((n) => Number.parseInt(n, 10) || 0);
  const y = b
    .replace(/^v/, '')
    .split(/[.-]/)
    .map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Ambil poin catatan rilis (baris yang diawali tanda -, * atau •), paling banyak 5. */
export function poinCatatan(teks: string): string[] {
  return teks
    .split('\n')
    .map((b) => b.trim())
    .filter((b) => /^[-*•]\s+/.test(b))
    .map((b) => b.replace(/^[-*•]\s+/, '').replace(/\*\*/g, ''))
    .slice(0, 5);
}

export class Pembaruan {
  status: StatusPembaruan = 'diam';
  rilis: Rilis | null = null;
  galat = '';
  private pendengar = new Set<() => void>();

  dengar(f: () => void) {
    this.pendengar.add(f);
  }
  private kabari() {
    for (const f of this.pendengar) f();
  }

  /** Hasil true bila ada versi baru. Otomatis: kegagalan tidak ditampilkan. */
  async cek(otomatis: boolean): Promise<boolean> {
    if (this.status === 'memeriksa') return false;
    this.status = 'memeriksa';
    this.kabari();
    try {
      const jawab = await fetch(API, { headers: { accept: 'application/vnd.github+json' } });
      if (!jawab.ok) throw new Error(jawab.status === 404 ? 'Belum ada rilis' : `GitHub menjawab ${jawab.status}`);
      const r = (await jawab.json()) as {
        tag_name: string;
        body?: string;
        html_url: string;
        assets?: { name: string; browser_download_url: string }[];
      };
      const versi = r.tag_name.replace(/^v/, '');
      this.rilis = {
        versi,
        catatan: poinCatatan(r.body ?? ''),
        apk: r.assets?.find((a) => a.name.endsWith('.apk'))?.browser_download_url,
        halaman: r.html_url,
      };
      this.status = bandingVersi(versi, VERSI) > 0 ? 'tersedia' : 'terbaru';
    } catch (e) {
      this.galat = e instanceof Error ? e.message : String(e);
      this.status = otomatis ? 'diam' : 'gagal';
    }
    this.kabari();
    return this.status === 'tersedia';
  }

  async perbarui(): Promise<void> {
    if (this.status !== 'tersedia' || !this.rilis) return;
    const platform = Capacitor.getPlatform();
    if (platform === 'web') {
      location.reload();
      return;
    }
    this.status = 'membuka';
    this.kabari();
    const url = platform === 'android' && this.rilis.apk ? this.rilis.apk : this.rilis.halaman;
    await Browser.open({ url });
  }

  nanti() {
    if (this.status === 'tersedia') this.kabari();
  }
}

export const pembaruan = new Pembaruan();
