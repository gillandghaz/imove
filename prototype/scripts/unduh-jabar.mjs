// SPDX-License-Identifier: GPL-3.0-or-later
// Mengunduh ekstrak OpenStreetMap Pulau Jawa dari Geofabrik (±900 MB, diperbarui setiap hari) ke
// prototype/.cache/java-latest.osm.pbf. Satu berkas siap pakai lebih sopan daripada ratusan kueri besar ke Overpass API.
// Langkah berikutnya: `npm run peta:ekstrak-jabar` (butuh Python dan pyosmium) lalu `npm run peta:jabar`.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tujuan = resolve(akar, '.cache/java-latest.osm.pbf');
const URL_JAWA = 'https://download.geofabrik.de/asia/indonesia/java-latest.osm.pbf';

await mkdir(dirname(tujuan), { recursive: true });
console.log(`Mengunduh ${URL_JAWA} ...`);
// curl menampilkan kemajuan dan bisa melanjutkan unduhan yang terputus (-C -).
const kode = await new Promise((ok) =>
  spawn('curl', ['-L', '-C', '-', '-A', 'imove-peta/1.0', '-o', tujuan, URL_JAWA], { stdio: 'inherit' }).on(
    'close',
    ok,
  ),
);
if (kode !== 0) {
  console.error(`Unduhan gagal (kode ${kode}). Jalankan lagi untuk melanjutkan.`);
  process.exit(1);
}
console.log(`Tersimpan: ${tujuan}`);
