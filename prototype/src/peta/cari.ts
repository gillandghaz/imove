// SPDX-License-Identifier: GPL-3.0-or-later
// Pencarian alamat offline: sekolah, jalan, desa, kampung, fasilitas umum, toko, warung, dan tempat tersimpan.
// Toleran terhadap huruf besar-kecil, singkatan (jl, gg, sdn), angka Romawi (II = 2), dan salah ketik kecil.

import type { LatLon } from '../data/tipe';

export type JenisTempat =
  | 'sekolah'
  | 'jalan'
  | 'desa'
  | 'kampung'
  | 'perumahan'
  | 'pesantren'
  | 'ibadah'
  | 'kesehatan'
  | 'polisi'
  | 'pasar'
  | 'spbu'
  | 'halte'
  | 'kota'
  | 'kecamatan'
  | 'kabupaten'
  | 'makan'
  | 'belanja'
  | 'penginapan'
  | 'keuangan'
  | 'pemerintahan'
  | 'pendidikan'
  | 'wisata'
  | 'otomotif'
  | 'jasa'
  | 'olahraga'
  | 'transportasi'
  | 'alam'
  | 'lain'
  | 'simpanan';

export interface Tempat {
  nama: string;
  jenis: JenisTempat;
  posisi: LatLon;
  /** Desa terdekat, untuk membedakan tempat bernama sama. */
  desa?: string;
  /** Diisi bila tempat ini sekolah. */
  sekolahId?: string;
  /** Alamat dari sumber data atau catatan pengguna, misalnya "Perum Griya Blok C No. 5". */
  alamat?: string;
  /** Kata tambahan yang ikut dicari tetapi tidak ditampilkan, misalnya "minimarket". */
  kata?: string;
  /** Id tempat tersimpan milik pengguna. */
  simpananId?: string;
  /** 1 bila data dari Overture Maps (perlu atribusi berbeda). */
  sumber?: number;
}

interface Entri extends Tempat {
  token: string[];
  /** Kata dari alamat: ikut dicari, tetapi nilainya lebih rendah daripada nama. */
  tokenAlamat: string[];
  utuh: string;
}

export interface Indeks {
  entri: Entri[];
}

const SINGKATAN: Record<string, string[]> = {
  jl: ['jalan'],
  jln: ['jalan'],
  gg: ['gang'],
  kp: ['kampung'],
  kmp: ['kampung'],
  ds: ['desa'],
  kec: ['kecamatan'],
  perum: ['perumahan'],
  mesjid: ['masjid'],
  sdn: ['sd', 'negeri'],
  smpn: ['smp', 'negeri'],
  sman: ['sma', 'negeri'],
  smkn: ['smk', 'negeri'],
  mtsn: ['mts', 'negeri'],
  smps: ['smp', 'swasta'],
  smas: ['sma', 'swasta'],
  smks: ['smk', 'swasta'],
  pkm: ['puskesmas'],
  rs: ['rumah', 'sakit'],
};

const ROMAWI: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
};

const BOBOT_JENIS: Partial<Record<JenisTempat, number>> = {
  simpanan: 2,
  sekolah: 0.6,
  kota: 0.55,
  kabupaten: 0.55,
  kecamatan: 0.5,
  desa: 0.5,
  jalan: 0.35,
  kampung: 0.3,
};

/** Huruf kecil, tanpa tanda baca dan diakritik, singkatan diperluas, angka Romawi jadi angka. */
export function token(teks: string): string[] {
  const dasar = teks
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!dasar) return [];
  return dasar.split(' ').flatMap((t) => SINGKATAN[t] ?? [ROMAWI[t] ?? t]);
}

/** Jarak Levenshtein dengan batas: berhenti lebih awal bila melebihi `maks`. */
function beda(a: string, b: string, maks: number): number {
  if (Math.abs(a.length - b.length) > maks) return maks + 1;
  let sebelum = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const kini = [i];
    let terkecil = i;
    for (let j = 1; j <= b.length; j++) {
      const n = Math.min(sebelum[j]! + 1, kini[j - 1]! + 1, sebelum[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      kini.push(n);
      terkecil = Math.min(terkecil, n);
    }
    if (terkecil > maks) return maks + 1;
    sebelum = kini;
  }
  return sebelum[b.length]!;
}

export function bangunIndeks(tempat: Tempat[]): Indeks {
  return {
    entri: tempat.map((t) => ({
      ...t,
      token: [...new Set(token(`${t.nama} ${t.desa ?? ''} ${t.kata ?? ''}`))],
      tokenAlamat: [...new Set(token(t.alamat ?? ''))],
      utuh: token(t.nama).join(' '),
    })),
  };
}

function nilaiToken(q: string, t: string): number {
  if (q === t) return 3;
  if (t.startsWith(q)) return 2;
  if (q.length >= 3 && t.includes(q)) return 1;
  if (q.length >= 4 && beda(q, t.slice(0, q.length + 1), 1) <= 1) return 0.6;
  return 0;
}

/** Hasil pencarian terurut dari yang paling cocok. Semua kata kueri harus cocok dengan salah satu kata tempat. */
export function cariTempat(indeks: Indeks, kueri: string, batas = 8, dekat?: LatLon): Tempat[] {
  const q = token(kueri);
  if (!q.length) return [];
  const gabungan = q.join(' ');
  const hasil: { e: Entri; skor: number }[] = [];
  for (const e of indeks.entri) {
    let skor = 0;
    let cocok = true;
    for (const kata of q) {
      let terbaik = 0;
      for (const t of e.token) terbaik = Math.max(terbaik, nilaiToken(kata, t));
      if (terbaik < 2) for (const t of e.tokenAlamat) terbaik = Math.max(terbaik, nilaiToken(kata, t) * 0.5);
      if (!terbaik) {
        cocok = false;
        break;
      }
      skor += terbaik;
    }
    if (!cocok) continue;
    if (e.utuh.startsWith(gabungan)) skor += 2;
    else if (e.utuh.includes(gabungan)) skor += 1;
    skor += BOBOT_JENIS[e.jenis] ?? 0.2;
    if (dekat) {
      const km = Math.hypot((e.posisi[0] - dekat[0]) * 111, (e.posisi[1] - dekat[1]) * 110);
      skor += Math.max(0, 0.5 - km / 20);
    }
    hasil.push({ e, skor });
  }
  hasil.sort((a, b) => b.skor - a.skor || a.e.nama.length - b.e.nama.length);
  // Jalan panjang tersimpan beberapa kali per daerah; tampilkan sekali per nama dan desa.
  const lihat = new Set<string>();
  const keluar: Tempat[] = [];
  for (const { e } of hasil) {
    const kunci = `${e.jenis}|${e.nama}|${e.desa ?? ''}`;
    if (lihat.has(kunci)) continue;
    lihat.add(kunci);
    const { token: _t, tokenAlamat: _a, utuh: _u, ...t } = e;
    void _t;
    void _a;
    void _u;
    keluar.push(t);
    if (keluar.length >= batas) break;
  }
  return keluar;
}

export const NAMA_JENIS: Record<JenisTempat, string> = {
  sekolah: 'Sekolah',
  jalan: 'Jalan',
  desa: 'Desa',
  kampung: 'Kampung',
  perumahan: 'Perumahan',
  pesantren: 'Pesantren',
  ibadah: 'Tempat ibadah',
  kesehatan: 'Kesehatan',
  polisi: 'Polisi',
  pasar: 'Pasar',
  spbu: 'SPBU',
  halte: 'Halte',
  kota: 'Kota',
  kecamatan: 'Kecamatan',
  kabupaten: 'Kabupaten/kota',
  makan: 'Makan dan minum',
  belanja: 'Toko',
  penginapan: 'Penginapan',
  keuangan: 'Bank dan ATM',
  pemerintahan: 'Kantor layanan umum',
  pendidikan: 'Pendidikan',
  wisata: 'Wisata dan taman',
  otomotif: 'Kendaraan',
  jasa: 'Jasa dan usaha',
  olahraga: 'Olahraga',
  transportasi: 'Transportasi',
  alam: 'Alam',
  lain: 'Tempat',
  simpanan: 'Tempat tersimpan',
};

/** Kata yang biasa diketik orang untuk mencari tempat sejenis, misalnya "warung" untuk tempat makan. */
export const KATA_JENIS: Partial<Record<JenisTempat, string>> = {
  makan: 'tempat makan minum kuliner restoran warung',
  belanja: 'toko belanja',
  penginapan: 'penginapan hotel menginap',
  keuangan: 'bank atm uang',
  pemerintahan: 'kantor pemerintah layanan',
  otomotif: 'kendaraan bengkel',
  kesehatan: 'kesehatan berobat',
  ibadah: 'ibadah',
  wisata: 'wisata taman rekreasi',
  olahraga: 'olahraga lapangan',
};
