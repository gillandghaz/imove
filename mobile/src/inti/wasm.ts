// SPDX-License-Identifier: GPL-3.0-or-later
// Pembungkus inti Rust (WebAssembly, C ABI tanpa wasm-bindgen). Byte ditulis ke memori WebAssembly lewat
// `alokasi`, hasil JSON dibaca lewat `hasil_ptr`. Berkas ubin dikirim sebagai byte mentah, jadi JavaScript tidak
// perlu mengurai JSON besar sama sekali.

import type { HasilRute } from '@proto/peta/rute';
import type { LatLon, Moda } from '@proto/data/tipe';

interface Ekspor {
  memory: WebAssembly.Memory;
  alokasi(n: number): number;
  bebaskan(p: number, n: number): void;
  hasil_ptr(): number;
  muat_ubin(kp: number, kn: number, jp: number, jn: number): number;
  muat_utama(jp: number, jn: number): number;
  ada_ubin(kp: number, kn: number): number;
  rute(
    kp: number,
    kn: number,
    jauh: number,
    dariLat: number,
    dariLon: number,
    keLat: number,
    keLon: number,
    moda: number,
    np: number,
    nn: number,
  ): number;
}

const pengkode = new TextEncoder();
const pengurai = new TextDecoder();

export class IntiWasm {
  private constructor(private readonly e: Ekspor) {}

  static async muat(sumber: BufferSource | Response | Promise<Response>): Promise<IntiWasm> {
    const { instance } =
      sumber instanceof Response || sumber instanceof Promise
        ? await WebAssembly.instantiate(await (await sumber).arrayBuffer(), {})
        : await WebAssembly.instantiate(sumber, {});
    return new IntiWasm(instance.exports as unknown as Ekspor);
  }

  /** Salin byte ke memori WebAssembly, jalankan `f`, lalu bebaskan. */
  private dengan<T>(daftar: Uint8Array[], f: (p: [number, number][]) => T): T {
    const p = daftar.map((b) => {
      const ptr = this.e.alokasi(b.length);
      new Uint8Array(this.e.memory.buffer, ptr, b.length).set(b);
      return [ptr, b.length] as [number, number];
    });
    try {
      return f(p);
    } finally {
      for (const [ptr, n] of p) this.e.bebaskan(ptr, n);
    }
  }

  private hasil(n: number): string {
    return pengurai.decode(new Uint8Array(this.e.memory.buffer, this.e.hasil_ptr(), n));
  }

  muatUbin(kunci: string, json: Uint8Array): void {
    const k = this.dengan([pengkode.encode(kunci), json], ([a, b]) => this.e.muat_ubin(a![0], a![1], b![0], b![1]));
    if (k !== 0) throw new Error(`Ubin ${kunci} rusak`);
  }

  muatUtama(json: Uint8Array): void {
    const k = this.dengan([json], ([a]) => this.e.muat_utama(a![0], a![1]));
    if (k !== 0) throw new Error('utama.json rusak');
  }

  adaUbin(kunci: string): boolean {
    return this.dengan([pengkode.encode(kunci)], ([a]) => this.e.ada_ubin(a![0], a![1])) === 1;
  }

  rute(kunci: string[], jauh: boolean, dari: LatLon, ke: LatLon, moda: Moda, nama: string): HasilRute | null {
    const n = this.dengan([pengkode.encode(kunci.join(',')), pengkode.encode(nama)], ([k, nm]) =>
      this.e.rute(
        k![0],
        k![1],
        jauh ? 1 : 0,
        dari[0],
        dari[1],
        ke[0],
        ke[1],
        moda === 'sepeda' ? 1 : 0,
        nm![0],
        nm![1],
      ),
    );
    return JSON.parse(this.hasil(n)) as HasilRute | null;
  }
}
