// SPDX-License-Identifier: GPL-3.0-or-later
// Gerbang sebelum aplikasi terbuka:
//   1. Periksa pembaruan (sebentar; tanpa internet langsung lanjut). Bila dipasang, layar menampilkan kemajuannya.
//   2. Belum masuk: layar Masuk / Daftar (email dan kata sandi, atau akun Google) lewat Firebase Authentication.
//      Setelah masuk, server akun iMove menyiapkan akun untuk Supabase. Pendaftaran bisa ditutup admin dari web;
//      saat itu formulir Daftar hilang dan server menolak (dan menghapus) akun baru, termasuk akun Google yang
//      belum terdaftar.
//   3. Profil belum lengkap: formulir profil (dilanjutkan dari langkah yang terputus).
// Hasilnya memberi tahu aplikasi apakah pengguna baru saja masuk (untuk sapaan dan tutorial).

import { esc, ik } from '../ikon';
import { pembaruan, teksKemajuan, VERSI } from '../pembaruan';
import { akun } from './akun';
import { FormProfil } from './form-profil';
import { PESAN_DITUTUP, PESAN_DITUTUP_GOOGLE, pesanGalat } from './galat';
import { supabase } from './klien';

const LOGO = `<svg class="logo-akun" viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="2" width="32" height="36" rx="11" fill="#172127"/><circle cx="20" cy="12" r="10" fill="#39a774" opacity=".28"/><circle cx="20" cy="12" r="6.5" fill="#39a774"/><rect x="16.5" y="21" width="7" height="12" rx="3.5" fill="#f3f7f5"/></svg>`;
const LOGO_GOOGLE = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

type Tampilan = 'masuk' | 'daftar' | 'lupa';

export interface HasilGerbang {
  /** True bila pengguna baru saja masuk atau mendaftar (bukan sesi lama). */
  baruMasuk: boolean;
}

export class Gerbang {
  private el: HTMLElement;
  private tampilan: Tampilan = 'masuk';
  private pendaftaranDibuka: boolean | null = null;
  private sibuk = false;
  private lihatSandi = false;
  private baruMasuk = false;
  private selesaiFn: ((h: HasilGerbang) => void) | null = null;
  private timerPesan = 0;

  constructor(akar: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'gerbang';
    this.el.setAttribute('role', 'main');
    akar.append(this.el);
    this.el.addEventListener('click', (e) => this.klik(e));
    this.el.addEventListener('submit', (e) => {
      const f = e.target as HTMLFormElement;
      if (f.matches('[data-form-akun]')) {
        e.preventDefault();
        void this.kirim(f);
      }
    });
  }

  jalankan(): Promise<HasilGerbang> {
    return new Promise((ok) => {
      this.selesaiFn = ok;
      void this.mulai();
    });
  }

  private tutup() {
    this.el.classList.add('hilang');
    setTimeout(() => this.el.remove(), 260);
    this.selesaiFn?.({ baruMasuk: this.baruMasuk });
  }

  private pesan(t: string) {
    let p = this.el.querySelector<HTMLElement>('.pesan-akun');
    if (!p) {
      p = document.createElement('div');
      p.className = 'pesan-akun';
      p.setAttribute('role', 'status');
      this.el.append(p);
    }
    p.textContent = t;
    p.classList.add('tampil');
    clearTimeout(this.timerPesan);
    this.timerPesan = window.setTimeout(() => p.classList.remove('tampil'), 3200);
  }

  // ---------- Alur ----------
  private async mulai() {
    this.layarTunggu('Memeriksa pembaruan…');
    const ada = await Promise.race([
      pembaruan.cek(true),
      new Promise<boolean>((ok) => setTimeout(() => ok(false), 5000)),
    ]);
    if (ada && pembaruan.rilis) {
      const lanjut = await this.tanyaPembaruan();
      if (!lanjut) return; // membuka pembaruan
    }
    if (akun.lewati) return this.tutup();
    await this.cekSesi();
  }

  /**
   * Siapkan akun yang sedang masuk (bila ada) lalu lanjut ke profil atau aplikasi.
   * `cara`: diisi setelah pengguna baru saja masuk, untuk pesan penolakan yang sesuai.
   */
  private async cekSesi(cara?: 'email' | 'google') {
    this.layarTunggu('Menyiapkan akun…');
    const h = await akun.muat({ baruMasuk: !!cara });
    if (h.jenis === 'keluar') {
      if (h.ditutup) this.pendaftaranDibuka = false;
      await this.layarMasuk();
      if (h.galat) this.pesan(h.ditutup && cara === 'google' ? PESAN_DITUTUP_GOOGLE : h.galat);
      return;
    }
    if (h.jenis === 'gagal') return this.layarOffline(h.offline ? null : h.galat);
    if (!h.profil.selesai) return this.layarProfil();
    this.tutup();
  }

  /**
   * Tawarkan pembaruan. Layar mengikuti status pembaruan (unduh, pasang, minta izin, gagal). Hasil true bila
   * pengguna memilih lanjut ke aplikasi; tidak pernah selesai bila pembaruan dibuka lewat browser (seperti dulu).
   */
  private tanyaPembaruan(): Promise<boolean> {
    let kunci = '';
    const gambar = () => {
      const p = pembaruan;
      const r = p.rilis!;
      const k = `${p.status}${p.gagalPasang ? '!' : ''}`;
      if (k === kunci && p.status === 'mengunduh') {
        const b = this.el.querySelector('.bilah-unduh');
        b?.classList.toggle('jalan', p.persen === null);
        b?.querySelector('i')?.setAttribute('style', p.persen === null ? '' : `width:${p.persen}%`);
        const ket = this.el.querySelector('.ket-kemajuan');
        if (ket) ket.textContent = teksKemajuan(p.persen, p.diterima, p.total);
        return;
      }
      kunci = k;
      const kartu = (ikon: string, judul: string, isi: string) =>
        `<div class="kartu-gerbang tengah">${LOGO}${ikon}<h1>${judul}</h1>${isi}</div>`;
      const tombol = (kiri: string, kanan: string) => `<div class="baris-tombol-akun">${kiri}${kanan}</div>`;
      const nanti = '<button class="tombol" data-g="nanti">Nanti saja</button>';
      const bilah = (persen: number | null) =>
        `<div class="bilah-unduh${persen === null ? ' jalan' : ''}" role="progressbar"><i${persen === null ? '' : ` style="width:${persen}%"`}></i></div>`;
      switch (p.status) {
        case 'membuka':
          return this.layarTunggu('Membuka pembaruan… Pasang berkasnya untuk menyelesaikan.');
        case 'mengunduh':
          this.el.innerHTML = kartu(
            `<span class="ikon-kotak hijau">${ik('unduh')}</span>`,
            'Mengunduh pembaruan',
            `<p class="ket-akun">iMove ${esc(r.versi)} diunduh lalu langsung dipasang.</p>${bilah(p.persen)}
            <p class="ket-akun ket-kemajuan">${teksKemajuan(p.persen, p.diterima, p.total)}</p>
            ${tombol('<button class="tombol" data-g="nanti">Pakai iMove dulu</button>', '')}`,
          );
          return;
        case 'memasang':
          this.el.innerHTML = kartu(
            `<span class="ikon-kotak hijau putar-ikon">${ik('ulang')}</span>`,
            'Memasang pembaruan',
            `<p class="ket-akun">Bila ponsel meminta, ketuk <strong>Perbarui</strong>. iMove tertutup sebentar saat
            versi ${esc(r.versi)} dipasang; buka lagi setelahnya.</p>${bilah(null)}`,
          );
          return;
        case 'izin':
          this.el.innerHTML = kartu(
            `<span class="ikon-kotak hijau">${ik('kunci')}</span>`,
            'Izinkan iMove memasang pembaruan',
            `<p class="ket-akun">Cukup sekali. Di Pengaturan, nyalakan <strong>Izinkan dari sumber ini</strong>, lalu
            kembali ke iMove. Pembaruan dilanjutkan sendiri.</p>
            ${tombol(nanti, '<button class="tombol utama" data-g="izin">Buka pengaturan</button>')}`,
          );
          return;
        case 'gagal':
          if (!p.gagalPasang) break;
          this.el.innerHTML = kartu(
            `<span class="ikon-kotak merah-ikon">${ik('peringatan')}</span>`,
            'Pembaruan gagal',
            `<p class="ket-akun">${esc(p.galat)}</p>
            ${tombol(nanti, `<button class="tombol utama" data-g="perbarui">${ik('ulang')} Coba lagi</button>`)}
            <button class="tombol lebar" data-g="browser">Unduh lewat browser</button>`,
          );
          return;
      }
      this.el.innerHTML = kartu(
        `<span class="ikon-kotak hijau">${ik('unduh')}</span>`,
        'Pembaruan tersedia',
        `<p class="ket-akun">iMove ${esc(r.versi)} sudah bisa dipasang. Kamu memakai versi ${VERSI}.</p>
        ${r.catatan.length ? `<ul class="catatan-rilis">${r.catatan.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
        ${tombol(nanti, `<button class="tombol utama" data-g="perbarui">${ik('unduh')} Perbarui</button>`)}`,
      );
    };
    const berhenti = pembaruan.dengar(gambar);
    gambar();
    return new Promise((ok) => {
      const f = (e: Event) => {
        const g = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset['g'];
        if (g === 'perbarui') return void pembaruan.perbarui();
        if (g === 'izin') return void pembaruan.bukaIzin();
        if (g === 'browser') return void pembaruan.unduhBrowser();
        if (g !== 'nanti') return;
        this.el.removeEventListener('click', f, true);
        berhenti();
        pembaruan.nanti();
        ok(true);
      };
      this.el.addEventListener('click', f, true);
    });
  }

  // ---------- Layar ----------
  private layarTunggu(teks: string) {
    this.el.innerHTML = `<div class="kartu-gerbang tengah tunggu">${LOGO}<h1 class="merek-akun">iMove</h1>
      <p class="ket-akun"><span class="putar-kecil"></span>${esc(teks)}</p></div>`;
  }

  /** Akun sudah masuk tetapi belum bisa disiapkan: tanpa internet, atau server akun bermasalah (`galat`). */
  private layarOffline(galat: string | null = null) {
    this.el.innerHTML = `<div class="kartu-gerbang tengah">${LOGO}
      <span class="ikon-kotak merah-ikon">${ik('wifi')}</span>
      <h1>${galat ? 'Akun belum bisa disiapkan' : 'Belum ada internet'}</h1>
      <p class="ket-akun">${galat ? esc(galat) : 'Untuk pertama kali, iMove perlu internet untuk menyiapkan akunmu. Setelah itu aplikasi tetap bisa dipakai tanpa internet.'}</p>
      <button class="tombol utama lebar" data-g="ulang">${ik('ulang')} Coba lagi</button>
      <button class="tautan-akun" data-g="keluar">${ik('keluar', 18)} Keluar</button></div>`;
  }

  private async layarMasuk(t: Tampilan = this.tampilan) {
    this.tampilan = t;
    if (this.pendaftaranDibuka === null || t === 'daftar') {
      const { data, error } = await supabase.rpc('pendaftaran_dibuka');
      this.pendaftaranDibuka = error ? this.pendaftaranDibuka : (data as boolean);
    }
    const tutup = this.pendaftaranDibuka === false;
    const sandi = (nama: string, isi: string, auto: string) =>
      `<label class="isian-akun"><span>${isi}</span><span class="awalan-at">${ik('kunci')}
        <input name="${nama}" type="${this.lihatSandi ? 'text' : 'password'}" autocomplete="${auto}" minlength="8" required />
        <button type="button" class="lihat-sandi" data-g="lihat" aria-label="${this.lihatSandi ? 'Sembunyikan' : 'Tampilkan'} kata sandi">${ik(this.lihatSandi ? 'mataTutup' : 'mata', 20)}</button></span></label>`;
    const surel = `<label class="isian-akun"><span>Email</span><span class="awalan-at">${ik('surel')}
        <input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" required /></span></label>`;
    let isi: string;
    if (t === 'masuk')
      isi = `<form data-form-akun="masuk" novalidate>${surel}${sandi('sandi', 'Kata sandi', 'current-password')}
        <button type="button" class="tautan-akun kanan" data-g="ke-lupa">Lupa kata sandi?</button>
        <button class="tombol utama lebar" type="submit">Masuk</button></form>
        <div class="atau"><span>atau</span></div>
        <button class="tombol lebar tombol-google" data-g="google">${LOGO_GOOGLE} Masuk dengan Google</button>`;
    else if (t === 'daftar')
      isi = tutup
        ? `<div class="kotak-tutup">${ik('kunci')}<div><strong>Pendaftaran sedang ditutup</strong>
            <p>Admin iMove menutup pendaftaran akun baru untuk sementara. Bila sudah punya akun, silakan masuk.</p></div></div>`
        : `<form data-form-akun="daftar" novalidate>${surel}${sandi('sandi', 'Kata sandi (minimal 8 karakter)', 'new-password')}
            ${sandi('sandi2', 'Ulangi kata sandi', 'new-password')}
            <button class="tombol utama lebar" type="submit">Buat akun</button></form>
            <div class="atau"><span>atau</span></div>
            <button class="tombol lebar tombol-google" data-g="google">${LOGO_GOOGLE} Daftar dengan Google</button>
            <p class="kecil-akun">Setelah membuat akun, kamu akan melengkapi profil: nama, username, nomor HP, dan sekolah.</p>`;
    else
      isi = `<form data-form-akun="lupa" novalidate><p class="ket-akun">Masukkan email akunmu. Kami kirim tautan untuk membuat kata sandi baru.</p>${surel}
        <button class="tombol utama lebar" type="submit">Kirim tautan</button></form>`;
    this.el.innerHTML = `<div class="kartu-gerbang">
      <div class="kepala-akun">${LOGO}<div><h1 class="merek-akun">iMove</h1><p>Teman perjalanan ke sekolah</p></div></div>
      ${
        t === 'lupa'
          ? `<button class="tautan-akun" data-g="ke-masuk">${ik('mundur', 18)} Kembali ke Masuk</button><h2>Lupa kata sandi</h2>`
          : `<div class="tab-akun" role="tablist">
              <button role="tab" aria-selected="${t === 'masuk'}" data-g="ke-masuk">Masuk</button>
              <button role="tab" aria-selected="${t === 'daftar'}" data-g="ke-daftar">Daftar</button></div>`
      }
      ${isi}
      <p class="kecil-akun bawah">Versi ${VERSI}. Data akun disimpan di server iMove dan hanya bisa dilihat kamu, keluargamu yang terhubung, dan sekolahmu.</p>
    </div>`;
  }

  private layarProfil() {
    this.el.innerHTML = `<div class="kartu-gerbang profil-gerbang">
      <div class="kepala-akun kecil">${LOGO}<h1 class="merek-akun">iMove</h1>
        <button class="tautan-akun kanan" data-g="keluar">${ik('keluar', 18)} Keluar</button></div>
      <div class="wadah-form"></div></div>`;
    new FormProfil(
      this.el.querySelector<HTMLElement>('.wadah-form')!,
      'langkah',
      () => {
        this.baruMasuk = true;
        this.tutup();
      },
      (t) => this.pesan(t),
    );
  }

  // ---------- Peristiwa ----------
  private klik(e: Event) {
    const g = (e.target as HTMLElement).closest<HTMLElement>('[data-g]')?.dataset['g'];
    switch (g) {
      case 'ke-masuk':
        return void this.layarMasuk('masuk');
      case 'ke-daftar':
        return void this.layarMasuk('daftar');
      case 'ke-lupa':
        return void this.layarMasuk('lupa');
      case 'lihat': {
        this.lihatSandi = !this.lihatSandi;
        const nilai = [...this.el.querySelectorAll<HTMLInputElement>('form input')].map((i) => i.value);
        void this.layarMasuk().then(() =>
          this.el.querySelectorAll<HTMLInputElement>('form input').forEach((i, j) => (i.value = nilai[j] ?? '')),
        );
        return;
      }
      case 'google':
        return void this.masukGoogle();
      case 'ulang':
        return void this.cekSesi();
      case 'keluar':
        return void akun.keluar().then(() => this.layarMasuk('masuk'));
    }
  }

  private async kirim(f: HTMLFormElement) {
    if (this.sibuk) return;
    const v = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | null)?.value.trim() ?? '';
    const email = v('email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return this.pesan('Tulis email yang benar');
    const jenis = f.dataset['formAkun'];
    if (jenis !== 'lupa' && v('sandi').length < 8) return this.pesan('Kata sandi minimal 8 karakter');
    if (jenis === 'daftar' && v('sandi') !== v('sandi2')) return this.pesan('Kedua kata sandi belum sama');
    this.sibuk = true;
    const tombol = f.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const label = tombol.innerHTML;
    tombol.disabled = true;
    tombol.innerHTML = '<span class="putar-kecil"></span> Tunggu…';
    try {
      if (jenis === 'masuk') {
        await akun.masuk(email, v('sandi'));
        this.baruMasuk = true;
        await this.cekSesi('email');
      } else if (jenis === 'daftar') {
        const buka = await supabase.rpc('pendaftaran_dibuka');
        if (buka.data === false) {
          this.pendaftaranDibuka = false;
          return void this.layarMasuk('daftar');
        }
        await akun.daftar(email, v('sandi'));
        this.baruMasuk = true;
        await this.cekSesi('email');
      } else {
        await akun.lupaSandi(email);
        await this.layarMasuk('masuk');
        this.pesan('Tautan sudah dikirim bila email itu terdaftar. Periksa kotak masuk dan spam.');
      }
    } catch (e) {
      const m = pesanGalat(e);
      if (m === PESAN_DITUTUP) this.pendaftaranDibuka = false;
      this.pesan(m);
      if (tombol.isConnected) {
        tombol.disabled = false;
        tombol.innerHTML = label;
      }
    } finally {
      this.sibuk = false;
    }
  }

  // ---------- Google ----------
  private async masukGoogle() {
    if (this.sibuk) return;
    this.sibuk = true;
    try {
      // Dipanggil langsung dari ketukan (tanpa menunggu apa pun dulu) supaya jendela pop-up tidak diblokir browser.
      await akun.masukGoogle();
    } catch (e) {
      this.sibuk = false;
      return this.pesan(pesanGalat(e));
    }
    try {
      this.baruMasuk = true;
      await this.cekSesi('google');
    } finally {
      this.sibuk = false;
    }
  }
}
