// SPDX-License-Identifier: GPL-3.0-or-later
// Pemilihan ubin untuk rute (aturannya sama dengan JaringanJabar di prototipe) dengan perhitungan rute di inti
// Rust. Rute dekat: semua jalan di ubin antara kedua titik. Rute jauh: jalan utama se-Jawa Barat ditambah semua
// jalan di sekitar titik berangkat dan tujuan.

import type { LatLon, Moda } from '@proto/data/tipe';
import type { HasilRute } from '@proto/peta/rute';
import { jarak } from '@proto/peta/rute';
import { ubinDalamKotak } from '@proto/peta/ubin';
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

  async rute(dari: LatLon, ke: LatLon, moda: Moda, namaTujuan = 'tujuan'): Promise<HasilRute | null> {
    for (const radius of [0.02, 0.05]) {
      const { kunci, jauh } = await this.pilihUbin(dari, ke, radius);
      if (!kunci.length) return null;
      await Promise.all([...kunci.map((k) => this.pastikanUbin(k)), ...(jauh ? [this.pastikanUtama()] : [])]);
      const h = this.inti.rute(kunci, jauh, dari, ke, moda, namaTujuan);
      if (h) return h;
      if (jarak(dari, ke) < 8000) return null;
    }
    return null;
  }
}
