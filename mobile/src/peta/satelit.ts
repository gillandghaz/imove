// SPDX-License-Identifier: GPL-3.0-or-later
// Lapisan Satelit: Sentinel-2 cloudless 2016 dari EOX IT Services GmbH, lisensi CC BY 4.0 (boleh disimpan dan
// dipakai offline dengan atribusi). Ketajaman ±10 m per piksel, jadi ubin hanya sampai zoom 14; di atasnya MapLibre
// memperbesar ubin zoom 14.
//
// Offline: setiap ubin yang pernah tampil disimpan di perangkat (IndexedDB, berjalan di Android, iPhone, dan
// browser), dan pengguna bisa mengunduh satu area sekaligus seperti peta offline pada umumnya. Saat offline, ubin
// diambil dari perangkat.

import * as maplibregl from 'maplibre-gl';

export const ATRIBUSI_SATELIT =
  'Satelit: <a href="https://s2maps.eu">Sentinel-2 cloudless 2016</a> oleh EOX IT Services GmbH (data Copernicus Sentinel 2016 yang diolah), CC BY 4.0';
export const ZOOM_MAKS_SATELIT = 14;
/** Ukuran rata-rata satu ubin JPEG di Jawa Barat, untuk perkiraan ukuran unduhan. */
export const RATA_UKURAN_UBIN = 14_000;
const URL_UBIN = (z: number, x: number, y: number) =>
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;

// ---------- Penyimpanan di perangkat ----------
let db: Promise<IDBDatabase> | null = null;
function buka(): Promise<IDBDatabase> {
  db ??= new Promise((ok, gagal) => {
    const r = indexedDB.open('imove-satelit', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ubin');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => gagal(r.error);
  });
  return db;
}
async function ambilSimpan(k: string): Promise<ArrayBuffer | undefined> {
  const d = await buka();
  return new Promise((ok, gagal) => {
    const r = d.transaction('ubin').objectStore('ubin').get(k);
    r.onsuccess = () => ok(r.result as ArrayBuffer | undefined);
    r.onerror = () => gagal(r.error);
  });
}
async function taruh(k: string, data: ArrayBuffer): Promise<void> {
  const d = await buka();
  return new Promise((ok, gagal) => {
    const t = d.transaction('ubin', 'readwrite');
    t.objectStore('ubin').put(data, k);
    t.oncomplete = () => ok();
    t.onerror = () => gagal(t.error);
  });
}
async function adaSimpan(k: string): Promise<boolean> {
  const d = await buka();
  return new Promise((ok) => {
    const r = d.transaction('ubin').objectStore('ubin').count(k);
    r.onsuccess = () => ok(r.result > 0);
    r.onerror = () => ok(false);
  });
}

/** Jumlah ubin dan perkiraan ukuran data satelit di perangkat. */
export async function ukuranOffline(): Promise<{ ubin: number; byte: number }> {
  const d = await buka();
  return new Promise((ok) => {
    let ubin = 0;
    let byte = 0;
    const r = d.transaction('ubin').objectStore('ubin').openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return ok({ ubin, byte });
      ubin++;
      byte += (c.value as ArrayBuffer).byteLength;
      c.continue();
    };
    r.onerror = () => ok({ ubin, byte });
  });
}

export async function hapusOffline(): Promise<void> {
  const d = await buka();
  return new Promise((ok, gagal) => {
    const t = d.transaction('ubin', 'readwrite');
    t.objectStore('ubin').clear();
    t.oncomplete = () => ok();
    t.onerror = () => gagal(t.error);
  });
}

async function unduhUbin(z: number, x: number, y: number, sinyal?: AbortSignal): Promise<ArrayBuffer> {
  const r = await fetch(URL_UBIN(z, x, y), { signal: sinyal ?? null });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

/** Protokol `satelit://z/x/y` untuk MapLibre: dari perangkat dulu, lalu internet (dan disimpan). */
export function pasangProtokolSatelit() {
  maplibregl.addProtocol('satelit', async (params, abort) => {
    const [z, x, y] = params.url.replace('satelit://', '').split('/').map(Number) as [number, number, number];
    const k = `${z}/${x}/${y}`;
    const simpan = await ambilSimpan(k).catch(() => undefined);
    if (simpan) return { data: simpan };
    const data = await unduhUbin(z, x, y, abort.signal);
    void taruh(k, data).catch(() => undefined);
    return { data };
  });
}

// ---------- Unduh area ----------
const keUbin = (lat: number, lon: number, z: number): [number, number] => {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n)];
};

/** Daftar ubin satelit zoom 8–14 yang menutup kotak [selatan, barat, utara, timur]. */
export function ubinArea(s: number, b: number, u: number, t: number): [number, number, number][] {
  const hasil: [number, number, number][] = [];
  for (let z = 8; z <= ZOOM_MAKS_SATELIT; z++) {
    const [x0, y0] = keUbin(u, b, z);
    const [x1, y1] = keUbin(s, t, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) hasil.push([z, x, y]);
  }
  return hasil;
}

/** Unduh semua ubin area; yang sudah ada dilewati. Pemanggil bisa membatalkan lewat `sinyal`. */
export async function unduhArea(
  daftar: [number, number, number][],
  kemajuan: (selesai: number, total: number) => void,
  sinyal: AbortSignal,
): Promise<{ berhasil: number; gagal: number }> {
  let i = 0;
  let selesai = 0;
  let gagal = 0;
  const pekerja = async () => {
    while (i < daftar.length && !sinyal.aborted) {
      const [z, x, y] = daftar[i++]!;
      const k = `${z}/${x}/${y}`;
      try {
        if (!(await adaSimpan(k))) await taruh(k, await unduhUbin(z, x, y, sinyal));
      } catch {
        if (!sinyal.aborted) gagal++;
      }
      selesai++;
      kemajuan(selesai, daftar.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, pekerja));
  return { berhasil: selesai - gagal, gagal };
}
