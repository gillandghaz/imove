// SPDX-License-Identifier: GPL-3.0-or-later
// Jenis pesan antara tampilan dan Web Worker, serta klien berbasis Promise untuk tampilan.

import type { LatLon, Moda } from '@proto/data/tipe';
import type { HasilRute } from '@proto/peta/rute';

export type Permintaan = { id: number } & (
  | { jenis: 'rute'; dari: LatLon; ke: LatLon; moda: Moda; nama: string }
  | { jenis: 'tersedia'; p: LatLon }
  | { jenis: 'tampilan'; kunci: string[] }
  | { jenis: 'namaJalan'; p: LatLon }
  | { jenis: 'jalanBernama'; nama: string; p: LatLon }
  | { jenis: 'adaUbin' }
);

type TanpaId<T> = T extends unknown ? Omit<T, 'id'> : never;

interface Jawaban {
  id: number;
  hasil?: unknown;
  galat?: string;
}

export class Pekerja {
  private w = new Worker(new URL('./pekerja.ts', import.meta.url), {
    type: 'module',
    // Alamat dasar aplikasi (folder index.html) untuk berkas peta.
    name: location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''),
  });
  private nomor = 0;
  private tunggu = new Map<number, { ok: (v: unknown) => void; gagal: (e: Error) => void }>();

  constructor() {
    this.w.onmessage = (e: MessageEvent<Jawaban>) => {
      const t = this.tunggu.get(e.data.id);
      if (!t) return;
      this.tunggu.delete(e.data.id);
      if (e.data.galat) t.gagal(new Error(e.data.galat));
      else t.ok(e.data.hasil);
    };
  }

  private kirim<T>(m: TanpaId<Permintaan>): Promise<T> {
    const id = ++this.nomor;
    return new Promise<T>((ok, gagal) => {
      this.tunggu.set(id, { ok: ok as (v: unknown) => void, gagal });
      this.w.postMessage({ ...m, id });
    });
  }

  rute(dari: LatLon, ke: LatLon, moda: Moda, nama: string) {
    return this.kirim<HasilRute | null>({ jenis: 'rute', dari, ke, moda, nama });
  }
  tersedia(p: LatLon) {
    return this.kirim<boolean>({ jenis: 'tersedia', p });
  }
  tampilan(kunci: string[]) {
    return this.kirim<GeoJSON.FeatureCollection>({ jenis: 'tampilan', kunci });
  }
  namaJalan(p: LatLon) {
    return this.kirim<string | undefined>({ jenis: 'namaJalan', p });
  }
  jalanBernama(nama: string, p: LatLon) {
    return this.kirim<[number, number][][]>({ jenis: 'jalanBernama', nama, p });
  }
  adaUbin() {
    return this.kirim<string[]>({ jenis: 'adaUbin' });
  }
}
