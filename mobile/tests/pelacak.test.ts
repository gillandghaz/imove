// SPDX-License-Identifier: GPL-3.0-or-later
// Uji penjadwalan dan antrean pengiriman lokasi (waktu tiruan, Supabase tiruan).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  JEDA_BELUM_MASUK,
  JEDA_TANPA_POSISI,
  KUNCI_ANTREAN,
  KUNCI_TERAKHIR,
  Pelacak,
  SEJAM,
  type TitikLokasi,
} from '../src/peta/pelacak';

const MENIT = 60_000;

function penyimpanan() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    isi: m,
  };
}

/** Supabase tiruan: mencatat baris yang masuk, bisa dibuat gagal, offline, atau belum masuk. */
function siapkan(awal: { masuk?: boolean; daring?: boolean; gps?: boolean } = {}) {
  const keadaan = { masuk: awal.masuk ?? true, daring: awal.daring ?? true, gps: awal.gps ?? true, gagal: false };
  const terkirim: TitikLokasi[] = [];
  const simpan = penyimpanan();
  let lat = -6.7;
  const pelacak = new Pelacak({
    masuk: () => Promise.resolve(keadaan.masuk),
    kirim: (t) => {
      if (keadaan.gagal || !keadaan.daring) return Promise.reject(new Error('gagal'));
      terkirim.push(t);
      return Promise.resolve();
    },
    posisi: () => {
      if (!keadaan.gps) return null;
      lat += 0.001;
      return { lat, lon: 106.8, akurasi: 12, diambil: new Date().toISOString() };
    },
    daring: () => keadaan.daring,
    simpan,
  });
  return { pelacak, keadaan, terkirim, simpan };
}

const maju = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('pelacak lokasi', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T08:00:00+07:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('langsung mengirim saat peta mulai dipakai, lalu setiap jam (tidak lebih sering)', async () => {
    const { pelacak, terkirim, simpan } = siapkan();
    pelacak.mulai();
    await maju(0);
    expect(terkirim).toHaveLength(1);
    expect(terkirim[0]).toMatchObject({ lon: 106.8, akurasi: 12, diambil: '2027-01-02T01:00:00.000Z' });
    expect(Number(simpan.getItem(KUNCI_TERAKHIR))).toBe(Date.now());
    await maju(SEJAM - MENIT);
    expect(terkirim).toHaveLength(1);
    await maju(MENIT);
    expect(terkirim).toHaveLength(2);
    await maju(2 * SEJAM);
    expect(terkirim).toHaveLength(4);
  });

  it('tidak mengirim lagi bila kiriman terakhir belum sejam; mengirim tepat saat sejam lewat', async () => {
    const { pelacak, terkirim, simpan } = siapkan();
    simpan.setItem(KUNCI_TERAKHIR, String(Date.now() - 20 * MENIT));
    pelacak.mulai();
    await maju(39 * MENIT);
    expect(terkirim).toHaveLength(0);
    await maju(MENIT);
    expect(terkirim).toHaveLength(1);
  });

  it('berhenti saat peta tidak dipakai; membuka peta lagi dalam sejam tidak mengirim dua kali', async () => {
    const { pelacak, terkirim } = siapkan();
    pelacak.mulai();
    await maju(0);
    pelacak.berhenti();
    expect(pelacak.berjalan).toBe(false);
    await maju(3 * SEJAM);
    expect(terkirim).toHaveLength(1);
    // Keluar-masuk tab tidak memicu kiriman tambahan.
    vi.setSystemTime(Date.now() - 3 * SEJAM + 10 * MENIT);
    pelacak.mulai();
    pelacak.mulai();
    await maju(0);
    expect(terkirim).toHaveLength(1);
    await maju(50 * MENIT);
    expect(terkirim).toHaveLength(2);
  });

  it('tanpa internet hanya menyimpan posisi TERAKHIR, lalu mengirimnya saat online kembali', async () => {
    const { pelacak, keadaan, terkirim, simpan } = siapkan({ daring: false });
    pelacak.mulai();
    await maju(0);
    const pertama = JSON.parse(simpan.getItem(KUNCI_ANTREAN)!) as TitikLokasi;
    await maju(SEJAM);
    const kedua = JSON.parse(simpan.getItem(KUNCI_ANTREAN)!) as TitikLokasi;
    expect(terkirim).toHaveLength(0);
    expect(kedua.diambil).not.toBe(pertama.diambil);
    expect(kedua.lat).toBeGreaterThan(pertama.lat);
    keadaan.daring = true;
    await pelacak.daringLagi();
    expect(terkirim).toEqual([kedua]);
    expect(simpan.getItem(KUNCI_ANTREAN)).toBeNull();
    // Kiriman per jam tetap berjalan seperti biasa.
    await maju(SEJAM);
    expect(terkirim).toHaveLength(2);
  });

  it('kiriman gagal disimpan dan dikirim saat peta dipakai lagi', async () => {
    const { pelacak, keadaan, terkirim, simpan } = siapkan();
    keadaan.gagal = true;
    pelacak.mulai();
    await maju(0);
    expect(terkirim).toHaveLength(0);
    expect(simpan.getItem(KUNCI_ANTREAN)).not.toBeNull();
    pelacak.berhenti();
    keadaan.gagal = false;
    await maju(10 * MENIT);
    pelacak.mulai();
    await maju(0);
    expect(terkirim).toHaveLength(1);
    expect(terkirim[0]!.diambil).toBe('2027-01-02T01:00:00.000Z');
    expect(simpan.getItem(KUNCI_ANTREAN)).toBeNull();
  });

  it('kiriman baru mengirim antrean lama dulu, urutannya tetap', async () => {
    const { pelacak, keadaan, terkirim } = siapkan();
    keadaan.gagal = true;
    pelacak.mulai();
    await maju(0);
    keadaan.gagal = false;
    await maju(SEJAM);
    expect(terkirim.map((t) => t.diambil)).toEqual(['2027-01-02T01:00:00.000Z', '2027-01-02T02:00:00.000Z']);
  });

  it('belum masuk akun: tidak mengirim dan tidak menyimpan apa pun, lalu mengirim setelah masuk', async () => {
    const { pelacak, keadaan, terkirim, simpan } = siapkan({ masuk: false });
    pelacak.mulai();
    await maju(JEDA_BELUM_MASUK - 1);
    expect(terkirim).toHaveLength(0);
    expect(simpan.isi.size).toBe(0);
    keadaan.masuk = true;
    await maju(1);
    expect(terkirim).toHaveLength(1);
  });

  it('GPS belum memberi posisi: mencoba lagi sebentar kemudian', async () => {
    const { pelacak, keadaan, terkirim } = siapkan({ gps: false });
    pelacak.mulai();
    await maju(JEDA_TANPA_POSISI);
    expect(terkirim).toHaveLength(0);
    keadaan.gps = true;
    await maju(JEDA_TANPA_POSISI);
    expect(terkirim).toHaveLength(1);
  });

  it('antrean yang terlalu tua (lebih dari 29 hari) atau di luar Indonesia dibuang', async () => {
    const { pelacak, terkirim, simpan } = siapkan();
    simpan.setItem(KUNCI_TERAKHIR, String(Date.now()));
    simpan.setItem(
      KUNCI_ANTREAN,
      JSON.stringify({
        lat: -6.7,
        lon: 106.8,
        akurasi: 5,
        diambil: new Date(Date.now() - 40 * 24 * SEJAM).toISOString(),
      }),
    );
    pelacak.mulai();
    await maju(0);
    expect(terkirim).toHaveLength(0);
    expect(simpan.getItem(KUNCI_ANTREAN)).toBeNull();
    simpan.setItem(
      KUNCI_ANTREAN,
      JSON.stringify({ lat: 51.5, lon: -0.1, akurasi: 5, diambil: new Date().toISOString() }),
    );
    await pelacak.daringLagi();
    expect(terkirim).toHaveLength(0);
    expect(simpan.getItem(KUNCI_ANTREAN)).toBeNull();
  });
});
