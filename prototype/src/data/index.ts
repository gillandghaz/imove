// SPDX-License-Identifier: GPL-3.0-or-later
// Semua isi aplikasi dibundel saat build, jadi tetap bisa dibuka tanpa internet.

import darurat from '@data/darurat.json';
import doa from '@data/doa.json';
import kuis from '@data/kuis.json';
import panduan from '@data/panduan.json';
import proyek from '@data/proyek.json';
import rambu from '@data/rambu.json';
import tips from '@data/tips.json';
import video from '@data/video.json';
import type { Bab, DataVideo, Doa, Kategori, NomorDarurat, Proyek, Rambu, Soal, Tips } from './tipe';

export const dataVideo = video as unknown as DataVideo;
export const daftarBab = panduan.bab as Bab[];
export const daftarRambu = rambu.rambu as Rambu[];
export const kategoriRambu = rambu.kategori as Kategori[];
export const bankSoal = kuis.soal as Soal[];
export const soalPerPutaran = kuis.jumlahPerPutaran;
export const daftarDoa = doa.doa as Doa[];
export const nomorDarurat = darurat.nomor as NomorDarurat[];
export const langkahDarurat = darurat.langkah;
export const daftarTips = tips.tips as Tips[];
export const infoProyek = proyek as Proyek;
