// SPDX-License-Identifier: GPL-3.0-or-later
// Membuat ikon aplikasi dan layar pembuka (Android dan iPhone) dari logo iMove (public/ikon.svg): lampu hijau
// dan tiang putih di atas papan gelap. Jalankan ulang bila logo berubah:
//   node scripts/bangun-ikon.mjs        (PW_CHANNEL=msedge bila Chromium Playwright belum terpasang)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const akar = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const res = join(akar, 'android/app/src/main/res');
const ios = join(akar, 'ios/App/App/Assets.xcassets');

const PAPAN = '#172127';
const HIJAU = '#39a774';
const PUTIH = '#f3f7f5';

/** Lambang di kanvas 108×108 (ukuran ikon adaptif Android; zona aman lingkaran r=33 di tengah). */
const lambang = (warna = { hijau: HIJAU, putih: PUTIH }) => `
  <circle cx="54" cy="41" r="19" fill="${warna.hijau}" opacity=".28"/>
  <circle cx="54" cy="41" r="12.4" fill="${warna.hijau}"/>
  <rect x="47.4" y="59" width="13.2" height="23" rx="6.6" fill="${warna.putih}"/>`;

const svg = (isi, w = 108, h = 108) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${isi}</svg>`;

const ikonPenuh = svg(`<rect width="108" height="108" fill="${PAPAN}"/>${lambang()}`);
// Ikon lama (Android 7 ke bawah): papan bulat-persegi seperti logo, sedikit menjorok.
const ikonLama = svg(`<rect x="6" y="6" width="96" height="96" rx="24" fill="${PAPAN}"/>${lambang()}`);
const ikonBulat = svg(`<circle cx="54" cy="54" r="48" fill="${PAPAN}"/>${lambang()}`);
const latarDepan = svg(lambang());

const pembuka = (w, h) => {
  const s = (Math.min(w, h) / 108) * 0.42;
  const tx = w / 2 - 54 * s;
  const ty = h / 2 - 58 * s;
  const huruf = Math.round(Math.min(w, h) * 0.075);
  return svg(
    `<rect width="${w}" height="${h}" fill="${PAPAN}"/>
     <g transform="translate(${tx} ${ty}) scale(${s})">${lambang()}</g>
     <text x="${w / 2}" y="${ty + 100 * s + huruf}" fill="${PUTIH}" font-family="Segoe UI, Roboto, Helvetica, Arial, sans-serif"
       font-size="${huruf}" font-weight="700" text-anchor="middle" letter-spacing="${huruf * 0.02}">iMove</text>`,
    w,
    h,
  );
};

const ukuranPng = (f) => {
  const b = readFileSync(f);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

const peramban = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const halaman = await peramban.newPage();
async function gambar(isi, w, h, tujuan, transparan = false) {
  await halaman.setViewportSize({ width: w, height: h });
  const html = `<html><body style="margin:0;background:transparent">${isi.replace('<svg ', `<svg style="display:block;width:${w}px;height:${h}px" `)}</body></html>`;
  await halaman.setContent(html);
  writeFileSync(
    tujuan,
    await halaman.screenshot({ omitBackground: transparan, clip: { x: 0, y: 0, width: w, height: h } }),
  );
}

for (const [folder, dp] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const d = join(res, `mipmap-${folder}`);
  await gambar(ikonLama, 48 * dp, 48 * dp, join(d, 'ic_launcher.png'), true);
  await gambar(ikonBulat, 48 * dp, 48 * dp, join(d, 'ic_launcher_round.png'), true);
  await gambar(latarDepan, 108 * dp, 108 * dp, join(d, 'ic_launcher_foreground.png'), true);
}
for (const folder of readdirSync(res).filter((f) => f.startsWith('drawable'))) {
  const f = join(res, folder, 'splash.png');
  try {
    const [w, h] = ukuranPng(f);
    await gambar(pembuka(w, h), w, h, f);
  } catch {
    // folder tanpa splash.png
  }
}
await gambar(ikonPenuh, 1024, 1024, join(ios, 'AppIcon.appiconset/AppIcon-512@2x.png'));
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
  await gambar(pembuka(2732, 2732), 2732, 2732, join(ios, 'Splash.imageset', f));
await peramban.close();
console.log('Ikon dan layar pembuka diperbarui.');
