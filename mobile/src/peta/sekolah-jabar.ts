// SPDX-License-Identifier: GPL-3.0-or-later
// Pencarian sekolah se-Jawa Barat untuk formulir profil dan pengaturan (memilih sekolah), dari indeks
// data/peta/sekolah-jabar.json (OpenStreetMap + Overture Maps, tanpa kembaran). Indeks dimuat sekali saat pertama
// dibutuhkan, bukan dibundel. Bila indeks gagal dimuat, dipakai sekolah sekitar Caringin dari sekolah.json.
import type { LatLon } from '@proto/data/tipe';
import { token } from '@proto/peta/cari';

export interface SekolahRingkas {
  id: string;
  nama: string;
  /** SD, SMP, SMA, SMK, MI, MTs, MA, SLB, PT, ... */
  jenjang: string;
  posisi: LatLon;
  /** Contoh: "Kec. Caringin, Kab. Bogor" */
  wilayah: string;
}

/** Bentuk berkas sekolah-jabar.json: [id, nama, indeks jenjang, lintang×1e5, bujur×1e5, indeks wilayah]. */
export interface BerkasSekolahJabar {
  jenjang: string[];
  wilayah: string[];
  s: [string, string, number, number, number, number][];
}

interface Entri {
  s: SekolahRingkas;
  nama: string[];
  utuh: string;
  lain: string[];
}

interface SekolahLama {
  id: string;
  nama: string;
  jenjang?: string[];
  posisi: LatLon;
  kecamatan?: string;
}

/** Ubah isi berkas menjadi daftar sekolah. */
export function uraiSekolahJabar(b: BerkasSekolahJabar): SekolahRingkas[] {
  return b.s.map(([id, nama, j, la, lo, w]) => ({
    id,
    nama,
    jenjang: b.jenjang[j] ?? '',
    posisi: [la / 1e5, lo / 1e5],
    wilayah: w >= 0 ? (b.wilayah[w] ?? '') : '',
  }));
}

const keEntri = (s: SekolahRingkas): Entri => {
  const nama = token(s.nama);
  return { s, nama, utuh: nama.join(' '), lain: token(`${s.jenjang} ${s.wilayah}`) };
};

let semua: Promise<{ daftar: Entri[]; id: Map<string, SekolahRingkas> }> | null = null;
function muat() {
  semua ??= (async () => {
    let daftar: SekolahRingkas[];
    try {
      const r = await fetch('./peta/sekolah-jabar.json');
      if (!r.ok) throw new Error(String(r.status));
      daftar = uraiSekolahJabar((await r.json()) as BerkasSekolahJabar);
    } catch {
      const m = await import('@data/peta/sekolah.json');
      daftar = ((m.default as unknown as { sekolah: SekolahLama[] }).sekolah ?? []).map((s) => ({
        id: s.id,
        nama: s.nama,
        jenjang: (s.jenjang ?? []).join('/').toUpperCase(),
        posisi: s.posisi,
        wilayah: s.kecamatan ? `Kec. ${s.kecamatan}` : '',
      }));
    }
    return { daftar: daftar.map(keEntri), id: new Map(daftar.map((s) => [s.id, s])) };
  })();
  semua.catch(() => (semua = null));
  return semua;
}

/** Daftar lengkap sekolah se-Jawa Barat (dipakai peta untuk pencarian di seluruh provinsi). */
export async function semuaSekolahJabar(): Promise<SekolahRingkas[]> {
  return (await muat()).daftar.map((e) => e.s);
}

/** Posisi pengguna bila sudah diketahui, untuk mendahulukan sekolah terdekat. Modul lokasi dimuat bila ada. */
let posisi: () => LatLon | null = () => null;
void import('./lokasi').then((m) => (posisi = () => m.lokasi.posisi?.p ?? null)).catch(() => undefined);
/** Untuk uji atau layar yang tahu posisi sendiri. */
export function aturPosisiSekolah(f: () => LatLon | null) {
  posisi = f;
}

function nilaiKata(q: string, daftar: string[]): number {
  let terbaik = 0;
  for (const t of daftar) {
    if (t === q) return 3;
    if (t.startsWith(q)) terbaik = Math.max(terbaik, 2);
    else if (q.length >= 3 && t.includes(q)) terbaik = Math.max(terbaik, 1);
  }
  return terbaik;
}

/**
 * Sekolah yang namanya cocok dengan kueri (semua kata harus ada di nama, jenjang, atau wilayah), paling banyak
 * `batas`. Urutan: kecocokan nama (sama persis, awalan, lalu sebagian), kemudian yang terdekat bila posisi diketahui.
 */
export async function cariSekolahJabar(kueri: string, batas = 20): Promise<SekolahRingkas[]> {
  const q = token(kueri);
  if (!q.length) return [];
  const gabungan = q.join(' ');
  const dekat = posisi();
  const hasil: { s: SekolahRingkas; skor: number; km: number }[] = [];
  for (const e of (await muat()).daftar) {
    let skor = 0;
    let cocok = true;
    for (const kata of q) {
      const n = nilaiKata(kata, e.nama);
      const l = n < 3 ? nilaiKata(kata, e.lain) * 0.6 : 0;
      if (!n && !l) {
        cocok = false;
        break;
      }
      skor += Math.max(n, l);
    }
    if (!cocok) continue;
    if (e.utuh === gabungan) skor += 4;
    else if (e.utuh.startsWith(gabungan)) skor += 2;
    else if (e.utuh.includes(gabungan)) skor += 1;
    const km = dekat ? Math.hypot((e.s.posisi[0] - dekat[0]) * 111, (e.s.posisi[1] - dekat[1]) * 110) : 0;
    // Bonus jarak: sampai 2 poin untuk sekolah yang sangat dekat, habis di ±40 km.
    if (dekat) skor += Math.max(0, 2 - km / 20);
    hasil.push({ s: e.s, skor, km });
  }
  hasil.sort((a, b) => b.skor - a.skor || a.km - b.km || a.s.nama.length - b.s.nama.length);
  return hasil.slice(0, batas).map((h) => h.s);
}

/** Sekolah berdasarkan id (untuk menampilkan sekolah yang tersimpan di profil). */
export async function sekolahDenganId(id: string): Promise<SekolahRingkas | null> {
  return (await muat()).id.get(id) ?? null;
}
