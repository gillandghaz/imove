// SPDX-License-Identifier: GPL-3.0-or-later
import { daftarDoa } from '../data';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';

let tampilLatin = true;
let ukuranArab = 1;

export function tampilDoa(wadah: HTMLElement): void {
  const gambar = () => {
    pasang(
      wadah,
      html`<div class="halaman halaman-doa" style="--ukuran-arab:${ukuranArab}">
        <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
        <header class="kepala-halaman pelat coklat">
          <div>
            <h1>Doa Perjalanan</h1>
            <p>Doa-doa pendek sebelum berangkat, di kendaraan, dan saat tiba di tujuan.</p>
          </div>
          <div class="doa-kontrol">
            <label class="saklar"
              ><span>Tampilkan bacaan latin</span><input type="checkbox" data-latin ${tampilLatin ? 'checked' : ''}
            /></label>
            <div class="segmen" role="group" aria-label="Ukuran tulisan Arab">
              <button data-ukuran="-1" aria-label="Perkecil tulisan Arab" ${ukuranArab <= 0.8 ? 'disabled' : ''}>
                ${ikon('kurang', 20)}
              </button>
              <button data-ukuran="1" aria-label="Perbesar tulisan Arab" ${ukuranArab >= 1.6 ? 'disabled' : ''}>
                ${ikon('tambah', 20)}
              </button>
            </div>
          </div>
        </header>
        <ol role="list" class="daftar-doa">
          ${daftarDoa.map(
            (d) =>
              html`<li>
                <article class="kartu-doa" aria-labelledby="doa-${d.id}">
                  <div class="kartu-doa-kepala">
                    <h2 id="doa-${d.id}">${d.judul}</h2>
                    <span class="lencana">${d.kapan}</span>
                  </div>
                  <p class="arab" lang="ar" dir="rtl">${d.arab}</p>
                  ${tampilLatin ? html`<p class="latin">${d.latin}</p>` : ''}
                  <p class="arti">${d.arti}</p>
                  <p class="sumber-doa">${d.sumber}</p>
                </article>
              </li>`,
          )}
        </ol>
        <p class="catatan-kecil">Teks doa sebaiknya diperiksa kembali bersama guru Pendidikan Agama Islam.</p>
      </div>`,
    );
  };
  gambar();
  wadah.addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('[data-latin]')) {
      tampilLatin = (e.target as HTMLInputElement).checked;
      gambar();
      wadah.querySelector<HTMLElement>('[data-latin]')?.focus();
    }
  });
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ukuran]');
    if (!el) return;
    const arah = Number(el.dataset['ukuran']);
    ukuranArab = Math.min(1.6, Math.max(0.8, Math.round((ukuranArab + arah * 0.2) * 10) / 10));
    gambar();
    wadah.querySelector<HTMLElement>(`[data-ukuran="${arah}"]`)?.focus();
  });
}
