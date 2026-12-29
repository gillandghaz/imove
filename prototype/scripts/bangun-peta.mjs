// SPDX-License-Identifier: GPL-3.0-or-later
// Mengubah data OpenStreetMap mentah (.cache/osm-caringin.json) menjadi:
//   data/peta/dasar.json  : jalan, sungai, bangunan, zebra cross (untuk peta offline)
//   data/peta/rute.json   : rute aman hasil pencarian jalur terpendek per moda
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folderPeta = resolve(akar, '../data/peta');
const baca = async (berkas) => JSON.parse(await readFile(berkas, 'utf8'));

let osm;
try {
  osm = await baca(resolve(akar, '.cache/osm-caringin.json'));
} catch {
  console.error('Data mentah belum ada. Jalankan `npm run peta:unduh` dulu.');
  process.exit(1);
}
const rencana = await baca(resolve(folderPeta, 'rencana-rute.json'));

const bulat = (n) => Math.round(n * 1e5) / 1e5;
const titikKe = (p) => [bulat(p.lat), bulat(p.lon)];

const KELAS_JALAN = {
  trunk: 'raya',
  trunk_link: 'raya',
  primary: 'raya',
  primary_link: 'raya',
  motorway: 'tol',
  motorway_link: 'tol',
  secondary: 'sedang',
  secondary_link: 'sedang',
  tertiary: 'sedang',
  tertiary_link: 'sedang',
  unclassified: 'sedang',
  residential: 'kecil',
  living_street: 'kecil',
  service: 'kecil',
  track: 'kecil',
  path: 'setapak',
  footway: 'setapak',
  pedestrian: 'setapak',
  cycleway: 'setapak',
  steps: 'setapak',
};

// Biaya relatif per meter. Infinity = tidak boleh dilewati.
const BIAYA = {
  pejalan: { raya: 2.2, tol: Infinity, sedang: 1.4, kecil: 1, setapak: 1 },
  sepeda: { raya: 1.6, tol: Infinity, sedang: 1.2, kecil: 1, setapak: 1.6 },
};

/** Jarak dua titik [lat, lon] dalam meter (haversine). */
function jarak(a, b) {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

const dasar = { jalan: [], sungai: [], bangunan: [], zebra: [], polisi: [] };
/** @type {Map<number, {pos: number[], tetangga: {ke: number, panjang: number, kelas: string, tangga: boolean}[]}>} */
const graf = new Map();

for (const el of osm.elements) {
  if (el.type === 'node') {
    if (el.tags?.highway === 'crossing') dasar.zebra.push(titikKe(el));
    if (el.tags?.amenity === 'police')
      dasar.polisi.push({ nama: el.tags.name ?? 'Kantor polisi', posisi: titikKe(el) });
    continue;
  }
  const garis = el.geometry.map(titikKe);
  if (el.tags.building) {
    dasar.bangunan.push(garis);
    continue;
  }
  if (el.tags.waterway) {
    dasar.sungai.push({ jenis: el.tags.waterway === 'river' ? 'sungai' : 'kali', c: garis });
    continue;
  }
  const kelas = KELAS_JALAN[el.tags.highway];
  if (!kelas) continue;
  dasar.jalan.push({ k: kelas, ...(kelas === 'raya' ? { n: 'Jl. Raya Ciawi–Sukabumi' } : {}), c: garis });

  const satuArah = el.tags.oneway === 'yes';
  for (let i = 0; i < el.nodes.length; i++) {
    const id = el.nodes[i];
    if (!graf.has(id)) graf.set(id, { pos: garis[i], tetangga: [] });
  }
  for (let i = 1; i < el.nodes.length; i++) {
    const a = el.nodes[i - 1];
    const b = el.nodes[i];
    const panjang = jarak(garis[i - 1], garis[i]);
    const sisi = { panjang, kelas, tangga: el.tags.highway === 'steps', satuArah };
    graf.get(a).tetangga.push({ ke: b, ...sisi });
    graf.get(b).tetangga.push({ ke: a, ...sisi, melawanArah: satuArah });
  }
}

/** Simpul graf terdekat yang boleh dilewati moda tertentu. */
function simpulTerdekat(pos, moda) {
  let terbaik = null;
  let min = Infinity;
  for (const [id, s] of graf) {
    if (!s.tetangga.some((t) => Number.isFinite(BIAYA[moda][t.kelas]))) continue;
    const d = jarak(pos, s.pos);
    if (d < min) {
      min = d;
      terbaik = id;
    }
  }
  return { id: terbaik, selisih: min };
}

/** Dijkstra sederhana dengan antrean prioritas berbasis array terurut. */
function cariJalur(dari, ke, moda) {
  const jarakKe = new Map([[dari, 0]]);
  const asal = new Map();
  const antrean = [[0, dari]];
  const selesai = new Set();
  while (antrean.length) {
    antrean.sort((x, y) => x[0] - y[0]);
    const [biaya, id] = antrean.shift();
    if (selesai.has(id)) continue;
    selesai.add(id);
    if (id === ke) break;
    for (const t of graf.get(id).tetangga) {
      let faktor = BIAYA[moda][t.kelas];
      if (t.tangga && moda === 'sepeda') faktor = Infinity;
      if (t.melawanArah && moda === 'sepeda') faktor = Infinity;
      if (!Number.isFinite(faktor)) continue;
      const baru = biaya + t.panjang * faktor;
      if (baru < (jarakKe.get(t.ke) ?? Infinity)) {
        jarakKe.set(t.ke, baru);
        asal.set(t.ke, { dari: id, sisi: t });
        antrean.push([baru, t.ke]);
      }
    }
  }
  if (!asal.has(ke) && dari !== ke) return null;
  const langkah = [];
  for (let id = ke; id !== dari; id = asal.get(id).dari) langkah.unshift({ id, sisi: asal.get(id).sisi });
  return langkah;
}

const KECEPATAN = { pejalan: 70, sepeda: 200 }; // meter per menit
const hasil = [];

for (const r of rencana.rute) {
  const simpul = r.titik.map((p) => {
    const s = simpulTerdekat(p, r.moda);
    if (s.selisih > 120)
      console.warn(`  ! ${r.id}: titik ${p} berjarak ${Math.round(s.selisih)} m dari jalan terdekat`);
    return s.id;
  });

  const segmen = [];
  let total = 0;
  let panjangRaya = 0;
  let awal = graf.get(simpul[0]).pos;
  for (let i = 1; i < simpul.length; i++) {
    const langkah = cariJalur(simpul[i - 1], simpul[i], r.moda);
    if (!langkah) {
      console.error(`Rute ${r.id} tidak bisa dihubungkan antara titik ${i - 1} dan ${i}.`);
      process.exit(1);
    }
    for (const { id, sisi } of langkah) {
      const status = sisi.kelas === 'raya' ? 'waspada' : 'aman';
      const pos = graf.get(id).pos;
      const terakhir = segmen.at(-1);
      if (terakhir && terakhir.status === status) terakhir.c.push(pos);
      else segmen.push({ status, c: [terakhir ? terakhir.c.at(-1) : awal, pos] });
      total += sisi.panjang;
      if (status === 'waspada') panjangRaya += sisi.panjang;
      awal = pos;
    }
  }

  hasil.push({
    id: r.id,
    nama: r.nama,
    moda: r.moda,
    ringkasan: r.ringkasan,
    jarak: Math.round(total / 10) * 10,
    menit: Math.max(1, Math.round(total / KECEPATAN[r.moda])),
    persenAman: Math.round(((total - panjangRaya) / total) * 100),
    segmen,
  });
  console.log(
    `  ${r.id}: ${Math.round(total)} m, ${Math.round(((total - panjangRaya) / total) * 100)}% di jalan tenang`,
  );
}

const atribusi = 'Data peta © kontributor OpenStreetMap (ODbL 1.0)';
await writeFile(resolve(folderPeta, 'dasar.json'), JSON.stringify({ atribusi, ...dasar }) + '\n');
await writeFile(resolve(folderPeta, 'rute.json'), JSON.stringify({ atribusi, rute: hasil }) + '\n');
console.log(
  `Selesai: ${dasar.jalan.length} jalan, ${dasar.bangunan.length} bangunan, ${dasar.zebra.length} zebra cross, ${hasil.length} rute.`,
);
