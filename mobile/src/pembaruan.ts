// SPDX-License-Identifier: GPL-3.0-or-later
// Pemeriksaan pembaruan, alurnya sama dengan Clichat:
//   - setiap kali aplikasi dibuka, periksa rilis terbaru di GitHub (sekali); tidak ada yang diunduh sebelum pengguna
//     menekan Perbarui. Bila gagal (misalnya offline) tetap diam dan dicoba lagi saat aplikasi dibuka berikutnya.
//   - di Lainnya ada baris "Periksa pembaruan" yang selalu menampilkan hasilnya, termasuk sudah terbaru dan gagal.
// Perbarui:
//   - Android: plugin lokal `Pembaruan` (android/.../PembaruanPlugin.java) mengunduh APK rilis di dalam aplikasi,
//     memeriksa ukuran dan SHA-256 dari SHA256SUMS.txt rilis yang sama, lalu memasangnya lewat PackageInstaller.
//     Sekali saja pengguna perlu mengizinkan iMove memasang aplikasi ('izin'); setelah kembali dari Pengaturan
//     pembaruan dilanjutkan sendiri. "Unduh lewat browser" tetap tersedia bila gagal.
//   - iPhone: membuka halaman rilis. Browser: memuat ulang halaman (versi web selalu yang terbaru).

import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const VERSI = __VERSI__;
const API = 'https://api.github.com/repos/gillandghaz/imove/releases/latest';
const NAMA_SIDIK = 'SHA256SUMS.txt';
/** Versi yang sedang menunggu izin pasang; Android bisa menutup iMove saat izin itu diberikan. */
const KUNCI_LANJUT = 'imove.pembaruan.lanjut';

export type StatusPembaruan =
  'diam' | 'memeriksa' | 'terbaru' | 'tersedia' | 'membuka' | 'mengunduh' | 'memasang' | 'izin' | 'gagal';

export interface Rilis {
  versi: string;
  catatan: string[];
  /** Alamat unduhan APK (Android). */
  apk?: string;
  apkNama?: string;
  apkUkuran?: number;
  /** Alamat SHA256SUMS.txt rilis yang sama. */
  sidik?: string;
  halaman: string;
}

export interface AsetRilis {
  name: string;
  browser_download_url: string;
  size?: number;
}

/** Plugin Android lokal (PembaruanPlugin.java). */
export interface PluginPembaruan {
  bolehPasang(): Promise<{ boleh: boolean }>;
  bukaIzinPasang(): Promise<void>;
  unduhDanPasang(opsi: { url: string; sha256: string; ukuran: number }): Promise<{ hasil: string }>;
  addListener(nama: 'kemajuan', f: (data: { diterima: number; total: number }) => void): Promise<PluginListenerHandle>;
  addListener(nama: 'tahap', f: (data: { tahap: string }) => void): Promise<PluginListenerHandle>;
}

/** Semua yang menyentuh platform, supaya logika bisa diuji tanpa ponsel. */
export interface Alat {
  platform: () => string;
  ambil: typeof fetch;
  /** Ambil berkas teks rilis; di ponsel lewat HTTP bawaan (unduhan rilis GitHub tidak memberi CORS). */
  ambilTeks: (url: string) => Promise<string>;
  plugin: () => PluginPembaruan;
  bukaBrowser: (url: string) => Promise<void>;
  muatUlang: () => void;
  dengarResume: (f: () => void) => void;
  simpanan: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

let pluginAsli: PluginPembaruan | null = null;
const ALAT_ASLI: Alat = {
  platform: () => Capacitor.getPlatform(),
  ambil: (...a) => fetch(...a),
  ambilTeks: async (url) => {
    if (Capacitor.isNativePlatform()) {
      const j = await CapacitorHttp.get({ url, responseType: 'text' });
      if (j.status >= 400) throw new Error(`GitHub menjawab ${j.status}`);
      return String(j.data);
    }
    const j = await fetch(url);
    if (!j.ok) throw new Error(`GitHub menjawab ${j.status}`);
    return j.text();
  },
  plugin: () => (pluginAsli ??= registerPlugin<PluginPembaruan>('Pembaruan')),
  bukaBrowser: async (url) => {
    await Browser.open({ url });
  },
  muatUlang: () => location.reload(),
  dengarResume: (f) => void App.addListener('resume', f).catch(() => undefined),
  simpanan: () => {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  },
};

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

/** APK yang dipasang: utamakan `iMove-<versi>.apk`, lalu `iMove.apk`, lalu APK apa pun. */
export function pilihApk(aset: AsetRilis[], versi: string): AsetRilis | undefined {
  const apk = aset.filter((a) => a.name.endsWith('.apk'));
  return apk.find((a) => a.name === `iMove-${versi}.apk`) ?? apk.find((a) => a.name === 'iMove.apk') ?? apk[0];
}

/** Cari SHA-256 sebuah berkas di keluaran `sha256sum` (`<heks>  <nama>` atau `<heks> *<nama>`). */
export function bacaSidik(teks: string, nama: string): string | null {
  for (const baris of teks.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64}) [ *](.+)$/.exec(baris.trim());
    if (m && m[2]!.trim() === nama) return m[1]!.toLowerCase();
  }
  return null;
}

/** "42% · 12,3 dari 45,6 MB" untuk kemajuan unduhan. */
export function teksKemajuan(persen: number | null, diterima: number, total: number): string {
  const mb = (b: number) => (b / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (total > 0) return `${persen ?? 0}% · ${mb(diterima)} dari ${mb(total)} MB`;
  return diterima > 0 ? `${mb(diterima)} MB` : 'Menyiapkan unduhan…';
}

function pesanGalat(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' && e.message) return e.message;
  return String(e);
}

const SIBUK: readonly StatusPembaruan[] = ['mengunduh', 'memasang', 'izin'];

export class Pembaruan {
  status: StatusPembaruan = 'diam';
  rilis: Rilis | null = null;
  galat = '';
  /** true bila 'gagal' terjadi saat mengunduh/memasang (bukan saat memeriksa). */
  gagalPasang = false;
  /** Kemajuan unduhan 0–100; null bila ukurannya belum diketahui. */
  persen: number | null = null;
  diterima = 0;
  total = 0;
  private pendengar = new Set<() => void>();
  private dengarResumeTerpasang = false;

  constructor(private readonly alat: Alat = ALAT_ASLI) {}

  /** Daftarkan pendengar perubahan; hasilnya fungsi untuk berhenti mendengar. */
  dengar(f: () => void): () => void {
    this.pendengar.add(f);
    return () => this.pendengar.delete(f);
  }
  private kabari() {
    for (const f of this.pendengar) f();
  }
  private atur(s: StatusPembaruan) {
    this.status = s;
    this.kabari();
  }

  /** Hasil true bila ada versi baru. Otomatis: kegagalan tidak ditampilkan. */
  async cek(otomatis: boolean): Promise<boolean> {
    if (this.status === 'memeriksa') return false;
    // Jangan ganggu unduhan/pemasangan yang berjalan, atau pesan gagal yang sedang dibaca.
    if (SIBUK.includes(this.status) || (this.status === 'gagal' && this.gagalPasang && otomatis)) return false;
    this.gagalPasang = false;
    this.atur('memeriksa');
    try {
      const jawab = await this.alat.ambil(API, { headers: { accept: 'application/vnd.github+json' } });
      if (!jawab.ok) throw new Error(jawab.status === 404 ? 'Belum ada rilis' : `GitHub menjawab ${jawab.status}`);
      const r = (await jawab.json()) as { tag_name: string; body?: string; html_url: string; assets?: AsetRilis[] };
      const versi = r.tag_name.replace(/^v/, '');
      const apk = pilihApk(r.assets ?? [], versi);
      this.rilis = {
        versi,
        catatan: poinCatatan(r.body ?? ''),
        apk: apk?.browser_download_url,
        apkNama: apk?.name,
        apkUkuran: apk?.size,
        sidik: r.assets?.find((a) => a.name === NAMA_SIDIK)?.browser_download_url,
        halaman: r.html_url,
      };
      this.status = bandingVersi(versi, VERSI) > 0 ? 'tersedia' : 'terbaru';
    } catch (e) {
      this.galat = pesanGalat(e);
      this.status = otomatis ? 'diam' : 'gagal';
    }
    const ada = this.status === 'tersedia';
    this.kabari();
    if (ada) void this.lanjutkanSetelahIzin();
    return ada;
  }

  /** iMove ditutup Android saat izin pasang diberikan: lanjutkan pembaruan yang tadi menunggu izin. */
  private async lanjutkanSetelahIzin() {
    const s = this.alat.simpanan();
    if (!s || !this.rilis || s.getItem(KUNCI_LANJUT) !== this.rilis.versi) return;
    s.removeItem(KUNCI_LANJUT);
    if (this.alat.platform() !== 'android') return;
    try {
      if ((await this.alat.plugin().bolehPasang()).boleh) await this.perbarui();
    } catch {
      // tetap tawarkan Perbarui seperti biasa
    }
  }

  async perbarui(): Promise<void> {
    const r = this.rilis;
    if (!r) return;
    if (this.status !== 'tersedia' && this.status !== 'izin' && !(this.status === 'gagal' && this.gagalPasang)) return;
    const platform = this.alat.platform();
    if (platform === 'web') {
      this.alat.muatUlang();
      return;
    }
    if (platform !== 'android' || !r.apk || !r.apkNama) return this.unduhBrowser();

    const p = this.alat.plugin();
    this.galat = '';
    this.gagalPasang = false;
    this.persen = null;
    this.diterima = 0;
    this.total = r.apkUkuran ?? 0;
    this.atur('mengunduh');
    const pegangan: PluginListenerHandle[] = [];
    try {
      if (!(await p.bolehPasang()).boleh) return this.perluIzin();
      this.alat.simpanan()?.removeItem(KUNCI_LANJUT);
      if (!r.sidik) throw new Error(`Rilis ${r.versi} tidak punya ${NAMA_SIDIK}`);
      const sha256 = bacaSidik(await this.alat.ambilTeks(r.sidik), r.apkNama);
      if (!sha256) throw new Error(`Sidik ${r.apkNama} tidak ada di ${NAMA_SIDIK}`);
      pegangan.push(
        await p.addListener('kemajuan', ({ diterima, total }) => {
          const persen = total > 0 ? Math.min(100, Math.floor((diterima * 100) / total)) : null;
          const berubah = persen !== this.persen || (persen === null && diterima - this.diterima >= 262144);
          this.diterima = diterima;
          this.total = total;
          this.persen = persen;
          if (berubah && this.status === 'mengunduh') this.kabari();
        }),
        await p.addListener('tahap', () => {
          this.persen = 100;
          if (this.status !== 'memasang') this.atur('memasang');
        }),
      );
      await p.unduhDanPasang({ url: r.apk, sha256, ukuran: r.apkUkuran ?? 0 });
      // Berhasil. Biasanya Android sudah menutup iMove untuk menggantinya sebelum sampai sini.
      this.persen = 100;
      this.atur('memasang');
    } catch (e) {
      const kode = (e as { code?: unknown } | null)?.code;
      if (kode === 'DIBATALKAN') this.atur('tersedia');
      else if (kode === 'IZIN') this.perluIzin();
      else {
        this.galat = pesanGalat(e);
        this.gagalPasang = true;
        this.atur('gagal');
      }
    } finally {
      for (const h of pegangan) void h.remove().catch(() => undefined);
    }
  }

  private perluIzin() {
    if (this.rilis) this.alat.simpanan()?.setItem(KUNCI_LANJUT, this.rilis.versi);
    if (!this.dengarResumeTerpasang) {
      this.dengarResumeTerpasang = true;
      this.alat.dengarResume(() => void this.kembaliDariPengaturan());
    }
    this.atur('izin');
  }

  /** Dipanggil saat aplikasi kembali ke depan: bila izin sudah diberikan, lanjutkan pembaruan. */
  async kembaliDariPengaturan(): Promise<void> {
    if (this.status !== 'izin') return;
    try {
      if (!(await this.alat.plugin().bolehPasang()).boleh) return;
    } catch {
      return;
    }
    await this.perbarui();
  }

  /** Tombol "Buka pengaturan": halaman izin pasang aplikasi untuk iMove. */
  async bukaIzin(): Promise<void> {
    try {
      await this.alat.plugin().bukaIzinPasang();
    } catch (e) {
      this.galat = pesanGalat(e);
      this.gagalPasang = true;
      this.atur('gagal');
    }
  }

  /** Cara lama: buka berkas APK (Android) atau halaman rilis di browser. */
  async unduhBrowser(): Promise<void> {
    const r = this.rilis;
    if (!r) return;
    this.alat.simpanan()?.removeItem(KUNCI_LANJUT);
    this.atur('membuka');
    const url = this.alat.platform() === 'android' && r.apk ? r.apk : r.halaman;
    await this.alat.bukaBrowser(url);
  }

  nanti() {
    if (this.status === 'izin' || (this.status === 'gagal' && this.gagalPasang)) {
      this.alat.simpanan()?.removeItem(KUNCI_LANJUT);
      this.gagalPasang = false;
      this.atur('tersedia');
    } else if (this.status === 'tersedia') this.kabari();
  }
}

export const pembaruan = new Pembaruan();
