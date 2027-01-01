// SPDX-License-Identifier: GPL-3.0-or-later
// Menggambar rambu lalu lintas sebagai SVG. Bentuk dan warna mengikuti PM 13 Tahun 2014,
// pictogram disederhanakan supaya tetap jelas di ukuran kecil.

import type { Rambu } from '../data/tipe';

const W = {
  kuning: '#F4C12E',
  merah: '#D9343A',
  biru: '#1F5FAD',
  hitam: '#1E2328',
  putih: '#FFFFFF',
  hijau: '#2E9A5B',
};

const garis = (warna: string, tebal = 8) =>
  `fill="none" stroke="${warna}" stroke-width="${tebal}" stroke-linecap="round" stroke-linejoin="round"`;

/** Orang berjalan, digambar dengan garis tebal. */
function orang(warna: string, x = 0, y = 0, s = 1): string {
  return `<g transform="translate(${x} ${y}) translate(50 50) scale(${s}) translate(-50 -50)">
    <circle cx="52" cy="17" r="8" fill="${warna}"/>
    <path d="M50 31 L45 57" ${garis(warna, 10)}/>
    <path d="M49 35 L61 47 M49 35 L37 47" ${garis(warna, 7)}/>
    <path d="M45 57 L56 71 L58 86 M45 57 L39 72 L30 84" ${garis(warna, 8)}/>
  </g>`;
}

function sepeda(warna: string): string {
  return `<g>
    <circle cx="27" cy="64" r="15" ${garis(warna, 6)}/>
    <circle cx="73" cy="64" r="15" ${garis(warna, 6)}/>
    <path d="M27 64 L43 40 L65 40 L73 64 M43 40 L51 64 L27 64 M51 64 L65 40 M38 33 L50 33 M62 31 L70 33" ${garis(warna, 6)}/>
  </g>`;
}

function teks(isi: string, warna: string, ukuran: number, y = 50): string {
  return `<text x="50" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Overpass, 'Plus Jakarta Sans', sans-serif" font-weight="900" font-size="${ukuran}" fill="${warna}">${isi}</text>`;
}

function panahBelok(warna: string, arah: 'kanan' | 'kiri'): string {
  const isi = `<path d="M42 88 L42 54 Q42 36 60 36 L64 36" ${garis(warna, 11)}/>
    <polygon points="60,20 84,36 60,52" fill="${warna}"/>`;
  return arah === 'kanan' ? isi : `<g transform="translate(100 0) scale(-1 1)">${isi}</g>`;
}

const coret = `<path d="M22 22 L78 78" ${garis(W.merah, 9)}/>`;

/** Pictogram per simbol. `w` = warna utama pictogram. */
const SIMBOL: Record<string, (w: string) => string> = {
  pejalan: (w) => orang(w),
  anak: (w) => orang(w, -15, 6, 0.82) + orang(w, 15, 10, 0.7),
  sepeda: (w) => sepeda(w),
  lampu: () => `<rect x="36" y="10" width="28" height="80" rx="9" fill="${W.hitam}"/>
    <circle cx="50" cy="27" r="8" fill="${W.merah}"/><circle cx="50" cy="50" r="8" fill="${W.kuning}"/><circle cx="50" cy="73" r="8" fill="${W.hijau}"/>`,
  simpang: (w) =>
    `<rect x="43" y="10" width="14" height="80" rx="2" fill="${w}"/><rect x="10" y="43" width="80" height="14" rx="2" fill="${w}"/>`,
  tikungan: (w) => panahBelok(w, 'kanan'),
  turunan: (w) =>
    `<polygon points="12,36 88,78 12,78" fill="${w}"/>${teks('10%', w, 24, 22).replace('x="50"', 'x="62"')}`,
  stop: () => teks('STOP', W.putih, 27),
  masuk: () => `<rect x="18" y="41" width="64" height="18" rx="3" fill="${W.putih}"/>`,
  parkir: (w) => teks('P', w, 64, 54) + coret,
  berhenti: (w) => teks('S', w, 64, 54) + coret,
  'batas-40': (w) => teks('40', w, 50, 53),
  'belok-kanan': (w) => panahBelok(w, 'kanan') + coret,
  'panah-kiri': (w) => panahBelok(w, 'kiri'),
  penyeberangan:
    () => `<polygon points="50,9 92,86 8,86" fill="${W.putih}" stroke="${W.putih}" stroke-width="4" stroke-linejoin="round"/>
    <g fill="${W.hitam}"><rect x="27" y="76" width="8" height="6"/><rect x="40" y="76" width="8" height="6"/><rect x="53" y="76" width="8" height="6"/><rect x="66" y="76" width="8" height="6"/></g>
    ${orang(W.hitam, 1, 6, 0.5)}`,
  bus: (w) => `<rect x="16" y="22" width="68" height="50" rx="9" fill="${w}"/>
    <rect x="23" y="30" width="54" height="20" rx="3" fill="${W.biru}"/>
    <circle cx="31" cy="76" r="8" fill="${w}"/><circle cx="69" cy="76" r="8" fill="${w}"/>
    <rect x="24" y="58" width="10" height="5" rx="2" fill="${W.biru}"/><rect x="66" y="58" width="10" height="5" rx="2" fill="${W.biru}"/>`,
  tanya: (w) => teks('?', w, 78, 56),
  'rumah-sakit': (w) => teks('H', w, 72, 54),
  masjid: (w) => `<path d="M28 62 Q28 38 50 30 Q72 38 72 62 Z" fill="${w}"/>
    <rect x="24" y="62" width="52" height="20" rx="2" fill="${w}"/>
    <rect x="44" y="68" width="12" height="14" rx="6" fill="${W.biru}"/>
    <path d="M50 30 L50 18" ${garis(w, 3)}/><circle cx="50" cy="15" r="4" fill="${w}"/>
    <rect x="79" y="36" width="7" height="46" fill="${w}"/><path d="M77 37 L82.5 26 L88 37 Z" fill="${w}"/>`,
};

function bingkai(r: Rambu, isi: (w: string) => string): string {
  if (r.bentuk === 'segi-delapan') {
    return `<polygon points="30,4 70,4 96,30 96,70 70,96 30,96 4,70 4,30" fill="${W.putih}"/>
      <polygon points="32,9 68,9 91,32 91,68 68,91 32,91 9,68 9,32" fill="${W.merah}"/>${isi(W.putih)}`;
  }
  if (r.bentuk === 'cakram-merah') {
    return `<circle cx="50" cy="50" r="47" fill="${W.putih}"/><circle cx="50" cy="50" r="43" fill="${W.merah}"/>${isi(W.putih)}`;
  }
  switch (r.kategori) {
    case 'peringatan':
      return `<polygon points="50,2 98,50 50,98 2,50" fill="${W.hitam}" stroke="${W.hitam}" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="50,8 92,50 50,92 8,50" fill="${W.kuning}" stroke="${W.kuning}" stroke-width="2" stroke-linejoin="round"/>
        <g transform="translate(50 50) scale(0.56) translate(-50 -50)">${isi(W.hitam)}</g>`;
    case 'larangan':
      return `<circle cx="50" cy="50" r="47" fill="${W.putih}"/><circle cx="50" cy="50" r="42" fill="${W.putih}" stroke="${W.merah}" stroke-width="10"/>
        <g transform="translate(50 50) scale(0.72) translate(-50 -50)">${isi(W.hitam)}</g>`;
    case 'perintah':
      return `<circle cx="50" cy="50" r="47" fill="${W.putih}"/><circle cx="50" cy="50" r="44" fill="${W.biru}"/>
        <g transform="translate(50 50) scale(0.7) translate(-50 -50)">${isi(W.putih)}</g>`;
    case 'petunjuk':
      return `<rect x="3" y="3" width="94" height="94" rx="10" fill="${W.putih}"/><rect x="7" y="7" width="86" height="86" rx="7" fill="${W.biru}"/>
        <g transform="translate(50 50) scale(0.78) translate(-50 -50)">${isi(W.putih)}</g>`;
  }
}

/** SVG lengkap untuk satu rambu. `label` dipakai sebagai nama yang dibacakan pembaca layar. */
export function gambarRambu(r: Rambu, label = r.nama): string {
  const isi = SIMBOL[r.simbol] ?? (() => '');
  return `<svg class="rambu-svg" viewBox="0 0 100 100" role="img" aria-label="Rambu ${label.replaceAll('"', '')}">${bingkai(r, isi)}</svg>`;
}

/** Pictogram saja (tanpa bingkai rambu), misalnya untuk ubin menu. */
export function piktogram(simbol: string, warna: string, ukuran = 72): string {
  const isi = SIMBOL[simbol] ?? (() => '');
  return `<svg class="piktogram" viewBox="0 0 100 100" width="${ukuran}" height="${ukuran}" aria-hidden="true" focusable="false">${isi(warna)}</svg>`;
}

export const adaSimbol = (simbol: string): boolean => simbol in SIMBOL;
