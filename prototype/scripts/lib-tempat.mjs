// SPDX-License-Identifier: GPL-3.0-or-later
// Aturan bersama untuk tempat (POI): kategori dari tag OpenStreetMap dan taksonomi Overture Maps, perapian nama,
// dan pencocokan kembaran. Dipakai bangun-poi.mjs (sekitar Caringin) dan bangun-tempat-jabar.mjs (se-Jawa Barat),
// supaya kedua keluaran memakai skema kategori yang sama.

/** Urutan kategori dipakai sebagai indeks di berkas keluaran; label dan warna ada di aplikasi. */
export const KATEGORI = [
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
export const K = Object.fromEntries(KATEGORI.map((k, i) => [k, i]));

// ---------- Kategori dari tag OpenStreetMap ----------
export const AMENITY = {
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
export function kategoriOsm(t) {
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
export const OVT_DASAR = {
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
export const OVT_SEKOLAH = new Set([
  'elementary_school',
  'middle_school',
  'high_school',
  'place_of_learning',
  'education',
  'campus_building',
  'educational_facility',
]);
export const OVT_INDUK = {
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
export function kategoriOverture(p) {
  const dasar = p.basic_category;
  if (OVT_SEKOLAH.has(dasar)) return null;
  if (dasar && /place_of_worship|religious_organization/.test(dasar)) return 'ibadah';
  if (dasar && OVT_DASAR[dasar]) return OVT_DASAR[dasar];
  const induk = p.taxonomy?.hierarchy?.[0];
  if (induk === 'education') return null;
  return OVT_INDUK[induk] ?? 'lain';
}

// ---------- Bantuan ----------
export function jarak(a, b) {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}
export const normal = (n) =>
  n
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
export const mirip = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a)));
/** Nama yang tidak layak tampil: terlalu pendek, hanya angka, atau menyebut rumah pribadi seseorang. */
export const namaBuruk = (n) =>
  n.length < 3 || /^[0-9\s.,-]+$/.test(n) || /^(rumah|kediaman|kost?an?)\s+(bapak|pak|bu|ibu|mbah|h\.|hj\.)/i.test(n);
/** Rapikan nama dari Overture yang kadang huruf kapital semua atau berisi emoji. */
export function rapikan(n) {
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
export const KATA_KATEGORI = [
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
export const SEKOLAH_NAMA = /^(sd|mi|smp|mts|sma|ma|smk|sdn|smpn|sman|smkn|tk|paud|ra|sdit|smpit|smait)\b/i;
export function kategoriAkhir(nama, kat) {
  for (const [pola, k] of KATA_KATEGORI) if (pola.test(nama)) return k === 'makan' && kat === 'penginapan' ? kat : k;
  return kat;
}

export function dalamCincin(c, y, x) {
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
