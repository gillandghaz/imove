// SPDX-License-Identifier: GPL-3.0-or-later
import { html } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { bukaDialog } from './dialog';

/** Layar sambutan pertama kali: nama panggilan (opsional) dan peran. */
export function bukaSambutan(selesai: () => void): void {
  let peran: 'siswa' | 'orang-tua' = 'siswa';
  const d = bukaDialog({
    judul: 'Selamat datang di iMove',
    keterangan: 'Teman perjalanan ke sekolah: rute aman, rambu, video, dan kuis.',
    kelas: 'dialog-sambutan',
    isi: html`<form class="sambutan" data-sambutan>
      <div class="isian">
        <label for="sambutan-nama">Siapa nama panggilanmu?</label>
        <input
          id="sambutan-nama"
          name="nama"
          maxlength="24"
          autocomplete="off"
          placeholder="Boleh dikosongkan"
          autofocus
        />
      </div>
      <div class="isian">
        <span class="label" id="label-peran">Saya memakai iMove sebagai</span>
        <div class="segmen penuh" role="group" aria-labelledby="label-peran">
          <button type="button" data-peran="siswa" aria-pressed="true">Siswa</button>
          <button type="button" data-peran="orang-tua" aria-pressed="false">Orang tua atau guru</button>
        </div>
      </div>
      <p class="catatan-kecil">${ikon('aman', 18)} Semua data hanya disimpan di perangkat ini.</p>
      <button class="tombol hijau" type="submit">Mulai</button>
    </form>`,
    saatTutup: () => {
      if (!simpanan.get().sudahSambutan) simpanan.ubah({ sudahSambutan: true });
      selesai();
    },
  });
  d.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-peran]');
    if (!b) return;
    peran = b.dataset['peran'] as typeof peran;
    d.querySelectorAll('[data-peran]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  });
  d.querySelector('[data-sambutan]')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const nama = String(new FormData(e.target as HTMLFormElement).get('nama') ?? '').trim();
    simpanan.ubah({ nama, peran, sudahSambutan: true });
    d.close();
  });
}
