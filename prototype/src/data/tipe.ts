// SPDX-License-Identifier: GPL-3.0-or-later
// Tipe untuk file JSON di folder data/ (dipakai bersama oleh prototipe dan aplikasi final).

export type Warna = 'hijau' | 'kuning' | 'merah' | 'biru';
export type Moda = 'pejalan' | 'sepeda';
export type LatLon = [number, number];

export interface Topik {
  id: string;
  nama: string;
  warna: Warna;
}

export type SumberVideo = { jenis: 'youtube'; id: string } | { jenis: 'berkas'; berkas: string; gambar?: string };

export interface Video {
  id: string;
  topik: string;
  judul: string;
  kanal: string;
  durasi: number;
  sumber: SumberVideo;
}

export interface DataVideo {
  topik: Topik[];
  unggulan: string;
  video: Video[];
}

export interface Bab {
  id: string;
  judul: string;
  ringkas: string;
  warna: Warna;
  langkah: string[];
  ingat: string[];
  dasar: string;
}

export type KategoriRambu = 'peringatan' | 'larangan' | 'perintah' | 'petunjuk';

export interface Rambu {
  id: string;
  kategori: KategoriRambu;
  simbol: string;
  bentuk?: 'segi-delapan' | 'cakram-merah';
  nama: string;
  arti: string;
  sikap: string;
}

export interface Kategori {
  id: KategoriRambu;
  nama: string;
  bentuk: string;
  arti: string;
}

export interface Soal {
  id: string;
  tanya: string;
  pilihan: string[];
  benar: number;
  penjelasan: string;
  rambu?: string;
}

export interface Doa {
  id: string;
  judul: string;
  kapan: string;
  arab: string;
  latin: string;
  arti: string;
  sumber: string;
}

export interface NomorDarurat {
  nomor: string;
  nama: string;
  keterangan: string;
  tingkat?: 'utama';
}

export interface Tips {
  judul: string;
  isi: string;
}

export interface Proyek {
  judul: string;
  program: string;
  masalah: string;
  tujuan: string[];
  caraPakai: { judul: string; isi: string }[];
}

export interface PengaturanPeta {
  nama: string;
  relasiOsm: number;
  pusat: LatLon;
  zoom: number;
  batas: [number, number, number, number];
}

export type Jenjang = 'smp' | 'sma' | 'sd';

export interface Sekolah {
  id: string;
  nama: string;
  jenjang: Jenjang[];
  posisi: LatLon;
  /** Jarak ke Jalan Raya terdekat, dalam meter. */
  jarakRaya: number;
  /** Berada di dalam batas Kecamatan Caringin. */
  caringin: boolean;
  /** Diisi bila sekolah belum ada di OpenStreetMap dan ditambahkan manual. */
  sumber?: string;
  /** Sekolah resmi yang lokasinya belum dipetakan: posisi hanya perkiraan, tidak bisa dibuatkan rute. */
  belumDipetakan?: boolean;
  alamat?: string;
  npsn?: string;
}

export interface TitikRawan {
  id: string;
  nama: string;
  tingkat: 'bahaya' | 'waspada';
  posisi: LatLon;
  masalah: string;
  saran: string;
  moda: Moda[];
}
