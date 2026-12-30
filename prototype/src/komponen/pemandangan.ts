// SPDX-License-Identifier: GPL-3.0-or-later
// Pemandangan Caringin berlapis: Gunung Salak (barat) dan Gede-Pangrango (timur),
// kabut, kebun, kampung, lalu Jalan Raya dengan zebra cross. Warna langit ikut waktu.

import type { BagianHari } from '../lib/waktu';

interface Palet {
  langitAtas: string;
  langitBawah: string;
  matahari: string;
  gunungJauh: string;
  gunungDekat: string;
  bukit: string;
  pohon: string;
  pohonGelap: string;
  tanah: string;
  kabut: string;
  jendela: string;
}

const PALET: Record<BagianHari, Palet> = {
  pagi: {
    langitAtas: '#a9d8e6',
    langitBawah: '#f5ead0',
    matahari: '#fff1c2',
    gunungJauh: '#9fbfc4',
    gunungDekat: '#86aeae',
    bukit: '#7fb48f',
    pohon: '#4f9a6c',
    pohonGelap: '#3b7f58',
    tanah: '#a6c98c',
    kabut: '#f4f8f4',
    jendela: '#f7e7b8',
  },
  siang: {
    langitAtas: '#7fc3e3',
    langitBawah: '#dff1f3',
    matahari: '#fffbe8',
    gunungJauh: '#8fb6c6',
    gunungDekat: '#76a6ad',
    bukit: '#6fae84',
    pohon: '#428f61',
    pohonGelap: '#33764f',
    tanah: '#9cc685',
    kabut: '#eef7f8',
    jendela: '#e8f1ef',
  },
  sore: {
    langitAtas: '#8ea7d2',
    langitBawah: '#f6c592',
    matahari: '#ffd29a',
    gunungJauh: '#a49bb4',
    gunungDekat: '#8a8ca4',
    bukit: '#7a9a7d',
    pohon: '#4d7d5e',
    pohonGelap: '#3b6650',
    tanah: '#9db27c',
    kabut: '#f8e3cf',
    jendela: '#ffd58a',
  },
  malam: {
    langitAtas: '#18243b',
    langitBawah: '#3b4d6a',
    matahari: '#f1efe1',
    gunungJauh: '#2d3d55',
    gunungDekat: '#26354a',
    bukit: '#22382f',
    pohon: '#1b3026',
    pohonGelap: '#14251d',
    tanah: '#263a2c',
    kabut: '#4a5d78',
    jendela: '#ffd27a',
  },
};

/** Angka acak tetap supaya pepohonan selalu sama setiap dibuka. */
function acakTetap(benih: number) {
  let s = benih;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function barisPohon(y: number, jarak: number, ukuran: number, warna: string, gelap: string, benih: number): string {
  const acak = acakTetap(benih);
  let isi = '';
  for (let x = -20; x < 1240; x += jarak * (0.7 + acak() * 0.6)) {
    const r = ukuran * (0.7 + acak() * 0.6);
    const yy = y + acak() * 10;
    isi += `<ellipse cx="${x.toFixed(0)}" cy="${(yy - r * 0.2).toFixed(0)}" rx="${(r * 0.9).toFixed(0)}" ry="${r.toFixed(0)}" fill="${acak() > 0.4 ? warna : gelap}"/>`;
  }
  return isi;
}

/** Rumah dengan atap genteng khas Sunda. */
function rumah(x: number, y: number, s: number, p: Palet, malam: boolean): string {
  const jendela = malam ? p.jendela : '#dfe9e6';
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="4" y="18" width="52" height="30" fill="${malam ? '#3b4a5a' : '#f3efe6'}"/>
    <path d="M-4 20 L14 2 L46 2 L64 20 Z" fill="${malam ? '#5a3a33' : '#c8664e'}"/>
    <rect x="12" y="26" width="10" height="10" rx="1" fill="${jendela}"/>
    <rect x="38" y="26" width="10" height="22" rx="1" fill="${malam ? '#2b3642' : '#8a6a52'}"/>
  </g>`;
}

export function pemandangan(waktu: BagianHari): string {
  const p = PALET[waktu];
  const malam = waktu === 'malam';
  const posMatahari: readonly [number, number] = (
    { pagi: [770, 112], siang: [600, 64], sore: [430, 150], malam: [960, 90] } as const
  )[waktu];

  const a = acakTetap(20261228);
  const bintang = malam
    ? Array.from({ length: 46 }, () => {
        return `<circle cx="${(a() * 1200).toFixed(0)}" cy="${(a() * 170).toFixed(0)}" r="${(0.6 + a() * 1.3).toFixed(1)}" fill="#fff" opacity="${(0.4 + a() * 0.6).toFixed(2)}"/>`;
      }).join('')
    : '';

  return `<svg class="pemandangan" viewBox="0 0 1200 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="langit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.langitAtas}"/><stop offset="1" stop-color="${p.langitBawah}"/>
    </linearGradient>
    <linearGradient id="kabut" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.kabut}" stop-opacity="0"/><stop offset="0.6" stop-color="${p.kabut}" stop-opacity="0.75"/><stop offset="1" stop-color="${p.kabut}" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="pendar">
      <stop offset="0" stop-color="${p.matahari}" stop-opacity="0.9"/><stop offset="1" stop-color="${p.matahari}" stop-opacity="0"/>
    </radialGradient>
    <mask id="sabit"><rect width="1200" height="440" fill="#fff"/><circle cx="${posMatahari[0] + 11}" cy="${posMatahari[1] - 7}" r="19" fill="#000"/></mask>
    <linearGradient id="aspal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3d4a52"/><stop offset="1" stop-color="#2b363d"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="440" fill="url(#langit)"/>
  <g class="lapis" data-dalam="0.15">
    ${bintang}
    <circle cx="${posMatahari[0]}" cy="${posMatahari[1]}" r="${malam ? 70 : 120}" fill="url(#pendar)" opacity="${malam ? 0.45 : 1}"/>
    <circle cx="${posMatahari[0]}" cy="${posMatahari[1]}" r="${malam ? 22 : 34}" fill="${p.matahari}" ${malam ? 'mask="url(#sabit)"' : ''}/>
  </g>

  <g class="lapis" data-dalam="0.3">
    <path d="M-40 310 L-40 226 C30 214 90 168 150 134 C172 122 186 100 204 95 C220 91 230 108 244 103 C260 98 270 74 288 76 C304 78 318 104 338 116 C392 146 444 180 534 224 C576 244 616 258 660 270 L660 310 Z" fill="${p.gunungJauh}"/>
    <path d="M560 310 C640 280 722 230 806 168 C846 138 876 118 906 116 C936 118 966 138 1006 168 C1076 218 1146 252 1240 266 L1240 310 Z" fill="${p.gunungJauh}"/>
  </g>
  <rect class="lapis" data-dalam="0.35" x="-40" y="200" width="1280" height="130" fill="url(#kabut)"/>

  <g class="lapis" data-dalam="0.5">
    <path d="M-40 336 C100 296 230 300 360 288 C480 276 568 304 704 296 C842 288 962 266 1240 294 L1240 380 L-40 380 Z" fill="${p.gunungDekat}" opacity="0.55"/>
    <path d="M-40 350 C140 318 300 326 470 314 C640 302 760 330 920 318 C1040 309 1140 300 1240 312 L1240 390 L-40 390 Z" fill="${p.bukit}"/>
    ${barisPohon(322, 34, 16, p.pohon, p.pohonGelap, 7)}
  </g>
  <rect class="lapis" data-dalam="0.55" x="-40" y="300" width="1280" height="70" fill="url(#kabut)" opacity="0.6"/>

  <g class="lapis" data-dalam="0.75">
    <path d="M-40 372 C260 356 700 362 1240 352 L1240 400 L-40 400 Z" fill="${p.tanah}"/>
    ${barisPohon(362, 58, 22, p.pohon, p.pohonGelap, 23)}
    ${rumah(90, 334, 0.9, p, malam)}${rumah(170, 340, 0.75, p, malam)}${rumah(560, 336, 0.85, p, malam)}${rumah(1080, 332, 0.9, p, malam)}
  </g>

  <g class="lapis jalan" data-dalam="1">
    <rect x="-40" y="384" width="1280" height="10" fill="${malam ? '#6b7680' : '#d9ddd6'}"/>
    <rect x="-40" y="394" width="1280" height="50" fill="url(#aspal)"/>
    <g fill="#f4f1e6" opacity="0.9">${Array.from({ length: 16 }, (_, i) => i * 84 - 20)
      .filter((x) => x < 440 || x > 680)
      .map((x) => `<rect x="${x}" y="417" width="44" height="4" rx="2"/>`)
      .join('')}</g>
    <g fill="#f4f1e6">${Array.from({ length: 7 }, (_, i) => `<rect x="${520 + i * 16}" y="397" width="10" height="44" rx="1"/>`).join('')}</g>
    <rect x="496" y="397" width="4" height="44" fill="#f4f1e6" opacity="0.8"/>
    <g class="tiang-lampu">
      <rect x="646" y="300" width="7" height="88" rx="3" fill="#3a464e"/>
      <rect x="632" y="268" width="35" height="68" rx="10" fill="#22303a"/>
      <circle cx="649.5" cy="284" r="8" fill="#ff7c70"/><circle cx="649.5" cy="284" r="15" fill="#ff7c70" opacity="0.25"/>
      <circle cx="649.5" cy="302" r="7" fill="#4e5a46"/>
      <circle cx="649.5" cy="320" r="7" fill="#355246"/>
    </g>
    <g class="pejalan-hero" transform="translate(600 340)">
      <circle cx="10" cy="8" r="7" fill="#f0c9a6"/>
      <path d="M3 6 Q10 -3 17 6 Z" fill="#2c3a44"/>
      <rect x="2" y="15" width="16" height="17" rx="5" fill="#f4f6f3"/>
      <rect x="-1" y="16" width="7" height="14" rx="3" fill="#2f6fae"/>
      <rect x="3" y="31" width="14" height="10" rx="2" fill="#2d5f8a"/>
      <rect x="4" y="40" width="5" height="9" rx="2" fill="#2c3a44"/><rect x="11" y="40" width="5" height="9" rx="2" fill="#2c3a44"/>
    </g>
    <g class="angkot">
      <g transform="translate(0 0)">
        <rect x="0" y="356" width="132" height="44" rx="10" fill="#2f9a5e"/>
        <path d="M100 356 L124 356 Q132 357 132 366 L132 380 L100 380 Z" fill="#2a8754"/>
        <rect x="10" y="362" width="80" height="16" rx="4" fill="${malam ? '#f1d58f' : '#cfe7ef'}" opacity="0.92"/>
        <rect x="104" y="362" width="22" height="16" rx="4" fill="${malam ? '#f1d58f' : '#cfe7ef'}" opacity="0.92"/>
        <rect x="0" y="384" width="132" height="5" fill="#f4f1e6" opacity="0.85"/>
        <rect x="126" y="386" width="8" height="5" rx="2" fill="#ffe9a8"/>
        <circle cx="30" cy="402" r="11" fill="#1d262c"/><circle cx="30" cy="402" r="5" fill="#9aa5a8"/>
        <circle cx="104" cy="402" r="11" fill="#1d262c"/><circle cx="104" cy="402" r="5" fill="#9aa5a8"/>
      </g>
    </g>
  </g>
</svg>`;
}

/** Paralaks halus mengikuti kursor; mati bila pengguna memilih kurangi gerak. */
export function pasangParalaks(wadah: HTMLElement): () => void {
  const lapis = [...wadah.querySelectorAll<SVGGElement>('.lapis')];
  let bingkai = 0;
  const gerak = (e: PointerEvent) => {
    if (getComputedStyle(document.documentElement).getPropertyValue('--gerak').trim() === '0') return;
    const kotak = wadah.getBoundingClientRect();
    const dx = (e.clientX - kotak.left) / kotak.width - 0.5;
    const dy = (e.clientY - kotak.top) / kotak.height - 0.5;
    cancelAnimationFrame(bingkai);
    bingkai = requestAnimationFrame(() => {
      for (const l of lapis) {
        const d = Number(l.dataset['dalam'] ?? 0);
        l.style.transform = `translate(${(-dx * 26 * d).toFixed(2)}px, ${(-dy * 8 * d).toFixed(2)}px)`;
      }
    });
  };
  const kembali = () => {
    for (const l of lapis) l.style.transform = '';
  };
  wadah.addEventListener('pointermove', gerak);
  wadah.addEventListener('pointerleave', kembali);
  return () => {
    wadah.removeEventListener('pointermove', gerak);
    wadah.removeEventListener('pointerleave', kembali);
    cancelAnimationFrame(bingkai);
  };
}
