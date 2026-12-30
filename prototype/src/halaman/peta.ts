// SPDX-License-Identifier: GPL-3.0-or-later
import '../gaya/peta.css';
import L from 'leaflet';
import pengaturanPeta from '@data/peta/pengaturan.json';
import titikData from '@data/peta/titik.json';
import type { Moda, PengaturanPeta, PetaDasar, Rute, TitikRawan } from '../data/tipe';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { formatJarak } from '../lib/waktu';

const atur = pengaturanPeta as unknown as PengaturanPeta;
const semuaTitik = titikData.titik as unknown as TitikRawan[];

type Lapisan = 'ringkas' | 'detail';

interface Keadaan {
  moda: Moda;
  lapisan: Lapisan;
  dipilih: string | null;
}

const keadaan: Keadaan = { moda: 'pejalan', lapisan: 'ringkas', dipilih: null };

function warnaCss(nama: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(nama).trim();
}

function ikonTitik(t: TitikRawan) {
  return L.divIcon({
    className: '',
    html: `<span class="penanda-rawan ${t.tingkat}" aria-hidden="true"><span>!</span></span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

const ikonSekolah = L.divIcon({
  className: '',
  html: `<span class="penanda-sekolah" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10 12 4l9 6"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg></span>`,
  iconSize: [44, 52],
  iconAnchor: [22, 50],
});

const ikonZebra = L.divIcon({
  className: '',
  html: `<span class="penanda-zebra" aria-hidden="true"><i></i><i></i><i></i><i></i></span>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const ikonAwal = L.divIcon({
  className: '',
  html: `<span class="penanda-awal" aria-hidden="true"></span>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

export function tampilPeta(wadah: HTMLElement): () => void {
  pasang(
    wadah,
    html`<div class="halaman halaman-peta">
      <div class="peta-tata">
        <section class="peta-wadah" aria-label="Peta sekitar sekolah">
          <div
            class="peta"
            data-peta
            role="region"
            aria-label="Peta interaktif. Daftar rute dan titik rawan juga tersedia di panel samping."
          ></div>

          <div class="peta-atas kaca">
            <div>
              <h1>Peta Aman</h1>
              <p>${atur.nama}</p>
            </div>
            <div class="segmen" role="group" aria-label="Saya berangkat sebagai">
              <button data-moda="pejalan" aria-pressed="true">${ikon('pejalan', 20)} Pejalan kaki</button>
              <button data-moda="sepeda" aria-pressed="false">${ikon('sepeda', 20)} Pesepeda</button>
            </div>
          </div>

          <div class="peta-kontrol">
            <div class="segmen kaca" role="group" aria-label="Jenis peta">
              <button data-lapisan="ringkas" aria-pressed="true">${ikon('lapisan', 18)} Ringkas</button>
              <button data-lapisan="detail" aria-pressed="false">Detail</button>
            </div>
            <button class="tombol kaca ikon-saja" data-ke-sekolah aria-label="Pusatkan peta ke sekolah">
              ${ikon('lokasi', 22)}
            </button>
            <div class="zoom kaca" role="group" aria-label="Perbesar peta">
              <button data-zoom="1" aria-label="Perbesar">${ikon('tambah', 22)}</button>
              <button data-zoom="-1" aria-label="Perkecil">${ikon('kurang', 22)}</button>
            </div>
          </div>

          <div class="legenda kaca" aria-label="Keterangan warna">
            <span><i class="garis-legenda aman"></i>Jalur tenang, ada trotoar atau jalan kampung</span>
            <span><i class="garis-legenda waspada"></i>Menyusuri Jalan Raya, tetap di tepi</span>
            <span><i class="titik-legenda bahaya">!</i>Titik bahaya</span>
            <span><i class="titik-legenda waspada">!</i>Perlu waspada</span>
            <span><i class="zebra-legenda"></i>Zebra cross</span>
          </div>
        </section>

        <aside class="peta-samping" aria-label="Rute dan titik rawan">
          <div data-detail></div>
          <section>
            <h2>Rute ke sekolah</h2>
            <ul role="list" class="daftar-rute" data-daftar-rute></ul>
          </section>
          <section>
            <h2>Titik rawan</h2>
            <ul role="list" class="daftar-titik" data-daftar-titik></ul>
          </section>
          <p class="catatan-kecil">
            Rute dan titik rawan masih berupa contoh. Cek langsung di lapangan bersama guru atau orang tua sebelum
            dipakai.
          </p>
        </aside>
      </div>
    </div>`,
  );

  const elPeta = wadah.querySelector<HTMLElement>('[data-peta]')!;
  const peta = L.map(elPeta, {
    zoomControl: false,
    attributionControl: true,
    minZoom: 14,
    maxZoom: 19,
    zoomSnap: 0.5,
  }).setView(atur.pusat, atur.zoom);
  peta.attributionControl.setPrefix(false);
  const [s, b, u, t] = atur.batas;
  peta.setMaxBounds(L.latLngBounds([s - 0.01, b - 0.01], [u + 0.01, t + 0.01]));

  const grupDasar = L.layerGroup().addTo(peta);
  const grupRute = L.layerGroup().addTo(peta);
  const grupTitik = L.layerGroup().addTo(peta);
  let ubinDetail: L.TileLayer | null = null;
  let dasar: PetaDasar | null = null;
  let semuaRute: Rute[] = [];
  const garisRute = new Map<string, L.Polyline[]>();

  L.marker(atur.sekolah.posisi, { icon: ikonSekolah, title: atur.sekolah.nama, keyboard: false, zIndexOffset: 1000 })
    .bindTooltip(atur.sekolah.nama, { direction: 'top', offset: [0, -46] })
    .addTo(peta);

  function gambarDasar() {
    grupDasar.clearLayers();
    if (!dasar) return;
    const gelap = document.documentElement.dataset['tema'] === 'gelap';
    const detail = keadaan.lapisan === 'detail';
    elPeta.dataset['jenisPeta'] = keadaan.lapisan;
    if (!detail) {
      for (const bg of dasar.bangunan)
        L.polygon(bg, {
          stroke: false,
          fillColor: gelap ? '#33444d' : '#dfe6e1',
          fillOpacity: 1,
          interactive: false,
        }).addTo(grupDasar);
      for (const sg of dasar.sungai)
        L.polyline(sg.c, {
          color: gelap ? '#3d6a8a' : '#a9cfe6',
          weight: sg.jenis === 'sungai' ? 7 : 3,
          interactive: false,
        }).addTo(grupDasar);
      const lebar = { raya: 12, tol: 10, sedang: 7, kecil: 4.5, setapak: 2 } as const;
      const urutan = ['setapak', 'kecil', 'sedang', 'tol', 'raya'] as const;
      for (const k of urutan) {
        for (const j of dasar.jalan.filter((x) => x.k === k)) {
          if (k !== 'setapak')
            L.polyline(j.c, {
              color: gelap ? '#0f171b' : '#c6d1cc',
              weight: lebar[k] + 3,
              lineCap: 'round',
              interactive: false,
            }).addTo(grupDasar);
          L.polyline(j.c, {
            color:
              k === 'raya'
                ? gelap
                  ? '#5b5340'
                  : '#fbe6b0'
                : k === 'tol'
                  ? gelap
                    ? '#4a4f55'
                    : '#e1e3e0'
                  : gelap
                    ? '#2b3a42'
                    : '#ffffff',
            weight: lebar[k],
            lineCap: 'round',
            dashArray: k === 'setapak' ? '2 6' : undefined,
            interactive: false,
          }).addTo(grupDasar);
        }
      }
    }
    for (const z of dasar.zebra) L.marker(z, { icon: ikonZebra, keyboard: false, interactive: false }).addTo(grupDasar);
  }

  function aturLapisan() {
    if (keadaan.lapisan === 'detail') {
      if (!ubinDetail) {
        ubinDetail = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          subdomains: 'abcd',
          maxZoom: 19,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, © <a href="https://carto.com/attributions">CARTO</a>',
        });
      }
      ubinDetail.addTo(peta);
    } else {
      ubinDetail?.remove();
      peta.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
    }
    elPeta.classList.toggle('peta-ringkas', keadaan.lapisan === 'ringkas');
    gambarDasar();
  }

  function gambarRute() {
    grupRute.clearLayers();
    garisRute.clear();
    const hijau = warnaCss('--hijau-500');
    const kuning = warnaCss('--kuning-500');
    for (const r of semuaRute.filter((x) => x.moda === keadaan.moda)) {
      const garis: L.Polyline[] = [];
      for (const sg of r.segmen) {
        garis.push(
          L.polyline(sg.c, {
            color: '#ffffff',
            weight: 11,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round',
            interactive: false,
          }).addTo(grupRute),
        );
        const g = L.polyline(sg.c, {
          color: sg.status === 'aman' ? hijau : kuning,
          weight: 6.5,
          lineCap: 'round',
          lineJoin: 'round',
          dashArray: sg.status === 'waspada' ? '1 11' : undefined,
        }).addTo(grupRute);
        g.on('click', () => pilih(r.id));
        garis.push(g);
      }
      const awal = r.segmen[0]?.c[0];
      if (awal)
        L.marker(awal, { icon: ikonAwal, keyboard: false })
          .bindTooltip(r.nama, { direction: 'top', offset: [0, -10] })
          .on('click', () => pilih(r.id))
          .addTo(grupRute);
      garisRute.set(r.id, garis);
    }
  }

  function gambarTitik() {
    grupTitik.clearLayers();
    for (const t of semuaTitik.filter((x) => x.moda.includes(keadaan.moda))) {
      L.marker(t.posisi, { icon: ikonTitik(t), title: t.nama, alt: t.nama, riseOnHover: true })
        .on('click', () => pilih(t.id))
        .addTo(grupTitik);
    }
  }

  function daftar() {
    const rute = semuaRute.filter((x) => x.moda === keadaan.moda);
    pasang(
      wadah.querySelector('[data-daftar-rute]')!,
      html`${rute.map(
        (r) =>
          html`<li>
            <button
              class="kartu-rute ${keadaan.dipilih === r.id ? 'aktif' : ''}"
              data-pilih="${r.id}"
              aria-pressed="${keadaan.dipilih === r.id}"
            >
              <span class="kartu-rute-kepala"
                ><strong>${r.nama}</strong><span>${formatJarak(r.jarak)}, ±${r.menit} menit</span></span
              >
              <span class="kartu-rute-meter" aria-label="${r.persenAman}% lewat jalur tenang"
                ><span style="--isi:${r.persenAman}%"></span
              ></span>
              <span class="kartu-rute-isi">${r.persenAman}% lewat jalur tenang. ${r.ringkasan}</span>
            </button>
          </li>`,
      )}`,
    );
    const titik = semuaTitik.filter((x) => x.moda.includes(keadaan.moda));
    pasang(
      wadah.querySelector('[data-daftar-titik]')!,
      html`${titik.map(
        (t) =>
          html`<li>
            <button
              class="kartu-titik ${keadaan.dipilih === t.id ? 'aktif' : ''}"
              data-pilih="${t.id}"
              aria-pressed="${keadaan.dipilih === t.id}"
            >
              <span class="titik-legenda ${t.tingkat}" aria-hidden="true">!</span>
              <span
                ><strong>${t.nama}</strong
                ><span class="sr">, ${t.tingkat === 'bahaya' ? 'bahaya' : 'perlu waspada'}</span
                ><span class="kartu-titik-isi">${t.masalah}</span></span
              >
            </button>
          </li>`,
      )}`,
    );
  }

  function detail() {
    const el = wadah.querySelector<HTMLElement>('[data-detail]')!;
    const t = semuaTitik.find((x) => x.id === keadaan.dipilih);
    if (!t) {
      el.replaceChildren();
      return;
    }
    pasang(
      el,
      html`<article class="detail-titik ${t.tingkat}" aria-live="polite">
        <div class="detail-titik-kepala">
          <span class="lencana ${t.tingkat === 'bahaya' ? 'merah' : 'kuning'}"
            >${ikon('peringatan', 16)} ${t.tingkat === 'bahaya' ? 'Bahaya' : 'Perlu waspada'}</span
          >
          <button class="tombol ikon-saja kecil" data-tutup-detail aria-label="Tutup detail">
            ${ikon('tutup', 20)}
          </button>
        </div>
        <h2>${t.nama}</h2>
        <p><strong>Masalahnya:</strong> ${t.masalah}</p>
        <p><strong>Yang sebaiknya dilakukan:</strong> ${t.saran}</p>
      </article>`,
    );
  }

  function pilih(id: string) {
    keadaan.dipilih = keadaan.dipilih === id ? null : id;
    const t = semuaTitik.find((x) => x.id === id);
    const r = semuaRute.find((x) => x.id === id);
    if (keadaan.dipilih && t) peta.flyTo(t.posisi, 17.5, { duration: 0.6 });
    if (keadaan.dipilih && r) {
      const g = garisRute.get(r.id);
      if (g?.length) peta.flyToBounds(L.featureGroup(g).getBounds().pad(0.25), { duration: 0.6 });
    }
    for (const [rid, gs] of garisRute) {
      const redup =
        keadaan.dipilih !== null && semuaRute.some((x) => x.id === keadaan.dipilih) && rid !== keadaan.dipilih;
      gs.forEach((g) => g.setStyle({ opacity: redup ? 0.25 : g.options.color === '#ffffff' ? 0.95 : 1 }));
    }
    daftar();
    detail();
  }

  function segarkan() {
    keadaan.dipilih = null;
    wadah
      .querySelectorAll<HTMLButtonElement>('[data-moda]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['moda'] === keadaan.moda)));
    wadah
      .querySelectorAll<HTMLButtonElement>('[data-lapisan]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['lapisan'] === keadaan.lapisan)));
    gambarRute();
    gambarTitik();
    daftar();
    detail();
  }

  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-moda],[data-lapisan],[data-pilih],[data-zoom],[data-ke-sekolah],[data-tutup-detail]',
    );
    if (!el) return;
    if (el.dataset['moda']) {
      keadaan.moda = el.dataset['moda'] as Moda;
      segarkan();
    } else if (el.dataset['lapisan']) {
      keadaan.lapisan = el.dataset['lapisan'] as Lapisan;
      aturLapisan();
      segarkan();
    } else if (el.dataset['pilih']) pilih(el.dataset['pilih']);
    else if (el.dataset['zoom']) peta.setZoom(peta.getZoom() + Number(el.dataset['zoom']));
    else if ('keSekolah' in el.dataset) peta.flyTo(atur.sekolah.posisi, 17, { duration: 0.6 });
    else if ('tutupDetail' in el.dataset) pilih(keadaan.dipilih!);
  });

  const amatiTema = new MutationObserver(() => {
    gambarDasar();
    gambarRute();
  });
  amatiTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  void Promise.all([import('@data/peta/dasar.json'), import('@data/peta/rute.json')]).then(([d, r]) => {
    dasar = d.default as unknown as PetaDasar;
    semuaRute = (r.default as unknown as { rute: Rute[] }).rute;
    if (!navigator.onLine) keadaan.lapisan = 'ringkas';
    aturLapisan();
    segarkan();
  });

  const ukur = new ResizeObserver(() => peta.invalidateSize());
  ukur.observe(elPeta);

  return () => {
    ukur.disconnect();
    amatiTema.disconnect();
    peta.remove();
  };
}
