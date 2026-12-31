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
import { ikon, type NamaIkon } from './lib/ikon';
import { simpanan, type Keadaan } from './lib/simpan';
import { cariRute } from './rute';

const NAV: { id: string; label: string; ikon: NamaIkon }[] = [
  { id: 'beranda', label: 'Beranda', ikon: 'beranda' },
  { id: 'peta', label: 'Peta Aman', ikon: 'peta' },
  { id: 'edukasi', label: 'Edukasi', ikon: 'edukasi' },
  { id: 'lainnya', label: 'Lainnya', ikon: 'lainnya' },
];

/** Tanda merek: huruf i dengan titik berupa lampu hijau. */
export const TANDA_MEREK = mentah(`<svg class="merek-tanda" viewBox="0 0 40 40" aria-hidden="true">
  <rect x="4" y="2" width="32" height="36" rx="11" fill="#172127"/>
  <circle cx="20" cy="12" r="6.5" fill="#39a774"/><circle cx="20" cy="12" r="10" fill="#39a774" opacity=".28"/>
  <rect x="16.5" y="21" width="7" height="12" rx="3.5" fill="#f3f7f5"/>
</svg>`);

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
        <nav class="rel" aria-label="Navigasi utama">
          <div class="rel-badan">
            <a class="merek" href="#/beranda" aria-label="iMove, ke Beranda">${TANDA_MEREK}<span>iMove</span></a>
            <ul role="list" class="rel-daftar">
              ${NAV.map(
                (n) =>
                  html`<li>
                    <a class="rel-item" href="#/${n.id}" data-nav="${n.id}">
                      <span class="lampu">${ikon(n.ikon, 24)}</span>
                      <span>${n.label}</span>
                    </a>
                  </li>`,
              )}
            </ul>
            <div class="rel-pengisi"></div>
            <button class="tombol-darurat-rel" data-darurat-rel>
              <span class="lampu">${ikon('darurat', 24)}</span><span>Darurat</span>
            </button>
          </div>
        </nav>
        <main class="utama" id="isi" tabindex="-1"></main>
      </div>
      <div class="status-jaringan" data-offline hidden>
        ${ikon('offline', 18)} Offline: peta ringkas dan isi tetap bisa dipakai
      </div>`,
  );
  app.querySelector('[data-darurat-rel]')!.addEventListener('click', bukaDarurat);
}

let bersihkan: (() => void) | undefined;

/**
 * Setiap halaman memasang pendengar klik pada wadahnya. Kalau wadahnya dipakai ulang, pendengar halaman lama ikut
 * berjalan di halaman baru (misalnya klik video di Beranda malah membuka Edukasi). Karena itu setiap ganti halaman
 * memakai elemen `.utama` baru yang bersih, dengan id, kelas, dan atribut yang sama.
 */
function wadahBaru(): HTMLElement {
  const lama = document.querySelector<HTMLElement>('.utama')!;
  const baru = lama.cloneNode(false) as HTMLElement;
  lama.replaceWith(baru);
  return baru;
}

function render(transisi = true) {
  const { rute, param, nav } = cariRute(location.hash);
  document.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((a) => {
    if (a.dataset['nav'] === nav) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const ganti = () => {
    bersihkan?.();
    bersihkan = undefined;
    const utama = wadahBaru();
    bersihkan = rute.tampil(utama, param) ?? undefined;
    document.title = `${rute.judul} | iMove`;
    utama.scrollTop = 0;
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
  const offline = app.querySelector<HTMLElement>('[data-offline]')!;
  const cekJaringan = () => (offline.hidden = navigator.onLine);
  addEventListener('online', cekJaringan);
  addEventListener('offline', cekJaringan);
  cekJaringan();

  if (!location.hash) history.replaceState(null, '', '#/beranda');
  addEventListener('hashchange', () => render());
  render(false);

  if (!simpanan.get().sudahSambutan)
    void import('./komponen/sambutan').then((m) => m.bukaSambutan(() => render(false)));
}

mulai();
