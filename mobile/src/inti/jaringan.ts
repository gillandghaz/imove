// SPDX-License-Identifier: GPL-3.0-or-later
// Pemilihan ubin untuk rute (aturannya sama dengan JaringanJabar di prototipe) dengan perhitungan rute di inti
// Rust. Rute dekat: semua jalan di ubin antara kedua titik. Rute jauh: jalan utama se-Jawa Barat ditambah semua
// jalan di sekitar titik berangkat dan tujuan.

import type { LatLon, Moda } from '@proto/data/tipe';
import type { HasilRute } from '@proto/peta/rute';
import { jarak } from '@proto/peta/rute';
import { UKURAN_UBIN, ubinDalamKotak, uraiUbin, type BerkasUbin, type RuasUbin } from '@proto/peta/ubin';
import type { IntiWasm } from './wasm';

/** Mengambil berkas dari folder peta/ sebagai byte. */
export type PemuatByte = (nama: string) => Promise<Uint8Array>;

export class JaringanCepat {
  private daftar: Promise<Set<string>> | null = null;
  private utama: Promise<void> | null = null;
  private memuat = new Map<string, Promise<void>>();

  constructor(
    private readonly inti: IntiWasm,
    private readonly muat: PemuatByte,
  ) {}

  private adaUbin(): Promise<Set<string>> {
    if (!this.daftar) {
      this.daftar = this.muat('ubin.json').then(
        (b) => new Set((JSON.parse(new TextDecoder().decode(b)) as { ubin: string[] }).ubin),
      );
      this.daftar.catch(() => (this.daftar = null));
    }
    return this.daftar;
  }

  async tersedia(p: LatLon): Promise<boolean> {
    return (await this.adaUbin()).has(`${Math.floor(p[0] / 0.05)}_${Math.floor(p[1] / 0.05)}`);
  }

  private pastikanUbin(kunci: string): Promise<void> {
    if (this.inti.adaUbin(kunci)) return Promise.resolve();
    let p = this.memuat.get(kunci);
    if (!p) {
      p = this.muat(`ubin/${kunci}.json`).then((b) => this.inti.muatUbin(kunci, b));
      p.catch(() => this.memuat.delete(kunci));
      this.memuat.set(kunci, p);
    }
    return p;
  }

  private pastikanUtama(): Promise<void> {
    if (!this.utama) {
      this.utama = this.muat('utama.json').then((b) => this.inti.muatUtama(b));
      this.utama.catch(() => (this.utama = null));
    }
    return this.utama;
  }

  /** Ubin yang dipakai untuk rute ini, dan apakah memakai jalan utama (rute jauh). */
  async pilihUbin(dari: LatLon, ke: LatLon, radiusJauh: number): Promise<{ kunci: string[]; jauh: boolean }> {
    const ada = await this.adaUbin();
    const m = 0.015;
    const dekat = ubinDalamKotak(
      Math.min(dari[0], ke[0]) - m,
      Math.min(dari[1], ke[1]) - m,
      Math.max(dari[0], ke[0]) + m,
      Math.max(dari[1], ke[1]) + m,
    ).filter((k) => ada.has(k));
    const jauh = dekat.length > 12;
    const kunci = jauh
      ? [
          ...new Set([
            ...ubinDalamKotak(dari[0] - radiusJauh, dari[1] - radiusJauh, dari[0] + radiusJauh, dari[1] + radiusJauh),
            ...ubinDalamKotak(ke[0] - radiusJauh, ke[1] - radiusJauh, ke[0] + radiusJauh, ke[1] + radiusJauh),
          ]),
        ].filter((k) => ada.has(k))
      : dekat;
    return { kunci: kunci.sort(), jauh };
  }

  rute(dari: LatLon, ke: LatLon, moda: Moda, namaTujuan = 'tujuan'): Promise<HasilRute | null> {
    return this.ruteRadius(dari, ke, moda, namaTujuan, [0.02, 0.05]);
  }

  private async ruteRadius(
    dari: LatLon,
    ke: LatLon,
    moda: Moda,
    namaTujuan: string,
    daftarRadius: number[],
  ): Promise<HasilRute | null> {
    for (const radius of daftarRadius) {
      const { kunci, jauh } = await this.pilihUbin(dari, ke, radius);
      if (!kunci.length) return null;
      await Promise.all([...kunci.map((k) => this.pastikanUbin(k)), ...(jauh ? [this.pastikanUtama()] : [])]);
      const h = this.inti.rute(kunci, jauh, dari, ke, moda, namaTujuan);
      if (h) return h;
      if (jarak(dari, ke) < 8000) return null;
    }
    return null;
  }

  /**
   * Rute antara dua titik mana saja di Jawa Barat. Sama dengan `rute` (hasilnya identik bila `rute` berhasil, jadi
   * uji paritas tetap berlaku), tetapi bila titik jauh dari jalan (sawah, hutan, ubin tanpa jalan) titik itu
   * dipindah dulu ke titik jalan terdekat yang boleh dilewati; garis titik-titik di peta menyambungkannya.
   */
  async ruteLentur(dari: LatLon, ke: LatLon, moda: Moda, namaTujuan = 'tujuan'): Promise<HasilRute | null> {
    const h = await this.rute(dari, ke, moda, namaTujuan);
    if (h) return h;
    const h1 = await this.ruteLebar(dari, ke, moda, namaTujuan);
    if (h1) return h1;
    for (const hanyaUtama of [false, true]) {
      const [a, b] = await Promise.all([
        this.titikJalan(dari, moda, hanyaUtama),
        this.titikJalan(ke, moda, hanyaUtama),
      ]);
      if (!a || !b) continue;
      if (jarak(a, dari) < 5 && jarak(b, ke) < 5) continue;
      const h2 = (await this.rute(a, b, moda, namaTujuan)) ?? (await this.ruteLebar(a, b, moda, namaTujuan));
      if (h2) return h2;
    }
    return null;
  }

  private async ruteUbin(
    kunci: string[],
    jauh: boolean,
    dari: LatLon,
    ke: LatLon,
    moda: Moda,
    namaTujuan: string,
  ): Promise<HasilRute | null> {
    if (!kunci.length) return null;
    await Promise.all([...kunci.map((k) => this.pastikanUbin(k)), ...(jauh ? [this.pastikanUtama()] : [])]);
    return this.inti.rute(kunci.sort(), jauh, dari, ke, moda, namaTujuan);
  }

  /**
   * Pencarian lebih luas untuk rute yang tidak ditemukan `rute`: jalan keluar dari tujuan sering melingkar di luar
   * kotak antara kedua titik (lembah, perkebunan), atau jalan kecil sekitarnya baru tersambung ke jalan utama lebih
   * dari ±5 km dari titiknya.
   */
  private async ruteLebar(dari: LatLon, ke: LatLon, moda: Moda, namaTujuan: string): Promise<HasilRute | null> {
    const ada = await this.adaUbin();
    for (const m of [0.06, 0.12]) {
      const kunci = ubinDalamKotak(
        Math.min(dari[0], ke[0]) - m,
        Math.min(dari[1], ke[1]) - m,
        Math.max(dari[0], ke[0]) + m,
        Math.max(dari[1], ke[1]) + m,
      ).filter((k) => ada.has(k));
      if (kunci.length > 60) break;
      const h = await this.ruteUbin(kunci, false, dari, ke, moda, namaTujuan);
      if (h) return h;
    }
    for (const r of [0.05, 0.1, 0.16]) {
      const kunci = [
        ...new Set([
          ...ubinDalamKotak(dari[0] - r, dari[1] - r, dari[0] + r, dari[1] + r),
          ...ubinDalamKotak(ke[0] - r, ke[1] - r, ke[0] + r, ke[1] + r),
        ]),
      ].filter((k) => ada.has(k));
      const h = await this.ruteUbin(kunci, true, dari, ke, moda, namaTujuan);
      if (h) return h;
    }
    return null;
  }

  private ruasUbin = new Map<string, Promise<RuasUbin[]>>();
  private ambilRuas(kunci: string): Promise<RuasUbin[]> {
    let p = this.ruasUbin.get(kunci);
    if (!p) {
      p = this.muat(`ubin/${kunci}.json`).then(
        (b) => uraiUbin(kunci, JSON.parse(new TextDecoder().decode(b)) as BerkasUbin).ruas,
      );
      p.catch(() => this.ruasUbin.delete(kunci));
      this.ruasUbin.set(kunci, p);
      // Cukup beberapa ubin terakhir; byte aslinya sudah disimpan pemuat.
      if (this.ruasUbin.size > 24) this.ruasUbin.delete(this.ruasUbin.keys().next().value!);
    }
    return p;
  }

  /**
   * Titik jalan terdekat (sampai ±4 ubin, ±20 km) yang boleh dilewati moda ini: bukan jalan tol, dan bukan tangga
   * untuk sepeda. Jalan besar (Jalan Raya, jalan sedang) didahulukan bila tidak lebih dari 300 m lebih jauh, supaya titik tidak
   * menempel ke potongan jalan kecil yang terputus.
   */
  async titikJalan(p: LatLon, moda: Moda, hanyaUtama = false): Promise<LatLon | null> {
    const ada = await this.adaUbin();
    const bi = Math.floor(p[0] / UKURAN_UBIN);
    const bj = Math.floor(p[1] / UKURAN_UBIN);
    const kx = Math.cos((p[0] * Math.PI) / 180);
    const m = (y: number, x: number) => Math.hypot(y / 1e5 - p[0], (x / 1e5 - p[1]) * kx) * 111_320;
    let terbaik: { d: number; p: LatLon } | null = null;
    let terbaikUtama: { d: number; p: LatLon } | null = null;
    let cincinTemu = -1;
    for (let r = 0; r <= 4; r++) {
      if (cincinTemu >= 0 && r > cincinTemu + 1) break;
      const kunci: string[] = [];
      for (let di = -r; di <= r; di++)
        for (let dj = -r; dj <= r; dj++)
          if (Math.max(Math.abs(di), Math.abs(dj)) === r && ada.has(`${bi + di}_${bj + dj}`))
            kunci.push(`${bi + di}_${bj + dj}`);
      for (const ruas of await Promise.all(kunci.map((k) => this.ambilRuas(k))))
        for (const s of ruas) {
          const kelas = s.f & 7;
          if (kelas === 1 || (moda === 'sepeda' && s.f & 16)) continue;
          const utama = (s.f & 32) !== 0 || kelas === 0 || kelas === 2;
          if (hanyaUtama && !utama) continue;
          for (let i = 0; i + 1 < s.c.length; i += 2) {
            const d = m(s.c[i]!, s.c[i + 1]!);
            if (!terbaik || d < terbaik.d) terbaik = { d, p: [s.c[i]! / 1e5, s.c[i + 1]! / 1e5] };
            if (utama && (!terbaikUtama || d < terbaikUtama.d))
              terbaikUtama = { d, p: [s.c[i]! / 1e5, s.c[i + 1]! / 1e5] };
          }
        }
      if (terbaik && cincinTemu < 0) cincinTemu = r;
    }
    if (terbaikUtama && terbaik && terbaikUtama.d <= terbaik.d + 300) return terbaikUtama.p;
    return terbaik?.p ?? null;
  }
}
