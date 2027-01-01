// SPDX-License-Identifier: GPL-3.0-or-later
import { langkahDarurat, nomorDarurat } from '../data';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan } from '../lib/simpan';
import { bukaDialog, toast } from './dialog';

function daftarKontak() {
  const kontak = simpanan.get().kontak;
  if (!kontak.length)
    return html`<p class="kontak-kosong">Belum ada kontak keluarga. Tambahkan nomor orang tua atau wali di bawah.</p>`;
  return html`<ul role="list" class="kontak-daftar">
    ${kontak.map(
      (k, i) =>
        html`<li>
          <span class="kontak-nama">${k.nama}</span>
          <a class="kontak-nomor" href="tel:${k.nomor.replace(/[^\d+]/g, '')}">${k.nomor}</a>
          <button class="tombol ikon-saja kecil" data-hapus="${i}" aria-label="Hapus kontak ${k.nama}">
            ${ikon('hapus', 20)}
          </button>
        </li>`,
    )}
  </ul>`;
}

export function bukaDarurat(): void {
  const d = bukaDialog({
    judul: 'Darurat',
    keterangan: 'Tetap tenang. Pilih nomor yang sesuai, atau hubungi 112 untuk semua keadaan darurat.',
    lebar: true,
    kelas: 'dialog-darurat',
    isi: html`<div class="darurat-tata">
      <section class="kolom-darurat" aria-labelledby="judul-nomor">
        <h3 id="judul-nomor">${ikon('telepon', 18)} Nomor darurat</h3>
        <ul role="list" class="nomor-daftar">
          ${nomorDarurat.map(
            (n) =>
              html`<li class="nomor ${n.tingkat === 'utama' ? 'utama' : ''}">
                <a href="tel:${n.nomor}" class="nomor-tautan">
                  <span class="nomor-angka">${n.nomor}</span>
                  <span class="nomor-teks"><strong>${n.nama}</strong><span>${n.keterangan}</span></span>
                </a>
                <button class="tombol ikon-saja kecil" data-salin="${n.nomor}" aria-label="Salin nomor ${n.nama}">
                  ${ikon('salin', 18)}
                </button>
              </li>`,
          )}
        </ul>
      </section>
      <section class="kolom-darurat" aria-labelledby="judul-langkah">
        <h3 id="judul-langkah">${ikon('peringatan', 18)} Kalau melihat kecelakaan</h3>
        <ol class="langkah-darurat">
          ${langkahDarurat.map((l) => html`<li><strong>${l.judul}</strong><span>${l.isi}</span></li>`)}
        </ol>
      </section>
      <section class="kolom-darurat" aria-labelledby="judul-kontak">
        <h3 id="judul-kontak">${ikon('beranda', 18)} Kontak keluarga</h3>
        <div class="kontak-gulir" data-kontak>${daftarKontak()}</div>
        <form class="kontak-form" data-form-kontak>
          <div class="isian">
            <label for="kontak-nama">Nama</label
            ><input id="kontak-nama" name="nama" required maxlength="40" autocomplete="off" placeholder="Ibu" />
          </div>
          <div class="isian">
            <label for="kontak-nomor">Nomor HP</label
            ><input
              id="kontak-nomor"
              name="nomor"
              required
              inputmode="tel"
              maxlength="20"
              autocomplete="off"
              pattern="[0-9+ \\-]{6,20}"
              placeholder="0812 3456 7890"
            />
          </div>
          <button class="tombol aspal" type="submit">${ikon('tambah', 18)} Simpan kontak</button>
          <p class="catatan-kecil">Kontak hanya disimpan di perangkat ini.</p>
        </form>
      </section>
    </div>`,
  });

  const segarkan = () => pasang(d.querySelector('[data-kontak]')!, daftarKontak());

  d.addEventListener('click', async (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-salin],[data-hapus]');
    if (!t) return;
    if (t.dataset['salin']) {
      try {
        await navigator.clipboard.writeText(t.dataset['salin']);
        toast(`Nomor ${t.dataset['salin']} disalin`);
      } catch {
        toast('Tidak bisa menyalin. Catat nomornya secara manual.');
      }
    } else if (t.dataset['hapus']) {
      const i = Number(t.dataset['hapus']);
      simpanan.ubah((k) => ({ kontak: k.kontak.filter((_, j) => j !== i) }));
      segarkan();
      toast('Kontak dihapus');
    }
  });

  d.querySelector<HTMLFormElement>('[data-form-kontak]')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.currentTarget as HTMLFormElement;
    const data = new FormData(f);
    const nama = String(data.get('nama') ?? '').trim();
    const nomor = String(data.get('nomor') ?? '').trim();
    if (!nama || !nomor) return;
    simpanan.ubah((k) => ({ kontak: [...k.kontak, { nama, nomor }] }));
    f.reset();
    segarkan();
    const gulir = d.querySelector<HTMLElement>('[data-kontak]')!;
    gulir.scrollTop = gulir.scrollHeight;
    toast('Kontak disimpan');
  });
}
