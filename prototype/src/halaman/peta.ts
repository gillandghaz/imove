// SPDX-License-Identifier: GPL-3.0-or-later
// Peta Aman satu layar penuh. Alurnya seperti aplikasi peta pada umumnya:
// cari sekolah -> kartu sekolah -> "Rute ke sini" -> ketuk titik berangkat -> petunjuk arah.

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
import { bangunGraf, cariRute, type DataJaringan, type Graf, type HasilRute, type JenisPetunjuk } from '../peta/rute';

const atur = pengaturanPeta as unknown as PengaturanPeta;
const semuaTitik = titikData.titik as unknown as TitikRawan[];

const NAMA_JENJANG: Record<Jenjang, string> = { smp: 'SMP/MTs', sma: 'SMA/SMK/MA', sd: 'SD/MI' };
const SINGKAT_JENJANG: Record<Jenjang, string> = { smp: 'SMP', sma: 'SMA/SMK', sd: 'SD' };
const WARNA_JENJANG: Record<Jenjang, string> = { smp: 'biru', sma: 'hijau', sd: 'abu' };

type JenisFasilitas = 'ibadah' | 'kesehatan' | 'polisi' | 'pasar' | 'spbu' | 'halte';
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

type Panel = 'cari' | 'sekolah' | 'rute';
type Lapisan = 'detail' | 'ringkas';

/** Bertahan selama aplikasi terbuka, supaya kembali ke peta tidak mengulang dari awal. */
const keadaan = {
  panel: 'cari' as Panel,
  moda: 'pejalan' as Moda,
  lapisan: (navigator.onLine ? 'detail' : 'ringkas') as Lapisan,
  cari: '',
  hanyaCaringin: false,
  berangkat: null as LatLon | null,
  tampil: { sekolah: true, rawan: true, fasilitas: true, batas: true },
};

const divIkon = (isi: string, ukuran: number, jangkar?: [number, number]) =>
  L.divIcon({ className: '', html: isi, iconSize: [ukuran, ukuran], iconAnchor: jangkar ?? [ukuran / 2, ukuran / 2] });

const ikonRawan = (tingkat: 'bahaya' | 'waspada') =>
  divIkon(`<span class="penanda-rawan ${tingkat}" aria-hidden="true"><span>!</span></span>`, 30);
const ikonZebra = divIkon(`<span class="penanda-zebra" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`, 22);
const ikonBerangkat = divIkon(`<span class="penanda-berangkat" aria-hidden="true"></span>`, 22);
const ikonSekolah = (x: Sekolah, dipilih: boolean) =>
  dipilih
    ? divIkon(`<span class="penanda-pin" aria-hidden="true">${ikon('sekolah', 18).isi}</span>`, 40, [20, 40])
    : divIkon(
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

      <div class="panel-kiri">
        <div class="kotak-cari">
          ${ikon('cari', 18)}
          <label class="sr" for="cari-sekolah">Cari sekolah</label>
          <input id="cari-sekolah" type="search" placeholder="Cari sekolah" autocomplete="off" />
          <button class="tombol-ikon" data-hapus-cari aria-label="Hapus pencarian" hidden>${ikon('tutup', 16)}</button>
        </div>
        <div class="baris-filter" role="group" aria-label="Saring sekolah">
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
        </div>
        <div class="kartu-panel" data-panel aria-live="polite"></div>
      </div>

      <div class="alat-kanan" role="toolbar" aria-label="Alat peta">
        <button class="tombol-alat" data-buka="lapisan" aria-label="Lapisan peta" aria-expanded="false">
          ${ikon('lapisan', 20)}
        </button>
        <button class="tombol-alat" data-lokasi aria-label="Lokasi saya">${ikon('lokasi', 20)}</button>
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
          <p class="popover-catatan">Titik rawan masih contoh. Data jalan dan sekolah dari OpenStreetMap.</p>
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
  const elPanel = wadah.querySelector<HTMLElement>('[data-panel]')!;
  const elCari = wadah.querySelector<HTMLInputElement>('#cari-sekolah')!;
  const peta = L.map(elPeta, { zoomControl: false, minZoom: 12, maxZoom: 19, zoomSnap: 0.5 }).setView(
    atur.pusat,
    atur.zoom,
  );
  peta.attributionControl.setPrefix(false);
  peta.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(peta);
  const [s, b, u, t] = atur.batas;
  peta.setMaxBounds(L.latLngBounds([s - 0.01, b - 0.01], [u + 0.01, t + 0.01]));

  const kanvas = L.canvas({ padding: 0.3 });
  const grupDasar = L.layerGroup().addTo(peta);
  const grupBatas = L.layerGroup().addTo(peta);
  const grupFasilitas = L.layerGroup();
  const grupSekolah = L.layerGroup().addTo(peta);
  const grupRawan = L.layerGroup().addTo(peta);
  const grupRute = L.layerGroup().addTo(peta);
  let ubin: L.TileLayer | null = null;
  let gagalUbin = 0;
  let graf: Graf | null = null;
  let data: (DataJaringan & { sungai: number[][]; batas: number[][] }) | null = null;
  let sekolah: Sekolah[] = [];
  let fasilitas: { j: JenisFasilitas; n: string; p: number[] }[] = [];
  let hasil: HasilRute | null = null;
  let tampilDaftar = false;

  const titikDari = (c: number[]): LatLon[] => {
    const h: LatLon[] = [];
    for (let i = 0; i < c.length; i += 2) h.push([c[i]! / 1e5, c[i + 1]! / 1e5]);
    return h;
  };
  const gelap = () => document.documentElement.dataset['tema'] === 'gelap';
  const sekolahKu = () => sekolah.find((x) => x.id === simpanan.get().sekolahKu) ?? null;
  const geserKiri = (): [number, number] => (window.innerWidth > 760 ? [400, 20] : [20, 20]);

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
      const lebar = [8, 7, 5, 3, 1.5];
      const isi = gelap()
        ? ['#6b5f3d', '#4a5157', '#3a464c', '#2f393e', '#3a464c']
        : ['#f6d88a', '#dadfdb', '#ffffff', '#ffffff', '#ffffff'];
      const tepi = gelap() ? '#0c1013' : '#c3cbc6';
      for (const kelas of [4, 3, 2, 1, 0]) {
        const garis = data.ruas.filter((r) => r.k === kelas).map((r) => titikDari(r.c));
        if (!garis.length) continue;
        if (kelas !== 4)
          L.polyline(garis, { renderer: kanvas, color: tepi, weight: lebar[kelas]! + 2, interactive: false }).addTo(
            grupDasar,
          );
        L.polyline(garis, {
          renderer: kanvas,
          color: isi[kelas],
          weight: lebar[kelas],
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
  function terlihat(): Sekolah[] {
    const j = simpanan.get().jenjangPeta;
    const kata = keadaan.cari.trim().toLowerCase();
    return sekolah.filter(
      (x) =>
        x.jenjang.some((y) => j.includes(y)) &&
        (!keadaan.hanyaCaringin || x.caringin) &&
        (!kata || x.nama.toLowerCase().includes(kata)),
    );
  }

  function gambarSekolah() {
    grupSekolah.clearLayers();
    const pilih = sekolahKu();
    if (keadaan.tampil.sekolah)
      for (const x of terlihat()) {
        if (x.id === pilih?.id) continue;
        L.marker(x.posisi, { icon: ikonSekolah(x, false), title: x.nama, alt: x.nama, keyboard: false })
          .bindTooltip(escape(x.nama), { direction: 'top', offset: [0, -10] })
          .on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            pilihSekolah(x.id);
          })
          .addTo(grupSekolah);
      }
    if (pilih)
      L.marker(pilih.posisi, { icon: ikonSekolah(pilih, true), title: pilih.nama, zIndexOffset: 1000, keyboard: false })
        .bindTooltip(escape(pilih.nama), {
          direction: 'top',
          offset: [0, -40],
          permanent: true,
          className: 'label-pilih',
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

  // ---------- Rute ----------
  function hitungRute(geser = false) {
    grupRute.clearLayers();
    hasil = null;
    const tujuan = sekolahKu();
    if (graf && tujuan && keadaan.berangkat && keadaan.panel === 'rute') {
      hasil = cariRute(graf, keadaan.berangkat, tujuan.posisi, keadaan.moda, tujuan.nama);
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
        for (const p of hasil.penyeberangan)
          if (p.jenis !== 'zebra')
            L.marker(p.posisi, {
              icon: ikonRawan(p.jenis === 'tanpa-zebra' ? 'bahaya' : 'waspada'),
              keyboard: false,
              interactive: false,
            }).addTo(grupRute);
        if (geser)
          peta.flyToBounds(L.latLngBounds(hasil.segmen.flatMap((sg) => sg.c)).pad(0.15), {
            duration: 0.6,
            paddingTopLeft: geserKiri(),
          });
      }
    }
    if (keadaan.berangkat && keadaan.panel === 'rute')
      L.marker(keadaan.berangkat, { icon: ikonBerangkat, draggable: true, keyboard: false, title: 'Titik berangkat' })
        .on('dragend', (e) => {
          const p = (e.target as L.Marker).getLatLng();
          keadaan.berangkat = [p.lat, p.lng];
          hitungRute();
        })
        .addTo(grupRute);
    elPeta.classList.toggle('pilih-titik', keadaan.panel === 'rute' && !keadaan.berangkat);
    tampilPanel();
  }

  // ---------- Panel kiri ----------
  function barisSekolah(x: Sekolah) {
    return html`<li>
      <button class="baris-sekolah" data-sekolah="${x.id}" aria-pressed="${x.id === simpanan.get().sekolahKu}">
        <span class="penanda-sekolah ${WARNA_JENJANG[x.jenjang[0]!]}">${ikon('sekolah', 12)}</span>
        <span>
          <span class="baris-sekolah-nama">${x.nama}</span>
          <span class="baris-sekolah-meta"
            >${x.jenjang.map((j) => NAMA_JENJANG[j]).join(', ')}${x.caringin ? '' : ', luar Kec. Caringin'}</span
          >
        </span>
      </button>
    </li>`;
  }

  function panelCari() {
    const daftar = terlihat();
    if (!tampilDaftar && !keadaan.cari) {
      return html`<p class="panel-petunjuk">
        ${ikon('sekolah', 16)}
        <span>Cari sekolah atau ketuk ikon sekolah di peta. <strong>${daftar.length}</strong> sekolah ditampilkan.</span>
      </p>`;
    }
    return html`<p class="jumlah" data-jumlah>
        ${daftar.length ? `${daftar.length} sekolah` : 'Tidak ada sekolah yang cocok. Coba kata lain atau ubah saringan.'}
      </p>
      <ul role="list" class="daftar-sekolah">
        ${daftar.slice(0, 80).map(barisSekolah)}
      </ul>`;
  }

  function panelSekolah(x: Sekolah) {
    return html`<div class="kartu-sekolah">
      <div class="kartu-atas">
        <h2>${x.nama}</h2>
        <button class="tombol-ikon" data-tutup-sekolah aria-label="Tutup">${ikon('tutup', 18)}</button>
      </div>
      <div class="baris-lencana">
        ${x.jenjang.map(
          (j) =>
            html`<span class="lencana ${WARNA_JENJANG[j] === 'abu' ? '' : WARNA_JENJANG[j]}">${NAMA_JENJANG[j]}</span>`,
        )}
        ${x.jarakRaya <= 100 ? html`<span class="lencana kuning">Dekat Jalan Raya</span>` : ''}
      </div>
      <dl class="info-sekolah">
        <div><dt>Ke Jalan Raya</dt><dd>${formatJarak(x.jarakRaya)}</dd></div>
        <div><dt>Wilayah</dt><dd>${x.caringin ? 'Kec. Caringin' : 'Sekitar Caringin'}</dd></div>
      </dl>
      ${x.sumber ? html`<p class="catatan-panel">Lokasi dari data sekolah. Cek ulang di lapangan.</p>` : ''}
      <div class="aksi-panel">
        <button class="tombol hijau" data-mulai-rute>${ikon('rute', 18)} Rute ke sini</button>
        <button class="tombol" data-dekati>${ikon('pin', 18)} Dekati</button>
      </div>
    </div>`;
  }

  function panelRute(x: Sekolah) {
    const kepala = html`<div class="kartu-atas">
        <button class="tombol-ikon" data-kembali-sekolah aria-label="Kembali">${ikon('mundur', 18)}</button>
        <h2>Rute aman</h2>
        <button class="tombol-ikon" data-tutup-sekolah aria-label="Tutup rute">${ikon('tutup', 18)}</button>
      </div>
      <div class="dari-ke">
        <span class="dk-ikon dari"></span>
        <span class="dk-teks ${keadaan.berangkat ? '' : 'kosong'}"
          >${keadaan.berangkat ? 'Titik berangkat' : 'Ketuk peta untuk memilih titik berangkat'}</span
        >
        <button class="tombol-ikon" data-lokasi aria-label="Pakai lokasi saya">${ikon('lokasi', 16)}</button>
        <span class="dk-garis"></span>
        <span class="dk-ikon ke">${ikon('sekolah', 12)}</span>
        <span class="dk-teks">${x.nama}</span>
      </div>
      <div class="segmen penuh" role="group" aria-label="Cara berangkat">
        <button data-moda="pejalan" aria-pressed="${keadaan.moda === 'pejalan'}">${ikon('pejalan', 18)} Jalan kaki</button>
        <button data-moda="sepeda" aria-pressed="${keadaan.moda === 'sepeda'}">${ikon('sepeda', 18)} Sepeda</button>
      </div>`;
    if (!keadaan.berangkat) return kepala;
    if (!hasil)
      return html`${kepala}
        <p class="pemberitahuan">Rute tidak ditemukan. Pilih titik berangkat lebih dekat ke jalan.</p>`;
    const bahaya = hasil.penyeberangan.filter((p) => p.jenis === 'tanpa-zebra').length;
    return html`${kepala}
      <div class="ringkasan-rute">
        <strong>${hasil.menit} menit</strong>
        <span>${formatJarak(hasil.jarak)} ${keadaan.moda === 'pejalan' ? 'jalan kaki' : 'bersepeda'}</span>
        <span class="lencana ${hasil.persenTenang >= 90 ? 'hijau' : 'kuning'}">${hasil.persenTenang}% jalan tenang</span>
      </div>
      ${
        bahaya
          ? html`<p class="peringatan-rute bahaya">
            ${ikon('peringatan', 16)}
            <span
              >${bahaya} kali menyeberang Jalan Raya tanpa zebra cross. Menyeberanglah bersama orang dewasa, atau geser
              titik berangkat.</span
            >
          </p>`
          : hasil.persenTenang === 100
            ? html`<p class="peringatan-rute aman">${ikon('aman', 16)} <span>Rute tidak melewati Jalan Raya.</span></p>`
            : ''
      }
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
      </ol>`;
  }

  function tampilPanel() {
    const x = sekolahKu();
    if ((keadaan.panel === 'sekolah' || keadaan.panel === 'rute') && !x) keadaan.panel = 'cari';
    wadah.querySelector('.panel-kiri')!.setAttribute('data-keadaan', keadaan.panel);
    pasang(
      elPanel,
      keadaan.panel === 'cari' ? panelCari() : keadaan.panel === 'sekolah' ? panelSekolah(x!) : panelRute(x!),
    );
  }

  function pilihSekolah(id: string) {
    simpanan.ubah({ sekolahKu: id });
    keadaan.panel = 'sekolah';
    keadaan.berangkat = null;
    tampilDaftar = false;
    elCari.blur();
    const x = sekolahKu();
    if (x) peta.flyTo(x.posisi, Math.max(peta.getZoom(), 16), { duration: 0.6 });
    gambarSekolah();
    hitungRute();
  }

  function pakaiLokasi() {
    if (!('geolocation' in navigator)) {
      toast('Perangkat ini tidak bisa membaca lokasi. Ketuk peta untuk memilih titik.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: LatLon = [pos.coords.latitude, pos.coords.longitude];
        if (!(p[0] >= s && p[0] <= u && p[1] >= b && p[1] <= t)) {
          toast('Lokasimu di luar wilayah peta. Ketuk peta untuk memilih titik.');
          return;
        }
        if (keadaan.panel === 'rute') {
          keadaan.berangkat = p;
          hitungRute(true);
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

  // ---------- Peristiwa ----------
  peta.on('click', (e: L.LeafletMouseEvent) => {
    tutupPopover();
    if (keadaan.panel === 'rute') {
      keadaan.berangkat = [e.latlng.lat, e.latlng.lng];
      hitungRute(true);
    } else if (tampilDaftar) {
      tampilDaftar = false;
      tampilPanel();
    }
  });
  peta.on('contextmenu', (e: L.LeafletMouseEvent) => {
    if (!sekolahKu()) {
      toast('Pilih sekolah dulu, lalu pilih titik berangkat.');
      return;
    }
    keadaan.panel = 'rute';
    keadaan.berangkat = [e.latlng.lat, e.latlng.lng];
    hitungRute(true);
  });
  const aturJarak = () => elPeta.classList.toggle('jauh', peta.getZoom() < 14.5);
  peta.on('zoomend', () => {
    aturFasilitas();
    aturJarak();
  });
  aturJarak();

  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el || !wadah.contains(el)) return;
    const d = el.dataset;
    if (d['buka']) {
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
    else if ('lokasi' in d) pakaiLokasi();
    else if ('seluruh' in d && data)
      peta.flyToBounds(L.latLngBounds(titikDari(data.batas.flat())), { duration: 0.6, paddingTopLeft: geserKiri() });
    else if (d['sekolah']) pilihSekolah(d['sekolah']);
    else if (d['jenjang']) {
      const j = d['jenjang'] as Jenjang;
      const kini = simpanan.get().jenjangPeta;
      const baru = kini.includes(j) ? kini.filter((x) => x !== j) : [...kini, j];
      simpanan.ubah({ jenjangPeta: baru });
      el.setAttribute('aria-pressed', String(baru.includes(j)));
      gambarSekolah();
      tampilPanel();
    } else if ('hanyaCaringin' in d) {
      keadaan.hanyaCaringin = !keadaan.hanyaCaringin;
      el.setAttribute('aria-pressed', String(keadaan.hanyaCaringin));
      gambarSekolah();
      tampilPanel();
    } else if ('hapusCari' in d) {
      elCari.value = '';
      keadaan.cari = '';
      el.hidden = true;
      gambarSekolah();
      tampilPanel();
    } else if ('tutupSekolah' in d) {
      simpanan.ubah({ sekolahKu: null });
      keadaan.panel = 'cari';
      keadaan.berangkat = null;
      gambarSekolah();
      hitungRute();
    } else if ('mulaiRute' in d) {
      keadaan.panel = 'rute';
      hitungRute();
    } else if ('kembaliSekolah' in d) {
      keadaan.panel = 'sekolah';
      keadaan.berangkat = null;
      hitungRute();
    } else if ('dekati' in d) {
      const x = sekolahKu();
      if (x) peta.flyTo(x.posisi, 18, { duration: 0.6 });
    } else if (d['moda']) {
      keadaan.moda = d['moda'] as Moda;
      gambarRawan();
      hitungRute();
    } else if (d['petunjuk'] && hasil) {
      const p = hasil.petunjuk[Number(d['petunjuk'])];
      if (p) peta.flyTo(p.posisi, 18, { duration: 0.5 });
    }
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

  elCari.addEventListener('focus', () => {
    tampilDaftar = true;
    keadaan.panel = 'cari';
    tampilPanel();
  });
  elCari.addEventListener('input', () => {
    keadaan.cari = elCari.value;
    tampilDaftar = true;
    keadaan.panel = 'cari';
    wadah.querySelector<HTMLElement>('[data-hapus-cari]')!.hidden = !elCari.value;
    gambarSekolah();
    tampilPanel();
  });
  elCari.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const pertama = terlihat()[0];
      if (pertama) pilihSekolah(pertama.id);
    } else if (e.key === 'Escape') {
      tampilDaftar = false;
      elCari.blur();
      if (sekolahKu()) keadaan.panel = 'sekolah';
      tampilPanel();
    }
  });

  const amatiTema = new MutationObserver(gambarDasar);
  amatiTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  void Promise.all([
    import('@data/peta/jaringan.json'),
    import('@data/peta/sekolah.json'),
    import('@data/peta/fasilitas.json'),
  ]).then(([j, sk, fs]) => {
    data = j.default as unknown as typeof data;
    graf = bangunGraf(data!);
    sekolah = (sk.default as unknown as { sekolah: Sekolah[] }).sekolah;
    fasilitas = (fs.default as unknown as { fasilitas: typeof fasilitas }).fasilitas;
    wadah.querySelector('[data-memuat]')?.remove();
    aturLapisan();
    gambarSekolah();
    gambarFasilitas();
    gambarRawan();
    const x = sekolahKu();
    if (x) {
      if (keadaan.panel === 'cari') keadaan.panel = 'sekolah';
      peta.setView(x.posisi, 16);
    } else peta.fitBounds(L.latLngBounds(titikDari(data!.batas.flat())), { paddingTopLeft: geserKiri() });
    hitungRute();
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
