// SPDX-License-Identifier: GPL-3.0-or-later
// Mengunduh data OpenStreetMap untuk satu kecamatan lewat Overpass API ke prototype/.cache/:
//   osm-jalan.json   : jalan, sungai, zebra cross, lampu lalu lintas, kantor polisi (dalam kotak batas)
//   osm-sekolah.json : semua sekolah di dalam kotak batas (kecamatan dan sekitarnya)
//   osm-fasilitas.json : masjid, fasilitas kesehatan, polisi, pasar, SPBU, dan halte
//   osm-tempat.json  : nama desa, kampung, dan lingkungan (untuk pencarian alamat)
//   osm-wilayah.json : batas kabupaten, kecamatan, dan desa (untuk alamat lengkap)
//   osm-semua.json   : semua tempat bernama dan beralamat (toko, warung, restoran, kantor, perumahan, dll.)
//   osm-batas.json   : garis batas kecamatan
// Tempat dari Overture Maps (opsional, lihat data/README.md) diunduh terpisah ke .cache/overture-place.geojson.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const atur = JSON.parse(await readFile(resolve(akar, '../data/peta/pengaturan.json'), 'utf8'));
const [selatan, barat, utara, timur] = atur.batas;
const kotak = `(${selatan},${barat},${utara},${timur})`;

const jenisJalan =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|path|footway|pedestrian|cycleway|steps|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';

const KUERI = {
  'osm-jalan.json': `[out:json][timeout:180];(
    way["highway"~"^(${jenisJalan})$"]${kotak};
    way["waterway"="river"]${kotak};
    node["highway"~"^(crossing|traffic_signals)$"]${kotak};
    node["amenity"="police"]${kotak};
  );out geom;`,
  'osm-sekolah.json': `[out:json][timeout:120];nwr["amenity"="school"]${kotak};out center tags;`,
  'osm-fasilitas.json': `[out:json][timeout:120];(
    nwr["amenity"~"^(place_of_worship|hospital|clinic|doctors|police|marketplace|fuel|bus_station)$"]${kotak};
    node["highway"="bus_stop"]${kotak};
  );out center tags;`,
  'osm-tempat.json': `[out:json][timeout:120];(
    node["place"~"^(village|hamlet|neighbourhood|suburb|locality|isolated_dwelling|town)$"]${kotak};
    rel["boundary"="administrative"]["admin_level"="7"]${kotak};
  );out tags center;`,
  'osm-semua.json': `[out:json][timeout:300];(
    nwr["name"][!"highway"][!"boundary"][!"route"][!"waterway"][!"type"]${kotak};
    nwr["addr:housenumber"]${kotak};
    nwr["addr:street"]${kotak};
  );out tags center;`,
  'osm-wilayah.json': `[out:json][timeout:180];rel["boundary"="administrative"]["admin_level"~"^(5|6|7)$"]${kotak};out geom;`,
  // Seluruh Jawa Barat: hanya untuk pencarian nama tempat dan alamat, bukan untuk rute.
  'osm-jabar-batas.json': `[out:json][timeout:400];area["name"="Jawa Barat"]["admin_level"="4"]->.a;rel(area.a)["boundary"="administrative"]["admin_level"~"^(5|6)$"];out geom;`,
  'osm-jabar-tempat.json': `[out:json][timeout:300];area["name"="Jawa Barat"]["admin_level"="4"]->.a;node(area.a)["place"~"^(city|town|village|suburb)$"]["name"];out;`,
  'osm-batas.json': `[out:json][timeout:60];rel(${atur.relasiOsm});out geom;`,
};

await mkdir(resolve(akar, '.cache'), { recursive: true });
for (const [berkas, kueri] of Object.entries(KUERI)) {
  const jawaban = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'imove-peta/1.0' },
    body: new URLSearchParams({ data: kueri }),
  });
  if (!jawaban.ok) {
    console.error(`Overpass API menolak ${berkas} (HTTP ${jawaban.status}). Coba lagi beberapa menit lagi.`);
    process.exit(1);
  }
  await writeFile(resolve(akar, '.cache', berkas), await jawaban.text());
  console.log(`Tersimpan: .cache/${berkas}`);
}
