// SPDX-License-Identifier: GPL-3.0-or-later
// Mengolah data OpenStreetMap mentah di .cache/ menjadi:
//   data/peta/jaringan.json : ruas jalan antarsimpang (untuk peta offline dan pencarian rute di aplikasi),
//                             sungai, zebra cross, lampu lalu lintas, kantor polisi, dan batas kecamatan
//   data/peta/sekolah.json  : semua sekolah bernama beserta jenjang dan jaraknya ke Jalan Raya
// Koordinat disimpan sebagai bilangan bulat derajat × 100000 (ketelitian ±1 m) supaya berkas kecil.
// Data OpenStreetMap © kontributor OpenStreetMap, lisensi ODbL 1.0.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const folderPeta = resolve(akar, '../data/peta');
const baca = async (berkas) => JSON.parse(await readFile(berkas, 'utf8'));

let jalan, sekolahMentah, batasMentah, fasilitasMentah, tempatMentah;
try {
  jalan = await baca(resolve(akar, '.cache/osm-jalan.json'));
  sekolahMentah = await baca(resolve(akar, '.cache/osm-sekolah.json'));
  batasMentah = await baca(resolve(akar, '.cache/osm-batas.json'));
  fasilitasMentah = await baca(resolve(akar, '.cache/osm-fasilitas.json'));
  tempatMentah = await baca(resolve(akar, '.cache/osm-tempat.json'));
} catch {
  console.error('Data mentah belum lengkap. Jalankan `npm run peta:unduh` dulu.');
  process.exit(1);
}

const ATRIBUSI = 'Data peta © kontributor OpenStreetMap (ODbL 1.0)';
const bulat = (n) => Math.round(n * 1e5);
const ke = (p) => [bulat(p.lat), bulat(p.lon)];

/** Urutan kelas dipakai sebagai indeks di berkas keluaran. */
const KELAS = ['raya', 'tol', 'sedang', 'kecil', 'setapak'];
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

function jarak(a, b) {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

// ---------- Jaringan jalan ----------
const jalanOsm = jalan.elements.filter((e) => e.type === 'way' && KELAS_JALAN[e.tags.highway]);
const pakai = new Map();
for (const w of jalanOsm) {
  w.nodes.forEach((n, i) => {
    const ujung = i === 0 || i === w.nodes.length - 1;
    pakai.set(n, (pakai.get(n) ?? 0) + (ujung ? 2 : 1));
  });
}

const indeksSimpul = new Map();
const simpul = [];
const idSimpul = (osmId, pos) => {
  if (!indeksSimpul.has(osmId)) {
    indeksSimpul.set(osmId, simpul.length);
    simpul.push(pos);
  }
  return indeksSimpul.get(osmId);
};

const ruas = [];
for (const w of jalanOsm) {
  const kelas = KELAS.indexOf(KELAS_JALAN[w.tags.highway]);
  const nama = w.tags.name?.trim() || (KELAS[kelas] === 'raya' ? 'Jalan Raya' : undefined);
  const satuArah = w.tags.oneway === 'yes';
  const tangga = w.tags.highway === 'steps';
  let mulai = 0;
  for (let i = 1; i < w.nodes.length; i++) {
    const potong = i === w.nodes.length - 1 || (pakai.get(w.nodes[i]) ?? 0) > 1;
    if (!potong) continue;
    const geom = w.geometry.slice(mulai, i + 1).map(ke);
    const datar = [];
    for (const [lat, lon] of geom) {
      if (datar.length && datar.at(-2) === lat && datar.at(-1) === lon) continue;
      datar.push(lat, lon);
    }
    if (datar.length >= 4) {
      const r = {
        a: idSimpul(w.nodes[mulai], geom[0]),
        b: idSimpul(w.nodes[i], geom.at(-1)),
        k: kelas,
        c: datar,
      };
      if (nama) r.n = nama;
      if (satuArah) r.o = 1;
      if (tangga) r.t = 1;
      ruas.push(r);
    }
    mulai = i;
  }
}

const sungai = jalan.elements
  .filter((e) => e.type === 'way' && e.tags.waterway === 'river')
  .map((w) => w.geometry.flatMap((p) => ke(p)));
const titikNode = (syarat) => jalan.elements.filter((e) => e.type === 'node' && syarat(e.tags)).map((e) => ke(e));
const zebra = titikNode((t) => t.highway === 'crossing');
const lampu = titikNode((t) => t.highway === 'traffic_signals');
const polisi = jalan.elements
  .filter((e) => e.type === 'node' && e.tags.amenity === 'police')
  .map((e) => ({ nama: e.tags.name ?? 'Kantor polisi', posisi: ke(e) }));

// ---------- Batas kecamatan: sambung potongan garis "outer" menjadi satu cincin ----------
const potongan = batasMentah.elements[0].members.filter((m) => m.role === 'outer').map((m) => m.geometry.map(ke));
const cincin = potongan.shift();
const sama = (p, q) => p[0] === q[0] && p[1] === q[1];
while (potongan.length) {
  const akhir = cincin.at(-1);
  const i = potongan.findIndex((g) => sama(g[0], akhir) || sama(g.at(-1), akhir));
  if (i < 0) break;
  const g = potongan.splice(i, 1)[0];
  cincin.push(...(sama(g[0], akhir) ? g : g.reverse()).slice(1));
}
// Sederhanakan: buang titik yang berjarak < 25 m dari titik sebelumnya.
const batas = [];
for (const p of cincin) {
  const sebelum = batas.at(-1);
  if (!sebelum || jarak([sebelum[0] / 1e5, sebelum[1] / 1e5], [p[0] / 1e5, p[1] / 1e5]) > 25) batas.push(p);
}

// ---------- Sekolah ----------
const titikRaya = ruas
  .filter((r) => KELAS[r.k] === 'raya')
  .flatMap((r) => {
    const t = [];
    for (let i = 0; i < r.c.length; i += 2) t.push([r.c[i] / 1e5, r.c[i + 1] / 1e5]);
    return t;
  });

function jenjang(nama) {
  const kata = nama.trim().split(/\s+/)[0].toUpperCase();
  if (/^(SMA|SMAN|SMAS|SMK|SMKN|SMKS|MA|MAN|MAS)$/.test(kata)) return 'sma';
  if (/^(SMP|SMPN|SMPS|SMPIT|MTS|MTSN|MTSS)$/.test(kata)) return 'smp';
  if (/^(SD|SDN|SDS|SDIT|MI|MIN|MIS)$/.test(kata)) return 'sd';
  return null;
}

/** Titik di dalam poligon (ray casting) dengan koordinat bilangan bulat ×1e5. */
function diDalamBatas(pos) {
  const x = pos[1] * 1e5;
  const y = pos[0] * 1e5;
  let dalam = false;
  for (let i = 0, j = cincin.length - 1; i < cincin.length; j = i++) {
    const [yi, xi] = cincin[i];
    const [yj, xj] = cincin[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}

const sekolah = [];
const tambahSekolah = (id, nama, daftarJenjang, pos, sumber) => {
  const jarakRaya = Math.min(...titikRaya.map((t) => jarak(pos, t)));
  sekolah.push({
    id,
    nama,
    jenjang: daftarJenjang,
    posisi: [Math.round(pos[0] * 1e5) / 1e5, Math.round(pos[1] * 1e5) / 1e5],
    jarakRaya: Math.round(jarakRaya / 10) * 10,
    caringin: diDalamBatas(pos),
    ...(sumber ? { sumber } : {}),
  });
};

for (const e of sekolahMentah.elements) {
  const nama = e.tags.name?.trim();
  if (!nama) continue;
  const pos = e.type === 'node' ? [e.lat, e.lon] : [e.center.lat, e.center.lon];
  const bagian = nama.split(';').map((s) => s.trim());
  const daftarJenjang = [...new Set(bagian.map(jenjang).filter(Boolean))];
  if (!daftarJenjang.length) continue;
  tambahSekolah(`osm-${e.type[0]}${e.id}`, bagian.join(' dan '), daftarJenjang, pos);
}

// Sekolah yang belum ada di OpenStreetMap, dari data/peta/sekolah-tambahan.json.
const tambahan = await baca(resolve(folderPeta, 'sekolah-tambahan.json'));
for (const t of tambahan.sekolah) {
  const kembar = sekolah.some((s) => s.nama.toLowerCase() === t.nama.toLowerCase() || jarak(s.posisi, t.posisi) < 30);
  if (kembar) console.warn(`  ! ${t.nama} sudah ada di OpenStreetMap, hapus dari sekolah-tambahan.json`);
  else tambahSekolah(t.id, t.nama, t.jenjang, t.posisi, t.sumber);
}
sekolah.sort((x, y) => x.nama.localeCompare(y.nama, 'id'));

await writeFile(
  resolve(folderPeta, 'jaringan.json'),
  JSON.stringify({
    atribusi: ATRIBUSI,
    kelas: KELAS,
    simpul: simpul.length,
    ruas,
    sungai,
    zebra,
    lampu,
    polisi,
    batas,
  }) + '\n',
);
// ---------- Fasilitas umum ----------
const JENIS_FASILITAS = {
  place_of_worship: 'ibadah',
  hospital: 'kesehatan',
  clinic: 'kesehatan',
  doctors: 'kesehatan',
  police: 'polisi',
  marketplace: 'pasar',
  fuel: 'spbu',
  bus_station: 'halte',
  bus_stop: 'halte',
};
const NAMA_BAWAAN = {
  ibadah: 'Tempat ibadah',
  kesehatan: 'Fasilitas kesehatan',
  polisi: 'Kantor polisi',
  pasar: 'Pasar',
  spbu: 'SPBU',
  halte: 'Halte',
};
const fasilitas = fasilitasMentah.elements
  .map((e) => {
    const jenis = JENIS_FASILITAS[e.tags.amenity ?? e.tags.highway];
    const pos = e.type === 'node' ? [e.lat, e.lon] : [e.center.lat, e.center.lon];
    return jenis ? { j: jenis, n: e.tags.name?.trim() || NAMA_BAWAAN[jenis], p: [bulat(pos[0]), bulat(pos[1])] } : null;
  })
  .filter(Boolean);
await writeFile(resolve(folderPeta, 'fasilitas.json'), JSON.stringify({ atribusi: ATRIBUSI, fasilitas }) + '\n');

// ---------- Daftar tempat untuk pencarian alamat ----------
// Desa dan kampung dari node place dan relasi batas desa (admin_level 7).
const desa = [];
for (const e of tempatMentah.elements) {
  const nama = e.tags.name?.trim();
  if (!nama) continue;
  const pos = e.type === 'node' ? [e.lat, e.lon] : e.center ? [e.center.lat, e.center.lon] : null;
  if (!pos) continue;
  if (/^(jalan|jl\.?|gang|gg\.?) /i.test(nama)) continue;
  const resmi = e.type === 'relation' && e.tags.admin_level === '7';
  const jenis = /^(perumahan|komplek|kompleks|griya|villa|vila|taman|cluster|grand) /i.test(nama)
    ? 'perumahan'
    : /^(pesantren|pondok|ponpes) /i.test(nama)
      ? 'pesantren'
      : resmi || e.tags.place === 'village' || e.tags.place === 'town'
        ? 'desa'
        : 'kampung';
  const kembar = desa.find((d) => d.n.toLowerCase() === nama.toLowerCase() && jarak(d.pos, pos) < 3000);
  if (kembar) {
    kembar.resmi ||= resmi;
    continue;
  }
  desa.push({ n: nama, j: jenis, pos, resmi });
}
const desaTerdekat = (pos) => {
  let terbaik = null;
  let min = Infinity;
  for (const d of desa) {
    if (!d.resmi) continue;
    const x = jarak(pos, d.pos);
    if (x < min) {
      min = x;
      terbaik = d;
    }
  }
  return terbaik && min < 4000 ? terbaik.n : undefined;
};

// Jalan bernama: ruas dengan nama sama dikelompokkan per sel 2 km supaya jalan panjang tetap satu entri per daerah.
const kelompokJalan = new Map();
for (const r of ruas) {
  if (!r.n) continue;
  const tengah = Math.floor(r.c.length / 4) * 2;
  const pos = [r.c[tengah] / 1e5, r.c[tengah + 1] / 1e5];
  const kunci = `${r.n}|${Math.round(pos[0] / 0.018)}|${Math.round(pos[1] / 0.018)}`;
  const k = kelompokJalan.get(kunci);
  if (k) k.titik.push(pos);
  else kelompokJalan.set(kunci, { n: r.n, titik: [pos] });
}
const tempat = [];
const tambahTempat = (n, j, pos, d) =>
  tempat.push({ n, j, p: [bulat(pos[0]), bulat(pos[1])], ...(d && d !== n ? { d } : {}) });
for (const k of kelompokJalan.values()) {
  const rata = [
    k.titik.reduce((a, p) => a + p[0], 0) / k.titik.length,
    k.titik.reduce((a, p) => a + p[1], 0) / k.titik.length,
  ];
  const pos = k.titik.reduce((a, p) => (jarak(p, rata) < jarak(a, rata) ? p : a));
  tambahTempat(k.n, 'jalan', pos, desaTerdekat(pos));
}
for (const d of desa) tambahTempat(d.n, d.j, d.pos, d.resmi ? undefined : desaTerdekat(d.pos));
for (const f of fasilitas) {
  if (Object.values(NAMA_BAWAAN).includes(f.n)) continue;
  const pos = [f.p[0] / 1e5, f.p[1] / 1e5];
  tambahTempat(f.n, f.j, pos, desaTerdekat(pos));
}
// ---------- Batas wilayah untuk alamat lengkap ----------
// Desa/kelurahan (admin_level 7), kecamatan (6), dan kabupaten/kota (5). Koordinat disederhanakan
// (Douglas-Peucker) supaya berkas kecil; ketelitian ±30 m untuk desa sudah cukup untuk alamat.
let wilayahMentah = { elements: [] };
try {
  wilayahMentah = await baca(resolve(akar, '.cache/osm-wilayah.json'));
} catch {
  console.warn('  ! .cache/osm-wilayah.json belum ada, alamat lengkap dilewati.');
}

function sederhanakan(titik, toleransi) {
  if (titik.length < 4) return titik;
  // Cincin tertutup: ujungnya sama, jadi dibelah dua dulu supaya garis acuannya tidak nol.
  if (sama(titik[0], titik.at(-1))) {
    const tengah = Math.floor(titik.length / 2);
    return [
      ...sederhanakan(titik.slice(0, tengah + 1), toleransi),
      ...sederhanakan(titik.slice(tengah), toleransi).slice(1),
    ];
  }
  const simpan = new Uint8Array(titik.length);
  simpan[0] = simpan[titik.length - 1] = 1;
  const tumpukan = [[0, titik.length - 1]];
  while (tumpukan.length) {
    const [a, z] = tumpukan.pop();
    let maks = 0;
    let indeks = -1;
    const [ay, ax] = titik[a];
    const [zy, zx] = titik[z];
    const dx = zx - ax;
    const dy = zy - ay;
    const panjang = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < z; i++) {
      const [y, x] = titik[i];
      const d = Math.abs(dy * x - dx * y + zx * ay - zy * ax) / panjang;
      if (d > maks) {
        maks = d;
        indeks = i;
      }
    }
    if (maks > toleransi && indeks > 0) {
      simpan[indeks] = 1;
      tumpukan.push([a, indeks], [indeks, z]);
    }
  }
  return titik.filter((_, i) => simpan[i]);
}

function cincinDari(anggota) {
  const potong = anggota.filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry.map(ke));
  const hasilCincin = [];
  while (potong.length) {
    const ring = potong.shift();
    let maju = true;
    while (maju && !sama(ring[0], ring.at(-1))) {
      maju = false;
      const akhir = ring.at(-1);
      const i = potong.findIndex((g) => sama(g[0], akhir) || sama(g.at(-1), akhir));
      if (i >= 0) {
        const g = potong.splice(i, 1)[0];
        ring.push(...(sama(g[0], akhir) ? g : g.reverse()).slice(1));
        maju = true;
      }
    }
    if (ring.length >= 4) hasilCincin.push(ring);
  }
  return hasilCincin;
}

const TOLERANSI = { 5: 200, 6: 80, 7: 30 }; // satuan ×1e-5 derajat (≈ 1,1 m)
const wilayah = [];
for (const e of wilayahMentah.elements) {
  const level = Number(e.tags.admin_level);
  const nama = (e.tags.official_name || e.tags.name || '').trim();
  if (!nama || !e.members) continue;
  const kode = e.tags['ref:kemendagri'] ?? '';
  const jenis =
    level === 7
      ? kode.split('.')[3]?.startsWith('1')
        ? 'Kelurahan'
        : 'Desa'
      : level === 6
        ? 'Kecamatan'
        : nama.startsWith('Kota')
          ? 'Kota'
          : 'Kabupaten';
  const namaPendek = nama.replace(/^(Kabupaten|Kota|Kab)\s+/i, '');
  const cincin = cincinDari(e.members).map((r) => sederhanakan(r, TOLERANSI[level]).flat());
  if (!cincin.length) continue;
  wilayah.push({
    n: namaPendek,
    l: level,
    j: jenis,
    ...(e.tags.postal_code ? { kp: e.tags.postal_code } : {}),
    c: cincin,
    kab: kode.split('.').slice(0, 2).join('.'),
    kec: level === 7 ? kode.split('.').slice(0, 3).join('.') : '',
  });
}
// Kode pos yang salah ketik di OSM (misalnya Desa Caringin bertanda 44166, padahal Kab. Bogor 16xxx)
// dibuang bila dua angka depannya berbeda dari kebanyakan desa lain di kabupaten yang sama.
const awalanKab = new Map();
for (const w of wilayah)
  if (w.kp && w.kab) {
    const hitung = awalanKab.get(w.kab) ?? {};
    hitung[w.kp.slice(0, 2)] = (hitung[w.kp.slice(0, 2)] ?? 0) + 1;
    awalanKab.set(w.kab, hitung);
  }
for (const w of wilayah) {
  const hitung = awalanKab.get(w.kab);
  if (w.kp && hitung) {
    const terbanyak = Object.entries(hitung).sort((a, b) => b[1] - a[1])[0][0];
    if (w.kp.slice(0, 2) !== terbanyak) {
      // Ganti dengan kode pos yang paling banyak dipakai desa lain di kecamatan yang sama.
      const tetangga = wilayah.filter((x) => x !== w && x.kec && x.kec === w.kec && x.kp?.startsWith(terbanyak));
      const jumlah = {};
      for (const x of tetangga) jumlah[x.kp] = (jumlah[x.kp] ?? 0) + 1;
      const pengganti = Object.entries(jumlah).sort((a, b) => b[1] - a[1])[0]?.[0];
      console.warn(
        `  ! Kode pos ${w.kp} untuk ${w.j} ${w.n} tidak cocok dengan kabupatennya, diganti ${pengganti ?? '(kosong)'}.`,
      );
      if (pengganti) w.kp = pengganti;
      else delete w.kp;
    }
  }
}
for (const w of wilayah) {
  delete w.kab;
  delete w.kec;
}
await writeFile(
  resolve(folderPeta, 'wilayah.json'),
  JSON.stringify({ atribusi: ATRIBUSI, provinsi: 'Jawa Barat', wilayah }) + '\n',
);

// ---------- Seluruh Jawa Barat: nama tempat dan batas kabupaten/kecamatan ----------
// Hanya untuk pencarian dan alamat. Rute offline tetap dibatasi pada wilayah di pengaturan.json.
try {
  const jabarBatas = await baca(resolve(akar, '.cache/osm-jabar-batas.json'));
  const jabarTempat = await baca(resolve(akar, '.cache/osm-jabar-tempat.json'));
  const TOL_JABAR = { 5: 300, 6: 120 };
  const batasJabar = [];
  for (const e of jabarBatas.elements) {
    const level = Number(e.tags.admin_level);
    const nama = (e.tags.official_name || e.tags.name || '').trim();
    if (!nama || !e.members) continue;
    const jenis = level === 6 ? 'Kecamatan' : nama.startsWith('Kota') ? 'Kota' : 'Kabupaten';
    const cincin = cincinDari(e.members).map((r) => sederhanakan(r, TOL_JABAR[level]).flat());
    if (cincin.length)
      batasJabar.push({ n: nama.replace(/^(Kabupaten|Kota|Kab)\s+/i, ''), l: level, j: jenis, c: cincin });
  }
  const dalam = (w, [lat, lon]) =>
    w.c.some((c) => {
      let isi = false;
      for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) {
        const yi = c[i] / 1e5;
        const xi = c[i + 1] / 1e5;
        const yj = c[j] / 1e5;
        const xj = c[j + 1] / 1e5;
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) isi = !isi;
      }
      return isi;
    });
  const tempatJabar = [];
  for (const e of jabarTempat.elements) {
    const nama = e.tags.name?.trim();
    if (!nama) continue;
    const pos = [e.lat, e.lon];
    const kec = batasJabar.find((w) => w.l === 6 && dalam(w, pos));
    const kab = batasJabar.find((w) => w.l === 5 && dalam(w, pos));
    const konteks = [kec && `Kec. ${kec.n}`, kab && `${kab.j === 'Kota' ? 'Kota' : 'Kab.'} ${kab.n}`]
      .filter(Boolean)
      .join(', ');
    tempatJabar.push({
      n: nama,
      j: e.tags.place === 'city' || e.tags.place === 'town' ? 'kota' : 'desa',
      p: [bulat(pos[0]), bulat(pos[1])],
      ...(konteks ? { d: konteks } : {}),
    });
  }
  for (const w of batasJabar) {
    // Titik tengah kotak batas sebagai lokasi pencarian kabupaten/kecamatan.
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
    tempatJabar.push({
      n: `${w.j === 'Kota' ? 'Kota' : w.j === 'Kabupaten' ? 'Kabupaten' : 'Kecamatan'} ${w.n}`,
      j: w.l === 6 ? 'kecamatan' : 'kabupaten',
      p: [Math.round((s + u) / 2), Math.round((b + t) / 2)],
    });
  }
  await writeFile(
    resolve(folderPeta, 'jabar.json'),
    JSON.stringify({ atribusi: ATRIBUSI, batas: batasJabar, tempat: tempatJabar }) + '\n',
  );
  console.log(`  Jawa Barat: ${batasJabar.length} batas, ${tempatJabar.length} tempat.`);
} catch (err) {
  console.warn('  ! Data Jawa Barat dilewati:', err.message);
}

await writeFile(resolve(folderPeta, 'tempat.json'), JSON.stringify({ atribusi: ATRIBUSI, tempat }) + '\n');

// Sekolah resmi yang belum ada di OSM: posisi hanya perkiraan (tengah desa atau kecamatan), tanpa rute.
const tengahKotak = (cincinDatar) => {
  let s = Infinity,
    u = -Infinity,
    b = Infinity,
    t = -Infinity;
  for (const c of cincinDatar)
    for (let i = 0; i < c.length; i += 2) {
      s = Math.min(s, c[i]);
      u = Math.max(u, c[i]);
      b = Math.min(b, c[i + 1]);
      t = Math.max(t, c[i + 1]);
    }
  return [Math.round((s + u) / 2) / 1e5, Math.round((b + t) / 2) / 1e5];
};
const belum = await baca(resolve(folderPeta, 'sekolah-belum-dipetakan.json'));
const tengahKecamatan = tengahKotak([cincin.flat()]);
const normalDesa = (n) => n.toLowerCase().replace(/\s+/g, '');
for (const x of belum.sekolah) {
  const desaW = x.desa && wilayah.find((w) => w.l === 7 && normalDesa(w.n) === normalDesa(x.desa));
  sekolah.push({
    id: x.id,
    nama: x.nama,
    jenjang: x.jenjang,
    posisi: desaW ? tengahKotak(desaW.c) : tengahKecamatan,
    jarakRaya: 0,
    caringin: true,
    belumDipetakan: true,
    alamat: [x.alamat, x.desa && `Desa ${x.desa}`].filter(Boolean).join(', '),
    npsn: x.npsn,
  });
}
sekolah.sort((x, y) => x.nama.localeCompare(y.nama, 'id'));

await writeFile(resolve(folderPeta, 'sekolah.json'), JSON.stringify({ atribusi: ATRIBUSI, sekolah }, null, 1) + '\n');

const hitung = (j) => sekolah.filter((s) => s.jenjang.includes(j)).length;
console.log(
  `Selesai: ${ruas.length} ruas, ${fasilitas.length} fasilitas, ${tempat.length} tempat, ${simpul.length} simpang, ${zebra.length} zebra cross, ${sekolah.length} sekolah ` +
    `(SMP ${hitung('smp')}, SMA/SMK ${hitung('sma')}, SD ${hitung('sd')}; ${sekolah.filter((s) => s.caringin).length} di Kec. Caringin), batas ${batas.length} titik.`,
);
