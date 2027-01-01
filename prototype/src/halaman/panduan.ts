// SPDX-License-Identifier: GPL-3.0-or-later
import { daftarBab } from '../data';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';

export function tampilPanduan(wadah: HTMLElement, param: string[]): void {
  const bab = daftarBab.find((b) => b.id === param[0]) ?? daftarBab[0]!;
  simpanan.tandai('babDibaca', bab.id);
  const dibaca = simpanan.get().babDibaca;
  const indeks = daftarBab.indexOf(bab);
  const berikut = daftarBab[indeks + 1];

  pasang(
    wadah,
    html`<div class="halaman halaman-panduan">
      <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
      <header class="kepala-halaman pelat biru">
        <div>
          <h1>Panduan Lalu Lintas</h1>
          <p>Dasar aturan lalu lintas untuk pelajar, disusun dari UU No. 22 Tahun 2009 dan imbauan keselamatan.</p>
        </div>
      </header>
      <div class="panduan-tata">
        <nav aria-label="Daftar bab">
          <ol role="list" class="daftar-bab">
            ${daftarBab.map(
              (b) =>
                html`<li>
                  <a
                    href="#/panduan/${b.id}"
                    class="bab-tautan warna-${b.warna}"
                    ${b.id === bab.id ? html`aria-current="page"` : ''}
                  >
                    <span class="titik-warna"></span>
                    <span>${b.judul}</span>
                    ${dibaca.includes(b.id) ? html`<span class="bab-centang" aria-label="sudah dibaca">${ikon('centang', 16)}</span>` : ''}
                  </a>
                </li>`,
            )}
          </ol>
        </nav>
        <article class="pelat polos bab" aria-labelledby="judul-bab">
          <h2 id="judul-bab">${bab.judul}</h2>
          <p class="bab-ringkas">${bab.ringkas}</p>
          <h3>Langkahnya</h3>
          <ol class="langkah">
            ${bab.langkah.map((l) => html`<li>${l}</li>`)}
          </ol>
          <div class="ingat pelat kuning">
            <h3>${ikon('peringatan', 20)} Ingat</h3>
            <ul>
              ${bab.ingat.map((l) => html`<li>${l}</li>`)}
            </ul>
          </div>
          <p class="bab-dasar">Dasar: ${bab.dasar}</p>
          <div class="bab-bawah">
            ${
              berikut
                ? html`<a class="tombol hijau" href="#/panduan/${berikut.id}"
                    >Bab berikutnya: ${berikut.judul} ${ikon('lanjut', 20)}</a
                  >`
                : html`<a class="tombol kuning" href="#/kuis">Uji dirimu di Kuis Seru ${ikon('lanjut', 20)}</a>`
            }
          </div>
        </article>
      </div>
    </div>`,
  );
}
