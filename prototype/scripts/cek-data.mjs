// SPDX-License-Identifier: GPL-3.0-or-later
// Memeriksa konsistensi isi folder data/ sebelum dibundel.

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = resolve(dirname(fileURLToPath(import.meta.url)), '../../data');
const baca = async (b) => JSON.parse(await readFile(resolve(folder, b), 'utf8'));
const salah = [];
const cek = (syarat, pesan) => syarat || salah.push(pesan);
const unik = (daftar, nama) => {
  const lihat = new Set();
  for (const x of daftar) {
    cek(!lihat.has(x.id), `${nama}: id "${x.id}" dipakai lebih dari sekali`);
    lihat.add(x.id);
  }
};

const [video, kuis, rambu, panduan, doa, darurat, tips, titik, sekolah, jaringan, atur, poi, belum, jabar] =
  await Promise.all(
    [
      'video',
      'kuis',
      'rambu',
      'panduan',
      'doa',
      'darurat',
      'tips',
      'peta/titik',
      'peta/sekolah',
      'peta/jaringan',
      'peta/pengaturan',
      'peta/poi',
      'peta/sekolah-belum-dipetakan',
      'peta/jabar',
    ].map((n) => baca(`${n}.json`)),
  );

const simbolGambar =
  (await readFile(resolve(folder, '../prototype/src/rambu/gambar.ts'), 'utf8'))
    .match(/^\s{2}'?([a-z0-9-]+)'?:/gm)
    ?.map((s) => s.trim().replace(/'|:/g, '')) ?? [];

unik(video.video, 'video');
const topik = new Set(video.topik.map((t) => t.id));
for (const v of video.video) {
  cek(topik.has(v.topik), `video ${v.id}: topik "${v.topik}" tidak ada`);
  cek(Number.isInteger(v.durasi) && v.durasi > 0, `video ${v.id}: durasi harus detik bulat positif`);
  cek(['youtube', 'berkas'].includes(v.sumber?.jenis), `video ${v.id}: sumber.jenis harus youtube atau berkas`);
  if (v.sumber?.jenis === 'youtube') cek(/^[\w-]{11}$/.test(v.sumber.id), `video ${v.id}: id YouTube tidak valid`);
}
cek(
  video.video.some((v) => v.id === video.unggulan),
  'video.unggulan tidak ada di daftar video',
);

unik(rambu.rambu, 'rambu');
const kategori = new Set(rambu.kategori.map((k) => k.id));
for (const r of rambu.rambu) {
  cek(kategori.has(r.kategori), `rambu ${r.id}: kategori "${r.kategori}" tidak ada`);
  cek(simbolGambar.includes(r.simbol), `rambu ${r.id}: simbol "${r.simbol}" belum digambar di gambar.ts`);
}

unik(kuis.soal, 'kuis');
cek(kuis.soal.length >= kuis.jumlahPerPutaran, 'kuis: bank soal lebih sedikit dari jumlah per putaran');
for (const s of kuis.soal) {
  cek(s.pilihan.length >= 2 && s.pilihan.length <= 4, `kuis ${s.id}: harus 2 sampai 4 pilihan`);
  cek(
    Number.isInteger(s.benar) && s.benar >= 0 && s.benar < s.pilihan.length,
    `kuis ${s.id}: indeks jawaban benar di luar pilihan`,
  );
  cek(new Set(s.pilihan).size === s.pilihan.length, `kuis ${s.id}: ada pilihan kembar`);
  if (s.rambu)
    cek(
      rambu.rambu.some((r) => r.id === s.rambu),
      `kuis ${s.id}: rambu "${s.rambu}" tidak ada`,
    );
}

unik(panduan.bab, 'panduan');
unik(doa.doa, 'doa');
for (const d of doa.doa) cek(/[؀-ۿ]/.test(d.arab), `doa ${d.id}: teks arab kosong`);
cek(
  darurat.nomor.some((n) => n.nomor === '112'),
  'darurat: nomor 112 wajib ada',
);
cek(tips.tips.length >= 7, 'tips: minimal 7 supaya tidak berulang dalam seminggu');

const [s, b, u, t] = atur.batas;
const diDalam = ([lat, lon]) => lat >= s && lat <= u && lon >= b && lon <= t;
unik(sekolah.sekolah, 'sekolah');
for (const x of sekolah.sekolah) {
  cek(diDalam(x.posisi), `sekolah ${x.nama}: di luar batas peta`);
  cek(
    x.jenjang.length > 0 && x.jenjang.every((j) => ['smp', 'sma', 'sd'].includes(j)),
    `sekolah ${x.nama}: jenjang tidak dikenal`,
  );
}
cek(
  sekolah.sekolah.some((x) => x.jenjang.includes('smp')) && sekolah.sekolah.some((x) => x.jenjang.includes('sma')),
  'sekolah: harus ada SMP dan SMA',
);
unik(titik.titik, 'titik');
for (const x of titik.titik) cek(diDalam(x.posisi), `titik ${x.id}: di luar batas peta`);
for (const r of jaringan.ruas) {
  cek(r.a < jaringan.simpul && r.b < jaringan.simpul, 'jaringan: indeks simpang di luar jangkauan');
  cek(r.c.length >= 4 && r.c.length % 2 === 0, 'jaringan: geometri ruas rusak');
}

// Tempat usaha: kategori dikenal, desa dalam jangkauan, posisi di dalam kotak peta.
cek(Array.isArray(poi.kategori) && poi.kategori.length > 0, 'poi: daftar kategori kosong');
for (const e of poi.poi) {
  const [nama, k, la, lo, ds] = e;
  cek(typeof nama === 'string' && nama.length >= 3, `poi: nama tidak layak "${nama}"`);
  cek(Number.isInteger(k) && k >= 0 && k < poi.kategori.length, `poi ${nama}: kategori ${k} tidak ada`);
  cek(diDalam([la / 1e5, lo / 1e5]), `poi ${nama}: di luar batas peta`);
  cek(Number.isInteger(ds) && ds >= -1 && ds < poi.desa.length, `poi ${nama}: indeks desa rusak`);
}
unik(belum.sekolah, 'sekolah-belum-dipetakan');
for (const x of belum.sekolah) cek(/^[0-9]{8}$/.test(String(x.npsn)), `sekolah ${x.id}: NPSN harus 8 angka`);
cek(jabar.batas.length > 0 && jabar.tempat.length > 0, 'jabar: batas atau tempat kosong');

if (salah.length) {
  console.error(`Data tidak valid (${salah.length}):\n  ${salah.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `Data valid: ${video.video.length} video, ${rambu.rambu.length} rambu, ${kuis.soal.length} soal, ${panduan.bab.length} bab, ${doa.doa.length} doa, ${sekolah.sekolah.length} sekolah, ${jaringan.ruas.length} ruas jalan, ${poi.poi.length} tempat usaha.`,
);
