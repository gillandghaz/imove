// SPDX-License-Identifier: GPL-3.0-or-later
// Berkas yang ikut masuk ke aplikasi tidak boleh memuat jalur folder pengguna komputer pembangun.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Jalur folder pengguna Windows (huruf drive, Users, nama), Linux (home, nama), atau macOS (Users, nama). */
const JALUR_PRIBADI = /[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"']+|\/home\/[a-z0-9_-]+\/|\/Users\/[A-Za-z0-9_-]+\//;

// Contoh disusun dari potongan supaya pemeriksa privasi repo tidak menganggap berkas ini berisi jalur pribadi.
const contoh = (pisah: string, ...bagian: string[]) => bagian.join(pisah);

describe('privasi', () => {
  it('pola benar-benar mengenali jalur pribadi (uji penjaga)', () => {
    expect(JALUR_PRIBADI.test(contoh('\\', 'D:', 'Users', 'siapa', '.cargo', 'registry'))).toBe(true);
    expect(JALUR_PRIBADI.test(contoh('/', '', 'home', 'siapa', '.cargo'))).toBe(true);
    expect(JALUR_PRIBADI.test(contoh('/', '', 'Users', 'siapa', 'Library'))).toBe(true);
    expect(JALUR_PRIBADI.test('/cargo/registry/src/index.crates.io/serde_json/src/de.rs')).toBe(false);
  });

  it('inti WebAssembly tidak memuat jalur folder pengguna', async () => {
    const isi = (await readFile(resolve(process.cwd(), 'src/inti/imove_inti.wasm'))).toString('latin1');
    expect(isi.match(JALUR_PRIBADI)?.[0] ?? null).toBeNull();
  });
});
