// SPDX-License-Identifier: GPL-3.0-or-later
// Jaringan jalan se-Jawa Barat dalam ubin 0,05° yang dimuat hanya bila dibutuhkan.
//   Rute dekat (ubin di antara kedua titik sedikit): graf dari semua jalan di ubin-ubin itu.
//   Rute jauh: jalan utama se-Jawa Barat (utama.json) ditambah semua jalan di sekitar titik berangkat dan tujuan.
// Simpang memakai nomor global yang sama di semua berkas, sehingga ubin dan jalan utama tersambung otomatis.

import type { LatLon, Moda } from '../data/tipe';
import { bangunGraf, cariRute, jarak, type DataJaringan, type Graf, type HasilRute } from './rute';

export const UKURAN_UBIN = 0.05;
const KELAS: DataJaringan['kelas'] = ['raya', 'tol', 'sedang', 'kecil', 'setapak'];

/** Berkas mentah: [a, b, bendera, nama, lintang0, bujur0, Δ...]. */
export interface BerkasUbin {
  n: string[];
  r: number[][];
  z: number[];
  l: number[];
  s: number[][];
  /** Perairan kecil: poligon berupa cincin luar lalu cincin dalam, koordinat delta. */
  a?: number[][][];
}
export interface BerkasUtama {
  n: string[];
  r: number[][];
}

export interface RuasUbin {
  a: number;
  b: number;
  /** Kelas (bit 0–2), satu arah (8), tangga (16), jalan utama (32). */
  f: number;
  n?: string;
  /** Koordinat mutlak ×1e5, berpasangan lintang-bujur. */
  c: number[];
}
export interface Ubin {
  kunci: string;
  ruas: RuasUbin[];
  zebra: number[][];
  lampu: number[][];
  sungai: number[][];
  air: number[][][];
}
export interface Daratan {
  /** Cincin pulau, koordinat mutlak ×1e5. */
  darat: number[][];
  /** Perairan besar: cincin luar lalu cincin dalam. */
  air: number[][][];
}

const mutlak = (d: number[], dari: number): number[] => {
  const c: number[] = [];
  let la = 0;
  let lo = 0;
  for (let i = dari; i < d.length; i += 2) {
    la = i === dari ? d[i]! : la + d[i]!;
    lo = i === dari ? d[i + 1]! : lo + d[i + 1]!;
    c.push(la, lo);
  }
  return c;
};
const pasangan = (c: number[]): number[][] => {
  const h: number[][] = [];
  for (let i = 0; i < c.length; i += 2) h.push([c[i]!, c[i + 1]!]);
  return h;
};

export function uraiRuas(r: number[], nama: string[]): RuasUbin {
  const ni = r[3]!;
  return { a: r[0]!, b: r[1]!, f: r[2]!, ...(ni >= 0 ? { n: nama[ni] } : {}), c: mutlak(r, 4) };
}

export function uraiUbin(kunci: string, b: BerkasUbin): Ubin {
  return {
    kunci,
    ruas: b.r.map((r) => uraiRuas(r, b.n)),
    zebra: pasangan(mutlak(b.z, 0)),
    lampu: pasangan(mutlak(b.l, 0)),
    sungai: b.s.map((s) => mutlak(s, 0)),
    air: (b.a ?? []).map((p) => p.map((r) => mutlak(r, 0))),
  };
}

export const kunciUbin = (p: LatLon) => `${Math.floor(p[0] / UKURAN_UBIN)}_${Math.floor(p[1] / UKURAN_UBIN)}`;

/** Semua kunci ubin yang bersinggungan dengan kotak [selatan, barat, utara, timur]. */
export function ubinDalamKotak(s: number, b: number, u: number, t: number): string[] {
  const k: string[] = [];
  for (let i = Math.floor(s / UKURAN_UBIN); i <= Math.floor(u / UKURAN_UBIN); i++)
    for (let j = Math.floor(b / UKURAN_UBIN); j <= Math.floor(t / UKURAN_UBIN); j++) k.push(`${i}_${j}`);
  return k;
}

/** Gabungkan ruas dari beberapa sumber menjadi satu data jaringan dengan nomor simpul lokal. */
export function gabung(ubin: Ubin[], utama: RuasUbin[] = []): DataJaringan {
  const lokal = new Map<number, number>();
  const nomor = (g: number) => {
    let n = lokal.get(g);
    if (n === undefined) {
      n = lokal.size;
      lokal.set(g, n);
    }
    return n;
  };
  const ruas: DataJaringan['ruas'] = [];
  const tambah = (r: RuasUbin, jauh: boolean) =>
    ruas.push({
      a: nomor(r.a),
      b: nomor(r.b),
      k: r.f & 7,
      c: r.c,
      ...(r.n ? { n: r.n } : {}),
      ...(r.f & 8 ? { o: 1 as const } : {}),
      ...(r.f & 16 ? { t: 1 as const } : {}),
      ...(jauh ? { x: 1 as const } : {}),
    });
  for (const u of ubin) for (const r of u.ruas) tambah(r, false);
  for (const r of utama) tambah(r, true);
  return { kelas: KELAS, simpul: lokal.size, ruas, zebra: ubin.flatMap((u) => u.zebra) };
}

export type Pemuat = (nama: string) => Promise<unknown>;

export class JaringanJabar {
  private daftar: Promise<Set<string>> | null = null;
  private cache = new Map<string, Promise<Ubin | null>>();
  private siap = new Map<string, Ubin | null>();
  private utama: Promise<RuasUbin[]> | null = null;
  private grafTerakhir: { kunci: string; graf: Graf } | null = null;
  private ikh: Promise<{ k: number; c: number[] }[]> | null = null;
  private dar: Promise<Daratan> | null = null;
  private pul: Promise<number[][][]> | null = null;

  constructor(private readonly muat: Pemuat) {}

  /** Daftar ubin yang ada; janjinya disimpan supaya permintaan bersamaan hanya mengambil sekali. */
  private adaUbin(): Promise<Set<string>> {
    if (!this.daftar) {
      this.daftar = this.muat('ubin.json').then((d) => new Set((d as { ubin: string[] }).ubin));
      this.daftar.catch(() => (this.daftar = null));
    }
    return this.daftar;
  }

  /** Jalan utama yang sangat disederhanakan untuk peta ringkas saat jauh: kelas dan koordinat mutlak. */
  ikhtisar(): Promise<{ k: number; c: number[] }[]> {
    if (!this.ikh)
      this.ikh = this.muat('ikhtisar.json').then((d) =>
        (d as { r: number[][] }).r.map((r) => ({ k: r[0]!, c: mutlak(r, 1) })),
      );
    return this.ikh;
  }

  /** Bentuk pulau dan perairan besar untuk peta ringkas. */
  daratan(): Promise<Daratan> {
    if (!this.dar)
      this.dar = this.muat('daratan.json').then((d) => {
        const b = d as { darat: number[][]; air: number[][][] };
        return { darat: b.darat.map((r) => mutlak(r, 0)), air: b.air.map((p) => p.map((r) => mutlak(r, 0))) };
      });
    return this.dar;
  }

  /** Pulau-pulau di luar Jawa (sangat disederhanakan): poligon berupa cincin luar lalu cincin dalam. */
  pulau(): Promise<number[][][]> {
    if (!this.pul)
      this.pul = this.muat('pulau.json').then((d) =>
        (d as { p: number[][][] }).p.map((p) => p.map((r) => mutlak(r, 0))),
      );
    return this.pul;
  }

  /** Ubin yang sudah selesai dimuat (untuk penggambaran dan nama jalan tanpa menunggu). */
  ubinSiap(kunci: string): Ubin | null | undefined {
    return this.siap.get(kunci);
  }

  async ambil(kunci: string): Promise<Ubin | null> {
    let p = this.cache.get(kunci);
    if (!p) {
      p = this.adaUbin().then(async (ada) => {
        const u = ada.has(kunci) ? uraiUbin(kunci, (await this.muat(`ubin/${kunci}.json`)) as BerkasUbin) : null;
        this.siap.set(kunci, u);
        return u;
      });
      p.catch(() => this.cache.delete(kunci));
      this.cache.set(kunci, p);
    }
    return p;
  }

  async tersedia(p: LatLon): Promise<boolean> {
    return (await this.adaUbin()).has(kunciUbin(p));
  }

  private ambilUtama(): Promise<RuasUbin[]> {
    if (!this.utama)
      this.utama = this.muat('utama.json').then((d) => {
        const b = d as BerkasUtama;
        return b.r.map((r) => uraiRuas(r, b.n));
      });
    return this.utama;
  }

  /** Graf untuk rute dari `dari` ke `ke`; graf terakhir dipakai ulang bila ubinnya sama. */
  async graf(dari: LatLon, ke: LatLon, radiusJauh = 0.02): Promise<Graf | null> {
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
    if (!kunci.length) return null;
    const id = `${jauh ? 'j' : 'd'}|${kunci.sort().join(',')}`;
    if (this.grafTerakhir?.kunci === id) return this.grafTerakhir.graf;
    const ubin = (await Promise.all(kunci.map((k) => this.ambil(k)))).filter((u): u is Ubin => !!u);
    const graf = bangunGraf(gabung(ubin, jauh ? await this.ambilUtama() : []));
    this.grafTerakhir = { kunci: id, graf };
    return graf;
  }

  async rute(dari: LatLon, ke: LatLon, moda: Moda, namaTujuan?: string): Promise<HasilRute | null> {
    for (const radius of [0.02, 0.05]) {
      const g = await this.graf(dari, ke, radius);
      if (!g) return null;
      const h = cariRute(g, dari, ke, moda, namaTujuan);
      if (h) return h;
      // Rute dekat tidak ditemukan: coba sekali lagi dengan radius lebih lebar (hanya berarti untuk rute jauh).
      if (jarak(dari, ke) < 8000) return null;
    }
    return null;
  }

  /** Nama jalan terdekat dalam 150 m dari ubin yang sudah dimuat, tanpa menunggu. */
  namaJalan(p: LatLon): string | undefined {
    const u = this.siap.get(kunciUbin(p));
    if (!u) return undefined;
    const y = p[0] * 1e5;
    const x = p[1] * 1e5;
    const kx = Math.cos((p[0] * Math.PI) / 180);
    let terbaik: string | undefined;
    let min = 150 / 1.11;
    for (const r of u.ruas) {
      for (let i = 0; i + 3 < r.c.length; i += 2) {
        const ay = r.c[i]! - y;
        const ax = (r.c[i + 1]! - x) * kx;
        const by = r.c[i + 2]! - y;
        const bx = (r.c[i + 3]! - x) * kx;
        const dy = by - ay;
        const dx = bx - ax;
        const p2 = dx * dx + dy * dy;
        const t = p2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / p2)) : 0;
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < min) {
          min = d;
          terbaik = r.n;
        }
      }
    }
    return terbaik;
  }
}
