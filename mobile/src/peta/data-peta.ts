// SPDX-License-Identifier: GPL-3.0-or-later
// Data peta di utas tampilan: tempat untuk pencarian dan label, batas wilayah untuk alamat dan sorotan, serta
// daratan, perairan, dan jalan utama sebagai GeoJSON. Semua dari berkas iMove sendiri.
//
// Tempat se-Jawa Barat:
//   - sekitar Caringin: sekolah.json, tempat.json, dan poi.json (dibundel, selalu ada)
//   - sekolah dan tempat penting se-Jawa Barat (sekolah-jabar.json, tempat-penting.json): dimuat di latar belakang
//     setelah peta siap, langsung ikut pencarian dari mana pun
//   - semua tempat lain (warung, minimarket, masjid, bank, ...): ubin 0,05° di peta/tempat/, dimuat hanya untuk
//     daerah yang terlihat di peta (lihat `pantauPeta`) dan di sekitar posisi pengguna, lalu ikut titik di peta dan
//     pencarian

import type { GeoJSONSource, Map as PetaGL } from 'maplibre-gl';
import type { LatLon, Sekolah } from '@proto/data/tipe';
import { bangunPencariAlamat, cariWilayah, susunAlamat, type DataWilayah, type Pencari } from '@proto/peta/alamat';
import {
  bangunIndeks,
  cariTempat,
  KATA_JENIS,
  token,
  type Indeks,
  type JenisTempat,
  type Tempat,
} from '@proto/peta/cari';
import { kunciUbin, ubinDalamKotak } from '@proto/peta/ubin';
import { simpanan } from '../simpan';
import { lokasi } from './lokasi';
import { semuaSekolahJabar, type SekolahRingkas } from './sekolah-jabar';

/** Warna titik per kategori tempat (seperti ikon kategori di peta pada umumnya). */
export const WARNA_KATEGORI: Partial<Record<JenisTempat, string>> = {
  sekolah: '#1a73e8',
  makan: '#e8710a',
  belanja: '#1e8e3e',
  penginapan: '#9334e6',
  ibadah: '#188038',
  kesehatan: '#d93025',
  keuangan: '#12b5cb',
  pemerintahan: '#5f6368',
  pendidikan: '#a8611f',
  wisata: '#188038',
  otomotif: '#5f6368',
  polisi: '#1967d2',
  pasar: '#e8710a',
  spbu: '#5f6368',
  halte: '#1967d2',
  perumahan: '#8d6e63',
  simpanan: '#f9ab00',
  jasa: '#7b6f72',
  olahraga: '#188038',
  transportasi: '#1967d2',
  lain: '#7b6f72',
};
/** Zoom mulai titik dan label tampil, dan prioritasnya (makin kecil makin didahulukan). */
const ATURAN_TITIK: Partial<Record<JenisTempat, { z: number; zl: number; prioritas: number }>> = {
  simpanan: { z: 10, zl: 11, prioritas: 1 },
  sekolah: { z: 12.5, zl: 15, prioritas: 20 },
  kesehatan: { z: 14.5, zl: 16, prioritas: 25 },
  polisi: { z: 14.5, zl: 16, prioritas: 25 },
  pasar: { z: 15, zl: 16, prioritas: 30 },
  spbu: { z: 15, zl: 16.5, prioritas: 35 },
  ibadah: { z: 16, zl: 17, prioritas: 40 },
};
const ATURAN_LAIN = { z: 16, zl: 17, prioritas: 50 };

export interface DataPeta {
  indeks: Indeks;
  semua: Tempat[];
  alamat: (p: LatLon, jalan?: string) => { utama: string; lengkap: string; desa?: string };
  /** Poligon wilayah (cincin [bujur, lintang]) untuk menyorot desa, kecamatan, atau kabupaten yang dipilih. */
  poligon: (t: Tempat) => [number, number][][] | null;
  tempatGeo: () => GeoJSON.FeatureCollection;
  sekolah: Sekolah[];
  /**
   * Muat tempat dari ubin 0,05° yang disebut (kunci seperti ubin jalan). Tempatnya ikut pencarian; bila `tampil`,
   * ubin ini juga menjadi ubin yang digambar di peta oleh `tempatGeo`. True bila isi `tempatGeo` berubah.
   */
  muatUbinTempat: (kunci: string[], tampil?: boolean) => Promise<boolean>;
  /**
   * Pasang pemuatan otomatis: setiap kali peta berhenti bergeser, ubin tempat di daerah yang terlihat dimuat lalu
   * sumber GeoJSON `tempat` diperbarui. Cukup dipanggil sekali setelah data siap.
   */
  pantauPeta: (peta: PetaGL) => void;
  /** Selesai saat sekolah dan tempat penting se-Jawa Barat sudah ikut pencarian. */
  jabarSiap: Promise<void>;
  /**
   * Sama dengan `cariTempat(indeks, kueri, batas, dekat)`, tetapi jauh lebih cepat untuk indeks sebesar Jawa Barat:
   * kata kueri dicocokkan dulu dengan kamus kata unik, lalu hanya tempat yang memuat kata itu yang dinilai.
   */
  cari: (kueri: string, batas?: number, dekat?: LatLon) => Tempat[];
}

// ---------- Pencarian cepat ----------
type Entri = Indeks['entri'][number];
/** Kamus kata → entri yang memuat kata itu (di nama, desa, kata tambahan, atau alamat). */
type Kamus = Map<string, Entri[]>;
function buatKamus(entri: Entri[], m: Kamus = new Map()): Kamus {
  for (const e of entri)
    for (const t of new Set([...e.token, ...e.tokenAlamat])) {
      let l = m.get(t);
      if (!l) m.set(t, (l = []));
      l.push(e);
    }
  return m;
}
/** Apakah a dan b berjarak edit (Levenshtein) paling banyak 1. */
function bedaSatu(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let beda = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++beda > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return beda + (a.length - i) + (b.length - j) <= 1;
}
/** Sama dengan syarat nilai > 0 di pencarian prototipe: sama, awalan, bagian (3+ huruf), atau salah ketik kecil. */
function kataCocok(q: string, t: string): boolean {
  if (t.startsWith(q)) return true;
  if (q.length >= 3 && t.includes(q)) return true;
  if (q.length < 4) return false;
  const p = t.slice(0, q.length + 1);
  // Satu suntingan saja: huruf pertama sama, atau suntingan tepat di huruf pertama.
  if (p[0] !== q[0] && p[1] !== q[1] && p[0] !== q[1] && p[1] !== q[0]) return false;
  return bedaSatu(q, p);
}

// ---------- Ubin tempat se-Jawa Barat ----------
/** Isi berkas data/peta/tempat/<kunci>.json. */
export interface BerkasUbinTempat {
  w: string[];
  t: (string | number)[][];
}
/** Isi berkas data/peta/tempat-penting.json. */
interface BerkasPenting {
  jenis: JenisTempat[];
  wilayah: string[];
  t: [string, number, number, number, number][];
}
const UKURAN_UBIN = 5000; // 0,05° dalam satuan 1e-5 derajat
/** Ubin tempat yang disimpan di memori (untuk pencarian dan peta); yang paling lama tidak dipakai dibuang. */
const MAKS_UBIN_TEMPAT = 60;
/** Peta baru menampilkan titik tempat dari zoom ini (sekolah 12,5); di bawahnya ubin tempat tidak dimuat. */
const ZOOM_UBIN = 12;
/** Bila terlihat lebih banyak ubin dari ini, peta terlalu jauh untuk titik tempat. */
const MAKS_UBIN_TERLIHAT = 30;
/** Dari zoom ini semua jenis tempat di ubin digambar; di bawahnya hanya sekolah (titik lain baru tampil di zoom 14,5+). */
const ZOOM_RINCI = 14;
/** Banyak tempat yang disiapkan untuk pencarian sekali jalan sebelum memberi jeda ke tampilan. */
const POTONGAN = 2000;

const kataTempat = (jenis: JenisTempat, nama: string) =>
  [KATA_JENIS[jenis] ?? '', /indomaret|alfamart|alfamidi|minimart|swalayan/i.test(nama) ? 'minimarket' : '']
    .join(' ')
    .trim() || undefined;

/** Ubah satu berkas ubin tempat menjadi daftar Tempat. `jenis` adalah urutan jenis dari tempat-jabar.json. */
export function uraiUbinTempat(kunci: string, b: BerkasUbinTempat, jenis: JenisTempat[]): Tempat[] {
  const [i, j] = kunci.split('_').map(Number) as [number, number];
  const keluar: Tempat[] = [];
  for (const [n, k, la, lo, w, al, sb, id] of b.t) {
    const jn = jenis[Number(k)];
    if (!jn) continue;
    const nama = String(n);
    const t: Tempat = {
      nama,
      jenis: jn,
      posisi: [(i * UKURAN_UBIN + Number(la)) / 1e5, (j * UKURAN_UBIN + Number(lo)) / 1e5],
    };
    const desa = Number(w) >= 0 ? b.w[Number(w)] : undefined;
    if (desa) t.desa = desa;
    if (al) t.alamat = String(al);
    if (sb) t.sumber = Number(sb);
    if (id) t.sekolahId = String(id);
    const kata = kataTempat(jn, nama);
    if (kata) t.kata = kata;
    keluar.push(t);
  }
  return keluar;
}

/** Jenis tempat sekolah di indeks se-Jawa Barat, sama dengan pembagian di berkas ubin. */
const jenisSekolah = (jenjang: string): JenisTempat =>
  ['TK', 'PAUD', 'RA', 'PT'].includes(jenjang) ? 'pendidikan' : jenjang === 'Pesantren' ? 'pesantren' : 'sekolah';
const sekolahKeTempat = (s: SekolahRingkas): Tempat => ({
  nama: s.nama,
  jenis: jenisSekolah(s.jenjang),
  posisi: s.posisi,
  sekolahId: s.id,
  desa: s.wilayah || undefined,
  kata: s.jenjang ? `sekolah ${s.jenjang.toLowerCase()}` : 'sekolah',
});
const kunciPosisi = (nama: string, p: LatLon) => `${nama}|${Math.round(p[0] * 1e5)}|${Math.round(p[1] * 1e5)}`;

type Wilayah = DataWilayah['wilayah'][number];
const cincinGeo = (c: number[]): [number, number][] => {
  const h: [number, number][] = [];
  for (let i = 0; i < c.length; i += 2) h.push([c[i + 1]! / 1e5, c[i]! / 1e5]);
  if (h.length) h.push(h[0]!);
  return h;
};
const kunciNama = (n: string) =>
  n
    .toLowerCase()
    .replace(/^(kabupaten|kota|kecamatan|desa|kelurahan|kab\.|kec\.)\s+/, '')
    .replace(/\s+/g, '');

export async function muatDataPeta(tersimpan: () => Tempat[]): Promise<DataPeta> {
  const [tm, sk, fs, wl, jb, pm, at] = await Promise.all([
    import('@data/peta/tempat.json'),
    import('@data/peta/sekolah.json'),
    import('@data/peta/fasilitas.json'),
    import('@data/peta/wilayah.json'),
    import('@data/peta/jabar.json'),
    import('@data/peta/poi.json'),
    import('@data/peta/pengaturan.json'),
  ]);
  const wilayah = wl.default as unknown as DataWilayah;
  const jabar = jb.default as unknown as {
    batas: Wilayah[];
    tempat: { n: string; j: JenisTempat; p: number[]; d?: string }[];
  };
  const pencari: Pencari = bangunPencariAlamat(wilayah);
  const pencariJabar: Pencari = bangunPencariAlamat({ provinsi: 'Jawa Barat', wilayah: jabar.batas });
  const desaJabar = jabar.tempat.filter((x) => x.j === 'desa');
  const keLatLon = (p: number[]): LatLon => [p[0]! / 1e5, p[1]! / 1e5];

  const sekolah = (sk.default as unknown as { sekolah: Sekolah[] }).sekolah;
  const tempat: Tempat[] = [];
  for (const x of sekolah) tempat.push({ nama: x.nama, jenis: 'sekolah', posisi: x.posisi, sekolahId: x.id });
  for (const x of (tm.default as unknown as { tempat: { n: string; j: JenisTempat; p: number[]; d?: string }[] })
    .tempat)
    tempat.push({ nama: x.n, jenis: x.j, posisi: keLatLon(x.p), desa: x.d });
  const lokal = new Set(tempat.map((x) => x.nama.toLowerCase()));
  for (const x of jabar.tempat)
    if (!lokal.has(x.n.toLowerCase())) tempat.push({ nama: x.n, jenis: x.j, posisi: keLatLon(x.p), desa: x.d });
  const poi = pm.default as unknown as { kategori: JenisTempat[]; desa: string[]; poi: (string | number)[][] };
  for (const [n, k, la, lo, ds, al, sb] of poi.poi) {
    const jenis = poi.kategori[Number(k)]!;
    const nama = String(n);
    tempat.push({
      nama,
      jenis,
      posisi: [Number(la) / 1e5, Number(lo) / 1e5],
      desa: Number(ds) >= 0 ? poi.desa[Number(ds)] : undefined,
      alamat: al ? String(al) : undefined,
      sumber: sb ? Number(sb) : undefined,
      kata: [KATA_JENIS[jenis], /indomaret|alfamart|alfamidi|minimart|swalayan/i.test(nama) ? 'minimarket' : ''].join(
        ' ',
      ),
    });
  }
  void fs; // fasilitas.json sudah termasuk di tempat.json (ibadah, kesehatan, polisi, pasar, SPBU, halte)

  /** Wilayah desa dan kecamatan untuk keterangan di pencarian. */
  for (const t of tempat)
    if (!t.desa && (t.jenis === 'sekolah' || t.jenis === 'jalan')) {
      const w = cariWilayah(pencari, t.posisi);
      t.desa = [w.desa, w.kecamatan].filter(Boolean).join(', ') || undefined;
    }

  const alamat = (p: LatLon, jalan?: string) => {
    let w = cariWilayah(pencari, p);
    if (!w.desa) {
      const jbw = cariWilayah(pencariJabar, p);
      let dekat: (typeof desaJabar)[number] | null = null;
      let min = 0.03;
      for (const d of desaJabar) {
        const x = Math.hypot(d.p[0]! / 1e5 - p[0], d.p[1]! / 1e5 - p[1]);
        if (x < min) {
          min = x;
          dekat = d;
        }
      }
      w = { ...jbw, ...(dekat ? { desa: `Desa ${dekat.n}` } : {}) };
    }
    return { ...susunAlamat({ ...w, jalan }), desa: w.desa };
  };

  const semuaWilayah = [...wilayah.wilayah, ...jabar.batas];
  const poligon = (t: Tempat): [number, number][][] | null => {
    const level =
      t.jenis === 'kabupaten' || t.jenis === 'kota' ? 5 : t.jenis === 'kecamatan' ? 6 : t.jenis === 'desa' ? 7 : 0;
    if (!level) return null;
    const nama = kunciNama(t.nama);
    // Wilayah bernama sama bisa ada di beberapa tempat: pilih yang memuat (atau paling dekat dengan) titiknya.
    let terbaik: Wilayah | null = null;
    let min = Infinity;
    for (const w of semuaWilayah) {
      if (w.l !== level || kunciNama(w.n) !== nama) continue;
      const c = w.c[0] ?? [];
      let s = 0;
      let n = 0;
      for (let i = 0; i < c.length; i += 2) {
        s += Math.hypot(c[i]! / 1e5 - t.posisi[0], c[i + 1]! / 1e5 - t.posisi[1]);
        n++;
      }
      const d = n ? s / n : Infinity;
      if (d < min) {
        min = d;
        terbaik = w;
      }
    }
    return terbaik ? terbaik.c.map(cincinGeo) : null;
  };

  // Sekolah yang dipilih di profil selalu bisa ditemukan (kartu Sekolahku → rute), walau di luar Caringin dan
  // indeks se-Jawa Barat belum selesai dimuat.
  const pilihan = simpanan.get().sekolahPilihan;
  if (pilihan && !tempat.some((t) => t.sekolahId === pilihan.id)) tempat.push(sekolahKeTempat(pilihan));

  // ---------- Pencarian: dasar + se-Jawa Barat + ubin yang terlihat dan di sekitar pengguna ----------
  // Kata-kata pencarian (token) dan kamusnya disiapkan di latar belakang atau saat pertama kali dicari, supaya
  // memuat data tidak memberatkan peta.
  const entriDasar = bangunIndeks([...tempat]).entri;
  let kamusDasar: Kamus | null = null;
  let tempatJabar: Tempat[] = [];
  let indeksJabar: { entri: Entri[]; kamus?: Kamus } | null = null;
  const entriJabar = () => (indeksJabar ??= { entri: bangunIndeks(tempatJabar).entri });
  /** Naik setiap kali indeks se-Jawa Barat berubah, supaya saringan ubin dihitung ulang. */
  let versiJabar = 0;
  const idSekolahJabar = new Set<string>();
  const kunciPenting = new Set<string>();
  interface UbinDimuat {
    tempat: Tempat[];
    fitur: GeoJSON.Feature[];
    ringkas: GeoJSON.Feature[];
    /** Entri pencarian yang tidak kembar dengan indeks se-Jawa Barat (untuk `versi` tertentu), dan kamusnya. */
    saring?: { versi: number; entri: Entri[]; kamus?: Kamus };
    semuaEntri?: Entri[];
  }
  const ubinTempat = new Map<string, UbinDimuat>();
  let ubinTampil: string[] = [];
  let ubinSekitar: string[] = [];
  /** Saat peta agak jauh (zoom di bawah ZOOM_RINCI) hanya titik sekolah dari ubin yang digambar, supaya ringan. */
  let rinci = true;
  const saringUbin = (u: UbinDimuat) => {
    if (u.saring?.versi !== versiJabar) {
      u.semuaEntri ??= bangunIndeks(u.tempat).entri;
      const entri = u.semuaEntri.filter(
        (e) => !(e.sekolahId && idSekolahJabar.has(e.sekolahId)) && !kunciPenting.has(kunciPosisi(e.nama, e.posisi)),
      );
      u.saring = { versi: versiJabar, entri };
    }
    return u.saring;
  };
  const ubinCari = () => [...new Set([...ubinTampil, ...ubinSekitar])].map((k) => ubinTempat.get(k)).filter((u) => !!u);
  let semuaEntri: Entri[] | null = null;
  /** Indeks untuk `cariTempat`: disusun ulang hanya bila dibaca setelah ada perubahan. */
  const indeks: Indeks = {
    get entri() {
      return (semuaEntri ??= [...entriDasar, ...entriJabar().entri, ...ubinCari().flatMap((u) => saringUbin(u).entri)]);
    },
    set entri(e: Entri[]) {
      semuaEntri = e;
    },
  };
  const susunIndeks = () => {
    semuaEntri = null;
  };
  const cari = (kueri: string, batas = 8, dekat?: LatLon): Tempat[] => {
    const q = token(kueri);
    if (!q.length) return [];
    // Setiap tempat yang cocok pasti memuat kata yang cocok dengan kata kueri terpanjang.
    const kunci = q.reduce((a, b) => (b.length > a.length ? b : a));
    const j = entriJabar();
    const daftarKamus = [
      (kamusDasar ??= buatKamus(entriDasar)),
      (j.kamus ??= buatKamus(j.entri)),
      ...ubinCari().map((u) => {
        const s = saringUbin(u);
        return (s.kamus ??= buatKamus(s.entri));
      }),
    ];
    const calon = new Set<Entri>();
    for (const kamus of daftarKamus)
      for (const [t, daftar] of kamus) if (kataCocok(kunci, t)) for (const e of daftar) calon.add(e);
    // Urutan asli dipertahankan supaya hasil sama persis dengan pencarian di seluruh indeks.
    return cariTempat({ entri: indeks.entri.filter((e) => calon.has(e)) }, kueri, batas, dekat);
  };

  const [bs, bb, bu, bt] = (at.default as unknown as { batas: [number, number, number, number] }).batas;
  const diCaringin = (p: LatLon) => p[0] >= bs && p[0] <= bu && p[1] >= bb && p[1] <= bt;
  const ambilJson = async <T>(n: string): Promise<T> => {
    const r = await fetch(`./peta/${n}`);
    if (!r.ok) throw new Error(`${n}: ${r.status}`);
    return (await r.json()) as T;
  };
  /** Sekolah dan tempat penting se-Jawa Barat, dimuat di latar belakang supaya peta tidak menunggu. */
  const jabarSiap = (async () => {
    const adaDasar = new Set(tempat.filter((t) => t.sekolahId).map((t) => t.sekolahId));
    const [sekolahJabar, penting] = await Promise.all([
      semuaSekolahJabar().catch(() => [] as SekolahRingkas[]),
      ambilJson<BerkasPenting>('tempat-penting.json').catch(() => null),
    ]);
    const baru: Tempat[] = [];
    for (const s of sekolahJabar) {
      idSekolahJabar.add(s.id);
      if (!adaDasar.has(s.id)) baru.push(sekolahKeTempat(s));
    }
    for (const [n, k, la, lo, w] of penting?.t ?? []) {
      const jenis = penting!.jenis[k];
      const posisi: LatLon = [la / 1e5, lo / 1e5];
      if (!jenis || diCaringin(posisi)) continue; // sekitar Caringin sudah ada di poi.json
      kunciPenting.add(kunciPosisi(n, posisi));
      const t: Tempat = { nama: n, jenis, posisi, desa: w >= 0 ? penting!.wilayah[w] : undefined };
      const kata = kataTempat(jenis, n);
      if (kata) t.kata = kata;
      baru.push(t);
    }
    tempat.push(...baru);
    // Kata pencarian dan kamus disiapkan sedikit demi sedikit, memberi jeda agar peta tetap lancar.
    const jeda = () => new Promise((ok) => setTimeout(ok, 0));
    const siap: { entri: Entri[]; kamus: Kamus } = { entri: [], kamus: new Map() };
    for (let i = 0; i < baru.length; i += POTONGAN) {
      const potong = bangunIndeks(baru.slice(i, i + POTONGAN)).entri;
      siap.entri.push(...potong);
      buatKamus(potong, siap.kamus);
      await jeda();
    }
    kamusDasar ??= buatKamus(entriDasar);
    tempatJabar = baru;
    indeksJabar = siap;
    versiJabar++;
    susunIndeks();
  })().catch(() => undefined);

  // ---------- Ubin tempat ----------
  let daftarUbin: Promise<{ jenis: JenisTempat[]; ada: Set<string> }> | null = null;
  const daftar = () =>
    (daftarUbin ??= ambilJson<{ jenis: JenisTempat[]; ubin: Record<string, number> }>('tempat-jabar.json')
      .then((b) => ({ jenis: b.jenis, ada: new Set(Object.keys(b.ubin)) }))
      .catch(() => {
        daftarUbin = null;
        return { jenis: [] as JenisTempat[], ada: new Set<string>() };
      }));
  const sedangDimuat = new Map<string, Promise<void>>();
  const muatSatu = (kunci: string, jenis: JenisTempat[]): Promise<void> => {
    let p = sedangDimuat.get(kunci);
    if (!p) {
      p = ambilJson<BerkasUbinTempat>(`tempat/${kunci}.json`)
        .then((b) => {
          const isi = uraiUbinTempat(kunci, b, jenis);
          const fitur = isi.map(keFitur);
          const ringkas = fitur.filter((f) => Number(f.properties?.['z'] ?? 99) < ZOOM_RINCI);
          const u: UbinDimuat = { tempat: isi, fitur, ringkas };
          ubinTempat.set(kunci, u);
          // Kata pencarian ubin ini disiapkan sesudah peta selesai menggambar, bukan saat kueri pertama diketik.
          setTimeout(() => {
            const s = saringUbin(u);
            s.kamus ??= buatKamus(s.entri);
          }, 100);
        })
        .finally(() => sedangDimuat.delete(kunci));
      sedangDimuat.set(kunci, p);
    }
    return p;
  };
  const muatUbinTempat = async (kunci: string[], tampil = true, zoom = 20): Promise<boolean> => {
    const { jenis, ada } = await daftar();
    const perlu = kunci.filter((k) => ada.has(k));
    await Promise.all(perlu.filter((k) => !ubinTempat.has(k)).map((k) => muatSatu(k, jenis).catch(() => undefined)));
    // Ubin yang baru dipakai dipindah ke belakang; yang paling lama dibuang bila terlalu banyak.
    for (const k of perlu) {
      const u = ubinTempat.get(k);
      if (!u) continue;
      ubinTempat.delete(k);
      ubinTempat.set(k, u);
    }
    if (!tampil) ubinSekitar = perlu;
    const jaga = new Set([...ubinTampil, ...ubinSekitar, ...perlu]);
    for (const k of ubinTempat.keys()) {
      if (ubinTempat.size <= MAKS_UBIN_TEMPAT) break;
      if (!jaga.has(k)) ubinTempat.delete(k);
    }
    if (!tampil) {
      susunIndeks();
      return false;
    }
    const sebelum = `${rinci}|${ubinTampil.join(',')}`;
    ubinTampil = perlu.filter((k) => ubinTempat.has(k)).sort();
    rinci = zoom >= ZOOM_RINCI;
    susunIndeks();
    return `${rinci}|${ubinTampil.join(',')}` !== sebelum;
  };

  // Tempat di sekitar pengguna ikut pencarian walau peta sedang melihat daerah lain.
  let ubinPengguna = '';
  lokasi.dengar((p) => {
    const k = kunciUbin(p.p);
    if (k === ubinPengguna) return;
    ubinPengguna = k;
    void muatUbinTempat(ubinDalamKotak(p.p[0] - 0.03, p.p[1] - 0.03, p.p[0] + 0.03, p.p[1] + 0.03), false);
  });

  const pantauPeta = (peta: PetaGL) => {
    let giliran = 0;
    const perbarui = () => {
      const urutan = ++giliran;
      const b = peta.getBounds();
      const kunci =
        peta.getZoom() >= ZOOM_UBIN
          ? ubinDalamKotak(b.getSouth(), b.getWest(), b.getNorth(), b.getEast())
          : ([] as string[]);
      void muatUbinTempat(kunci.length <= MAKS_UBIN_TERLIHAT ? kunci : [], true, peta.getZoom()).then((berubah) => {
        if (berubah && urutan === giliran)
          (peta.getSource('tempat') as GeoJSONSource | undefined)?.setData(tempatGeo());
      });
    };
    peta.on('moveend', perbarui);
    perbarui();
  };

  function keFitur(t: Tempat): GeoJSON.Feature {
    const wilayahLabel = ['kota', 'kabupaten', 'kecamatan', 'desa', 'kampung', 'perumahan', 'pesantren'].includes(
      t.jenis,
    );
    const warna = WARNA_KATEGORI[t.jenis];
    const aturan = ATURAN_TITIK[t.jenis] ?? ATURAN_LAIN;
    const nama =
      t.jenis === 'kecamatan'
        ? t.nama.replace(/^Kecamatan /, '')
        : t.jenis === 'kabupaten'
          ? t.nama.replace(/^Kabupaten /, 'Kab. ')
          : t.nama;
    return {
      type: 'Feature' as const,
      properties: {
        nama,
        namaAsli: t.nama,
        jenis: t.jenis,
        prioritas: wilayahLabel ? 10 : aturan.prioritas,
        ...(t.sekolahId ? { sekolahId: t.sekolahId } : {}),
        ...(t.simpananId ? { simpananId: t.simpananId } : {}),
        ...(t.alamat ? { alamat: t.alamat } : {}),
        ...(t.desa ? { desa: t.desa } : {}),
        ...(t.sumber ? { sumber: t.sumber } : {}),
        ...(!wilayahLabel && warna ? { warna, warnaTeks: warna, z: aturan.z, zl: aturan.zl } : {}),
      },
      geometry: { type: 'Point' as const, coordinates: [t.posisi[1], t.posisi[0]] },
    };
  }

  // Titik di peta: tempat sekitar Caringin dan label wilayah (tanpa sekolah/tempat penting se-Jawa Barat, yang
  // baru tampil saat ubinnya dimuat), ditambah ubin tempat yang sedang terlihat.
  const jumlahDasar = tempat.length;
  const tempatGeo = (): GeoJSON.FeatureCollection => ({
    type: 'FeatureCollection',
    features: [
      ...[...tersimpan(), ...tempat.slice(0, jumlahDasar)].filter((t) => t.jenis !== 'jalan').map(keFitur),
      ...ubinTampil.flatMap((k) => (rinci ? ubinTempat.get(k)?.fitur : ubinTempat.get(k)?.ringkas) ?? []),
    ],
  });

  return {
    indeks,
    semua: tempat,
    alamat,
    poligon,
    tempatGeo,
    sekolah,
    muatUbinTempat,
    pantauPeta,
    jabarSiap,
    cari,
  };
}

/** Daratan, pulau, perairan besar, dan jalan utama dari berkas peta (dimuat sekali). */
export async function muatDasar(): Promise<{
  darat: GeoJSON.FeatureCollection;
  pulau: GeoJSON.FeatureCollection;
  air: GeoJSON.FeatureCollection;
  utama: GeoJSON.FeatureCollection;
}> {
  const ambil = async <T>(n: string) => (await (await fetch(`./peta/${n}`)).json()) as T;
  const mutlak = (d: number[], dari = 0): [number, number][] => {
    const h: [number, number][] = [];
    let la = 0;
    let lo = 0;
    for (let i = dari; i + 1 < d.length; i += 2) {
      la = i === dari ? d[i]! : la + d[i]!;
      lo = i === dari ? d[i + 1]! : lo + d[i + 1]!;
      h.push([lo / 1e5, la / 1e5]);
    }
    return h;
  };
  const tutup = (r: [number, number][]) => (r.length ? [...r, r[0]!] : r);
  const [dr, pl, ik] = await Promise.all([
    ambil<{ darat: number[][]; air: number[][][] }>('daratan.json'),
    ambil<{ p: number[][][] }>('pulau.json'),
    ambil<{ r: number[][] }>('ikhtisar.json'),
  ]);
  const fc = (f: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: f });
  const poli = (cincin: number[][]): GeoJSON.Feature => ({
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: cincin.map((r) => tutup(mutlak(r))) },
  });
  return {
    darat: fc(dr.darat.map((r) => poli([r]))),
    pulau: fc(pl.p.map((p) => poli(p))),
    air: fc(dr.air.map((p) => poli(p))),
    utama: fc(
      ik.r.map((r) => ({
        type: 'Feature',
        properties: { k: r[0]! },
        geometry: { type: 'LineString', coordinates: mutlak(r, 1) },
      })),
    ),
  };
}

/** Nama laut, pulau, dan provinsi untuk peta yang diperkecil. */
export const LABEL_LUAS: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: (
    [
      ['Laut Jawa', -5.25, 108.2, 5, 11, true],
      ['Samudra Hindia', -8.6, 107.4, 5, 11, true],
      ['Selat Sunda', -6.05, 105.6, 7, 11, true],
      ['Teluk Jakarta', -5.97, 106.85, 10, 13, true],
      ['Teluk Pelabuhanratu', -7.08, 106.45, 10, 13, true],
      ['Selat Karimata', -2.2, 108.2, 5, 8, true],
      ['Laut Flores', -7.4, 120.5, 5, 8, true],
      ['Laut Natuna', 3.0, 108.0, 5, 8, true],
      ['Sumatra', -2.8, 103.2, 5, 8, false],
      ['Kalimantan', -0.8, 113.6, 5, 8, false],
      ['Sulawesi', -2.3, 120.4, 5, 8, false],
      ['Jawa', -7.35, 110.3, 5, 7, false],
      ['Bali', -8.35, 115.1, 6, 10, false],
      ['Jawa Barat', -7.0, 107.55, 7, 8.5, false],
      ['Banten', -6.45, 106.1, 7, 10, false],
      ['DKI Jakarta', -6.2, 106.83, 7.5, 10, false],
      ['Jawa Tengah', -7.25, 110.0, 7, 10, false],
      ['Lampung', -5.0, 105.2, 7, 10, false],
    ] as [string, number, number, number, number, boolean][]
  ).map(([nama, la, lo, dari, sampai, laut]) => ({
    type: 'Feature',
    properties: { nama, dari, sampai, laut },
    geometry: { type: 'Point', coordinates: [lo, la] },
  })),
};
