// SPDX-License-Identifier: GPL-3.0-or-later
// Kerangka aplikasi iMove Mobile.
//
// Aturan navigasi:
// 1. Empat tab: Beranda, Peta, Edukasi, Lainnya. Setiap tab punya tumpukan halamannya sendiri.
// 2. Fitur yang dibuka (Panduan, Rambu, Kuis, Doa, video, dst.) selalu masuk ke tumpukan tab yang SEDANG aktif,
//    jadi tab tidak pernah berpindah sendiri.
// 3. Pindah tab menyimpan posisi di tab lama. Menekan tab yang sedang aktif kembali ke halaman awal tab itu.
// 4. Darurat di tengah hanya membuka lembar di atas halaman sekarang; tab dan halaman di bawahnya tidak berubah.
// 5. Tombol kembali Android: tutup lembar/dialog, lalu mundur di dalam Peta atau tumpukan tab, lalu ke Beranda,
//    baru keluar dari aplikasi.
// Peta tetap hidup di latar saat tab lain dibuka, supaya tidak dimuat ulang.

import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { akun } from './akun/akun';
import { FormProfil } from './akun/form-profil';
import { LANGKAH_TUR, Tur } from './akun/tutorial';
import { esc, ik, type NamaIkon } from './ikon';
import * as Isi from './layar/isi';
import { pembaruan, teksKemajuan, VERSI } from './pembaruan';
import { LayarPeta } from './peta/layar-peta';
import { simpanan } from './simpan';

type Tab = 'beranda' | 'peta' | 'edukasi' | 'lainnya';
const NAMA_TAB: Record<Tab, string> = { beranda: 'Beranda', peta: 'Peta', edukasi: 'Edukasi', lainnya: 'Lainnya' };
const IKON_TAB: Record<Tab, NamaIkon> = { beranda: 'beranda', peta: 'peta', edukasi: 'edukasi', lainnya: 'lainnya' };
interface Halaman {
  layar: string;
  id?: string;
}

export class Aplikasi {
  private tab: Tab = 'beranda';
  private tumpukan: Record<Tab, Halaman[]> = {
    beranda: [{ layar: 'beranda' }],
    peta: [{ layar: 'peta' }],
    edukasi: [{ layar: 'edukasi' }],
    lainnya: [{ layar: 'lainnya' }],
  };
  private daruratBuka = false;
  private dialogPembaruan = false;
  private topik = 'semua';
  private kategori = 'semua';
  private cariRambu = '';
  private kuis: Isi.KeadaanKuis | null = null;
  private peta: LayarPeta | null = null;
  private el: Record<string, HTMLElement> = {};
  private timerPesan = 0;

  constructor(
    private readonly akar: HTMLElement,
    opsi: { baruMasuk: boolean; sudahCekPembaruan: boolean } = { baruMasuk: false, sudahCekPembaruan: false },
  ) {
    document.documentElement.classList.add(`plat-${Capacitor.getPlatform() === 'ios' ? 'ios' : 'android'}`);
    this.terapkanTema();
    this.bangun();
    this.render(0);
    pembaruan.dengar(() => this.tampilPembaruan());
    // Saat aplikasi dibuka, gerbang sudah memeriksa pembaruan; setelah itu diperiksa lagi setiap kembali ke depan.
    if (!opsi.sudahCekPembaruan)
      void pembaruan.cek(true).then((ada) => {
        if (ada) {
          this.dialogPembaruan = true;
          this.tampilPembaruan();
        }
      });
    if (opsi.baruMasuk) setTimeout(() => this.sapa(), 350);
    akun.dengar(() => {
      if (this.tab !== 'peta') this.render(0);
    });
    void App.addListener('resume', () => {
      void pembaruan.cek(true).then((ada) => {
        if (ada && !this.dialogPembaruan) {
          this.dialogPembaruan = true;
          this.tampilPembaruan();
        }
      });
    }).catch(() => undefined);
    void App.addListener('backButton', () => this.tombolKembali()).catch(() => undefined);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.terapkanTema());
  }

  // ---------- Tema ----------
  private temaAktif(): 'terang' | 'gelap' {
    const t = simpanan.get().tema;
    return t === 'sistem' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang') : t;
  }
  private terapkanTema() {
    const t = this.temaAktif();
    document.documentElement.dataset['tema'] = t;
    this.peta?.aturTema(t);
    if (Capacitor.isNativePlatform())
      void StatusBar.setStyle({ style: t === 'gelap' ? Style.Dark : Style.Light }).catch(() => undefined);
  }

  // ---------- Kerangka ----------
  private bangun() {
    this.akar.innerHTML = `<div class="layar">
      <div class="status"></div>
      <div class="slot-bilah"></div>
      <main class="isi" id="isi"></main>
      <div class="wadah-peta" hidden></div>
      <nav class="menu-bawah" aria-label="Menu utama">
        ${this.tombolTab('beranda')}${this.tombolTab('peta')}
        <svg class="lekuk" viewBox="0 0 140 60" aria-hidden="true">
          <path class="isi-lekuk" d="M0 56 L12 56 C24 56 30 53 37 48 A36 36 0 0 1 103 48 C110 53 116 56 128 56 L140 56 L140 60 L0 60 Z"/>
          <path class="garis-lekuk" d="M0 56.5 L12 56.5 C24 56.5 30 53.5 37 48.5 A36 36 0 0 1 103 48.5 C110 53.5 116 56.5 128 56.5 L140 56.5"/>
        </svg>
        <button class="menu-darurat" data-aksi="darurat" aria-expanded="false" aria-label="Darurat">
          <span class="bulat">${ik('darurat')}</span><span class="label-darurat">Darurat</span>
        </button>
        ${this.tombolTab('edukasi')}${this.tombolTab('lainnya')}
      </nav>
      <div class="tirai" data-aksi="tutup-darurat"></div>
      <section class="lembar-darurat" role="dialog" aria-modal="true" aria-label="Darurat" aria-hidden="true" inert>
        <header><h2>Darurat</h2><button data-aksi="tutup-darurat" aria-label="Tutup">${ik('tutup')}</button></header>
        <div class="isi-lembar"></div>
      </section>
      <div class="dialog-pembaruan" role="dialog" aria-modal="true" aria-label="Pembaruan tersedia" hidden></div>
      <div class="pesan" role="status" aria-live="polite"></div>
    </div>`;
    const q = (s: string) => this.akar.querySelector<HTMLElement>(s)!;
    this.el = {
      layar: q('.layar'),
      bilah: q('.slot-bilah'),
      isi: q('.isi'),
      peta: q('.wadah-peta'),
      menu: q('.menu-bawah'),
      lembar: q('.lembar-darurat'),
      dialog: q('.dialog-pembaruan'),
      pesan: q('.pesan'),
    };
    this.akar.addEventListener('click', (e) => this.klik(e));
    this.akar.addEventListener('input', (e) => this.ketik(e));
    this.akar.addEventListener('change', (e) => {
      if ((e.target as HTMLElement).matches('[data-input="foto"]')) this.ketik(e);
    });
    this.akar.addEventListener('submit', (e) => this.kirim(e));
    this.akar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.tombolKembali();
    });
    simpanan.dengar(() => this.isiLembarDarurat());
    this.isiLembarDarurat();
  }

  private tombolTab(t: Tab) {
    return `<button class="menu-item" data-aksi="tab" data-tab="${t}" aria-label="${NAMA_TAB[t]}"><span class="ikon-menu">${ik(IKON_TAB[t])}</span>${NAMA_TAB[t]}</button>`;
  }

  private get kini(): Halaman {
    const t = this.tumpukan[this.tab];
    return t[t.length - 1]!;
  }

  // ---------- Navigasi ----------
  private buka(layar: string, id?: string) {
    if (layar === 'kuis') this.kuis = null;
    this.tumpukan[this.tab].push({ layar, ...(id ? { id } : {}) });
    this.render(1);
  }
  private kembali() {
    const t = this.tumpukan[this.tab];
    if (t.length > 1) {
      t.pop();
      this.render(-1);
    }
  }
  private pilihTab(tab: Tab) {
    if (this.daruratBuka) this.aturDarurat(false);
    if (tab === this.tab) {
      const t = this.tumpukan[tab];
      if (t.length > 1) {
        t.length = 1;
        this.render(-1);
      } else this.el.isi!.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    this.tab = tab;
    this.render(0);
  }
  private tombolKembali() {
    if (this.dialogPembaruan) return this.nantiPembaruan();
    if (this.daruratBuka) return this.aturDarurat(false);
    if (this.tab === 'peta' && this.peta?.kembali()) return;
    if (this.tumpukan[this.tab].length > 1) return this.kembali();
    if (this.tab !== 'beranda') return this.pilihTab('beranda');
    void App.minimizeApp().catch(() => undefined);
  }
  private aturDarurat(buka: boolean) {
    this.daruratBuka = buka;
    const l = this.el.lembar!;
    this.akar.querySelector('.tirai')!.classList.toggle('buka', buka);
    l.classList.toggle('buka', buka);
    l.setAttribute('aria-hidden', String(!buka));
    l.inert = !buka;
    this.akar.querySelector('.menu-darurat')!.setAttribute('aria-expanded', String(buka));
    this.aturTinggiMenu();
    if (buka) l.querySelector<HTMLElement>('header button')!.focus({ preventScroll: true });
    else if (l.contains(document.activeElement))
      this.akar.querySelector<HTMLElement>('.menu-darurat')!.focus({ preventScroll: true });
    this.el.layar!.scrollTop = 0;
  }
  pesan(teks: string) {
    const p = this.el.pesan!;
    p.textContent = teks;
    p.classList.add('tampil');
    clearTimeout(this.timerPesan);
    this.timerPesan = window.setTimeout(() => p.classList.remove('tampil'), 2400);
  }
  private aturTinggiMenu() {
    const tersembunyi = this.el.menu!.classList.contains('sembunyi');
    this.el.layar!.style.setProperty('--tinggi-menu', tersembunyi ? '0px' : `${this.el.menu!.offsetHeight}px`);
  }
  aturMenu(tampil: boolean) {
    this.el.menu!.classList.toggle('sembunyi', !tampil);
    this.el.layar!.classList.toggle('tanpa-menu', !tampil);
    this.aturTinggiMenu();
  }

  // ---------- Peristiwa ----------
  private klik(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-aksi]');
    if (!t || !this.akar.contains(t) || this.el.peta!.contains(t)) return;
    const d = t.dataset;
    switch (d['aksi']) {
      case 'tab':
        return this.pilihTab(d['tab'] as Tab);
      case 'darurat':
        return this.aturDarurat(!this.daruratBuka);
      case 'tutup-darurat':
        return this.aturDarurat(false);
      case 'kembali':
        return this.kembali();
      case 'buka':
        return this.buka(d['layar']!, d['id']);
      case 'rute-sekolah': {
        // Pilihan sadar pengguna dari kartu Beranda: pindah ke tab Peta dan buka rute ke sekolahnya.
        this.pilihTab('peta');
        const peta = this.peta as unknown as { ruteKeSekolahPilihan?: () => Promise<void> } | null;
        if (peta?.ruteKeSekolahPilihan) void peta.ruteKeSekolahPilihan();
        else {
          const id = simpanan.get().sekolahKu;
          if (id) void this.peta?.ruteSekolah(id);
        }
        return;
      }
      case 'topik':
        this.topik = d['topik']!;
        return this.render(0);
      case 'kategori':
        this.kategori = d['kategori']!;
        return this.render(0);
      case 'putar-video': {
        const w = this.el.isi!.querySelector('.pemutar');
        if (w) w.innerHTML = Isi.putarVideo(d['id']!);
        return;
      }
      case 'jawab': {
        const q = this.kuis;
        if (!q || q.dipilih !== null) return;
        q.dipilih = Number(d['i']);
        if (q.dipilih === q.urut[q.i]!.benar) q.skor++;
        return this.render(0);
      }
      case 'lanjut-kuis':
        if (this.kuis) {
          this.kuis.i++;
          this.kuis.dipilih = null;
        }
        return this.render(1);
      case 'ulang-kuis':
        this.kuis = null;
        return this.render(0);
      case 'tema':
        simpanan.ubah({ tema: this.temaAktif() === 'gelap' ? 'terang' : 'gelap' });
        this.terapkanTema();
        return this.render(0);
      case 'skala':
        simpanan.ubah({ skala: Number(d['skala']) });
        return this.render(0);
      case 'suara-nav':
        simpanan.ubah((k) => ({ suaraNav: !k.suaraNav }));
        return this.render(0);
      case 'hapus-kontak': {
        const i = Number(d['i']);
        simpanan.ubah((k) => ({ kontak: k.kontak.filter((_, j) => j !== i) }));
        return this.render(0);
      }
      case 'hapus-foto':
        simpanan.ubah({ foto: null });
        return this.renderProfil();
      case 'keluar-akun':
        return void this.keluarAkun();
      case 'kode-baru':
        return void akun
          .kodeBaru()
          .then((k) => this.pesan(k ? `Kode keluarga baru: ${k}` : 'Tidak bisa membuat kode. Periksa internet.'));
      case 'salin-kode':
        return void this.bagikanKode();
      case 'sapa-tur':
        this.tutupSapa();
        return this.mulaiTur();
      case 'sapa-tutup':
        this.tutupSapa();
        if (akun.profil && !akun.profil.tutorial_selesai) void akun.simpan({ tutorial_selesai: true });
        return;
      case 'cek-pembaruan':
        return void pembaruan.cek(false);
      case 'perbarui':
        // Dialog tetap terbuka di Android untuk menampilkan kemajuan; tertutup sendiri bila tidak diperlukan.
        return void pembaruan.perbarui();
      case 'izin-pembaruan':
        return void pembaruan.bukaIzin();
      case 'unduh-browser':
        return void pembaruan.unduhBrowser();
      case 'nanti-pembaruan':
        return this.nantiPembaruan();
    }
  }
  private nantiPembaruan() {
    this.dialogPembaruan = false;
    pembaruan.nanti();
    this.tampilPembaruan();
  }
  private ketik(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.matches('[data-input="foto"]')) {
      // Berkas hanya dibaca dari peristiwa change (input juga terpicu di sebagian browser: jangan dua kali).
      if (e.type !== 'change') return;
      const berkas = el.files?.[0];
      if (berkas) void this.simpanFoto(berkas);
      return;
    }
    if (el.matches('[data-input="rambu"]')) {
      this.cariRambu = el.value;
      const g = this.el.isi!.querySelector('.grid-rambu');
      if (g) g.innerHTML = Isi.daftarRambu(this.kategori, this.cariRambu);
    }
  }
  /** Gambar ulang halaman profil tanpa menghapus nama yang sedang diketik (belum disimpan). */
  private renderProfil() {
    const isian = this.el.isi!.querySelector<HTMLInputElement>('[data-form="profil"] [name="nama"]');
    const ketikan = isian?.value;
    this.render(0);
    const baru = this.el.isi!.querySelector<HTMLInputElement>('[data-form="profil"] [name="nama"]');
    if (baru && ketikan !== undefined) baru.value = ketikan;
  }
  /** Potong foto jadi persegi di tengah, perkecil ke 256 piksel, simpan sebagai JPEG di perangkat. */
  private async simpanFoto(berkas: File) {
    try {
      const gambar = await createImageBitmap(berkas);
      const sisi = Math.min(gambar.width, gambar.height);
      const kanvas = document.createElement('canvas');
      kanvas.width = kanvas.height = 256;
      kanvas
        .getContext('2d')!
        .drawImage(gambar, (gambar.width - sisi) / 2, (gambar.height - sisi) / 2, sisi, sisi, 0, 0, 256, 256);
      simpanan.ubah({ foto: kanvas.toDataURL('image/jpeg', 0.85) });
      this.renderProfil();
      this.pesan('Foto profil diperbarui');
    } catch {
      this.pesan('Foto tidak bisa dibuka. Coba foto lain.');
    }
  }

  private kirim(e: Event) {
    const f = e.target as HTMLFormElement;
    if (f.matches('[data-form="profil"]')) {
      e.preventDefault();
      const nama = (f.elements.namedItem('nama') as HTMLInputElement).value.trim();
      simpanan.ubah({ nama });
      this.pesan(nama ? `Halo, ${nama}!` : 'Nama dihapus');
      return this.kembali();
    }
    if (!f.matches('[data-form="kontak"]')) return;
    e.preventDefault();
    const nama = (f.elements.namedItem('nama') as HTMLInputElement).value.trim();
    const nomor = (f.elements.namedItem('nomor') as HTMLInputElement).value.trim();
    if (!nama || !/^[0-9+ -]{6,20}$/.test(nomor)) return this.pesan('Isi nama dan nomor telepon yang benar');
    simpanan.ubah((k) => ({ kontak: [...k.kontak, { nama, nomor }] }));
    this.render(0);
    this.pesan(`${nama} tersimpan di perangkat ini`);
  }

  // ---------- Gambar ----------
  private judul(k: Halaman): string {
    if (k.layar === 'bab') return Isi.PANDUAN.find((b) => b.id === k.id)?.judul ?? 'Panduan';
    if (k.layar === 'rambu-detail') return Isi.RAMBU.rambu.find((r) => r.id === k.id)?.nama ?? 'Rambu';
    return (
      (
        {
          beranda: 'Beranda',
          edukasi: 'Edukasi',
          lainnya: 'Lainnya',
          panduan: 'Panduan Lalu Lintas',
          rambu: 'Kamus Rambu',
          kuis: 'Kuis Seru',
          doa: 'Doa Perjalanan',
          proyek: 'Tentang Proyek',
          kontak: 'Kontak Keluarga',
          profil: 'Profil',
          video: 'Video',
        } as Record<string, string>
      )[k.layar] ?? ''
    );
  }

  private bilah(k: Halaman): string {
    if (k.layar === 'beranda') return '';
    const t = this.tumpukan[this.tab];
    if (t.length === 1) return `<div class="bilah-atas besar"><h2>${esc(this.judul(k))}</h2></div>`;
    const sebelum = this.judul(t[t.length - 2]!) || NAMA_TAB[this.tab];
    const ios = document.documentElement.classList.contains('plat-ios');
    const tombol = ios
      ? `<button class="tombol-kembali" data-aksi="kembali" aria-label="Kembali ke ${esc(sebelum)}">${ik('mundurIos')}${esc(sebelum.length > 12 ? 'Kembali' : sebelum)}</button>`
      : `<button class="tombol-kembali" data-aksi="kembali" aria-label="Kembali">${ik('mundur')}</button>`;
    return `<div class="bilah-atas">${tombol}<h2>${esc(this.judul(k))}</h2></div>`;
  }

  private halaman(k: Halaman): string {
    const s = simpanan.get();
    switch (k.layar) {
      case 'beranda':
        return Isi.beranda(s, s.sekolahPilihan?.nama ?? null);
      case 'edukasi':
        return Isi.edukasi(this.topik);
      case 'video':
        return Isi.video(k.id ?? '');
      case 'lainnya':
        return Isi.lainnya(s, this.temaAktif() === 'gelap', this.barisPembaruan(), VERSI);
      case 'panduan':
        return Isi.panduan();
      case 'bab':
        return Isi.bab(k.id ?? '');
      case 'rambu':
        return Isi.rambu(this.kategori, this.cariRambu);
      case 'rambu-detail':
        return Isi.rambuDetail(k.id ?? '');
      case 'kuis':
        this.kuis ??= Isi.kuisBaru();
        return Isi.kuis(this.kuis);
      case 'doa':
        return Isi.doa();
      case 'proyek':
        return Isi.proyek();
      case 'kontak':
        return Isi.kontak(s);
      case 'profil': {
        const a = akun.profil;
        return Isi.profil(
          s,
          a
            ? { email: a.email, username: a.username, peran: a.peran, kode: a.kode_keluarga, sekolah: a.sekolah_nama }
            : null,
        );
      }
      default:
        return '';
    }
  }

  private render(arah: number) {
    const k = this.kini;
    const diPeta = this.tab === 'peta';
    this.el.layar!.style.setProperty('--skala', String(simpanan.get().skala));
    this.el.layar!.classList.toggle('di-peta', diPeta);
    this.el.menu!.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => {
      if (b.dataset['tab'] === this.tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (!diPeta) this.peta?.sembunyi();
    this.el.peta!.hidden = !diPeta;
    this.el.isi!.hidden = diPeta;
    this.el.bilah!.hidden = diPeta;
    if (diPeta) {
      if (!this.peta)
        this.peta = new LayarPeta(this.el.peta!, {
          pesan: (t) => this.pesan(t),
          aturMenu: (t) => this.aturMenu(t),
          tema: () => this.temaAktif(),
        });
      this.peta.tampil();
    } else {
      this.el.bilah!.innerHTML = this.bilah(k);
      this.el.isi!.className = `isi${arah > 0 ? ' masuk' : arah < 0 ? ' mundur' : ''}`;
      this.el.isi!.innerHTML = this.halaman(k);
      if (arah !== 0) this.el.isi!.scrollTop = 0;
      const wadahForm = this.el.isi!.querySelector<HTMLElement>('.wadah-form-profil');
      if (wadahForm && akun.profil)
        new FormProfil(
          wadahForm,
          'ubah',
          () => {
            this.pesan('Profil tersimpan');
            this.kembali();
          },
          (t) => this.pesan(t),
        );
    }
    this.aturTinggiMenu();
  }

  private isiLembarDarurat() {
    this.el.lembar!.querySelector('.isi-lembar')!.innerHTML = Isi.lembarDarurat(simpanan.get());
  }

  // ---------- Akun: sapaan, tur, keluar ----------
  private sapa() {
    const p = akun.profil;
    if (!p) return;
    const baru = !p.tutorial_selesai;
    const d = document.createElement('div');
    d.className = 'dialog-sapa';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<div class="kartu-sapa">
      <div class="lambai" aria-hidden="true">👋</div>
      <h3>Halo, ${esc(p.panggilan ?? 'Teman')}!</h3>
      <p>${
        baru
          ? `Selamat datang di iMove${p.sekolah_nama ? `. Sekolahmu, <b>${esc(p.sekolah_nama)}</b>, sudah ditandai di peta` : ''}. Mau ikut tur singkat untuk mengenal tombol-tombol penting?`
          : 'Senang bertemu lagi. Hati-hati di jalan, ya!'
      }</p>
      <div class="baris-tombol">${
        baru
          ? '<button class="tombol" data-aksi="sapa-tutup">Nanti saja</button><button class="tombol utama" data-aksi="sapa-tur">Mulai tur</button>'
          : '<button class="tombol utama" data-aksi="sapa-tutup">Ayo berangkat</button>'
      }</div></div>`;
    this.el.layar!.append(d);
    requestAnimationFrame(() => d.classList.add('tampil'));
  }
  private tutupSapa() {
    const d = this.el.layar!.querySelector<HTMLElement>('.dialog-sapa');
    if (!d) return;
    d.classList.remove('tampil');
    setTimeout(() => d.remove(), 220);
  }
  private mulaiTur() {
    if (this.tab !== 'beranda' || this.tumpukan.beranda.length > 1) {
      this.tumpukan.beranda.length = 1;
      this.tab = 'beranda';
      this.render(0);
    }
    new Tur(this.el.layar!, LANGKAH_TUR, (dilewati) => {
      void akun.simpan({ tutorial_selesai: true });
      this.pesan(dilewati ? 'Tur dilewati. Selamat memakai iMove!' : 'Selamat memakai iMove!');
    });
  }
  private async keluarAkun() {
    if (!confirm('Keluar dari akun iMove di ponsel ini?')) return;
    await akun.keluar();
    location.reload();
  }
  private async bagikanKode() {
    const p = akun.profil;
    if (!p) return;
    const teks = `Hubungkan akun iMove saya: username @${p.username}, kode keluarga ${p.kode_keluarga}`;
    try {
      if (navigator.share) await navigator.share({ text: teks });
      else {
        await navigator.clipboard.writeText(teks);
        this.pesan('Kode keluarga disalin');
      }
    } catch {
      // dibatalkan pengguna
    }
  }

  // ---------- Pembaruan ----------
  private barisPembaruan(): string {
    const p = pembaruan;
    const r = p.rilis;
    const atas = (ikon: string, judul: string, ket: string, aksi?: string) =>
      aksi
        ? `<button class="atas" data-aksi="${aksi}">${ikon}<span class="teks"><strong>${judul}</strong><small>${ket}</small></span></button>`
        : `<div class="atas">${ikon}<span class="teks"><strong>${judul}</strong><small>${ket}</small></span></div>`;
    const kotak = (n: NamaIkon, kelas = '') => `<span class="ikon-kotak ${kelas}">${ik(n)}</span>`;
    switch (p.status) {
      case 'memeriksa':
        return atas(
          `<span class="ikon-kotak putar-ikon">${ik('ulang')}</span>`,
          'Memeriksa pembaruan…',
          `Versi ${VERSI}`,
        );
      case 'terbaru':
        return atas(kotak('centang', 'hijau'), 'Aplikasi sudah versi terbaru', `Versi ${VERSI}`, 'cek-pembaruan');
      case 'tersedia':
        return `${atas(kotak('unduh', 'hijau'), `Versi ${esc(r?.versi)} tersedia`, `Kamu memakai ${VERSI}`)}
          <div class="baris-tombol"><button class="tombol" data-aksi="nanti-pembaruan">Nanti saja</button><button class="tombol utama" data-aksi="perbarui">${ik('unduh')} Perbarui</button></div>`;
      case 'membuka':
        return atas(
          kotak('unduh', 'hijau'),
          `Membuka pembaruan ${esc(r?.versi)}`,
          'Pasang berkas yang terunduh untuk menyelesaikan',
          'unduh-browser',
        );
      case 'mengunduh':
        return `${atas(kotak('unduh', 'hijau'), `Mengunduh pembaruan ${esc(r?.versi)}`, `<span class="ket-kemajuan">${teksKemajuan(p.persen, p.diterima, p.total)}</span>`)}
          ${bilahUnduh(p.persen)}`;
      case 'memasang':
        return `${atas(`<span class="ikon-kotak hijau putar-ikon">${ik('ulang')}</span>`, `Memasang pembaruan ${esc(r?.versi)}`, 'Ketuk Perbarui bila ponsel meminta. iMove tertutup sebentar.')}
          ${bilahUnduh(null, 'Memasang')}`;
      case 'izin':
        return `${atas(kotak('kunci', 'hijau'), 'Izinkan iMove memasang pembaruan', 'Sekali saja: nyalakan "Izinkan dari sumber ini", lalu kembali ke iMove')}
          <div class="baris-tombol"><button class="tombol" data-aksi="nanti-pembaruan">Nanti saja</button><button class="tombol utama" data-aksi="izin-pembaruan">Buka pengaturan</button></div>`;
      case 'gagal':
        if (p.gagalPasang)
          return `${atas(kotak('peringatan', 'merah-ikon'), 'Pembaruan gagal', esc(p.galat))}
          <div class="baris-tombol"><button class="tombol" data-aksi="unduh-browser">Unduh lewat browser</button><button class="tombol utama" data-aksi="perbarui">${ik('ulang')} Coba lagi</button></div>`;
        return atas(
          kotak('peringatan', 'merah-ikon'),
          'Tidak bisa memeriksa pembaruan',
          'Periksa internet, lalu ketuk untuk coba lagi',
          'cek-pembaruan',
        );
      default:
        return atas(kotak('unduh'), 'Periksa pembaruan', `Versi ${VERSI}`, 'cek-pembaruan');
    }
  }

  private kunciDialog = '';
  private tampilPembaruan() {
    const p = pembaruan;
    const r = p.rilis;
    const d = this.el.dialog!;
    const status = p.status;
    const dialogSesuai =
      status === 'tersedia' ||
      status === 'mengunduh' ||
      status === 'memasang' ||
      status === 'izin' ||
      (status === 'gagal' && p.gagalPasang);
    if (!(dialogSesuai && r)) this.dialogPembaruan = false;
    d.hidden = !this.dialogPembaruan;
    const kunci = d.hidden ? '' : `${status}${p.gagalPasang ? '!' : ''}`;
    if (!d.hidden && r && kunci === this.kunciDialog && status === 'mengunduh') {
      // Hanya kemajuan yang berubah: jangan gambar ulang kartu (animasinya akan berulang).
      aturBilah(d, p.persen);
      const ket = d.querySelector('.ket-kemajuan');
      if (ket) ket.textContent = teksKemajuan(p.persen, p.diterima, p.total);
    } else if (!d.hidden && r) d.innerHTML = `<div class="kartu-pembaruan">${this.isiDialogPembaruan()}</div>`;
    this.kunciDialog = kunci;
    const baris = this.el.isi!.querySelector('.baris-pembaruan');
    if (baris) baris.innerHTML = this.barisPembaruan();
  }

  /** Isi dialog pembaruan untuk status sekarang (menawarkan, mengunduh, memasang, minta izin, gagal). */
  private isiDialogPembaruan(): string {
    const p = pembaruan;
    const r = p.rilis!;
    const tombol = (kiri: string, kanan: string) => `<div class="baris-tombol">${kiri}${kanan}</div>`;
    const nanti = (teks = 'Nanti saja') => `<button class="tombol" data-aksi="nanti-pembaruan">${teks}</button>`;
    switch (p.status) {
      case 'mengunduh':
        return `<span class="ikon-kotak hijau">${ik('unduh')}</span>
        <h3>Mengunduh pembaruan</h3>
        <p>iMove ${esc(r.versi)} diunduh di dalam aplikasi, lalu langsung dipasang.</p>
        ${bilahUnduh(p.persen)}
        <p class="ket-kemajuan">${teksKemajuan(p.persen, p.diterima, p.total)}</p>
        ${tombol(nanti('Lanjutkan di latar'), '')}`;
      case 'memasang':
        return `<span class="ikon-kotak hijau putar-ikon">${ik('ulang')}</span>
        <h3>Memasang pembaruan</h3>
        <p>Bila ponsel meminta, ketuk <strong>Perbarui</strong>. iMove akan tertutup sebentar saat versi
        ${esc(r.versi)} dipasang; buka lagi setelahnya.</p>
        ${bilahUnduh(null, 'Memasang')}`;
      case 'izin':
        return `<span class="ikon-kotak hijau">${ik('kunci')}</span>
        <h3>Izinkan iMove memasang pembaruan</h3>
        <p>Cukup sekali. Di Pengaturan, nyalakan <strong>Izinkan dari sumber ini</strong>, lalu kembali ke iMove.
        Pembaruan ${esc(r.versi)} dilanjutkan sendiri.</p>
        ${tombol(nanti(), '<button class="tombol utama" data-aksi="izin-pembaruan">Buka pengaturan</button>')}`;
      case 'gagal':
        return `<span class="ikon-kotak merah-ikon">${ik('peringatan')}</span>
        <h3>Pembaruan gagal</h3>
        <p>${esc(p.galat)}</p>
        ${tombol(nanti(), `<button class="tombol utama" data-aksi="perbarui">${ik('ulang')} Coba lagi</button>`)}
        <button class="tombol penuh tombol-browser" data-aksi="unduh-browser">Unduh lewat browser</button>`;
      default:
        return `<span class="ikon-kotak hijau">${ik('unduh')}</span>
        <h3>Pembaruan tersedia</h3>
        <p>iMove ${esc(r.versi)} sudah bisa dipasang. Kamu memakai versi ${VERSI}.</p>
        ${r.catatan.length ? `<ul>${r.catatan.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
        ${tombol(nanti(), '<button class="tombol utama" data-aksi="perbarui">Perbarui</button>')}`;
    }
  }
}

/** Bilah kemajuan unduhan; `null` = berjalan tanpa persen (ukuran belum diketahui, atau saat memasang). */
function bilahUnduh(persen: number | null, label = 'Kemajuan unduhan'): string {
  return persen === null
    ? `<div class="bilah-unduh jalan" role="progressbar" aria-label="${label}"><i></i></div>`
    : `<div class="bilah-unduh" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${persen}"><i style="width:${persen}%"></i></div>`;
}

/** Perbarui bilah yang sudah ada tanpa menggambar ulang kartunya. */
function aturBilah(akar: Element, persen: number | null) {
  const b = akar.querySelector('.bilah-unduh');
  if (!b) return;
  b.classList.toggle('jalan', persen === null);
  if (persen === null) b.removeAttribute('aria-valuenow');
  else b.setAttribute('aria-valuenow', String(persen));
  b.querySelector('i')?.setAttribute('style', persen === null ? '' : `width:${persen}%`);
}
