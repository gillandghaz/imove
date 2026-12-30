// SPDX-License-Identifier: GPL-3.0-or-later
import type { Video } from '../data/tipe';
import { html, mentah } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { formatDurasi } from '../lib/waktu';
import { bukaDialog, toast } from './dialog';

export function gambarSampul(v: Video): string | null {
  if (v.sumber.jenis === 'youtube') return `https://i.ytimg.com/vi/${v.sumber.id}/hqdefault.jpg`;
  return v.sumber.gambar ?? null;
}

/** Memutar video YouTube (mode privasi) atau file lokal di dalam dialog. */
export function putarVideo(v: Video, saatSelesai?: () => void): void {
  const daring = navigator.onLine;
  let layar;
  if (v.sumber.jenis === 'berkas') {
    layar = html`<video class="layar-video" src="${v.sumber.berkas}" controls autoplay playsinline></video>`;
  } else if (!daring) {
    layar = html`<div class="layar-video layar-offline">
      ${ikon('offline', 40)}
      <p><strong>Video ini butuh internet.</strong> Sambungkan perangkat ke Wi-Fi atau data seluler, lalu buka lagi.</p>
    </div>`;
  } else {
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.sumber.id)}?autoplay=1&rel=0&modestbranding=1&hl=id`;
    layar = mentah(
      `<iframe class="layar-video" src="${src}" title="${v.judul.replaceAll('"', '')}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`,
    );
  }
  const sudah = simpanan.get().videoDitonton.includes(v.id);
  const d = bukaDialog({
    judul: v.judul,
    keterangan: `${v.kanal}, ${formatDurasi(v.durasi)}`,
    lebar: true,
    kelas: 'dialog-video',
    isi: html`${layar}
      <div class="pemutar-bawah">
        <p>Video milik kanal ${v.kanal}. Diputar dari ${v.sumber.jenis === 'youtube' ? 'YouTube' : 'perangkat ini'}.</p>
        <button class="tombol hijau" data-tandai ${sudah ? 'disabled' : ''}>
          ${ikon('centang', 20)} ${sudah ? 'Sudah ditonton' : 'Tandai sudah ditonton'}
        </button>
      </div>`,
    saatTutup: saatSelesai,
  });
  d.querySelector('[data-tandai]')?.addEventListener('click', (e) => {
    simpanan.tandai('videoDitonton', v.id);
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    b.lastChild!.textContent = ' Sudah ditonton';
    toast('Ditandai sudah ditonton');
  });
}
