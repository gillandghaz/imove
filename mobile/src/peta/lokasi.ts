// SPDX-License-Identifier: GPL-3.0-or-later
// Lokasi dan arah pengguna. Posisi dari GPS (Capacitor Geolocation; di browser memakai navigator.geolocation).
// Arah dipilih seperti peta navigasi pada umumnya:
//   - sedang bergerak (lebih dari ±3 km/jam) dan GPS memberi arah: arah gerak dari GPS
//   - bergerak tetapi GPS tanpa arah: arah dari dua posisi berurutan
//   - diam: kompas perangkat (bila ada)
// Semua arah dihaluskan supaya panah tidak bergetar.

import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { LatLon } from '@proto/data/tipe';
import { arahGerak } from '@proto/peta/navigasi';
import { jarak } from '@proto/peta/rute';

export interface Posisi {
  p: LatLon;
  akurasi: number;
  /** Arah yang dipakai untuk panah dan kamera, derajat dari utara. Null bila belum diketahui. */
  arah: number | null;
  /** Kecepatan dalam m/detik, bila diketahui. */
  laju: number | null;
  /** Dari mana arah didapat, untuk keterangan akurasi. */
  sumberArah: 'gps' | 'gerak' | 'kompas' | null;
  /** Waktu posisi diambil (ms sejak epoch). */
  waktu: number;
}

/** Selisih sudut terpendek dari a ke b, -180..180. */
export const selisihSudut = (a: number, b: number) => ((b - a + 540) % 360) - 180;

export class Lokasi {
  private idPantau: string | null = null;
  private terakhir: Posisi | null = null;
  private sebelum: LatLon | null = null;
  private kompasHalus: number | null = null;
  private pendengar = new Set<(p: Posisi) => void>();
  private pendengarArah = new Set<(arah: number) => void>();
  izin: 'belum' | 'diberi' | 'ditolak' = 'belum';

  get posisi(): Posisi | null {
    return this.terakhir;
  }

  dengar(f: (p: Posisi) => void): () => void {
    this.pendengar.add(f);
    return () => this.pendengar.delete(f);
  }
  /** Perubahan arah kompas saat diam (untuk sorot arah di titik biru). */
  dengarArah(f: (arah: number) => void): () => void {
    this.pendengarArah.add(f);
    return () => this.pendengarArah.delete(f);
  }

  /**
   * Posisi pertama setelah GPS dinyalakan bisa butuh beberapa detik. Tunggu sampai ada (paling lama `ms`), atau
   * langsung null bila izin lokasi ditolak.
   */
  async tungguPosisi(ms = 8000): Promise<Posisi | null> {
    if (this.terakhir) return this.terakhir;
    if (!(await this.mulai())) return null;
    if (this.terakhir) return this.terakhir;
    return new Promise((ok) => {
      const selesai = (p: Posisi | null) => {
        clearTimeout(batas);
        clearInterval(cek);
        lepas();
        ok(p);
      };
      const lepas = this.dengar((p) => selesai(p));
      const batas = setTimeout(() => selesai(this.terakhir), ms);
      const cek = setInterval(() => {
        if (this.izin === 'ditolak') selesai(null);
      }, 250);
    });
  }

  async mulai(): Promise<boolean> {
    if (this.idPantau) return true;
    try {
      if (Capacitor.isNativePlatform()) {
        const izin = await Geolocation.requestPermissions({ permissions: ['location'] });
        if (izin.location !== 'granted') {
          this.izin = 'ditolak';
          return false;
        }
      }
      this.idPantau = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 1_000 },
        (pos, galat) => {
          if (galat || !pos) {
            if (galat && /denied|izin|permission/i.test(String(galat.message ?? galat))) this.izin = 'ditolak';
            return;
          }
          this.izin = 'diberi';
          this.terima(
            [pos.coords.latitude, pos.coords.longitude],
            pos.coords.accuracy,
            pos.coords.heading ?? null,
            pos.coords.speed ?? null,
            undefined,
            pos.timestamp,
          );
        },
      );
      this.mulaiKompas();
      return true;
    } catch {
      this.izin = 'ditolak';
      return false;
    }
  }

  async berhenti(): Promise<void> {
    if (this.idPantau) await Geolocation.clearWatch({ id: this.idPantau });
    this.idPantau = null;
  }

  /** Masukkan posisi (dari GPS, atau dari simulasi perjalanan). */
  terima(
    p: LatLon,
    akurasi: number,
    arahGps: number | null,
    laju: number | null,
    paksaArah?: number,
    waktu = Date.now(),
  ) {
    let arah: number | null = this.terakhir?.arah ?? null;
    let sumber: Posisi['sumberArah'] = this.terakhir?.sumberArah ?? null;
    const bergerak = laju !== null ? laju > 0.8 : this.sebelum ? jarak(this.sebelum, p) > 4 : false;
    if (paksaArah !== undefined) {
      arah = paksaArah;
      sumber = 'gerak';
    } else if (bergerak && arahGps !== null && Number.isFinite(arahGps)) {
      arah = arahGps;
      sumber = 'gps';
    } else if (bergerak && this.sebelum && jarak(this.sebelum, p) > 3) {
      arah = arahGerak(this.sebelum, p);
      sumber = 'gerak';
    } else if (this.kompasHalus !== null) {
      arah = this.kompasHalus;
      sumber = 'kompas';
    }
    if (bergerak || !this.sebelum) this.sebelum = p;
    // Haluskan perubahan arah.
    if (arah !== null && this.terakhir?.arah !== null && this.terakhir?.arah !== undefined && paksaArah === undefined)
      arah = (this.terakhir.arah + selisihSudut(this.terakhir.arah, arah) * 0.6 + 360) % 360;
    this.terakhir = { p, akurasi, arah, laju, sumberArah: sumber, waktu };
    for (const f of this.pendengar) f(this.terakhir);
  }

  /** Izin kompas di iPhone harus diminta dari ketukan pengguna. */
  async mintaIzinKompas(): Promise<void> {
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof D.requestPermission === 'function') {
      try {
        await D.requestPermission();
      } catch {
        /* pengguna menolak: tetap jalan tanpa kompas */
      }
    }
  }

  private mulaiKompas() {
    const tangani = (e: DeviceOrientationEvent) => {
      const ios = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      let h: number | null = null;
      if (typeof ios === 'number' && Number.isFinite(ios)) h = ios;
      else if (e.absolute && e.alpha !== null) h = (360 - e.alpha) % 360;
      if (h === null) return;
      const sudutLayar = screen.orientation?.angle ?? 0;
      h = (h + sudutLayar + 360) % 360;
      this.kompasHalus =
        this.kompasHalus === null ? h : (this.kompasHalus + selisihSudut(this.kompasHalus, h) * 0.2 + 360) % 360;
      const diam = !this.terakhir || this.terakhir.sumberArah !== 'gps';
      if (diam) for (const f of this.pendengarArah) f(this.kompasHalus);
    };
    window.addEventListener('deviceorientationabsolute', tangani as EventListener);
    window.addEventListener('deviceorientation', tangani as EventListener);
  }
}

export const lokasi = new Lokasi();
