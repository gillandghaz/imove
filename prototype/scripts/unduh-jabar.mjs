// SPDX-License-Identifier: GPL-3.0-or-later
// Mengunduh bahan peta se-Jawa Barat ke prototype/.cache/:
//   java-latest.osm.pbf : ekstrak OpenStreetMap Pulau Jawa dari Geofabrik (±900 MB, diperbarui setiap hari)
//   java.poly           : batas ekstrak tersebut
//   daratan/            : poligon daratan sederhana OpenStreetMap (osmdata.openstreetmap.de) untuk pulau-pulau lain
// Satu berkas siap pakai lebih sopan daripada ratusan kueri besar ke Overpass API.
// Langkah berikutnya: `npm run peta:ekstrak-jabar` (butuh Python dan pyosmium), `npm run peta:jabar`, `npm run peta:pulau`.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = resolve(akar, '.cache');
const jalankan = (perintah, argumen) =>
  new Promise((ok) => spawn(perintah, argumen, { stdio: 'inherit' }).on('close', ok));

const UNDUHAN = [
  ['https://download.geofabrik.de/asia/indonesia/java-latest.osm.pbf', 'java-latest.osm.pbf'],
  ['https://download.geofabrik.de/asia/indonesia/java.poly', 'java.poly'],
  ['https://osmdata.openstreetmap.de/download/simplified-land-polygons-complete-3857.zip', 'daratan/land.zip'],
];

await mkdir(resolve(cache, 'daratan'), { recursive: true });
for (const [url, nama] of UNDUHAN) {
  console.log(`Mengunduh ${url} ...`);
  // curl menampilkan kemajuan dan bisa melanjutkan unduhan yang terputus (-C -).
  const kode = await jalankan('curl', ['-L', '-C', '-', '-A', 'imove-peta/1.0', '-o', resolve(cache, nama), url]);
  if (kode !== 0) {
    console.error(`Unduhan gagal (kode ${kode}). Jalankan lagi untuk melanjutkan.`);
    process.exit(1);
  }
}
// Buka zip: Windows punya tar bawaan yang mengerti zip, sistem lain memakai unzip.
const zip = resolve(cache, 'daratan/land.zip');
const kode =
  process.platform === 'win32'
    ? await jalankan(resolve(process.env['SystemRoot'] ?? 'C:/Windows', 'System32/tar.exe'), [
        '-xf',
        zip,
        '-C',
        resolve(cache, 'daratan'),
      ])
    : await jalankan('unzip', ['-o', '-q', zip, '-d', resolve(cache, 'daratan')]);
if (kode !== 0) {
  console.error('Gagal membuka land.zip.');
  process.exit(1);
}
console.log(`Tersimpan di ${cache}`);
