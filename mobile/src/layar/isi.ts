// SPDX-License-Identifier: GPL-3.0-or-later
// Isi halaman selain Peta: Beranda, Edukasi, Panduan, Kamus Rambu, Kuis, Doa, Lainnya, Kontak, dan lembar Darurat.
// Semua isi diambil dari folder data/ yang sama dengan prototipe web.

import dataDarurat from '@data/darurat.json';
import dataDoa from '@data/doa.json';
import dataKuis from '@data/kuis.json';
import dataPanduan from '@data/panduan.json';
import dataProyek from '@data/proyek.json';
import dataRambu from '@data/rambu.json';
import dataTips from '@data/tips.json';
import dataVideo from '@data/video.json';
import { esc, ik, IKON, type NamaIkon } from '../ikon';
import type { Keadaan } from '../simpan';

export interface Video {
  id: string;
  topik: string;
  judul: string;
  durasi: number;
  keterangan?: string;
  sumber: { jenis: 'youtube'; id: string } | { jenis: 'berkas'; berkas: string };
}
interface Rambu {
  id: string;
  kategori: 'peringatan' | 'larangan' | 'perintah' | 'petunjuk';
  simbol: string;
  nama: string;
  arti: string;
  sikap: string;
}
interface Soal {
  id: string;
  tanya: string;
  pilihan: string[];
  benar: number;
  penjelasan: string;
}

export const VIDEO = dataVideo as unknown as { topik: { id: string; nama: string }[]; video: Video[] };
export const RAMBU = dataRambu as unknown as {
  kategori: { id: string; nama: string; bentuk: string }[];
  rambu: Rambu[];
};
export const KUIS = (dataKuis as unknown as { soal: Soal[] }).soal;
export const PANDUAN = (
  dataPanduan as unknown as {
    bab: {
      id: string;
      judul: string;
      ringkas: string;
      warna: string;
      langkah: string[];
      ingat?: string[];
      dasar?: string;
    }[];
  }
).bab;
const DOA = (
  dataDoa as unknown as {
    doa: { id: string; judul: string; kapan: string; arab: string; latin: string; arti: string; sumber: string }[];
  }
).doa;
const TIPS = (dataTips as unknown as { tips: { judul: string; isi: string }[] }).tips;
/** Nomor darurat. 133 (Jasa Marga, menggantikan 14080 sejak Maret 2026) ditambahkan bila belum ada di data. */
export const DARURAT = (() => {
  const d = dataDarurat as unknown as {
    nomor: { nomor: string; nama: string; keterangan: string }[];
    langkah: { judul: string; isi: string }[];
  };
  const nomor = d.nomor.some((n) => n.nomor === '133')
    ? d.nomor
    : [
        ...d.nomor,
        {
          nomor: '133',
          nama: 'Jasa Marga (jalan tol)',
          keterangan: 'Kecelakaan, mogok, derek, atau ambulans di jalan tol, misalnya Tol Bocimi dan Jagorawi.',
        },
      ];
  return { nomor, langkah: d.langkah };
})();
const PROYEK = dataProyek as unknown as {
  judul: string;
  program: string;
  masalah: string | string[];
  tujuan: string | string[];
  caraPakai: string | string[];
};
const TOPIK = Object.fromEntries(VIDEO.topik.map((t) => [t.id, t]));
const KATEGORI_RAMBU = Object.fromEntries(RAMBU.kategori.map((k) => [k.id, k]));

export const durasi = (d: number) => `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`;
export const gambarYt = (v: Video) =>
  v.sumber.jenis === 'youtube' ? `https://i.ytimg.com/vi/${v.sumber.id}/hqdefault.jpg` : '';
const img = (v: Video) =>
  gambarYt(v) ? `<img src="${gambarYt(v)}" alt="" loading="lazy" onerror="this.remove()" />` : '';

function sapaan() {
  const j = new Date().getHours();
  return j < 11 ? 'Selamat pagi' : j < 15 ? 'Selamat siang' : j < 18 ? 'Selamat sore' : 'Selamat malam';
}
function tipsHariIni() {
  const awal = new Date(new Date().getFullYear(), 0, 0).getTime();
  return TIPS[Math.floor((Date.now() - awal) / 864e5) % TIPS.length]!;
}

/** Gambar rambu sederhana menurut kategori (belah ketupat, lingkaran merah, lingkaran biru, persegi biru). */
export function gambarRambu(r: Rambu, ukuran = 64) {
  const simbol = ({ pejalan: 'pejalan', sepeda: 'sepeda' } as Record<string, NamaIkon>)[r.simbol];
  const putih = r.kategori === 'perintah' || r.kategori === 'petunjuk';
  const isi = simbol
    ? `<g transform="translate(20 20)" stroke="${putih ? '#fff' : '#111'}" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${IKON[simbol]}</g>`
    : `<text x="32" y="40" text-anchor="middle" font-size="20" font-weight="800" fill="${putih ? '#fff' : '#111'}">${esc(
        (r.nama.match(/\b\p{L}/gu) ?? ['?']).slice(0, 2).join('').toUpperCase(),
      )}</text>`;
  const bentuk = {
    peringatan:
      '<rect x="12" y="12" width="40" height="40" rx="4" transform="rotate(45 32 32)" fill="#f2c230" stroke="#111" stroke-width="2.5"/>',
    larangan: '<circle cx="32" cy="32" r="27" fill="#fff" stroke="#c0392f" stroke-width="7"/>',
    perintah: '<circle cx="32" cy="32" r="28" fill="#2a5ea8"/>',
    petunjuk: '<rect x="6" y="6" width="52" height="52" rx="6" fill="#2a5ea8"/>',
  }[r.kategori];
  return `<svg viewBox="0 0 64 64" width="${ukuran}" height="${ukuran}" aria-hidden="true">${bentuk}${isi}</svg>`;
}

/** Foto profil atau huruf pertama nama. */
export function avatar(k: Readonly<Keadaan>, ukuran = 44) {
  const nama = k.nama || 'Teman';
  return k.foto
    ? `<span class="avatar foto" style="width:${ukuran}px;height:${ukuran}px"><img src="${k.foto}" alt="" /></span>`
    : `<span class="avatar" style="width:${ukuran}px;height:${ukuran}px;font-size:${Math.round(ukuran * 0.4)}px">${esc(nama[0]!.toUpperCase())}</span>`;
}

/** Ringkasan akun untuk halaman Profil (diisi dari akun yang sedang masuk). */
export interface InfoAkun {
  email: string | null;
  username: string | null;
  peran: 'siswa' | 'orangtua' | 'guru' | 'admin';
  kode: string;
  sekolah: string | null;
}

const NAMA_PERAN = { siswa: 'Siswa', orangtua: 'Orang tua', guru: 'Guru', admin: 'Admin' };

export function profil(k: Readonly<Keadaan>, a: InfoAkun | null) {
  if (!a) return profilLokal(k);
  return `<div class="kartu-profil pelat">
      ${avatar(k, 112)}
      <div class="tombol-foto">
        <label class="tombol">${ik('tambah', 18)} ${k.foto ? 'Ganti foto' : 'Pilih foto'}<input type="file" accept="image/*" data-input="foto" hidden /></label>
        ${k.foto ? `<button class="tombol" data-aksi="hapus-foto">${ik('tutup', 18)} Hapus foto</button>` : ''}
      </div>
      <p class="catatan-profil tengah">${ik('info', 16)} Foto hanya disimpan di ponsel ini.</p>
    </div>
    <div class="pelat wadah-form-profil"></div>
    ${
      a.peran === 'siswa'
        ? `<p class="judul-bagian">Kode keluarga</p>
      <div class="pelat kartu-kode">
        <p>Orang tua memasukkan <b>@${esc(a.username)}</b> dan kode ini di web iMove untuk melihat lokasi dan perjalananmu.</p>
        <div class="kode-keluarga" aria-label="Kode keluarga">${esc(a.kode)}</div>
        <div class="baris-tombol"><button class="tombol" data-aksi="salin-kode">${ik('bagikan', 18)} Bagikan</button><button class="tombol" data-aksi="kode-baru">${ik('ulang', 18)} Kode baru</button></div>
      </div>`
        : ''
    }
    <p class="judul-bagian">Akun</p>
    <div class="grup-daftar">
      <div class="baris-daftar"><span class="ikon-kotak">${ik('surel')}</span><span class="teks"><strong>${esc(a.email ?? '-')}</strong><small>${NAMA_PERAN[a.peran]}</small></span></div>
      <button class="baris-daftar" data-aksi="keluar-akun"><span class="ikon-kotak merah-ikon">${ik('keluar')}</span><span class="teks"><strong>Keluar dari akun</strong><small>Data di ponsel ini tetap tersimpan</small></span></button>
    </div>`;
}

function profilLokal(k: Readonly<Keadaan>) {
  return `<div class="kartu-profil pelat">
      ${avatar(k, 112)}
      <div class="tombol-foto">
        <label class="tombol">${ik('tambah', 18)} ${k.foto ? 'Ganti foto' : 'Pilih foto'}<input type="file" accept="image/*" data-input="foto" hidden /></label>
        ${k.foto ? `<button class="tombol" data-aksi="hapus-foto">${ik('tutup', 18)} Hapus foto</button>` : ''}
      </div>
    </div>
    <form class="pelat form-profil" data-form="profil">
      <label class="isian-profil"><span>Nama panggilan</span><input name="nama" maxlength="40" value="${esc(k.nama)}" placeholder="Contoh: Rani" autocomplete="off" /></label>
      <button class="tombol utama" type="submit">${ik('centang', 18)} Simpan</button>
    </form>
    <p class="catatan-profil">${ik('info', 16)} Nama dan foto hanya disimpan di ponsel ini dan tidak dikirim ke mana pun.</p>`;
}

export function beranda(k: Readonly<Keadaan>, sekolahKu: string | null) {
  const tips = tipsHariIni();
  const v = VIDEO.video.at(-1)!;
  const menu: [string, NamaIkon, string, string, string][] = [
    ['panduan', 'buku', 'hijau', 'Panduan Lalu Lintas', `${PANDUAN.length} bab`],
    ['rambu', 'rambu', 'biru', 'Kamus Rambu', `${RAMBU.rambu.length} rambu`],
    ['kuis', 'kuis', 'kuning', 'Kuis Seru', `${KUIS.length} soal`],
    ['doa', 'doa', 'coklat', 'Doa Perjalanan', `${DOA.length} doa`],
  ];
  const nama = k.nama || 'Teman';
  return `
    <div class="sapa">
      <div><p>${sapaan()},</p><h2>${esc(nama)}</h2></div>
      <button class="tombol-avatar" data-aksi="buka" data-layar="profil" aria-label="Profil">${avatar(k)}</button>
    </div>
    <div class="kartu-tips">
      <span class="ikon-kotak">${ik('lampu')}</span>
      <div><small>Pengingat hari ini</small><strong>${esc(tips.judul)}</strong><p>${esc(tips.isi)}</p></div>
    </div>
    <p class="judul-bagian">Video terbaru</p>
    <button class="kartu-video pelat" data-aksi="buka" data-layar="video" data-id="${esc(v.id)}">
      <div class="gambar">${img(v)}</div>
      <span class="putar">${ik('putar')}</span>
      <span class="durasi">${durasi(v.durasi)}</span>
      <div class="lapis"><small>${esc(TOPIK[v.topik]?.nama ?? '')}</small><strong>${esc(v.judul)}</strong></div>
    </button>
    <p class="judul-bagian">Belajar</p>
    <div class="grid-menu">
      ${menu
        .map(
          ([layar, ikon, warna, n, ket]) =>
            `<button class="ubin-menu ${warna}" data-aksi="buka" data-layar="${layar}">${ik(ikon)}<span><strong>${n}</strong><small>${ket}</small></span></button>`,
        )
        .join('')}
    </div>
    <p class="judul-bagian">Sekolahku</p>
    <button class="kartu-rute pelat" data-aksi="rute-sekolah">
      <span class="ikon-kotak hijau">${ik('sekolah')}</span>
      <span class="teks"><strong>${esc(sekolahKu ?? 'Pilih sekolahmu di Peta')}</strong><small>${sekolahKu ? 'Rute aman dari lokasimu' : 'Cari sekolah lalu ketuk Rute'}</small></span>
      ${ik('lanjut')}
    </button>`;
}

export function edukasi(topik: string) {
  const daftar = VIDEO.video.filter((v) => topik === 'semua' || v.topik === topik);
  return `<div class="chip-baris" role="group" aria-label="Topik">
      <button class="chip" data-aksi="topik" data-topik="semua" aria-pressed="${topik === 'semua'}">Semua</button>
      ${VIDEO.topik.map((t) => `<button class="chip" data-aksi="topik" data-topik="${t.id}" aria-pressed="${topik === t.id}">${esc(t.nama)}</button>`).join('')}
    </div>
    <div class="daftar-video" style="margin-top:10px">
      ${daftar
        .map(
          (v) => `<button class="kartu-video-kecil" data-aksi="buka" data-layar="video" data-id="${esc(v.id)}">
            <span class="gambar">${img(v)}<span class="durasi">${durasi(v.durasi)}</span></span>
            <span><strong>${esc(v.judul)}</strong><small>${esc(TOPIK[v.topik]?.nama ?? '')}</small></span>
          </button>`,
        )
        .join('')}
    </div>`;
}

export function video(id: string) {
  const v = VIDEO.video.find((x) => x.id === id) ?? VIDEO.video[0]!;
  return `<div class="pemutar"><button class="kartu-video" data-aksi="putar-video" data-id="${esc(v.id)}" aria-label="Putar video" style="height:100%;border-radius:0">
      <div class="gambar" style="height:100%">${img(v)}</div><span class="putar" style="margin-top:-27px">${ik('putar')}</span></button></div>
    <small style="color:var(--aksen);font-weight:700">${esc(TOPIK[v.topik]?.nama ?? '')} · ${durasi(v.durasi)}</small>
    <h3 style="font-size:1.2em;margin:4px 0 8px;line-height:1.35">${esc(v.judul)}</h3>
    <p style="color:var(--tinta-2);line-height:1.5;font-size:0.93em">${esc(v.keterangan ?? 'Video edukasi keselamatan lalu lintas dari YouTube. Butuh internet.')}</p>`;
}

export function putarVideo(id: string) {
  const v = VIDEO.video.find((x) => x.id === id);
  if (v?.sumber.jenis !== 'youtube') return '';
  return `<iframe src="https://www.youtube-nocookie.com/embed/${esc(v.sumber.id)}?autoplay=1&rel=0&playsinline=1" title="${esc(v.judul)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
}

const baris = (layar: string, ikon: NamaIkon, warna: string, nama: string, ket: string) =>
  `<button class="baris-daftar" data-aksi="buka" data-layar="${layar}"><span class="ikon-kotak ${warna}">${ik(ikon)}</span><span class="teks"><strong>${nama}</strong><small>${ket}</small></span>${ik('lanjut')}</button>`;

export function lainnya(k: Readonly<Keadaan>, gelap: boolean, barisPembaruan: string, versi: string) {
  return `<button class="baris-profil pelat" data-aksi="buka" data-layar="profil">
      ${avatar(k, 56)}<span class="teks"><strong>${esc(k.nama || 'Atur profil')}</strong><small>${esc(k.sekolahPilihan?.nama ?? 'Profil, sekolah, dan kode keluarga')}</small></span>${ik('lanjut')}
    </button>
    <p class="judul-bagian">Belajar</p>
    <div class="grup-daftar">
      ${baris('panduan', 'buku', 'hijau', 'Panduan Lalu Lintas', 'Berjalan, menyeberang, bersepeda, dan lainnya')}
      ${baris('rambu', 'rambu', 'biru', 'Kamus Rambu', 'Arti rambu dan sikap yang benar')}
      ${baris('kuis', 'kuis', 'kuning', 'Kuis Seru', 'Uji pemahamanmu')}
      ${baris('doa', 'doa', 'coklat', 'Doa Perjalanan', 'Teks Arab, latin, dan arti')}
    </div>
    <p class="judul-bagian">Keluarga</p>
    <div class="grup-daftar">${baris('kontak', 'keluarga', 'merah-ikon', 'Kontak Keluarga', `${k.kontak.length} kontak, tampil di Darurat`)}</div>
    <p class="judul-bagian">Pengaturan</p>
    <div class="grup-daftar">
      <button class="baris-daftar" data-aksi="buka" data-layar="profil"><span class="ikon-kotak hijau">${ik('sekolah')}</span><span class="teks"><strong>Sekolahku</strong><small>${esc(k.sekolahPilihan?.nama ?? 'Belum dipilih')} · ketuk untuk mengganti</small></span>${ik('lanjut')}</button>
      <button class="baris-daftar" data-aksi="tema" role="switch" aria-checked="${gelap}">
        <span class="teks"><strong>Tema gelap</strong><small>Lebih nyaman di malam hari</small></span><span class="saklar" aria-checked="${gelap}"></span>
      </button>
      <div class="baris-daftar" style="display:grid;gap:10px">
        <span class="teks"><strong>Ukuran teks</strong></span>
        <div class="segmen-isi" role="group" aria-label="Ukuran teks">
          ${(
            [
              [1, 'Normal'],
              [1.12, 'Besar'],
              [1.25, 'Sangat besar'],
            ] as [number, string][]
          )
            .map(
              ([s, n]) => `<button data-aksi="skala" data-skala="${s}" aria-pressed="${k.skala === s}">${n}</button>`,
            )
            .join('')}
        </div>
      </div>
    </div>
    <div class="grup-daftar" style="margin-top:10px">
      <button class="baris-daftar" data-aksi="suara-nav" role="switch" aria-checked="${k.suaraNav}">
        <span class="teks"><strong>Suara petunjuk arah</strong><small>Dibacakan dalam bahasa Indonesia</small></span><span class="saklar" aria-checked="${k.suaraNav}"></span>
      </button>
    </div>
    <div class="grup-daftar" style="margin-top:10px"><div class="baris-pembaruan">${barisPembaruan}</div></div>
    <p class="judul-bagian">Tentang</p>
    <div class="grup-daftar">${baris('proyek', 'info', '', 'Tentang Proyek', 'IB MYP Community Project')}</div>
    <p class="versi">iMove ${esc(versi)} · GPL-3.0 · Data peta © OpenStreetMap, Overture Maps</p>`;
}

export function panduan() {
  const warna: Record<string, string> = {
    hijau: 'hijau',
    biru: 'biru',
    kuning: 'kuning',
    merah: 'merah-ikon',
    coklat: 'coklat',
  };
  return `<div class="grup-daftar">${PANDUAN.map(
    (b, i) => `<button class="baris-daftar" data-aksi="buka" data-layar="bab" data-id="${b.id}">
      <span class="ikon-kotak ${warna[b.warna] ?? 'hijau'}"><b>${i + 1}</b></span>
      <span class="teks"><strong>${esc(b.judul)}</strong><small>${esc(b.ringkas)}</small></span>${ik('lanjut')}</button>`,
  ).join('')}</div>`;
}

export function bab(id: string) {
  const b = PANDUAN.find((x) => x.id === id) ?? PANDUAN[0]!;
  return `<div class="pelat kartu-bab">
      <p>${esc(b.ringkas)}</p>
      <ol class="langkah">${b.langkah.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>
      ${b.ingat?.length ? `<div class="ingat"><strong>Ingat</strong>${b.ingat.map(esc).join('<br>')}</div>` : ''}
      ${b.dasar ? `<p class="dasar">Dasar aturan: ${esc(b.dasar)}</p>` : ''}
    </div>`;
}

export function daftarRambu(kategori: string, cari: string) {
  const q = cari.trim().toLowerCase();
  const daftar = RAMBU.rambu.filter(
    (r) => (kategori === 'semua' || r.kategori === kategori) && (!q || `${r.nama} ${r.arti}`.toLowerCase().includes(q)),
  );
  if (!daftar.length)
    return `<p style="grid-column:1/-1;color:var(--tinta-3);padding:12px 4px">Tidak ada rambu yang cocok.</p>`;
  return daftar
    .map(
      (r) =>
        `<button class="pelat ubin-rambu" data-aksi="buka" data-layar="rambu-detail" data-id="${r.id}">${gambarRambu(r, 60)}<strong>${esc(r.nama)}</strong></button>`,
    )
    .join('');
}

export function rambu(kategori: string, cari: string) {
  return `<label class="cari-rambu">${ik('cari')}<input data-input="rambu" type="search" placeholder="Cari rambu" value="${esc(cari)}" aria-label="Cari rambu" /></label>
    <div class="chip-baris" role="group" aria-label="Kategori">
      <button class="chip" data-aksi="kategori" data-kategori="semua" aria-pressed="${kategori === 'semua'}">Semua</button>
      ${RAMBU.kategori.map((k) => `<button class="chip" data-aksi="kategori" data-kategori="${k.id}" aria-pressed="${kategori === k.id}">${esc(k.nama)}</button>`).join('')}
    </div>
    <div class="grid-rambu" style="margin-top:10px">${daftarRambu(kategori, cari)}</div>`;
}

export function rambuDetail(id: string) {
  const r = RAMBU.rambu.find((x) => x.id === id) ?? RAMBU.rambu[0]!;
  const kat = KATEGORI_RAMBU[r.kategori];
  return `<div class="pelat rambu-besar">${gambarRambu(r, 120)}
      <small style="color:var(--tinta-3);font-weight:700">${esc(kat?.nama)} · ${esc(kat?.bentuk)}</small>
      <h3>${esc(r.nama)}</h3><p>${esc(r.arti)}</p></div>
    <p class="judul-bagian">Yang harus dilakukan</p>
    <div class="pelat kartu-bab"><p>${esc(r.sikap)}</p></div>`;
}

export interface KeadaanKuis {
  urut: Soal[];
  i: number;
  skor: number;
  dipilih: number | null;
}
export const kuisBaru = (): KeadaanKuis => ({
  urut: [...KUIS].sort(() => Math.random() - 0.5).slice(0, 8),
  i: 0,
  skor: 0,
  dipilih: null,
});

export function kuis(q: KeadaanKuis) {
  if (q.i >= q.urut.length)
    return `<div class="pelat hasil-kuis"><span class="ikon-kotak kuning" style="width:64px;height:64px">${ik('bendera')}</span>
        <p style="font-weight:700;color:var(--tinta-2)">Skor kamu</p><span class="skor">${q.skor}/${q.urut.length}</span>
        <p style="color:var(--tinta-2)">${q.skor >= 6 ? 'Hebat! Kamu siap berangkat dengan aman.' : 'Bagus, coba lagi supaya makin paham.'}</p>
        <button class="tombol utama" data-aksi="ulang-kuis">Main lagi</button></div>`;
  const s = q.urut[q.i]!;
  const sudah = q.dipilih !== null;
  return `<div class="kuis-kepala"><span>Soal ${q.i + 1} dari ${q.urut.length}</span><span>Skor ${q.skor}</span></div>
    <div class="kemajuan"><i style="width:${(q.i / q.urut.length) * 100}%"></i></div>
    <p class="tanya">${esc(s.tanya)}</p>
    <div class="pilihan">${s.pilihan
      .map((p, i) => {
        const kelas = sudah ? (i === s.benar ? 'benar' : i === q.dipilih ? 'salah' : '') : '';
        return `<button class="${kelas}" data-aksi="jawab" data-i="${i}" ${sudah ? 'disabled' : ''}><span class="huruf">${'ABCD'[i]}</span>${esc(p)}</button>`;
      })
      .join('')}</div>
    ${
      sudah
        ? `<div class="penjelasan"><strong>${q.dipilih === s.benar ? 'Benar!' : 'Belum tepat'}</strong>${esc(s.penjelasan)}</div>
      <button class="tombol utama penuh" style="margin-top:14px" data-aksi="lanjut-kuis">${q.i + 1 < q.urut.length ? 'Soal berikutnya' : 'Lihat hasil'}</button>`
        : ''
    }`;
}

export function doa() {
  return `<div style="display:grid;gap:12px">${DOA.map(
    (d) => `<article class="pelat kartu-doa"><h3>${esc(d.judul)}</h3><small>${esc(d.kapan)}</small>
      <p class="arab" lang="ar">${esc(d.arab)}</p><p class="latin">${esc(d.latin)}</p><p class="arti">${esc(d.arti)}</p>
      <small>${esc(d.sumber)}</small></article>`,
  ).join('')}</div>`;
}

export function proyek() {
  const p = PROYEK;
  const isi = (x: string | string[]) =>
    Array.isArray(x) ? `<ul>${x.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>` : `<p>${esc(x)}</p>`;
  return `<div class="pelat teks-proyek"><small style="color:var(--aksen);font-weight:700">${esc(p.program)}</small>
    <h3 style="font-size:1.2em">${esc(p.judul)}</h3>
    <h3>Masalah</h3>${isi(p.masalah)}<h3>Tujuan</h3>${isi(p.tujuan)}<h3>Cara memakai</h3>${isi(p.caraPakai)}</div>`;
}

export function barisKontak(k: Readonly<Keadaan>) {
  if (!k.kontak.length) return `<p class="kosong-kontak">Belum ada kontak. Tambahkan di Lainnya → Kontak Keluarga.</p>`;
  return k.kontak
    .map(
      (
        x,
        i,
      ) => `<div class="kontak"><span class="avatar" style="width:40px;height:40px" aria-hidden="true">${esc(x.nama[0]!.toUpperCase())}</span>
        <span class="teks"><strong>${esc(x.nama)}</strong><small>${esc(x.nomor)}</small></span>
        <a class="tombol-telepon" href="tel:${esc(x.nomor.replace(/[^0-9+]/g, ''))}" aria-label="Telepon ${esc(x.nama)}">${ik('telepon')}</a>
        <button class="tombol-hapus" data-aksi="hapus-kontak" data-i="${i}" aria-label="Hapus ${esc(x.nama)}">${ik('tutup')}</button></div>`,
    )
    .join('');
}

export function kontak(k: Readonly<Keadaan>) {
  return `<div class="grup-daftar">${barisKontak(k)}</div>
    <p class="judul-bagian">Tambah kontak</p>
    <form class="pelat" data-form="kontak" style="padding:14px;display:grid;gap:10px">
      <label class="cari-rambu" style="margin:0"><input name="nama" placeholder="Nama, misal Ibu" aria-label="Nama" autocomplete="off" /></label>
      <label class="cari-rambu" style="margin:0"><input name="nomor" inputmode="tel" placeholder="Nomor telepon" aria-label="Nomor telepon" autocomplete="off" /></label>
      <button class="tombol utama" type="submit">${ik('tambah')} Simpan kontak</button>
      <small style="color:var(--tinta-3)">Hanya disimpan di perangkat ini.</small>
    </form>`;
}

export function lembarDarurat(k: Readonly<Keadaan>) {
  const [utama, ...lain] = DARURAT.nomor;
  return `
    <a class="tombol-112" href="tel:${utama!.nomor}">
      <span class="bulat-putih">${ik('telepon')}</span>
      <span><strong>${utama!.nomor}</strong><small>${esc(utama!.nama)}. ${esc(utama!.keterangan)}</small></span>
    </a>
    <p class="judul-bagian">Nomor lain</p>
    <div class="grid-nomor">${lain
      .map(
        (n) =>
          `<a class="pelat kartu-nomor" href="tel:${n.nomor}"><strong>${n.nomor}</strong><span>${esc(n.nama)}</span><small>${esc(n.keterangan)}</small></a>`,
      )
      .join('')}</div>
    <p class="judul-bagian">Kalau melihat kecelakaan</p>
    <details class="pelat lipat"><summary><span class="ikon-kotak merah-ikon" style="width:34px;height:34px">${ik('info')}</span>${DARURAT.langkah.length} langkah yang perlu dilakukan${ik('lanjut')}</summary>
      <ol>${DARURAT.langkah.map((l) => `<li><b>${esc(l.judul)}.</b> ${esc(l.isi)}</li>`).join('')}</ol></details>
    <p class="judul-bagian">Kontak keluarga</p>
    <div class="grup-daftar">${barisKontak(k)}</div>`;
}
