// SPDX-License-Identifier: GPL-3.0-or-later
import '@fontsource/overpass/600.css';
import '@fontsource/overpass/800.css';
import '@fontsource/overpass/900.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import './gaya/token.css';
import './gaya/dasar.css';
import './gaya/tata.css';
import './gaya/komponen.css';
import './gaya/beranda.css';
import './gaya/halaman.css';

import { bukaDarurat } from './komponen/darurat';
import { html, mentah, pasang } from './lib/html';
import { ikon } from './lib/ikon';
import { simpanan, type Keadaan } from './lib/simpan';
import { cariRute } from './rute';

const NAV: { id: string; label: string }[] = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'peta', label: 'Peta Aman' },
  { id: 'edukasi', label: 'Edukasi' },
  { id: 'lainnya', label: 'Lainnya' },
];

/** Tanda merek: tiang lampu dengan lampu hijau menyala. */
export const TANDA_MEREK = mentah(`<svg class="merek-tanda" viewBox="0 0 28 34" aria-hidden="true">
  <rect x="2" y="1" width="24" height="32" rx="6" fill="#1b2328"/>
  <circle cx="14" cy="9" r="4.5" fill="#4a555b"/><circle cx="14" cy="17" r="4.5" fill="#4a555b"/><circle cx="14" cy="25" r="4.5" fill="#3fb37a"/>
</svg>`);

/** Panah lajur ke bawah, seperti di papan portal di atas jalan tol. */
const PANAH = mentah(
  `<svg class="panah" viewBox="0 0 22 16" aria-hidden="true"><path d="M11 16 L2 6 H8 V0 H14 V6 H20 Z" fill="currentColor"/></svg>`,
);

function terapkanPengaturan(k: Readonly<Keadaan>) {
  const akar = document.documentElement;
  akar.dataset['ukuran'] = k.ukuranTeks;
  const gelap = k.tema === 'gelap' || (k.tema === 'sistem' && matchMedia('(prefers-color-scheme: dark)').matches);
  akar.dataset['tema'] = gelap ? 'gelap' : 'terang';
  akar.dataset['gerak'] = k.kurangiGerak ? 'kurang' : 'normal';
}

function kerangka(app: HTMLElement) {
  pasang(
    app,
    html`<a class="lompat" href="#isi">Langsung ke isi</a>
      <div class="aplikasi">
        <header class="portal">
          <nav class="portal-balok" aria-label="Navigasi utama">
            <a class="pelat merek" href="#/beranda" aria-label="iMove, ke Beranda"><span>${TANDA_MEREK}iMove</span></a>
            ${NAV.map((n) => html`<a class="pelat hijau papan-nav" href="#/${n.id}" data-nav="${n.id}"><span>${n.label}</span>${PANAH}</a>`)}
            <button class="pelat merah papan-darurat" data-darurat-rel aria-label="Darurat, nomor 112">
              <span class="angka" aria-hidden="true">112</span><span aria-hidden="true">Darurat</span>
            </button>
          </nav>
        </header>
        <main class="utama" id="isi" tabindex="-1"></main>
      </div>
      <div class="status-jaringan" data-offline hidden>
        ${ikon('offline', 18)} Offline: peta ringkas dan isi tetap bisa dipakai
      </div>`,
  );
  app.querySelector('[data-darurat-rel]')!.addEventListener('click', bukaDarurat);
}

let bersihkan: (() => void) | undefined;

function render(utama: HTMLElement, transisi = true) {
  const { rute, param, nav } = cariRute(location.hash);
  document.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((a) => {
    if (a.dataset['nav'] === nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const ganti = () => {
    bersihkan?.();
    utama.replaceChildren();
    bersihkan = rute.tampil(utama, param) ?? undefined;
    document.title = `${rute.judul} | iMove`;
    window.scrollTo({ top: 0 });
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (transisi && doc.startViewTransition && document.documentElement.dataset['gerak'] !== 'kurang')
    doc.startViewTransition(ganti);
  else ganti();
}

function mulai() {
  const app = document.getElementById('app')!;
  terapkanPengaturan(simpanan.get());
  simpanan.dengar(terapkanPengaturan);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => terapkanPengaturan(simpanan.get()));

  kerangka(app);
  const utama = app.querySelector<HTMLElement>('.utama')!;
  const offline = app.querySelector<HTMLElement>('[data-offline]')!;
  const cekJaringan = () => (offline.hidden = navigator.onLine);
  addEventListener('online', cekJaringan);
  addEventListener('offline', cekJaringan);
  cekJaringan();

  if (!location.hash) history.replaceState(null, '', '#/beranda');
  addEventListener('hashchange', () => render(utama));
  render(utama, false);

  if (!simpanan.get().sudahSambutan)
    void import('./komponen/sambutan').then((m) => m.bukaSambutan(() => render(utama, false)));
}

mulai();
