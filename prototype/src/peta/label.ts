// SPDX-License-Identifier: GPL-3.0-or-later
// Lapisan label untuk peta ringkas: nama kota, wilayah, kampung, jalan, dan tempat digambar di satu kanvas, seperti
// tulisan di peta jalan pada umumnya. Label diurutkan menurut prioritas dan yang bertabrakan dilewati, jadi peta tetap
// terbaca di setiap zoom. Nama jalan ditulis miring mengikuti potongan jalan terpanjang yang terlihat.

import L from 'leaflet';
import type { LatLon } from '../data/tipe';

export interface GayaLabel {
  ukuran: number;
  tebal?: number;
  warna: string;
  halo?: string;
  miring?: boolean;
  kapital?: boolean;
  /** Jarak antarhuruf dalam piksel. */
  spasi?: number;
}

export type CalonLabel =
  | {
      jenis: 'titik';
      teks: string;
      posisi: LatLon;
      gaya: GayaLabel;
      /** Makin kecil makin didahulukan. */
      prioritas: number;
      /** Geser teks ke kanan titik (untuk tempat yang punya penanda), dalam piksel. */
      kanan?: number;
    }
  | { jenis: 'garis'; teks: string; garis: number[]; gaya: GayaLabel; prioritas: number };

export type SumberLabel = (area: L.LatLngBounds, zoom: number) => CalonLabel[];

interface Kotak {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const HURUF = `'Plus Jakarta Sans', system-ui, sans-serif`;
const MAKS_LABEL = 450;

export class LapisanLabel extends L.Layer {
  private kanvas: HTMLCanvasElement | null = null;
  private jadwal = 0;

  constructor(
    private readonly sumber: SumberLabel,
    private readonly pane = 'label',
  ) {
    super();
  }

  override onAdd(peta: L.Map): this {
    this.kanvas = L.DomUtil.create('canvas', 'lapisan-label');
    this.kanvas.style.pointerEvents = 'none';
    peta.getPane(this.pane)!.appendChild(this.kanvas);
    peta.on('moveend resize', this.perbarui, this);
    peta.on('zoomstart', this.sembunyi, this);
    this.perbarui();
    return this;
  }

  override onRemove(peta: L.Map): this {
    peta.off('moveend resize', this.perbarui, this);
    peta.off('zoomstart', this.sembunyi, this);
    this.kanvas?.remove();
    this.kanvas = null;
    cancelAnimationFrame(this.jadwal);
    return this;
  }

  private sembunyi() {
    if (this.kanvas) this.kanvas.style.visibility = 'hidden';
  }

  /** Minta gambar ulang (digabung dalam satu bingkai). */
  perbarui() {
    cancelAnimationFrame(this.jadwal);
    this.jadwal = requestAnimationFrame(() => this.gambar());
  }

  private gambar() {
    const peta = this._map;
    const k = this.kanvas;
    if (!peta || !k) return;
    const ukuran = peta.getSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    k.width = ukuran.x * dpr;
    k.height = ukuran.y * dpr;
    k.style.width = `${ukuran.x}px`;
    k.style.height = `${ukuran.y}px`;
    L.DomUtil.setPosition(k, peta.containerPointToLayerPoint([0, 0]));
    k.style.visibility = 'visible';
    const c = k.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, ukuran.x, ukuran.y);
    c.textBaseline = 'middle';
    c.lineJoin = 'round';

    const calon = this.sumber(peta.getBounds().pad(0.05), peta.getZoom()).sort((a, b) => a.prioritas - b.prioritas);
    const terpakai: Kotak[] = [];
    const namaGaris = new Map<string, L.Point[]>();
    const tabrak = (q: Kotak) => terpakai.some((p) => q.x0 < p.x1 && q.x1 > p.x0 && q.y0 < p.y1 && q.y1 > p.y0);
    const huruf = (g: GayaLabel) => `${g.miring ? 'italic ' : ''}${g.tebal ?? 600} ${g.ukuran}px ${HURUF}`;
    const tulis = (teks: string, g: GayaLabel, x: number, y: number) => {
      c.font = huruf(g);
      c.letterSpacing = `${g.spasi ?? 0}px`;
      if (g.halo) {
        c.strokeStyle = g.halo;
        c.lineWidth = 3.5;
        c.strokeText(teks, x, y);
      }
      c.fillStyle = g.warna;
      c.fillText(teks, x, y);
    };

    let jumlah = 0;
    for (const l of calon) {
      if (jumlah >= MAKS_LABEL) break;
      const teks = l.gaya.kapital ? l.teks.toUpperCase() : l.teks;
      c.font = huruf(l.gaya);
      c.letterSpacing = `${l.gaya.spasi ?? 0}px`;
      const lebar = c.measureText(teks).width;
      const tinggi = l.gaya.ukuran + 4;

      if (l.jenis === 'titik') {
        const p = peta.latLngToContainerPoint(l.posisi);
        const kiri = l.kanan !== undefined ? p.x + l.kanan : p.x - lebar / 2;
        const kotak = { x0: kiri - 3, y0: p.y - tinggi / 2, x1: kiri + lebar + 3, y1: p.y + tinggi / 2 };
        if (kotak.x1 < 0 || kotak.x0 > ukuran.x || kotak.y1 < 0 || kotak.y0 > ukuran.y || tabrak(kotak)) continue;
        c.textAlign = 'left';
        tulis(teks, l.gaya, kiri, p.y);
        terpakai.push(kotak);
        jumlah++;
        continue;
      }

      // Label jalan: cari potongan terpanjang yang terlihat dan cukup panjang untuk tulisannya.
      let terbaik: { a: L.Point; b: L.Point; panjang: number } | null = null;
      let sebelum: L.Point | null = null;
      for (let i = 0; i < l.garis.length; i += 2) {
        const p = peta.latLngToContainerPoint([l.garis[i]! / 1e5, l.garis[i + 1]! / 1e5]);
        if (sebelum) {
          const panjang = sebelum.distanceTo(p);
          const tengahX = (sebelum.x + p.x) / 2;
          const tengahY = (sebelum.y + p.y) / 2;
          const terlihat = tengahX > 20 && tengahX < ukuran.x - 20 && tengahY > 20 && tengahY < ukuran.y - 20;
          if (terlihat && panjang >= lebar + 16 && (!terbaik || panjang > terbaik.panjang))
            terbaik = { a: sebelum, b: p, panjang };
        }
        sebelum = p;
      }
      if (!terbaik) continue;
      let sudut = Math.atan2(terbaik.b.y - terbaik.a.y, terbaik.b.x - terbaik.a.x);
      if (sudut > Math.PI / 2) sudut -= Math.PI;
      if (sudut < -Math.PI / 2) sudut += Math.PI;
      const cx = (terbaik.a.x + terbaik.b.x) / 2;
      const cy = (terbaik.a.y + terbaik.b.y) / 2;
      // Nama jalan yang sama tidak diulang terlalu rapat.
      const tengah = L.point(cx, cy);
      const sudahAda = namaGaris.get(teks);
      if (sudahAda?.some((q) => q.distanceTo(tengah) < 260)) continue;
      const cos = Math.abs(Math.cos(sudut));
      const sin = Math.abs(Math.sin(sudut));
      const lw = (lebar * cos + tinggi * sin) / 2;
      const lh = (lebar * sin + tinggi * cos) / 2;
      const kotak = { x0: cx - lw, y0: cy - lh, x1: cx + lw, y1: cy + lh };
      if (tabrak(kotak)) continue;
      c.save();
      c.translate(cx, cy);
      c.rotate(sudut);
      c.textAlign = 'center';
      tulis(teks, l.gaya, 0, 0);
      c.restore();
      terpakai.push(kotak);
      namaGaris.set(teks, [...(sudahAda ?? []), tengah]);
      jumlah++;
    }
  }
}
