// SPDX-License-Identifier: GPL-3.0-or-later
// Menyusun data/peta/pulau.json: pulau-pulau di luar ekstrak Pulau Jawa (Sumatra, Kalimantan, Bali, Nusa Tenggara,
// Sulawesi, dan sekitarnya) untuk peta ringkas saat diperkecil. Sumbernya poligon daratan sederhana OpenStreetMap
// (osmdata.openstreetmap.de, EPSG:3857), diunduh oleh `npm run peta:unduh-jabar`. Pulau yang berada di dalam batas
// ekstrak Jawa dilewati karena sudah ada lebih rinci di daratan.json.
// Format: { p: [[cincin luar, cincin dalam...], ...] } dengan koordinat delta bilangan bulat ×1e5.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const berkasShp = resolve(akar, '.cache/daratan/simplified-land-polygons-complete-3857/simplified_land_polygons.shp');
const berkasPoly = resolve(akar, '.cache/java.poly');
const keluar = resolve(akar, '../data/peta/pulau.json');

let shp, poly;
try {
  shp = await readFile(berkasShp);
  poly = await readFile(berkasPoly, 'utf8');
} catch {
  console.error('Belum ada poligon daratan atau java.poly di .cache. Jalankan `npm run peta:unduh-jabar` dulu.');
  process.exit(1);
}

/** Wilayah yang disimpan: Indonesia dan sekitarnya (lintang, bujur). */
const [SELATAN, BARAT, UTARA, TIMUR] = [-12, 94, 8, 142];
/** Pulau lebih kecil dari ±3 km tidak terlihat saat peta diperkecil, dilewati. */
const MIN_UKURAN = 2700;
const TOLERANSI = 900; // ±1 km, cukup halus untuk zoom 5–9

const R = 6378137;
const keLintang = (y) => ((2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180) / Math.PI;
const keBujur = (x) => ((x / R) * 180) / Math.PI;

// Batas ekstrak Jawa (format .poly Osmosis): satu cincin bujur-lintang.
const batasJawa = poly
  .split('\n')
  .map((b) => b.trim().split(/\s+/).map(Number))
  .filter((p) => p.length === 2 && p.every(Number.isFinite))
  .map(([lon, lat]) => [lat, lon]);
function dalamJawa(lat, lon) {
  let dalam = false;
  for (let i = 0, j = batasJawa.length - 1; i < batasJawa.length; j = i++) {
    const [yi, xi] = batasJawa[i];
    const [yj, xj] = batasJawa[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}

function sederhanakan(c, toleransi) {
  const n = c.length / 2;
  if (n <= 3) return c;
  const simpan = new Uint8Array(n);
  simpan[0] = simpan[n - 1] = 1;
  const tumpuk = [[0, n - 1]];
  while (tumpuk.length) {
    const [i, j] = tumpuk.pop();
    const ay = c[2 * i],
      ax = c[2 * i + 1],
      by = c[2 * j],
      bx = c[2 * j + 1];
    const dy = by - ay,
      dx = bx - ax;
    const panjang = Math.hypot(dx, dy);
    let maks = -1,
      k = -1;
    for (let m = i + 1; m < j; m++) {
      const py = c[2 * m] - ay,
        px = c[2 * m + 1] - ax;
      const d = panjang ? Math.abs(dx * py - dy * px) / panjang : Math.hypot(px, py);
      if (d > maks) {
        maks = d;
        k = m;
      }
    }
    if (maks > toleransi) {
      simpan[k] = 1;
      tumpuk.push([i, k], [k, j]);
    }
  }
  const h = [];
  for (let m = 0; m < n; m++) if (simpan[m]) h.push(c[2 * m], c[2 * m + 1]);
  return h;
}
const delta = (c) => {
  const d = [c[0], c[1]];
  for (let i = 2; i < c.length; i += 2) d.push(c[i] - c[i - 2], c[i + 1] - c[i - 1]);
  return d;
};

// ---------- Baca shapefile poligon (tipe 5) ----------
const pulau = [];
let dilewatiJawa = 0;
let o = 100;
while (o < shp.length) {
  const panjang = shp.readInt32BE(o + 4) * 2;
  const isi = o + 8;
  o = isi + panjang;
  if (shp.readInt32LE(isi) !== 5) continue;
  const [xMin, yMin, xMax, yMax] = [0, 1, 2, 3].map((i) => shp.readDoubleLE(isi + 4 + i * 8));
  const latMin = keLintang(yMin),
    latMaks = keLintang(yMax),
    lonMin = keBujur(xMin),
    lonMaks = keBujur(xMax);
  if (latMaks < SELATAN || latMin > UTARA || lonMaks < BARAT || lonMin > TIMUR) continue;
  if (dalamJawa((latMin + latMaks) / 2, (lonMin + lonMaks) / 2)) {
    dilewatiJawa++;
    continue;
  }
  const jumlahBagian = shp.readInt32LE(isi + 36);
  const jumlahTitik = shp.readInt32LE(isi + 40);
  const awal = [];
  for (let i = 0; i < jumlahBagian; i++) awal.push(shp.readInt32LE(isi + 44 + i * 4));
  const titik = isi + 44 + jumlahBagian * 4;
  let kini = null;
  for (let b = 0; b < jumlahBagian; b++) {
    const dari = awal[b];
    const sampai = b + 1 < jumlahBagian ? awal[b + 1] : jumlahTitik;
    const c = [];
    let luas = 0;
    let px = 0,
      py = 0;
    for (let i = dari; i < sampai; i++) {
      const x = shp.readDoubleLE(titik + i * 16);
      const y = shp.readDoubleLE(titik + i * 16 + 8);
      if (i > dari) luas += px * y - x * py;
      px = x;
      py = y;
      c.push(Math.round(keLintang(y) * 1e5), Math.round(keBujur(x) * 1e5));
    }
    // Di shapefile, cincin luar searah jarum jam (luas bertanda negatif); cincin dalam berlawanan.
    const luar = luas < 0;
    let s = Infinity,
      u = -Infinity,
      w = Infinity,
      t = -Infinity;
    for (let i = 0; i < c.length; i += 2) {
      s = Math.min(s, c[i]);
      u = Math.max(u, c[i]);
      w = Math.min(w, c[i + 1]);
      t = Math.max(t, c[i + 1]);
    }
    if (u - s < MIN_UKURAN && t - w < MIN_UKURAN) continue;
    const sd = sederhanakan(c, TOLERANSI);
    if (sd.length < 8) continue;
    if (luar) {
      kini = [delta(sd)];
      pulau.push(kini);
    } else if (kini) kini.push(delta(sd));
  }
}

const teks = JSON.stringify({ atribusi: 'Data peta © kontributor OpenStreetMap (ODbL 1.0)', p: pulau });
await writeFile(keluar, teks + '\n');
console.log(
  `Selesai: ${pulau.length} pulau di luar Jawa, ${(teks.length / 1e6).toFixed(2)} MB (${dilewatiJawa} poligon di Jawa dilewati).`,
);
