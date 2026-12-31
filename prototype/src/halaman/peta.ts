// SPDX-License-Identifier: GPL-3.0-or-later
// Peta Aman satu layar penuh dengan alur seperti Google Maps:
//   jelajah  : kotak cari (sekolah, jalan, desa, fasilitas) dan saringan sekolah
//   tempat   : kartu tempat yang dipilih (dari pencarian, ikon di peta, atau pin yang dijatuhkan)
//   arah     : kolom Dari dan Ke dengan saran otomatis, tukar, lokasi saya, pilih di peta,
//              ringkasan rute, petunjuk langkah demi langkah, dan pratinjau langkah.

import '../gaya/peta.css';
import L from 'leaflet';
import pengaturanPeta from '@data/peta/pengaturan.json';
import titikData from '@data/peta/titik.json';
import type { Jenjang, LatLon, Moda, PengaturanPeta, Sekolah, TitikRawan } from '../data/tipe';
import { toast } from '../komponen/dialog';
import { escape, html, pasang } from '../lib/html';
import { ikon, type NamaIkon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { formatJarak } from '../lib/waktu';
import { bangunPencariAlamat, cariWilayah, susunAlamat, type DataWilayah, type Pencari } from '../peta/alamat';
import {
  bangunIndeks,
  cariTempat,
  KATA_JENIS,
  NAMA_JENIS,
  type Indeks,
  type JenisTempat,
  type Tempat,
} from '../peta/cari';
import {
  arahGerak,
  siapkanNavigasi,
  statusNavigasi,
  titikPadaJarak,
  type RuteNavigasi,
  type StatusNavigasi,
} from '../peta/navigasi';
import type { HasilRute, JenisPetunjuk } from '../peta/rute';
import { LapisanLabel, type CalonLabel, type GayaLabel } from '../peta/label';
import { JaringanJabar, ubinDalamKotak, type Ubin } from '../peta/ubin';

const atur = pengaturanPeta as unknown as PengaturanPeta;

/** Jalan se-Jawa Barat dalam ubin, diambil dari folder peta/ di samping aplikasi. Tersimpan selama aplikasi terbuka. */
const jaringan = new JaringanJabar(async (nama) => {
  const r = await fetch(`./peta/${nama}`);
  if (!r.ok) throw new Error(`Gagal memuat ${nama} (HTTP ${r.status})`);
  return r.json();
});
const semuaTitik = titikData.titik as unknown as TitikRawan[];

const NAMA_JENJANG: Record<Jenjang, string> = { smp: 'SMP/MTs', sma: 'SMA/SMK/MA', sd: 'SD/MI' };
const SINGKAT_JENJANG: Record<Jenjang, string> = { smp: 'SMP', sma: 'SMA/SMK', sd: 'SD' };
const WARNA_JENJANG: Record<Jenjang, string> = { smp: 'biru', sma: 'hijau', sd: 'abu' };

type JenisFasilitas = 'ibadah' | 'kesehatan' | 'polisi' | 'pasar' | 'spbu' | 'halte';
const IKON_JENIS: Record<JenisTempat | 'pin' | 'lokasi', NamaIkon> = {
  sekolah: 'sekolah',
  jalan: 'rute',
  desa: 'pin',
  kampung: 'pin',
  perumahan: 'perumahan',
  pesantren: 'ibadah',
  ibadah: 'ibadah',
  kesehatan: 'kesehatan',
  polisi: 'polisi',
  pasar: 'pasar',
  spbu: 'spbu',
  halte: 'halte',
  kota: 'pin',
  kecamatan: 'pin',
  kabupaten: 'pin',
  makan: 'makan',
  belanja: 'belanja',
  penginapan: 'penginapan',
  keuangan: 'keuangan',
  pemerintahan: 'pemerintahan',
  pendidikan: 'pendidikan',
  wisata: 'wisata',
  otomotif: 'otomotif',
  jasa: 'jasa',
  olahraga: 'olahraga',
  transportasi: 'kereta',
  alam: 'alam',
  lain: 'gedung',
  simpanan: 'simpan',
  pin: 'pin',
  lokasi: 'lokasi',
};
const IKON_PETUNJUK: Record<JenisPetunjuk, NamaIkon> = {
  mulai: 'titik',
  lurus: 'lurus',
  kiri: 'kiri',
  kanan: 'kanan',
  menyeberang: 'peringatan',
  zebra: 'pejalan',
  'masuk-raya': 'peringatan',
  tiba: 'tiba',
};

/** Titik ujung rute: tempat dari pencarian, sekolah, lokasi perangkat, atau pin di peta. */
interface Titik {
  nama: string;
  posisi: LatLon;
  keterangan?: string;
  sekolahId?: string;
  /** Alamat dari sumber data atau catatan pengguna (blok, nomor rumah). */
  alamat?: string;
  simpananId?: string;
  sumber?: number;
}

/** Kotak kira-kira Provinsi Jawa Barat, batas geser peta detail. */
const BATAS_JABAR = L.latLngBounds([-7.9, 106.3], [-5.8, 108.9]);
/** Batas geser peta: Indonesia dan sekitarnya, supaya pulau-pulau lain bisa dilihat. Rute tetap hanya di Jawa Barat. */
const BATAS_PETA = L.latLngBounds([-12, 94], [8, 142]);
/** Tingkat zoom saat sebuah tempat dipilih, cukup dekat untuk melihat jalan dan bangunan di sekitarnya. */
const ZOOM_FOKUS = 17.5;

type Mode = 'jelajah' | 'tempat' | 'arah';
type Kolom = 'dari' | 'ke';
type Lapisan = 'detail' | 'ringkas';

/** Bertahan selama aplikasi terbuka, supaya kembali ke peta tidak mengulang dari awal. */
const keadaan = {
  mode: 'jelajah' as Mode,
  moda: 'pejalan' as Moda,
  /** Peta ringkas dulu: ringan dan tanpa internet. Peta detail bisa dipilih dari tombol lapisan. */
  lapisan: 'ringkas' as Lapisan,
  hanyaCaringin: false,
  tempat: null as (Titik & { jenis?: JenisTempat | 'pin' }) | null,
  dari: null as Titik | null,
  ke: null as Titik | null,
  pilihDiPeta: null as Kolom | null,
  pratinjau: null as number | null,
  tampil: { sekolah: true, rawan: true, fasilitas: true, tempat: true, batas: true },
  /** Formulir simpan tempat sedang terbuka di kartu tempat. */
  menyimpan: false,
};

const divIkon = (isi: string, ukuran: number, jangkar?: [number, number]) =>
  L.divIcon({ className: '', html: isi, iconSize: [ukuran, ukuran], iconAnchor: jangkar ?? [ukuran / 2, ukuran / 2] });
const ikonRawan = (tingkat: 'bahaya' | 'waspada') =>
  divIkon(`<span class="penanda-rawan ${tingkat}" aria-hidden="true"><span>!</span></span>`, 30);
const ikonZebra = divIkon(`<span class="penanda-zebra" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`, 22);
const ikonDari = divIkon(`<span class="penanda-berangkat" aria-hidden="true"></span>`, 22);
const ikonPin = (isi: NamaIkon) =>
  divIkon(`<span class="penanda-pin" aria-hidden="true">${ikon(isi, 18).isi}</span>`, 40, [20, 40]);
const ikonLangkah = divIkon(`<span class="penanda-langkah" aria-hidden="true"></span>`, 18);
const ikonSekolah = (x: Sekolah) =>
  divIkon(
    `<span class="penanda-sekolah ${WARNA_JENJANG[x.jenjang[0]!]}" aria-hidden="true">${ikon('sekolah', 12).isi}</span>`,
    22,
  );
const ikonFasilitas = (j: JenisFasilitas) =>
  divIkon(`<span class="penanda-fasilitas f-${j}" aria-hidden="true">${ikon(j, 12).isi}</span>`, 22);

export function tampilPeta(wadah: HTMLElement): () => void {
  pasang(
    wadah,
    html`<div class="layar-peta">
      <div class="peta" data-peta role="region" aria-label="Peta ${atur.nama}"></div>
      <div class="panel-kiri" data-panel-kiri></div>

      <div class="alat-kanan" role="toolbar" aria-label="Alat peta">
        <button class="tombol-alat" data-buka="lapisan" aria-label="Lapisan peta" aria-expanded="false">
          ${ikon('lapisan', 20)}
        </button>
        <button class="tombol-alat" data-lokasi-saya aria-label="Lokasi saya">${ikon('lokasi', 20)}</button>
        <button class="tombol-alat" data-seluruh aria-label="Lihat seluruh wilayah">${ikon('penuh', 20)}</button>
        <button class="tombol-alat" data-buka="keterangan" aria-label="Keterangan" aria-expanded="false">
          ${ikon('info', 20)}
        </button>
        <div class="popover" data-popover="lapisan" hidden>
          <p class="popover-judul">Jenis peta</p>
          <div class="segmen penuh" role="group" aria-label="Jenis peta">
            <button data-lapisan="detail" aria-pressed="false">Detail</button>
            <button data-lapisan="ringkas" aria-pressed="false">Ringkas (offline)</button>
          </div>
          <p class="popover-judul">Tampilkan</p>
          ${(
            [
              ['sekolah', 'Sekolah'],
              ['rawan', 'Titik rawan dan zebra cross'],
              ['fasilitas', 'Fasilitas umum'],
              ['tempat', 'Toko, warung, dan tempat lain'],
              ['batas', 'Batas kecamatan'],
            ] as const
          ).map(
            ([k, label]) =>
              html`<label class="saklar"
                ><span>${label}</span><input type="checkbox" data-tampil="${k}" ${keadaan.tampil[k] ? 'checked' : ''}
              /></label>`,
          )}
        </div>
        <div class="popover" data-popover="keterangan" hidden>
          <p class="popover-judul">Rute</p>
          <span class="baris-ket"><i class="garis-ket aman"></i>Jalan tenang</span>
          <span class="baris-ket"><i class="garis-ket waspada"></i>Menyusuri Jalan Raya</span>
          <p class="popover-judul">Tanda</p>
          <span class="baris-ket"><i class="titik-ket bahaya">!</i>Menyeberang tanpa zebra cross</span>
          <span class="baris-ket"><i class="titik-ket waspada">!</i>Perlu waspada</span>
          <span class="baris-ket"><i class="zebra-ket"></i>Zebra cross</span>
          <p class="popover-judul">Sekolah</p>
          <span class="baris-ket"><i class="kotak-ket biru"></i>SMP/MTs</span>
          <span class="baris-ket"><i class="kotak-ket hijau"></i>SMA/SMK/MA</span>
          <span class="baris-ket"><i class="kotak-ket abu"></i>SD/MI</span>
          <p class="popover-catatan">
            Ketuk peta untuk menjatuhkan pin, klik kanan untuk langsung membuat rute. Titik rawan masih contoh.
          </p>
        </div>
      </div>

      <div class="alat-zoom" role="group" aria-label="Perbesar peta">
        <button class="tombol-alat" data-zoom="1" aria-label="Perbesar">${ikon('tambah', 20)}</button>
        <button class="tombol-alat" data-zoom="-1" aria-label="Perkecil">${ikon('kurang', 20)}</button>
      </div>
      <div class="nav-atas" data-nav-atas hidden aria-live="polite"></div>
      <div class="nav-bawah" data-nav-bawah hidden></div>
      <p class="memuat" data-memuat>Memuat peta…</p>
    </div>`,
  );

  const elPeta = wadah.querySelector<HTMLElement>('[data-peta]')!;
  const elPanel = wadah.querySelector<HTMLElement>('[data-panel-kiri]')!;
  const peta = L.map(elPeta, { zoomControl: false, minZoom: 5, maxZoom: 19, zoomSnap: 0.5 }).setView(
    atur.pusat,
    atur.zoom,
  );
  peta.attributionControl.setPrefix(false);
  peta.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(peta);
  const [s, b, u, t] = atur.batas;
  peta.setMaxBounds(BATAS_PETA);
  const diWilayah = (p: LatLon) => p[0] >= s && p[0] <= u && p[1] >= b && p[1] <= t;

  const kanvas = L.canvas({ padding: 0.3 });
  const grupDasar = L.layerGroup().addTo(peta);
  const grupBatas = L.layerGroup().addTo(peta);
  const grupFasilitas = L.layerGroup();
  const grupPoi = L.layerGroup();
  const grupSimpanan = L.layerGroup().addTo(peta);
  const grupSekolah = L.layerGroup().addTo(peta);
  const grupRawan = L.layerGroup().addTo(peta);
  const grupRute = L.layerGroup().addTo(peta);
  const grupPin = L.layerGroup().addTo(peta);
  let ubin: L.TileLayer | null = null;
  let gagalUbin = 0;
  let batasKec: number[] = [];
  let dasarSiap = false;
  let urutanRute = 0;
  let menghitung = false;
  let sekolah: Sekolah[] = [];
  let fasilitas: { j: JenisFasilitas; n: string; p: number[] }[] = [];
  let indeks: Indeks | null = null;
  let pencariAlamat: Pencari | null = null;
  let pencariJabar: Pencari | null = null;
  let desaJabar: { n: string; p: number[]; d?: string }[] = [];
  let tempatLokal: Tempat[] = [];
  let tempatLuar: Tempat[] = [];
  let poi: Tempat[] = [];
  const susunIndeks = () => {
    indeks = bangunIndeks([...tempatLokal, ...poi, ...tempatLuar]);
    if (dasarSiap) lapisanLabel.perbarui();
  };
  let hasil: HasilRute | null = null;
  let lokasiSaya: LatLon | null = null;
  /** Tombol Mulai di kartu tempat: navigasi langsung dimulai begitu rute dari lokasi saya selesai dihitung. */
  let mulaiOtomatis = false;
  let diLuar = false;

  const titikDari = (c: number[]): LatLon[] => {
    const h: LatLon[] = [];
    for (let i = 0; i < c.length; i += 2) h.push([c[i]! / 1e5, c[i + 1]! / 1e5]);
    return h;
  };
  const gelap = () => document.documentElement.dataset['tema'] === 'gelap';
  const lebar = () => window.innerWidth > 760;
  const geserKiri = (): [number, number] => (lebar() ? [400, 40] : [20, 20]);

  // ---------- Alamat ----------
  /** Alamat lengkap tanpa internet: jalan terdekat, desa, kecamatan, kabupaten, provinsi, kode pos. */
  function alamatLengkap(p: LatLon): { utama: string; lengkap: string } {
    const jalan = jaringan.namaJalan(p);
    let w = pencariAlamat ? cariWilayah(pencariAlamat, p) : {};
    if (!w.desa && pencariJabar) {
      // Di luar wilayah rinci: kecamatan dan kabupaten dari batas Jawa Barat, desa dari titik desa terdekat.
      const jb = cariWilayah(pencariJabar, p);
      let dekat: (typeof desaJabar)[number] | null = null;
      let min = 0.03;
      for (const d of desaJabar) {
        const x = Math.hypot(d.p[0]! / 1e5 - p[0], d.p[1]! / 1e5 - p[1]);
        if (x < min) {
          min = x;
          dekat = d;
        }
      }
      w = { ...jb, ...(dekat ? { desa: `Desa ${dekat.n}` } : {}) };
    }
    const hasil = susunAlamat({ ...w, jalan });
    return { utama: hasil.utama, lengkap: hasil.lengkap || `${p[0].toFixed(5)}, ${p[1].toFixed(5)}` };
  }
  /** Nama singkat untuk kolom Dari/Ke. */
  const alamat = (p: LatLon) => {
    const a = alamatLengkap(p);
    return a.utama === 'Titik tanpa nama jalan' ? a.lengkap.split(',')[0]! : a.utama;
  };
  /** Desa dan kecamatan, untuk keterangan di saran pencarian. */
  const wilayahSingkat = (p: LatLon) => {
    const w = pencariAlamat ? cariWilayah(pencariAlamat, p) : {};
    return [w.desa, w.kecamatan].filter(Boolean).join(', ') || undefined;
  };

  // ---------- Lapisan dasar ----------
  /** Gaya jalan peta ringkas per kelas (raya, tol, sedang, kecil, setapak). */
  // ---------- Gaya peta jalan (mode ringkas) ----------
  // Seperti peta jalan pada umumnya: daratan terang, jalan kecil putih bergaris tepi abu-abu, jalan raya kuning,
  // jalan tol oranye, sungai biru. Garis tepi semua jalan ada di lapisan sendiri di bawah isi jalan, supaya
  // persimpangan dan sambungan antarubin terlihat menyatu.
  for (const [nama, z] of [
    ['jalan-darat', 240],
    ['jalan-air', 245],
    ['jalan-sungai', 250],
    ['jalan-tepi', 260],
    ['jalan-isi-kecil', 270],
    ['jalan-isi-besar', 280],
  ] as const) {
    const p = peta.createPane(nama);
    p.style.zIndex = String(z);
    p.style.pointerEvents = 'none';
  }
  const kanvasJalan = {
    darat: L.canvas({ pane: 'jalan-darat', padding: 0.3 }),
    air: L.canvas({ pane: 'jalan-air', padding: 0.3 }),
    sungai: L.canvas({ pane: 'jalan-sungai', padding: 0.3 }),
    tepi: L.canvas({ pane: 'jalan-tepi', padding: 0.3 }),
    kecil: L.canvas({ pane: 'jalan-isi-kecil', padding: 0.3 }),
    besar: L.canvas({ pane: 'jalan-isi-besar', padding: 0.3 }),
  };
  /** Warna per kelas: raya, tol, sedang, kecil, setapak. */
  function gayaJalan() {
    return gelap()
      ? {
          isi: ['#8c7634', '#a8692c', '#4a5258', '#3b4247', '#5b646a'],
          tepi: ['#4d411c', '#5e3a17', '#15191b', '#15191b', '#15191b'],
          sungai: '#2c4f6b',
          darat: '#1d2226',
        }
      : {
          isi: ['#fdd969', '#f6a94b', '#ffffff', '#ffffff', '#b9bec4'],
          tepi: ['#e2b23c', '#d8862c', '#c9cdd1', '#d5d8dc', '#d5d8dc'],
          sungai: '#9fcbee',
          darat: '#f2f0eb',
        };
  }
  /** Lebar garis isi jalan menurut zoom, dalam piksel. Jalan kecil menyempit lebih cepat saat peta menjauh. */
  const LEBAR_Z16 = [11, 12, 9, 6, 2];
  const LEBAR_MIN = [2, 2.2, 1.4, 0.8, 0.6];
  function lebarJalan(kelas: number, z: number) {
    const turun = kelas >= 3 ? 0.75 : 0.55;
    return Math.max(LEBAR_MIN[kelas]!, LEBAR_Z16[kelas]! * 2 ** ((z - 16) * turun));
  }
  const tebalTepi = (kelas: number, z: number) => lebarJalan(kelas, z) + (z >= 14 ? 2 : z >= 11 ? 1.2 : 0.6);
  /** Semua garis jalan yang pernah dibuat, supaya lebarnya bisa disesuaikan saat zoom berubah. */
  const garisJalan: { garis: L.Polyline; kelas: number; peran: 'isi' | 'tepi' | 'sungai' }[] = [];
  function aturLebarJalan() {
    const z = peta.getZoom();
    for (const x of garisJalan)
      x.garis.setStyle({
        weight:
          x.peran === 'sungai'
            ? Math.max(1.5, 5 * 2 ** ((z - 16) * 0.5))
            : x.peran === 'tepi'
              ? tebalTepi(x.kelas, z)
              : lebarJalan(x.kelas, z),
      });
  }
  /** Gambar garis jalan per kelas: satu polyline untuk semua ruas sekelas supaya kanvas tetap ringan. */
  function gambarJalan(grup: L.LayerGroup, perKelas: LatLon[][][], sungai: LatLon[][] = []) {
    const g = gayaJalan();
    const z = peta.getZoom();
    if (sungai.length) {
      const garis = L.polyline(sungai, {
        renderer: kanvasJalan.sungai,
        color: g.sungai,
        weight: Math.max(1.5, 5 * 2 ** ((z - 16) * 0.5)),
        lineCap: 'round',
        interactive: false,
      }).addTo(grup);
      garisJalan.push({ garis, kelas: 0, peran: 'sungai' });
    }
    // Urutan gambar: jalan kecil dulu, jalan besar terakhir supaya berada di atas.
    for (const kelas of [4, 3, 2, 0, 1]) {
      const daftar = perKelas[kelas];
      if (!daftar?.length) continue;
      if (kelas !== 4) {
        const tepi = L.polyline(daftar, {
          renderer: kanvasJalan.tepi,
          color: g.tepi[kelas],
          weight: tebalTepi(kelas, z),
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(grup);
        garisJalan.push({ garis: tepi, kelas, peran: 'tepi' });
      }
      const isi = L.polyline(daftar, {
        renderer: kelas >= 3 ? kanvasJalan.kecil : kanvasJalan.besar,
        color: g.isi[kelas],
        weight: lebarJalan(kelas, z),
        dashArray: kelas === 4 ? '3 4' : undefined,
        lineCap: kelas === 4 ? 'butt' : 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(grup);
      garisJalan.push({ garis: isi, kelas, peran: 'isi' });
    }
  }
  // ---------- Label nama (mode ringkas) ----------
  peta.createPane('label').style.zIndex = '390';
  /** Nama laut, pulau, dan provinsi tetangga untuk peta yang diperkecil. */
  const LABEL_LUAS: { teks: string; posisi: LatLon; dari: number; sampai: number; laut?: boolean }[] = [
    { teks: 'Laut Jawa', posisi: [-5.25, 108.2], dari: 5, sampai: 11, laut: true },
    { teks: 'Samudra Hindia', posisi: [-8.6, 107.4], dari: 5, sampai: 11, laut: true },
    { teks: 'Selat Sunda', posisi: [-6.05, 105.6], dari: 7, sampai: 11, laut: true },
    { teks: 'Teluk Jakarta', posisi: [-5.97, 106.85], dari: 10, sampai: 13, laut: true },
    { teks: 'Teluk Pelabuhanratu', posisi: [-7.08, 106.45], dari: 10, sampai: 13, laut: true },
    { teks: 'Selat Karimata', posisi: [-2.2, 108.2], dari: 5, sampai: 8, laut: true },
    { teks: 'Laut Flores', posisi: [-7.4, 120.5], dari: 5, sampai: 8, laut: true },
    { teks: 'Laut Natuna', posisi: [3.0, 108.0], dari: 5, sampai: 8, laut: true },
    { teks: 'Sumatra', posisi: [-2.8, 103.2], dari: 5, sampai: 8 },
    { teks: 'Kalimantan', posisi: [-0.8, 113.6], dari: 5, sampai: 8 },
    { teks: 'Sulawesi', posisi: [-2.3, 120.4], dari: 5, sampai: 8 },
    { teks: 'Jawa', posisi: [-7.35, 110.3], dari: 5, sampai: 7 },
    { teks: 'Bali', posisi: [-8.35, 115.1], dari: 6, sampai: 10 },
    { teks: 'Lombok', posisi: [-8.6, 116.3], dari: 7, sampai: 10 },
    { teks: 'Madura', posisi: [-7.05, 113.35], dari: 7, sampai: 10 },
    { teks: 'Jawa Barat', posisi: [-7.0, 107.55], dari: 7, sampai: 8.5 },
    { teks: 'Banten', posisi: [-6.45, 106.1], dari: 7, sampai: 10 },
    { teks: 'DKI Jakarta', posisi: [-6.2, 106.83], dari: 7.5, sampai: 10 },
    { teks: 'Jawa Tengah', posisi: [-7.25, 110.0], dari: 7, sampai: 10 },
    { teks: 'Lampung', posisi: [-5.0, 105.2], dari: 7, sampai: 10 },
  ];
  /** Zoom minimum dan prioritas label per jenis tempat. */
  const ATURAN_TEMPAT: Partial<Record<JenisTempat, { dari: number; sampai?: number; prioritas: number }>> = {
    simpanan: { dari: 12, prioritas: 1 },
    kota: { dari: 8.5, prioritas: 5 },
    kabupaten: { dari: 8, sampai: 11.5, prioritas: 8 },
    kecamatan: { dari: 11, sampai: 14.5, prioritas: 20 },
    desa: { dari: 12.5, prioritas: 30 },
    kampung: { dari: 14.5, prioritas: 40 },
    perumahan: { dari: 15.5, prioritas: 45 },
    pesantren: { dari: 15.5, prioritas: 46 },
    sekolah: { dari: 15.5, prioritas: 50 },
    ibadah: { dari: 16.5, prioritas: 55 },
    kesehatan: { dari: 16, prioritas: 52 },
    polisi: { dari: 16, prioritas: 52 },
    pasar: { dari: 16, prioritas: 53 },
    spbu: { dari: 16.5, prioritas: 55 },
  };
  /** Jalan bernama mulai tampil pada zoom ini, per kelas (raya, tol, sedang, kecil, setapak). */
  const ZOOM_NAMA_JALAN = [13.5, 13.5, 15, 16, 17.5];
  function gayaLabel(jenis: string): GayaLabel {
    const g = gelap();
    const halo = g ? '#1d2226' : '#ffffff';
    const tinta = g ? '#e3e6e8' : '#2f3438';
    const redup = g ? '#a9b1b7' : '#5f6368';
    switch (jenis) {
      case 'laut':
        return { ukuran: 13, tebal: 500, warna: g ? '#8fb6d6' : '#4f7ea8', miring: true, spasi: 1 };
      case 'luas':
        return { ukuran: 14, tebal: 700, warna: redup, halo, kapital: true, spasi: 2 };
      case 'kota':
        return { ukuran: 14, tebal: 700, warna: tinta, halo };
      case 'kabupaten':
        return { ukuran: 12, tebal: 600, warna: redup, halo, kapital: true, spasi: 1 };
      case 'kecamatan':
        return { ukuran: 11.5, tebal: 600, warna: redup, halo, kapital: true, spasi: 0.6 };
      case 'desa':
        return { ukuran: 12.5, tebal: 600, warna: tinta, halo };
      case 'kampung':
        return { ukuran: 11.5, tebal: 500, warna: redup, halo };
      case 'jalan':
        return { ukuran: 11, tebal: 500, warna: g ? '#cfd4d8' : '#3c4043', halo };
      case 'jalan-raya':
        return { ukuran: 11.5, tebal: 600, warna: g ? '#e8dcb0' : '#5c4a10', halo };
      case 'simpanan':
        return { ukuran: 12, tebal: 700, warna: g ? '#f2cf6b' : '#8a6a00', halo };
      default:
        return { ukuran: 11, tebal: 600, warna: WARNA_POI[jenis as JenisTempat] ?? redup, halo };
    }
  }
  const lapisanLabel = new LapisanLabel((area, z) => {
    const calon: CalonLabel[] = [];
    for (const l of LABEL_LUAS)
      if (z >= l.dari && z < l.sampai && area.contains(l.posisi))
        calon.push({
          jenis: 'titik',
          teks: l.teks,
          posisi: l.posisi,
          gaya: gayaLabel(l.laut ? 'laut' : 'luas'),
          prioritas: l.laut ? 2 : 3,
        });
    const tambahTempat = (t: Tempat, kanan?: number) => {
      const aturan = ATURAN_TEMPAT[t.jenis] ?? (z >= 17 ? { dari: 17, prioritas: 60 } : null);
      if (!aturan || z < aturan.dari || (aturan.sampai && z >= aturan.sampai)) return;
      if (!area.contains(t.posisi)) return;
      const bertanda =
        kanan ?? (['sekolah', 'simpanan'].includes(t.jenis) ? 13 : aturan.prioritas >= 50 ? 13 : undefined);
      // Nama wilayah dipendekkan seperti di peta pada umumnya.
      const teks =
        t.jenis === 'kecamatan'
          ? t.nama.replace(/^Kecamatan /, '')
          : t.jenis === 'kabupaten'
            ? t.nama.replace(/^Kabupaten /, 'Kab. ')
            : t.nama;
      calon.push({
        jenis: 'titik',
        teks,
        posisi: t.posisi,
        gaya: gayaLabel(t.jenis),
        prioritas: aturan.prioritas,
        ...(bertanda !== undefined ? { kanan: bertanda } : {}),
      });
    };
    for (const t of tempatTersimpan()) tambahTempat(t);
    for (const t of tempatLuar) tambahTempat(t);
    for (const t of tempatLokal) if (t.jenis !== 'jalan' && (t.jenis !== 'sekolah' || z >= 15.5)) tambahTempat(t);
    if (z >= 17 && keadaan.tampil.tempat) for (const t of poi) tambahTempat(t, 8);
    // Nama jalan dari ubin yang terlihat.
    if (z >= ZOOM_NAMA_JALAN[0]!)
      for (const k of ubinDalamKotak(area.getSouth(), area.getWest(), area.getNorth(), area.getEast())) {
        const u = jaringan.ubinSiap(k);
        if (!u) continue;
        for (const r of u.ruas) {
          const kelas = r.f & 7;
          if (!r.n || r.n === 'Jalan Raya' || z < ZOOM_NAMA_JALAN[kelas]!) continue;
          calon.push({
            jenis: 'garis',
            teks: r.n,
            garis: r.c,
            gaya: gayaLabel(kelas <= 1 ? 'jalan-raya' : 'jalan'),
            prioritas: 15 + kelas * 8,
          });
        }
      }
    return calon;
  });

  const lapisUbin = new Map<string, L.LayerGroup>();
  const lapisZebra = new Map<string, L.LayerGroup>();
  let lapisIkhtisar: { raya: L.LayerGroup; lain: L.LayerGroup } | null = null;
  let memuatIkhtisar = false;
  let lapisDaratan: L.LayerGroup | null = null;
  let memuatDaratan = false;
  let lapisPulau: L.LayerGroup | null = null;
  let memuatPulau = false;
  /** Pulau-pulau di luar Jawa hanya digambar saat peta diperkecil. */
  const ZOOM_PULAU = 10;
  /** Mulai zoom ini peta ringkas memakai ubin berisi semua jalan; di bawahnya hanya jalan utama. */
  const ZOOM_UBIN = 13.5;

  function lapisanUbin(u: Ubin): L.LayerGroup {
    const grup = L.layerGroup();
    const perKelas: LatLon[][][] = [[], [], [], [], []];
    for (const r of u.ruas) perKelas[r.f & 7]!.push(titikDari(r.c));
    if (u.air.length)
      L.polygon(
        u.air.map((p) => p.map(titikDari)),
        { renderer: kanvasJalan.air, stroke: false, fillColor: gayaJalan().sungai, fillOpacity: 1, interactive: false },
      ).addTo(grup);
    gambarJalan(grup, perKelas, u.sungai.map(titikDari));
    return grup;
  }

  /** Gambar ulang lapisan dasar sesuai jenis peta, zoom, dan area yang terlihat. */
  function gambarDasar(ulang = true) {
    if (!dasarSiap) return; // posisi awal peta belum ditetapkan
    if (ulang) {
      for (const g of lapisUbin.values()) grupDasar.removeLayer(g);
      lapisUbin.clear();
      garisJalan.length = 0;
      if (lapisIkhtisar) {
        grupDasar.removeLayer(lapisIkhtisar.raya);
        grupDasar.removeLayer(lapisIkhtisar.lain);
      }
      lapisZebra.clear();
      lapisIkhtisar = null;
      grupBatas.clearLayers();
      if (keadaan.tampil.batas && batasKec.length)
        L.polygon(titikDari(batasKec), {
          renderer: kanvas,
          color: gelap() ? '#e3e8e6' : '#1a2421',
          weight: 1.5,
          dashArray: '6 6',
          fill: false,
          interactive: false,
        }).addTo(grupBatas);
    }
    elPeta.dataset['jenisPeta'] = keadaan.lapisan;
    const ringkas = keadaan.lapisan === 'ringkas';
    // Bentuk pulau dan danau besar: latar peta menjadi laut, daratan digambar di atasnya.
    if (ulang && lapisDaratan) {
      grupDasar.removeLayer(lapisDaratan);
      lapisDaratan = null;
    }
    if (ringkas && !lapisDaratan && !memuatDaratan) {
      memuatDaratan = true;
      void jaringan
        .daratan()
        .then((d) => {
          memuatDaratan = false;
          const g = gayaJalan();
          lapisDaratan = L.layerGroup();
          L.polygon(
            d.darat.map((r) => [titikDari(r)]),
            { renderer: kanvasJalan.darat, stroke: false, fillColor: g.darat, fillOpacity: 1, interactive: false },
          ).addTo(lapisDaratan);
          if (d.air.length)
            L.polygon(
              d.air.map((p) => p.map(titikDari)),
              { renderer: kanvasJalan.air, stroke: false, fillColor: g.sungai, fillOpacity: 1, interactive: false },
            ).addTo(lapisDaratan);
          elPeta.classList.add('ada-daratan');
          gambarDasar(false);
        })
        .catch(() => (memuatDaratan = false));
    }
    if (lapisDaratan) {
      if (ringkas && !grupDasar.hasLayer(lapisDaratan)) lapisDaratan.addTo(grupDasar);
      if (!ringkas) grupDasar.removeLayer(lapisDaratan);
    }
    if (ulang && lapisPulau) {
      grupDasar.removeLayer(lapisPulau);
      lapisPulau = null;
    }
    const pakaiPulau = ringkas && peta.getZoom() < ZOOM_PULAU;
    if (pakaiPulau && !lapisPulau && !memuatPulau) {
      memuatPulau = true;
      void jaringan
        .pulau()
        .then((p) => {
          memuatPulau = false;
          lapisPulau = L.layerGroup();
          L.polygon(
            p.map((poli) => poli.map(titikDari)),
            {
              renderer: kanvasJalan.darat,
              stroke: false,
              fillColor: gayaJalan().darat,
              fillOpacity: 1,
              interactive: false,
            },
          ).addTo(lapisPulau);
          gambarDasar(false);
        })
        .catch(() => (memuatPulau = false));
    }
    if (lapisPulau) {
      if (pakaiPulau && !grupDasar.hasLayer(lapisPulau)) lapisPulau.addTo(grupDasar);
      if (!pakaiPulau) grupDasar.removeLayer(lapisPulau);
    }
    // Label nama hanya di peta ringkas; peta detail sudah punya tulisan sendiri.
    if (ringkas && !peta.hasLayer(lapisanLabel)) lapisanLabel.addTo(peta);
    if (!ringkas && peta.hasLayer(lapisanLabel)) peta.removeLayer(lapisanLabel);
    if (ringkas) lapisanLabel.perbarui();
    const z = peta.getZoom();
    const area = peta.getBounds().pad(0.1);
    const kunci = new Set(ubinDalamKotak(area.getSouth(), area.getWest(), area.getNorth(), area.getEast()));
    const pakaiUbin = ringkas && z >= ZOOM_UBIN;
    const pakaiZebra = keadaan.tampil.rawan && z >= 15;

    // Ubin yang tidak terlihat dilepas dari peta; datanya tetap tersimpan di memori.
    for (const [k, g] of lapisUbin) if (!pakaiUbin || !kunci.has(k)) grupDasar.removeLayer(g);
    for (const [k, g] of lapisZebra) if (!pakaiZebra || !kunci.has(k)) grupBatas.removeLayer(g);
    let semuaSiap = true;
    if (pakaiUbin || pakaiZebra)
      for (const k of kunci) {
        const u = jaringan.ubinSiap(k);
        if (u === undefined) {
          semuaSiap = false;
          void jaringan.ambil(k).then(() => gambarDasar(false));
          continue;
        }
        if (!u) continue;
        if (pakaiUbin) {
          let g = lapisUbin.get(k);
          if (!g) lapisUbin.set(k, (g = lapisanUbin(u)));
          if (!grupDasar.hasLayer(g)) g.addTo(grupDasar);
        }
        if (pakaiZebra) {
          let g = lapisZebra.get(k);
          if (!g) {
            g = L.layerGroup();
            for (const p of u.zebra)
              L.marker([p[0]! / 1e5, p[1]! / 1e5], { icon: ikonZebra, interactive: false, keyboard: false }).addTo(g);
            lapisZebra.set(k, g);
          }
          if (!grupBatas.hasLayer(g)) g.addTo(grupBatas);
        }
      }

    // Jalan utama se-Jawa Barat saat peta jauh, atau sebagai pengisi selagi ubin dimuat (hanya bila sudah ada,
    // supaya membuka peta dari dekat tidak ikut mengunduh ikhtisar).
    const pakaiIkhtisar = ringkas && (!pakaiUbin || !semuaSiap);
    if (pakaiIkhtisar && !pakaiUbin && !lapisIkhtisar && !memuatIkhtisar) {
      memuatIkhtisar = true;
      void jaringan.ikhtisar().then((garis) => {
        memuatIkhtisar = false;
        const raya: LatLon[][][] = [[], [], [], [], []];
        const lain: LatLon[][][] = [[], [], [], [], []];
        for (const x of garis) (x.k <= 1 ? raya : lain)[x.k]!.push(titikDari(x.c));
        lapisIkhtisar = { raya: L.layerGroup(), lain: L.layerGroup() };
        gambarJalan(lapisIkhtisar.raya, raya);
        gambarJalan(lapisIkhtisar.lain, lain);
        gambarDasar(false);
      });
    }
    if (lapisIkhtisar) {
      const lain = pakaiIkhtisar && z >= 10;
      // Saat seluruh Indonesia terlihat, jalan Jawa Barat hanya membuat gumpalan; disembunyikan.
      const raya = pakaiIkhtisar && z >= 7;
      if (raya && !grupDasar.hasLayer(lapisIkhtisar.raya)) lapisIkhtisar.raya.addTo(grupDasar);
      if (!raya) grupDasar.removeLayer(lapisIkhtisar.raya);
      if (lain && !grupDasar.hasLayer(lapisIkhtisar.lain)) lapisIkhtisar.lain.addTo(grupDasar);
      if (!lain) grupDasar.removeLayer(lapisIkhtisar.lain);
    }
  }

  function aturLapisan() {
    if (keadaan.lapisan === 'detail') {
      if (!ubin) {
        // Ubin standar OpenStreetMap: gratis tanpa kunci API, wajib mencantumkan atribusi.
        ubin = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          referrerPolicy: 'strict-origin-when-cross-origin',
        });
        ubin.on('tileload', () => (gagalUbin = 0));
        ubin.on('tileerror', () => {
          gagalUbin++;
          if (gagalUbin === 6 && keadaan.lapisan === 'detail') {
            keadaan.lapisan = 'ringkas';
            aturLapisan();
            toast('Peta detail tidak bisa dimuat. Beralih ke peta ringkas.');
          }
        });
      }
      ubin.addTo(peta);
    } else ubin?.remove();
    wadah
      .querySelectorAll('[data-lapisan]')
      .forEach((x) =>
        x.setAttribute('aria-pressed', String((x as HTMLElement).dataset['lapisan'] === keadaan.lapisan)),
      );
    gambarDasar();
  }

  // ---------- Sekolah, fasilitas, titik rawan ----------
  function sekolahTerlihat(): Sekolah[] {
    const j = simpanan.get().jenjangPeta;
    return sekolah.filter((x) => x.jenjang.some((y) => j.includes(y)) && (!keadaan.hanyaCaringin || x.caringin));
  }
  const keTitikSekolah = (x: Sekolah): Titik => ({
    nama: x.nama,
    posisi: x.posisi,
    sekolahId: x.id,
    keterangan: x.jenjang.map((j) => NAMA_JENJANG[j]).join(', '),
  });

  function gambarSekolah() {
    grupSekolah.clearLayers();
    if (!keadaan.tampil.sekolah) return;
    for (const x of sekolahTerlihat().filter((y) => !y.belumDipetakan))
      L.marker(x.posisi, { icon: ikonSekolah(x), title: x.nama, alt: x.nama, keyboard: false })
        .bindTooltip(escape(x.nama), { direction: 'top', offset: [0, -10] })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          pilihTempat({ ...keTitikSekolah(x), jenis: 'sekolah' });
        })
        .addTo(grupSekolah);
  }

  function gambarFasilitas() {
    grupFasilitas.clearLayers();
    for (const f of fasilitas)
      L.marker([f.p[0]! / 1e5, f.p[1]! / 1e5], { icon: ikonFasilitas(f.j), title: f.n, keyboard: false })
        .bindTooltip(escape(f.n), { direction: 'top', offset: [0, -10] })
        .addTo(grupFasilitas);
    aturFasilitas();
  }
  /** Fasilitas hanya tampil saat cukup dekat, supaya peta tidak penuh ikon. */
  function aturFasilitas() {
    const tampil = keadaan.tampil.fasilitas && peta.getZoom() >= 15;
    if (tampil && !peta.hasLayer(grupFasilitas)) grupFasilitas.addTo(peta);
    if (!tampil && peta.hasLayer(grupFasilitas)) grupFasilitas.remove();
  }

  // ---------- Toko, warung, dan tempat lain ----------
  /** Warna titik per kategori; kanvas tidak bisa membaca variabel CSS, jadi ditulis langsung. */
  const WARNA_POI: Partial<Record<JenisTempat, string>> = {
    makan: '#c2410c',
    belanja: '#2a5ea8',
    penginapan: '#7c3aed',
    ibadah: '#23794b',
    kesehatan: '#c0392f',
    keuangan: '#0f766e',
    pemerintahan: '#475569',
    pendidikan: '#a16207',
    wisata: '#15803d',
    otomotif: '#57534e',
    perumahan: '#9a3412',
  };
  const keTitikTempat = (x: Tempat): Titik & { jenis: JenisTempat } => ({
    nama: x.nama,
    posisi: x.posisi,
    keterangan: x.desa,
    sekolahId: x.sekolahId,
    alamat: x.alamat,
    simpananId: x.simpananId,
    sumber: x.sumber,
    jenis: x.jenis,
  });

  function gambarPoi() {
    grupPoi.clearLayers();
    for (const x of poi)
      L.circleMarker(x.posisi, {
        renderer: kanvas,
        radius: 5,
        weight: 1.5,
        color: '#ffffff',
        fillColor: WARNA_POI[x.jenis] ?? '#6b7280',
        fillOpacity: 0.95,
      })
        .bindTooltip(escape(x.nama), { direction: 'top', offset: [0, -6] })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (nav) return;
          if (keadaan.mode === 'arah') {
            const kolom = keadaan.pilihDiPeta ?? (!keadaan.dari ? 'dari' : 'ke');
            keadaan[kolom] = keTitikTempat(x);
            keadaan.pilihDiPeta = null;
            hitungRute();
          } else pilihTempat(keTitikTempat(x));
        })
        .addTo(grupPoi);
    aturPoi();
  }
  /** Ribuan tempat hanya tampil saat peta cukup dekat, seperti peta digital pada umumnya. */
  function aturPoi() {
    const tampil = keadaan.tampil.tempat && peta.getZoom() >= 16;
    if (tampil && !peta.hasLayer(grupPoi)) grupPoi.addTo(peta);
    if (!tampil && peta.hasLayer(grupPoi)) grupPoi.remove();
  }

  // ---------- Tempat tersimpan milik pengguna ----------
  const ikonSimpanan = divIkon(
    `<span class="penanda-simpanan" aria-hidden="true">${ikon('simpan', 13).isi}</span>`,
    24,
  );
  const tempatTersimpan = (): Tempat[] =>
    simpanan.get().tempatKu.map((x) => ({
      nama: x.nama,
      jenis: 'simpanan' as const,
      posisi: x.posisi,
      alamat: x.catatan || undefined,
      simpananId: x.id,
    }));
  function gambarSimpanan() {
    grupSimpanan.clearLayers();
    for (const x of tempatTersimpan())
      L.marker(x.posisi, { icon: ikonSimpanan, title: x.nama, keyboard: false, zIndexOffset: 500 })
        .bindTooltip(escape(x.nama), { direction: 'top', offset: [0, -12] })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (!nav) pilihTempat(keTitikTempat(x));
        })
        .addTo(grupSimpanan);
  }

  function gambarRawan() {
    grupRawan.clearLayers();
    if (!keadaan.tampil.rawan) return;
    for (const x of semuaTitik.filter((y) => y.moda.includes(keadaan.moda)))
      L.marker(x.posisi, { icon: ikonRawan(x.tingkat), title: x.nama, alt: x.nama, keyboard: false })
        .bindPopup(`<strong>${escape(x.nama)}</strong><br>${escape(x.masalah)}<br><em>${escape(x.saran)}</em>`)
        .addTo(grupRawan);
  }

  // ---------- Pin, rute ----------
  function gambarPin() {
    grupPin.clearLayers();
    if (keadaan.mode === 'tempat' && keadaan.tempat) {
      const j = keadaan.tempat.jenis ?? 'pin';
      L.marker(keadaan.tempat.posisi, { icon: ikonPin(IKON_JENIS[j]), keyboard: false, zIndexOffset: 1000 })
        .bindTooltip(escape(keadaan.tempat.nama), {
          direction: 'top',
          offset: [0, -40],
          permanent: true,
          className: 'label-pilih',
        })
        .addTo(grupPin);
    }
    if (keadaan.mode === 'arah') {
      if (keadaan.ke)
        L.marker(keadaan.ke.posisi, {
          icon: ikonPin(keadaan.ke.sekolahId ? 'sekolah' : 'tiba'),
          draggable: true,
          keyboard: false,
          zIndexOffset: 1000,
          title: 'Tujuan',
        })
          .on('dragend', (e) => geserTitik('ke', (e.target as L.Marker).getLatLng()))
          .addTo(grupPin);
      if (keadaan.dari)
        L.marker(keadaan.dari.posisi, { icon: ikonDari, draggable: true, keyboard: false, title: 'Titik berangkat' })
          .on('dragend', (e) => geserTitik('dari', (e.target as L.Marker).getLatLng()))
          .addTo(grupPin);
    }
  }

  function geserTitik(kolom: Kolom, p: L.LatLng) {
    const posisi: LatLon = [p.lat, p.lng];
    keadaan[kolom] = { nama: alamat(posisi), posisi };
    hitungRute(false);
  }

  function gambarGarisRute(geser: boolean) {
    grupRute.clearLayers();
    if (!hasil || !keadaan.dari || !keadaan.ke) return;
    L.polyline(
      hasil.segmen.map((sg) => sg.c),
      { color: '#ffffff', weight: 10, opacity: 0.95, lineCap: 'round', lineJoin: 'round', interactive: false },
    ).addTo(grupRute);
    for (const sg of hasil.segmen)
      L.polyline(sg.c, {
        color: sg.status === 'aman' ? '#23794b' : '#e9b63b',
        weight: 6,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: sg.status === 'waspada' ? '1 10' : undefined,
        interactive: false,
      }).addTo(grupRute);
    // Garis putus-putus dari titik yang dipilih ke jalan terdekat, seperti aplikasi peta pada umumnya.
    for (const [x, z] of [
      [keadaan.dari.posisi, hasil.awal],
      [hasil.akhir, keadaan.ke.posisi],
    ] as [LatLon, LatLon][])
      L.polyline([x, z], { color: '#5f6d68', weight: 3, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(
        grupRute,
      );
    for (const p of hasil.penyeberangan)
      if (p.jenis !== 'zebra')
        L.marker(p.posisi, {
          icon: ikonRawan(p.jenis === 'tanpa-zebra' ? 'bahaya' : 'waspada'),
          keyboard: false,
          interactive: false,
        }).addTo(grupRute);
    if (geser)
      peta.flyToBounds(L.latLngBounds(hasil.segmen.flatMap((sg) => sg.c)).pad(0.12), {
        duration: 0.6,
        paddingTopLeft: geserKiri(),
      });
  }

  function hitungRute(geser = true) {
    hasil = null;
    keadaan.pratinjau = null;
    diLuar = false;
    const { dari, ke, moda } = keadaan;
    const nomor = ++urutanRute;
    menghitung = keadaan.mode === 'arah' && !!dari && !!ke;
    gambarGarisRute(geser);
    gambarPin();
    tampilPanel();
    if (!menghitung || !dari || !ke) return;
    // Ubin jalan di sekitar kedua titik dimuat dulu; hasil yang sudah usang (titik berubah) diabaikan.
    void (async () => {
      let h: HasilRute | null = null;
      let luar = false;
      try {
        luar = !(await jaringan.tersedia(dari.posisi)) || !(await jaringan.tersedia(ke.posisi));
        if (!luar) h = await jaringan.rute(dari.posisi, ke.posisi, moda, ke.nama);
      } catch {
        toast('Data jalan tidak bisa dimuat. Periksa sambungan lalu coba lagi.');
      }
      if (nomor !== urutanRute) return;
      menghitung = false;
      hasil = h;
      diLuar = luar;
      gambarGarisRute(geser);
      gambarPin();
      tampilPanel();
      if (mulaiOtomatis) {
        mulaiOtomatis = false;
        if (h) void mulaiNavigasi(false);
      }
    })();
  }

  // ---------- Panel ----------
  function barisSaran(t: Tempat | { khusus: 'lokasi' | 'peta' }, i: number, aktif: number) {
    if ('khusus' in t)
      return html`<li>
        <button class="baris-saran ${i === aktif ? 'aktif' : ''}" data-saran="${i}" role="option">
          <span class="saran-ikon khusus">${ikon(t.khusus === 'lokasi' ? 'lokasi' : 'pin', 16)}</span>
          <span class="saran-teks"
            ><strong>${t.khusus === 'lokasi' ? 'Lokasi saya' : 'Pilih di peta'}</strong
            ><span>${t.khusus === 'lokasi' ? 'Pakai lokasi perangkat ini' : 'Ketuk titik mana saja di peta'}</span></span
          >
        </button>
      </li>`;
    return html`<li>
      <button class="baris-saran ${i === aktif ? 'aktif' : ''}" data-saran="${i}" role="option">
        <span class="saran-ikon j-${t.jenis}">${ikon(IKON_JENIS[t.jenis], 16)}</span>
        <span class="saran-teks"
          ><strong>${t.nama}</strong
          ><span>${t.jenis === 'simpanan' ? (t.alamat ?? NAMA_JENIS.simpanan) : NAMA_JENIS[t.jenis]}${t.desa ? `, ${t.desa}` : ''}</span></span
        >
      </button>
    </li>`;
  }

  const kotakCari = () => html`<div class="kotak-cari" role="combobox" aria-expanded="false" aria-haspopup="listbox">
      ${ikon('cari', 18)}
      <label class="sr" for="cari-tempat">Cari sekolah, toko, jalan, atau desa</label>
      <input
        id="cari-tempat"
        data-input="cari"
        type="search"
        placeholder="Cari sekolah, toko, jalan, atau desa"
        autocomplete="off"
        value="${keadaan.mode === 'tempat' ? (keadaan.tempat?.nama ?? '') : ''}"
      />
      ${
        keadaan.mode === 'tempat'
          ? html`<button class="tombol-ikon" data-tutup-tempat aria-label="Tutup">${ikon('tutup', 16)}</button>`
          : html`<button class="tombol-ikon arah" data-buka-arah aria-label="Petunjuk arah">${ikon('rute', 18)}</button>`
      }
    </div>
    <ul role="listbox" class="daftar-saran" data-saran-untuk="cari" hidden></ul>`;

  const saringan = () => html`<div class="baris-filter" role="group" aria-label="Saring sekolah">
    ${(['smp', 'sma', 'sd'] as Jenjang[]).map(
      (j) =>
        html`<button
          class="chip"
          data-jenjang="${j}"
          aria-pressed="${simpanan.get().jenjangPeta.includes(j)}"
          aria-label="${NAMA_JENJANG[j]}"
        >
          ${SINGKAT_JENJANG[j]}
        </button>`,
    )}
    <button class="chip" data-hanya-caringin aria-pressed="${keadaan.hanyaCaringin}">Kec. Caringin</button>
  </div>`;

  function panelJelajah() {
    const jumlah = sekolahTerlihat().length;
    return html`${kotakCari()} ${saringan()}
      <div class="kartu-panel ringkas">
        <p class="panel-petunjuk">
          ${ikon('info', 16)}
          <span
            >Cari tempat, ketuk ikon sekolah, atau ketuk peta untuk menjatuhkan pin.
            <strong>${jumlah}</strong> sekolah ditampilkan.</span
          >
        </p>
      </div>`;
  }

  function panelTempat() {
    const tp = keadaan.tempat!;
    const x = tp.sekolahId ? sekolah.find((y) => y.id === tp.sekolahId) : undefined;
    return html`${kotakCari()}
      <div class="kartu-panel" role="region" aria-label="Keterangan tempat">
        <div class="kartu-tempat">
          <div class="tempat-kepala">
            <div>
              <p class="tempat-jenis">${tp.jenis === 'pin' ? 'Titik dipilih' : NAMA_JENIS[tp.jenis ?? 'jalan']}</p>
              <h2>${tp.jenis === 'pin' ? alamatLengkap(tp.posisi).utama : tp.nama}</h2>
            </div>
            <button class="tombol-ikon tutup-kartu" data-tutup-tempat aria-label="Tutup keterangan tempat">
              ${ikon('tutup', 18)}
            </button>
          </div>
          <div class="tempat-alamat">
            ${ikon('pin', 16)}
            <span
              >${tp.jenis !== 'pin' && tp.jenis !== 'jalan' ? html`<strong>${alamatLengkap(tp.posisi).utama}</strong><br />` : ''}${alamatLengkap(tp.posisi).lengkap}</span
            >
          </div>
          ${
            tp.alamat
              ? html`<p class="tempat-catatan">
                ${ikon(tp.simpananId ? 'beranda' : 'info', 16)}<span>${tp.alamat}</span>
              </p>`
              : ''
          }
          <p class="tempat-koordinat">${tp.posisi[0].toFixed(5)}, ${tp.posisi[1].toFixed(5)}</p>
          ${
            tp.sumber === 1
              ? html`<p class="catatan-panel">
                Data tempat dari Overture Maps. Tempat usaha bisa sudah tutup atau pindah, cek ulang di lapangan.
              </p>`
              : ''
          }
          ${
            keadaan.menyimpan
              ? html`<form class="form-simpan" data-form-simpan>
                <label class="isian"
                  ><span>Nama tempat</span
                  ><input name="nama" required maxlength="60" value="${tp.jenis === 'pin' ? '' : tp.nama}"
                    placeholder="Contoh: Rumah"
                /></label>
                <label class="isian"
                  ><span>Detail alamat (blok, nomor, RT/RW)</span
                  ><input
                    name="catatan"
                    maxlength="120"
                    value="${tp.simpananId ? (tp.alamat ?? '') : ''}"
                    placeholder="Contoh: Perum Griya Blok C No. 5, RT 02/RW 03"
                /></label>
                <p class="catatan-panel">Hanya disimpan di perangkat ini, tidak dikirim ke mana pun.</p>
                <div class="baris-tombol">
                  <button type="button" class="tombol" data-batal-simpan>Batal</button>
                  <button type="submit" class="tombol hijau">Simpan</button>
                </div>
              </form>`
              : ''
          }
          ${
            x
              ? html`<div class="baris-lencana">
                  ${x.jenjang.map(
                    (j) =>
                      html`<span class="lencana ${WARNA_JENJANG[j] === 'abu' ? '' : WARNA_JENJANG[j]}"
                        >${NAMA_JENJANG[j]}</span
                      >`,
                  )}
                  ${x.jarakRaya <= 100 ? html`<span class="lencana kuning">Dekat Jalan Raya</span>` : ''}
                  ${x.caringin ? '' : html`<span class="lencana">Luar Kec. Caringin</span>`}
                </div>
                <dl class="info-sekolah">
                  <div><dt>Ke Jalan Raya</dt><dd>${formatJarak(x.jarakRaya)}</dd></div>
                  <div><dt>Jenjang</dt><dd>${x.jenjang.length > 1 ? 'Gabungan' : NAMA_JENJANG[x.jenjang[0]!]}</dd></div>
                </dl>
                ${x.sumber ? html`<p class="catatan-panel">Lokasi dari data sekolah. Cek ulang di lapangan.</p>` : ''}`
              : ''
          }
          ${
            x?.belumDipetakan
              ? html`<p class="peringatan-rute bahaya">
                  ${ikon('peringatan', 16)}
                  <span
                    >Lokasi sekolah ini belum dipetakan, jadi belum bisa dibuatkan rute. Alamat resmi: ${x.alamat}
                    (NPSN ${x.npsn}). Penanda hanya menunjukkan perkiraan wilayahnya.</span
                  >
                </p>
                <div class="aksi-tempat satu">
                  <button class="aksi-bulat" data-dekati><span>${ikon('pin', 20)}</span>Lihat perkiraan wilayah</button>
                </div>`
              : ''
          }
          <div class="aksi-tempat" ${x?.belumDipetakan ? 'hidden' : ''}>
            <button class="aksi-bulat utama" data-rute-ke>
              <span>${ikon('rute', 20)}</span>Rute
            </button>
            <button class="aksi-bulat" data-mulai-ke aria-label="Mulai navigasi dari lokasi saya ke sini">
              <span>${ikon('lurus', 20)}</span>Mulai
            </button>
            ${
              tp.simpananId
                ? html`<button class="aksi-bulat" data-ubah-simpanan>
                    <span>${ikon('simpan', 20)}</span>Ubah
                  </button>
                  <button class="aksi-bulat" data-hapus-simpanan>
                    <span>${ikon('lepas', 20)}</span>Hapus
                  </button>`
                : html`<button class="aksi-bulat" data-simpan-tempat aria-expanded="${keadaan.menyimpan}">
                  <span>${ikon('simpan', 20)}</span>Simpan
                </button>`
            }
            <button class="aksi-bulat" data-berangkat-dari>
              <span>${ikon('titik', 20)}</span>Berangkat dari sini
            </button>
          </div>
        </div>
      </div>`;
  }

  function kolomArah(kolom: Kolom) {
    const t = keadaan[kolom];
    const label = kolom === 'dari' ? 'Titik berangkat' : 'Tujuan';
    return html`<div class="kolom-arah ${keadaan.pilihDiPeta === kolom ? 'memilih' : ''}">
        <span class="kolom-tanda ${kolom}">${kolom === 'ke' ? ikon('pin', 14) : ''}</span>
        <label class="sr" for="kolom-${kolom}">${label}</label>
        <input
          id="kolom-${kolom}"
          data-input="${kolom}"
          type="search"
          autocomplete="off"
          placeholder="${kolom === 'dari' ? 'Pilih titik berangkat' : 'Pilih tujuan'}"
          value="${t?.nama ?? ''}"
        />
      </div>
      <ul role="listbox" class="daftar-saran" data-saran-untuk="${kolom}" hidden></ul>`;
  }

  function panelArah() {
    const kepala = html`<div class="kartu-panel arah">
      <div class="arah-atas">
        <button class="tombol-ikon" data-tutup-arah aria-label="Tutup petunjuk arah">${ikon('kembali', 18)}</button>
        <div class="segmen" role="group" aria-label="Cara berangkat">
          <button data-moda="pejalan" aria-pressed="${keadaan.moda === 'pejalan'}" aria-label="Jalan kaki">
            ${ikon('pejalan', 18)} Jalan kaki
          </button>
          <button data-moda="sepeda" aria-pressed="${keadaan.moda === 'sepeda'}" aria-label="Sepeda">
            ${ikon('sepeda', 18)} Sepeda
          </button>
        </div>
      </div>
      <div class="dari-ke-isian">
        <div class="kolom-kolom">${kolomArah('dari')} ${kolomArah('ke')}</div>
        <button class="tombol-ikon" data-tukar aria-label="Tukar titik berangkat dan tujuan">
          ${ikon('tukar', 18)}
        </button>
      </div>
      ${
        keadaan.pilihDiPeta
          ? html`<p class="banner-pilih">
            ${ikon('pin', 16)}
            <span>Ketuk peta untuk memilih ${keadaan.pilihDiPeta === 'dari' ? 'titik berangkat' : 'tujuan'}.</span>
            <button class="tombol kecil" data-batal-pilih>Batal</button>
          </p>`
          : ''
      }`;
    if (!keadaan.dari || !keadaan.ke)
      return html`${kepala}
        <p class="panel-petunjuk">
          ${ikon('info', 16)}
          <span>Ketik alamat, pilih "Lokasi saya", atau ketuk peta untuk mengisi titik berangkat dan tujuan.</span>
        </p>
      </div>`;
    if (!hasil && menghitung)
      return html`${kepala}
        <p class="panel-petunjuk" role="status">${ikon('rute', 16)} <span>Menghitung rute…</span></p>
      </div>`;
    if (!hasil)
      return html`${kepala}
        <p class="pemberitahuan">
          ${
            diLuar
              ? 'Rute hanya tersedia di Provinsi Jawa Barat. Pilih titik berangkat dan tujuan di dalam Jawa Barat.'
              : 'Rute tidak ditemukan. Pilih titik yang lebih dekat ke jalan.'
          }
        </p>
      </div>`;
    const bahaya = hasil.penyeberangan.filter((p) => p.jenis === 'tanpa-zebra').length;
    if (keadaan.pratinjau !== null) {
      const i = keadaan.pratinjau;
      const p = hasil.petunjuk[i]!;
      return html`${kepala}
        <div class="pratinjau">
          <div class="pratinjau-langkah j-${p.jenis}">
            <span class="petunjuk-ikon besar">${ikon(IKON_PETUNJUK[p.jenis], 22)}</span>
            <div>
              <p class="pratinjau-teks">${p.teks}</p>
              <p class="kecil-redup">${p.jarak >= 10 ? `Lalu ${formatJarak(p.jarak)}` : ''}</p>
            </div>
          </div>
          <div class="pratinjau-kendali">
            <button class="tombol ikon-saja" data-langkah="-1" aria-label="Langkah sebelumnya" ${i === 0 ? 'disabled' : ''}>
              ${ikon('mundur', 18)}
            </button>
            <span>Langkah ${i + 1} dari ${hasil.petunjuk.length}</span>
            <button
              class="tombol ikon-saja"
              data-langkah="1"
              aria-label="Langkah berikutnya"
              ${i === hasil.petunjuk.length - 1 ? 'disabled' : ''}
            >
              ${ikon('lanjut', 18)}
            </button>
          </div>
          <button class="tombol" data-tutup-pratinjau>Lihat semua langkah</button>
        </div>
      </div>`;
    }
    return html`${kepala}
      <div class="hasil-rute">
        <div class="ringkasan-rute">
          <strong>${hasil.menit} menit</strong>
          <span>${formatJarak(hasil.jarak)} ${keadaan.moda === 'pejalan' ? 'jalan kaki' : 'bersepeda'}</span>
          <span class="lencana ${hasil.persenTenang >= 90 ? 'hijau' : 'kuning'}"
            >${hasil.persenTenang}% jalan tenang</span
          >
        </div>
        ${
          bahaya
            ? html`<p class="peringatan-rute bahaya">
              ${ikon('peringatan', 16)}
              <span
                >${bahaya} kali menyeberang Jalan Raya tanpa zebra cross. Menyeberanglah bersama orang dewasa, atau
                geser titik berangkat.</span
              >
            </p>`
            : hasil.persenTenang === 100
              ? html`<p class="peringatan-rute aman">${ikon('aman', 16)} <span>Rute tidak melewati Jalan Raya.</span></p>`
              : ''
        }
        <div class="aksi-rute">
          <button class="tombol hijau" data-mulai-navigasi>${ikon('lurus', 16)} Mulai navigasi</button>
          <button class="tombol" data-mulai-pratinjau>${ikon('putar', 16)} Pratinjau</button>
          <button class="tombol" data-simulasi>${ikon('pejalan', 16)} Simulasi</button>
        </div>
      </div>
      <ol role="list" class="petunjuk">
        ${hasil.petunjuk.map(
          (p, i) => html`<li>
            <button class="baris-petunjuk j-${p.jenis}" data-petunjuk="${i}">
              <span class="petunjuk-ikon">${ikon(IKON_PETUNJUK[p.jenis], 16)}</span>
              <span class="petunjuk-teks">${p.teks}</span>
              <span class="petunjuk-jarak">${p.jarak >= 10 ? formatJarak(p.jarak) : ''}</span>
            </button>
          </li>`,
        )}
      </ol>
    </div>`;
  }

  function tampilPanel() {
    elPanel.dataset['keadaan'] = keadaan.mode;
    pasang(
      elPanel,
      keadaan.mode === 'arah'
        ? panelArah()
        : keadaan.mode === 'tempat' && keadaan.tempat
          ? panelTempat()
          : panelJelajah(),
    );
    elPeta.classList.toggle('pilih-titik', keadaan.pilihDiPeta !== null);
  }

  // ---------- Saran otomatis ----------
  let saran: (Tempat | { khusus: 'lokasi' | 'peta' })[] = [];
  let saranAktif = -1;
  let inputAktif: HTMLInputElement | null = null;

  function perbaruiSaran(el: HTMLInputElement) {
    inputAktif = el;
    const untuk = el.dataset['input']!;
    const daftar = elPanel.querySelector<HTMLElement>(`[data-saran-untuk="${untuk}"]`)!;
    const kueri = el.value.trim();
    const pusat = peta.getCenter();
    const milik = tempatTersimpan();
    const temuMilik = kueri ? cariTempat(bangunIndeks(milik), kueri, 3) : untuk === 'cari' ? milik.slice(0, 5) : [];
    const temu = [
      ...temuMilik,
      ...(indeks ? cariTempat(indeks, kueri, 8 - temuMilik.length, [pusat.lat, pusat.lng]) : []),
    ];
    saran = untuk === 'cari' ? temu : [{ khusus: 'lokasi' }, { khusus: 'peta' }, ...temu];
    saranAktif = kueri && temu.length ? (untuk === 'cari' ? 0 : 2) : -1;
    const kosong = kueri && !temu.length;
    pasang(
      daftar,
      html`${saran.map((x, i) => barisSaran(x, i, saranAktif))}
      ${kosong ? html`<li class="saran-kosong">Tidak ada tempat bernama "${kueri}". Coba kata lain.</li>` : ''}`,
    );
    daftar.hidden = !saran.length && !kosong;
    el.closest('.kotak-cari')?.setAttribute('aria-expanded', String(!daftar.hidden));
  }

  function tutupSaran() {
    elPanel.querySelectorAll<HTMLElement>('.daftar-saran').forEach((d) => (d.hidden = true));
    saran = [];
    inputAktif = null;
  }

  function pilihSaran(i: number) {
    const x = saran[i];
    const untuk = (inputAktif?.dataset['input'] ?? 'cari') as 'cari' | Kolom;
    if (!x) return;
    tutupSaran();
    if ('khusus' in x) {
      if (x.khusus === 'lokasi') pakaiLokasi(untuk === 'cari' ? 'dari' : untuk);
      else {
        keadaan.pilihDiPeta = untuk === 'cari' ? 'dari' : untuk;
        tampilPanel();
      }
      return;
    }
    const { jenis, ...titik } = keTitikTempat(x);
    if (untuk === 'cari') pilihTempat({ ...titik, jenis });
    else {
      keadaan[untuk] = titik;
      hitungRute();
    }
  }

  // ---------- Tindakan ----------
  const kurangGerak = () =>
    document.documentElement.dataset['gerak'] === 'kurang' || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Zoom ke tempat yang dipilih seperti Google Maps: peta terbang ke tempat itu, lalu tempatnya diletakkan di tengah
   * bagian peta yang tidak tertutup kartu keterangan (kanan kartu di layar lebar, di atas kartu di layar sempit).
   */
  function fokusKe(p: LatLon, animasi = true) {
    const z = Math.max(peta.getZoom(), ZOOM_FOKUS);
    const kotakPeta = elPeta.getBoundingClientRect();
    const kartu = elPanel.querySelector('.kartu-panel')?.getBoundingClientRect();
    const cari = elPanel.querySelector('.kotak-cari')?.getBoundingClientRect();
    let x = kotakPeta.width / 2;
    let y = kotakPeta.height / 2;
    if (kartu && kartu.width) {
      if (lebar()) x = (kartu.right - kotakPeta.left + kotakPeta.width) / 2;
      else {
        const atas = cari ? cari.bottom - kotakPeta.top : 0;
        y = Math.max(atas + 40, (atas + kartu.top - kotakPeta.top) / 2);
      }
    }
    const geser = L.point(x - kotakPeta.width / 2, y - kotakPeta.height / 2);
    const pusat = peta.unproject(peta.project(p, z).subtract(geser), z);
    if (animasi && !kurangGerak()) peta.flyTo(pusat, z, { duration: 1.1, easeLinearity: 0.2 });
    else peta.setView(pusat, z, { animate: false });
  }

  /** Kembali ke tampilan awal peta: seluruh Kecamatan Caringin. */
  function kembaliKeCaringin() {
    if (!batasKec.length) return;
    const batas = L.latLngBounds(titikDari(batasKec));
    if (kurangGerak()) peta.fitBounds(batas, { paddingTopLeft: geserKiri(), animate: false });
    else peta.flyToBounds(batas, { duration: 0.9, paddingTopLeft: geserKiri() });
  }

  function pilihTempat(tp: Titik & { jenis?: JenisTempat | 'pin' }) {
    keadaan.mode = 'tempat';
    keadaan.tempat = tp;
    keadaan.menyimpan = false;
    if (tp.sekolahId) simpanan.ubah({ sekolahKu: tp.sekolahId });
    gambarPin();
    tampilPanel();
    fokusKe(tp.posisi);
  }

  function bukaArah(isi: Partial<Record<Kolom, Titik | null>>) {
    keadaan.mode = 'arah';
    keadaan.pilihDiPeta = null;
    if ('dari' in isi) keadaan.dari = isi.dari ?? null;
    if ('ke' in isi) keadaan.ke = isi.ke ?? null;
    hitungRute();
    if (!keadaan.dari || !keadaan.ke)
      requestAnimationFrame(() =>
        elPanel.querySelector<HTMLInputElement>(`#kolom-${keadaan.dari ? 'ke' : 'dari'}`)?.focus(),
      );
  }

  function pakaiLokasi(kolom: Kolom | null) {
    if (!('geolocation' in navigator)) {
      mulaiOtomatis = false;
      toast('Perangkat ini tidak bisa membaca lokasi. Ketuk peta untuk memilih titik.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: LatLon = [pos.coords.latitude, pos.coords.longitude];
        if (!BATAS_JABAR.contains(p)) {
          mulaiOtomatis = false;
          toast('Lokasimu di luar wilayah peta. Ketuk peta untuk memilih titik.');
          return;
        }
        lokasiSaya = p;
        if (kolom) {
          keadaan[kolom] = { nama: 'Lokasi saya', posisi: p };
          if (keadaan.mode !== 'arah') bukaArah({});
          else hitungRute();
        } else peta.flyTo(p, 17, { duration: 0.6 });
      },
      () => {
        mulaiOtomatis = false;
        toast('Lokasi tidak bisa dibaca. Izinkan akses lokasi atau ketuk peta.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function tutupPopover() {
    wadah.querySelectorAll<HTMLElement>('[data-popover]').forEach((p) => (p.hidden = true));
    wadah.querySelectorAll('[data-buka]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  }

  function tampilkanLangkah(i: number) {
    if (!hasil) return;
    keadaan.pratinjau = Math.max(0, Math.min(hasil.petunjuk.length - 1, i));
    const p = hasil.petunjuk[keadaan.pratinjau]!;
    grupRute.eachLayer((l) => {
      if ((l as L.Marker & { _langkah?: boolean })._langkah) grupRute.removeLayer(l);
    });
    const m = L.marker(p.posisi, { icon: ikonLangkah, interactive: false, keyboard: false }) as L.Marker & {
      _langkah?: boolean;
    };
    m._langkah = true;
    m.addTo(grupRute);
    peta.flyTo(p.posisi, 18, { duration: 0.5 });
    tampilPanel();
  }

  // ---------- Navigasi realtime ----------
  interface Navigasi {
    rute: RuteNavigasi;
    simulasi: boolean;
    pantau: number | null;
    detak: number | null;
    jarakSimulasi: number;
    posisi: LatLon | null;
    arah: number;
    suara: boolean;
    ikuti: boolean;
    diumumkan: number;
    dekatDiumumkan: number;
    keluar: number;
    penanda: L.Marker | null;
    kunciLayar: { release(): Promise<void> } | null;
    status: StatusNavigasi | null;
  }
  let nav: Navigasi | null = null;
  const elNavAtas = wadah.querySelector<HTMLElement>('[data-nav-atas]')!;
  const elNavBawah = wadah.querySelector<HTMLElement>('[data-nav-bawah]')!;
  const KECEPATAN_DETIK = { pejalan: 1.25, sepeda: 4 };

  function ucapkan(teks: string) {
    if (!nav?.suara || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(teks);
    u.lang = 'id-ID';
    u.rate = 1;
    speechSynthesis.speak(u);
  }

  const ikonPosisi = (arah: number) =>
    divIkon(`<span class="penanda-posisi" style="--arah:${arah}deg" aria-hidden="true"><i></i></span>`, 36);

  function tampilNavigasi() {
    if (!nav || !hasil || !nav.status) return;
    const st = nav.status;
    const p = hasil.petunjuk[st.langkah]!;
    const menit = Math.max(1, Math.round(st.sisaJarak / (KECEPATAN_DETIK[keadaan.moda] * 60)));
    pasang(
      elNavAtas,
      html`<div class="nav-kartu j-${p.jenis}">
        <span class="nav-ikon">${ikon(IKON_PETUNJUK[p.jenis], 30)}</span>
        <div>
          <p class="nav-jarak">${p.jenis === 'tiba' && st.jarakKeLangkah < 30 ? 'Hampir sampai' : `${formatJarak(st.jarakKeLangkah)} lagi`}</p>
          <p class="nav-teks">${p.teks}</p>
        </div>
      </div>
      ${
        hasil.petunjuk[st.langkah + 1] && p.jenis !== 'tiba'
          ? html`<p class="nav-lalu">Lalu: ${hasil.petunjuk[st.langkah + 1]!.teks}</p>`
          : ''
      }`,
    );
    pasang(
      elNavBawah,
      html`<div class="nav-ringkas">
          <strong>${menit} menit</strong>
          <span>${formatJarak(st.sisaJarak)} lagi${nav.simulasi ? ', simulasi' : ''}</span>
        </div>
        <button class="tombol-ikon" data-suara aria-pressed="${nav.suara}" aria-label="${nav.suara ? 'Matikan suara' : 'Nyalakan suara'}">
          ${ikon(nav.suara ? 'suara' : 'bisu', 20)}
        </button>
        ${nav.ikuti ? '' : html`<button class="tombol kecil" data-ikuti>${ikon('lokasi', 16)} Ikuti</button>`}
        <button class="tombol merah kecil" data-henti-navigasi>Selesai</button>`,
    );
  }

  function perbaruiNavigasi(p: LatLon) {
    if (!nav || !hasil || !keadaan.ke) return;
    if (nav.posisi && Math.hypot(p[0] - nav.posisi[0], p[1] - nav.posisi[1]) > 0.000005)
      nav.arah = arahGerak(nav.posisi, p);
    nav.posisi = p;
    lokasiSaya = p;
    const st = statusNavigasi(nav.rute, p, keadaan.ke.posisi);
    nav.status = st;
    if (!nav.penanda)
      nav.penanda = L.marker(p, {
        icon: ikonPosisi(nav.arah),
        keyboard: false,
        interactive: false,
        zIndexOffset: 2000,
      }).addTo(peta);
    else {
      nav.penanda.setLatLng(p);
      nav.penanda.setIcon(ikonPosisi(nav.arah));
    }
    if (nav.ikuti) peta.setView(p, Math.max(peta.getZoom(), 17.5), { animate: true });

    if (st.tiba) {
      ucapkan(`Kamu sudah tiba di ${keadaan.ke.nama}.`);
      const tujuan = keadaan.ke.nama;
      hentikanNavigasi();
      toast(`Tiba di ${tujuan}`);
      return;
    }
    // Keluar jalur dua kali berturut-turut: hitung ulang dari posisi sekarang.
    if (st.keluarJalur && !nav.simulasi) {
      nav.keluar++;
      if (nav.keluar === 2) {
        const ke = keadaan.ke;
        void jaringan.rute(p, ke.posisi, keadaan.moda, ke.nama).then((baru) => {
          if (!nav || !baru || keadaan.ke !== ke) return;
          {
            keadaan.dari = { nama: 'Lokasi saya', posisi: p };
            hasil = baru;
            nav.rute = siapkanNavigasi(baru);
            nav.diumumkan = -1;
            nav.keluar = 0;
            gambarGarisRute(false);
            ucapkan('Rute dihitung ulang.');
          }
        });
      }
    } else nav.keluar = 0;

    const petunjuk = hasil.petunjuk[st.langkah]!;
    if (nav.diumumkan !== st.langkah) {
      nav.diumumkan = st.langkah;
      nav.dekatDiumumkan = -1;
      ucapkan(
        `${petunjuk.jenis === 'tiba' ? '' : `Dalam ${formatJarak(st.jarakKeLangkah).replace(' m', ' meter').replace(' km', ' kilometer')}, `}${petunjuk.teks}`,
      );
    } else if (st.jarakKeLangkah < 30 && nav.dekatDiumumkan !== st.langkah && petunjuk.jenis !== 'tiba') {
      nav.dekatDiumumkan = st.langkah;
      ucapkan(`Sekarang, ${petunjuk.teks}`);
    }
    tampilNavigasi();
  }

  async function mulaiNavigasi(simulasi: boolean) {
    if (!hasil || !keadaan.ke) return;
    nav = {
      rute: siapkanNavigasi(hasil),
      simulasi,
      pantau: null,
      detak: null,
      jarakSimulasi: 0,
      posisi: null,
      arah: 0,
      suara: 'speechSynthesis' in window,
      ikuti: true,
      diumumkan: -1,
      dekatDiumumkan: -1,
      keluar: 0,
      penanda: null,
      kunciLayar: null,
      status: null,
    };
    elPanel.hidden = true;
    elNavAtas.hidden = false;
    elNavBawah.hidden = false;
    wadah.querySelector('.layar-peta')!.classList.add('sedang-navigasi');
    try {
      const kunci = (
        navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }
      ).wakeLock;
      if (kunci) nav.kunciLayar = await kunci.request('screen');
    } catch {
      // Layar boleh tetap mati sendiri bila perangkat tidak mengizinkan.
    }
    if (simulasi) {
      const awal = nav;
      awal.detak = window.setInterval(() => {
        if (!nav) return;
        nav.jarakSimulasi += KECEPATAN_DETIK[keadaan.moda] * 4;
        perbaruiNavigasi(titikPadaJarak(nav.rute, Math.min(nav.jarakSimulasi, nav.rute.total)));
      }, 1000);
      perbaruiNavigasi(titikPadaJarak(nav.rute, 0));
    } else if ('geolocation' in navigator) {
      nav.pantau = navigator.geolocation.watchPosition(
        (pos) => perbaruiNavigasi([pos.coords.latitude, pos.coords.longitude]),
        () => {
          toast('Lokasi tidak bisa dibaca. Izinkan akses lokasi, atau coba Simulasi.');
          hentikanNavigasi();
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
      );
    } else {
      toast('Perangkat ini tidak punya GPS. Coba Simulasi.');
      hentikanNavigasi();
    }
  }

  function hentikanNavigasi() {
    if (!nav) return;
    if (nav.pantau !== null) navigator.geolocation.clearWatch(nav.pantau);
    if (nav.detak !== null) clearInterval(nav.detak);
    void nav.kunciLayar?.release().catch(() => undefined);
    nav.penanda?.remove();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    nav = null;
    elPanel.hidden = false;
    elNavAtas.hidden = true;
    elNavBawah.hidden = true;
    wadah.querySelector('.layar-peta')?.classList.remove('sedang-navigasi');
    tampilPanel();
  }

  peta.on('dragstart', () => {
    if (nav?.ikuti) {
      nav.ikuti = false;
      tampilNavigasi();
    }
  });

  // ---------- Peristiwa peta ----------
  peta.on('click', (e: L.LeafletMouseEvent) => {
    if (nav) return;
    tutupPopover();
    tutupSaran();
    const posisi: LatLon = [e.latlng.lat, e.latlng.lng];
    const titik: Titik = { nama: alamat(posisi), posisi };
    if (keadaan.mode === 'arah') {
      const kolom = keadaan.pilihDiPeta ?? (!keadaan.dari ? 'dari' : !keadaan.ke ? 'ke' : 'dari');
      keadaan[kolom] = titik;
      keadaan.pilihDiPeta = null;
      hitungRute();
    } else pilihTempat({ ...titik, nama: 'Titik dipilih', jenis: 'pin' });
  });
  peta.on('contextmenu', (e: L.LeafletMouseEvent) => {
    const posisi: LatLon = [e.latlng.lat, e.latlng.lng];
    const pilihan = sekolah.find((x) => x.id === simpanan.get().sekolahKu);
    bukaArah({ dari: { nama: alamat(posisi), posisi }, ke: keadaan.ke ?? (pilihan ? keTitikSekolah(pilihan) : null) });
  });
  const aturJarak = () => {
    elPeta.classList.toggle('jauh', peta.getZoom() < 14.5);
    elPeta.classList.toggle('sangat-jauh', peta.getZoom() < 9);
  };
  peta.on('zoomend', () => {
    aturLebarJalan();
    aturFasilitas();
    aturPoi();
    aturJarak();
  });
  aturJarak();

  // ---------- Peristiwa panel dan alat ----------
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el || !wadah.contains(el)) return;
    const d = el.dataset;
    if ('mulaiNavigasi' in d) void mulaiNavigasi(false);
    else if ('simulasi' in d) void mulaiNavigasi(true);
    else if ('hentiNavigasi' in d) hentikanNavigasi();
    else if ('suara' in d && nav) {
      nav.suara = !nav.suara;
      if (!nav.suara && 'speechSynthesis' in window) speechSynthesis.cancel();
      tampilNavigasi();
    } else if ('ikuti' in d && nav) {
      nav.ikuti = true;
      if (nav.posisi) peta.setView(nav.posisi, 18);
      tampilNavigasi();
    } else if (d['saran']) pilihSaran(Number(d['saran']));
    else if (d['buka']) {
      const p = wadah.querySelector<HTMLElement>(`[data-popover="${d['buka']}"]`)!;
      const buka = p.hidden;
      tutupPopover();
      p.hidden = !buka;
      el.setAttribute('aria-expanded', String(buka));
    } else if (d['lapisan']) {
      keadaan.lapisan = d['lapisan'] as Lapisan;
      gagalUbin = 0;
      aturLapisan();
    } else if (d['zoom']) peta.setZoom(peta.getZoom() + Number(d['zoom']));
    else if ('lokasiSaya' in d) pakaiLokasi(keadaan.mode === 'arah' && !keadaan.dari ? 'dari' : null);
    else if ('seluruh' in d && batasKec.length)
      peta.flyToBounds(L.latLngBounds(titikDari(batasKec)), { duration: 0.6, paddingTopLeft: geserKiri() });
    else if (d['jenjang']) {
      const j = d['jenjang'] as Jenjang;
      const kini = simpanan.get().jenjangPeta;
      const baru = kini.includes(j) ? kini.filter((x) => x !== j) : [...kini, j];
      simpanan.ubah({ jenjangPeta: baru });
      gambarSekolah();
      tampilPanel();
    } else if ('hanyaCaringin' in d) {
      keadaan.hanyaCaringin = !keadaan.hanyaCaringin;
      gambarSekolah();
      tampilPanel();
    } else if ('tutupTempat' in d) {
      keadaan.mode = 'jelajah';
      keadaan.tempat = null;
      keadaan.menyimpan = false;
      gambarPin();
      tampilPanel();
      kembaliKeCaringin();
      elPanel.querySelector<HTMLInputElement>('#cari-tempat')?.focus({ preventScroll: true });
    } else if ('bukaArah' in d) bukaArah({ dari: keadaan.dari, ke: keadaan.ke });
    else if ('ruteKe' in d && keadaan.tempat) {
      const { jenis: _j, ...tp } = keadaan.tempat;
      void _j;
      const tujuan = { ...tp, nama: tp.nama === 'Titik dipilih' ? alamat(tp.posisi) : tp.nama };
      bukaArah({ ke: tujuan, dari: keadaan.dari ?? (lokasiSaya ? { nama: 'Lokasi saya', posisi: lokasiSaya } : null) });
    } else if ('mulaiKe' in d && keadaan.tempat) {
      // Seperti tombol Mulai di Google Maps: rute dari lokasi saya ke tempat ini, lalu navigasi langsung berjalan.
      const { jenis: _j, ...tp } = keadaan.tempat;
      void _j;
      const tujuan = { ...tp, nama: tp.nama === 'Titik dipilih' ? alamat(tp.posisi) : tp.nama };
      mulaiOtomatis = true;
      if (lokasiSaya) bukaArah({ ke: tujuan, dari: { nama: 'Lokasi saya', posisi: lokasiSaya } });
      else {
        bukaArah({ ke: tujuan, dari: null });
        pakaiLokasi('dari');
      }
    } else if ('berangkatDari' in d && keadaan.tempat) {
      const { jenis: _j, ...tp } = keadaan.tempat;
      void _j;
      const pilihan = sekolah.find((x) => x.id === simpanan.get().sekolahKu);
      bukaArah({
        dari: { ...tp, nama: tp.nama === 'Titik dipilih' ? alamat(tp.posisi) : tp.nama },
        ke: keadaan.ke ?? (pilihan && pilihan.id !== tp.sekolahId ? keTitikSekolah(pilihan) : null),
      });
    } else if (('simpanTempat' in d || 'ubahSimpanan' in d) && keadaan.tempat) {
      keadaan.menyimpan = !keadaan.menyimpan;
      tampilPanel();
      if (keadaan.menyimpan) elPanel.querySelector<HTMLInputElement>('[data-form-simpan] input')?.focus();
    } else if ('batalSimpan' in d) {
      keadaan.menyimpan = false;
      tampilPanel();
    } else if ('hapusSimpanan' in d && keadaan.tempat?.simpananId) {
      const id = keadaan.tempat.simpananId;
      simpanan.ubah((k) => ({ tempatKu: k.tempatKu.filter((x) => x.id !== id) }));
      toast(`${keadaan.tempat.nama} dihapus dari tempat tersimpan.`);
      keadaan.mode = 'jelajah';
      keadaan.tempat = null;
      gambarSimpanan();
      gambarPin();
      tampilPanel();
    } else if ('dekati' in d && keadaan.tempat) peta.flyTo(keadaan.tempat.posisi, 18, { duration: 0.6 });
    else if ('tutupArah' in d) {
      mulaiOtomatis = false;
      keadaan.mode = keadaan.tempat ? 'tempat' : 'jelajah';
      keadaan.pilihDiPeta = null;
      grupRute.clearLayers();
      hasil = null;
      gambarPin();
      tampilPanel();
    } else if ('tukar' in d) {
      [keadaan.dari, keadaan.ke] = [keadaan.ke, keadaan.dari];
      hitungRute();
    } else if ('batalPilih' in d) {
      keadaan.pilihDiPeta = null;
      tampilPanel();
    } else if (d['moda']) {
      keadaan.moda = d['moda'] as Moda;
      gambarRawan();
      hitungRute(false);
    } else if ('mulaiPratinjau' in d) tampilkanLangkah(0);
    else if (d['langkah'] && keadaan.pratinjau !== null) tampilkanLangkah(keadaan.pratinjau + Number(d['langkah']));
    else if ('tutupPratinjau' in d) {
      keadaan.pratinjau = null;
      hitungRute();
    } else if (d['petunjuk']) tampilkanLangkah(Number(d['petunjuk']));
  });

  elPanel.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (!form.matches('[data-form-simpan]') || !keadaan.tempat) return;
    e.preventDefault();
    const isi = new FormData(form);
    const nama = String(isi.get('nama') ?? '').trim();
    const catatan = String(isi.get('catatan') ?? '').trim();
    if (!nama) return;
    const tp = keadaan.tempat;
    const id = tp.simpananId ?? `t${Date.now().toString(36)}`;
    const baru = { id, nama, catatan, posisi: [tp.posisi[0], tp.posisi[1]] as [number, number] };
    simpanan.ubah((k) => ({
      tempatKu: tp.simpananId ? k.tempatKu.map((x) => (x.id === id ? baru : x)) : [...k.tempatKu, baru],
    }));
    toast(`${nama} tersimpan. Cari namanya kapan saja di kotak cari.`);
    keadaan.menyimpan = false;
    keadaan.tempat = { nama, posisi: tp.posisi, alamat: catatan || undefined, simpananId: id, jenis: 'simpanan' };
    gambarSimpanan();
    gambarPin();
    tampilPanel();
  });

  elPanel.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLInputElement && el.dataset['input']) {
      el.select();
      perbaruiSaran(el);
    }
  });
  elPanel.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset['input']) perbaruiSaran(el);
  });
  elPanel.addEventListener('keydown', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.dataset['input']) return;
    const daftar = elPanel.querySelector<HTMLElement>(`[data-saran-untuk="${el.dataset['input']}"]`);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!saran.length) return;
      saranAktif = (saranAktif + (e.key === 'ArrowDown' ? 1 : -1) + saran.length) % saran.length;
      daftar?.querySelectorAll('.baris-saran').forEach((x, i) => x.classList.toggle('aktif', i === saranAktif));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (saranAktif >= 0) pilihSaran(saranAktif);
    } else if (e.key === 'Escape') {
      tutupSaran();
      el.blur();
    }
  });
  // Tutup saran bila fokus keluar dari panel (tunda sedikit supaya klik pada saran tetap tercatat).
  elPanel.addEventListener('focusout', () => {
    setTimeout(() => {
      if (!elPanel.contains(document.activeElement)) tutupSaran();
    }, 150);
  });

  wadah.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const k = el.dataset['tampil'] as keyof typeof keadaan.tampil | undefined;
    if (!k) return;
    keadaan.tampil[k] = el.checked;
    gambarDasar();
    gambarSekolah();
    gambarRawan();
    aturFasilitas();
    aturPoi();
  });

  const amatiTema = new MutationObserver(() => gambarDasar());
  peta.on('moveend', () => gambarDasar(false));
  amatiTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  void Promise.all([
    import('@data/peta/kecamatan.json'),
    import('@data/peta/sekolah.json'),
    import('@data/peta/fasilitas.json'),
    import('@data/peta/tempat.json'),
    import('@data/peta/wilayah.json'),
  ]).then(([j, sk, fs, tm, wl]) => {
    pencariAlamat = bangunPencariAlamat(wl.default as unknown as DataWilayah);
    batasKec = (j.default as unknown as { batas: number[][] }).batas.flat();
    sekolah = (sk.default as unknown as { sekolah: Sekolah[] }).sekolah;
    fasilitas = (fs.default as unknown as { fasilitas: typeof fasilitas }).fasilitas;
    const mentah = (tm.default as unknown as { tempat: { n: string; j: JenisTempat; p: number[]; d?: string }[] })
      .tempat;
    const tempat: Tempat[] = [
      ...sekolah.map((x) => ({
        nama: x.nama,
        jenis: 'sekolah' as const,
        posisi: x.posisi,
        sekolahId: x.id,
        desa: undefined as string | undefined,
      })),
      ...mentah.map((x) => ({ nama: x.n, jenis: x.j, posisi: [x.p[0]! / 1e5, x.p[1]! / 1e5] as LatLon, desa: x.d })),
    ];
    for (const x of tempat) x.desa = wilayahSingkat(x.posisi) ?? x.desa;
    tempatLokal = tempat;
    susunIndeks();
    gambarSimpanan();
    wadah.querySelector('[data-memuat]')?.remove();
    gambarSekolah();
    gambarFasilitas();
    gambarRawan();
    if (keadaan.mode === 'arah' && keadaan.dari && keadaan.ke) hitungRute();
    else if (keadaan.tempat) {
      gambarPin();
      tampilPanel();
      fokusKe(keadaan.tempat.posisi, false);
    } else peta.fitBounds(L.latLngBounds(titikDari(batasKec)), { paddingTopLeft: geserKiri(), animate: false });
    // Lapisan dasar digambar setelah posisi awal peta tetap, supaya tidak memuat ubin yang langsung ditinggalkan.
    dasarSiap = true;
    aturLapisan();
    tampilPanel();
    // Nama tempat se-Jawa Barat dimuat belakangan supaya peta cepat tampil.
    void import('@data/peta/jabar.json').then((jb) => {
      const d = jb.default as unknown as {
        batas: DataWilayah['wilayah'];
        tempat: { n: string; j: JenisTempat; p: number[]; d?: string }[];
      };
      pencariJabar = bangunPencariAlamat({ provinsi: 'Jawa Barat', wilayah: d.batas });
      desaJabar = d.tempat.filter((x) => x.j === 'desa');
      const lokal = new Set(tempatLokal.map((x) => x.nama.toLowerCase()));
      const luar = d.tempat
        .filter((x) => !(lokal.has(x.n.toLowerCase()) && diWilayah([x.p[0]! / 1e5, x.p[1]! / 1e5])))
        .map((x) => ({ nama: x.n, jenis: x.j, posisi: [x.p[0]! / 1e5, x.p[1]! / 1e5] as LatLon, desa: x.d }));
      tempatLuar = luar;
      susunIndeks();
    });
    // Toko, warung, restoran, dan tempat lain (ribuan titik) juga dimuat belakangan.
    void import('@data/peta/poi.json').then((pm) => {
      const d = pm.default as unknown as { kategori: JenisTempat[]; desa: string[]; poi: (string | number)[][] };
      poi = d.poi.map(([n, k, la, lo, ds, al, sb]) => {
        const nama = String(n);
        const jenis = d.kategori[Number(k)]!;
        return {
          nama,
          jenis,
          posisi: [Number(la) / 1e5, Number(lo) / 1e5] as LatLon,
          desa: Number(ds) >= 0 ? d.desa[Number(ds)] : undefined,
          alamat: al ? String(al) : undefined,
          sumber: sb ? Number(sb) : undefined,
          kata: [
            KATA_JENIS[jenis],
            /indomaret|alfamart|alfamidi|minimart|swalayan/i.test(nama) ? 'minimarket' : '',
          ].join(' '),
        };
      });
      peta.attributionControl.addAttribution('Tempat: <a href="https://overturemaps.org">Overture Maps</a>');
      susunIndeks();
      gambarPoi();
    });
  });

  const ukur = new ResizeObserver(() => peta.invalidateSize());
  ukur.observe(elPeta);
  tampilPanel();

  return () => {
    hentikanNavigasi();
    ukur.disconnect();
    amatiTema.disconnect();
    peta.remove();
  };
}
