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

const [
  video,
  kuis,
  rambu,
  panduan,
  doa,
  darurat,
  tips,
  titik,
  sekolah,
  daftarUbin,
  atur,
  poi,
  belum,
  jabar,
  utama,
  daratan,
  pulau,
] = await Promise.all(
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
    'peta/ubin',
    'peta/pengaturan',
    'peta/poi',
    'peta/sekolah-belum-dipetakan',
    'peta/jabar',
    'peta/utama',
    'peta/daratan',
    'peta/pulau',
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
// Ubin jalan se-Jawa Barat: setiap ubin di daftar ada berkasnya, ruasnya utuh, dan titik awalnya di dalam ubin itu.
let jumlahRuas = 0;
const cekRuas = (r, nama, sumber) => {
  cek(Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 0 && r[1] >= 0, `${sumber}: nomor simpang rusak`);
  cek(r.length >= 8 && r.length % 2 === 0, `${sumber}: geometri ruas rusak`);
  cek((r[2] & 7) < 5, `${sumber}: kelas jalan tidak dikenal`);
  cek(r[3] >= -1 && r[3] < nama.length, `${sumber}: indeks nama di luar jangkauan`);
};
for (const k of daftarUbin.ubin) {
  let u;
  try {
    u = await baca(`peta/ubin/${k}.json`);
  } catch {
    cek(false, `ubin ${k}: berkas tidak ada`);
    continue;
  }
  const [i, j] = k.split('_').map(Number);
  for (const r of u.r) {
    cekRuas(r, u.n, `ubin ${k}`);
    cek(Math.floor(r[4] / 5000) === i && Math.floor(r[5] / 5000) === j, `ubin ${k}: ruas di luar ubinnya`);
  }
  jumlahRuas += u.r.length;
}
cek(daftarUbin.ubin.length > 0, 'ubin: daftar ubin kosong');
cek(daratan.darat.length > 0, 'daratan: tidak ada bentuk pulau');
cek(pulau.p.length > 0, 'pulau: tidak ada pulau di luar Jawa');
for (const r of daratan.darat) cek(r.length >= 6 && r.length % 2 === 0, 'daratan: cincin pulau rusak');
for (const r of utama.r) cekRuas(r, utama.n, 'utama');
// Wilayah peta sekolah harus tercakup ubin supaya rute ke sekolah bisa dihitung.
for (const x of sekolah.sekolah.filter((y) => y.caringin && !y.belumDipetakan))
  cek(
    daftarUbin.ubin.includes(`${Math.floor(x.posisi[0] / 0.05)}_${Math.floor(x.posisi[1] / 0.05)}`),
    `sekolah ${x.id}: tidak ada ubin jalan di lokasinya`,
  );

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

// Tempat se-Jawa Barat per ubin (bangun-tempat-jabar.mjs): setiap ubin di daftar ada berkasnya dengan jumlah yang
// sama, jenis dan wilayah dalam jangkauan, posisi di dalam ubinnya, dan tanpa nomor HP di nama atau alamat.
const [daftarTempat, sekolahJabar, penting] = await Promise.all(
  ['peta/tempat-jabar', 'peta/sekolah-jabar', 'peta/tempat-penting'].map((n) => baca(`${n}.json`)),
);
const NOMOR_HP = /(?:\+62|\b0)8\d{2}[\s-]?\d{3,4}[\s-]?\d{3,5}\b/;
const jenisTempat = daftarTempat.jenis;
cek(
  poi.kategori.every((k, i) => jenisTempat[i] === k),
  'tempat-jabar: urutan jenis harus diawali kategori poi.json',
);
cek(jenisTempat.includes('sekolah'), 'tempat-jabar: jenis sekolah tidak ada');
let jumlahTempat = 0;
const idSekolahUbin = new Set();
for (const [k, n] of Object.entries(daftarTempat.ubin)) {
  let u;
  try {
    u = await baca(`peta/tempat/${k}.json`);
  } catch {
    cek(false, `tempat ${k}: berkas tidak ada`);
    continue;
  }
  cek(u.t.length === n, `tempat ${k}: jumlah ${u.t.length}, di daftar ${n}`);
  for (const [nama, j, la, lo, w, al, , id] of u.t) {
    const label = `tempat ${k} "${nama}"`;
    cek(typeof nama === 'string' && nama.length >= 3, `${label}: nama tidak layak`);
    cek(Number.isInteger(j) && j >= 0 && j < jenisTempat.length, `${label}: jenis ${j} tidak ada`);
    cek(
      Number.isInteger(la) && Number.isInteger(lo) && la >= 0 && la < 5000 && lo >= 0 && lo < 5000,
      `${label}: posisi di luar ubin`,
    );
    cek(Number.isInteger(w) && w >= -1 && w < u.w.length, `${label}: indeks wilayah rusak`);
    cek(!NOMOR_HP.test(`${nama} ${al ?? ''}`), `${label}: memuat nomor HP`);
    if (jenisTempat[j] === 'sekolah') cek(typeof id === 'string' && id.length > 0, `${label}: sekolah tanpa id`);
    if (id) {
      cek(!idSekolahUbin.has(id), `${label}: id sekolah ${id} dipakai lebih dari sekali`);
      idSekolahUbin.add(id);
    }
    cek(
      !diDalam([(Number(k.split('_')[0]) * 5000 + la) / 1e5, (Number(k.split('_')[1]) * 5000 + lo) / 1e5]),
      `${label}: sekitar Caringin sudah ada di poi.json/sekolah.json`,
    );
  }
  jumlahTempat += u.t.length;
}
cek(jumlahTempat > 0, 'tempat-jabar: tidak ada tempat');

// Indeks sekolah se-Jawa Barat: id unik, jenjang dan wilayah dalam jangkauan, posisi di kotak Jawa Barat, semua
// sekolah sekitar Caringin ada dengan id yang sama, dan setiap sekolah di ubin ada di indeks.
const idSekolahJabar = new Set();
const diJabar = (la, lo) => la >= -795000 && la <= -575000 && lo >= 10630000 && lo <= 10890000;
for (const [id, nama, j, la, lo, w] of sekolahJabar.s) {
  cek(!idSekolahJabar.has(id), `sekolah-jabar: id "${id}" dipakai lebih dari sekali`);
  idSekolahJabar.add(id);
  cek(
    /^(osm-[nwr]\d+(-\d+)?|ovt-[0-9a-f]{16}|npsn-\d{8}|manual-[a-z0-9-]+)_*$/.test(id),
    `sekolah-jabar: id "${id}" tidak dikenal`,
  );
  cek(typeof nama === 'string' && nama.length >= 2, `sekolah-jabar ${id}: nama kosong`);
  cek(Number.isInteger(j) && j >= 0 && j < sekolahJabar.jenjang.length, `sekolah-jabar ${id}: jenjang rusak`);
  cek(Number.isInteger(w) && w >= -1 && w < sekolahJabar.wilayah.length, `sekolah-jabar ${id}: wilayah rusak`);
  cek(diJabar(la, lo), `sekolah-jabar ${id}: di luar Jawa Barat`);
}
for (const x of sekolah.sekolah)
  cek(idSekolahJabar.has(x.id), `sekolah-jabar: sekolah ${x.id} dari sekolah.json tidak ada`);
for (const id of idSekolahUbin) cek(idSekolahJabar.has(id), `tempat: sekolah ${id} tidak ada di sekolah-jabar.json`);
cek(
  penting.t.every(
    ([n, j, la, lo, w]) =>
      typeof n === 'string' && jenisTempat[j] && diJabar(la, lo) && w >= -1 && w < penting.wilayah.length,
  ),
  'tempat-penting: ada entri rusak',
);

if (salah.length) {
  console.error(`Data tidak valid (${salah.length}):\n  ${salah.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `Data valid: ${video.video.length} video, ${rambu.rambu.length} rambu, ${kuis.soal.length} soal, ${panduan.bab.length} bab, ${doa.doa.length} doa, ${sekolah.sekolah.length} sekolah, ${jumlahRuas} ruas jalan di ${daftarUbin.ubin.length} ubin, ${poi.poi.length} tempat usaha, ${jumlahTempat} tempat se-Jawa Barat di ${Object.keys(daftarTempat.ubin).length} ubin, ${sekolahJabar.s.length} sekolah se-Jawa Barat, ${penting.t.length} tempat penting.`,
);
