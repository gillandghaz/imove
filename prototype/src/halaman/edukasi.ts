// SPDX-License-Identifier: GPL-3.0-or-later
import { dataVideo } from '../data';
import type { Video } from '../data/tipe';
import { gambarSampul, putarVideo } from '../komponen/pemutar';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { durasiLisan, formatDurasi } from '../lib/waktu';

let topikAktif = 'semua';

function kartu(v: Video) {
  const sampul = gambarSampul(v);
  const sudah = simpanan.get().videoDitonton.includes(v.id);
  return html`<li>
    <button
      class="kartu-video"
      data-video="${v.id}"
      aria-label="${v.judul}, ${v.kanal}, ${durasiLisan(v.durasi)}${sudah ? ', sudah ditonton' : ''}"
    >
      <span class="kartu-video-sampul">
        ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
        <span class="tombol-putar kecil">${ikon('putar', 20)}</span>
        <span class="durasi">${ikon('jam', 14)} ${formatDurasi(v.durasi)}</span>
        ${sudah ? html`<span class="tanda-ditonton">${ikon('centang', 14)} Sudah ditonton</span>` : ''}
      </span>
      <span class="kartu-video-teks">
        <span class="kartu-video-judul">${v.judul}</span>
        <span class="kartu-video-kanal">${v.kanal}</span>
      </span>
    </button>
  </li>`;
}

const warnaTopik = (warna: string) => `--warna: var(--${warna === 'hijau' ? 'aksen' : warna})`;

export function tampilEdukasi(wadah: HTMLElement): void {
  // Kepala halaman dan deretan tag topik digambar sekali saja. Saat topik diganti, hanya daftar video yang
  // digambar ulang, jadi tag tidak berpindah tempat dan fokus keyboard tetap di tag yang ditekan.
  pasang(
    wadah,
    html`<div class="halaman halaman-edukasi">
      <header class="kepala-halaman">
        <div>
          <h1>Edukasi</h1>
          <p>
            Video animasi singkat tentang keselamatan di jalan. Kamu sudah menonton
            <span data-jumlah-ditonton></span> dari ${dataVideo.video.length} video.
          </p>
        </div>
        <div class="chip-daftar" role="group" aria-label="Pilih topik">
          <button class="chip" data-topik="semua" aria-pressed="${topikAktif === 'semua'}">Semua topik</button>
          ${dataVideo.topik.map(
            (t) =>
              html`<button
                class="chip"
                data-topik="${t.id}"
                aria-pressed="${topikAktif === t.id}"
                style="${warnaTopik(t.warna)}"
              >
                <span class="titik-warna"></span>${t.nama}
              </button>`,
          )}
        </div>
      </header>
      <div data-isi-edukasi></div>
      <p class="catatan-kecil">
        Semua video adalah milik kanal pembuatnya dan diputar langsung dari YouTube dalam mode privasi.
      </p>
    </div>`,
  );
  const elJumlah = wadah.querySelector<HTMLElement>('[data-jumlah-ditonton]')!;
  const elIsi = wadah.querySelector<HTMLElement>('[data-isi-edukasi]')!;

  const gambar = () => {
    const topik = dataVideo.topik.filter((t) => topikAktif === 'semua' || t.id === topikAktif);
    elJumlah.textContent = String(simpanan.get().videoDitonton.length);
    wadah
      .querySelectorAll<HTMLElement>('[data-topik]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['topik'] === topikAktif)));
    pasang(
      elIsi,
      html`${
        !navigator.onLine
          ? html`<p class="pemberitahuan">
              ${ikon('offline', 20)} Perangkat sedang offline. Video YouTube baru bisa diputar setelah tersambung ke
              internet.
            </p>`
          : ''
      }
        <div class="kolom-topik ${topik.length > 1 ? 'semua' : 'satu'}">
          ${topik.map((t) => {
            const daftar = dataVideo.video.filter((v) => v.topik === t.id);
            const menit = Math.round(daftar.reduce((n, v) => n + v.durasi, 0) / 60);
            return html`<section class="kelompok-video" aria-labelledby="topik-${t.id}">
              <div class="kelompok-kepala">
                <h2 id="topik-${t.id}">
                  <span class="titik-warna" style="${warnaTopik(t.warna)}"></span>${t.nama}
                </h2>
                <span class="lencana">${daftar.length} video, total ±${menit} menit</span>
              </div>
              <ul role="list" class="grid-video">
                ${daftar.map((v) => kartu(v))}
              </ul>
            </section>`;
          })}
        </div>`,
    );
    elIsi.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
  };

  gambar();
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-topik],[data-video]');
    if (!el) return;
    if (el.dataset['topik']) {
      if (el.dataset['topik'] === topikAktif) return;
      topikAktif = el.dataset['topik'];
      gambar();
    } else {
      const v = dataVideo.video.find((x) => x.id === el.dataset['video']);
      if (v)
        putarVideo(v, () => {
          gambar();
          wadah.querySelector<HTMLElement>(`[data-video="${CSS.escape(v.id)}"]`)?.focus();
        });
    }
  });
}
