// SPDX-License-Identifier: GPL-3.0-or-later
// Layar Peta seperti Google Maps:
//   jelajah  : kotak cari di atas, tombol kompas dan lokasi saya di kanan
//   tempat   : pilih tempat (cari, ketuk titik/label, atau tekan lama untuk pin) -> kamera terbang mendekat dengan
//              halus, hanya tempat itu yang disorot (pin, garis batas wilayah, atau jalan) sampai kartunya ditutup (X).
//              Kartu punya dua pilihan utama: Rute (petunjuk arah) dan Mulai (langsung navigasi dari lokasi kamu).
//   arah     : kolom Dari/Ke, pilihan jalan kaki/sepeda, ringkasan, langkah, lalu Mulai
//   navigasi : peta memutar mengikuti arah gerak (atas = arah jalan), kamera mengikuti dan miring, panah biru
//              jelas di posisi pengguna, petunjuk belokan di atas, waktu tiba di bawah, Pusatkan bila peta digeser.
// Perhitungan rute di inti Rust (Web Worker); perhitungan posisi di rute memakai navigasi.ts yang sudah teruji.

import * as maplibregl from 'maplibre-gl';
import type { FilterSpecification, GeoJSONSource, LngLatBoundsLike, MapGeoJSONFeature } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import urlPekerjaPeta from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { LatLon, Moda } from '@proto/data/tipe';
import { NAMA_JENIS, type JenisTempat, type Tempat } from '@proto/peta/cari';
import { siapkanNavigasi, statusNavigasi, titikPadaJarak, arahGerak, type RuteNavigasi } from '@proto/peta/navigasi';
import { jarak, type HasilRute, type JenisPetunjuk } from '@proto/peta/rute';
import { ubinDalamKotak } from '@proto/peta/ubin';
import { esc, ik, type NamaIkon } from '../ikon';
import { Pekerja } from '../inti/pesan';
import { simpanan } from '../simpan';
import { buatGaya, type Tema } from './gaya-peta';
import { LABEL_LUAS, muatDasar, muatDataPeta, type DataPeta } from './data-peta';
import { lokasi, selisihSudut, type Posisi } from './lokasi';
import { buatPelacak, type Pelacak } from './pelacak';
import { sekolahDenganId, type SekolahRingkas } from './sekolah-jabar';
import { suara } from './suara';
import { hapusOffline, pasangProtokolSatelit, RATA_UKURAN_UBIN, ubinArea, ukuranOffline, unduhArea } from './satelit';
import { diJawaBarat } from './wilayah-jabar';

pasangProtokolSatelit();

export interface Kerangka {
  pesan(teks: string): void;
  aturMenu(tampil: boolean): void;
  tema(): Tema;
}

/** `pilih` = memilih titik dengan menggeser peta (Pilih di peta). */
type Mode = 'jelajah' | 'tempat' | 'arah' | 'navigasi' | 'pilih';
interface Titik {
  nama: string;
  posisi: LatLon;
  jenis?: JenisTempat | 'pin';
  sekolahId?: string;
  simpananId?: string;
  alamat?: string;
  desa?: string;
  sumber?: number;
  /** Titik khusus milik pengguna: alamat rumah atau sekolah pilihannya. */
  peran?: 'rumah' | 'sekolahku';
}
/** Untuk apa pencarian dibuka: cari tempat, isi Dari/Ke, atur alamat rumah, atau kelola tempat tersimpan. */
type Untuk = 'cari' | 'dari' | 'ke' | 'rumah' | 'kelola';
type UntukTitik = 'dari' | 'ke' | 'rumah';
type Khusus = { khusus: 'lokasi' | 'peta' | 'rumah' | 'sekolahku' };
/** Sebab rute tidak bisa dibuat, untuk pesan yang jelas di panel petunjuk arah. */
type Masalah = 'lokasi-kosong' | 'lokasi-ditolak' | 'lokasi-luar' | 'dari-luar' | 'ke-luar' | 'tidak-ketemu' | 'galat';
const PESAN_MASALAH: Record<Masalah, string> = {
  'lokasi-kosong': 'Lokasimu belum diketahui. Pilih titik berangkat, atau nyalakan lokasi lalu coba lagi.',
  'lokasi-ditolak': 'Akses lokasi tidak diizinkan. Pilih titik berangkat untuk melihat rutenya.',
  'lokasi-luar':
    'Lokasimu sekarang di luar Provinsi Jawa Barat, jadi rute tidak bisa dibuat dari sini. Pilih titik berangkat di Jawa Barat.',
  'dari-luar': 'Titik berangkat ada di luar Provinsi Jawa Barat. Rute hanya tersedia di Jawa Barat.',
  'ke-luar': 'Tujuan ada di luar Provinsi Jawa Barat. Rute hanya tersedia di Jawa Barat.',
  'tidak-ketemu': 'Rute tidak ditemukan. Coba titik yang lebih dekat ke jalan.',
  galat: 'Data jalan tidak bisa dimuat.',
};
const alamatDasar = () => location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');

// MapLibre 6 (ESM) memuat pekerja petanya dari berkas terpisah; Vite membundelnya beserta dependensinya.
maplibregl.setWorkerUrl(urlPekerjaPeta);

const IKON_PETUNJUK: Record<JenisPetunjuk, NamaIkon> = {
  mulai: 'navigasi',
  lurus: 'lurus',
  kiri: 'kiri',
  kanan: 'kanan',
  menyeberang: 'peringatan',
  zebra: 'zebra',
  'masuk-raya': 'peringatan',
  tiba: 'bendera',
};
const IKON_JENIS: Partial<Record<JenisTempat | 'pin', NamaIkon>> = {
  sekolah: 'sekolah',
  jalan: 'rute',
  pin: 'peta',
  simpanan: 'tandai',
  ibadah: 'doa',
  kesehatan: 'tambah',
  polisi: 'info',
};
/** Kecepatan untuk perkiraan waktu dan simulasi, m/detik. */
const KECEPATAN: Record<Moda, number> = { pejalan: 1.25, sepeda: 4 };
const ZOOM_RINCI = 13.5;
const formatJarak = (m: number) =>
  m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const jamTiba = (menit: number) => {
  const d = new Date(Date.now() + menit * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
};
const ll = (p: LatLon): [number, number] => [p[1], p[0]];

export class LayarPeta {
  private peta!: maplibregl.Map;
  private pekerja = new Pekerja();
  private data: DataPeta | null = null;
  private mode: Mode = 'jelajah';
  private pilihan: Titik | null = null;
  private arah: {
    dari: Titik | null;
    ke: Titik;
    moda: Moda;
    hasil: HasilRute | null;
    menghitung: boolean;
    lain?: Partial<Record<Moda, number>>;
    /** Titik berangkat yang benar-benar dipakai (pilihan pengguna atau GPS). */
    asal?: LatLon;
    masalah?: Masalah | null;
  } | null = null;
  private pilihPeta: { untuk: UntukTitik; sebelum: Mode } | null = null;
  /** Lanjutan setelah alamat rumah diatur (misalnya membuka rute Pulang ke rumah). */
  private setelahRumah: ((rumah: Titik) => void) | null = null;
  private kelola: { ubah: string | null; hapus: string | null } = { ubah: null, hapus: null };
  private kunciSekolahku = '-';
  private pelacak: Pelacak;
  private tampak = false;
  private nav: {
    rute: RuteNavigasi;
    ikuti: boolean;
    utaraAtas: boolean;
    langkah: number;
    dekat: number;
    keluar: number;
    simulasi: boolean;
    s: number;
    timer: number;
    tiba: boolean;
    arah: number;
  } | null = null;
  private cari: { untuk: Untuk } | null = null;
  private tampilLangkah = false;
  private pin: maplibregl.Marker | null = null;
  private pengguna: maplibregl.Marker | null = null;
  private elPengguna!: HTMLElement;
  private ikutiLokasi: 'tidak' | 'pusat' | 'kompas' = 'tidak';
  private kunciRinci = '';
  private nomorRute = 0;
  private animasi = 0;
  private siap = false;
  private tandaSiap!: () => void;
  private dataSiap = new Promise<void>((ok) => (this.tandaSiap = ok));
  private el: Record<string, HTMLElement> = {};

  constructor(
    private readonly wadah: HTMLElement,
    private readonly kerangka: Kerangka,
  ) {
    this.pelacak = buatPelacak(() => {
      const p = lokasi.posisi;
      return p
        ? { lat: p.p[0], lon: p.p[1], akurasi: Math.round(p.akurasi), diambil: new Date(p.waktu).toISOString() }
        : null;
    });
    this.bangun();
    // Kerangka menyembunyikan wadah (atribut hidden) saat pindah tab: pelacak ikut berhenti walau sembunyi() tidak
    // dipanggil. Aplikasi ke latar belakang (layar mati, pindah aplikasi) juga menghentikannya.
    new MutationObserver(() => this.aturPelacak()).observe(this.wadah, {
      attributes: true,
      attributeFilter: ['hidden'],
    });
    document.addEventListener('visibilitychange', () => this.aturPelacak());
  }

  /** Peta dipakai = tab Peta tampil dan aplikasi di depan. Hanya saat itu lokasi dikirim ke akun. */
  private aturPelacak() {
    const dipakai = this.tampak && !this.wadah.hidden && document.visibilityState !== 'hidden';
    if (dipakai) this.pelacak.mulai();
    else this.pelacak.berhenti();
  }

  // ---------- Kerangka ----------
  private bangun() {
    this.wadah.innerHTML = `
      <div class="peta-gl" data-peta></div>
      <div class="atas-peta" data-atas></div>
      <div class="panel-arah" data-panel-arah hidden></div>
      <div class="nav-atas" data-nav-atas hidden></div>
      <div class="alat-peta-atas" data-alat-atas>
        <button class="tombol-bulat kecil-putih" data-aksi="buka-lapisan" aria-label="Jenis peta dan peta offline">${ik('lapisan', 20)}</button>
        <button class="tombol-bulat kecil-putih kompas" data-aksi="kompas" aria-label="Arahkan ke utara" hidden><span class="jarum">${ik('navigasi', 18)}</span></button>
      </div>
      <div class="alat-peta-kanan" data-alat>
        <button class="tombol-bulat" data-aksi="lokasi" aria-label="Lokasi saya">${ik('lokasi', 22)}</button>
      </div>
      <div class="tirai-lapisan" data-aksi="tutup-lapisan" hidden></div>
      <section class="panel-lapisan" data-lapisan role="dialog" aria-label="Jenis peta" hidden></section>
      <button class="tombol-pusatkan" data-aksi="pusatkan" hidden>${ik('navigasi', 18)} Pusatkan</button>
      <div class="bidik-peta" data-bidik hidden aria-hidden="true"><svg viewBox="0 0 40 52"><path d="M20 51C20 51 4 31 4 19a16 16 0 0 1 32 0c0 12-16 32-16 32z" fill="#ea4335" stroke="#b31412" stroke-width="1.5"/><circle cx="20" cy="19" r="6.5" fill="#b31412"/></svg><i></i></div>
      <section class="lembar-peta" data-lembar hidden></section>
      <div class="lapisan-cari" data-cari hidden></div>`;
    for (const k of [
      'peta',
      'atas',
      'panel-arah',
      'nav-atas',
      'alat',
      'alat-atas',
      'lembar',
      'cari',
      'lapisan',
      'bidik',
    ])
      this.el[k] = this.wadah.querySelector(`[data-${k}]`)!;
    this.wadah.addEventListener('click', (e) => this.klik(e));
    this.wadah.addEventListener('input', (e) => this.ketik(e));
    this.wadah.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).matches('[data-input-cari]')) {
        const b = this.el.cari!.querySelector<HTMLElement>('[data-aksi="pilih-hasil"]');
        b?.click();
      }
    });
    this.wadah.addEventListener('submit', (e) => this.kirim(e));

    this.peta = new maplibregl.Map({
      container: this.el.peta!,
      style: buatGaya(this.kerangka.tema(), alamatDasar()),
      center: [106.8259, -6.7101],
      zoom: 13,
      minZoom: 4.5,
      maxZoom: 19.5,
      maxBounds: [
        [92, -13],
        [144, 9],
      ],
      attributionControl: false,
      fadeDuration: 120,
      maxPitch: 65,
    });
    this.peta.addControl(
      new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap · Overture Maps' }),
      'top-left',
    );
    this.peta.touchZoomRotate.enableRotation();
    this.peta.on('load', () => {
      // Atribusi tampil sebagai tombol (i) yang terlipat; diketuk untuk membaca sumber peta dan citra.
      const atr = this.wadah.querySelector<HTMLDetailsElement>('.maplibregl-ctrl-attrib');
      atr?.removeAttribute('open');
      atr?.classList.remove('maplibregl-compact-show');
      void this.muat();
    });
    this.peta.on('moveend', () => {
      this.perbaruiRinci();
      if (this.mode === 'pilih') this.perbaruiBidik();
    });
    this.peta.on('rotate', () => this.aturKompas());
    this.peta.on('pitch', () => this.aturKompas());
    this.peta.on('zoom', () => this.aturAkurasi());
    this.peta.on('click', (e) => this.ketukPeta(e));
    // Geser, putar, atau miringkan oleh pengguna: berhenti mengikuti (muncul tombol Pusatkan saat navigasi).
    for (const ev of ['dragstart', 'rotatestart', 'pitchstart'] as const)
      this.peta.on(ev, (e: { originalEvent?: Event }) => {
        if (!e.originalEvent) return;
        if (this.nav?.ikuti) {
          this.nav.ikuti = false;
          this.aturPusatkan();
        }
        if (ev === 'dragstart') {
          this.ikutiLokasi = 'tidak';
          this.el.alat!.querySelector('[data-aksi="lokasi"]')!.classList.remove('aktif');
        }
      });
    this.pasangTekanLama();

    this.elPengguna = document.createElement('div');
    this.elPengguna.className = 'pengguna';
    this.elPengguna.innerHTML = `<span class="akurasi"></span><span class="sorot-arah"></span><span class="titik-biru"></span>
      <svg class="panah-nav" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="34" r="27" fill="rgb(26 115 232 / 0.18)"/>
        <path d="M32 6 L54 54 L32 42 L10 54 Z" fill="#1a73e8" stroke="#ffffff" stroke-width="4.5" stroke-linejoin="round"/>
      </svg>`;
    lokasi.dengar((p) => this.posisiBaru(p));
    lokasi.dengarArah((a) => {
      if (!this.nav) this.aturArahPengguna(a);
      if (this.ikutiLokasi === 'kompas' && !this.nav) this.peta.easeTo({ bearing: a, duration: 300 });
    });
    this.render();
  }

  private async muat() {
    const [dasar, data] = await Promise.all([muatDasar(), muatDataPeta(() => this.tempatTersimpan())]);
    this.data = data;
    data.pantauPeta(this.peta);
    const set = (id: string, d: GeoJSON.FeatureCollection) =>
      (this.peta.getSource(id) as GeoJSONSource | undefined)?.setData(d);
    set('darat', dasar.darat);
    set('pulau', dasar.pulau);
    set('air-besar', dasar.air);
    set('utama', dasar.utama);
    set('luas', LABEL_LUAS);
    set('tempat', data.tempatGeo());
    this.aturJenisPeta();
    this.siap = true;
    this.tandaSiap();
    // Pencarian yang dibuka sebelum data siap: tampilkan hasilnya sekarang.
    const masukan = this.el.cari!.querySelector<HTMLInputElement>('[data-input-cari]');
    if (this.cari && masukan) this.isiHasilCari(masukan.value);
    this.perbaruiRinci();
    this.aturSekolahku();
    simpanan.dengar(() => {
      set('tempat', data.tempatGeo());
      this.aturSekolahku();
      if (this.cari?.untuk === 'kelola') this.renderKelola();
    });
    void lokasi.mulai();
  }

  /** Dari kartu Sekolahku di Beranda: pilih sekolahnya lalu buka petunjuk arah. */
  async ruteSekolah(id: string) {
    await this.dataSiap;
    const t = this.data?.semua.find((x) => x.sekolahId === id);
    if (t) {
      this.pilihTempat({ ...t });
      this.bukaArah(false);
      return;
    }
    if (simpanan.get().sekolahPilihan?.id === id) return this.ruteKeSekolahPilihan();
    // Sekolah se-Jawa Barat yang belum dimuat ke peta: ambil dari indeks sekolah.
    const s = await sekolahDenganId(id).catch(() => null);
    if (s) this.ruteKe(this.titikSekolahku(s, false));
  }

  /**
   * Petunjuk arah dari lokasi kamu ke sekolah pilihan di profil (sekolah mana saja di Jawa Barat), lalu langsung
   * navigasi bila `mulai`.
   */
  async ruteKeSekolahPilihan(mulai = false): Promise<void> {
    const s = simpanan.get().sekolahPilihan;
    if (!s) return this.kerangka.pesan('Pilih sekolah dulu di Profil');
    await this.dataSiap;
    this.ruteKe(this.titikSekolahku(s), mulai);
  }

  /** Petunjuk arah dari lokasi kamu ke alamat rumah. Bila belum diatur: minta alamat rumah dulu, lalu lanjut. */
  async ruteKeRumah(mulai = false): Promise<void> {
    await this.dataSiap;
    const r = this.titikRumah();
    if (r) return this.ruteKe(r, mulai);
    this.kerangka.pesan('Atur alamat rumah dulu');
    this.bukaCari('rumah');
    this.setelahRumah = (rumah) => this.ruteKe(rumah, mulai);
  }

  /** Dipanggil saat tab Peta tampil lagi: ukuran wadah bisa berubah selama tersembunyi. */
  tampil() {
    this.tampak = true;
    this.aturPelacak();
    requestAnimationFrame(() => this.peta.resize());
  }

  /** Dipanggil saat tab Peta ditinggalkan: pengiriman lokasi berhenti. */
  sembunyi() {
    this.tampak = false;
    this.aturPelacak();
  }

  // ---------- Rumah dan Sekolahku ----------
  private titikRumah(): Titik | null {
    const r = simpanan.get().rumah;
    return r ? { nama: 'Rumah', posisi: r.posisi, jenis: 'simpanan', alamat: r.nama, peran: 'rumah' } : null;
  }

  private titikSekolahku(s: SekolahRingkas, pilihan = true): Titik {
    return {
      nama: s.nama,
      posisi: s.posisi,
      jenis: 'sekolah',
      sekolahId: s.id,
      desa: s.wilayah || undefined,
      ...(pilihan ? { peran: 'sekolahku' as const } : {}),
    };
  }

  private adalahSekolahku(t: Titik) {
    const s = simpanan.get().sekolahPilihan;
    return !!s && (t.peran === 'sekolahku' || (!!t.sekolahId && t.sekolahId === s.id));
  }

  /** Hanya sekolah pilihan yang digambar menonjol; titik biasanya disembunyikan supaya tidak dobel. */
  private aturSekolahku() {
    if (!this.peta.getLayer('titik-tempat')) return;
    const s = simpanan.get().sekolahPilihan;
    const kunci = s ? `${s.id}|${s.posisi.join(',')}|${s.nama}` : '';
    if (kunci === this.kunciSekolahku) return;
    this.kunciSekolahku = kunci;
    (this.peta.getSource('sekolahku') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: s
        ? [
            {
              type: 'Feature',
              properties: { nama: s.nama, namaAsli: s.nama, jenis: 'sekolah', sekolahId: s.id, sekolahku: 1 },
              geometry: { type: 'Point', coordinates: ll(s.posisi) },
            },
          ]
        : [],
    });
    const gaya = buatGaya(this.kerangka.tema(), alamatDasar());
    for (const id of ['titik-tempat', 'label-titik']) {
      const asli = (gaya.layers.find((l) => l.id === id) as { filter?: FilterSpecification } | undefined)?.filter;
      if (!asli) continue;
      this.peta.setFilter(
        id,
        s ? (['all', asli, ['!=', ['coalesce', ['get', 'sekolahId'], ''], s.id]] as FilterSpecification) : asli,
      );
    }
  }

  private aturRumah(t: Titik) {
    const nama =
      t.jenis === 'pin' || t.nama === 'Lokasi saya' ? (this.data?.alamat(t.posisi).utama ?? 'Rumah') : t.nama;
    simpanan.ubah({ rumah: { nama, posisi: t.posisi } });
    this.kerangka.pesan('Alamat rumah disimpan di perangkat ini');
    const lanjut = this.setelahRumah;
    this.setelahRumah = null;
    const rumah = this.titikRumah()!;
    if (lanjut) lanjut(rumah);
    else if (this.mode === 'tempat' && this.pilihan) {
      if (jarak(this.pilihan.posisi, rumah.posisi) < 1) this.pilihan = { ...this.pilihan, peran: 'rumah' };
      this.render();
    }
  }

  /** Buka petunjuk arah ke `ke` (dari `dari`, atau dari lokasi kamu bila null). */
  private ruteKe(ke: Titik, mulai = false, dari: Titik | null = null) {
    this.tutupCari();
    if (this.nav) this.hentikanNavigasi();
    this.pin?.remove();
    this.pin = null;
    (this.peta.getSource('sorot') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
    this.pilihan = ke;
    this.bukaArah(mulai, dari);
  }

  /** Tombol kembali (Android): mundur satu langkah di dalam peta. Hasil true bila sudah ditangani. */
  kembali(): boolean {
    if (this.cari) {
      this.tutupCari();
      return true;
    }
    if (!this.el.lapisan!.hidden) {
      this.tutupLapisan();
      return true;
    }
    if (this.mode === 'pilih') {
      this.batalPilihPeta();
      return true;
    }
    if (this.mode === 'navigasi') {
      this.hentikanNavigasi();
      return true;
    }
    if (this.mode === 'arah') {
      this.keluarArah();
      return true;
    }
    if (this.mode === 'tempat') {
      this.tutupTempat();
      return true;
    }
    return false;
  }

  aturTema(tema: Tema) {
    const dasar = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    for (const l of buatGaya(tema, dasar).layers)
      for (const [k, v] of Object.entries(l.paint ?? {})) this.peta.setPaintProperty(l.id, k as never, v as never);
    this.aturJenisPeta();
  }

  // ---------- Jenis peta: Jalan atau Satelit ----------
  private unduhan: AbortController | null = null;

  /**
   * Satelit: citra di bawah, jalan tipis setengah tembus pandang dan nama tempat putih di atasnya (seperti mode
   * satelit di peta pada umumnya). Jalan: gaya peta jalan biasa.
   */
  private aturJenisPeta() {
    if (!this.peta.getLayer('satelit')) return;
    const satelit = simpanan.get().jenisPeta === 'satelit';
    const dasar = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    const gaya = buatGaya(this.kerangka.tema(), dasar);
    this.peta.setLayoutProperty('satelit', 'visibility', satelit ? 'visible' : 'none');
    for (const l of gaya.layers) {
      if (l.id.includes('-tepi-')) this.peta.setPaintProperty(l.id, 'line-opacity', satelit ? 0 : 1);
      if (l.id.includes('-isi-')) this.peta.setPaintProperty(l.id, 'line-opacity', satelit ? 0.7 : 1);
      if (l.type === 'symbol' && l.id !== 'label-luas') {
        const asli = (l.paint ?? {}) as Record<string, unknown>;
        this.peta.setPaintProperty(l.id, 'text-color', (satelit ? '#ffffff' : asli['text-color']) as never);
        this.peta.setPaintProperty(
          l.id,
          'text-halo-color',
          (satelit ? 'rgba(0,0,0,0.75)' : asli['text-halo-color']) as never,
        );
      }
    }
    this.wadah.classList.toggle('mode-satelit', satelit);
  }

  private async bukaLapisan() {
    const jenis = simpanan.get().jenisPeta;
    const ukuran = await ukuranOffline().catch(() => ({ ubin: 0, byte: 0 }));
    const b = this.peta.getBounds();
    const area = ubinArea(
      Math.max(b.getSouth(), -8),
      Math.max(b.getWest(), 105.9),
      Math.min(b.getNorth(), -5.8),
      Math.min(b.getEast(), 109),
    );
    const mb = (n: number) => `${Math.max(1, Math.round(n / 1e6))} MB`;
    const unduhan = this.unduhan
      ? `<div class="kemajuan-unduh"><div class="bilah-unduh"><i data-kemajuan style="width:0%"></i></div><small data-teks-unduh>Mengunduh…</small>
          <button class="tombol-gm" data-aksi="batal-unduh">Batal</button></div>`
      : area.length > 6000
        ? '<p class="ket-lapisan">Area yang terlihat terlalu luas. Perbesar peta ke daerah yang ingin disimpan, lalu buka panel ini lagi.</p>'
        : `<button class="tombol-gm utama" data-aksi="unduh-satelit">${ik('unduh', 18)} Unduh area yang terlihat (±${mb(area.length * RATA_UKURAN_UBIN)})</button>`;
    this.el.lapisan!.innerHTML = `<header><h2>Jenis peta</h2><button class="tombol-bulat kecil" data-aksi="tutup-lapisan" aria-label="Tutup">${ik('tutup', 20)}</button></header>
      <div class="pilihan-peta">
        <button class="kartu-jenis" data-aksi="jenis-peta" data-jenis="jalan" aria-pressed="${jenis === 'jalan'}"><span class="contoh contoh-jalan"></span>Jalan</button>
        <button class="kartu-jenis" data-aksi="jenis-peta" data-jenis="satelit" aria-pressed="${jenis === 'satelit'}"><span class="contoh contoh-satelit"></span>Satelit</button>
      </div>
      <h3>Peta offline</h3>
      <p class="ket-lapisan">${ik('centang', 16)} <span><b>Peta jalan</b> seluruh Jawa Barat sudah ada di ponsel dan bisa dipakai tanpa internet.</span></p>
      <p class="ket-lapisan">${ik('lapisan', 16)} <span><b>Satelit</b>: ${ukuran.ubin ? `${ukuran.ubin.toLocaleString('id-ID')} ubin (${mb(ukuran.byte)}) tersimpan di ponsel.` : 'belum ada yang tersimpan.'} Bagian yang pernah dilihat tersimpan otomatis.</span></p>
      ${unduhan}
      ${ukuran.ubin && !this.unduhan ? '<button class="tombol-teks" data-aksi="hapus-satelit">Hapus data satelit offline</button>' : ''}
      <p class="sumber-lapisan">Citra Sentinel-2 cloudless 2016 (EOX, CC BY 4.0), ketajaman ±10 m: sawah, sungai, dan kota terlihat, rumah satu per satu tidak.</p>`;
    this.el.lapisan!.hidden = false;
    this.wadah.querySelector<HTMLElement>('.tirai-lapisan')!.hidden = false;
  }

  private tutupLapisan() {
    this.el.lapisan!.hidden = true;
    this.wadah.querySelector<HTMLElement>('.tirai-lapisan')!.hidden = true;
  }

  private async unduhSatelit() {
    if (this.unduhan) return;
    const b = this.peta.getBounds();
    const area = ubinArea(
      Math.max(b.getSouth(), -8),
      Math.max(b.getWest(), 105.9),
      Math.min(b.getNorth(), -5.8),
      Math.min(b.getEast(), 109),
    );
    this.unduhan = new AbortController();
    await this.bukaLapisan();
    const hasil = await unduhArea(
      area,
      (selesai, total) => {
        const bar = this.el.lapisan!.querySelector<HTMLElement>('[data-kemajuan]');
        if (bar) bar.style.width = `${(selesai / total) * 100}%`;
        const t = this.el.lapisan!.querySelector('[data-teks-unduh]');
        if (t)
          t.textContent = `Mengunduh ${selesai.toLocaleString('id-ID')} dari ${total.toLocaleString('id-ID')} ubin…`;
      },
      this.unduhan.signal,
    );
    const batal = this.unduhan.signal.aborted;
    this.unduhan = null;
    this.kerangka.pesan(
      batal
        ? 'Unduhan dibatalkan'
        : hasil.gagal
          ? `Selesai, ${hasil.gagal} ubin gagal (coba lagi saat sinyal bagus)`
          : 'Area satelit siap dipakai offline',
    );
    if (!this.el.lapisan!.hidden) void this.bukaLapisan();
  }

  // ---------- Data jalan rinci ----------
  private perbaruiRinci() {
    if (!this.siap) return;
    const z = this.peta.getZoom();
    const tampilUtama = (ya: boolean) => {
      for (const l of this.peta.getStyle().layers)
        if (l.id.startsWith('utama-')) this.peta.setLayoutProperty(l.id, 'visibility', ya ? 'visible' : 'none');
    };
    if (z < ZOOM_RINCI) {
      tampilUtama(true);
      return;
    }
    // Saat kamera miring, bagian atas layar menjangkau sampai cakrawala: pakai bagian bawah layar saja.
    const { clientWidth: lebar, clientHeight: tinggi } = this.peta.getContainer();
    const atas = this.peta.getPitch() > 20 ? tinggi * 0.3 : 0;
    const b = new maplibregl.LngLatBounds();
    for (const xy of [
      [0, atas],
      [lebar, atas],
      [0, tinggi],
      [lebar, tinggi],
    ] as [number, number][])
      b.extend(this.peta.unproject(xy));
    const kunci = ubinDalamKotak(b.getSouth() - 0.005, b.getWest() - 0.005, b.getNorth() + 0.005, b.getEast() + 0.005);
    if (kunci.length > 16) return; // terlalu jauh untuk jalan rinci; jalan utama tetap tampil
    const id = kunci.sort().join(',');
    if (id === this.kunciRinci) return;
    this.kunciRinci = id;
    void this.pekerja.tampilan(kunci).then((fc) => {
      if (this.kunciRinci !== id) return;
      (this.peta.getSource('rinci') as GeoJSONSource).setData(fc);
      tampilUtama(false);
    });
  }

  // ---------- Peristiwa ----------
  private klik(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-aksi]');
    if (!t || !this.wadah.contains(t)) return;
    const d = t.dataset;
    switch (d['aksi']) {
      case 'buka-cari':
        return this.bukaCari('cari');
      case 'tutup-cari':
        return this.tutupCari();
      case 'pilih-hasil':
        return this.pilihHasil(Number(d['i']));
      case 'tutup-tempat':
        return this.tutupTempat();
      case 'rute':
        return this.bukaArah(false);
      case 'mulai':
        return this.bukaArah(true);
      case 'simpan-tempat':
        return this.formSimpan();
      case 'batal-simpan':
        return this.render();
      case 'bagikan':
        return void this.bagikan();
      case 'keluar-arah':
        return this.keluarArah();
      case 'isi-dari':
        return this.bukaCari('dari');
      case 'isi-ke':
        return this.bukaCari('ke');
      case 'tukar':
        return this.tukar();
      case 'moda':
        if (this.arah) {
          this.arah.moda = d['moda'] as Moda;
          void this.hitungRute();
        }
        return;
      case 'mulai-nav':
        return void this.mulaiNavigasi(false);
      case 'simulasi':
        return void this.mulaiNavigasi(true);
      case 'langkah':
        this.tampilLangkah = !this.tampilLangkah;
        return this.render();
      case 'ke-langkah': {
        const p = this.arah?.hasil?.petunjuk[Number(d['i'])];
        if (p) this.peta.flyTo({ center: ll(p.posisi), zoom: 18, duration: 900, padding: this.ruang() });
        return;
      }
      case 'henti-nav':
        return this.hentikanNavigasi();
      case 'suara-nav':
        simpanan.ubah((k) => ({ suaraNav: !k.suaraNav }));
        if (!simpanan.get().suaraNav) suara.diam();
        return this.renderNav();
      case 'pusatkan':
        if (this.nav) {
          this.nav.ikuti = true;
          this.aturPusatkan();
          const p = this.nav.simulasi ? null : lokasi.posisi;
          if (p) this.ikutiKamera(p.p, this.nav.arah, 600);
        }
        return;
      case 'kompas':
        return this.ketukKompas();
      case 'buka-lapisan':
        return void this.bukaLapisan();
      case 'tutup-lapisan':
        return this.tutupLapisan();
      case 'jenis-peta':
        simpanan.ubah({ jenisPeta: d['jenis'] as 'jalan' | 'satelit' });
        this.aturJenisPeta();
        return void this.bukaLapisan();
      case 'unduh-satelit':
        return void this.unduhSatelit();
      case 'batal-unduh':
        this.unduhan?.abort();
        return;
      case 'hapus-satelit':
        return void hapusOffline().then(() => {
          this.kerangka.pesan('Data satelit offline dihapus');
          void this.bukaLapisan();
        });
      case 'lokasi':
        return void this.ketukLokasi();
      case 'chip-cari':
        return void this.pilihKhusus(d['chip'] as Khusus['khusus'] | 'kelola', this.cari?.untuk ?? 'cari');
      case 'pilih-peta':
        return this.mulaiPilihPeta((d['untuk'] as UntukTitik | undefined) ?? 'dari');
      case 'batal-pilih':
        return this.batalPilihPeta();
      case 'pakai-titik-peta':
        return void this.konfirmasiPilih(this.titikBidik());
      case 'dari-rumah': {
        const r = this.titikRumah();
        if (r && this.arah) {
          this.arah.dari = r;
          void this.hitungRute();
        }
        return;
      }
      case 'ulang-rute':
        return void this.hitungRute();
      case 'atur-rumah':
        if (this.pilihan) this.aturRumah(this.pilihan);
        return;
      case 'pulang':
      case 'cepat-rumah': {
        const dari = d['aksi'] === 'pulang' ? this.pilihan : null;
        const r = this.titikRumah();
        if (r) return this.ruteKe(r, false, dari);
        this.kerangka.pesan('Atur alamat rumah dulu');
        this.bukaCari('rumah');
        this.setelahRumah = (rumah) => this.ruteKe(rumah, false, dari);
        return;
      }
      case 'ke-sekolah':
      case 'cepat-sekolah': {
        const s = simpanan.get().sekolahPilihan;
        if (!s) return this.kerangka.pesan('Pilih sekolah dulu di Profil');
        return this.ruteKe(this.titikSekolahku(s), false, d['aksi'] === 'ke-sekolah' ? this.pilihan : null);
      }
      case 'buka-kelola':
        return this.bukaKelola();
      case 'kelola-buka':
        return this.bukaTersimpan(d['id']!);
      case 'kelola-ubah':
        if (d['id'] === 'rumah') {
          this.bukaCari('rumah');
          this.setelahRumah = () => this.bukaKelola();
          return;
        }
        this.kelola = { ubah: d['id'] ?? null, hapus: null };
        this.renderKelola();
        this.el.cari!.querySelector<HTMLInputElement>('[data-form-kelola] input')?.focus();
        return;
      case 'kelola-batal':
        this.kelola = { ubah: null, hapus: null };
        return this.renderKelola();
      case 'kelola-hapus':
        return this.hapusTersimpan(d['id']!);
      case 'kelola-atur-rumah':
        this.bukaCari('rumah');
        this.setelahRumah = () => this.bukaKelola();
        return;
    }
  }

  private ketik(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.matches('[data-input-cari]')) this.isiHasilCari(el.value);
  }

  private kirim(e: Event) {
    const f = e.target as HTMLFormElement;
    if (f.matches('[data-form-kelola]')) {
      e.preventDefault();
      const id = f.dataset['id']!;
      const nama = (f.elements.namedItem('nama') as HTMLInputElement).value.trim();
      const catatan = (f.elements.namedItem('catatan') as HTMLInputElement).value.trim();
      if (!nama) return;
      simpanan.ubah((k) => ({ tempatKu: k.tempatKu.map((x) => (x.id === id ? { ...x, nama, catatan } : x)) }));
      this.kelola = { ubah: null, hapus: null };
      this.kerangka.pesan('Tempat tersimpan diperbarui');
      return this.renderKelola();
    }
    if (!f.matches('[data-form-simpan]') || !this.pilihan) return;
    e.preventDefault();
    const nama = (f.elements.namedItem('nama') as HTMLInputElement).value.trim();
    const catatan = (f.elements.namedItem('catatan') as HTMLInputElement).value.trim();
    if (!nama) return;
    const id = this.pilihan.simpananId ?? `t${Date.now().toString(36)}`;
    const baru = { id, nama, catatan, posisi: this.pilihan.posisi };
    simpanan.ubah((k) => ({ tempatKu: [...k.tempatKu.filter((x) => x.id !== id), baru] }));
    this.pilihan = { ...this.pilihan, nama, simpananId: id, jenis: 'simpanan', alamat: catatan || undefined };
    this.kerangka.pesan(`${nama} tersimpan di perangkat ini`);
    this.render();
  }

  /** Buka tempat dari daftar tersimpan (rumah, sekolahku, atau tempatKu). */
  private bukaTersimpan(id: string) {
    const s = simpanan.get().sekolahPilihan;
    const t =
      id === 'rumah'
        ? this.titikRumah()
        : id === 'sekolahku' && s
          ? this.titikSekolahku(s)
          : (this.tempatTersimpan().find((x) => x.simpananId === id) ?? null);
    if (!t) return;
    this.tutupCari();
    if (this.mode === 'arah' || this.mode === 'navigasi') {
      if (this.nav) this.hentikanNavigasi();
      this.arah = null;
      (this.peta.getSource('rute') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    }
    this.pilihTempat({ ...t });
  }

  /** Hapus butuh dua ketukan: ketukan pertama mengubah tombol menjadi "Yakin hapus?". */
  private hapusTersimpan(id: string) {
    if (this.kelola.hapus !== id) {
      this.kelola = { ubah: null, hapus: id };
      return this.renderKelola();
    }
    this.kelola = { ubah: null, hapus: null };
    if (id === 'rumah') simpanan.ubah({ rumah: null });
    else simpanan.ubah((k) => ({ tempatKu: k.tempatKu.filter((x) => x.id !== id) }));
    if (this.pilihan && (this.pilihan.simpananId === id || (id === 'rumah' && this.pilihan.peran === 'rumah')))
      this.pilihan = { ...this.pilihan, simpananId: undefined, peran: undefined };
    this.kerangka.pesan(id === 'rumah' ? 'Alamat rumah dihapus' : 'Tempat dihapus');
    this.renderKelola();
  }

  private tempatTersimpan(): Tempat[] {
    return simpanan.get().tempatKu.map((x) => ({
      nama: x.nama,
      jenis: 'simpanan' as const,
      posisi: x.posisi,
      alamat: x.catatan || undefined,
      simpananId: x.id,
    }));
  }

  /** Ketuk titik atau label tempat di peta untuk memilihnya; ketuk tempat kosong menutup kartu. */
  private ketukPeta(e: maplibregl.MapMouseEvent) {
    if (this.mode === 'pilih') {
      // Pilih di peta: titik yang diketuk digeser ke bawah penanda.
      this.peta.easeTo({ center: e.lngLat, duration: 450, padding: this.ruang() });
      return;
    }
    if (this.mode === 'navigasi' || this.mode === 'arah') return;
    const r = 12;
    const fitur = this.peta.queryRenderedFeatures(
      [
        [e.point.x - r, e.point.y - r],
        [e.point.x + r, e.point.y + r],
      ],
      {
        layers: [
          'sekolahku-titik',
          'sekolahku-label',
          'titik-tempat',
          'label-titik',
          'label-desa',
          'label-kampung',
          'label-kota',
          'label-kecamatan',
          'label-kabupaten',
          'label-perumahan',
        ],
      },
    );
    const f = fitur[0] as MapGeoJSONFeature | undefined;
    if (f && f.geometry.type === 'Point') {
      const p = f.properties as Record<string, string | number | undefined>;
      const [lon, lat] = f.geometry.coordinates as [number, number];
      this.pilihTempat({
        nama: String(p['namaAsli'] ?? p['nama']),
        posisi: [lat, lon],
        jenis: p['jenis'] as JenisTempat,
        sekolahId: p['sekolahId'] as string | undefined,
        simpananId: p['simpananId'] as string | undefined,
        alamat: p['alamat'] as string | undefined,
        desa: p['desa'] as string | undefined,
        sumber: p['sumber'] as number | undefined,
        ...(p['sekolahku'] ? { peran: 'sekolahku' as const } : {}),
      });
      return;
    }
    if (this.mode === 'tempat') this.tutupTempat();
  }

  /** Tekan lama di peta untuk menjatuhkan pin (seperti Google Maps). */
  private pasangTekanLama() {
    let timer = 0;
    let awal: { x: number; y: number } | null = null;
    const batal = () => {
      clearTimeout(timer);
      awal = null;
    };
    const kanvas = this.peta.getCanvasContainer();
    kanvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || this.mode === 'navigasi') return batal();
      const t = e.touches[0]!;
      const kotak = kanvas.getBoundingClientRect();
      awal = { x: t.clientX - kotak.left, y: t.clientY - kotak.top };
      timer = window.setTimeout(() => {
        if (awal) this.jatuhkanPin(this.peta.unproject([awal.x, awal.y]));
        batal();
      }, 550);
    });
    kanvas.addEventListener('touchmove', (e) => {
      const t = e.touches[0];
      if (!awal || !t) return;
      const kotak = kanvas.getBoundingClientRect();
      if (Math.hypot(t.clientX - kotak.left - awal.x, t.clientY - kotak.top - awal.y) > 10) batal();
    });
    kanvas.addEventListener('touchend', batal);
    this.peta.on('contextmenu', (e) => {
      if (this.mode !== 'navigasi') this.jatuhkanPin(e.lngLat);
    });
  }

  private jatuhkanPin(lngLat: maplibregl.LngLat) {
    // Pilih di peta: tekan lama langsung memilih titiknya. Saat petunjuk arah, tekan lama tidak mengganti layar.
    if (this.mode === 'pilih') return void this.konfirmasiPilih(lngLat);
    if (this.mode === 'arah') return;
    const posisi: LatLon = [lngLat.lat, lngLat.lng];
    const a = this.data?.alamat(posisi);
    this.pilihTempat({ nama: a?.utama ?? 'Titik dipilih', posisi, jenis: 'pin' });
  }

  // ---------- Memilih tempat ----------
  private ruang(): maplibregl.PaddingOptions {
    const tinggiLembar = this.el.lembar!.hidden ? 0 : this.el.lembar!.offsetHeight;
    if (this.mode === 'pilih') return { top: 0, bottom: tinggiLembar, left: 0, right: 0 };
    const atas = this.mode === 'arah' ? this.el['panel-arah']!.offsetHeight + 16 : 90;
    return { top: atas, bottom: tinggiLembar + 24, left: 32, right: 32 };
  }

  /** Pilih tempat: kartu muncul, kamera terbang mendekat, dan hanya tempat ini yang disorot. */
  private pilihTempat(t: Titik) {
    this.cari = null;
    this.el.cari!.hidden = true;
    this.mode = 'tempat';
    this.pilihan = t;
    this.tampilLangkah = false;
    this.render();
    this.sorot(t);
    if (t.sekolahId) simpanan.ubah({ sekolahKu: t.sekolahId });
    if (!t.alamat && t.jenis !== 'jalan')
      void this.pekerja.namaJalan(t.posisi).then((jalan) => {
        if (this.pilihan !== t) return;
        const a = this.data?.alamat(t.posisi, jalan);
        const el = this.el.lembar!.querySelector('[data-alamat]');
        if (el && a) el.textContent = a.lengkap;
      });
  }

  private sorot(t: Titik) {
    const sumber = this.peta.getSource('sorot') as GeoJSONSource;
    this.pin?.remove();
    this.pin = null;
    sumber.setData({ type: 'FeatureCollection', features: [] });
    const poligon = this.data?.poligon(t as Tempat);
    const jalan = { padding: this.ruang(), duration: 1400, essential: true };
    if (poligon) {
      sumber.setData({
        type: 'Feature',
        properties: { jenis: 'area' },
        geometry: { type: 'Polygon', coordinates: poligon },
      });
      const b = new maplibregl.LngLatBounds();
      for (const r of poligon) for (const p of r) b.extend(p);
      const maks = t.jenis === 'desa' ? 15 : t.jenis === 'kecamatan' ? 13.5 : 12;
      this.peta.fitBounds(b, { ...jalan, maxZoom: maks, bearing: this.peta.getBearing(), pitch: 0 });
      return;
    }
    if (t.jenis === 'jalan') {
      void this.pekerja.jalanBernama(t.nama, t.posisi).then((garis) => {
        if (this.pilihan !== t || !garis.length) return this.terbangKeTitik(t);
        sumber.setData({
          type: 'Feature',
          properties: { jenis: 'jalan' },
          geometry: { type: 'MultiLineString', coordinates: garis },
        });
        const b = new maplibregl.LngLatBounds();
        for (const g of garis) for (const p of g) b.extend(p);
        this.peta.fitBounds(b, { ...jalan, maxZoom: 17 });
      });
      return;
    }
    this.terbangKeTitik(t);
  }

  private terbangKeTitik(t: Titik) {
    const el = document.createElement('div');
    el.className = 'pin-merah';
    el.innerHTML = `<svg viewBox="0 0 40 52" aria-hidden="true"><path d="M20 51C20 51 4 31 4 19a16 16 0 0 1 32 0c0 12-16 32-16 32z" fill="#ea4335" stroke="#b31412" stroke-width="1.5"/><circle cx="20" cy="19" r="6.5" fill="#b31412"/></svg>`;
    this.pin = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(ll(t.posisi)).addTo(this.peta);
    // Terbang dengan lengkung halus: menjauh sedikit lalu mendekat, seperti peta pada umumnya.
    const zoom = Math.max(this.peta.getZoom(), t.jenis === 'pin' ? this.peta.getZoom() : 16.5);
    this.peta.flyTo({ center: ll(t.posisi), zoom, speed: 1.2, curve: 1.42, padding: this.ruang(), essential: true });
  }

  private tutupTempat() {
    this.mode = 'jelajah';
    this.pilihan = null;
    this.pin?.remove();
    this.pin = null;
    (this.peta.getSource('sorot') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    this.render();
  }

  private async bagikan() {
    const t = this.pilihan;
    if (!t) return;
    const url = `https://www.openstreetmap.org/?mlat=${t.posisi[0].toFixed(5)}&mlon=${t.posisi[1].toFixed(5)}#map=18/${t.posisi[0].toFixed(5)}/${t.posisi[1].toFixed(5)}`;
    try {
      if (navigator.share) await navigator.share({ title: t.nama, text: t.nama, url });
      else {
        await navigator.clipboard.writeText(`${t.nama} ${url}`);
        this.kerangka.pesan('Tautan lokasi disalin');
      }
    } catch {
      /* dibatalkan */
    }
  }

  private formSimpan() {
    const t = this.pilihan;
    if (!t || this.el.lembar!.querySelector('[data-form-simpan]')) return;
    this.el.lembar!.querySelector('[data-isi-tempat]')!.insertAdjacentHTML(
      'beforeend',
      `<form class="form-simpan" data-form-simpan>
        <label class="isian"><span>Nama tempat</span><input name="nama" required maxlength="60" value="${esc(t.jenis === 'pin' ? '' : t.nama)}" placeholder="Contoh: Rumah" /></label>
        <label class="isian"><span>Detail alamat (blok, nomor, RT/RW)</span><input name="catatan" maxlength="120" value="${esc(t.simpananId ? (t.alamat ?? '') : '')}" placeholder="Contoh: Perum Griya Blok C No. 5" /></label>
        <div class="baris-tombol"><button type="button" class="tombol" data-aksi="batal-simpan">Batal</button><button type="submit" class="tombol utama">Simpan</button></div>
      </form>`,
    );
    this.el.lembar!.querySelector<HTMLInputElement>('[data-form-simpan] input')?.focus();
  }

  // ---------- Pencarian ----------
  private hasilCari: (Tempat | Khusus)[] = [];

  private bukaCari(untuk: Untuk) {
    if (untuk === 'kelola') return this.bukaKelola();
    this.cari = { untuk };
    const judul =
      untuk === 'dari'
        ? 'Pilih titik berangkat'
        : untuk === 'ke'
          ? 'Pilih tujuan'
          : untuk === 'rumah'
            ? 'Cari alamat rumah'
            : 'Cari sekolah, toko, jalan';
    this.el.cari!.hidden = false;
    this.el.cari!.innerHTML = `<div class="bilah-cari">
        <button class="tombol-kembali" data-aksi="tutup-cari" aria-label="Kembali">${ik('mundur')}</button>
        <input data-input-cari type="search" enterkeyhint="search" autocomplete="off" placeholder="${judul}" aria-label="${judul}" />
      </div>
      <div class="isi-cari">
        <div class="chip-cari" data-chip-cari></div>
        <ul class="daftar-hasil" data-hasil role="listbox"></ul>
      </div>`;
    this.isiHasilCari('');
    // Fokus langsung (bukan di bingkai berikutnya): iPhone hanya membuka keyboard bila fokus terjadi dalam ketukan,
    // dan huruf yang diketik cepat tidak boleh hilang.
    this.el.cari!.querySelector<HTMLInputElement>('[data-input-cari]')?.focus();
  }

  private tutupCari() {
    if (this.cari?.untuk === 'rumah') this.setelahRumah = null;
    this.cari = null;
    this.kelola = { ubah: null, hapus: null };
    this.el.cari!.hidden = true;
  }

  private isiHasilCari(kueri: string) {
    if (!this.cari || this.cari.untuk === 'kelola') return;
    const untuk = this.cari.untuk;
    const q = kueri.trim();
    const k = simpanan.get();
    const dekat = lokasi.posisi?.p ?? ([this.peta.getCenter().lat, this.peta.getCenter().lng] as LatLon);
    const tersimpan = this.tempatTersimpan();
    let daftar: Tempat[] = [];
    if (!q) {
      daftar = [
        ...tersimpan,
        ...k.riwayatCari.map((r) => ({ nama: r.nama, jenis: r.jenis as JenisTempat, posisi: r.posisi, desa: r.desa })),
      ];
    } else if (this.data) {
      daftar = this.data.cari(q, 10, dekat);
      const cocokMilik = tersimpan.filter((t) => `${t.nama} ${t.alamat ?? ''}`.toLowerCase().includes(q.toLowerCase()));
      daftar = [...cocokMilik, ...daftar].slice(0, 10);
    }
    // Baris khusus di atas hasil: Lokasi saya dan Pilih di peta untuk kolom Dari/Ke dan alamat rumah.
    const khusus: Khusus[] = [];
    if (!q && untuk !== 'cari') khusus.push({ khusus: 'lokasi' }, { khusus: 'peta' });
    const kecil = q.toLowerCase();
    if (q && k.rumah && untuk !== 'rumah' && 'rumah'.startsWith(kecil)) khusus.push({ khusus: 'rumah' });
    if (q && k.sekolahPilihan && untuk !== 'rumah' && 'sekolahku'.startsWith(kecil))
      khusus.push({ khusus: 'sekolahku' });
    this.hasilCari = [...khusus, ...daftar];

    // Chip cepat seperti peta pada umumnya: Rumah, Sekolahku, dan daftar tempat tersimpan.
    const chip = this.el.cari!.querySelector<HTMLElement>('[data-chip-cari]');
    if (chip) {
      chip.hidden = !!q || untuk === 'rumah';
      chip.innerHTML = `<button class="chip-aksi" data-aksi="chip-cari" data-chip="rumah">${ik('beranda', 16)} Rumah</button>
        <button class="chip-aksi" data-aksi="chip-cari" data-chip="sekolahku">${ik('sekolah', 16)} Sekolahku</button>
        <button class="chip-aksi" data-aksi="chip-cari" data-chip="kelola">${ik('tandai', 16)} Tersimpan${k.tempatKu.length ? ` (${k.tempatKu.length})` : ''}</button>`;
    }
    const barisKhusus = (i: number, x: Khusus) => {
      const [ikon, judul, ket] =
        x.khusus === 'lokasi'
          ? (['lokasi', 'Lokasi saya', 'Pakai posisi ponsel ini'] as const)
          : x.khusus === 'peta'
            ? (['peta', 'Pilih di peta', 'Geser peta ke titik yang kamu mau'] as const)
            : x.khusus === 'rumah'
              ? (['beranda', 'Rumah', k.rumah?.nama ?? ''] as const)
              : (['sekolah', 'Sekolahku', k.sekolahPilihan?.nama ?? ''] as const);
      return `<li><button class="baris-hasil" data-aksi="pilih-hasil" data-i="${i}"><span class="ikon-hasil biru">${ik(ikon, 18)}</span><span class="teks"><strong>${judul}</strong><small>${esc(ket)}</small></span></button></li>`;
    };
    const baris = this.hasilCari.map((t, i) => {
      if ('khusus' in t) return barisKhusus(i, t);
      const jauh = lokasi.posisi ? formatJarak(jarak(lokasi.posisi.p, t.posisi)) : '';
      return `<li><button class="baris-hasil" data-aksi="pilih-hasil" data-i="${i}">
        <span class="ikon-hasil">${ik(IKON_JENIS[t.jenis] ?? 'peta', 18)}</span>
        <span class="teks"><strong>${esc(t.nama)}</strong><small>${esc(t.jenis === 'simpanan' ? (t.alamat ?? 'Tempat tersimpan') : NAMA_JENIS[t.jenis])}${t.desa ? `, ${esc(t.desa)}` : ''}</small></span>
        ${jauh ? `<span class="jarak-hasil">${jauh}</span>` : ''}</button></li>`;
    });
    if (q && !this.data) {
      this.el.cari!.querySelector('[data-hasil]')!.innerHTML = '<li class="kosong">Memuat data tempat…</li>';
      return;
    }
    this.el.cari!.querySelector('[data-hasil]')!.innerHTML =
      baris.join('') ||
      (q
        ? `<li class="kosong">Tidak ada tempat bernama "${esc(q)}".</li>`
        : `<li class="kosong">Ketik nama sekolah, toko, jalan, atau desa.</li>`);
  }

  private pilihHasil(i: number) {
    const t = this.hasilCari[i];
    const untuk = this.cari?.untuk ?? 'cari';
    if (!t) return;
    if ('khusus' in t) return void this.pilihKhusus(t.khusus, untuk);
    if (t.jenis !== 'simpanan')
      simpanan.ubah((k) => ({
        riwayatCari: [
          { nama: t.nama, jenis: t.jenis, posisi: t.posisi, desa: t.desa },
          ...k.riwayatCari.filter((r) => r.nama !== t.nama),
        ].slice(0, 8),
      }));
    this.pakaiTitik(untuk, { ...t });
  }

  /** Titik dari pencarian dipakai sesuai tujuan pencariannya. */
  private pakaiTitik(untuk: Untuk, t: Titik) {
    const lanjutRumah = untuk === 'rumah' ? this.setelahRumah : null;
    this.tutupCari();
    if (untuk === 'rumah') {
      this.setelahRumah = lanjutRumah;
      return this.aturRumah(t);
    }
    if (untuk === 'dari' || untuk === 'ke') {
      if (!this.arah) return;
      this.arah[untuk] = t;
      return void this.hitungRute();
    }
    if (this.mode === 'arah' || this.mode === 'navigasi') {
      if (this.nav) this.hentikanNavigasi();
      this.arah = null;
      (this.peta.getSource('rute') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    }
    this.pilihTempat(t);
  }

  private async pilihKhusus(k: Khusus['khusus'] | 'kelola', untuk: Untuk) {
    switch (k) {
      case 'kelola':
        return this.bukaKelola();
      case 'peta':
        return this.mulaiPilihPeta(untuk === 'ke' || untuk === 'rumah' ? untuk : 'dari');
      case 'rumah': {
        const r = this.titikRumah();
        if (r) return this.pakaiTitik(untuk, r);
        // Belum ada alamat rumah: atur dulu, lalu lanjutkan ke tujuan semula.
        this.kerangka.pesan('Atur alamat rumah dulu');
        const asal = untuk;
        this.bukaCari('rumah');
        this.setelahRumah = (rumah) => (asal === 'cari' ? this.pilihTempat(rumah) : this.pakaiTitik(asal, rumah));
        return;
      }
      case 'sekolahku': {
        const s = simpanan.get().sekolahPilihan;
        if (!s) return this.kerangka.pesan('Pilih sekolah dulu di Profil');
        return this.pakaiTitik(untuk, this.titikSekolahku(s));
      }
      case 'lokasi': {
        if (untuk === 'dari') {
          this.tutupCari();
          if (this.arah) {
            this.arah.dari = null;
            void this.hitungRute();
          }
          return;
        }
        this.kerangka.pesan('Mencari lokasimu…');
        const p = await lokasi.tungguPosisi(8000);
        if (!p) return this.kerangka.pesan('Lokasimu belum diketahui. Nyalakan lokasi atau pilih di peta.');
        return this.pakaiTitik(untuk, { nama: 'Lokasi saya', posisi: p.p, jenis: 'pin' });
      }
    }
  }

  // ---------- Tempat tersimpan ----------
  private bukaKelola() {
    this.cari = { untuk: 'kelola' };
    this.kelola = { ubah: null, hapus: null };
    this.el.cari!.hidden = false;
    this.el.cari!.innerHTML = `<div class="bilah-cari">
        <button class="tombol-kembali" data-aksi="tutup-cari" aria-label="Kembali">${ik('mundur')}</button>
        <h2 class="judul-kelola">Tempat tersimpan</h2>
      </div>
      <div class="isi-cari"><ul class="daftar-hasil daftar-kelola" data-kelola></ul></div>`;
    this.renderKelola();
  }

  private renderKelola() {
    const ul = this.el.cari!.querySelector('[data-kelola]');
    if (!ul || this.cari?.untuk !== 'kelola') return;
    const k = simpanan.get();
    const { ubah, hapus } = this.kelola;
    const tombolHapus = (id: string) =>
      `<button class="tombol-teks ${hapus === id ? 'bahaya' : ''}" data-aksi="kelola-hapus" data-id="${esc(id)}">${hapus === id ? 'Yakin hapus?' : 'Hapus'}</button>`;
    const baris = (id: string, ikon: NamaIkon, judul: string, ket: string, aksi: string) =>
      `<li class="baris-kelola"><button class="baris-hasil" data-aksi="kelola-buka" data-id="${esc(id)}"><span class="ikon-hasil biru">${ik(ikon, 18)}</span><span class="teks"><strong>${esc(judul)}</strong><small>${esc(ket)}</small></span></button>${aksi ? `<div class="aksi-kelola">${aksi}</div>` : ''}</li>`;
    const isi: string[] = [];
    isi.push(
      k.rumah
        ? baris(
            'rumah',
            'beranda',
            'Rumah',
            k.rumah.nama,
            `<button class="tombol-teks" data-aksi="kelola-ubah" data-id="rumah">Ubah</button>${tombolHapus('rumah')}`,
          )
        : `<li><button class="baris-hasil" data-aksi="kelola-atur-rumah"><span class="ikon-hasil biru">${ik('beranda', 18)}</span><span class="teks"><strong>Atur alamat rumah</strong><small>Untuk tombol Pulang ke rumah</small></span></button></li>`,
    );
    if (k.sekolahPilihan)
      isi.push(baris('sekolahku', 'sekolah', 'Sekolahku', `${k.sekolahPilihan.nama} · ganti di Profil`, ''));
    for (const t of k.tempatKu) {
      if (ubah === t.id) {
        isi.push(`<li class="baris-kelola"><form class="form-simpan" data-form-kelola data-id="${esc(t.id)}">
          <label class="isian"><span>Nama tempat</span><input name="nama" required maxlength="60" value="${esc(t.nama)}" /></label>
          <label class="isian"><span>Catatan (blok, nomor, RT/RW)</span><input name="catatan" maxlength="120" value="${esc(t.catatan)}" /></label>
          <div class="baris-tombol"><button type="button" class="tombol" data-aksi="kelola-batal">Batal</button><button type="submit" class="tombol utama">Simpan</button></div>
        </form></li>`);
        continue;
      }
      isi.push(
        baris(
          t.id,
          'tandai',
          t.nama,
          t.catatan || 'Tempat tersimpan',
          `<button class="tombol-teks" data-aksi="kelola-ubah" data-id="${esc(t.id)}">Ubah</button>${tombolHapus(t.id)}`,
        ),
      );
    }
    if (!k.tempatKu.length)
      isi.push('<li class="kosong">Belum ada tempat tersimpan. Pilih tempat di peta, lalu ketuk Simpan.</li>');
    ul.innerHTML = isi.join('');
  }

  // ---------- Pilih di peta ----------
  private mulaiPilihPeta(untuk: UntukTitik) {
    const lanjutRumah = untuk === 'rumah' ? this.setelahRumah : null;
    this.tutupCari();
    this.setelahRumah = lanjutRumah;
    this.pilihPeta = { untuk, sebelum: this.mode === 'pilih' ? 'jelajah' : this.mode };
    this.mode = 'pilih';
    this.render();
    requestAnimationFrame(() => this.perbaruiBidik());
  }

  private batalPilihPeta() {
    if (!this.pilihPeta) return;
    this.mode = this.pilihPeta.sebelum;
    if (this.pilihPeta.untuk === 'rumah') this.setelahRumah = null;
    this.pilihPeta = null;
    this.render();
  }

  /** Titik geografis di bawah penanda (tengah area peta di atas lembar bawah). */
  private titikBidik(): maplibregl.LngLat {
    const { clientWidth: lebar, clientHeight: tinggi } = this.peta.getContainer();
    const lembar = this.el.lembar!.hidden ? 0 : this.el.lembar!.offsetHeight;
    return this.peta.unproject([lebar / 2, (tinggi - lembar) / 2]);
  }

  private perbaruiBidik() {
    if (this.mode !== 'pilih') return;
    const c = this.titikBidik();
    const posisi: LatLon = [c.lat, c.lng];
    const el = this.el.lembar!.querySelector('[data-alamat-pilih]');
    if (el) el.textContent = this.data?.alamat(posisi).lengkap || 'Titik di peta';
    void this.pekerja.namaJalan(posisi).then((jalan) => {
      const kini = this.titikBidik();
      if (this.mode !== 'pilih' || kini.lat !== c.lat || kini.lng !== c.lng) return;
      const a = this.data?.alamat(posisi, jalan);
      const e2 = this.el.lembar!.querySelector('[data-alamat-pilih]');
      if (e2 && a) e2.textContent = jalan ? `${a.utama} · ${a.lengkap}` : a.lengkap || 'Titik di peta';
    });
  }

  private async konfirmasiPilih(lngLat: maplibregl.LngLat) {
    const pp = this.pilihPeta;
    if (!pp) return;
    const posisi: LatLon = [lngLat.lat, lngLat.lng];
    const jalan = await this.pekerja.namaJalan(posisi).catch(() => undefined);
    if (this.pilihPeta !== pp) return;
    const a = this.data?.alamat(posisi, jalan);
    const nama = a && a.utama !== 'Titik tanpa nama jalan' ? a.utama : 'Titik dipilih';
    this.pilihPeta = null;
    this.mode = pp.sebelum;
    this.render();
    const t: Titik = { nama, posisi, jenis: 'pin' };
    if (pp.untuk === 'rumah') return this.aturRumah(t);
    if (this.arah) {
      this.arah[pp.untuk] = t;
      void this.hitungRute();
    }
  }

  // ---------- Rute ----------
  /** Rute = petunjuk arah dulu. Mulai = langsung navigasi dari lokasi kamu (bila lokasi belum ada: pratinjau). */
  private bukaArah(langsungMulai: boolean, dari: Titik | null = null) {
    const ke = this.pilihan;
    if (!ke) return;
    this.mode = 'arah';
    this.arah = { dari, ke, moda: this.arah?.moda ?? 'pejalan', hasil: null, menghitung: true, masalah: null };
    this.render();
    void (async () => {
      const a = this.arah;
      await this.hitungRute();
      if (!langsungMulai || this.arah !== a || !a) return;
      if (!a.dari && lokasi.posisi && a.hasil) void this.mulaiNavigasi(false);
      else if (!a.masalah)
        this.kerangka.pesan('Lokasi kamu belum diketahui. Pilih titik berangkat untuk melihat rutenya.');
    })();
  }

  private keluarArah() {
    if (this.arah) this.pilihan = this.arah.ke;
    this.arah = null;
    (this.peta.getSource('rute') as GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    if (this.pilihan) {
      this.mode = 'tempat';
      this.render();
      this.sorot(this.pilihan);
    } else this.tutupTempat();
  }

  private tukar() {
    if (!this.arah) return;
    const dari = this.arah.dari ?? (lokasi.posisi ? { nama: 'Lokasi saya', posisi: lokasi.posisi.p } : null);
    if (!dari) return this.kerangka.pesan('Pilih titik berangkat dulu');
    this.arah = { ...this.arah, dari: this.arah.ke, ke: dari };
    void this.hitungRute();
  }

  /**
   * Hitung rute. Titik berangkat: pilihan pengguna, atau lokasi GPS (ditunggu sebentar bila belum ada). Bila tidak
   * bisa (lokasi tidak diketahui, di luar Jawa Barat, rute tidak ada) panel menjelaskan sebabnya dan menawarkan
   * pilihan titik berangkat lain.
   */
  private async hitungRute() {
    const a = this.arah;
    if (!a) return;
    const nomor = ++this.nomorRute;
    const basi = () => nomor !== this.nomorRute || this.arah !== a;
    a.hasil = null;
    a.masalah = null;
    a.menghitung = true;
    a.lain = undefined;
    this.render();
    this.gambarRute(null);
    let dari = a.dari?.posisi ?? lokasi.posisi?.p ?? null;
    if (!dari) {
      const p = await lokasi.tungguPosisi(8000);
      if (basi()) return;
      dari = a.dari?.posisi ?? p?.p ?? null;
    }
    const gagal = (m: Masalah, pesan?: string) => {
      a.menghitung = false;
      a.masalah = m;
      this.render();
      if (pesan) this.kerangka.pesan(pesan);
    };
    if (!dari) return gagal(lokasi.izin === 'ditolak' ? 'lokasi-ditolak' : 'lokasi-kosong');
    a.asal = dari;
    const [jabar1, jabar2] = await Promise.all([diJawaBarat(dari), diJawaBarat(a.ke.posisi)]);
    if (basi()) return;
    if (jabar1 === false)
      return a.dari
        ? gagal('dari-luar', 'Rute hanya tersedia di Provinsi Jawa Barat')
        : gagal('lokasi-luar', 'Kamu di luar Jawa Barat. Pilih titik berangkat di Jawa Barat.');
    if (jabar2 === false) return gagal('ke-luar', 'Rute hanya tersedia di Provinsi Jawa Barat');
    let hasil: HasilRute | null;
    try {
      hasil = await this.pekerja.rute(dari, a.ke.posisi, a.moda, a.ke.nama);
    } catch (e) {
      console.error(e);
      if (basi()) return;
      return gagal('galat', 'Data jalan tidak bisa dimuat. Coba lagi.');
    }
    if (basi()) return;
    if (!hasil) return gagal('tidak-ketemu');
    a.hasil = hasil;
    a.menghitung = false;
    a.lain = { [a.moda]: hasil.menit };
    this.render();
    this.gambarRute(hasil);
    const b = new maplibregl.LngLatBounds();
    for (const s of hasil.segmen) for (const p of s.c) b.extend(ll(p));
    b.extend(ll(dari));
    b.extend(ll(a.ke.posisi));
    this.peta.fitBounds(b as LngLatBoundsLike, {
      padding: this.ruang(),
      duration: 1000,
      maxZoom: 17.5,
      bearing: 0,
      pitch: 0,
    });
    // Waktu untuk moda lain, supaya pilihan jalan kaki/sepeda menampilkan menitnya.
    const lain: Moda = a.moda === 'pejalan' ? 'sepeda' : 'pejalan';
    void this.pekerja.rute(dari, a.ke.posisi, lain, a.ke.nama).then((h) => {
      if (this.arah !== a || !h || basi()) return;
      a.lain = { ...a.lain, [lain]: h.menit };
      this.render();
    });
  }

  private gambarRute(h: HasilRute | null) {
    const a = this.arah;
    const dari = a?.asal ?? a?.dari?.posisi ?? lokasi.posisi?.p;
    // Garis titik-titik dari titik yang dipilih ke jalan terdekat, seperti peta pada umumnya.
    const sambung: GeoJSON.Feature[] =
      h && a && dari
        ? [
            [dari, h.awal],
            [h.akhir, a.ke.posisi],
          ]
            .filter(([x, y]) => jarak(x!, y!) > 3)
            .map(([x, y]) => ({
              type: 'Feature',
              properties: { status: 'sambung' },
              geometry: { type: 'LineString', coordinates: [ll(x!), ll(y!)] },
            }))
        : [];
    (this.peta.getSource('rute') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: [
        ...sambung,
        ...(h?.segmen ?? []).map((s) => ({
          type: 'Feature' as const,
          properties: { status: s.status },
          geometry: { type: 'LineString' as const, coordinates: s.c.map(ll) },
        })),
      ],
    });
  }

  // ---------- Navigasi ----------
  private async mulaiNavigasi(simulasi: boolean) {
    const h = this.arah?.hasil;
    if (!h || !this.arah) return;
    if (!simulasi && !lokasi.posisi) {
      if (!(await lokasi.mulai())) return this.kerangka.pesan('Izinkan akses lokasi untuk navigasi');
    }
    await lokasi.mintaIzinKompas();
    this.mode = 'navigasi';
    this.nav = {
      rute: siapkanNavigasi(h),
      ikuti: true,
      utaraAtas: false,
      langkah: -1,
      dekat: -1,
      keluar: 0,
      simulasi,
      s: 0,
      timer: 0,
      tiba: false,
      arah: arahGerak(h.awal, h.petunjuk[1]?.posisi ?? h.akhir),
    };
    this.kerangka.aturMenu(false);
    this.elPengguna.classList.add('nav');
    void suara.jagaLayar(true);
    this.render();
    if (simulasi) {
      const kecepatan = KECEPATAN[this.arah.moda] * 4;
      let sebelum = titikPadaJarak(this.nav.rute, 0);
      this.nav.timer = window.setInterval(() => {
        const n = this.nav;
        if (!n) return;
        n.s = Math.min(n.rute.total, n.s + kecepatan * 0.1);
        const p = titikPadaJarak(n.rute, n.s);
        const depan = titikPadaJarak(n.rute, Math.min(n.rute.total, n.s + 6));
        const arah = jarak(p, depan) > 0.5 ? arahGerak(p, depan) : arahGerak(sebelum, p);
        sebelum = p;
        this.posisiNavigasi(p, arah, 100);
      }, 100);
    } else if (lokasi.posisi) this.posisiNavigasi(lokasi.posisi.p, lokasi.posisi.arah ?? this.nav.arah, 600);
  }

  private hentikanNavigasi() {
    if (!this.nav) return;
    clearInterval(this.nav.timer);
    this.nav = null;
    suara.diam();
    void suara.jagaLayar(false);
    this.elPengguna.classList.remove('nav');
    this.kerangka.aturMenu(true);
    this.mode = 'arah';
    this.render();
    if (lokasi.posisi) this.letakkanPengguna(lokasi.posisi.p, lokasi.posisi.arah, 0);
    else this.pengguna?.remove();
    this.peta.easeTo({ pitch: 0, bearing: 0, duration: 800 });
    if (this.arah?.hasil) this.gambarRute(this.arah.hasil);
  }

  /** Kamera mengikuti pengguna: arah jalan di atas, sedikit miring, pengguna di bagian bawah layar. */
  private ikutiKamera(p: LatLon, arah: number, durasi: number) {
    const n = this.nav;
    if (!n) return;
    const tinggi = this.wadah.clientHeight;
    this.peta.easeTo({
      center: ll(p),
      bearing: n.utaraAtas ? 0 : arah,
      pitch: n.utaraAtas ? 0 : 55,
      zoom: this.arah?.moda === 'sepeda' ? 17 : 17.6,
      duration: durasi,
      easing: (t) => t,
      padding: { top: tinggi * 0.42, bottom: 120, left: 0, right: 0 },
    });
  }

  private posisiNavigasi(p: LatLon, arah: number, durasi: number) {
    const n = this.nav;
    if (!n || !this.arah) return;
    n.arah = arah;
    this.letakkanPengguna(p, arah, durasi);
    if (n.ikuti) this.ikutiKamera(p, arah, durasi);
    const st = statusNavigasi(n.rute, p, this.arah.ke.posisi);
    // Garis rute yang sudah dilewati dihapus dari tampilan.
    const h = this.arah.hasil!;
    if (st.tiba && !n.tiba) {
      n.tiba = true;
      clearInterval(n.timer);
      this.ucapkan(`Kamu sudah tiba di ${this.arah.ke.nama}.`);
      this.renderNav(st);
      return;
    }
    if (st.keluarJalur && !n.simulasi) {
      n.keluar++;
      if (n.keluar === 2) {
        const ke = this.arah.ke;
        void this.pekerja.rute(p, ke.posisi, this.arah.moda, ke.nama).then((baru) => {
          if (!this.nav || !baru || this.arah?.ke !== ke) return;
          this.arah.hasil = baru;
          this.arah.dari = null;
          this.arah.asal = p;
          this.nav.rute = siapkanNavigasi(baru);
          this.nav.langkah = -1;
          this.nav.keluar = 0;
          this.gambarRute(baru);
          this.ucapkan('Rute dihitung ulang.');
        });
      }
    } else n.keluar = 0;
    const pt = h.petunjuk[st.langkah];
    if (pt && n.langkah !== st.langkah) {
      n.langkah = st.langkah;
      n.dekat = -1;
      this.ucapkan(
        pt.jenis === 'tiba'
          ? pt.teks
          : `Dalam ${formatJarak(st.jarakKeLangkah).replace(' m', ' meter').replace(' km', ' kilometer')}, ${pt.teks}`,
      );
    } else if (pt && st.jarakKeLangkah < 30 && n.dekat !== st.langkah && pt.jenis !== 'tiba') {
      n.dekat = st.langkah;
      this.ucapkan(pt.teks);
    }
    this.renderNav(st);
  }

  private ucapkan(teks: string) {
    if (simpanan.get().suaraNav) void suara.ucapkan(teks);
  }

  // ---------- Posisi pengguna ----------
  private posisiBaru(p: Posisi) {
    if (this.nav && !this.nav.simulasi) {
      this.posisiNavigasi(p.p, p.arah ?? this.nav.arah, 1000);
      return;
    }
    if (this.nav) return;
    // Petunjuk arah yang menunggu lokasi: hitung sekarang setelah GPS memberi posisi pertama.
    const a = this.arah;
    if (this.mode === 'arah' && a && !a.dari && (a.masalah === 'lokasi-kosong' || a.masalah === 'lokasi-ditolak'))
      void this.hitungRute();
    this.letakkanPengguna(p.p, p.arah, 900);
    if (this.ikutiLokasi !== 'tidak') this.peta.easeTo({ center: ll(p.p), duration: 900 });
  }

  /** Letakkan penanda pengguna dengan gerak halus dari posisi sebelumnya. */
  private letakkanPengguna(p: LatLon, arah: number | null, durasi: number) {
    if (!this.pengguna) {
      this.pengguna = new maplibregl.Marker({
        element: this.elPengguna,
        rotationAlignment: 'map',
        pitchAlignment: 'map',
      })
        .setLngLat(ll(p))
        .addTo(this.peta);
    }
    if (arah !== null) this.aturArahPengguna(arah);
    this.elPengguna.classList.toggle('ada-arah', arah !== null);
    cancelAnimationFrame(this.animasi);
    const dari = this.pengguna.getLngLat();
    const mulai = performance.now();
    const langkah = (t: number) => {
      const f = durasi ? Math.min(1, (t - mulai) / durasi) : 1;
      this.pengguna!.setLngLat([dari.lng + (p[1] - dari.lng) * f, dari.lat + (p[0] - dari.lat) * f]);
      if (f < 1) this.animasi = requestAnimationFrame(langkah);
    };
    this.animasi = requestAnimationFrame(langkah);
    this.aturAkurasi();
  }

  private aturArahPengguna(arah: number) {
    if (!this.pengguna) return;
    // Putar ke arah terdekat supaya tidak berputar penuh saat melewati 0°/360°.
    const kini = this.pengguna.getRotation();
    this.pengguna.setRotation(kini + selisihSudut(kini, arah));
  }

  private aturAkurasi() {
    const p = lokasi.posisi;
    const el = this.elPengguna.querySelector<HTMLElement>('.akurasi');
    if (!p || !el) return;
    const mPerPx = (156543.03392 * Math.cos((p.p[0] * Math.PI) / 180)) / 2 ** this.peta.getZoom();
    const d = Math.min(400, (2 * p.akurasi) / mPerPx);
    el.style.width = el.style.height = `${d}px`;
  }

  private async ketukLokasi() {
    await lokasi.mintaIzinKompas();
    if (!lokasi.posisi) {
      const ok = await lokasi.mulai();
      if (!ok) return this.kerangka.pesan('Izinkan akses lokasi di pengaturan ponsel');
      this.kerangka.pesan('Mencari lokasimu…');
      this.ikutiLokasi = 'pusat';
      return;
    }
    // Ketuk pertama: pusatkan. Ketuk lagi: peta ikut berputar dengan arah ponsel. Ketuk sekali lagi: kembali biasa.
    if (this.ikutiLokasi === 'pusat') {
      this.ikutiLokasi = 'kompas';
      this.kerangka.pesan('Peta mengikuti arah ponselmu');
      if (lokasi.posisi.arah !== null) this.peta.easeTo({ bearing: lokasi.posisi.arah, pitch: 45, duration: 600 });
    } else if (this.ikutiLokasi === 'kompas') {
      this.ikutiLokasi = 'pusat';
      this.peta.easeTo({ bearing: 0, pitch: 0, duration: 600 });
    } else {
      this.ikutiLokasi = 'pusat';
      this.peta.flyTo({
        center: ll(lokasi.posisi.p),
        zoom: Math.max(this.peta.getZoom(), 16.5),
        duration: 900,
        padding: this.ruang(),
      });
    }
    this.el.alat!.querySelector('[data-aksi="lokasi"]')!.classList.add('aktif');
  }

  private ketukKompas() {
    if (this.nav) {
      this.nav.utaraAtas = !this.nav.utaraAtas;
      this.kerangka.pesan(this.nav.utaraAtas ? 'Utara di atas' : 'Arah jalan di atas');
      const p = this.pengguna?.getLngLat();
      if (p) this.ikutiKamera([p.lat, p.lng], this.nav.arah, 500);
      return;
    }
    if (this.ikutiLokasi === 'kompas') this.ikutiLokasi = 'pusat';
    this.peta.easeTo({ bearing: 0, pitch: 0, duration: 500 });
  }

  private aturKompas() {
    const b = this.el['alat-atas']!.querySelector<HTMLElement>('.kompas');
    if (!b) return;
    const bearing = this.peta.getBearing();
    b.hidden = Math.abs(bearing) < 0.5 && this.peta.getPitch() < 1 && !this.nav;
    b.querySelector<HTMLElement>('.jarum')!.style.transform = `rotate(${-bearing - 45}deg)`;
  }

  private aturPusatkan() {
    this.wadah.querySelector<HTMLElement>('[data-aksi="pusatkan"]')!.hidden = !this.nav || this.nav.ikuti;
  }

  // ---------- Tampilan panel ----------
  private render() {
    this.renderIsi();
    // Tinggi lembar bawah dipakai tombol lokasi supaya selalu tepat di atasnya.
    requestAnimationFrame(() =>
      this.wadah.style.setProperty('--tinggi-lembar', `${this.el.lembar!.hidden ? 0 : this.el.lembar!.offsetHeight}px`),
    );
  }

  private renderIsi() {
    const m = this.mode;
    this.wadah.dataset['mode'] = m;
    this.el.atas!.hidden = m === 'arah' || m === 'navigasi' || m === 'pilih';
    this.el['panel-arah']!.hidden = m !== 'arah';
    this.el['nav-atas']!.hidden = m !== 'navigasi';
    this.el.bidik!.hidden = m !== 'pilih';
    this.aturPusatkan();
    this.aturKompas();
    if (m === 'jelajah' || m === 'tempat')
      this.el.atas!.innerHTML = `<button class="kotak-cari" data-aksi="buka-cari">${ik('cari', 20)}<span>${esc(m === 'tempat' ? this.pilihan?.nama : 'Cari sekolah, toko, jalan')}</span></button>
        ${
          m === 'jelajah'
            ? `<div class="chip-cepat" role="group" aria-label="Rute cepat">
          <button class="chip-aksi" data-aksi="cepat-rumah">${ik('beranda', 16)} Rumah</button>
          <button class="chip-aksi" data-aksi="cepat-sekolah">${ik('sekolah', 16)} Sekolahku</button>
          <button class="chip-aksi" data-aksi="buka-kelola">${ik('tandai', 16)} Tersimpan</button>
        </div>`
            : ''
        }`;
    if (m === 'jelajah') {
      this.el.lembar!.hidden = true;
      return;
    }
    this.el.lembar!.hidden = false;
    if (m !== 'navigasi') {
      delete this.el.lembar!.dataset['isi'];
      delete this.el['nav-atas']!.dataset['isi'];
    }
    if (m === 'pilih') return this.renderPilih();
    if (m === 'tempat') return this.renderTempat();
    if (m === 'arah') return this.renderArah();
    if (!this.el.lembar!.querySelector('[data-nav-menit]')) this.el.lembar!.innerHTML = '';
    this.renderNav();
  }

  private renderPilih() {
    const untuk = this.pilihPeta?.untuk ?? 'dari';
    const judul = untuk === 'dari' ? 'titik berangkat' : untuk === 'ke' ? 'tujuan' : 'rumahmu';
    this.el.lembar!.innerHTML = `<div class="pegangan"></div>
      <div class="isi-pilih">
        <p class="judul-pilih">Geser peta ke ${judul}</p>
        <p class="alamat-pilih" data-alamat-pilih>…</p>
        <p class="ket-pilih">Ketuk peta untuk memindah penanda, atau tekan lama untuk langsung memilih.</p>
        <div class="aksi-pilih">
          <button class="tombol-gm" data-aksi="batal-pilih">Batal</button>
          <button class="tombol-gm utama" data-aksi="pakai-titik-peta">${ik('centang', 18)} Pilih titik ini</button>
        </div>
      </div>`;
  }

  private renderTempat() {
    const t = this.pilihan!;
    const sekolah = t.sekolahId ? this.data?.sekolah.find((s) => s.id === t.sekolahId) : undefined;
    const belum = !!sekolah?.belumDipetakan;
    const jenis = t.jenis === 'pin' ? 'Titik dipilih' : (NAMA_JENIS[(t.jenis ?? 'lain') as JenisTempat] ?? 'Tempat');
    const jauh = lokasi.posisi ? ` · ${formatJarak(jarak(lokasi.posisi.p, t.posisi))}` : '';
    const a = this.data?.alamat(t.posisi);
    const bisaMulai = !!lokasi.posisi;
    const rumah = simpanan.get().rumah;
    const iniRumah = t.peran === 'rumah' || (!!rumah && jarak(rumah.posisi, t.posisi) < 1);
    const iniSekolahku = this.adalahSekolahku(t);
    const sekolahLain = t.jenis === 'sekolah' || !!t.sekolahId;
    const lencana = iniSekolahku
      ? `<span class="lencana-sekolahku">${ik('sekolah', 14)} Sekolahku</span>`
      : iniRumah
        ? `<span class="lencana-sekolahku">${ik('beranda', 14)} Rumah kamu</span>`
        : '';
    const kedua = [
      sekolahLain ? `<button class="chip-aksi" data-aksi="pulang">${ik('beranda', 16)} Pulang ke rumah</button>` : '',
      iniRumah && simpanan.get().sekolahPilihan
        ? `<button class="chip-aksi" data-aksi="ke-sekolah">${ik('sekolah', 16)} Ke sekolah</button>`
        : '',
      iniRumah
        ? ''
        : `<button class="chip-aksi" data-aksi="atur-rumah">${ik('beranda', 16)} Atur sebagai rumah</button>`,
    ].join('');
    this.el.lembar!.innerHTML = `<div class="pegangan"></div>
      <div class="isi-tempat" data-isi-tempat>
        <div class="kepala-tempat">
          <div>${lencana}<h2>${esc(t.nama)}</h2><p class="jenis-tempat">${esc(jenis)}${jauh}</p></div>
          <button class="tombol-bulat kecil" data-aksi="tutup-tempat" aria-label="Tutup">${ik('tutup', 20)}</button>
        </div>
        ${t.alamat ? `<p class="catatan-tempat">${ik(t.simpananId || t.peran === 'rumah' ? 'beranda' : 'info', 16)}<span>${esc(t.alamat)}</span></p>` : ''}
        <p class="alamat-tempat" data-alamat>${esc(sekolah?.alamat ?? a?.lengkap ?? '')}</p>
        ${belum ? `<p class="peringatan-tempat">${ik('peringatan', 16)} Lokasi sekolah ini belum dipetakan, jadi belum bisa dibuatkan rute.</p>` : ''}
        ${t.sumber === 1 ? '<p class="sumber-tempat">Data tempat dari Overture Maps; bisa sudah tutup atau pindah.</p>' : ''}
        <div class="aksi-tempat" ${belum ? 'hidden' : ''}>
          <button class="tombol-gm utama" data-aksi="rute">${ik('rute', 18)} Rute</button>
          <button class="tombol-gm" data-aksi="mulai">${ik('navigasi', 18)} ${bisaMulai ? 'Mulai' : 'Pratinjau'}</button>
          <button class="tombol-gm" data-aksi="simpan-tempat" ${t.simpananId ? 'aria-pressed="true"' : ''}>${ik('tandai', 18)} ${t.simpananId ? 'Tersimpan' : 'Simpan'}</button>
          <button class="tombol-gm" data-aksi="bagikan">${ik('bagikan', 18)} Bagikan</button>
        </div>
        ${kedua && !belum ? `<div class="aksi-kedua">${kedua}</div>` : ''}
      </div>`;
  }

  private renderArah() {
    const a = this.arah!;
    const gpsTakBisa =
      !a.dari && (a.masalah === 'lokasi-luar' || a.masalah === 'lokasi-kosong' || a.masalah === 'lokasi-ditolak');
    const dari = a.dari?.nama ?? (lokasi.posisi && !gpsTakBisa ? 'Lokasi saya' : 'Pilih titik berangkat');
    this.el['panel-arah']!.innerHTML = `
      <div class="baris-arah">
        <button class="tombol-kembali" data-aksi="keluar-arah" aria-label="Kembali">${ik('mundur')}</button>
        <div class="kolom-arah">
          <button class="kolom" data-aksi="isi-dari"><span class="bulatan biru"></span><span>${esc(dari)}</span></button>
          <button class="kolom" data-aksi="isi-ke"><span class="bulatan merah"></span><span>${esc(a.ke.nama)}</span></button>
        </div>
        <button class="tombol-bulat kecil" data-aksi="tukar" aria-label="Tukar titik berangkat dan tujuan">${ik('tukar', 18)}</button>
      </div>
      <div class="chip-baris moda-baris" role="group" aria-label="Moda">
        ${(['pejalan', 'sepeda'] as Moda[])
          .map(
            (m) =>
              `<button class="chip-moda" data-aksi="moda" data-moda="${m}" aria-pressed="${a.moda === m}">${ik(m === 'pejalan' ? 'pejalan' : 'sepeda', 16)} ${a.lain?.[m] ? `${a.lain[m]} mnt` : m === 'pejalan' ? 'Jalan kaki' : 'Sepeda'}</button>`,
          )
          .join('')}
      </div>`;
    const h = a.hasil;
    let isi: string;
    if (a.menghitung)
      isi = `<p class="ket-arah">${ik('ulang', 16)} ${!a.dari && !lokasi.posisi ? 'Mencari lokasimu…' : 'Menghitung rute paling aman…'}</p>`;
    else if (a.masalah) {
      const rumah = this.titikRumah();
      const tombol =
        a.masalah === 'ke-luar'
          ? `<button class="tombol-gm utama" data-aksi="isi-ke">${ik('cari', 18)} Ganti tujuan</button>
             <button class="tombol-gm" data-aksi="pilih-peta" data-untuk="ke">${ik('peta', 18)} Pilih di peta</button>`
          : a.masalah === 'galat'
            ? `<button class="tombol-gm utama" data-aksi="ulang-rute">${ik('ulang', 18)} Coba lagi</button>`
            : `<button class="tombol-gm utama" data-aksi="isi-dari">${ik('cari', 18)} Cari titik berangkat</button>
               <button class="tombol-gm" data-aksi="pilih-peta" data-untuk="dari">${ik('peta', 18)} Pilih di peta</button>
               ${rumah && a.ke.peran !== 'rumah' ? `<button class="tombol-gm" data-aksi="dari-rumah">${ik('beranda', 18)} Dari rumah</button>` : ''}
               ${a.masalah === 'tidak-ketemu' ? `<button class="tombol-gm" data-aksi="isi-ke">${ik('cari', 18)} Ganti tujuan</button>` : ''}`;
      isi = `<div class="masalah-arah" data-masalah="${a.masalah}">
          <p class="ket-arah">${ik(a.masalah === 'tidak-ketemu' || a.masalah === 'galat' ? 'info' : 'lokasi', 16)} <span>${PESAN_MASALAH[a.masalah]}</span></p>
          <div class="aksi-arah bungkus">${tombol}</div>
        </div>`;
    } else if (!h) isi = `<p class="ket-arah">${ik('ulang', 16)} Menghitung rute paling aman…</p>`;
    else {
      const bahaya = h.penyeberangan.filter((p) => p.jenis === 'tanpa-zebra').length;
      const bisaMulai = !a.dari && !!lokasi.posisi;
      isi = `<div class="ringkas-gm">
          <div><strong>${h.menit} mnt</strong> <span>(${formatJarak(h.jarak)})</span></div>
          <small>Tiba ${jamTiba(h.menit)} · ${h.persenTenang}% jalan tenang${h.persenTenang < 100 ? ', oranye = menyusuri Jalan Raya' : ''}</small>
        </div>
        ${bahaya ? `<p class="peringatan-tempat">${ik('peringatan', 16)} ${bahaya} kali menyeberang Jalan Raya tanpa zebra cross. Menyeberanglah bersama orang dewasa.</p>` : ''}
        <div class="aksi-arah">
          <button class="tombol-gm utama besar" data-aksi="${bisaMulai ? 'mulai-nav' : 'langkah'}">${ik(bisaMulai ? 'navigasi' : 'langkah', 18)} ${bisaMulai ? 'Mulai' : 'Pratinjau'}</button>
          <button class="tombol-gm" data-aksi="langkah" aria-expanded="${this.tampilLangkah}">${ik('langkah', 18)} Langkah</button>
          <button class="tombol-gm" data-aksi="simulasi">${ik('putar', 18)} Simulasi</button>
        </div>
        ${this.tampilLangkah ? `<ol class="daftar-langkah">${h.petunjuk.map((p, i) => `<li><button data-aksi="ke-langkah" data-i="${i}"><span class="ikon-langkah j-${p.jenis}">${ik(IKON_PETUNJUK[p.jenis], 18)}</span><span class="teks">${esc(p.teks)}</span><span class="jarak">${p.jarak >= 10 ? formatJarak(p.jarak) : ''}</span></button></li>`).join('')}</ol>` : ''}`;
    }
    this.el.lembar!.innerHTML = `<div class="pegangan"></div><div class="isi-arah">${isi}</div>`;
  }

  /**
   * Tampilan navigasi. Posisi diperbarui berkali-kali per detik, jadi tombol (X, suara) TIDAK boleh dibuat ulang
   * setiap kali: ketukan jari butuh waktu antara menekan dan mengangkat, dan tombol yang diganti di tengahnya tidak
   * pernah menerima klik. Panel bawah dibuat sekali; selanjutnya hanya teksnya yang diganti.
   */
  private renderNav(st?: ReturnType<typeof statusNavigasi>) {
    const n = this.nav;
    const a = this.arah;
    if (!n || !a?.hasil) return;
    const h = a.hasil;
    const ganti = (el: HTMLElement, html: string) => {
      if (el.dataset['isi'] !== html) {
        el.dataset['isi'] = html;
        el.innerHTML = html;
      }
    };
    if (n.tiba) {
      ganti(
        this.el['nav-atas']!,
        `<div class="kartu-nav tiba">${ik('bendera', 30)}<div><strong>Kamu sudah tiba</strong><span>${esc(a.ke.nama)}</span></div></div>`,
      );
      ganti(
        this.el.lembar!,
        `<div class="bawah-nav"><div class="teks"><strong>Tiba</strong><small>${esc(a.ke.nama)}</small></div><button class="tombol-gm utama" data-aksi="henti-nav">Selesai</button></div>`,
      );
      return;
    }
    const i = st?.langkah ?? 1;
    const p = h.petunjuk[Math.min(i, h.petunjuk.length - 1)]!;
    const lalu = h.petunjuk[i + 1];
    const sisa = st?.sisaJarak ?? h.jarak;
    const menit = Math.max(1, Math.round(sisa / (KECEPATAN[a.moda] * 60)));
    const merah = p.jenis === 'menyeberang' || p.jenis === 'masuk-raya';
    ganti(
      this.el['nav-atas']!,
      `<div class="kartu-nav ${merah ? 'waspada' : ''}">
        <span class="ikon-nav">${ik(IKON_PETUNJUK[p.jenis], 34)}</span>
        <div><strong>${st ? formatJarak(st.jarakKeLangkah) : ''}</strong><span>${esc(p.teks)}</span></div>
      </div>
      ${lalu && p.jenis !== 'tiba' ? `<p class="lalu-nav">Lalu ${ik(IKON_PETUNJUK[lalu.jenis], 16)} ${esc(lalu.teks)}</p>` : ''}`,
    );
    const lembar = this.el.lembar!;
    if (!lembar.querySelector('[data-nav-menit]')) {
      lembar.dataset['isi'] = '';
      lembar.innerHTML = `<div class="bawah-nav">
        <button class="tombol-bulat kecil" data-aksi="henti-nav" aria-label="Keluar dari navigasi">${ik('tutup', 22)}</button>
        <div class="teks"><strong data-nav-menit></strong><small data-nav-ket></small></div>
        <button class="tombol-bulat kecil" data-aksi="suara-nav" data-tombol-suara></button>
      </div>`;
    }
    lembar.querySelector('[data-nav-menit]')!.textContent = `${menit} mnt`;
    lembar.querySelector('[data-nav-ket]')!.textContent =
      `${formatJarak(sisa)} · tiba ${jamTiba(menit)}${n.simulasi ? ' · simulasi' : ''}`;
    const suaraNyala = simpanan.get().suaraNav;
    const tombol = lembar.querySelector<HTMLElement>('[data-tombol-suara]')!;
    if (tombol.getAttribute('aria-pressed') !== String(suaraNyala)) {
      tombol.setAttribute('aria-pressed', String(suaraNyala));
      tombol.setAttribute('aria-label', suaraNyala ? 'Matikan suara' : 'Nyalakan suara');
      tombol.innerHTML = ik(suaraNyala ? 'suara' : 'bisu', 22);
    }
  }
}
