// SPDX-License-Identifier: GPL-3.0-or-later
import '../gaya/peta.css';
import L from 'leaflet';
import pengaturanPeta from '@data/peta/pengaturan.json';
import titikData from '@data/peta/titik.json';
import type { Jenjang, LatLon, Moda, PengaturanPeta, Sekolah, TitikRawan } from '../data/tipe';
import { escape, html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { formatJarak } from '../lib/waktu';
import { bangunGraf, cariRute, type DataJaringan, type Graf, type HasilRute } from '../peta/rute';

const atur = pengaturanPeta as unknown as PengaturanPeta;
const semuaTitik = titikData.titik as unknown as TitikRawan[];

const NAMA_JENJANG: Record<Jenjang, string> = { smp: 'SMP/MTs', sma: 'SMA/SMK/MA', sd: 'SD/MI' };
const SINGKAT_JENJANG: Record<Jenjang, string> = { smp: 'SMP', sma: 'SMA/SMK', sd: 'SD' };
const WARNA_JENJANG: Record<Jenjang, string> = { smp: 'biru', sma: 'hijau', sd: 'aspal' };

type Lapisan = 'ringkas' | 'detail';

const keadaan = {
  moda: 'pejalan' as Moda,
  lapisan: 'ringkas' as Lapisan,
  cari: '',
  hanyaCaringin: false,
  berangkat: null as LatLon | null,
};

const divIkon = (isi: string, ukuran: number, jangkar?: [number, number]) =>
  L.divIcon({ className: '', html: isi, iconSize: [ukuran, ukuran], iconAnchor: jangkar ?? [ukuran / 2, ukuran / 2] });

const ikonRawan = (tingkat: 'bahaya' | 'waspada') =>
  divIkon(`<span class="penanda-rawan ${tingkat}" aria-hidden="true"><span>!</span></span>`, 40);
const ikonZebra = divIkon(`<span class="penanda-zebra" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`, 26);
const ikonBerangkat = divIkon(`<span class="penanda-berangkat" aria-hidden="true"></span>`, 26);
const ikonSekolah = (s: Sekolah, dipilih: boolean) =>
  divIkon(
    `<span class="penanda-sekolah ${WARNA_JENJANG[s.jenjang[0]!]} ${dipilih ? 'dipilih' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="${dipilih ? 22 : 14}" height="${dipilih ? 22 : 14}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 12 4l9 6"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg></span>`,
    dipilih ? 44 : 26,
  );

export function tampilPeta(wadah: HTMLElement): () => void {
  pasang(
    wadah,
    html`<div class="halaman halaman-peta">
      <header class="kepala-halaman pelat hijau">
        <h1>Peta Aman</h1>
        <p>Pilih sekolahmu, lalu tekan titik berangkat di peta. Rute dicari lewat jalan kampung yang lebih tenang.</p>
        <div class="kendali-peta">
          <div class="segmen" role="group" aria-label="Saya berangkat sebagai">
            <button data-moda="pejalan" aria-pressed="true">${ikon('pejalan', 20)} Pejalan kaki</button>
            <button data-moda="sepeda" aria-pressed="false">${ikon('sepeda', 20)} Pesepeda</button>
          </div>
          <div class="segmen" role="group" aria-label="Jenis peta">
            <button data-lapisan="ringkas" aria-pressed="true">Peta ringkas</button>
            <button data-lapisan="detail" aria-pressed="false">Peta detail</button>
          </div>
        </div>
      </header>

      <div class="peta-tata">
        <aside class="pelat polos panel-peta" aria-labelledby="judul-sekolah">
          <h2 id="judul-sekolah">Sekolah</h2>
          <div class="cari">
            <label class="sr" for="cari-sekolah">Cari sekolah</label>
            ${ikon('cari', 20)}
            <input id="cari-sekolah" type="search" placeholder="Cari nama sekolah" autocomplete="off" />
          </div>
          <div class="chip-daftar tiga" role="group" aria-label="Jenjang yang ditampilkan">
            ${(['smp', 'sma', 'sd'] as Jenjang[]).map(
              (j) =>
                html`<button class="chip" data-jenjang="${j}" aria-pressed="${simpanan.get().jenjangPeta.includes(j)}" aria-label="${NAMA_JENJANG[j]}">
                  ${SINGKAT_JENJANG[j]}
                </button>`,
            )}
          </div>
          <label class="saklar saklar-kecil"><span>Hanya Kecamatan Caringin</span><input type="checkbox" data-hanya-caringin /></label>
          <p class="jumlah" data-jumlah aria-live="polite"></p>
          <ul role="list" class="daftar-sekolah" data-daftar-sekolah></ul>
        </aside>

        <section class="pelat peta-bingkai" aria-label="Peta ${atur.nama}">
          <div
            class="peta"
            data-peta
            role="region"
            aria-label="Peta interaktif. Tekan peta untuk menandai titik berangkat."
          ></div>
          <div class="zoom" role="group" aria-label="Perbesar peta">
            <button class="tombol ikon-saja kecil" data-zoom="1" aria-label="Perbesar">${ikon('tambah', 22)}</button>
            <button class="tombol ikon-saja kecil" data-zoom="-1" aria-label="Perkecil">${ikon('kurang', 22)}</button>
          </div>
          <p class="memuat" data-memuat>Memuat jaringan jalan…</p>
        </section>

        <aside class="pelat polos panel-peta" aria-labelledby="judul-rute">
          <h2 id="judul-rute">Rute</h2>
          <div data-hasil aria-live="polite"></div>
          <div class="legenda" aria-label="Keterangan peta">
            <h3>Keterangan</h3>
            <span><i class="garis-legenda aman"></i>Jalan tenang</span>
            <span><i class="garis-legenda waspada"></i>Menyusuri Jalan Raya</span>
            <span><i class="titik-legenda bahaya">!</i>Bahaya</span>
            <span><i class="titik-legenda waspada">!</i>Waspada</span>
            <span><i class="zebra-legenda"></i>Zebra cross</span>
          </div>
        </aside>
      </div>
      <p class="catatan-kecil">
        Data jalan dan sekolah dari OpenStreetMap. Titik rawan masih contoh; cek rute bersama orang tua atau guru sebelum dipakai.
      </p>
    </div>`,
  );

  const elPeta = wadah.querySelector<HTMLElement>('[data-peta]')!;
  const peta = L.map(elPeta, {
    zoomControl: false,
    minZoom: 12,
    maxZoom: 19,
    zoomSnap: 0.5,
    preferCanvas: false,
  }).setView(atur.pusat, atur.zoom);
  peta.attributionControl.setPrefix(false);
  peta.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  const [s, b, u, t] = atur.batas;
  peta.setMaxBounds(L.latLngBounds([s - 0.01, b - 0.01], [u + 0.01, t + 0.01]));

  const kanvas = L.canvas({ padding: 0.3 });
  const grupDasar = L.layerGroup().addTo(peta);
  const grupSekolah = L.layerGroup().addTo(peta);
  const grupRute = L.layerGroup().addTo(peta);
  const grupTitik = L.layerGroup().addTo(peta);
  let ubinDetail: L.TileLayer | null = null;
  let graf: Graf | null = null;
  let data: (DataJaringan & { sungai: number[][]; batas: number[][] }) | null = null;
  let sekolah: Sekolah[] = [];
  let hasil: HasilRute | null = null;

  const titikDari = (c: number[]): LatLon[] => {
    const h: LatLon[] = [];
    for (let i = 0; i < c.length; i += 2) h.push([c[i]! / 1e5, c[i + 1]! / 1e5]);
    return h;
  };

  function gambarDasar() {
    grupDasar.clearLayers();
    if (!data) return;
    const gelap = document.documentElement.dataset['tema'] === 'gelap';
    const ringkas = keadaan.lapisan === 'ringkas';
    if (ringkas) {
      for (const sg of data.sungai)
        L.polyline(titikDari(sg), {
          renderer: kanvas,
          color: gelap ? '#2f5874' : '#a7c7da',
          weight: 5,
          interactive: false,
        }).addTo(grupDasar);
      const lebar = [9, 8, 5.5, 3, 1.5];
      const isi = gelap
        ? ['#6b5f3d', '#4a5157', '#3a464c', '#2f393e', '#3a464c']
        : ['#f3d27a', '#d9dcd8', '#ffffff', '#ffffff', '#ffffff'];
      const tepi = gelap ? '#0c1013' : '#b9c1bc';
      for (const kelas of [4, 3, 2, 1, 0]) {
        const garis = data.ruas.filter((r) => r.k === kelas).map((r) => titikDari(r.c));
        if (!garis.length) continue;
        if (kelas !== 4)
          L.polyline(garis, { renderer: kanvas, color: tepi, weight: lebar[kelas]! + 2.5, interactive: false }).addTo(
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
    L.polygon(titikDari(data.batas.flat()), {
      renderer: kanvas,
      color: gelap ? '#e8ece9' : '#1b2328',
      weight: 2,
      dashArray: '8 6',
      fill: false,
      interactive: false,
    }).addTo(grupDasar);
    for (const z of data.zebra)
      L.marker([z[0]! / 1e5, z[1]! / 1e5], { icon: ikonZebra, interactive: false, keyboard: false }).addTo(grupDasar);
  }

  function aturLapisan() {
    if (keadaan.lapisan === 'detail') {
      ubinDetail ??= L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '© <a href="https://carto.com/attributions">CARTO</a>',
      });
      ubinDetail.addTo(peta);
    } else ubinDetail?.remove();
    elPeta.dataset['jenisPeta'] = keadaan.lapisan;
    wadah
      .querySelectorAll('[data-lapisan]')
      .forEach((x) =>
        x.setAttribute('aria-pressed', String((x as HTMLElement).dataset['lapisan'] === keadaan.lapisan)),
      );
    gambarDasar();
  }

  const sekolahKu = () => sekolah.find((x) => x.id === simpanan.get().sekolahKu) ?? null;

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
    for (const x of terlihat()) {
      if (x.id === pilih?.id) continue;
      L.marker(x.posisi, { icon: ikonSekolah(x, false), title: x.nama, alt: x.nama, keyboard: false })
        .bindTooltip(x.nama, { direction: 'top', offset: [0, -12] })
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          pilihSekolah(x.id);
        })
        .addTo(grupSekolah);
    }
    if (pilih)
      L.marker(pilih.posisi, {
        icon: ikonSekolah(pilih, true),
        title: pilih.nama,
        alt: pilih.nama,
        zIndexOffset: 1000,
        keyboard: false,
      })
        .bindTooltip(pilih.nama, { direction: 'top', offset: [0, -24], permanent: true, className: 'label-sekolah' })
        .addTo(grupSekolah);
  }

  function daftarSekolah() {
    const daftar = terlihat();
    const pilih = simpanan.get().sekolahKu;
    wadah.querySelector('[data-jumlah]')!.textContent = daftar.length
      ? `${daftar.length} sekolah`
      : 'Tidak ada sekolah yang cocok. Coba kata lain atau tambah jenjang.';
    pasang(
      wadah.querySelector('[data-daftar-sekolah]')!,
      html`${daftar.map(
        (x) => html`<li>
          <button class="baris-sekolah" data-sekolah="${x.id}" aria-pressed="${x.id === pilih}">
            <span class="baris-sekolah-nama">${x.nama}</span>
            <span class="baris-sekolah-meta">
              ${x.jenjang.map((j) => html`<span class="lencana ${WARNA_JENJANG[j] === 'aspal' ? '' : WARNA_JENJANG[j]}">${NAMA_JENJANG[j]}</span>`)}
              ${x.jarakRaya <= 100 ? html`<span class="lencana kuning">Dekat Jalan Raya</span>` : ''}
              ${x.caringin ? '' : html`<span class="lencana">Luar Kec. Caringin</span>`}
              ${x.sumber ? html`<span class="lencana" title="${x.sumber}">Lokasi dari data sekolah</span>` : ''}
            </span>
          </button>
        </li>`,
      )}`,
    );
  }

  function gambarTitik() {
    grupTitik.clearLayers();
    for (const x of semuaTitik.filter((y) => y.moda.includes(keadaan.moda)))
      L.marker(x.posisi, { icon: ikonRawan(x.tingkat), title: x.nama, alt: x.nama, keyboard: false })
        .bindPopup(`<strong>${escape(x.nama)}</strong><br>${escape(x.masalah)}<br><em>${escape(x.saran)}</em>`)
        .addTo(grupTitik);
  }

  function hitungRute() {
    grupRute.clearLayers();
    hasil = null;
    const tujuan = sekolahKu();
    if (graf && tujuan && keadaan.berangkat) {
      hasil = cariRute(graf, keadaan.berangkat, tujuan.posisi, keadaan.moda);
      if (hasil) {
        const putih = hasil.segmen.map((sg) => sg.c);
        L.polyline(putih, {
          color: '#ffffff',
          weight: 12,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(grupRute);
        for (const sg of hasil.segmen)
          L.polyline(sg.c, {
            color: sg.status === 'aman' ? '#2e8b5f' : '#e2a72a',
            weight: 7,
            lineCap: 'round',
            lineJoin: 'round',
            dashArray: sg.status === 'waspada' ? '1 12' : undefined,
            interactive: false,
          }).addTo(grupRute);
        for (const p of hasil.penyeberangan) {
          if (p.jenis === 'zebra') continue;
          L.marker(p.posisi, {
            icon: ikonRawan(p.jenis === 'tanpa-zebra' ? 'bahaya' : 'waspada'),
            keyboard: false,
          }).addTo(grupRute);
        }
      }
    }
    if (keadaan.berangkat)
      L.marker(keadaan.berangkat, { icon: ikonBerangkat, draggable: true, keyboard: false, title: 'Titik berangkat' })
        .on('dragend', (e) => {
          const p = (e.target as L.Marker).getLatLng();
          keadaan.berangkat = [p.lat, p.lng];
          hitungRute();
        })
        .addTo(grupRute);
    panelHasil();
  }

  function panelHasil() {
    const el = wadah.querySelector<HTMLElement>('[data-hasil]')!;
    const tujuan = sekolahKu();
    const langkah = html`<ol role="list" class="langkah-rute">
      <li class="${tujuan ? 'selesai' : 'kini'}">
        <span class="nomor">1</span>
        <span>${tujuan ? html`<strong>${tujuan.nama}</strong>` : 'Pilih sekolah dari daftar atau peta.'}</span>
      </li>
      <li class="${keadaan.berangkat ? 'selesai' : tujuan ? 'kini' : ''}">
        <span class="nomor">2</span>
        <span>${keadaan.berangkat ? 'Titik berangkat sudah ditandai. Geser penanda untuk mengubah.' : 'Tekan peta di tempat kamu berangkat, misalnya rumah.'}</span>
      </li>
    </ol>`;
    if (!hasil) {
      const gagal = tujuan && keadaan.berangkat && graf;
      pasang(
        el,
        html`${langkah}
        ${gagal ? html`<p class="pemberitahuan">Rute tidak ditemukan. Tandai titik berangkat lebih dekat ke jalan.</p>` : ''}`,
      );
      return;
    }
    const bahaya = hasil.penyeberangan.filter((p) => p.jenis === 'tanpa-zebra').length;
    const masuk = hasil.penyeberangan.filter((p) => p.jenis === 'masuk-raya').length;
    const zebra = hasil.penyeberangan.filter((p) => p.jenis === 'zebra').length;
    pasang(
      el,
      html`${langkah}
        <div class="ringkasan-rute">
          <div><strong>${formatJarak(hasil.jarak)}</strong><span>jarak</span></div>
          <div><strong>±${hasil.menit}</strong><span>menit ${keadaan.moda === 'pejalan' ? 'jalan kaki' : 'bersepeda'}</span></div>
          <div><strong>${hasil.persenTenang}%</strong><span>jalan tenang</span></div>
        </div>
        <ul role="list" class="catatan-rute">
          ${bahaya ? html`<li class="bahaya"><i class="titik-legenda bahaya">!</i><span><strong>${bahaya} kali menyeberang Jalan Raya tanpa zebra cross.</strong> Menyeberang bersama orang dewasa, atau geser titik berangkat.</span></li>` : ''}
          ${masuk ? html`<li class="waspada"><i class="titik-legenda waspada">!</i><span><strong>${masuk} titik masuk atau keluar Jalan Raya.</strong> Tetap di tepi jalan dan waspadai truk.</span></li>` : ''}
          ${zebra ? html`<li class="aman"><i class="zebra-legenda"></i><span><strong>${zebra} kali menyeberang di zebra cross.</strong> Berhenti, lihat kanan-kiri-kanan, lalu menyeberang.</span></li>` : ''}
          ${!bahaya && !masuk ? html`<li class="aman"><i class="garis-legenda aman"></i><span><strong>Rute tidak melewati Jalan Raya.</strong></span></li>` : ''}
        </ul>
        <button class="tombol kecil" data-hapus-berangkat>${ikon('ulang', 18)} Ganti titik berangkat</button>`,
    );
  }

  function pilihSekolah(id: string) {
    simpanan.ubah({ sekolahKu: id });
    const x = sekolahKu();
    if (x) peta.flyTo(x.posisi, Math.max(peta.getZoom(), 16), { duration: 0.6 });
    gambarSekolah();
    daftarSekolah();
    hitungRute();
  }

  function segarkanModa() {
    wadah
      .querySelectorAll('[data-moda]')
      .forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset['moda'] === keadaan.moda)));
    gambarTitik();
    hitungRute();
  }

  peta.on('click', (e: L.LeafletMouseEvent) => {
    keadaan.berangkat = [e.latlng.lat, e.latlng.lng];
    hitungRute();
  });

  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-moda],[data-lapisan],[data-zoom],[data-sekolah],[data-jenjang],[data-hapus-berangkat]',
    );
    if (!el) return;
    const d = el.dataset;
    if (d['moda']) {
      keadaan.moda = d['moda'] as Moda;
      segarkanModa();
    } else if (d['lapisan']) {
      keadaan.lapisan = d['lapisan'] as Lapisan;
      aturLapisan();
    } else if (d['zoom']) peta.setZoom(peta.getZoom() + Number(d['zoom']));
    else if (d['sekolah']) pilihSekolah(d['sekolah']);
    else if (d['jenjang']) {
      const j = d['jenjang'] as Jenjang;
      const kini = simpanan.get().jenjangPeta;
      const baru = kini.includes(j) ? kini.filter((x) => x !== j) : [...kini, j];
      simpanan.ubah({ jenjangPeta: baru });
      el.setAttribute('aria-pressed', String(baru.includes(j)));
      gambarSekolah();
      daftarSekolah();
    } else if ('hapusBerangkat' in d) {
      keadaan.berangkat = null;
      hitungRute();
    }
  });
  wadah.querySelector<HTMLInputElement>('[data-hanya-caringin]')!.addEventListener('change', (e) => {
    keadaan.hanyaCaringin = (e.target as HTMLInputElement).checked;
    gambarSekolah();
    daftarSekolah();
  });
  wadah.querySelector<HTMLInputElement>('#cari-sekolah')!.addEventListener('input', (e) => {
    keadaan.cari = (e.target as HTMLInputElement).value;
    gambarSekolah();
    daftarSekolah();
  });

  const amatiTema = new MutationObserver(gambarDasar);
  amatiTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  void Promise.all([import('@data/peta/jaringan.json'), import('@data/peta/sekolah.json')]).then(([j, sk]) => {
    data = j.default as unknown as typeof data;
    graf = bangunGraf(data!);
    sekolah = (sk.default as unknown as { sekolah: Sekolah[] }).sekolah;
    wadah.querySelector('[data-memuat]')?.remove();
    if (!navigator.onLine) keadaan.lapisan = 'ringkas';
    aturLapisan();
    gambarSekolah();
    daftarSekolah();
    gambarTitik();
    const x = sekolahKu();
    if (x) peta.setView(x.posisi, 16);
    else peta.fitBounds(L.latLngBounds(titikDari(data!.batas.flat())), { padding: [10, 10] });
    hitungRute();
  });

  const ukur = new ResizeObserver(() => peta.invalidateSize());
  ukur.observe(elPeta);

  return () => {
    ukur.disconnect();
    amatiTema.disconnect();
    peta.remove();
  };
}
