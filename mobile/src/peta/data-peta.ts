// SPDX-License-Identifier: GPL-3.0-or-later
// Data peta di utas tampilan: tempat untuk pencarian dan label, batas wilayah untuk alamat dan sorotan, serta
// daratan, perairan, dan jalan utama sebagai GeoJSON. Semua dari berkas iMove sendiri.

import type { LatLon, Sekolah } from '@proto/data/tipe';
import { bangunPencariAlamat, cariWilayah, susunAlamat, type DataWilayah, type Pencari } from '@proto/peta/alamat';
import { bangunIndeks, KATA_JENIS, type Indeks, type JenisTempat, type Tempat } from '@proto/peta/cari';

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
}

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
  const [tm, sk, fs, wl, jb, pm] = await Promise.all([
    import('@data/peta/tempat.json'),
    import('@data/peta/sekolah.json'),
    import('@data/peta/fasilitas.json'),
    import('@data/peta/wilayah.json'),
    import('@data/peta/jabar.json'),
    import('@data/peta/poi.json'),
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

  const tempatGeo = (): GeoJSON.FeatureCollection => ({
    type: 'FeatureCollection',
    features: [...tersimpan(), ...tempat]
      .filter((t) => t.jenis !== 'jalan')
      .map((t) => {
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
      }),
  });

  return { indeks: bangunIndeks([...tempat]), semua: tempat, alamat, poligon, tempatGeo, sekolah };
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
