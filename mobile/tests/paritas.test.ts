// SPDX-License-Identifier: GPL-3.0-or-later
// Uji paritas: inti Rust (WebAssembly) harus memberi hasil yang sama dengan versi TypeScript yang sudah teruji,
// untuk rute dekat, rute jauh, pejalan kaki, dan sepeda.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import dataSekolah from '@data/peta/sekolah.json';
import type { LatLon, Moda } from '@proto/data/tipe';
import type { HasilRute } from '@proto/peta/rute';
import { JaringanJabar } from '@proto/peta/ubin';
import { JaringanCepat } from '../src/inti/jaringan';
import { IntiWasm } from '../src/inti/wasm';

const folder = resolve(process.cwd(), '../data/peta');
const bacaByte = async (nama: string) => new Uint8Array(await readFile(resolve(folder, nama)));
const bacaJson = async (nama: string) => JSON.parse(await readFile(resolve(folder, nama), 'utf8')) as unknown;

/** Pembangkit acak tetap supaya uji selalu sama. */
function acak(benih: number) {
  let s = benih;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

function samakan(ts: HasilRute | null, rs: HasilRute | null, label: string) {
  expect(rs === null, `${label}: ada/tidaknya rute`).toBe(ts === null);
  if (!ts || !rs) return;
  expect(Math.abs(rs.jarak - ts.jarak), `${label}: jarak`).toBeLessThan(1e-6);
  expect(rs.menit, `${label}: menit`).toBe(ts.menit);
  expect(rs.persenTenang, `${label}: persen tenang`).toBe(ts.persenTenang);
  expect(
    rs.petunjuk.map((p) => `${p.jenis}|${p.teks}`),
    `${label}: petunjuk`,
  ).toEqual(ts.petunjuk.map((p) => `${p.jenis}|${p.teks}`));
  rs.petunjuk.forEach((p, i) =>
    expect(Math.abs(p.jarak - ts.petunjuk[i]!.jarak), `${label}: jarak petunjuk`).toBeLessThan(1e-6),
  );
  expect(
    rs.segmen.map((s) => `${s.status}:${s.c.length}`),
    `${label}: segmen`,
  ).toEqual(ts.segmen.map((s) => `${s.status}:${s.c.length}`));
  expect(
    rs.penyeberangan.map((p) => p.jenis),
    `${label}: penyeberangan`,
  ).toEqual(ts.penyeberangan.map((p) => p.jenis));
  expect(Math.abs(rs.awal[0] - ts.awal[0]) + Math.abs(rs.awal[1] - ts.awal[1]), `${label}: titik awal`).toBeLessThan(
    1e-9,
  );
}

describe('paritas inti Rust dan TypeScript', async () => {
  const inti = await IntiWasm.muat(await readFile(resolve(process.cwd(), 'src/inti/imove_inti.wasm')));
  const cepat = new JaringanCepat(inti, bacaByte);
  const lama = new JaringanJabar(bacaJson);
  const pusat: LatLon = [-6.7101, 106.8259];
  const bandingkan = async (dari: LatLon, ke: LatLon, moda: Moda, label: string) => {
    const t0 = performance.now();
    const ts = await lama.rute(dari, ke, moda, 'tujuan');
    const t1 = performance.now();
    const rs = await cepat.rute(dari, ke, moda, 'tujuan');
    const t2 = performance.now();
    samakan(ts, rs, label);
    return { ts: t1 - t0, rs: t2 - t1 };
  };

  it('semua sekolah di Kecamatan Caringin dari pusat kecamatan, pejalan kaki dan sepeda', async () => {
    const sekolah = dataSekolah.sekolah.filter((s) => s.caringin && !('belumDipetakan' in s && s.belumDipetakan));
    for (const moda of ['pejalan', 'sepeda'] as Moda[])
      for (const s of sekolah) await bandingkan(pusat, s.posisi as LatLon, moda, `${s.nama} (${moda})`);
  });

  it('150 pasangan titik acak di sekitar Caringin', async () => {
    const r = acak(42);
    for (let i = 0; i < 150; i++) {
      const titik = (): LatLon => [-6.81 + r() * 0.16, 106.78 + r() * 0.18];
      await bandingkan(titik(), titik(), r() < 0.5 ? 'pejalan' : 'sepeda', `acak #${i}`);
    }
  });

  it('rute jauh: Caringin ke Bandung, Cirebon, Pangandaran, dan Bekasi', async () => {
    const tujuan: [string, LatLon][] = [
      ['Bandung', [-6.9147, 107.6098]],
      ['Cirebon', [-6.7063, 108.5571]],
      ['Pangandaran', [-7.6845, 108.6501]],
      ['Bekasi', [-6.2383, 106.9756]],
    ];
    for (const [nama, p] of tujuan) {
      const w = await bandingkan(pusat, p, 'sepeda', nama);
      console.warn(`${nama}: TypeScript ${w.ts.toFixed(0)} ms, Rust ${w.rs.toFixed(0)} ms`);
    }
  });
});
