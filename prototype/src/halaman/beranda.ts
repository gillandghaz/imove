// SPDX-License-Identifier: GPL-3.0-or-later
import { bankSoal, daftarBab, daftarDoa, daftarRambu, daftarTips, dataVideo, soalPerPutaran } from '../data';
import { bukaDarurat } from '../komponen/darurat';
import { pasangParalaks, pemandangan } from '../komponen/pemandangan';
import { gambarSampul, putarVideo } from '../komponen/pemutar';
import { html, mentah, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { bagianHari, durasiLisan, formatDurasi, nomorHari, sapaan } from '../lib/waktu';
import { gambarRambu } from '../rambu/gambar';

const rambuById = (id: string) => daftarRambu.find((r) => r.id === id)!;

const ILUSTRASI = {
  panduan: mentah(`<svg viewBox="0 0 200 160" aria-hidden="true">
    <path d="M30 160 L78 36 L122 36 L170 160 Z" fill="#24313a"/><path d="M30 160 L78 36 M170 160 L122 36" stroke="#f4f8f4" stroke-width="3" opacity=".5"/>
    <g fill="#f4f8f4">${[0, 1, 2, 3, 4]
      .map((i) => {
        const y = 48 + i * 23;
        const w = 17 + i * 9;
        return `<rect x="${100 - w}" y="${y}" width="${w * 2}" height="${9 + i * 2.5}" rx="1.5" opacity="${0.7 + i * 0.07}"/>`;
      })
      .join('')}</g>
    <g transform="translate(108 12) scale(.9)" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="30" cy="10" r="8" fill="#fff" stroke="none"/><path d="M28 24 L23 52"/><path d="M27 28 L40 40 M27 28 L15 40" stroke-width="7"/><path d="M23 52 L35 66 L37 82 M23 52 L16 68 L7 80"/>
    </g></svg>`),
  kuis: mentah(`<svg viewBox="0 0 200 160" aria-hidden="true">
    <rect x="58" y="10" width="64" height="150" rx="22" fill="#3b2a05" opacity=".88"/>
    <circle cx="90" cy="44" r="19" fill="#6b4c12"/><circle cx="90" cy="88" r="19" fill="#fff3c9"/><circle cx="90" cy="88" r="30" fill="#fff3c9" opacity=".25"/><circle cx="90" cy="132" r="19" fill="#6b4c12"/>
    <text x="90" y="89" text-anchor="middle" dominant-baseline="central" font-family="Overpass,sans-serif" font-weight="900" font-size="28" fill="#8a5c00">?</text>
    <path d="M140 40 q22 -8 30 10 q6 14 -10 22 q-8 4 -8 14" fill="none" stroke="#3b2a05" stroke-width="9" stroke-linecap="round" opacity=".25"/>
  </svg>`),
  doa: mentah(`<svg viewBox="0 0 200 160" aria-hidden="true">
    <circle cx="150" cy="34" r="20" fill="#f7d58a"/><circle cx="160" cy="28" r="17" fill="#22303a"/>
    <g fill="#f7d58a" opacity=".8"><circle cx="40" cy="26" r="2"/><circle cx="96" cy="16" r="1.6"/><circle cx="120" cy="60" r="1.4"/><circle cx="70" cy="50" r="1.2"/></g>
    <path d="M56 126 Q56 86 96 74 Q136 86 136 126 Z" fill="#f2e6c6" opacity=".95"/>
    <rect x="48" y="124" width="96" height="36" fill="#f2e6c6" opacity=".95"/>
    <rect x="86" y="134" width="20" height="26" rx="10" fill="#22303a"/>
    <path d="M96 74 L96 58" stroke="#f2e6c6" stroke-width="4"/><circle cx="96" cy="54" r="5" fill="#f2e6c6"/>
    <rect x="152" y="78" width="12" height="82" fill="#f2e6c6" opacity=".9"/><path d="M149 80 L158 60 L167 80 Z" fill="#f2e6c6" opacity=".9"/>
  </svg>`),
};

function ubin(o: {
  href: string;
  warna: string;
  judul: string;
  isi: string;
  meta: string;
  gambar: ReturnType<typeof mentah>;
}) {
  return html`<a class="ubin ubin-${o.warna}" href="${o.href}">
    <span class="ubin-teks">
      <span class="ubin-judul">${o.judul}</span>
      <span class="ubin-isi">${o.isi}</span>
      <span class="ubin-meta">${o.meta}</span>
    </span>
    <span class="ubin-gambar">${o.gambar}</span>
  </a>`;
}

export function tampilBeranda(wadah: HTMLElement): () => void {
  const sekarang = new Date();
  const waktu = bagianHari(sekarang.getHours());
  const k = simpanan.get();
  const nama = k.nama.trim();
  let indeksTips = nomorHari(sekarang) % daftarTips.length;
  const unggulan = dataVideo.video.find((v) => v.id === dataVideo.unggulan) ?? dataVideo.video[0]!;
  const sampul = gambarSampul(unggulan);
  const tanggal = sekarang.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  const tumpukRambu = mentah(`<span class="tumpuk-rambu">
      <span>${gambarRambu(rambuById('awas-anak'))}</span>
      <span>${gambarRambu(rambuById('stop'))}</span>
      <span>${gambarRambu(rambuById('tempat-penyeberangan'))}</span>
    </span>`);

  const kemajuan = [
    { label: 'Video ditonton', nilai: k.videoDitonton.length, dari: dataVideo.video.length, warna: 'biru' },
    { label: 'Bab panduan dibaca', nilai: k.babDibaca.length, dari: daftarBab.length, warna: 'hijau' },
    { label: 'Skor kuis terbaik', nilai: k.kuisTerbaik, dari: soalPerPutaran, warna: 'kuning' },
  ];

  pasang(
    wadah,
    html`<div class="halaman beranda">
      <section class="hero" data-waktu="${waktu}" aria-labelledby="sapaan">
        <div class="hero-latar">${mentah(pemandangan(waktu))}</div>
        <div class="hero-atas">
          <div class="hero-teks">
            <p class="hero-tanggal">${tanggal}</p>
            <h1 id="sapaan">${sapaan(sekarang.getHours())}${nama ? `, ${nama}` : ''}</h1>
            <p class="hero-sub">
              ${waktu === 'malam' ? 'Istirahat yang cukup supaya besok berangkat dengan segar.' : 'Siap berangkat? Cek rute aman dan pengingat hari ini.'}
            </p>
          </div>
          <button class="tombol merah tombol-darurat-hero" data-darurat>${ikon('darurat', 22)} Darurat</button>
        </div>
        <article class="hero-video kaca">
          <button
            class="hero-video-sampul"
            data-putar
            aria-label="Putar video ${unggulan.judul}, ${durasiLisan(unggulan.durasi)}"
          >
            ${sampul ? html`<img src="${sampul}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <span class="tombol-putar">${ikon('putar', 26)}</span>
            <span class="durasi">${formatDurasi(unggulan.durasi)}</span>
          </button>
          <div class="hero-video-teks">
            <p class="label-kecil">Video hari ini</p>
            <h2>${unggulan.judul}</h2>
            <p>${unggulan.kanal}</p>
          </div>
        </article>
      </section>

      <div class="beranda-tata">
        <nav class="grid-menu" aria-label="Menu belajar">
          ${ubin({ href: '#/panduan', warna: 'hijau', judul: 'Panduan Lalu Lintas', isi: 'Cara berjalan, menyeberang, bersepeda, dan naik angkot dengan aman.', meta: `${daftarBab.length} bab`, gambar: ILUSTRASI.panduan })}
          ${ubin({ href: '#/rambu', warna: 'biru', judul: 'Kamus Rambu', isi: 'Kenali arti bentuk dan warna rambu di jalan.', meta: `${daftarRambu.length} rambu`, gambar: tumpukRambu })}
          ${ubin({ href: '#/kuis', warna: 'kuning', judul: 'Kuis Seru', isi: 'Uji pemahamanmu dan lihat lampu apa yang kamu dapat.', meta: `${soalPerPutaran} soal dari ${bankSoal.length}`, gambar: ILUSTRASI.kuis })}
          ${ubin({ href: '#/doa', warna: 'malam', judul: 'Doa Perjalanan', isi: 'Doa sebelum berangkat, di kendaraan, dan saat tiba.', meta: `${daftarDoa.length} doa`, gambar: ILUSTRASI.doa })}
        </nav>

        <aside class="beranda-samping">
          <article class="kartu-tips" aria-live="polite">
            <div class="kartu-tips-kepala">
              <span class="tanda-tips">${ikon('peringatan', 22)}</span>
              <p class="label-kecil">Pengingat hari ini</p>
            </div>
            <div data-tips></div>
            <button class="tombol kecil" data-tips-lain>${ikon('ulang', 18)} Pengingat lain</button>
          </article>

          <article class="panel kartu-kemajuan">
            <h2>Kemajuanmu</h2>
            <ul role="list">
              ${kemajuan.map(
                (m) =>
                  html`<li>
                    <div class="kemajuan-baris"><span>${m.label}</span><strong>${m.nilai}/${m.dari}</strong></div>
                    <div
                      class="meter meter-${m.warna}"
                      role="progressbar"
                      aria-label="${m.label}"
                      aria-valuemin="0"
                      aria-valuemax="${m.dari}"
                      aria-valuenow="${m.nilai}"
                    >
                      <span style="--isi:${Math.min(100, Math.round((m.nilai / Math.max(1, m.dari)) * 100))}%"></span>
                    </div>
                  </li>`,
              )}
            </ul>
            <a class="tombol kecil" href="#/peta">${ikon('peta', 18)} Lihat rute aman ke sekolah</a>
          </article>
        </aside>
      </div>
    </div>`,
  );

  const tipsEl = wadah.querySelector<HTMLElement>('[data-tips]')!;
  const tampilTips = () => {
    const t = daftarTips[indeksTips]!;
    pasang(
      tipsEl,
      html`<h2>${t.judul}</h2>
        <p>${t.isi}</p>`,
    );
  };
  tampilTips();

  wadah.querySelector('[data-tips-lain]')!.addEventListener('click', () => {
    indeksTips = (indeksTips + 1) % daftarTips.length;
    tampilTips();
  });
  wadah.querySelector('[data-darurat]')!.addEventListener('click', bukaDarurat);
  wadah.querySelector('[data-putar]')!.addEventListener('click', () => putarVideo(unggulan));

  // Gambar sampul gagal dimuat (misalnya offline): sembunyikan, sisakan latar ilustrasi.
  wadah.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => img.remove(), { once: true }));

  return pasangParalaks(wadah.querySelector<HTMLElement>('.hero')!);
}
