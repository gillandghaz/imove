// SPDX-License-Identifier: GPL-3.0-or-later
// Web Worker: semua pekerjaan berat di luar utas tampilan.
//   rute        : inti Rust (WebAssembly) menghitung rute dari ubin yang dibutuhkan
//   tampilan    : ubin yang terlihat diubah menjadi GeoJSON untuk digambar MapLibre
//   namaJalan   : nama jalan terdekat untuk alamat
//   jalanBernama: geometri jalan dengan nama tertentu di sekitar titik, untuk disorot
// Setiap berkas ubin diambil sekali; byte-nya dipakai inti Rust, hasil uraiannya dipakai tampilan.

/// <reference lib="webworker" />
import urlWasm from './imove_inti.wasm?url';
import type { LatLon } from '@proto/data/tipe';
import { jarak } from '@proto/peta/rute';
import { kunciUbin, uraiUbin, type BerkasUbin, type Ubin } from '@proto/peta/ubin';
import { JaringanCepat } from './jaringan';
import { IntiWasm } from './wasm';
import type { Permintaan } from './pesan';

/** Alamat dasar aplikasi, dikirim lewat nama Worker; jalur relatif di Worker mengacu ke berkas Worker sendiri. */
const dasar = self.name || new URL('../', self.location.href).href;
const byte = new Map<string, Promise<Uint8Array>>();
function muatByte(nama: string): Promise<Uint8Array> {
  let p = byte.get(nama);
  if (!p) {
    p = fetch(new URL(`peta/${nama}`, dasar)).then(async (r) => {
      if (!r.ok) throw new Error(`Gagal memuat ${nama} (HTTP ${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    });
    p.catch(() => byte.delete(nama));
    byte.set(nama, p);
  }
  return p;
}

const terurai = new Map<string, Promise<Ubin | null>>();
let daftarUbin: Promise<Set<string>> | null = null;
function adaUbin(): Promise<Set<string>> {
  daftarUbin ??= muatByte('ubin.json').then(
    (b) => new Set((JSON.parse(new TextDecoder().decode(b)) as { ubin: string[] }).ubin),
  );
  return daftarUbin;
}
function ubin(kunci: string): Promise<Ubin | null> {
  let p = terurai.get(kunci);
  if (!p) {
    p = adaUbin().then(async (ada) =>
      ada.has(kunci)
        ? uraiUbin(kunci, JSON.parse(new TextDecoder().decode(await muatByte(`ubin/${kunci}.json`))) as BerkasUbin)
        : null,
    );
    p.catch(() => terurai.delete(kunci));
    terurai.set(kunci, p);
  }
  return p;
}

const inti = IntiWasm.muat(fetch(urlWasm));
const jaringan = inti.then((i) => new JaringanCepat(i, muatByte));

/** Garis ruas sebagai koordinat [bujur, lintang] untuk GeoJSON. */
const garis = (c: number[]) => {
  const h: [number, number][] = [];
  for (let i = 0; i < c.length; i += 2) h.push([c[i + 1]! / 1e5, c[i]! / 1e5]);
  return h;
};

/** Fitur GeoJSON satu ubin, disimpan supaya ubin yang sama tidak diubah dua kali. */
const fitur = new Map<string, GeoJSON.Feature[]>();
async function fiturUbin(k: string): Promise<GeoJSON.Feature[]> {
  const ada = fitur.get(k);
  if (ada) return ada;
  const u = await ubin(k);
  const f: GeoJSON.Feature[] = [];
  if (u) {
    for (const r of u.ruas)
      f.push({
        type: 'Feature',
        properties: { t: 'jalan', k: r.f & 7, ...(r.n ? { n: r.n } : {}) },
        geometry: { type: 'LineString', coordinates: garis(r.c) },
      });
    for (const s of u.sungai)
      f.push({ type: 'Feature', properties: { t: 'sungai' }, geometry: { type: 'LineString', coordinates: garis(s) } });
    for (const a of u.air)
      f.push({
        type: 'Feature',
        properties: { t: 'air' },
        geometry: { type: 'Polygon', coordinates: a.map((r) => [...garis(r), garis(r)[0]!]) },
      });
  }
  fitur.set(k, f);
  return f;
}

/** Nama jalan terdekat dalam 150 m. */
async function namaJalan(p: LatLon): Promise<string | undefined> {
  const u = await ubin(kunciUbin(p));
  if (!u) return undefined;
  const y = p[0] * 1e5;
  const x = p[1] * 1e5;
  const kx = Math.cos((p[0] * Math.PI) / 180);
  let terbaik: string | undefined;
  let min = 150 / 1.11;
  for (const r of u.ruas)
    for (let i = 0; i + 3 < r.c.length; i += 2) {
      const ay = r.c[i]! - y;
      const ax = (r.c[i + 1]! - x) * kx;
      const dy = r.c[i + 2]! - y - ay;
      const dx = (r.c[i + 3]! - x) * kx - ax;
      const p2 = dx * dx + dy * dy;
      const t = p2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / p2)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < min) {
        min = d;
        terbaik = r.n;
      }
    }
  return terbaik;
}

/** Semua ruas bernama `nama` dalam ±3 km dari titik (ubin sekitar), sebagai garis GeoJSON. */
async function jalanBernama(nama: string, p: LatLon): Promise<[number, number][][]> {
  const kunci: string[] = [];
  for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) kunci.push(kunciUbin([p[0] + dy * 0.05, p[1] + dx * 0.05]));
  const hasil: [number, number][][] = [];
  for (const k of new Set(kunci)) {
    const u = await ubin(k);
    if (!u) continue;
    for (const r of u.ruas) if (r.n === nama && jarak([r.c[0]! / 1e5, r.c[1]! / 1e5], p) < 3000) hasil.push(garis(r.c));
  }
  return hasil;
}

self.onmessage = async (e: MessageEvent<Permintaan>) => {
  const m = e.data;
  try {
    let hasil: unknown;
    switch (m.jenis) {
      case 'rute':
        hasil = await (await jaringan).ruteLentur(m.dari, m.ke, m.moda, m.nama);
        break;
      case 'tersedia':
        hasil = await (await jaringan).tersedia(m.p);
        break;
      case 'tampilan': {
        const daftar = await Promise.all(m.kunci.map((k) => fiturUbin(k)));
        hasil = { type: 'FeatureCollection', features: daftar.flat() } satisfies GeoJSON.FeatureCollection;
        break;
      }
      case 'namaJalan':
        hasil = await namaJalan(m.p);
        break;
      case 'jalanBernama':
        hasil = await jalanBernama(m.nama, m.p);
        break;
      case 'adaUbin':
        hasil = [...(await adaUbin())];
        break;
    }
    self.postMessage({ id: m.id, hasil });
  } catch (err) {
    self.postMessage({ id: m.id, galat: err instanceof Error ? err.message : String(err) });
  }
};
