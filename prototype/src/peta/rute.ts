// SPDX-License-Identifier: GPL-3.0-or-later
// Pencarian rute aman di jaringan jalan OpenStreetMap, berjalan sepenuhnya di perangkat (offline).
// Jalan Raya diberi biaya tinggi supaya rute memilih jalan kampung; jalan tol tidak boleh dilewati.

import type { LatLon, Moda } from '../data/tipe';

export type Kelas = 'raya' | 'tol' | 'sedang' | 'kecil' | 'setapak';

export interface DataJaringan {
  kelas: Kelas[];
  simpul: number;
  /** `x: 1` menandai ruas jalan utama jarak jauh: tidak dirapatkan dan tidak dipakai untuk menempelkan titik. */
  ruas: { a: number; b: number; k: number; c: number[]; n?: string; o?: 1; t?: 1; x?: 1 }[];
  zebra: number[][];
}

interface Ruas {
  a: number;
  b: number;
  kelas: Kelas;
  titik: LatLon[];
  /** Panjang kumulatif dari titik pertama, dalam meter. */
  kumulatif: number[];
  satuArah: boolean;
  tangga: boolean;
  nama?: string;
}

export interface Graf {
  ruas: Ruas[];
  tetangga: number[][];
  simpulRaya: Set<number>;
  zebra: LatLon[];
  sel: Map<string, [number, number][]>;
  /** 1 bila ruas termasuk jaringan jalan terbesar; potongan jalan yang terputus bernilai 0. */
  utama: Uint8Array;
}

export interface Penyeberangan {
  posisi: LatLon;
  jenis: 'zebra' | 'tanpa-zebra' | 'masuk-raya';
}

export type JenisPetunjuk = 'mulai' | 'lurus' | 'kiri' | 'kanan' | 'menyeberang' | 'zebra' | 'masuk-raya' | 'tiba';

export interface Petunjuk {
  jenis: JenisPetunjuk;
  teks: string;
  /** Jarak yang ditempuh setelah petunjuk ini, dalam meter. */
  jarak: number;
  posisi: LatLon;
}

export interface HasilRute {
  petunjuk: Petunjuk[];
  segmen: { status: 'aman' | 'waspada'; c: LatLon[] }[];
  jarak: number;
  menit: number;
  persenTenang: number;
  penyeberangan: Penyeberangan[];
  awal: LatLon;
  akhir: LatLon;
}

const BIAYA: Record<Moda, Record<Kelas, number>> = {
  pejalan: { raya: 3, tol: Infinity, sedang: 1.3, kecil: 1, setapak: 1.05 },
  sepeda: { raya: 2, tol: Infinity, sedang: 1.15, kecil: 1, setapak: 1.5 },
};
const KECEPATAN: Record<Moda, number> = { pejalan: 70, sepeda: 200 };
const UKURAN_SEL = 0.003;

export function jarak(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

const kunciSel = (p: LatLon) => `${Math.floor(p[0] / UKURAN_SEL)}:${Math.floor(p[1] / UKURAN_SEL)}`;

export function bangunGraf(data: DataJaringan): Graf {
  const tetangga: number[][] = Array.from({ length: data.simpul }, () => []);
  const simpulRaya = new Set<number>();
  const sel = new Map<string, [number, number][]>();
  const ruas = data.ruas.map((r, ir) => {
    // Rapatkan titik supaya tidak ada jarak > 25 m; titik berangkat menempel tepat di jalan.
    const titik: LatLon[] = [];
    for (let i = 0; i < r.c.length; i += 2) {
      const p: LatLon = [r.c[i]! / 1e5, r.c[i + 1]! / 1e5];
      const q = titik.at(-1);
      if (q && !r.x) {
        const bagi = Math.floor(jarak(q, p) / 25);
        for (let k = 1; k <= bagi; k++) {
          const t = k / (bagi + 1);
          titik.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]);
        }
      }
      titik.push(p);
    }
    const kumulatif = [0];
    for (let i = 1; i < titik.length; i++) kumulatif.push(kumulatif[i - 1]! + jarak(titik[i - 1]!, titik[i]!));
    const kelas = data.kelas[r.k]!;
    if (kelas === 'raya') simpulRaya.add(r.a).add(r.b);
    tetangga[r.a]!.push(ir);
    tetangga[r.b]!.push(ir);
    if (!r.x)
      titik.forEach((p, i) => {
        const k = kunciSel(p);
        if (!sel.has(k)) sel.set(k, []);
        sel.get(k)!.push([ir, i]);
      });
    return { a: r.a, b: r.b, kelas, titik, kumulatif, satuArah: r.o === 1, tangga: r.t === 1, nama: r.n };
  });
  // Cari jaringan terbesar (union-find) supaya titik tidak menempel ke potongan jalan yang terputus.
  const induk = Int32Array.from({ length: data.simpul }, (_, i) => i);
  const akar = (x: number): number => {
    while (induk[x] !== x) {
      induk[x] = induk[induk[x]!]!;
      x = induk[x]!;
    }
    return x;
  };
  for (const r of ruas) if (r.kelas !== 'tol') induk[akar(r.a)] = akar(r.b);
  const ukuran = new Map<number, number>();
  for (let i = 0; i < data.simpul; i++) ukuran.set(akar(i), (ukuran.get(akar(i)) ?? 0) + 1);
  let terbesar = 0;
  let maks = -1;
  for (const [k, n] of ukuran)
    if (n > maks) {
      maks = n;
      terbesar = k;
    }
  const utama = Uint8Array.from(ruas, (r) => (akar(r.a) === terbesar ? 1 : 0));
  return { ruas, tetangga, simpulRaya, sel, utama, zebra: data.zebra.map((z) => [z[0]! / 1e5, z[1]! / 1e5] as LatLon) };
}

function faktor(r: Ruas, moda: Moda): number {
  if (r.tangga && moda === 'sepeda') return Infinity;
  return BIAYA[moda][r.kelas];
}

/** Titik jalan terdekat yang boleh dilewati moda ini, dicari dalam sel di sekitarnya. */
export function tempelKeJalan(g: Graf, p: LatLon, moda: Moda): { ruas: number; i: number; selisih: number } | null {
  let terbaik: { ruas: number; i: number; selisih: number } | null = null;
  let terbaikUtama: { ruas: number; i: number; selisih: number } | null = null;
  const bLat = Math.floor(p[0] / UKURAN_SEL);
  const bLon = Math.floor(p[1] / UKURAN_SEL);
  for (let radius = 1; radius <= 4 && !terbaikUtama; radius++) {
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++) {
        for (const [ir, i] of g.sel.get(`${bLat + dy}:${bLon + dx}`) ?? []) {
          const r = g.ruas[ir]!;
          if (!Number.isFinite(faktor(r, moda))) continue;
          const d = jarak(p, r.titik[i]!);
          if (!terbaik || d < terbaik.selisih) terbaik = { ruas: ir, i, selisih: d };
          if (g.utama[ir] && (!terbaikUtama || d < terbaikUtama.selisih)) terbaikUtama = { ruas: ir, i, selisih: d };
        }
      }
  }
  // Jalan utama dipilih bila tidak lebih dari 150 m lebih jauh daripada potongan jalan terdekat.
  if (terbaikUtama && (!terbaik || terbaikUtama.selisih <= terbaik.selisih + 150)) return terbaikUtama;
  return terbaik;
}

/** Antrean prioritas biner sederhana. */
class Antrean {
  private isi: [number, number][] = [];
  get kosong() {
    return this.isi.length === 0;
  }
  tambah(biaya: number, id: number) {
    const a = this.isi;
    a.push([biaya, id]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]![0] <= a[i]![0]) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  ambil(): [number, number] {
    const a = this.isi;
    const atas = a[0]!;
    const akhir = a.pop()!;
    if (a.length) {
      a[0] = akhir;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return atas;
  }
}

/** Potongan geometri ruas dari indeks i ke j (boleh terbalik). */
function potong(r: Ruas, i: number, j: number): LatLon[] {
  return i <= j ? r.titik.slice(i, j + 1) : r.titik.slice(j, i + 1).reverse();
}

interface Langkah {
  ruas: number;
  dari: number;
  ke: number;
}

export function cariRute(g: Graf, dari: LatLon, tujuan: LatLon, moda: Moda, tujuanNama = 'tujuan'): HasilRute | null {
  const awal = tempelKeJalan(g, dari, moda);
  const akhir = tempelKeJalan(g, tujuan, moda);
  if (!awal || !akhir) return null;

  const N = g.tetangga.length;
  const MULAI = N;
  const SELESAI = N + 1;
  const biaya = new Float64Array(N + 2).fill(Infinity);
  const asal: (Langkah & { sebelum: number })[] = new Array(N + 2);
  const antrean = new Antrean();
  const rAwal = g.ruas[awal.ruas]!;
  const rAkhir = g.ruas[akhir.ruas]!;
  const fAwal = faktor(rAwal, moda);
  const fAkhir = faktor(rAkhir, moda);

  biaya[MULAI] = 0;
  const lepas = (simpul: number, nilai: number, l: Langkah & { sebelum: number }) => {
    if (nilai < biaya[simpul]!) {
      biaya[simpul] = nilai;
      asal[simpul] = l;
      antrean.tambah(nilai, simpul);
    }
  };
  // Dari titik berangkat ke kedua ujung ruas tempat titik itu menempel.
  lepas(rAwal.a, rAwal.kumulatif[awal.i]! * fAwal, { ruas: awal.ruas, dari: awal.i, ke: 0, sebelum: MULAI });
  lepas(rAwal.b, (rAwal.kumulatif.at(-1)! - rAwal.kumulatif[awal.i]!) * fAwal, {
    ruas: awal.ruas,
    dari: awal.i,
    ke: rAwal.titik.length - 1,
    sebelum: MULAI,
  });
  // Berangkat dan tiba di ruas yang sama.
  if (awal.ruas === akhir.ruas) {
    const d = Math.abs(rAwal.kumulatif[akhir.i]! - rAwal.kumulatif[awal.i]!) * fAwal;
    lepas(SELESAI, d, { ruas: awal.ruas, dari: awal.i, ke: akhir.i, sebelum: MULAI });
  }

  while (!antrean.kosong) {
    const [b, s] = antrean.ambil();
    if (b > biaya[s]!) continue;
    if (s === SELESAI) break;
    if (s === rAkhir.a)
      lepas(SELESAI, b + rAkhir.kumulatif[akhir.i]! * fAkhir, { ruas: akhir.ruas, dari: 0, ke: akhir.i, sebelum: s });
    if (s === rAkhir.b)
      lepas(SELESAI, b + (rAkhir.kumulatif.at(-1)! - rAkhir.kumulatif[akhir.i]!) * fAkhir, {
        ruas: akhir.ruas,
        dari: rAkhir.titik.length - 1,
        ke: akhir.i,
        sebelum: s,
      });
    for (const ir of g.tetangga[s]!) {
      const r = g.ruas[ir]!;
      const f = faktor(r, moda);
      if (!Number.isFinite(f)) continue;
      const maju = r.a === s;
      if (!maju && r.satuArah && moda === 'sepeda') continue;
      const lain = maju ? r.b : r.a;
      lepas(lain, b + r.kumulatif.at(-1)! * f, {
        ruas: ir,
        dari: maju ? 0 : r.titik.length - 1,
        ke: maju ? r.titik.length - 1 : 0,
        sebelum: s,
      });
    }
  }
  if (!Number.isFinite(biaya[SELESAI]!)) return null;

  // Susun ulang langkah dari tujuan ke awal.
  const langkah: (Langkah & { simpulAkhir: number })[] = [];
  for (let s = SELESAI; s !== MULAI;) {
    const l = asal[s]!;
    langkah.unshift({ ...l, simpulAkhir: s });
    s = l.sebelum;
  }

  const segmen: HasilRute['segmen'] = [];
  const bagian: Bagian[] = [];
  const penyeberangan: Penyeberangan[] = [];
  let total = 0;
  let panjangRaya = 0;
  langkah.forEach((l, i) => {
    const r = g.ruas[l.ruas]!;
    const c = potong(r, l.dari, l.ke);
    const panjang = Math.abs(r.kumulatif[l.ke]! - r.kumulatif[l.dari]!);
    if (c.length < 2 || panjang === 0) return;
    bagian.push({ label: labelJalan(r), c, panjang, raya: r.kelas === 'raya', silang: null });
    const status = r.kelas === 'raya' ? 'waspada' : 'aman';
    total += panjang;
    if (status === 'waspada') panjangRaya += panjang;
    const terakhir = segmen.at(-1);
    if (terakhir && terakhir.status === status) terakhir.c.push(...c.slice(1));
    else segmen.push({ status, c: terakhir ? [terakhir.c.at(-1)!, ...c.slice(1)] : [...c] });

    // Simpang di Jalan Raya yang dilewati: menyeberang lurus, atau masuk/keluar Jalan Raya.
    const berikut = langkah[i + 1];
    if (!berikut || !g.simpulRaya.has(l.simpulAkhir)) return;
    const rayaSekarang = r.kelas === 'raya';
    const rayaBerikut = g.ruas[berikut.ruas]!.kelas === 'raya';
    if (rayaSekarang && rayaBerikut) return;
    const posisi = c.at(-1)!;
    if (!rayaSekarang && !rayaBerikut) {
      const adaZebra = g.zebra.some((z) => jarak(z, posisi) < 50);
      penyeberangan.push({ posisi, jenis: adaZebra ? 'zebra' : 'tanpa-zebra' });
      if (bagian.length) bagian.at(-1)!.silang = adaZebra ? 'zebra' : 'menyeberang';
    } else {
      penyeberangan.push({ posisi, jenis: 'masuk-raya' });
      if (bagian.length && !rayaSekarang) bagian.at(-1)!.silang = 'masuk-raya';
    }
  });

  return {
    petunjuk: susunPetunjuk(bagian, tujuanNama),
    segmen,
    jarak: total,
    menit: Math.max(1, Math.round(total / KECEPATAN[moda])),
    persenTenang: total ? Math.round(((total - panjangRaya) / total) * 100) : 100,
    penyeberangan,
    awal: rAwal.titik[awal.i]!,
    akhir: rAkhir.titik[akhir.i]!,
  };
}

// ---------- Petunjuk arah ----------

interface Bagian {
  label: string;
  c: LatLon[];
  panjang: number;
  raya: boolean;
  /** Kejadian di ujung bagian ini, sebelum bagian berikutnya. */
  silang: 'zebra' | 'menyeberang' | 'masuk-raya' | null;
}

function labelJalan(r: Ruas): string {
  if (r.kelas === 'raya') return r.nama ?? 'Jalan Raya';
  if (r.nama) return r.nama;
  if (r.kelas === 'sedang') return 'jalan desa';
  if (r.kelas === 'setapak') return r.tangga ? 'tangga' : 'jalan setapak';
  return 'jalan kampung';
}

function arah(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * rad) * Math.cos(b[0] * rad);
  const x =
    Math.cos(a[0] * rad) * Math.sin(b[0] * rad) -
    Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos((b[1] - a[1]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Titik sekitar 20 m dari ujung garis, supaya arah tidak terpengaruh tikungan kecil. */
function titikSejauh(c: LatLon[], dariAkhir: boolean): [LatLon, LatLon] {
  const urut = dariAkhir ? [...c].reverse() : c;
  let d = 0;
  for (let i = 1; i < urut.length; i++) {
    d += jarak(urut[i - 1]!, urut[i]!);
    if (d >= 20) return dariAkhir ? [urut[i]!, urut[0]!] : [urut[0]!, urut[i]!];
  }
  return dariAkhir ? [urut.at(-1)!, urut[0]!] : [urut[0]!, urut.at(-1)!];
}

function belokan(sebelum: Bagian, sesudah: Bagian): number {
  const [a1, a2] = titikSejauh(sebelum.c, true);
  const [b1, b2] = titikSejauh(sesudah.c, false);
  return ((arah(b1, b2) - arah(a1, a2) + 540) % 360) - 180;
}

const keJalan = (label: string) => (label.startsWith('Jl') || label.startsWith('Jalan') ? label : label);

export function susunPetunjuk(bagian: Bagian[], tujuanNama: string): Petunjuk[] {
  if (!bagian.length) return [];
  const hasil: Petunjuk[] = [
    {
      jenis: 'mulai',
      teks: `Mulai lewat ${keJalan(bagian[0]!.label)}`,
      jarak: bagian[0]!.panjang,
      posisi: bagian[0]!.c[0]!,
    },
  ];
  for (let i = 1; i < bagian.length; i++) {
    const sebelum = bagian[i - 1]!;
    const kini = bagian[i]!;
    const sudut = belokan(sebelum, kini);
    const posisi = kini.c[0]!;
    if (sebelum.silang === 'zebra' || sebelum.silang === 'menyeberang') {
      hasil.push({
        jenis: sebelum.silang === 'zebra' ? 'zebra' : 'menyeberang',
        teks:
          sebelum.silang === 'zebra'
            ? 'Menyeberang Jalan Raya di zebra cross'
            : 'Menyeberang Jalan Raya. Tidak ada zebra cross, menyeberanglah bersama orang dewasa',
        jarak: 0,
        posisi,
      });
    }
    const terakhir = hasil.at(-1)!;
    const samaJalan = kini.label === sebelum.label;
    if (samaJalan && Math.abs(sudut) < 40 && terakhir.jenis !== 'zebra' && terakhir.jenis !== 'menyeberang') {
      terakhir.jarak += kini.panjang;
      continue;
    }
    // Belokan kecil di jalan kampung yang pendek digabung supaya petunjuk tidak terlalu banyak.
    if (kini.panjang < 50 && !kini.raya && i < bagian.length - 1) {
      terakhir.jarak += kini.panjang;
      continue;
    }
    const jenis: JenisPetunjuk =
      kini.raya && !sebelum.raya ? 'masuk-raya' : Math.abs(sudut) < 30 ? 'lurus' : sudut > 0 ? 'kanan' : 'kiri';
    const kata = {
      lurus: 'Lurus ke',
      kanan: 'Belok kanan ke',
      kiri: 'Belok kiri ke',
      'masuk-raya': 'Masuk ke',
    } as const;
    const teks =
      jenis === 'masuk-raya'
        ? `${sudut > 30 ? 'Belok kanan' : sudut < -30 ? 'Belok kiri' : 'Lurus'} menyusuri ${kini.label}. Tetap di tepi jalan`
        : `${kata[jenis as 'lurus' | 'kanan' | 'kiri']} ${keJalan(kini.label)}`;
    hasil.push({ jenis, teks, jarak: kini.panjang, posisi });
  }
  const akhir = bagian.at(-1)!;
  hasil.push({ jenis: 'tiba', teks: `Tiba di ${tujuanNama}`, jarak: 0, posisi: akhir.c.at(-1)! });
  return hasil;
}
