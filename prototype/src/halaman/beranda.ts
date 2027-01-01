// SPDX-License-Identifier: GPL-3.0-or-later
import { bankSoal, daftarBab, daftarDoa, daftarRambu, daftarTips, dataVideo, soalPerPutaran } from '../data';
import { gambarSampul, putarVideo } from '../komponen/pemutar';
import { html, mentah, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { durasiLisan, formatDurasi, nomorHari, sapaan } from '../lib/waktu';
import { gambarRambu, piktogram } from '../rambu/gambar';

const rambuById = (id: string) => daftarRambu.find((r) => r.id === id)!;

interface Ubin {
  href: string;
  warna: 'hijau' | 'biru' | 'kuning' | 'coklat';
  judul: string;
  isi: string;
  tambahan: string;
  gambar: string;
}

function ubin(u: Ubin) {
  return html`<li class="ubin-wadah">
    <a class="pelat ${u.warna} ubin" href="${u.href}">
      <span class="ubin-gambar">${mentah(u.gambar)}</span>
      <span class="ubin-judul">${u.judul}</span>
      <span class="ubin-isi">${u.isi}</span>
    </a>
    <span class="tambahan" aria-hidden="true">${u.tambahan}</span>
  </li>`;
}

/** Patok kilometer: tiang putih dengan kepala berwarna, dipakai untuk angka kemajuan. */
function patok(label: string, nilai: number, dari: number, warna: string) {
  return html`<li class="patok" style="--warna-patok: var(--pelat-${warna})">
    <span class="patok-kepala" aria-hidden="true"></span>
    <span class="patok-badan">
      <span class="patok-angka">${nilai}<small>/${dari}</small></span>
      <span class="patok-label">${label}</span>
    </span>
    <span class="sr">${nilai} dari ${dari}</span>
  </li>`;
}

export function tampilBeranda(wadah: HTMLElement): void {
  const sekarang = new Date();
  const k = simpanan.get();
  const nama = k.nama.trim();
  let indeksTips = nomorHari(sekarang) % daftarTips.length;
  const unggulan = dataVideo.video.find((v) => v.id === dataVideo.unggulan) ?? dataVideo.video[0]!;
  const sampul = gambarSampul(unggulan);
  const tanggal = sekarang.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  pasang(
    wadah,
    html`<div class="halaman beranda">
      <section class="pelat hijau papan-utama" aria-labelledby="sapaan">
        <div class="papan-sapa">
          <p class="papan-tanggal">${tanggal}</p>
          <h1 id="sapaan">${sapaan(sekarang.getHours())}${nama ? html`,<br />${nama}` : ''}</h1>
          <p class="papan-sub">Cek rute aman sebelum berangkat, lalu belajar satu hal baru hari ini.</p>
        </div>
        <div class="papan-pemisah" aria-hidden="true"></div>
        <div class="papan-video">
          <button class="sampul" data-putar aria-label="Putar video ${unggulan.judul}, ${durasiLisan(unggulan.durasi)}">
            ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <span class="sampul-putar">${ikon('putar', 26)}</span>
            <span class="durasi">${formatDurasi(unggulan.durasi)}</span>
          </button>
          <p class="papan-video-label">Video hari ini</p>
          <h2>${unggulan.judul}</h2>
          <p class="papan-video-kanal">${unggulan.kanal}</p>
        </div>
      </section>

      <section class="pelat kuning pengingat" aria-live="polite" aria-labelledby="judul-pengingat">
        <span class="pengingat-tanda" aria-hidden="true">${mentah(gambarRambu(rambuById('awas-penyeberang')))}</span>
        <div class="pengingat-isi">
          <h2 id="judul-pengingat" data-tips-judul></h2>
          <p data-tips-isi></p>
        </div>
        <button class="tombol kecil" data-tips-lain>${ikon('ulang', 18)} Pengingat lain</button>
      </section>

      <nav aria-label="Menu belajar">
        <ul role="list" class="grid-menu">
          ${ubin({ href: '#/panduan', warna: 'hijau', judul: 'Panduan Lalu Lintas', isi: 'Berjalan, menyeberang, bersepeda, dan naik angkot dengan aman.', tambahan: `${daftarBab.length} bab`, gambar: piktogram('pejalan', '#fff', 84) })}
          ${ubin({ href: '#/rambu', warna: 'biru', judul: 'Kamus Rambu', isi: 'Arti bentuk dan warna rambu yang kamu temui di jalan.', tambahan: `${daftarRambu.length} rambu`, gambar: `<span class="ubin-rambu">${gambarRambu(rambuById('awas-anak'))}</span>` })}
          ${ubin({ href: '#/kuis', warna: 'kuning', judul: 'Kuis Seru', isi: 'Uji pemahamanmu, lalu lihat lampu apa yang kamu dapat.', tambahan: `${soalPerPutaran} soal dari ${bankSoal.length}`, gambar: piktogram('tanya', '#1b2328', 84) })}
          ${ubin({ href: '#/doa', warna: 'coklat', judul: 'Doa Perjalanan', isi: 'Doa sebelum berangkat, di kendaraan, dan saat tiba.', tambahan: `${daftarDoa.length} doa`, gambar: piktogram('masjid', '#fff', 84).replaceAll('#1F5FAD', 'var(--pelat-coklat)') })}
        </ul>
      </nav>

      <section class="kemajuan" aria-labelledby="judul-kemajuan">
        <h2 id="judul-kemajuan">Kemajuanmu</h2>
        <ul role="list" class="deret-patok">
          ${patok('Video ditonton', k.videoDitonton.length, dataVideo.video.length, 'biru')}
          ${patok('Bab dibaca', k.babDibaca.length, daftarBab.length, 'hijau')}
          ${patok('Skor kuis terbaik', k.kuisTerbaik, soalPerPutaran, 'kuning')}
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
  wadah.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));
}
