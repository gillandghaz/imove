// SPDX-License-Identifier: GPL-3.0-or-later
import { tampilBeranda } from './halaman/beranda';
import { tampilDoa } from './halaman/doa';
import { tampilEdukasi } from './halaman/edukasi';
import { tampilKuis } from './halaman/kuis';
import { tampilLainnya } from './halaman/lainnya';
import { tampilPanduan } from './halaman/panduan';
import { tampilPeta } from './halaman/peta';
import { tampilRambu } from './halaman/rambu';

export interface RuteHalaman {
  judul: string;
  /** Item navigasi utama yang ikut menyala. */
  nav: string;
  tampil: (wadah: HTMLElement, param: string[]) => (() => void) | void;
}

export const ruteAplikasi: Record<string, RuteHalaman> = {
  beranda: { judul: 'Beranda', nav: 'beranda', tampil: tampilBeranda },
  peta: { judul: 'Peta Aman', nav: 'peta', tampil: tampilPeta },
  edukasi: { judul: 'Edukasi', nav: 'edukasi', tampil: tampilEdukasi },
  lainnya: { judul: 'Lainnya', nav: 'lainnya', tampil: tampilLainnya },
  panduan: { judul: 'Panduan Lalu Lintas', nav: 'beranda', tampil: tampilPanduan },
  rambu: { judul: 'Kamus Rambu', nav: 'beranda', tampil: tampilRambu },
  kuis: { judul: 'Kuis Seru', nav: 'beranda', tampil: tampilKuis },
  doa: { judul: 'Doa Perjalanan', nav: 'beranda', tampil: tampilDoa },
};

export function cariRute(hash: string): { rute: RuteHalaman; param: string[]; nav: string } {
  const [nama = 'beranda', ...param] = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const rute = ruteAplikasi[nama] ?? ruteAplikasi['beranda']!;
  return { rute, param, nav: rute.nav };
}
