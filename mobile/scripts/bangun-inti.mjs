// SPDX-License-Identifier: GPL-3.0-or-later
// Kompilasi inti Rust (../inti) ke WebAssembly dan salin ke src/inti/imove_inti.wasm.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const inti = resolve(akar, '../inti');
const keluar = resolve(akar, 'src/inti/imove_inti.wasm');
// Jalur folder di komputer pembangun (nama pengguna, folder Cargo) tidak boleh ikut masuk ke berkas .wasm.
const cargoHome = process.env.CARGO_HOME ?? resolve(homedir(), '.cargo');
const petaJalur = [
  `--remap-path-prefix=${cargoHome}=/cargo`,
  `--remap-path-prefix=${resolve(akar, '..')}=/imove`,
  `--remap-path-prefix=${homedir()}=/rumah`,
].join(' ');
const hasil = spawnSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], {
  cwd: inti,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, RUSTFLAGS: `${process.env.RUSTFLAGS ?? ''} ${petaJalur}`.trim() },
});
if (hasil.status !== 0) {
  if (existsSync(keluar)) {
    console.warn('Kompilasi inti gagal; memakai imove_inti.wasm yang sudah ada.');
    process.exit(0);
  }
  console.error('Kompilasi inti gagal. Pasang Rust dan target wasm32-unknown-unknown.');
  process.exit(1);
}
copyFileSync(resolve(inti, 'target/wasm32-unknown-unknown/release/imove_inti.wasm'), keluar);
console.log('Inti WebAssembly siap:', keluar);
