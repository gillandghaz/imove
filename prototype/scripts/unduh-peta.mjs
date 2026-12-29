// SPDX-License-Identifier: GPL-3.0-or-later
// Mengunduh data jalan, sungai, dan bangunan di sekitar sekolah dari OpenStreetMap
// (Overpass API) ke prototype/.cache/osm-caringin.json.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pengaturan = JSON.parse(await readFile(resolve(akar, '../data/peta/pengaturan.json'), 'utf8'));
const [selatan, barat, utara, timur] = pengaturan.batas;
const kotak = `(${selatan},${barat},${utara},${timur})`;

const jenisJalan =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|path|footway|pedestrian|cycleway|steps|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';

const kueri = `[out:json][timeout:60];
(
  way["highway"~"^(${jenisJalan})$"]${kotak};
  way["waterway"~"river|stream"]${kotak};
  way["building"]${kotak};
  node["highway"~"crossing|traffic_signals"]${kotak};
  node["amenity"="police"]${kotak};
);
out geom;`;

const jawaban = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'imove-peta/1.0' },
  body: new URLSearchParams({ data: kueri }),
});

if (!jawaban.ok) {
  console.error(`Overpass API menolak permintaan (HTTP ${jawaban.status}). Coba lagi beberapa menit lagi.`);
  process.exit(1);
}

const tujuan = resolve(akar, '.cache/osm-caringin.json');
await mkdir(dirname(tujuan), { recursive: true });
await writeFile(tujuan, await jawaban.text());
console.log(`Tersimpan: ${tujuan}`);
