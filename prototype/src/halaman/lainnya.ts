// SPDX-License-Identifier: GPL-3.0-or-later
import { infoProyek } from '../data';
import { bukaDialog, toast } from '../komponen/dialog';
import { html, pasang } from '../lib/html';
import { ikon } from '../lib/ikon';
import { simpanan, type Tema, type UkuranTeks } from '../lib/simpan';

const UKURAN: { id: UkuranTeks; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'besar', label: 'Besar' },
  { id: 'sangat-besar', label: 'Sangat besar' },
];
const TEMA: { id: Tema; label: string }[] = [
  { id: 'sistem', label: 'Ikuti Windows' },
  { id: 'terang', label: 'Terang' },
  { id: 'gelap', label: 'Gelap' },
];

export function tampilLainnya(wadah: HTMLElement): void {
  const gambar = () => {
    const k = simpanan.get();
    pasang(
      wadah,
      html`<div class="halaman halaman-lainnya">
        <header class="kepala-halaman">
          <div>
            <h1>Lainnya</h1>
            <p>Tentang proyek ini, cara memakai aplikasi, dan pengaturan tampilan.</p>
          </div>
        </header>
        <div class="lainnya-tata">
          <section class="pelat polos proyek" aria-labelledby="judul-proyek">
            <p class="label-kecil">${infoProyek.program}</p>
            <h2 id="judul-proyek">${infoProyek.judul}</h2>
            <p>${infoProyek.masalah}</p>
            <h3>Tujuan</h3>
            <ul class="daftar-tujuan">
              ${infoProyek.tujuan.map((t) => html`<li>${ikon('aman', 20)}<span>${t}</span></li>`)}
            </ul>
            <h3>Cara memakai iMove</h3>
            <ol class="langkah cara-pakai">
              ${infoProyek.caraPakai.map((c) => html`<li><strong>${c.judul}</strong><span>${c.isi}</span></li>`)}
            </ol>
          </section>

          <div class="lainnya-samping">
            <section class="pelat polos pengaturan" aria-labelledby="judul-atur">
              <h2 id="judul-atur">Pengaturan</h2>
              <form data-form-nama class="isian">
                <label for="nama">Nama panggilan</label>
                <div class="baris-isian">
                  <input
                    id="nama"
                    name="nama"
                    maxlength="24"
                    autocomplete="off"
                    value="${k.nama}"
                    placeholder="Untuk sapaan di Beranda"
                  />
                  <button class="tombol" type="submit">Simpan</button>
                </div>
                <small>Hanya disimpan di perangkat ini.</small>
              </form>
              <div class="isian">
                <span class="label" id="label-ukuran">Ukuran teks</span>
                <div class="segmen penuh" role="group" aria-labelledby="label-ukuran">
                  ${UKURAN.map((u) => html`<button data-ukuran-teks="${u.id}" aria-pressed="${k.ukuranTeks === u.id}">${u.label}</button>`)}
                </div>
              </div>
              <div class="isian">
                <span class="label" id="label-tema">Tema</span>
                <div class="segmen penuh" role="group" aria-labelledby="label-tema">
                  ${TEMA.map((t) => html`<button data-tema="${t.id}" aria-pressed="${k.tema === t.id}">${t.label}</button>`)}
                </div>
              </div>
              <label class="saklar"
                ><span><strong>Kurangi gerakan</strong><br /><small>Mematikan animasi dan transisi halaman.</small></span
                ><input type="checkbox" data-gerak ${k.kurangiGerak ? 'checked' : ''}
              /></label>
            </section>

            <section class="pelat polos data-perangkat" aria-labelledby="judul-data">
              <h2 id="judul-data">Data di perangkat ini</h2>
              <p>
                iMove tidak punya akun dan tidak mengirim data ke server. Nama, kontak keluarga, dan kemajuan belajar
                hanya disimpan di perangkat ini.
              </p>
              <button class="tombol merah kecil" data-hapus-data>${ikon('hapus', 18)} Hapus semua data</button>
            </section>

            <section class="pelat polos sumber" aria-labelledby="judul-sumber">
              <h2 id="judul-sumber">Sumber dan lisensi</h2>
              <ul>
                <li>
                  Data peta © kontributor
                  <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>
                  (ODbL). Ubin peta detail dari server OpenStreetMap.
                </li>
                <li>Video milik kanal pembuatnya masing-masing, diputar dari YouTube.</li>
                <li>Aturan lalu lintas merujuk UU No. 22 Tahun 2009 dan PM 13 Tahun 2014.</li>
                <li>Huruf Overpass, Plus Jakarta Sans, dan Amiri berlisensi SIL Open Font License.</li>
                <li>iMove adalah perangkat lunak bebas berlisensi GPL-3.0-or-later.</li>
              </ul>
            </section>
          </div>
        </div>
      </div>`,
    );
  };
  gambar();

  wadah.addEventListener('submit', (e) => {
    e.preventDefault();
    const nama = String(new FormData(e.target as HTMLFormElement).get('nama') ?? '').trim();
    simpanan.ubah({ nama });
    toast(nama ? `Halo, ${nama}!` : 'Nama dihapus');
  });
  wadah.addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('[data-gerak]'))
      simpanan.ubah({ kurangiGerak: (e.target as HTMLInputElement).checked });
  });
  wadah.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ukuran-teks],[data-tema],[data-hapus-data]');
    if (!el) return;
    if (el.dataset['ukuranTeks']) simpanan.ubah({ ukuranTeks: el.dataset['ukuranTeks'] as UkuranTeks });
    else if (el.dataset['tema']) simpanan.ubah({ tema: el.dataset['tema'] as Tema });
    else {
      const d = bukaDialog({
        judul: 'Hapus semua data?',
        keterangan: 'Nama, kontak keluarga, video yang sudah ditonton, dan skor kuis akan dihapus dari perangkat ini.',
        isi: html`<div class="aksi-dialog">
          <button class="tombol" data-tutup>Batal</button>
          <button class="tombol merah" data-yakin>${ikon('hapus', 18)} Hapus semua data</button>
        </div>`,
      });
      d.querySelector('[data-yakin]')!.addEventListener('click', () => {
        simpanan.hapusSemua();
        simpanan.ubah({ sudahSambutan: true });
        d.close();
        gambar();
        toast('Semua data dihapus');
      });
      return;
    }
    const fokus = el.dataset['ukuranTeks']
      ? `[data-ukuran-teks="${el.dataset['ukuranTeks']}"]`
      : `[data-tema="${el.dataset['tema']}"]`;
    gambar();
    wadah.querySelector<HTMLElement>(fokus)?.focus();
  });
}
