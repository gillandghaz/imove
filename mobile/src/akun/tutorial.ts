// SPDX-License-Identifier: GPL-3.0-or-later
// Tur singkat untuk akun baru: layar meredup, satu bagian disorot dengan panah dan pesan. Selama tur, hanya bagian
// yang disorot yang bisa diketuk; langkah bertanda `ketuk` baru lanjut setelah pengguna mengetuknya (sehingga
// aplikasi benar-benar berpindah halaman), langkah lain memakai tombol Lanjut. Bisa dilewati kapan saja.

import { esc, ik } from '../ikon';

export interface LangkahTur {
  /** Pemilih CSS bagian yang disorot. */
  pilih: string;
  judul: string;
  teks: string;
  /** Pengguna harus mengetuk bagian itu untuk lanjut. */
  ketuk?: boolean;
}

export const LANGKAH_TUR: LangkahTur[] = [
  {
    pilih: '.menu-item[data-tab="beranda"]',
    judul: 'Beranda',
    teks: 'Pengingat keselamatan hari ini, video terbaru, dan menu belajar ada di sini.',
  },
  {
    pilih: '.tombol-avatar',
    judul: 'Profilmu',
    teks: 'Ketuk fotomu kapan saja untuk mengubah nama, username, sekolah, dan foto.',
  },
  {
    pilih: '.menu-item[data-tab="peta"]',
    judul: 'Peta',
    teks: 'Ketuk Peta untuk membuka peta Jawa Barat.',
    ketuk: true,
  },
  {
    pilih: '[data-aksi="buka-cari"]',
    judul: 'Cari tujuan',
    teks: 'Cari sekolah, minimarket, jalan, atau desa di seluruh Jawa Barat, lalu pilih Rute atau Mulai.',
  },
  {
    pilih: '[data-aksi="buka-lapisan"]',
    judul: 'Jenis peta',
    teks: 'Ganti peta Jalan atau Satelit, dan simpan area satelit untuk dipakai tanpa internet.',
  },
  {
    pilih: '[data-aksi="lokasi"]',
    judul: 'Lokasimu',
    teks: 'Kembali ke posisimu. Selama peta dipakai, lokasimu dikirim ke keluarga dan sekolah paling sering sekali per jam.',
  },
  {
    pilih: '.menu-darurat',
    judul: 'Darurat',
    teks: 'Dalam keadaan darurat, ketuk tombol merah ini. Coba ketuk sekarang.',
    ketuk: true,
  },
  {
    pilih: '.lembar-darurat header button',
    judul: 'Nomor darurat',
    teks: 'Nomor 112, polisi, ambulans, dan kontak keluarga ada di sini. Ketuk X untuk menutup.',
    ketuk: true,
  },
  {
    pilih: '.menu-item[data-tab="edukasi"]',
    judul: 'Edukasi',
    teks: 'Video belajar lalu lintas per topik.',
    ketuk: true,
  },
  {
    pilih: '.menu-item[data-tab="lainnya"]',
    judul: 'Lainnya',
    teks: 'Panduan, Kamus Rambu, Kuis, Doa, kontak keluarga, dan pengaturan.',
    ketuk: true,
  },
  {
    pilih: '.isi .baris-profil',
    judul: 'Profil dan sekolah',
    teks: 'Ganti sekolahmu di sini. Siswa juga menemukan kode keluarga untuk dihubungkan dengan orang tua.',
  },
  {
    pilih: '.menu-item[data-tab="beranda"]',
    judul: 'Selesai!',
    teks: 'Ketuk Beranda untuk mulai memakai iMove.',
    ketuk: true,
  },
];

export class Tur {
  private el: HTMLElement;
  private i = 0;
  private target: HTMLElement | null = null;
  private pantau = 0;

  constructor(
    private readonly akar: HTMLElement,
    private readonly langkah: LangkahTur[],
    private readonly selesai: (dilewati: boolean) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'tur';
    this.el.innerHTML = `<div class="tur-blok"></div><div class="tur-sorot"></div>
      <div class="tur-balon" role="dialog" aria-live="polite"></div>`;
    akar.append(this.el);
    this.el.querySelector('.tur-blok')!.addEventListener('click', (e) => this.ketukBlok(e as MouseEvent));
    this.el.querySelector('.tur-balon')!.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tur]');
      if (t?.dataset['tur'] === 'lanjut') this.lanjut();
      if (t?.dataset['tur'] === 'lewati') this.akhiri(true);
    });
    addEventListener('resize', this.atur);
    void this.tampil();
  }

  private atur = () => this.posisikan();

  /** Tunggu bagian yang disorot muncul (misalnya peta yang baru dibuka), paling lama 4 detik. */
  private async cari(pilih: string): Promise<HTMLElement | null> {
    for (let t = 0; t < 40; t++) {
      const el = this.akar.querySelector<HTMLElement>(pilih);
      if (el && el.offsetParent !== null && el.getBoundingClientRect().width > 0) return el;
      await new Promise((ok) => setTimeout(ok, 100));
    }
    return null;
  }

  private async tampil(): Promise<void> {
    const l = this.langkah[this.i];
    if (!l) return this.akhiri(false);
    this.el.classList.add('pindah');
    this.target = await this.cari(l.pilih);
    if (!this.target) {
      // Bagian tidak ada di layar ini: lewati langkahnya.
      this.i++;
      return this.tampil();
    }
    const terakhir = this.i === this.langkah.length - 1;
    this.el.querySelector('.tur-balon')!.innerHTML = `<i class="tur-panah"></i>
      <div class="tur-kepala"><span>${this.i + 1} dari ${this.langkah.length}</span>
        ${terakhir ? '' : '<button class="tur-lewati" data-tur="lewati">Lewati tur</button>'}</div>
      <h3>${esc(l.judul)}</h3><p>${esc(l.teks)}</p>
      ${l.ketuk ? `<p class="tur-ajak">${ik('navigasi', 16)} Ketuk bagian yang disorot</p>` : `<button class="tombol utama tur-lanjut" data-tur="lanjut">${terakhir ? 'Selesai' : 'Lanjut'}</button>`}`;
    this.posisikan();
    this.el.classList.remove('pindah');
    clearInterval(this.pantau);
    // Bagian bisa bergeser (animasi, lembar yang naik): ikuti posisinya.
    this.pantau = window.setInterval(() => this.posisikan(), 250);
  }

  private posisikan() {
    const t = this.target;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const j = 6;
    const sorot = this.el.querySelector<HTMLElement>('.tur-sorot')!;
    Object.assign(sorot.style, {
      left: `${r.left - j}px`,
      top: `${r.top - j}px`,
      width: `${r.width + j * 2}px`,
      height: `${r.height + j * 2}px`,
      borderRadius: getComputedStyle(t).borderRadius === '50%' || r.width === r.height ? '50%' : '16px',
    });
    const balon = this.el.querySelector<HTMLElement>('.tur-balon')!;
    const lebar = Math.min(320, innerWidth - 24);
    const tengahX = r.left + r.width / 2;
    const kiri = Math.max(12, Math.min(innerWidth - lebar - 12, tengahX - lebar / 2));
    const diAtas = r.top + r.height / 2 > innerHeight / 2;
    balon.style.width = `${lebar}px`;
    balon.style.left = `${kiri}px`;
    balon.classList.toggle('di-atas', diAtas);
    if (diAtas) {
      balon.style.top = '';
      balon.style.bottom = `${innerHeight - r.top + j + 14}px`;
    } else {
      balon.style.bottom = '';
      balon.style.top = `${r.bottom + j + 14}px`;
    }
    balon.querySelector<HTMLElement>('.tur-panah')?.style.setProperty('left', `${tengahX - kiri - 9}px`);
  }

  private ketukBlok(e: MouseEvent) {
    const l = this.langkah[this.i];
    const t = this.target;
    if (!l?.ketuk || !t) return;
    const r = t.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
    t.click();
    setTimeout(() => this.lanjut(), 380);
  }

  private lanjut() {
    this.i++;
    void this.tampil();
  }

  private akhiri(dilewati: boolean) {
    clearInterval(this.pantau);
    removeEventListener('resize', this.atur);
    this.el.classList.add('hilang');
    setTimeout(() => this.el.remove(), 250);
    this.selesai(dilewati);
  }
}
