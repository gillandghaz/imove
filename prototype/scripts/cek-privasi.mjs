// SPDX-License-Identifier: GPL-3.0-or-later
// Memastikan repositori dan hasil build tidak memuat data pribadi:
// path folder pengguna (Windows/macOS/Linux) dan alamat email selain email noreply/contoh.
// Dipakai di CI dan boleh dijalankan lokal: `npm run cek-privasi`.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akarRepo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const POLA = [
  {
    nama: 'path folder pengguna Windows',
    re: /\b[A-Za-z]:[\\/]{1,2}(?:Users|Documents and Settings)[\\/]{1,2}[^\\/\s"'`<>]+/g,
  },
  { nama: 'path folder pengguna macOS/Linux', re: /(?<![\w.])\/(?:Users|home)\/[a-z0-9._-]+\//gi },
  { nama: 'alamat email', re: /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi },
];

const EMAIL_BOLEH = [
  /@users\.noreply\.github\.com$/i,
  /@example\.(?:com|org|net)$/i,
  /^noreply@/i,
  /^git@github\.com$/i,
  // Nama berkas gambar retina iOS (AppIcon-512@2x.png), bukan email.
  /@[1-3]x\.(?:png|jpe?g)$/i,
];
const LEWATI = [
  /^LICENSE$/,
  /\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|otf|mp4|webm|zip|exe|msi)$/i,
  /(?:^|\/)package-lock\.json$/,
];

function berkasGit() {
  const keluar = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: akarRepo,
  });
  return keluar.toString('utf8').split('\0').filter(Boolean);
}

function berkasFolder(folder) {
  if (!existsSync(folder)) return [];
  const hasil = [];
  for (const nama of readdirSync(folder)) {
    const p = join(folder, nama);
    if (statSync(p).isDirectory()) hasil.push(...berkasFolder(p));
    else hasil.push(relative(akarRepo, p).replaceAll('\\', '/'));
  }
  return hasil;
}

const daftar = [
  ...new Set([
    ...berkasGit(),
    ...berkasFolder(join(akarRepo, 'prototype/dist')),
    ...berkasFolder(join(akarRepo, 'mobile/dist')),
  ]),
];
const temuan = [];

for (const berkas of daftar) {
  if (LEWATI.some((re) => re.test(berkas))) continue;
  const lengkap = join(akarRepo, berkas);
  if (!existsSync(lengkap)) continue;
  const isi = readFileSync(lengkap, 'utf8');
  for (const { nama, re } of POLA) {
    for (const m of isi.matchAll(re)) {
      if (nama === 'alamat email' && EMAIL_BOLEH.some((b) => b.test(m[0]))) continue;
      const baris = isi.slice(0, m.index).split('\n').length;
      temuan.push(`${berkas}:${baris}  ${nama}: ${m[0]}`);
    }
  }
}

if (temuan.length) {
  console.error(`Ditemukan ${temuan.length} kemungkinan data pribadi:\n  ${temuan.join('\n  ')}`);
  console.error('\nHapus atau ganti dengan contoh umum, lalu jalankan lagi.');
  process.exit(1);
}
console.log(`Bersih: ${daftar.length} berkas diperiksa, tidak ada path pengguna atau email pribadi.`);
