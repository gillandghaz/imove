// SPDX-License-Identifier: GPL-3.0-or-later
// Gaya peta MapLibre seperti peta jalan pada umumnya (Google Maps): laut dan sungai biru, daratan terang, jalan
// tol oranye, Jalan Raya kuning, jalan lain putih bergaris tepi abu-abu, lebar jalan mengikuti zoom, dan label
// nama jalan mengikuti alur jalan. Semua data dari berkas iMove sendiri (offline).

import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { ATRIBUSI_SATELIT, ZOOM_MAKS_SATELIT } from './satelit';

export type Tema = 'terang' | 'gelap';

const WARNA = {
  terang: {
    laut: '#aadaff',
    darat: '#f3f1ec',
    air: '#aadaff',
    sungai: '#aadaff',
    isi: ['#ffe9a5', '#fbc35f', '#ffffff', '#ffffff', '#c5cad0'],
    tepi: ['#e8c66a', '#e3a535', '#d6dadf', '#dfe2e6', '#c5cad0'],
    teksJalan: '#5f6368',
    teksTempat: '#3c4043',
    teksRedup: '#70757a',
    halo: '#ffffff',
    teksLaut: '#4a7fb0',
    rute: '#1a73e8',
    tepiRute: '#0d5bc6',
    waspada: '#f29900',
    sorot: '#d93025',
    sekolahku: '#0b57d0',
  },
  gelap: {
    laut: '#17263c',
    darat: '#242a33',
    air: '#17263c',
    sungai: '#1f3550',
    isi: ['#7d6b45', '#9a7742', '#4b5563', '#3f4854', '#566170'],
    tepi: ['#4a3f26', '#5f4826', '#1a1f26', '#1a1f26', '#1a1f26'],
    teksJalan: '#b4bcc2',
    teksTempat: '#e3e6e8',
    teksRedup: '#9aa3a9',
    halo: '#1f2328',
    teksLaut: '#86aed4',
    rute: '#669df6',
    tepiRute: '#3b78e7',
    waspada: '#f6b74a',
    sorot: '#f28b82',
    sekolahku: '#8ab4f8',
  },
} as const;

/** Lebar isi jalan per kelas (raya, tol, sedang, kecil, setapak) pada beberapa zoom, dalam piksel. */
const LEBAR: [number, number][][] = [
  [
    [8, 1],
    [11, 2],
    [14, 5],
    [16, 10],
    [18, 26],
    [20, 70],
  ],
  [
    [7, 1.2],
    [11, 2.5],
    [14, 6],
    [16, 12],
    [18, 28],
    [20, 76],
  ],
  [
    [10, 0.8],
    [13, 2],
    [15, 5],
    [17, 11],
    [19, 30],
  ],
  [
    [13, 0.6],
    [15, 3],
    [17, 8],
    [19, 22],
  ],
  [
    [15, 0.8],
    [17, 1.6],
    [19, 3],
  ],
];
function lebar(k: number, tambah = 0): ExpressionSpecification {
  return [
    'interpolate',
    ['exponential', 1.5],
    ['zoom'],
    ...LEBAR[k]!.flatMap(([z, w]) => [z, w + tambah]),
  ] as ExpressionSpecification;
}
const HURUF = ['Noto Sans Regular'];
const HURUF_TEBAL = ['Noto Sans Medium'];
const HURUF_MIRING = ['Noto Sans Italic'];

/** Lapisan garis jalan untuk satu sumber (jalan utama se-Jawa Barat atau ubin rinci). */
function lapisanJalan(sumber: string, w: (typeof WARNA)[Tema], filterTambah: ExpressionSpecification[] = []) {
  const lapis: LayerSpecification[] = [];
  const urut = [4, 3, 2, 0, 1];
  const saring = (k: number): ExpressionSpecification =>
    ['all', ['==', ['get', 'k'], k], ...filterTambah] as ExpressionSpecification;
  for (const k of urut)
    if (k !== 4)
      lapis.push({
        id: `${sumber}-tepi-${k}`,
        type: 'line',
        source: sumber,
        filter: saring(k),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': w.tepi[k]!, 'line-width': lebar(k, 1.6) },
      });
  for (const k of urut)
    lapis.push({
      id: `${sumber}-isi-${k}`,
      type: 'line',
      source: sumber,
      filter: saring(k),
      layout: { 'line-cap': k === 4 ? 'butt' : 'round', 'line-join': 'round' },
      paint: {
        'line-color': w.isi[k]!,
        'line-width': lebar(k),
        ...(k === 4 ? { 'line-dasharray': [2, 2] } : {}),
      },
    });
  return lapis;
}

export function buatGaya(tema: Tema, dasar: string): StyleSpecification {
  const w = WARNA[tema];
  const kosong: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
  const sumber = (data: GeoJSON.FeatureCollection = kosong) => ({ type: 'geojson' as const, data, tolerance: 0.45 });
  const labelTempat = (
    id: string,
    jenis: string[],
    minzoom: number,
    maxzoom: number,
    ukuran: [number, number],
    tebal: boolean,
    warna: string,
    kapital = false,
  ): LayerSpecification => ({
    id,
    type: 'symbol',
    source: 'tempat',
    minzoom,
    maxzoom,
    filter: ['in', ['get', 'jenis'], ['literal', jenis]],
    layout: {
      'text-field': ['get', 'nama'],
      'text-font': tebal ? HURUF_TEBAL : HURUF,
      'text-size': ['interpolate', ['linear'], ['zoom'], minzoom, ukuran[0], Math.min(maxzoom, minzoom + 4), ukuran[1]],
      'text-transform': kapital ? 'uppercase' : 'none',
      'text-letter-spacing': kapital ? 0.08 : 0,
      'text-max-width': 8,
      'symbol-sort-key': ['get', 'prioritas'],
      'text-padding': 4,
    },
    paint: { 'text-color': warna, 'text-halo-color': w.halo, 'text-halo-width': 1.6 },
  });

  return {
    version: 8,
    glyphs: `${dasar}glyphs/{fontstack}/{range}.pbf`,
    sources: {
      darat: sumber(),
      pulau: sumber(),
      'air-besar': sumber(),
      utama: sumber(),
      rinci: sumber(),
      tempat: sumber(),
      luas: sumber(),
      sorot: sumber(),
      rute: sumber(),
      sekolahku: sumber(),
      satelit: {
        type: 'raster',
        tiles: ['satelit://{z}/{x}/{y}'],
        tileSize: 256,
        maxzoom: ZOOM_MAKS_SATELIT,
        attribution: ATRIBUSI_SATELIT,
      },
    },
    layers: [
      { id: 'laut', type: 'background', paint: { 'background-color': w.laut } },
      {
        id: 'pulau',
        type: 'fill',
        source: 'pulau',
        maxzoom: 10,
        paint: { 'fill-color': w.darat, 'fill-antialias': false },
      },
      { id: 'darat', type: 'fill', source: 'darat', paint: { 'fill-color': w.darat, 'fill-antialias': false } },
      { id: 'air-besar', type: 'fill', source: 'air-besar', paint: { 'fill-color': w.air } },
      {
        id: 'air-kecil',
        type: 'fill',
        source: 'rinci',
        filter: ['==', ['get', 't'], 'air'],
        paint: { 'fill-color': w.air },
      },
      {
        id: 'satelit',
        type: 'raster',
        source: 'satelit',
        layout: { visibility: 'none' },
        paint: { 'raster-fade-duration': 150 },
      },
      {
        id: 'sungai',
        type: 'line',
        source: 'rinci',
        filter: ['==', ['get', 't'], 'sungai'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': w.sungai,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 1.5, 16, 4, 19, 12],
        },
      },
      {
        id: 'sorot-isi',
        type: 'fill',
        source: 'sorot',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': w.sorot, 'fill-opacity': 0.06 },
      },
      ...lapisanJalan('utama', w),
      ...lapisanJalan('rinci', w, [['==', ['get', 't'], 'jalan'] as ExpressionSpecification]),
      {
        id: 'sorot-jalan',
        type: 'line',
        source: 'sorot',
        filter: ['==', ['get', 'jenis'], 'jalan'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': w.sorot,
          'line-opacity': 0.55,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 4, 16, 12, 19, 34],
        },
      },
      {
        id: 'sorot-garis',
        type: 'line',
        source: 'sorot',
        filter: ['==', ['geometry-type'], 'Polygon'],
        layout: { 'line-join': 'round' },
        paint: { 'line-color': w.sorot, 'line-width': 2.2, 'line-dasharray': [3, 2] },
      },
      {
        id: 'rute-sambung',
        type: 'line',
        source: 'rute',
        filter: ['==', ['get', 'status'], 'sambung'],
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': w.teksRedup, 'line-width': 3, 'line-dasharray': [0.1, 2] },
      },
      {
        id: 'rute-tepi',
        type: 'line',
        source: 'rute',
        filter: ['!=', ['get', 'status'], 'sambung'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': w.tepiRute,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 10, 5, 15, 9, 18, 20],
        },
      },
      {
        id: 'rute-isi',
        type: 'line',
        source: 'rute',
        filter: ['!=', ['get', 'status'], 'sambung'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['==', ['get', 'status'], 'waspada'], w.waspada, w.rute],
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 10, 3.5, 15, 6.5, 18, 15],
        },
      },
      {
        id: 'label-jalan',
        type: 'symbol',
        source: 'rinci',
        minzoom: 14,
        filter: [
          'all',
          ['==', ['get', 't'], 'jalan'],
          ['has', 'n'],
          ['!=', ['get', 'n'], 'Jalan Raya'],
          ['any', ['<=', ['get', 'k'], 2], ['>=', ['zoom'], 16]],
        ],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'n'],
          'text-font': HURUF,
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10.5, 18, 13.5],
          'text-max-angle': 30,
          'symbol-spacing': 320,
          'text-padding': 2,
        },
        paint: { 'text-color': w.teksJalan, 'text-halo-color': w.halo, 'text-halo-width': 1.6 },
      },
      {
        id: 'label-jalan-utama',
        type: 'symbol',
        source: 'utama',
        minzoom: 11,
        maxzoom: 14,
        filter: ['all', ['has', 'n'], ['!=', ['get', 'n'], 'Jalan Raya']],
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'n'],
          'text-font': HURUF,
          'text-size': 10.5,
          'symbol-spacing': 400,
        },
        paint: { 'text-color': w.teksJalan, 'text-halo-color': w.halo, 'text-halo-width': 1.6 },
      },
      {
        id: 'label-luas',
        type: 'symbol',
        source: 'luas',
        filter: ['all', ['>=', ['zoom'], ['get', 'dari']], ['<', ['zoom'], ['get', 'sampai']]],
        layout: {
          'text-field': ['get', 'nama'],
          'text-font': ['case', ['get', 'laut'], ['literal', HURUF_MIRING], ['literal', HURUF_TEBAL]],
          'text-size': ['case', ['get', 'laut'], 13, 14],
          'text-transform': ['case', ['get', 'laut'], 'none', 'uppercase'],
          'text-letter-spacing': 0.12,
        },
        paint: {
          'text-color': ['case', ['get', 'laut'], w.teksLaut, w.teksRedup],
          'text-halo-color': ['case', ['get', 'laut'], 'rgba(0,0,0,0)', w.halo],
          'text-halo-width': 1.4,
        },
      },
      labelTempat('label-kabupaten', ['kabupaten'], 8, 11.5, [12, 13], true, w.teksRedup, true),
      labelTempat('label-kota', ['kota'], 8.5, 24, [13, 16], true, w.teksTempat),
      labelTempat('label-kecamatan', ['kecamatan'], 11, 14.5, [11, 12], true, w.teksRedup, true),
      labelTempat('label-desa', ['desa'], 12.5, 24, [12, 15], true, w.teksTempat),
      labelTempat('label-kampung', ['kampung'], 14.5, 24, [11, 13], false, w.teksRedup),
      labelTempat('label-perumahan', ['perumahan', 'pesantren'], 15.5, 24, [11, 13], false, w.teksRedup),
      {
        id: 'titik-tempat',
        type: 'circle',
        source: 'tempat',
        filter: ['all', ['has', 'warna'], ['>=', ['zoom'], ['get', 'z']]],
        paint: {
          'circle-color': ['get', 'warna'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3.5, 16, 6, 19, 9],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, 1.8],
        },
      },
      {
        id: 'label-titik',
        type: 'symbol',
        source: 'tempat',
        filter: ['all', ['has', 'warna'], ['>=', ['zoom'], ['get', 'zl']]],
        layout: {
          'text-field': ['get', 'nama'],
          'text-font': HURUF_TEBAL,
          'text-size': ['interpolate', ['linear'], ['zoom'], 15, 11, 19, 13],
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
          'text-radial-offset': 0.9,
          'text-justify': 'auto',
          'text-max-width': 9,
          'symbol-sort-key': ['get', 'prioritas'],
        },
        paint: { 'text-color': ['get', 'warnaTeks'], 'text-halo-color': w.halo, 'text-halo-width': 1.6 },
      },
      // Sekolah pilihan pengguna: satu-satunya sekolah yang disorot (lingkaran besar dan label "Sekolahku").
      // Ditaruh paling atas supaya labelnya didahulukan daripada label lain.
      {
        id: 'sekolahku-cincin',
        type: 'circle',
        source: 'sekolahku',
        minzoom: 8,
        paint: {
          'circle-color': w.sekolahku,
          'circle-opacity': 0.18,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 7, 14, 16, 18, 24],
        },
      },
      {
        id: 'sekolahku-titik',
        type: 'circle',
        source: 'sekolahku',
        minzoom: 8,
        paint: {
          'circle-color': w.sekolahku,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 4, 14, 8, 18, 11],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 14, 2.5],
        },
      },
      {
        id: 'sekolahku-label',
        type: 'symbol',
        source: 'sekolahku',
        minzoom: 10,
        layout: {
          'text-field': [
            'format',
            'SEKOLAHKU',
            { 'font-scale': 0.78 },
            '\n',
            {},
            ['get', 'nama'],
            { 'font-scale': 1 },
          ] as unknown as ExpressionSpecification,
          'text-font': HURUF_TEBAL,
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 13.5],
          'text-anchor': 'top',
          'text-offset': [0, 1.1],
          'text-max-width': 10,
          'text-letter-spacing': 0.02,
          'text-allow-overlap': true,
        },
        paint: { 'text-color': w.sekolahku, 'text-halo-color': w.halo, 'text-halo-width': 2 },
      },
    ],
  };
}

export const warnaTema = (tema: Tema) => WARNA[tema];
