// SPDX-License-Identifier: GPL-3.0-or-later
import { daftarBab, dataVideo } from '../data';
import { gambarSampul, putarVideo } from '../komponen/pemutar';
import { formatDurasi } from '../lib/waktu';

/** Topik video yang paling dekat dengan setiap bab. */
const TOPIK_BAB: Record<string, string> = {
  berjalan: 'menyeberang',
  menyeberang: 'menyeberang',
  angkot: 'etika',
  sepeda: 'sepeda',
  bonceng: 'sepeda',
  hujan: 'etika',
  truk: 'etika',
};
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';

export function tampilPanduan(wadah: HTMLElement, param: string[]): void {
  const bab = daftarBab.find((b) => b.id === param[0]) ?? daftarBab[0]!;
  simpanan.tandai('babDibaca', bab.id);
  const dibaca = simpanan.get().babDibaca;
  const indeks = daftarBab.indexOf(bab);
  const berikut = daftarBab[indeks + 1];
  const terkait = dataVideo.video.filter((v) => v.topik === (TOPIK_BAB[bab.id] ?? 'menyeberang')).slice(0, 3);

  pasang(
    wadah,
    html`<div class="halaman halaman-panduan">
      <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
      <header class="kepala-halaman">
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
          <section class="bab-video" aria-labelledby="judul-terkait">
            <h3 id="judul-terkait">Video terkait</h3>
            <ul role="list" class="deret-video">
              ${terkait.map((v) => {
                const sampul = gambarSampul(v);
                return html`<li>
                  <button class="video-kecil" data-video="${v.id}" aria-label="Putar ${v.judul}">
                    <span class="video-kecil-sampul">
                      ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
                      <span class="durasi">${formatDurasi(v.durasi)}</span>
                    </span>
                    <span class="video-kecil-judul">${v.judul}</span>
                  </button>
                </li>`;
              })}
            </ul>
          </section>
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
  wadah.querySelector('.bab-video')?.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-video]');
    const v = el && dataVideo.video.find((x) => x.id === el.dataset['video']);
    if (v) putarVideo(v);
  });
  wadah.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
}
