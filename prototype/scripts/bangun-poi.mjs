// SPDX-License-Identifier: GPL-3.0-or-later
// Menyusun data/peta/poi.json: semua tempat bernama di wilayah peta (warung, minimarket, restoran, toko,
// penginapan, kantor, bengkel, perumahan, dan lainnya) dari dua sumber terbuka:
//   .cache/osm-semua.json          : OpenStreetMap lewat Overpass API (npm run peta:unduh)
//   .cache/overture-place.geojson  : Overture Maps Places (opsional, cara unduh ada di data/README.md)
// Sekolah tidak diambil dari sini karena sudah diurus sekolah.json. Tempat yang sama dari dua sumber
// (nama mirip dan berjarak kurang dari 80 m) hanya disimpan sekali, dengan OpenStreetMap diutamakan.
// Format entri: [nama, indeks kategori, lintang×1e5, bujur×1e5, indeks desa (-1 bila tidak diketahui), alamat?, sumber]
// dengan sumber 0 = OpenStreetMap, 1 = Overture Maps.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  dalamCincin,
  jarak,
  K,
  KATEGORI,
  kategoriAkhir,
  kategoriOsm,
  kategoriOverture,
  mirip,
  namaBuruk,
  normal,
  rapikan,
  SEKOLAH_NAMA,
} from './lib-tempat.mjs';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folderPeta = resolve(akar, '../data/peta');
const baca = async (berkas) => JSON.parse(await readFile(berkas, 'utf8'));
const bulat = (n) => Math.round(n * 1e5);

let osm;
try {
  osm = await baca(resolve(akar, '.cache/osm-semua.json'));
} catch {
  console.error('Belum ada .cache/osm-semua.json. Jalankan `npm run peta:unduh` dulu.');
  process.exit(1);
}
let overture = { features: [] };
try {
  overture = await baca(resolve(akar, '.cache/overture-place.geojson'));
} catch {
  console.warn('  ! .cache/overture-place.geojson belum ada, hanya memakai OpenStreetMap.');
}
const atur = await baca(resolve(folderPeta, 'pengaturan.json'));
const { wilayah } = await baca(resolve(folderPeta, 'wilayah.json'));
const { sekolah } = await baca(resolve(folderPeta, 'sekolah.json'));
const { tempat } = await baca(resolve(folderPeta, 'tempat.json'));

const [selatan, barat, utara, timur] = atur.batas;
const diDalam = ([la, lo]) => la >= selatan && la <= utara && lo >= barat && lo <= timur;

// Desa/kelurahan untuk setiap tempat, dengan uji titik di dalam poligon (koordinat ×1e5).
const desaList = wilayah.filter((w) => w.l === 7);
const namaDesa = desaList.map((w) => w.n);
function desaDari(p) {
  const y = bulat(p[0]);
  const x = bulat(p[1]);
  for (let i = 0; i < desaList.length; i++) {
    let dalam = false;
    for (const c of desaList[i].c) if (dalamCincin(c, y, x)) dalam = !dalam;
    if (dalam) return i;
  }
  return -1;
}

// Indeks ruang sederhana (sel ±110 m) untuk mencari kembaran dengan cepat.
const sel = new Map();
const kunciSel = (p) => `${Math.floor(p[0] / 0.001)}|${Math.floor(p[1] / 0.001)}`;
function tetangga(p) {
  const a = Math.floor(p[0] / 0.001);
  const b = Math.floor(p[1] / 0.001);
  const keluar = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) keluar.push(...(sel.get(`${a + i}|${b + j}`) ?? []));
  return keluar;
}
const daftar = [];
function tambah(t) {
  daftar.push(t);
  const k = kunciSel(t.pos);
  if (!sel.has(k)) sel.set(k, []);
  sel.get(k).push(t);
}
const adaKembar = (nama, pos, batas) => tetangga(pos).some((t) => mirip(t.kunci, nama) && jarak(t.pos, pos) < batas);

// Sekolah dan tempat yang sudah ada di tempat.json tidak perlu diulang.
for (const s of sekolah) tambah({ kunci: normal(s.nama), pos: s.posisi, lama: true });
for (const t of tempat)
  if (t.j !== 'jalan' && t.j !== 'desa') tambah({ kunci: normal(t.n), pos: [t.p[0] / 1e5, t.p[1] / 1e5], lama: true });

// ---------- OpenStreetMap ----------
let dariOsm = 0;
for (const e of osm.elements) {
  const t = e.tags ?? {};
  const pos = e.type === 'node' ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null;
  if (!pos || !diDalam(pos)) continue;
  if (t.place && t.place !== 'neighbourhood') continue;
  const kat = kategoriOsm(t);
  if (!kat) continue;
  const nomor = t['addr:housenumber']?.trim();
  const jalan = t['addr:street']?.trim();
  const nama = rapikan(t.name?.trim() || (t.brand?.trim() ?? '') || (jalan && nomor ? `${jalan} No. ${nomor}` : ''));
  if (!nama || namaBuruk(nama) || SEKOLAH_NAMA.test(nama)) continue;
  const kunci = normal(nama);
  if (adaKembar(kunci, pos, 60)) continue;
  const alamat = [
    jalan && (nomor ? `${jalan} No. ${nomor}` : jalan),
    t['addr:block'] && `Blok ${t['addr:block']}`,
    t['addr:place'] || t['addr:hamlet'],
  ]
    .filter(Boolean)
    .join(', ');
  tambah({
    kunci,
    pos,
    nama,
    kat: kategoriAkhir(nama, kat),
    alamat: alamat && alamat !== nama ? alamat : '',
    sumber: 0,
  });
  dariOsm++;
}

// ---------- Overture Maps ----------
const AMBANG_YAKIN = 0.55;
let dariOverture = 0;
let kembarOverture = 0;
for (const f of overture.features) {
  const p = f.properties ?? {};
  if ((p.confidence ?? 0) < AMBANG_YAKIN || f.geometry?.type !== 'Point') continue;
  const [lon, lat] = f.geometry.coordinates;
  const pos = [lat, lon];
  if (!diDalam(pos)) continue;
  const kat = kategoriOverture(p);
  if (!kat) continue;
  const nama = rapikan(p.names?.primary ?? '');
  if (!nama || namaBuruk(nama)) continue;
  if (/^(sd|mi|smp|mts|sma|ma|smk|sdn|smpn|sman|smkn|tk|paud)\b/i.test(nama)) continue;
  const kunci = normal(nama);
  if (adaKembar(kunci, pos, 80)) {
    kembarOverture++;
    continue;
  }
  const a = p.addresses?.[0];
  const alamat = a?.freeform && normal(a.freeform) !== kunci ? a.freeform.trim() : '';
  tambah({ kunci, pos, nama, kat: kategoriAkhir(nama, kat), alamat, sumber: 1 });
  dariOverture++;
}

const poi = daftar
  .filter((t) => !t.lama)
  .map((t) => {
    const e = [t.nama, K[t.kat], bulat(t.pos[0]), bulat(t.pos[1]), desaDari(t.pos)];
    if (t.alamat || t.sumber) e.push(t.alamat);
    if (t.sumber) e.push(t.sumber);
    return e;
  })
  .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'id'));

const ATRIBUSI =
  'Data tempat © kontributor OpenStreetMap (ODbL 1.0) dan Overture Maps Foundation (CDLA Permissive 2.0, ODbL untuk bagian dari OSM)';
await writeFile(
  resolve(folderPeta, 'poi.json'),
  JSON.stringify({ atribusi: ATRIBUSI, kategori: KATEGORI, desa: namaDesa, poi }) + '\n',
);

const perKategori = KATEGORI.map((k, i) => `${k} ${poi.filter((e) => e[1] === i).length}`).join(', ');
console.log(
  `Selesai: ${poi.length} tempat (${dariOsm} dari OSM, ${dariOverture} dari Overture, ${kembarOverture} kembar dilewati).`,
);
console.log(`  ${perKategori}`);
