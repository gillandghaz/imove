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
import { bangunIndeks, cariTempat, NAMA_JENIS, type Indeks, type JenisTempat, type Tempat } from '../peta/cari';
import {
  bangunGraf,
  cariRute,
  tempelKeJalan,
  type DataJaringan,
  type Graf,
  type HasilRute,
  type JenisPetunjuk,
} from '../peta/rute';

const atur = pengaturanPeta as unknown as PengaturanPeta;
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
  perumahan: 'beranda',
  pesantren: 'ibadah',
  ibadah: 'ibadah',
  kesehatan: 'kesehatan',
  polisi: 'polisi',
  pasar: 'pasar',
  spbu: 'spbu',
  halte: 'halte',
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
}

type Mode = 'jelajah' | 'tempat' | 'arah';
type Kolom = 'dari' | 'ke';
type Lapisan = 'detail' | 'ringkas';

/** Bertahan selama aplikasi terbuka, supaya kembali ke peta tidak mengulang dari awal. */
const keadaan = {
  mode: 'jelajah' as Mode,
  moda: 'pejalan' as Moda,
  lapisan: (navigator.onLine ? 'detail' : 'ringkas') as Lapisan,
  hanyaCaringin: false,
  tempat: null as (Titik & { jenis?: JenisTempat | 'pin' }) | null,
  dari: null as Titik | null,
  ke: null as Titik | null,
  pilihDiPeta: null as Kolom | null,
  pratinjau: null as number | null,
  tampil: { sekolah: true, rawan: true, fasilitas: true, batas: true },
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
      <p class="memuat" data-memuat>Memuat peta…</p>
    </div>`,
  );

  const elPeta = wadah.querySelector<HTMLElement>('[data-peta]')!;
  const elPanel = wadah.querySelector<HTMLElement>('[data-panel-kiri]')!;
  const peta = L.map(elPeta, { zoomControl: false, minZoom: 12, maxZoom: 19, zoomSnap: 0.5 }).setView(
    atur.pusat,
    atur.zoom,
  );
  peta.attributionControl.setPrefix(false);
  peta.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(peta);
  const [s, b, u, t] = atur.batas;
  peta.setMaxBounds(L.latLngBounds([s - 0.01, b - 0.01], [u + 0.01, t + 0.01]));
  const diWilayah = (p: LatLon) => p[0] >= s && p[0] <= u && p[1] >= b && p[1] <= t;

  const kanvas = L.canvas({ padding: 0.3 });
  const grupDasar = L.layerGroup().addTo(peta);
  const grupBatas = L.layerGroup().addTo(peta);
  const grupFasilitas = L.layerGroup();
  const grupSekolah = L.layerGroup().addTo(peta);
  const grupRawan = L.layerGroup().addTo(peta);
  const grupRute = L.layerGroup().addTo(peta);
  const grupPin = L.layerGroup().addTo(peta);
  let ubin: L.TileLayer | null = null;
  let gagalUbin = 0;
  let graf: Graf | null = null;
  let data: (DataJaringan & { sungai: number[][]; batas: number[][] }) | null = null;
  let sekolah: Sekolah[] = [];
  let fasilitas: { j: JenisFasilitas; n: string; p: number[] }[] = [];
  let indeks: Indeks | null = null;
  let pencariAlamat: Pencari | null = null;
  let hasil: HasilRute | null = null;
  let lokasiSaya: LatLon | null = null;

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
    let jalan: string | undefined;
    if (graf) {
      const t = tempelKeJalan(graf, p, 'pejalan');
      if (t && t.selisih < 150) jalan = graf.ruas[t.ruas]!.nama;
    }
    const w = pencariAlamat ? cariWilayah(pencariAlamat, p) : {};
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
  function gambarDasar() {
    grupDasar.clearLayers();
    grupBatas.clearLayers();
    if (!data) return;
    elPeta.dataset['jenisPeta'] = keadaan.lapisan;
    if (keadaan.lapisan === 'ringkas') {
      for (const sg of data.sungai)
        L.polyline(titikDari(sg), {
          renderer: kanvas,
          color: gelap() ? '#2f5874' : '#aac9dc',
          weight: 4,
          interactive: false,
        }).addTo(grupDasar);
      const tebal = [8, 7, 5, 3, 1.5];
      const isi = gelap()
        ? ['#6b5f3d', '#4a5157', '#3a464c', '#2f393e', '#3a464c']
        : ['#f6d88a', '#dadfdb', '#ffffff', '#ffffff', '#ffffff'];
      const tepi = gelap() ? '#0c1013' : '#c3cbc6';
      for (const kelas of [4, 3, 2, 1, 0]) {
        const garis = data.ruas.filter((r) => r.k === kelas).map((r) => titikDari(r.c));
        if (!garis.length) continue;
        if (kelas !== 4)
          L.polyline(garis, { renderer: kanvas, color: tepi, weight: tebal[kelas]! + 2, interactive: false }).addTo(
            grupDasar,
          );
        L.polyline(garis, {
          renderer: kanvas,
          color: isi[kelas],
          weight: tebal[kelas],
          dashArray: kelas === 4 ? '2 5' : undefined,
          interactive: false,
        }).addTo(grupDasar);
      }
    }
    if (keadaan.tampil.batas)
      L.polygon(titikDari(data.batas.flat()), {
        renderer: kanvas,
        color: gelap() ? '#e3e8e6' : '#1a2421',
        weight: 1.5,
        dashArray: '6 6',
        fill: false,
        interactive: false,
      }).addTo(grupBatas);
    if (keadaan.tampil.rawan)
      for (const z of data.zebra)
        L.marker([z[0]! / 1e5, z[1]! / 1e5], { icon: ikonZebra, interactive: false, keyboard: false }).addTo(grupBatas);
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
    for (const x of sekolahTerlihat())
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

  function hitungRute(geser = true) {
    grupRute.clearLayers();
    hasil = null;
    keadaan.pratinjau = null;
    if (graf && keadaan.mode === 'arah' && keadaan.dari && keadaan.ke) {
      hasil = cariRute(graf, keadaan.dari.posisi, keadaan.ke.posisi, keadaan.moda, keadaan.ke.nama);
      if (hasil) {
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
        for (const [a, z] of [
          [keadaan.dari.posisi, hasil.awal],
          [hasil.akhir, keadaan.ke.posisi],
        ] as [LatLon, LatLon][])
          L.polyline([a, z], {
            color: '#5f6d68',
            weight: 3,
            dashArray: '2 8',
            lineCap: 'round',
            interactive: false,
          }).addTo(grupRute);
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
    }
    gambarPin();
    tampilPanel();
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
          ><strong>${t.nama}</strong><span>${NAMA_JENIS[t.jenis]}${t.desa ? `, ${t.desa}` : ''}</span></span
        >
      </button>
    </li>`;
  }

  const kotakCari = () => html`<div class="kotak-cari" role="combobox" aria-expanded="false" aria-haspopup="listbox">
      ${ikon('cari', 18)}
      <label class="sr" for="cari-tempat">Cari sekolah, jalan, atau desa</label>
      <input
        id="cari-tempat"
        data-input="cari"
        type="search"
        placeholder="Cari sekolah, jalan, atau desa"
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
      <div class="kartu-panel">
        <div class="kartu-tempat">
          <p class="tempat-jenis">${tp.jenis === 'pin' ? 'Titik dipilih' : NAMA_JENIS[tp.jenis ?? 'jalan']}</p>
          <h2>${tp.jenis === 'pin' ? alamatLengkap(tp.posisi).utama : tp.nama}</h2>
          <div class="tempat-alamat">
            ${ikon('pin', 16)}
            <span
              >${tp.jenis !== 'pin' && tp.jenis !== 'jalan' ? html`<strong>${alamatLengkap(tp.posisi).utama}</strong><br />` : ''}${alamatLengkap(tp.posisi).lengkap}</span
            >
          </div>
          <p class="tempat-koordinat">${tp.posisi[0].toFixed(5)}, ${tp.posisi[1].toFixed(5)}</p>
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
          <div class="aksi-tempat">
            <button class="aksi-bulat utama" data-rute-ke>
              <span>${ikon('rute', 20)}</span>Rute
            </button>
            <button class="aksi-bulat" data-berangkat-dari>
              <span>${ikon('titik', 20)}</span>Berangkat dari sini
            </button>
            <button class="aksi-bulat" data-dekati>
              <span>${ikon('pin', 20)}</span>Dekati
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
    if (!hasil)
      return html`${kepala}
        <p class="pemberitahuan">Rute tidak ditemukan. Pilih titik yang lebih dekat ke jalan.</p>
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
        <button class="tombol hijau" data-mulai-pratinjau>${ikon('putar', 16)} Pratinjau langkah</button>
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
    const temu = indeks ? cariTempat(indeks, kueri, 7, [pusat.lat, pusat.lng]) : [];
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
    const titik: Titik = { nama: x.nama, posisi: x.posisi, keterangan: x.desa, sekolahId: x.sekolahId };
    if (untuk === 'cari') pilihTempat({ ...titik, jenis: x.jenis });
    else {
      keadaan[untuk] = titik;
      hitungRute();
    }
  }

  // ---------- Tindakan ----------
  function pilihTempat(tp: Titik & { jenis?: JenisTempat | 'pin' }) {
    keadaan.mode = 'tempat';
    keadaan.tempat = tp;
    if (tp.sekolahId) simpanan.ubah({ sekolahKu: tp.sekolahId });
    peta.flyTo(tp.posisi, Math.max(peta.getZoom(), 16), { duration: 0.6 });
    gambarPin();
    tampilPanel();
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
      toast('Perangkat ini tidak bisa membaca lokasi. Ketuk peta untuk memilih titik.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: LatLon = [pos.coords.latitude, pos.coords.longitude];
        if (!diWilayah(p)) {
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
      () => toast('Lokasi tidak bisa dibaca. Izinkan akses lokasi atau ketuk peta.'),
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

  // ---------- Peristiwa peta ----------
  peta.on('click', (e: L.LeafletMouseEvent) => {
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
  const aturJarak = () => elPeta.classList.toggle('jauh', peta.getZoom() < 14.5);
  peta.on('zoomend', () => {
    aturFasilitas();
    aturJarak();
  });
  aturJarak();

  // ---------- Peristiwa panel dan alat ----------
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el || !wadah.contains(el)) return;
    const d = el.dataset;
    if (d['saran']) pilihSaran(Number(d['saran']));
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
    else if ('seluruh' in d && data)
      peta.flyToBounds(L.latLngBounds(titikDari(data.batas.flat())), { duration: 0.6, paddingTopLeft: geserKiri() });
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
      gambarPin();
      tampilPanel();
    } else if ('bukaArah' in d) bukaArah({ dari: keadaan.dari, ke: keadaan.ke });
    else if ('ruteKe' in d && keadaan.tempat) {
      const { jenis: _j, ...tp } = keadaan.tempat;
      void _j;
      const tujuan = { ...tp, nama: tp.nama === 'Titik dipilih' ? alamat(tp.posisi) : tp.nama };
      bukaArah({ ke: tujuan, dari: keadaan.dari ?? (lokasiSaya ? { nama: 'Lokasi saya', posisi: lokasiSaya } : null) });
    } else if ('berangkatDari' in d && keadaan.tempat) {
      const { jenis: _j, ...tp } = keadaan.tempat;
      void _j;
      const pilihan = sekolah.find((x) => x.id === simpanan.get().sekolahKu);
      bukaArah({
        dari: { ...tp, nama: tp.nama === 'Titik dipilih' ? alamat(tp.posisi) : tp.nama },
        ke: keadaan.ke ?? (pilihan && pilihan.id !== tp.sekolahId ? keTitikSekolah(pilihan) : null),
      });
    } else if ('dekati' in d && keadaan.tempat) peta.flyTo(keadaan.tempat.posisi, 18, { duration: 0.6 });
    else if ('tutupArah' in d) {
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
  });

  const amatiTema = new MutationObserver(gambarDasar);
  amatiTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  void Promise.all([
    import('@data/peta/jaringan.json'),
    import('@data/peta/sekolah.json'),
    import('@data/peta/fasilitas.json'),
    import('@data/peta/tempat.json'),
    import('@data/peta/wilayah.json'),
  ]).then(([j, sk, fs, tm, wl]) => {
    pencariAlamat = bangunPencariAlamat(wl.default as unknown as DataWilayah);
    data = j.default as unknown as typeof data;
    graf = bangunGraf(data!);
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
    indeks = bangunIndeks(tempat);
    wadah.querySelector('[data-memuat]')?.remove();
    aturLapisan();
    gambarSekolah();
    gambarFasilitas();
    gambarRawan();
    if (keadaan.mode === 'arah' && keadaan.dari && keadaan.ke) hitungRute();
    else if (keadaan.tempat) {
      peta.setView(keadaan.tempat.posisi, 16);
      gambarPin();
      tampilPanel();
    } else peta.fitBounds(L.latLngBounds(titikDari(data!.batas.flat())), { paddingTopLeft: geserKiri() });
    tampilPanel();
  });

  const ukur = new ResizeObserver(() => peta.invalidateSize());
  ukur.observe(elPeta);
  tampilPanel();

  return () => {
    ukur.disconnect();
    amatiTema.disconnect();
    peta.remove();
  };
}
