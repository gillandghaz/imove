// SPDX-License-Identifier: GPL-3.0-or-later
import { bankSoal, daftarBab, daftarDoa, daftarRambu, daftarTips, dataVideo, soalPerPutaran } from '../data';
import type { Video } from '../data/tipe';
import { gambarSampul, putarVideo } from '../komponen/pemutar';
import { html, mentah, pasang } from '../lib/html';
import { ikon, type NamaIkon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { durasiLisan, formatDurasi, nomorHari, sapaan } from '../lib/waktu';
import { piktogram } from '../rambu/gambar';

interface Menu {
  href: string;
  warna: 'hijau' | 'biru' | 'kuning' | 'coklat';
  judul: string;
  isi: string;
  meta: string;
  ikon: NamaIkon | null;
  gambar?: string;
}

const MENU: Menu[] = [
  {
    href: '#/panduan',
    warna: 'hijau',
    judul: 'Panduan Lalu Lintas',
    isi: 'Berjalan, menyeberang, bersepeda, dan naik angkot.',
    meta: `${daftarBab.length} bab`,
    ikon: 'buku',
  },
  {
    href: '#/rambu',
    warna: 'biru',
    judul: 'Kamus Rambu',
    isi: 'Arti bentuk dan warna rambu di jalan.',
    meta: `${daftarRambu.length} rambu`,
    ikon: 'peringatan',
  },
  {
    href: '#/kuis',
    warna: 'kuning',
    judul: 'Kuis Seru',
    isi: 'Uji pemahamanmu dengan soal singkat.',
    meta: `${soalPerPutaran} soal dari ${bankSoal.length}`,
    ikon: 'tanya',
  },
  {
    href: '#/doa',
    warna: 'coklat',
    judul: 'Doa Perjalanan',
    isi: 'Doa sebelum berangkat dan saat tiba.',
    meta: `${daftarDoa.length} doa`,
    ikon: null,
    gambar: piktogram('masjid', '#fff', 26).replaceAll('#1F5FAD', '#7a4f2f'),
  },
];

function kartuVideo(v: Video) {
  const sampul = gambarSampul(v);
  const sudah = simpanan.get().videoDitonton.includes(v.id);
  return html`<li>
    <button
      class="video-kecil"
      data-video="${v.id}"
      aria-label="${v.judul}, ${durasiLisan(v.durasi)}${sudah ? ', sudah ditonton' : ''}"
    >
      <span class="video-kecil-sampul">
        ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
        <span class="durasi">${formatDurasi(v.durasi)}</span>
        ${sudah ? html`<span class="tanda-ditonton">${ikon('centang', 12)}</span>` : ''}
      </span>
      <span class="video-kecil-judul">${v.judul}</span>
      <span class="video-kecil-kanal">${v.kanal}</span>
    </button>
  </li>`;
}

export function tampilBeranda(wadah: HTMLElement): void {
  const sekarang = new Date();
  const k = simpanan.get();
  const nama = k.nama.trim();
  let indeksTips = nomorHari(sekarang) % daftarTips.length;
  const unggulan = dataVideo.video.find((v) => v.id === dataVideo.unggulan) ?? dataVideo.video[0]!;
  const sampul = gambarSampul(unggulan);
  const tanggal = sekarang.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  // Video berikutnya yang belum ditonton, selain video hari ini.
  const lain = dataVideo.video.filter((v) => v.id !== unggulan.id);
  const belum = lain.filter((v) => !k.videoDitonton.includes(v.id));
  const pilihan = (belum.length >= 4 ? belum : lain).slice(0, 4);
  const babBerikut = daftarBab.find((b) => !k.babDibaca.includes(b.id)) ?? daftarBab[0]!;
  const kemajuan = [
    { label: 'Video ditonton', nilai: k.videoDitonton.length, dari: dataVideo.video.length, warna: 'biru' },
    { label: 'Bab panduan dibaca', nilai: k.babDibaca.length, dari: daftarBab.length, warna: 'aksen' },
    { label: 'Skor kuis terbaik', nilai: k.kuisTerbaik, dari: soalPerPutaran, warna: 'kuning' },
  ];

  pasang(
    wadah,
    html`<div class="halaman beranda">
      <section class="pelat kotak-sapa" aria-labelledby="sapaan">
        <p class="kecil-redup">${tanggal}</p>
        <h1 id="sapaan">${sapaan(sekarang.getHours())}${nama ? `, ${nama}` : ''}</h1>
        <div class="pengingat" aria-live="polite">
          <span class="pengingat-ikon">${ikon('peringatan', 18)}</span>
          <div>
            <p class="pengingat-judul" data-tips-judul></p>
            <p class="pengingat-isi" data-tips-isi></p>
          </div>
          <button class="tombol kecil ikon-saja" data-tips-lain aria-label="Pengingat lain">${ikon('ulang', 16)}</button>
        </div>
        <a class="tombol hijau" href="#/peta">${ikon('peta', 18)} Cek rute aman ke sekolah</a>
      </section>

      <section class="pelat kotak-video" aria-labelledby="judul-video">
        <button
          class="sampul-besar"
          data-putar
          aria-label="Putar video ${unggulan.judul}, ${durasiLisan(unggulan.durasi)}"
        >
          ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
          <span class="sampul-putar">${ikon('putar', 22)}</span>
          <span class="durasi">${formatDurasi(unggulan.durasi)}</span>
        </button>
        <div class="kotak-video-teks">
          <p class="kecil-redup">Video hari ini</p>
          <h2 id="judul-video">${unggulan.judul}</h2>
          <p class="kecil-redup">${unggulan.kanal}</p>
        </div>
      </section>

      <section class="pelat kotak-kemajuan" aria-labelledby="judul-kemajuan">
        <h2 id="judul-kemajuan">Kemajuanmu</h2>
        <ul role="list">
          ${kemajuan.map(
            (m) => html`<li>
              <div class="kemajuan-baris">
                <span>${m.label}</span><strong>${m.nilai}/${m.dari}</strong>
              </div>
              <div
                class="meter"
                role="progressbar"
                aria-label="${m.label}"
                aria-valuemin="0"
                aria-valuemax="${m.dari}"
                aria-valuenow="${m.nilai}"
              >
                <span
                  style="--isi:${Math.min(100, Math.round((m.nilai / Math.max(1, m.dari)) * 100))}%; --warna-meter: var(--${m.warna})"
                ></span>
              </div>
            </li>`,
          )}
        </ul>
        <a class="tombol" href="#/panduan/${babBerikut.id}">${ikon('buku', 18)} Lanjut: ${babBerikut.judul}</a>
      </section>

      <nav class="deret-menu" aria-label="Menu belajar">
        <ul role="list">
          ${MENU.map(
            (m) => html`<li>
              <a class="pelat menu" href="${m.href}">
                <span class="menu-ikon ikon-${m.warna}">${m.ikon ? ikon(m.ikon, 22) : mentah(m.gambar ?? '')}</span>
                <span class="menu-teks">
                  <span class="menu-judul">${m.judul}</span>
                  <span class="menu-isi">${m.isi}</span>
                </span>
                <span class="tambahan">${m.meta}</span>
              </a>
            </li>`,
          )}
        </ul>
      </nav>

      <section class="kotak-tonton" aria-labelledby="judul-tonton">
        <div class="baris-judul">
          <h2 id="judul-tonton">Tonton berikutnya</h2>
          <a class="tombol kecil" href="#/edukasi">Semua video ${ikon('lanjut', 16)}</a>
        </div>
        <ul role="list" class="deret-video">
          ${pilihan.map(kartuVideo)}
        </ul>
      </section>
    </div>`,
  );

  const tampilTips = () => {
    const t = daftarTips[indeksTips]!;
    wadah.querySelector('[data-tips-judul]')!.textContent = t.judul;
    wadah.querySelector('[data-tips-isi]')!.textContent = t.isi;
  };
  tampilTips();
  wadah.querySelector('[data-tips-lain]')!.addEventListener('click', () => {
    indeksTips = (indeksTips + 1) % daftarTips.length;
    tampilTips();
  });
  wadah.querySelector('[data-putar]')!.addEventListener('click', () => putarVideo(unggulan));
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-video]');
    const v = el && dataVideo.video.find((x) => x.id === el.dataset['video']);
    if (v) putarVideo(v);
  });
  wadah.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
}
