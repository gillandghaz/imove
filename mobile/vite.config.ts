// SPDX-License-Identifier: GPL-3.0-or-later
import { cp, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const folderPeta = fileURLToPath(new URL('../data/peta', import.meta.url));
/** Berkas peta se-Jawa Barat yang dimuat saat dibutuhkan, bukan dibundel (jalan dan tempat per ubin 0,05°). */
const BERKAS_PETA =
  /\/peta\/((?:ubin\/-?\d+_\d+)|(?:tempat\/-?\d+_\d+)|ubin|utama|ikhtisar|daratan|pulau|tempat-jabar|sekolah-jabar|tempat-penting)\.json$/;
const SALIN = [
  'ubin.json',
  'utama.json',
  'ikhtisar.json',
  'daratan.json',
  'pulau.json',
  'tempat-jabar.json',
  'sekolah-jabar.json',
  'tempat-penting.json',
];
const SALIN_FOLDER = ['ubin', 'tempat'];

function petaJabar(): Plugin {
  let keluaran = '';
  return {
    name: 'imove-peta-jabar',
    configResolved(c) {
      keluaran = resolve(c.root, c.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const cocok = (req.url ?? '').split('?')[0]!.match(BERKAS_PETA);
        if (!cocok) return next();
        try {
          res.setHeader('content-type', 'application/json');
          res.end(await readFile(resolve(folderPeta, `${cocok[1]}.json`)));
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
    async writeBundle() {
      const tujuan = resolve(keluaran, 'peta');
      await mkdir(tujuan, { recursive: true });
      for (const d of SALIN_FOLDER) await cp(resolve(folderPeta, d), resolve(tujuan, d), { recursive: true });
      for (const f of SALIN) await cp(resolve(folderPeta, f), resolve(tujuan, f));
    },
  };
}

const versi = (JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8')) as { version: string })
  .version;

export default defineConfig({
  base: './',
  define: { __VERSI__: JSON.stringify(versi) },
  plugins: [petaJabar()],
  resolve: {
    alias: {
      '@data': fileURLToPath(new URL('../data', import.meta.url)),
      '@proto': fileURLToPath(new URL('../prototype/src', import.meta.url)),
    },
  },
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: { target: 'es2023', sourcemap: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 1400 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 300_000 },
});
