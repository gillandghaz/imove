// SPDX-License-Identifier: GPL-3.0-or-later
import { daftarRambu, kategoriRambu } from '../data';
import type { Rambu } from '../data/tipe';
import { bukaDialog } from '../komponen/dialog';
import { html, mentah, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { gambarRambu } from '../rambu/gambar';

let kategoriAktif = 'semua';
let kataCari = '';

function contohKategori(id: string): Rambu {
  return daftarRambu.find((r) => r.kategori === id && !r.bentuk)!;
}

function bukaDetail(r: Rambu) {
  const k = kategoriRambu.find((x) => x.id === r.kategori)!;
  bukaDialog({
    judul: r.nama,
    keterangan: `Rambu ${k.nama.toLowerCase()}`,
    kelas: 'dialog-rambu',
    isi: html`<div class="detail-rambu">
      <div class="detail-rambu-gambar">${mentah(gambarRambu(r))}</div>
      <dl>
        <div><dt>Artinya</dt><dd>${r.arti}</dd></div>
        <div><dt>Yang harus kamu lakukan</dt><dd>${r.sikap}</dd></div>
        <div><dt>Ciri rambu ${k.nama.toLowerCase()}</dt><dd>${k.bentuk}. ${k.arti}</dd></div>
      </dl>
    </div>`,
  });
}

export function tampilRambu(wadah: HTMLElement): void {
  pasang(
    wadah,
    html`<div class="halaman halaman-rambu">
      <a class="tombol-kembali" href="#/beranda">${ikon('kembali', 20)} Beranda</a>
      <header class="kepala-halaman pelat biru">
        <div>
          <h1>Kamus Rambu</h1>
          <p>Bentuk dan warna rambu sudah memberi tahu jenisnya, bahkan sebelum kamu membaca gambarnya.</p>
        </div>
        <div class="cari">
          <label class="sr" for="cari-rambu">Cari rambu</label>
          ${ikon('cari', 22)}
          <input
            id="cari-rambu"
            type="search"
            placeholder="Cari, misalnya: sepeda"
            value="${kataCari}"
            autocomplete="off"
          />
        </div>
      </header>
      <ul role="list" class="jenis-rambu">
        ${kategoriRambu.map(
          (k) =>
            html`<li>
              <button class="kartu-jenis" data-kategori="${k.id}" aria-pressed="${kategoriAktif === k.id}">
                <span class="kartu-jenis-gambar">${mentah(gambarRambu(contohKategori(k.id), `contoh ${k.nama}`))}</span>
                <span><strong>${k.nama}</strong><span>${k.bentuk}</span></span>
              </button>
            </li>`,
        )}
      </ul>
      <div class="rambu-bar">
        <p data-jumlah aria-live="polite"></p>
        <button class="tombol kecil" data-kategori="semua" data-reset>${ikon('ulang', 18)} Tampilkan semua</button>
      </div>
      <ul role="list" class="grid-rambu" data-grid></ul>
    </div>`,
  );

  const grid = wadah.querySelector<HTMLElement>('[data-grid]')!;
  const gambar = () => {
    const kata = kataCari.trim().toLowerCase();
    const hasil = daftarRambu.filter(
      (r) =>
        (kategoriAktif === 'semua' || r.kategori === kategoriAktif) &&
        (!kata || `${r.nama} ${r.arti} ${r.kategori}`.toLowerCase().includes(kata)),
    );
    wadah
      .querySelectorAll<HTMLElement>('.kartu-jenis')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['kategori'] === kategoriAktif)));
    (wadah.querySelector('[data-reset]') as HTMLElement).hidden = kategoriAktif === 'semua' && !kata;
    const k = kategoriRambu.find((x) => x.id === kategoriAktif);
    wadah.querySelector('[data-jumlah]')!.textContent = hasil.length
      ? `${hasil.length} rambu${k ? ` ${k.nama.toLowerCase()}` : ''}${kata ? ` untuk "${kataCari.trim()}"` : ''}`
      : `Tidak ada rambu untuk "${kataCari.trim()}". Coba kata lain, misalnya "parkir" atau "sekolah".`;
    pasang(
      grid,
      html`${hasil.map(
        (r) =>
          html`<li>
            <button class="kartu-rambu" data-rambu="${r.id}">
              <span class="kartu-rambu-gambar">${mentah(gambarRambu(r))}</span>
              <span class="kartu-rambu-nama">${r.nama}</span>
            </button>
          </li>`,
      )}`,
    );
  };
  gambar();

  wadah.querySelector<HTMLInputElement>('#cari-rambu')!.addEventListener('input', (e) => {
    kataCari = (e.target as HTMLInputElement).value;
    gambar();
  });
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-kategori],[data-rambu]');
    if (!el) return;
    if (el.dataset['kategori']) {
      const k = el.dataset['kategori'];
      kategoriAktif = kategoriAktif === k ? 'semua' : k;
      if ('reset' in el.dataset) {
        kataCari = '';
        wadah.querySelector<HTMLInputElement>('#cari-rambu')!.value = '';
      }
      gambar();
    } else {
      const r = daftarRambu.find((x) => x.id === el.dataset['rambu']);
      if (r) bukaDetail(r);
    }
  });
}
