// SPDX-License-Identifier: GPL-3.0-or-later
import { cp, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const folderPeta = fileURLToPath(new URL('../data/peta', import.meta.url));
/** Berkas jalan se-Jawa Barat yang dimuat aplikasi saat dibutuhkan, bukan dibundel. */
const BERKAS_JALAN = /\/peta\/((?:ubin\/-?\d+_\d+)|ubin|utama|ikhtisar|daratan|pulau)\.json$/;

function jalanJabar(): Plugin {
  let keluaran = '';
  return {
    name: 'imove-jalan-jabar',
    configResolved(c) {
      keluaran = resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const cocok = (req.url ?? '').split('?')[0]!.match(BERKAS_JALAN);
        if (!cocok) return next();
        try {
          const isi = await readFile(resolve(folderPeta, `${cocok[1]}.json`));
          res.setHeader('content-type', 'application/json');
          res.end(isi);
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
    async writeBundle() {
      const tujuan = resolve(keluaran, 'peta');
      await mkdir(tujuan, { recursive: true });
      await cp(resolve(folderPeta, 'ubin'), resolve(tujuan, 'ubin'), { recursive: true });
      for (const f of ['ubin.json', 'utama.json', 'ikhtisar.json', 'daratan.json', 'pulau.json'])
        await cp(resolve(folderPeta, f), resolve(tujuan, f));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [jalanJabar()],
  resolve: {
    alias: { '@data': fileURLToPath(new URL('../data', import.meta.url)) },
  },
  server: { fs: { allow: ['..'] } },
  build: {
    target: 'es2023',
    sourcemap: false,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
  },
});
