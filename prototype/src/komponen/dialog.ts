// SPDX-License-Identifier: GPL-3.0-or-later
import { html, pasang, type HtmlMentah } from '../lib/html';
import { ikon } from '../lib/ikon';

interface OpsiDialog {
  judul: string;
  keterangan?: string;
  isi: HtmlMentah;
  lebar?: boolean;
  kelas?: string;
  saatTutup?: () => void;
}

/** Membuka <dialog> modal. Fokus terkunci di dalam dan Esc menutup secara bawaan. */
export function bukaDialog(o: OpsiDialog): HTMLDialogElement {
  const d = document.createElement('dialog');
  d.className = `dialog ${o.lebar ? 'lebar' : ''} ${o.kelas ?? ''}`;
  const idJudul = `dialog-${Math.random().toString(36).slice(2, 8)}`;
  d.setAttribute('aria-labelledby', idJudul);
  pasang(
    d,
    html`<div class="dialog-isi">
      <div class="dialog-kepala">
        <div>
          <h2 id="${idJudul}">${o.judul}</h2>
          ${o.keterangan ? html`<p>${o.keterangan}</p>` : ''}
        </div>
        <button class="tombol ikon-saja" data-tutup aria-label="Tutup">${ikon('tutup')}</button>
      </div>
      ${o.isi}
    </div>`,
  );
  d.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === d || t.closest('[data-tutup]')) d.close();
  });
  d.addEventListener('close', () => {
    o.saatTutup?.();
    d.remove();
  });
  document.body.append(d);
  d.showModal();
  return d;
}

let waktuToast = 0;
export function toast(pesan: string): void {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  pasang(t, html`${ikon('centang', 20)}<span>${pesan}</span>`);
  document.body.append(t);
  clearTimeout(waktuToast);
  waktuToast = window.setTimeout(() => t.remove(), 2600);
}
