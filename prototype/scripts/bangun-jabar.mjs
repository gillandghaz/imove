// SPDX-License-Identifier: GPL-3.0-or-later
// Mengolah jaringan jalan seluruh Jawa Barat (.cache/jabar/jalan.ndjson dari `npm run peta:ekstrak-jabar`) menjadi:
//   data/peta/ubin/<lintang>_<bujur>.json : semua jalan dalam satu ubin 0,05° (±5,5 km), dimuat bila dibutuhkan,
//                                           beserta zebra cross, lampu lalu lintas, dan sungai
//   data/peta/utama.json                  : jalan utama (trunk sampai tertiary) se-Jawa Barat untuk rute jarak jauh
//   data/peta/ikhtisar.json               : jalan utama yang sangat disederhanakan, untuk peta ringkas saat jauh
//   data/peta/daratan.json                : bentuk pulau (dari garis pantai) dan danau/waduk besar untuk peta ringkas
// Ruas dipecah di setiap simpang. Simpang diberi nomor global yang sama di semua berkas, jadi ubin dan jalan utama
// bisa digabung menjadi satu graf di aplikasi.
//
// Format ruas: [simpul a, simpul b, bendera, indeks nama (-1 bila tanpa nama), lintang0, bujur0, Δlintang, Δbujur, ...]
// dengan koordinat bilangan bulat derajat × 100000 dan bendera = kelas (bit 0–2) | satu arah (8) | tangga (16) | utama (32).
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const berkasMentah = process.env.BERKAS_JABAR ?? resolve(akar, '.cache/jabar/jalan.ndjson');
const folderPeta = resolve(akar, '../data/peta');
const folderUbin = resolve(folderPeta, 'ubin');

try {
  await stat(berkasMentah);
} catch {
  console.error(
    'Belum ada .cache/jabar/jalan.ndjson. Jalankan `npm run peta:unduh-jabar` lalu `npm run peta:ekstrak-jabar`.',
  );
  process.exit(1);
}
/** Baca ekstrak baris demi baris supaya tidak perlu memuat berkas ratusan MB sekaligus. */
async function* elemen() {
  const baris = createInterface({ input: createReadStream(berkasMentah, 'utf8'), crlfDelay: Infinity });
  for await (const b of baris) if (b) yield JSON.parse(b);
}

// Batas kabupaten/kota Jawa Barat (sudah disederhanakan) untuk membuang jalan di provinsi tetangga.
const kabupaten = JSON.parse(await readFile(resolve(folderPeta, 'jabar.json'), 'utf8')).batas.filter((w) => w.l === 5);
const kotakKab = kabupaten.map((w) => {
  let s = Infinity,
    u = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const c of w.c)
    for (let i = 0; i < c.length; i += 2) {
      s = Math.min(s, c[i]);
      u = Math.max(u, c[i]);
      b = Math.min(b, c[i + 1]);
      t = Math.max(t, c[i + 1]);
    }
  return [s, b, u, t];
});
function dalamCincin(c, y, x) {
  let dalam = false;
  for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
    const yi = c[i],
      xi = c[i + 1],
      yj = c[j],
      xj = c[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}
const ingatJabar = new Map();
/** Apakah titik (×1e5) berada di Jawa Barat. Hasil diingat per sel ±550 m supaya cepat. */
function diJabar(y, x) {
  const k = `${Math.round(y / 500)}_${Math.round(x / 500)}`;
  let h = ingatJabar.get(k);
  if (h === undefined) {
    const cy = Math.round(y / 500) * 500,
      cx = Math.round(x / 500) * 500;
    h = kabupaten.some((w, i) => {
      const [s, b, u, t] = kotakKab[i];
      if (cy < s || cy > u || cx < b || cx > t) return false;
      let dalam = false;
      for (const c of w.c) if (dalamCincin(c, cy, cx)) dalam = !dalam;
      return dalam;
    });
    ingatJabar.set(k, h);
  }
  return h;
}

const KELAS = ['raya', 'tol', 'sedang', 'kecil', 'setapak'];
const KELAS_JALAN = {
  trunk: 0,
  trunk_link: 0,
  primary: 0,
  primary_link: 0,
  motorway: 1,
  motorway_link: 1,
  secondary: 2,
  secondary_link: 2,
  tertiary: 2,
  tertiary_link: 2,
  unclassified: 2,
  residential: 3,
  living_street: 3,
  service: 3,
  track: 3,
  path: 4,
  footway: 4,
  pedestrian: 4,
  cycleway: 4,
  steps: 4,
};
/** Jalan yang ikut jaringan jalan utama (rute jarak jauh dan ikhtisar). Jalan tol ikut digambar, tetapi tidak dilewati rute. */
const UTAMA = new Set([
  'motorway',
  'motorway_link',
  'trunk',
  'trunk_link',
  'primary',
  'primary_link',
  'secondary',
  'secondary_link',
  'tertiary',
  'tertiary_link',
]);

/** Ubin 0,05°: indeks = floor(derajat / 0,05). */
const kunciUbin = (lat, lon) => `${Math.floor(lat / 5000)}_${Math.floor(lon / 5000)}`;

/** Douglas-Peucker pada pasangan bilangan bulat (satuan ±1,1 m). Titik pertama dan terakhir selalu tetap. */
function sederhanakan(c, toleransi) {
  const n = c.length / 2;
  if (n <= 2) return c;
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
  const keluar = [];
  for (let m = 0; m < n; m++) if (simpan[m]) keluar.push(c[2 * m], c[2 * m + 1]);
  return keluar;
}
const delta = (c) => {
  // Daftar kosong tetap kosong (dulu menjadi [null, null] dan terbaca sebagai titik di 0,0).
  if (c.length < 2) return [];
  const d = [c[0], c[1]];
  for (let i = 2; i < c.length; i += 2) d.push(c[i] - c[i - 2], c[i + 1] - c[i - 1]);
  return d;
};

// ---------- Tahap 1: hitung pemakaian setiap node untuk menemukan simpang ----------
console.log('Tahap 1: mencari simpang...');
let id = new Float64Array(1 << 22);
let isi = 0;
const dorong = (x) => {
  if (isi === id.length) {
    const baru = new Float64Array(id.length * 2);
    baru.set(id);
    id = baru;
  }
  id[isi++] = x;
};
/** Jalan dipakai bila salah satu ujungnya di Jawa Barat (jalan perbatasan tetap tersambung). */
const dipakai = (e) => diJabar(e.c[0], e.c[1]) || diJabar(e.c.at(-2), e.c.at(-1));
let jumlahJalan = 0;
for await (const e of elemen()) {
  if (e.t !== 'w' || KELAS_JALAN[e.h] === undefined || !dipakai(e)) continue;
  jumlahJalan++;
  e.nd.forEach((n, i) => {
    dorong(n);
    if (i === 0 || i === e.nd.length - 1) dorong(n);
  });
}
const semua = id.subarray(0, isi).sort();
const simpang = [];
for (let i = 1; i < semua.length; i++)
  if (semua[i] === semua[i - 1] && simpang.at(-1) !== semua[i]) simpang.push(semua[i]);
const SIMPANG = Float64Array.from(simpang);
id = null;
console.log(`  ${jumlahJalan} jalan, ${SIMPANG.length} simpang.`);
function nomorSimpang(n) {
  let lo = 0,
    hi = SIMPANG.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (SIMPANG[m] === n) return m;
    if (SIMPANG[m] < n) lo = m + 1;
    else hi = m - 1;
  }
  return -1;
}

// ---------- Tahap 2: pecah di simpang dan kelompokkan per ubin ----------
console.log('Tahap 2: memecah ruas dan menyusun ubin...');
const ubin = new Map();
const ambilUbin = (k) => {
  let u = ubin.get(k);
  if (!u) {
    u = { nama: new Map(), r: [], z: [], l: [], s: [], a: [] };
    ubin.set(k, u);
  }
  return u;
};
const namaDi = (u, n) => {
  if (!n) return -1;
  if (!u.nama.has(n)) u.nama.set(n, u.nama.size);
  return u.nama.get(n);
};
const ruasUtama = [];
let jumlahRuas = 0;
for await (const e of elemen()) {
  if (e.t === 'z' || e.t === 'l') {
    const [y, x] = e.c;
    if (diJabar(y, x)) ambilUbin(kunciUbin(y, x))[e.t].push(e.c);
    continue;
  }
  if (e.t === 'r') {
    // Potong sungai per ubin supaya setiap ubin hanya memuat bagiannya sendiri.
    let potong = [];
    let kini = null;
    const simpan = () => {
      if (kini && potong.length >= 4 && diJabar(potong[0], potong[1]))
        ambilUbin(kini).s.push(delta(sederhanakan(potong, 12)));
    };
    for (let i = 0; i < e.c.length; i += 2) {
      const p = [e.c[i], e.c[i + 1]];
      const k = kunciUbin(p[0], p[1]);
      if (kini && k !== kini) {
        potong.push(...p);
        simpan();
        potong = [];
      }
      kini = k;
      potong.push(...p);
    }
    simpan();
    continue;
  }
  const jenis = e.h;
  const kelas = KELAS_JALAN[jenis];
  if (kelas === undefined || !dipakai(e)) continue;
  const nama = e.n || (kelas === 0 ? 'Jalan Raya' : undefined);
  const bendera = kelas | (e.o ? 8 : 0) | (jenis === 'steps' ? 16 : 0) | (UTAMA.has(jenis) ? 32 : 0);
  let mulai = 0;
  for (let i = 1; i < e.nd.length; i++) {
    const b = nomorSimpang(e.nd[i]);
    if (b < 0 && i < e.nd.length - 1) continue;
    const c = [];
    for (let j = mulai; j <= i; j++) {
      const lat = e.c[2 * j],
        lon = e.c[2 * j + 1];
      if (c.length && c.at(-2) === lat && c.at(-1) === lon) continue;
      c.push(lat, lon);
    }
    const a = nomorSimpang(e.nd[mulai]);
    if (c.length >= 4 && a >= 0 && b >= 0) {
      const sd = sederhanakan(c, 2);
      const u = ambilUbin(kunciUbin(sd[0], sd[1]));
      u.r.push([a, b, bendera, namaDi(u, nama), ...delta(sd)]);
      jumlahRuas++;
      if (bendera & 32) ruasUtama.push({ a, b, f: bendera, n: nama, c: sd });
    }
    mulai = i;
  }
}
console.log(`  ${jumlahRuas} ruas di ${ubin.size} ubin, ${ruasUtama.length} ruas jalan utama.`);

// ---------- Daratan dan perairan ----------
// Garis pantai OSM digambar dengan daratan di sebelah kiri arah garis. Potongan disambung menjadi cincin pulau
// (seluruh ekstrak Jawa), disederhanakan rinci di sekitar Jawa Barat dan lebih kasar di luarnya. Laut adalah warna
// latar peta.
const KOTAK_PANTAI = [-8.7e5, 105.5e5, -5.0e5, 109.7e5]; // selatan, barat, utara, timur (×1e5)
const berkasPantai = resolve(dirname(berkasMentah), 'pantai.ndjson');
const berkasAir = resolve(dirname(berkasMentah), 'perairan.ndjson');
async function* barisDari(berkas) {
  try {
    await stat(berkas);
  } catch {
    return;
  }
  const baris = createInterface({ input: createReadStream(berkas, 'utf8'), crlfDelay: Infinity });
  for await (const b of baris) if (b) yield JSON.parse(b);
}
/** Sederhanakan cincin dengan dua tingkat: rinci (±13 m) di dalam kotak Jawa Barat, kasar (±130 m) di luarnya. */
function sederhanakanBertingkat(c, kotak) {
  const [s, b, u, t] = kotak;
  const dalam = (i) => c[i] >= s && c[i] <= u && c[i + 1] >= b && c[i + 1] <= t;
  const hasil = [];
  let mulai = 0;
  for (let i = 2; i <= c.length; i += 2) {
    const ganti = i === c.length || dalam(i) !== dalam(mulai);
    if (!ganti) continue;
    // Potongan dari titik mulai sampai titik i (titik i dipakai bersama potongan berikutnya).
    const ujung = Math.min(i, c.length - 2);
    const potongan = sederhanakan(c.slice(mulai, ujung + 2), dalam(mulai) ? 12 : 120);
    hasil.push(...(hasil.length ? potongan.slice(2) : potongan));
    mulai = ujung;
  }
  return hasil;
}
const sentuhKotak = (c, [s, b, u, t]) => {
  for (let i = 0; i < c.length; i += 2) if (c[i] >= s && c[i] <= u && c[i + 1] >= b && c[i + 1] <= t) return true;
  return false;
};

const potonganPantai = [];
for await (const p of barisDari(berkasPantai)) potonganPantai.push(p);
const dariAwal = new Map();
for (const [i, p] of potonganPantai.entries()) dariAwal.set(p.a, i);
const pantaiTerpakai = new Uint8Array(potonganPantai.length);
const darat = [];
let pantaiTerbuka = 0;
for (let i = 0; i < potonganPantai.length; i++) {
  if (pantaiTerpakai[i]) continue;
  pantaiTerpakai[i] = 1;
  const awal = potonganPantai[i].a;
  let c = potonganPantai[i].c.slice();
  let ujung = potonganPantai[i].b;
  let tutup = ujung === awal;
  while (!tutup) {
    const j = dariAwal.get(ujung);
    if (j === undefined || pantaiTerpakai[j]) break;
    pantaiTerpakai[j] = 1;
    c = c.concat(potonganPantai[j].c.slice(2));
    ujung = potonganPantai[j].b;
    tutup = ujung === awal;
  }
  if (!tutup) {
    pantaiTerbuka++;
    continue;
  }
  const rinci = sentuhKotak(c, KOTAK_PANTAI);
  if (!rinci) {
    // Pulau kecil jauh dari Jawa Barat (kurang dari ±1 km) tidak terlihat saat peta diperkecil.
    let s = Infinity,
      u = -Infinity,
      b = Infinity,
      t = -Infinity;
    for (let i = 0; i < c.length; i += 2) {
      s = Math.min(s, c[i]);
      u = Math.max(u, c[i]);
      b = Math.min(b, c[i + 1]);
      t = Math.max(t, c[i + 1]);
    }
    if (u - s < 900 && t - b < 900) continue;
  }
  const sd = rinci ? sederhanakanBertingkat(c, KOTAK_PANTAI) : sederhanakan(c, 120);
  if (sd.length >= 6) darat.push(delta(sd));
}

// Perairan: yang besar (lebih dari ±300 m) disimpan bersama daratan supaya selalu tampil, yang kecil ikut ubinnya.
const airBesar = [];
let airKecil = 0;
for await (const a of barisDari(berkasAir)) {
  if (!diJabar(a.o[0], a.o[1])) continue;
  let s = Infinity,
    u = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (let i = 0; i < a.o.length; i += 2) {
    s = Math.min(s, a.o[i]);
    u = Math.max(u, a.o[i]);
    b = Math.min(b, a.o[i + 1]);
    t = Math.max(t, a.o[i + 1]);
  }
  const besar = u - s > 270 || t - b > 270;
  const cincin = [a.o, ...a.i].map((r) => delta(sederhanakan(r, besar ? 8 : 3))).filter((r) => r.length >= 6);
  if (!cincin.length) continue;
  if (besar) airBesar.push(cincin);
  else {
    ambilUbin(kunciUbin(a.o[0], a.o[1])).a.push(cincin);
    airKecil++;
  }
}
const teksDarat = JSON.stringify({
  atribusi: 'Data peta © kontributor OpenStreetMap (ODbL 1.0)',
  darat,
  air: airBesar,
});
await writeFile(resolve(folderPeta, 'daratan.json'), teksDarat + '\n');
console.log(
  `  daratan.json: ${darat.length} pulau, ${airBesar.length} perairan besar, ${(teksDarat.length / 1e6).toFixed(1)} MB` +
    ` (${pantaiTerbuka} garis pantai tidak tertutup dilewati); ${airKecil} perairan kecil di ubin.`,
);

// ---------- Tulis ubin ----------
await rm(folderUbin, { recursive: true, force: true });
await mkdir(folderUbin, { recursive: true });
const datarDelta = (titik) => {
  titik.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  return delta(titik.flat());
};
let total = 0;
const daftarUbin = [];
for (const [k, u] of ubin) {
  if (!u.r.length && !u.a.length && !u.s.length) continue;
  const teks = JSON.stringify({
    n: [...u.nama.keys()],
    r: u.r,
    z: datarDelta(u.z),
    l: datarDelta(u.l),
    s: u.s,
    a: u.a,
  });
  total += teks.length;
  daftarUbin.push(k);
  await writeFile(resolve(folderUbin, `${k}.json`), teks + '\n');
}
console.log(`  ${daftarUbin.length} ubin, ${(total / 1e6).toFixed(1)} MB.`);

// ---------- Jalan utama: gabungkan ruas berurutan yang tidak bercabang di jaringan utama ----------
const derajat = new Map();
for (const r of ruasUtama) for (const s of [r.a, r.b]) derajat.set(s, (derajat.get(s) ?? 0) + 1);
const dariSimpul = new Map();
for (const [i, r] of ruasUtama.entries())
  for (const s of [r.a, r.b]) {
    if (!dariSimpul.has(s)) dariSimpul.set(s, []);
    dariSimpul.get(s).push(i);
  }
const terpakai = new Uint8Array(ruasUtama.length);
const sejenis = (x, y) => x.n === y.n && (x.f & 7) === (y.f & 7) && (x.f & 8) === (y.f & 8);
const rantai = [];
for (const [i, r0] of ruasUtama.entries()) {
  if (terpakai[i]) continue;
  terpakai[i] = 1;
  let { a, b } = r0;
  let c = r0.c.slice();
  // Perpanjang ke depan (dari b) lalu ke belakang (dari a) selama simpangnya hanya menyambung dua ruas sejenis.
  for (const arah of ['depan', 'belakang']) {
    for (;;) {
      const ujung = arah === 'depan' ? b : a;
      if (derajat.get(ujung) !== 2) break;
      const j = dariSimpul.get(ujung).find((x) => !terpakai[x]);
      if (j === undefined || !sejenis(ruasUtama[j], r0)) break;
      const r = ruasUtama[j];
      // Ruas satu arah hanya boleh disambung searah.
      const searah = arah === 'depan' ? r.a === ujung : r.b === ujung;
      if (r0.f & 8 && !searah) break;
      terpakai[j] = 1;
      let cr = r.c;
      if (arah === 'depan') {
        if (r.a !== ujung) cr = balik(cr);
        c = c.concat(cr.slice(2));
        b = r.a === ujung ? r.b : r.a;
      } else {
        if (r.b !== ujung) cr = balik(cr);
        c = cr.slice(0, -2).concat(c);
        a = r.b === ujung ? r.a : r.b;
      }
    }
  }
  rantai.push({ a, b, f: r0.f, n: r0.n, c });
}
function balik(c) {
  const k = [];
  for (let i = c.length - 2; i >= 0; i -= 2) k.push(c[i], c[i + 1]);
  return k;
}
const namaUtama = new Map();
const idNama = (n) => {
  if (!n) return -1;
  if (!namaUtama.has(n)) namaUtama.set(n, namaUtama.size);
  return namaUtama.get(n);
};
const utama = rantai.map((r) => [r.a, r.b, r.f, idNama(r.n), ...delta(sederhanakan(r.c, 8))]);
const teksUtama = JSON.stringify({
  atribusi: 'Data peta © kontributor OpenStreetMap (ODbL 1.0)',
  n: [...namaUtama.keys()],
  r: utama,
});
await writeFile(resolve(folderPeta, 'utama.json'), teksUtama + '\n');
console.log(`  utama.json: ${utama.length} ruas, ${(teksUtama.length / 1e6).toFixed(1)} MB.`);

// Ikhtisar: hanya geometri dan kelas, sangat disederhanakan. Jalan tertiary dibuang supaya ringan.
const ikhtisar = rantai
  .filter((r) => (r.f & 7) === 0 || r.f & 32)
  .map((r) => [r.f & 7, ...delta(sederhanakan(r.c, 40))])
  .filter((r) => r.length >= 5);
const teksIkhtisar = JSON.stringify({ atribusi: 'Data peta © kontributor OpenStreetMap (ODbL 1.0)', r: ikhtisar });
await writeFile(resolve(folderPeta, 'ikhtisar.json'), teksIkhtisar + '\n');
console.log(`  ikhtisar.json: ${ikhtisar.length} garis, ${(teksIkhtisar.length / 1e6).toFixed(1)} MB.`);

daftarUbin.sort();
await writeFile(resolve(folderPeta, 'ubin.json'), JSON.stringify({ ukuran: 0.05, ubin: daftarUbin }) + '\n');
console.log(`Selesai. KELAS = ${KELAS.join(', ')}`);
