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

/** Urutan kategori dipakai sebagai indeks di berkas keluaran; label dan warna ada di aplikasi. */
const KATEGORI = [
  'makan',
  'belanja',
  'penginapan',
  'ibadah',
  'kesehatan',
  'keuangan',
  'pemerintahan',
  'pendidikan',
  'wisata',
  'otomotif',
  'jasa',
  'olahraga',
  'perumahan',
  'transportasi',
  'alam',
  'lain',
];
const K = Object.fromEntries(KATEGORI.map((k, i) => [k, i]));

// ---------- Kategori dari tag OpenStreetMap ----------
const AMENITY = {
  restaurant: 'makan',
  cafe: 'makan',
  fast_food: 'makan',
  food_court: 'makan',
  ice_cream: 'makan',
  bar: 'makan',
  marketplace: 'belanja',
  place_of_worship: 'ibadah',
  hospital: 'kesehatan',
  clinic: 'kesehatan',
  doctors: 'kesehatan',
  dentist: 'kesehatan',
  pharmacy: 'kesehatan',
  bank: 'keuangan',
  atm: 'keuangan',
  bureau_de_change: 'keuangan',
  money_transfer: 'keuangan',
  townhall: 'pemerintahan',
  police: 'pemerintahan',
  post_office: 'pemerintahan',
  courthouse: 'pemerintahan',
  fire_station: 'pemerintahan',
  community_centre: 'pemerintahan',
  kindergarten: 'pendidikan',
  college: 'pendidikan',
  university: 'pendidikan',
  library: 'pendidikan',
  language_school: 'pendidikan',
  driving_school: 'pendidikan',
  training: 'pendidikan',
  fuel: 'otomotif',
  car_wash: 'otomotif',
  parking: 'otomotif',
  charging_station: 'otomotif',
  bus_station: 'transportasi',
  ferry_terminal: 'transportasi',
  taxi: 'transportasi',
};
function kategoriOsm(t) {
  if (t.amenity === 'school') return null;
  if (t.amenity && AMENITY[t.amenity]) return AMENITY[t.amenity];
  if (t.shop)
    return ['car_repair', 'motorcycle', 'motorcycle_repair', 'car', 'tyres', 'car_parts'].includes(t.shop)
      ? 'otomotif'
      : 'belanja';
  if (t.healthcare) return 'kesehatan';
  if (t.tourism)
    return ['hotel', 'guest_house', 'motel', 'hostel', 'chalet', 'apartment', 'camp_site'].includes(t.tourism)
      ? 'penginapan'
      : 'wisata';
  if (t.leisure)
    return ['pitch', 'sports_centre', 'stadium', 'swimming_pool', 'fitness_centre', 'track', 'golf_course'].includes(
      t.leisure,
    )
      ? 'olahraga'
      : 'wisata';
  if (t.historic) return 'wisata';
  if (t.office) return t.office === 'government' ? 'pemerintahan' : 'jasa';
  if (t.craft) return 'jasa';
  if (t.railway === 'station' || t.railway === 'halt' || t.railway === 'stop' || t.public_transport === 'station')
    return 'transportasi';
  if (t.natural && t.natural !== 'tree') return 'alam';
  if (t.landuse === 'residential' || t.place === 'neighbourhood') return 'perumahan';
  if (t.building === 'mosque' || t.building === 'church') return 'ibadah';
  if (t.building === 'school' || t.building === 'university') return null;
  if (t.building === 'hotel') return 'penginapan';
  if (t.building === 'hospital') return 'kesehatan';
  if (t.landuse === 'cemetery' || t.landuse === 'industrial' || t.landuse === 'commercial' || t.landuse === 'retail')
    return 'lain';
  if (t.building || t.man_made || t.amenity || t.sport) return 'lain';
  return t['addr:housenumber'] ? 'lain' : null;
}

// ---------- Kategori dari taksonomi Overture ----------
const OVT_DASAR = {
  convenience_store: 'belanja',
  gas_station: 'otomotif',
  automotive_service: 'otomotif',
  auto_dealer: 'otomotif',
  vehicle_service: 'otomotif',
  vehicle_dealer: 'otomotif',
  vehicle_parts_store: 'otomotif',
  parking: 'otomotif',
  bank_or_credit_union: 'keuangan',
  atm: 'keuangan',
  financial_service: 'keuangan',
  government_office: 'pemerintahan',
  police_station: 'pemerintahan',
  courthouse: 'pemerintahan',
  community_center: 'pemerintahan',
  real_estate_service: 'jasa',
  condominium: 'perumahan',
  park: 'wisata',
  historic_site: 'wisata',
  amusement_park: 'wisata',
  zoo: 'wisata',
  museum: 'wisata',
  garden: 'wisata',
  national_park: 'wisata',
  aquarium: 'wisata',
  monument: 'wisata',
  sculpture_statue: 'wisata',
  river: 'alam',
  mountain: 'alam',
  lake: 'alam',
  beach: 'alam',
  forest: 'alam',
  train_station: 'transportasi',
  public_transit_facility_or_service: 'transportasi',
  airport: 'transportasi',
  travel_service: 'jasa',
  farm: 'lain',
  manufacturer: 'lain',
  bridge: 'lain',
  military_site: 'lain',
  preschool: 'pendidikan',
  college_university: 'pendidikan',
  specialty_school: 'pendidikan',
  library: 'pendidikan',
  tutoring_service: 'pendidikan',
  educational_service: 'pendidikan',
  research_institute: 'pendidikan',
};
const OVT_SEKOLAH = new Set([
  'elementary_school',
  'middle_school',
  'high_school',
  'place_of_learning',
  'education',
  'campus_building',
  'educational_facility',
]);
const OVT_INDUK = {
  food_and_drink: 'makan',
  shopping: 'belanja',
  lodging: 'penginapan',
  health_care: 'kesehatan',
  sports_and_recreation: 'olahraga',
  arts_and_entertainment: 'wisata',
  cultural_and_historic: 'wisata',
  travel_and_transportation: 'transportasi',
  community_and_government: 'pemerintahan',
  services_and_business: 'jasa',
  lifestyle_services: 'jasa',
  geographic_entities: 'alam',
};
function kategoriOverture(p) {
  const dasar = p.basic_category;
  if (OVT_SEKOLAH.has(dasar)) return null;
  if (dasar && /place_of_worship|religious_organization/.test(dasar)) return 'ibadah';
  if (dasar && OVT_DASAR[dasar]) return OVT_DASAR[dasar];
  const induk = p.taxonomy?.hierarchy?.[0];
  if (induk === 'education') return null;
  return OVT_INDUK[induk] ?? 'lain';
}

// ---------- Bantuan ----------
function jarak(a, b) {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}
const normal = (n) =>
  n
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
const mirip = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a)));
/** Nama yang tidak layak tampil: terlalu pendek, hanya angka, atau menyebut rumah pribadi seseorang. */
const namaBuruk = (n) =>
  n.length < 3 || /^[0-9\s.,-]+$/.test(n) || /^(rumah|kediaman|kost?an?)\s+(bapak|pak|bu|ibu|mbah|h\.|hj\.)/i.test(n);
/** Rapikan nama dari Overture yang kadang huruf kapital semua atau berisi emoji. */
function rapikan(n) {
  let s = n
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\u{FE0F}/gu, '')
    .replace(/["“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > 4 && s === s.toUpperCase() && /[A-Z]/.test(s))
    s = s.toLowerCase().replace(/\b\p{L}/gu, (h) => h.toUpperCase());
  return s.length > 80 ? s.slice(0, 77).trimEnd() + '…' : s;
}

/** Nama sering lebih jujur daripada kategori sumber: "Apotek X" pasti kesehatan, "Bengkel X" pasti otomotif. */
const KATA_KATEGORI = [
  [/\b(apotek|apotik|klinik|puskesmas|posyandu|bidan|dokter|rumah sakit|rs|rsud|laboratorium)\b/i, 'kesehatan'],
  [/\b(masjid|mesjid|musholl?a|mushal+a|langgar|surau|gereja|vihara|pura|klenteng)\b/i, 'ibadah'],
  [/\b(bengkel|spbu|pertamina|tambal ban|cuci motor|cuci mobil|steam|dealer|showroom)\b/i, 'otomotif'],
  [/\b(indomaret|alfamart|alfamidi|minimarket|minimart|swalayan|toko|grosir|mart)\b/i, 'belanja'],
  [
    /\b(warung makan|rumah makan|resto|restoran|restaurant|cafe|kafe|kopi|coffee|bakso|mie|mi ayam|sate|seblak|nasi|ayam|soto|martabak|bakery|roti|warteg|pecel|lesehan)\b/i,
    'makan',
  ],
  [/\b(hotel|villa|vila|resort|homestay|guest ?house|penginapan|cottage|glamping|camping ground)\b/i, 'penginapan'],
  [/\b(bank|bri|bni|bca|mandiri|atm|pegadaian|koperasi)\b/i, 'keuangan'],
  [/\b(kantor desa|kantor kecamatan|kelurahan|polsek|polres|koramil|kua|kantor pos|puskesmas)\b/i, 'pemerintahan'],
  [/\b(perumahan|perum|griya|komplek|kompleks|residence|cluster|regency)\b/i, 'perumahan'],
];
const SEKOLAH_NAMA = /^(sd|mi|smp|mts|sma|ma|smk|sdn|smpn|sman|smkn|tk|paud|ra|sdit|smpit|smait)\b/i;
function kategoriAkhir(nama, kat) {
  for (const [pola, k] of KATA_KATEGORI) if (pola.test(nama)) return k === 'makan' && kat === 'penginapan' ? kat : k;
  return kat;
}

const [selatan, barat, utara, timur] = atur.batas;
const diDalam = ([la, lo]) => la >= selatan && la <= utara && lo >= barat && lo <= timur;

// Desa/kelurahan untuk setiap tempat, dengan uji titik di dalam poligon (koordinat ×1e5).
const desaList = wilayah.filter((w) => w.l === 7);
const namaDesa = desaList.map((w) => w.n);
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
