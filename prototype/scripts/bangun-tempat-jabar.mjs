// SPDX-License-Identifier: GPL-3.0-or-later
// Menyusun tempat se-Jawa Barat (sekolah, minimarket, warung, restoran, masjid, kesehatan, bank, SPBU, kantor, halte,
// kampung, dan lainnya) dari bahan `python scripts/ekstrak-tempat-jabar.py` (dijalankan dari folder prototype):
//   .cache/jabar/tempat-osm.ndjson       OpenStreetMap (Geofabrik, ODbL 1.0)
//   .cache/jabar/tempat-overture.ndjson  Overture Maps Places (CDLA Permissive 2.0 / ODbL), opsional
//   .cache/jabar/wilayah-bps.ndjson      batas desa/kelurahan BPS (OCHA COD-AB, CC BY-IGO 3.0), opsional
// menjadi:
//   data/peta/tempat/<lintang>_<bujur>.json : tempat dalam satu ubin 0,05° (kunci sama dengan ubin jalan), dimuat
//                                             aplikasi hanya untuk daerah yang terlihat atau di sekitar pengguna
//   data/peta/tempat-jabar.json             : daftar ubin tempat dan urutan jenis (indeks jenis di berkas ubin)
//   data/peta/sekolah-jabar.json            : semua sekolah se-Jawa Barat untuk mencari sekolah berdasarkan nama
//   data/peta/tempat-penting.json           : tempat penting se-Jawa Barat (rumah sakit, puskesmas, stasiun, terminal,
//                                             pasar, mal, kantor pemerintahan, polisi, SPBU, wisata) untuk pencarian
// Tempat yang sama dari beberapa sumber (nama mirip dan berdekatan) hanya disimpan sekali, OpenStreetMap diutamakan.
// Sekolah di data/peta/sekolah.json (sekitar Caringin) dipakai apa adanya, termasuk id-nya.
//
// Format ubin: {"w":[wilayah...],"t":[[nama, jenis, Δlintang, Δbujur, wilayah, alamat, sumber, idSekolah], ...]}
//   Δlintang/Δbujur = koordinat×1e5 dikurangi pojok selatan-barat ubin (0–4999), wilayah = indeks di "w" (-1 bila
//   tidak diketahui), sumber 0 = OpenStreetMap, 1 = Overture Maps. Elemen di belakang boleh tidak ada.
// Format sekolah-jabar.json: {"jenjang":[...],"wilayah":[...],"s":[[id, nama, jenjang, lintang×1e5, bujur×1e5, wilayah]]}

import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  dalamCincin,
  jarak,
  KATEGORI,
  kategoriAkhir,
  kategoriOsm,
  kategoriOverture,
  mirip,
  namaBuruk,
  normal,
  rapikan,
} from './lib-tempat.mjs';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folderPeta = resolve(akar, '../data/peta');
const folderTempat = resolve(folderPeta, 'tempat');
const folderBahan = resolve(akar, '.cache/jabar');
const baca = async (berkas) => JSON.parse(await readFile(berkas, 'utf8'));
const ada = (berkas) =>
  stat(berkas).then(
    () => true,
    () => false,
  );
async function* baris(berkas) {
  const r = createInterface({ input: createReadStream(berkas, 'utf8'), crlfDelay: Infinity });
  for await (const b of r) if (b) yield JSON.parse(b);
}

if (!(await ada(resolve(folderBahan, 'tempat-osm.ndjson')))) {
  console.error('Belum ada .cache/jabar/tempat-osm.ndjson. Jalankan `python scripts/ekstrak-tempat-jabar.py` dulu.');
  process.exit(1);
}

/** Jenis di berkas ubin: kategori poi.json, lalu sekolah, pesantren, dan kampung. */
const JENIS = [...KATEGORI, 'sekolah', 'pesantren', 'kampung'];
const J = Object.fromEntries(JENIS.map((k, i) => [k, i]));
const UBIN = 5000; // 0,05° dalam satuan 1e-5 derajat
const kunciUbin = (y, x) => `${Math.floor(y / UBIN)}_${Math.floor(x / UBIN)}`;

// ---------- Wilayah: Jawa Barat, kabupaten/kota, kecamatan, desa ----------
const kabupaten = (await baca(resolve(folderPeta, 'jabar.json'))).batas.filter((w) => w.l === 5);
const kotak = (cincin) => {
  let s = Infinity,
    u = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const c of cincin)
    for (let i = 0; i < c.length; i += 2) {
      s = Math.min(s, c[i]);
      u = Math.max(u, c[i]);
      b = Math.min(b, c[i + 1]);
      t = Math.max(t, c[i + 1]);
    }
  return [s, b, u, t];
};
const dalam = (cincin, y, x) => {
  let d = false;
  for (const c of cincin) if (dalamCincin(c, y, x)) d = !d;
  return d;
};
for (const k of kabupaten) k.kotak = kotak(k.c);
const namaKab = (k) => (k.j === 'Kota' ? `Kota ${k.n}` : `Kab. ${k.n}`);
function kabDari(y, x) {
  for (const k of kabupaten) {
    const [s, b, u, t] = k.kotak;
    if (y >= s && y <= u && x >= b && x <= t && dalam(k.c, y, x)) return k;
  }
  return null;
}

/** Desa/kelurahan BPS (atau batas OSM bila BPS belum ada) dengan indeks sel 0,02° supaya cepat. */
const desa = [];
const berkasBps = resolve(folderBahan, 'wilayah-bps.ndjson');
if (await ada(berkasBps)) {
  for await (const d of baris(berkasBps)) desa.push({ n: rapikanWilayah(d.n), k: rapikanWilayah(d.k), b: d.b, c: d.c });
} else {
  console.warn('  ! .cache/jabar/wilayah-bps.ndjson belum ada, desa dan kecamatan diambil dari batas OSM.');
  const kec = [];
  const ds = [];
  for await (const d of baris(resolve(folderBahan, 'batas-osm.ndjson')))
    (d.l === 6 ? kec : d.l === 7 ? ds : []).push({ ...d, kotak: kotak(d.c) });
  for (const d of ds) {
    const [s, b, u, t] = d.kotak;
    const y = (s + u) / 2,
      x = (b + t) / 2;
    const k = kec.find((w) => dalam(w.c, y, x));
    const kb = kabDari(y, x);
    if (kb) desa.push({ n: d.n, k: k?.n ?? '', b: namaKab(kb), c: d.c });
  }
}
function rapikanWilayah(n) {
  return n
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/(^|[\s(/-])\p{L}/gu, (h) => h.toUpperCase());
}
const SEL_DESA = 2000;
const selDesa = new Map();
for (const d of desa) {
  d.kotak = kotak(d.c);
  const [s, b, u, t] = d.kotak;
  d.tengah = [(s + u) / 2, (b + t) / 2];
  for (let i = Math.floor(s / SEL_DESA); i <= Math.floor(u / SEL_DESA); i++)
    for (let j = Math.floor(b / SEL_DESA); j <= Math.floor(t / SEL_DESA); j++) {
      const k = `${i}_${j}`;
      if (!selDesa.has(k)) selDesa.set(k, []);
      selDesa.get(k).push(d);
    }
}
/** Desa yang memuat titik (×1e5), atau desa terdekat dalam ±3 km bila titik masih di Jawa Barat (pantai, tepi batas). */
function desaDari(y, x) {
  const calon = selDesa.get(`${Math.floor(y / SEL_DESA)}_${Math.floor(x / SEL_DESA)}`) ?? [];
  for (const d of calon) {
    const [s, b, u, t] = d.kotak;
    if (y >= s && y <= u && x >= b && x <= t && dalam(d.c, y, x)) return d;
  }
  if (!kabDari(y, x)) return null;
  let terbaik = null;
  let min = 3000 ** 2;
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++)
      for (const d of selDesa.get(`${Math.floor(y / SEL_DESA) + i}_${Math.floor(x / SEL_DESA) + j}`) ?? []) {
        const jj = (d.tengah[0] - y) ** 2 + (d.tengah[1] - x) ** 2;
        if (jj < min) {
          min = jj;
          terbaik = d;
        }
      }
  return terbaik ?? { n: '', k: '', b: namaKab(kabDari(y, x)) };
}

// ---------- Sekolah: jenjang dari nama dan tag ----------
const sederhana = (n) =>
  n
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/** Pola di awal nama. `longgar` berarti singkatannya juga kata biasa (mi ayam, mas, ra), jadi butuh tag sekolah. */
const POLA_JENJANG = [
  [
    'PT',
    /^(universitas|university|univ|institut|institute|politeknik|poltekkes|poltek|polban|sekolah tinggi|akademi|akper|akbid|akes|amik|stie|stikes|stkip|stmik|stt|stai|stain|stit|stisip|stia|stih|ipdn|uin|iain|itb|ipb|unpad|upi|unpas|unisba|unla|unsil|unsika|unsub|uniku|unwim|unma|unpak|unida|uika|unj|ui|fakultas|kampus)\b/,
  ],
  ['SLB', /^(slb|sekolah luar biasa)\b/],
  ['SMK', /^(smk|smkn|smks|smkit|smk it|stm|smea|smkk|sekolah menengah kejuruan)\b/],
  ['SMA', /^(sma|sman|smas|smait|sma it|smak|smu|smun|slta|sekolah menengah atas)\b/],
  ['Pesantren', /^(mahad|ma had)\b/],
  ['MA', /^(madrasah aliyah)\b/],
  ['MA', /^(ma|man|mas|mak)\b/, true],
  ['SMP', /^(smp|smpn|smps|smpit|smp it|smpk|sltp|sekolah menengah pertama)\b/],
  ['MTs', /^(mts|mtsn|mtss|madrasah tsanawiyah)\b/],
  ['SD', /^(sd|sdn|sds|sdit|sd it|sdi|sdk|sdm|sekolah dasar)\b/],
  ['MI', /^(madrasah ibtidaiyah)\b/],
  ['MI', /^(mi|min|mis)\b/, true],
  ['TK', /^(tk|tkit|tk it|tka|tkq|taman kanak kanak)\b/],
  ['PAUD', /^(paud|pos paud|kober|kelompok bermain)\b/],
  ['PAUD', /^(kb|tpa)\b/, true],
  ['RA', /^(raudhatul athfal|raudlatul athfal)\b/],
  ['RA', /^(ra)\b/, true],
  ['Pesantren', /\b(pondok pesantren|ponpes|pesantren|pontren|boarding school)\b/],
  ['Pesantren', /^(pp)\b/, true],
];
/** Nama rapi untuk ditampilkan: tanpa tanda baca di awal (misalnya "@ STAI ...") dan tanpa spasi berlebih. */
const bersihkan = (n) =>
  rapikan(tanpaKontak(n))
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim();
/**
 * Buang kontak pribadi yang kadang ikut tertulis di nama atau alamat tempat (nomor HP/WA, email, tautan), supaya
 * data di repositori tidak memuat data pribadi.
 */
const POLA_KONTAK = [
  /https?:\/\/\S+|\bwww\.\S+|\b\S+\.(?:com|id|net|org)\/\S*/gi,
  /\S*@\S+/g,
  /\b(?:hp|wa|telp|tlp|tel|phone|call|hub|hubungi|whatsapp|cp|kontak)\b\.?\s*:?\s*(?=[+(0-9])/gi,
  /(?:\+62|\(0\d{2,3}\)|\b0)[\d\s().-]{6,16}\d/g,
];
function tanpaKontak(n) {
  let s = n.replace(/\\n|\n|\r/g, ' ');
  for (const p of POLA_KONTAK) s = s.replace(p, ' ');
  return s
    .replace(/\s+/g, ' ')
    .replace(/[\s,.:;|/\\-]+$/, '')
    .replace(/^[\s,.:;|/\\-]+/, '')
    .trim();
}
/** Nama yang memuat kata ini bukan sekolahnya, tetapi bagian atau usaha di sekitarnya. */
const BUKAN_SEKOLAH =
  /\b(kantin|parkir|parkiran|lapangan|koperasi|alumni|osis|gerbang|pintu|kelas|ruang|toilet|wc|halte|jemputan|fotocopy|fotokopi|seragam|toko|warung|kios|satpam|rumah dinas|reuni|angkatan|ekskul|pramuka|futsal|bimbel|les|kursus)\b/;
function jenjangDari(nama, konteksSekolah) {
  const n = sederhana(nama);
  if (BUKAN_SEKOLAH.test(n)) return null;
  for (const [j, pola, longgar] of POLA_JENJANG) if (pola.test(n) && (!longgar || konteksSekolah)) return j;
  return null;
}
const JENJANG_ISCED = { 0: 'TK', 1: 'SD', 2: 'SMP', 3: 'SMA' };
/** Jenis tempat di peta untuk setiap jenjang. */
const JENIS_JENJANG = (j) =>
  ['TK', 'PAUD', 'RA', 'PT'].includes(j) ? 'pendidikan' : j === 'Pesantren' ? 'pesantren' : 'sekolah';

/** Kunci pembanding nama sekolah: "SD Negeri 01 Caringin" dan "SDN 1 Caringin" jadi sama. */
const ROMAWI = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
function kunciSekolah(nama) {
  let n = ` ${sederhana(nama)} `
    .replace(/ sekolah dasar /g, ' sd ')
    .replace(/ sekolah menengah pertama /g, ' smp ')
    .replace(/ sekolah menengah atas /g, ' sma ')
    .replace(/ sekolah menengah kejuruan /g, ' smk ')
    .replace(/ madrasah ibtidaiyah /g, ' mi ')
    .replace(/ madrasah tsanawiyah /g, ' mts ')
    .replace(/ madrasah aliyah /g, ' ma ')
    .replace(/ smu /g, ' sma ')
    .replace(/ (sd|smp|sma|smk|mi|mts|ma) (negeri|n) /g, ' $1n ')
    .replace(/ (sd|smp|sma|smk|mi|mts|ma) (swasta|s) /g, ' $1s ')
    .replace(/ (pondok pesantren|ponpes|pontren|pesantren) /g, ' pp ');
  const kata = n.trim().split(' ');
  const angka = [];
  const huruf = [];
  for (const k of kata) {
    if (/^[0-9]+$/.test(k)) angka.push(String(Number(k)));
    else if (ROMAWI[k] && huruf.length) angka.push(String(ROMAWI[k]));
    else huruf.push(k);
  }
  n = huruf.join('');
  return { huruf: n, angka: angka.join(',') };
}
const samaSekolah = (a, b) =>
  a.angka === b.angka &&
  (a.huruf === b.huruf ||
    (Math.min(a.huruf.length, b.huruf.length) >= 6 && (a.huruf.includes(b.huruf) || b.huruf.includes(a.huruf))));

// ---------- Indeks ruang untuk mencari kembaran ----------
const SEL = 100; // ±110 m
const sel = new Map();
const kunciSel = (y, x) => `${Math.floor(y / SEL)}|${Math.floor(x / SEL)}`;
function* tetangga(y, x, r = 1) {
  const a = Math.floor(y / SEL);
  const b = Math.floor(x / SEL);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) yield* sel.get(`${a + i}|${b + j}`) ?? [];
}
const daftar = [];
function tambah(t) {
  daftar.push(t);
  const k = kunciSel(t.y, t.x);
  if (!sel.has(k)) sel.set(k, []);
  sel.get(k).push(t);
}
const meter = (a, b) => jarak([a.y / 1e5, a.x / 1e5], [b.y / 1e5, b.x / 1e5]);
function kembarSekolah(t) {
  for (const s of tetangga(t.y, t.x, 3)) {
    if (!s.sekolah) continue;
    const d = meter(s, t);
    if (d < 300 && s.ks.angka === t.ks.angka && s.ks.huruf === t.ks.huruf) return s;
    if (d < 150 && samaSekolah(s.ks, t.ks)) return s;
  }
  return null;
}
const kembar = (t, batas) => {
  for (const s of tetangga(t.y, t.x)) if (mirip(s.kunci, t.kunci) && meter(s, t) < batas) return s;
  return null;
};

// Wilayah sekitar Caringin sudah punya sekolah.json dan poi.json sendiri: sekolahnya dipakai apa adanya (id tetap),
// dan tempat di dalam kotak itu tidak ditulis lagi ke ubin supaya aplikasi tidak menampilkannya dua kali.
const atur = await baca(resolve(folderPeta, 'pengaturan.json'));
const [bs, bb, bu, bt] = atur.batas.map((v) => Math.round(v * 1e5));
const diCaringin = (y, x) => y >= bs && y <= bu && x >= bb && x <= bt;
const JENJANG_LAMA = { sd: 'SD', smp: 'SMP', sma: 'SMA' };
for (const s of (await baca(resolve(folderPeta, 'sekolah.json'))).sekolah) {
  const y = Math.round(s.posisi[0] * 1e5);
  const x = Math.round(s.posisi[1] * 1e5);
  const jenjang =
    jenjangDari(s.nama, true) ||
    (s.jenjang ?? []).map((j) => JENJANG_LAMA[j] ?? j.toUpperCase()).join('/') ||
    'Sekolah';
  tambah({
    id: s.id,
    nama: s.nama,
    kunci: normal(s.nama),
    ks: kunciSekolah(s.nama),
    y,
    x,
    sekolah: true,
    jenjang,
    jenis: JENIS_JENJANG(jenjang),
    sumber: 0,
    lama: true,
  });
}

// ---------- OpenStreetMap ----------
const TAG_SEKOLAH = new Set(['school', 'kindergarten', 'college', 'university', 'childcare']);
const KATEGORI_SEKOLAH = new Set(['lain', 'pendidikan', 'pemerintahan', 'ibadah', 'perumahan']);
function alamatOsm(t, nama) {
  const nomor = t['addr:housenumber']?.trim();
  const jalan = t['addr:street']?.trim();
  const a = [
    jalan && (nomor ? `${jalan} No. ${nomor}` : jalan),
    t['addr:block'] && `Blok ${t['addr:block']}`,
    t['addr:place'] || t['addr:hamlet'],
  ]
    .filter(Boolean)
    .join(', ');
  const lengkap = tanpaKontak(a || t['addr:full'] || '');
  return lengkap && lengkap !== nama ? lengkap : '';
}
const hitung = { osm: 0, osmSekolah: 0, ovt: 0, ovtSekolah: 0, kembarOvt: 0, luar: 0 };
for await (const e of baris(resolve(folderBahan, 'tempat-osm.ndjson'))) {
  if (e.t.disused === 'yes' || e.t.abandoned === 'yes') continue;
  // Beberapa sekolah dalam satu titik ditulis dengan titik koma: "SDN 1 X;SDN 2 X".
  const semuaNama = (e.t.name || e.t['name:id'] || e.t.brand || '').split(';');
  semuaNama.forEach((n, i) => olahOsm(e, n, i ? `-${i + 1}` : ''));
}
function olahOsm(e, namaMentah, akhiran) {
  const t = e.t;
  const [y, x] = e.p;
  const nama = bersihkan(namaMentah);
  if (!nama || namaBuruk(nama)) return;
  const tagSekolah =
    TAG_SEKOLAH.has(t.amenity) ||
    ['school', 'university', 'kindergarten', 'college'].includes(t.building) ||
    t.landuse === 'education';
  let kat = kategoriOsm(t);
  if (t.amenity === 'childcare') kat = 'pendidikan';
  if (!kat && (t.highway === 'bus_stop' || t.public_transport === 'platform')) kat = 'transportasi';
  if (!kat && t.aeroway === 'aerodrome') kat = 'transportasi';
  if (!kat && t.place === 'hamlet') kat = 'kampung';
  if (t.place && !['neighbourhood', 'hamlet', 'isolated_dwelling', 'quarter'].includes(t.place)) return;
  // Jenjang: tag isced/school:level, lalu nama. Tag amenity=school tanpa jenjang jelas tetap dianggap sekolah.
  const isced = String(t['isced:level'] ?? '').match(/[0-3]/)?.[0];
  let jenjang = jenjangDari(nama, tagSekolah || kat === 'pendidikan' || kat === 'lain');
  if (!jenjang && t.amenity === 'university') jenjang = 'PT';
  if (!jenjang && t.amenity === 'college') jenjang = 'PT';
  if (!jenjang && (t.amenity === 'kindergarten' || t.amenity === 'childcare')) jenjang = 'TK';
  if (!jenjang && isced) jenjang = JENJANG_ISCED[isced];
  if (!jenjang && t.amenity === 'school') jenjang = 'Sekolah';
  if (jenjang === 'Pesantren' && t.amenity === 'place_of_worship') jenjang = null;
  const sekolah = jenjang && (tagSekolah || !kat || KATEGORI_SEKOLAH.has(kat));
  if (!sekolah && !kat) return;
  const w = { y, x };
  if (!kabDari(y, x)) {
    hitung.luar++;
    return;
  }
  if (sekolah) {
    const baru = {
      id: `osm-${e.i}${akhiran}`,
      nama,
      kunci: normal(nama),
      ks: kunciSekolah(nama),
      ...w,
      sekolah: true,
      jenjang,
      jenis: JENIS_JENJANG(jenjang),
      alamat: alamatOsm(t, nama),
      sumber: 0,
    };
    if (kembarSekolah(baru)) return;
    tambah(baru);
    hitung.osmSekolah++;
    return;
  }
  const baru = {
    nama,
    kunci: normal(nama),
    ...w,
    jenis: kategoriAkhir(nama, kat),
    alamat: alamatOsm(t, nama),
    sumber: 0,
  };
  if (kat === 'kampung' || kat === 'perumahan') baru.jenis = kat;
  baru.penting = penting(baru, t);
  if (kembar(baru, 60)) return;
  tambah(baru);
  hitung.osm++;
}

// ---------- Overture Maps ----------
const AMBANG_YAKIN = 0.55;
const AMBANG_SEKOLAH = 0.3;
const OVT_SEKOLAH = new Set([
  'elementary_school',
  'middle_school',
  'high_school',
  'preschool',
  'college_university',
  'place_of_learning',
  'education',
  'campus_building',
  'educational_facility',
  'specialty_school',
  'religious_school',
]);
if (await ada(resolve(folderBahan, 'tempat-overture.ndjson'))) {
  for await (const o of baris(resolve(folderBahan, 'tempat-overture.ndjson'))) {
    if (o.s) continue; // tutup sementara atau permanen
    const [y, x] = o.p;
    const nama = bersihkan(o.n);
    if (!nama || namaBuruk(nama)) continue;
    const konteks = OVT_SEKOLAH.has(o.k) || o.h?.[0] === 'education';
    const jenjang = jenjangDari(nama, konteks);
    const kat = kategoriOverture({ basic_category: o.k, taxonomy: { hierarchy: o.h } });
    const sekolah = jenjang && (konteks || !kat || KATEGORI_SEKOLAH.has(kat) || kat === 'jasa');
    if (o.y < (sekolah ? AMBANG_SEKOLAH : AMBANG_YAKIN)) continue;
    if (!sekolah && (!kat || jenjang)) continue;
    if (!kabDari(y, x)) {
      hitung.luar++;
      continue;
    }
    if (sekolah) {
      const baru = {
        id: `ovt-${o.i.replace(/-/g, '').slice(0, 16)}`,
        nama,
        kunci: normal(nama),
        ks: kunciSekolah(nama),
        y,
        x,
        sekolah: true,
        jenjang,
        jenis: JENIS_JENJANG(jenjang),
        alamat: o.a && normal(o.a) !== normal(nama) ? rapikan(tanpaKontak(o.a)) : '',
        sumber: 1,
      };
      if (kembarSekolah(baru) || kembar(baru, 80)) {
        hitung.kembarOvt++;
        continue;
      }
      tambah(baru);
      hitung.ovtSekolah++;
      continue;
    }
    const baru = {
      nama,
      kunci: normal(nama),
      y,
      x,
      jenis: kategoriAkhir(nama, kat),
      alamat: o.a && normal(o.a) !== normal(nama) ? rapikan(tanpaKontak(o.a)) : '',
      sumber: 1,
    };
    if (kembar(baru, 80)) {
      hitung.kembarOvt++;
      continue;
    }
    baru.penting = penting(baru, null, o.k);
    tambah(baru);
    hitung.ovt++;
  }
} else console.warn('  ! .cache/jabar/tempat-overture.ndjson belum ada, hanya memakai OpenStreetMap.');

/** Tempat yang pantas dicari dari mana pun di Jawa Barat (bukan hanya di sekitar layar). */
function penting(t, tag, kategoriOvt) {
  const n = sederhana(t.nama);
  switch (t.jenis) {
    case 'kesehatan':
      return /^(rs|rsu|rsud|rsia|rsb|rsj|rsau|rsad|rumah sakit|puskesmas|klinik utama)\b/.test(n);
    case 'transportasi':
      return (
        /^(stasiun|terminal|bandara|bandar udara|pelabuhan)\b/.test(n) ||
        tag?.railway === 'station' ||
        tag?.amenity === 'bus_station' ||
        tag?.aeroway === 'aerodrome'
      );
    case 'belanja':
      return (
        /\b(mall|mal|plaza|square|hypermart|transmart|lotte mart|lottemart|superindo|carrefour|yogya|griya|borma|ramayana|matahari|pasar)\b/.test(
          n,
        ) || kategoriOvt === 'shopping_mall'
      );
    case 'pemerintahan':
      return /^(kantor (bupati|walikota|wali kota|gubernur|kecamatan|camat|desa|kelurahan|lurah|pos)|balai kota|balai desa|pendopo|polres|polresta|polda|polsek|kodim|koramil|samsat|pengadilan|kejaksaan|kua|dprd|satpas|dinas|kecamatan|kelurahan)\b/.test(
        n,
      );
    case 'otomotif':
      return tag?.amenity === 'fuel' || /^(spbu|pertamina|shell|bp akr|vivo)\b/.test(n);
    case 'ibadah':
      return /^(masjid (agung|raya|besar|jami|al)|gereja katedral|katedral|pura|vihara|klenteng)\b/.test(n) && !!tag;
    case 'wisata':
      return !!tag && /^(attraction|theme_park|zoo|museum|viewpoint)$/.test(tag.tourism ?? '');
    case 'alam':
      return (
        !!tag && (/^(peak|volcano|waterfall)$/.test(tag.natural ?? '') || /^(situ|waduk|danau|curug|gunung)\b/.test(n))
      );
    case 'penginapan':
      return !!tag && tag.tourism === 'hotel';
    default:
      return false;
  }
}

// ---------- Keluaran ----------
const wilayahSekolah = [];
const idWilayahSekolah = new Map();
const ubin = new Map();
const sekolahIndeks = [];
const pentingIndeks = [];
const perJenis = Object.fromEntries(JENIS.map((j) => [j, 0]));
const perJenjang = {};
const idTerpakai = new Set();
const labelWilayah = (d) => (d ? [d.n, d.k].filter(Boolean).join(', ') : '');
const labelLuas = (d) => (d ? [d.k && `Kec. ${d.k}`, d.b].filter(Boolean).join(', ') : '');
function indeksWilayahLuas(d) {
  const l = labelLuas(d);
  if (!l) return -1;
  if (!idWilayahSekolah.has(l)) {
    idWilayahSekolah.set(l, wilayahSekolah.length);
    wilayahSekolah.push(l);
  }
  return idWilayahSekolah.get(l);
}

/**
 * Sekolah bernama sama di kecamatan yang sama hampir pasti satu sekolah yang titiknya berbeda antarsumber
 * (Overture kadang meleset beberapa kilometer). Sekolah negeri bernomor unik per kecamatan; sekolah lain dianggap
 * sama bila di desa yang sama dan kurang dari 1 km.
 */
const sekolahPerKec = new Map();
const NEGERI = /^(sdn|smpn|sman|smkn|min|mtsn|man|slbn)/;
function kembarKecamatan(t, d) {
  if (!d?.k) return false;
  const k = `${d.b}|${d.k}|${t.ks.huruf}|${t.ks.angka}`;
  const lain = sekolahPerKec.get(k);
  if (!lain) {
    sekolahPerKec.set(k, [{ t, d }]);
    return false;
  }
  const sama = lain.some(
    (s) => (NEGERI.test(t.ks.huruf) && t.ks.angka && meter(s.t, t) < 8000) || (s.d.n === d.n && meter(s.t, t) < 1000),
  );
  if (!sama) lain.push({ t, d });
  return sama;
}
let kembarKec = 0;

for (const t of daftar) {
  const d = desaDari(t.y, t.x);
  if (!d && !t.lama) continue;
  if (t.sekolah && !t.lama && kembarKecamatan(t, d)) {
    kembarKec++;
    continue;
  }
  if (t.sekolah && t.lama) kembarKecamatan(t, d);
  if (t.sekolah) {
    let id = t.id;
    while (idTerpakai.has(id)) id += '_';
    idTerpakai.add(id);
    t.id = id;
    sekolahIndeks.push([id, t.nama, t.jenjang, t.y, t.x, indeksWilayahLuas(d)]);
    perJenjang[t.jenjang] = (perJenjang[t.jenjang] ?? 0) + 1;
  } else if (t.penting) pentingIndeks.push([t.nama, J[t.jenis], t.y, t.x, indeksWilayahLuas(d)]);
  if (diCaringin(t.y, t.x)) continue;
  const k = kunciUbin(t.y, t.x);
  if (!ubin.has(k)) ubin.set(k, { w: [], iw: new Map(), t: [] });
  const u = ubin.get(k);
  const lw = labelWilayah(d);
  let iw = -1;
  if (lw) {
    if (!u.iw.has(lw)) {
      u.iw.set(lw, u.w.length);
      u.w.push(lw);
    }
    iw = u.iw.get(lw);
  }
  const [ty, tx] = k.split('_').map(Number);
  const e = [t.nama, J[t.jenis], t.y - ty * UBIN, t.x - tx * UBIN, iw];
  if (t.alamat || t.sumber || t.sekolah) e.push(t.alamat ?? '');
  if (t.sumber || t.sekolah) e.push(t.sumber);
  if (t.sekolah) e.push(t.id);
  u.t.push(e);
  perJenis[t.jenis]++;
}

await rm(folderTempat, { recursive: true, force: true });
await mkdir(folderTempat, { recursive: true });
let ukuranUbin = 0;
const daftarUbin = {};
for (const [k, u] of [...ubin].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  u.t.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'id'));
  const isi = JSON.stringify({ w: u.w, t: u.t }) + '\n';
  ukuranUbin += Buffer.byteLength(isi);
  daftarUbin[k] = u.t.length;
  await writeFile(resolve(folderTempat, `${k}.json`), isi);
}

const ATRIBUSI =
  'Data tempat © kontributor OpenStreetMap (ODbL 1.0) dan Overture Maps Foundation (CDLA Permissive 2.0, ODbL untuk bagian dari OSM); wilayah desa/kecamatan dari BPS melalui OCHA (CC BY-IGO 3.0)';
const tulis = async (nama, isi) => {
  const s = JSON.stringify(isi) + '\n';
  await writeFile(resolve(folderPeta, nama), s);
  return Buffer.byteLength(s);
};
const ukuranDaftar = await tulis('tempat-jabar.json', {
  atribusi: ATRIBUSI,
  ukuran: 0.05,
  jenis: JENIS,
  ubin: daftarUbin,
});
sekolahIndeks.sort((a, b) => a[1].localeCompare(b[1], 'id'));
const JENJANG = [...new Set(sekolahIndeks.map((s) => s[2]))].sort();
const ukuranSekolah = await tulis('sekolah-jabar.json', {
  atribusi: ATRIBUSI,
  jenjang: JENJANG,
  wilayah: wilayahSekolah,
  s: sekolahIndeks.map(([id, n, j, y, x, w]) => [id, n, JENJANG.indexOf(j), y, x, w]),
});
pentingIndeks.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'id'));
const ukuranPenting = await tulis('tempat-penting.json', {
  atribusi: ATRIBUSI,
  jenis: JENIS,
  wilayah: wilayahSekolah,
  t: pentingIndeks,
});

const mb = (b) => `${(b / 1e6).toFixed(1)} MB`;
const total = Object.values(daftarUbin).reduce((a, b) => a + b, 0);
console.log(
  `Selesai: ${total} tempat di ${ubin.size} ubin (${mb(ukuranUbin)}), ${sekolahIndeks.length} sekolah (${mb(ukuranSekolah)}), ` +
    `${pentingIndeks.length} tempat penting (${mb(ukuranPenting)}), daftar ubin ${mb(ukuranDaftar)}.`,
);
console.log(
  `  OSM ${hitung.osm} tempat + ${hitung.osmSekolah} sekolah, Overture ${hitung.ovt} tempat + ${hitung.ovtSekolah} sekolah, ` +
    `${hitung.kembarOvt} kembar Overture dilewati, ${kembarKec} sekolah kembar sekecamatan, ${hitung.luar} di luar Jawa Barat.`,
);
console.log(`  Jenis: ${JENIS.map((j) => `${j} ${perJenis[j]}`).join(', ')}`);
console.log(
  `  Jenjang: ${Object.entries(perJenjang)
    .sort((a, b) => b[1] - a[1])
    .map(([j, n]) => `${j} ${n}`)
    .join(', ')}`,
);
