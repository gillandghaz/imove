// SPDX-License-Identifier: GPL-3.0-or-later
// Formulir profil akun. Dua bentuk:
//   - 'langkah': setelah mendaftar, tiga langkah (peran, data diri, sekolah). Setiap langkah langsung disimpan ke
//     server, jadi bila aplikasi ditutup di tengah jalan, pengguna kembali ke langkah yang belum selesai.
//   - 'ubah': semua isian dalam satu halaman (dari Lainnya › Profil), termasuk mengganti sekolah.

import { esc, ik } from '../ikon';
import { cariSekolahJabar, type SekolahRingkas } from '../peta/sekolah-jabar';
import { akun } from './akun';
import type { Profil } from './klien';

type Langkah = 'peran' | 'diri' | 'sekolah';
const URUTAN: Langkah[] = ['peran', 'diri', 'sekolah'];

/** Nomor HP: hanya angka dan + di depan; 08xx tetap seperti yang diketik. */
export const rapikanTelepon = (t: string) => t.replace(/[\s().-]/g, '');
export const teleponBenar = (t: string) => /^\+?[0-9]{9,15}$/.test(rapikanTelepon(t));
export const usernameBenar = (u: string) => /^[a-z0-9_.]{3,20}$/.test(u);

/** Langkah pertama yang belum lengkap (untuk melanjutkan formulir yang terputus). */
export function langkahAwal(p: Profil): Langkah {
  if (!p.nama || !p.panggilan || !p.username || !p.telepon) return p.username ? 'diri' : 'peran';
  return 'sekolah';
}

export class FormProfil {
  private langkah: Langkah;
  private sekolah: SekolahRingkas | null;
  private hasilCari: SekolahRingkas[] = [];
  private timerCari = 0;
  private timerUser = 0;
  private statusUser: 'kosong' | 'cek' | 'ada' | 'dipakai' | 'salah' = 'kosong';
  private menyimpan = false;
  /** Salinan profil yang sedang diedit (belum tentu tersimpan). */
  private draf: Profil;

  constructor(
    private readonly wadah: HTMLElement,
    private readonly bentuk: 'langkah' | 'ubah',
    private readonly selesai: () => void,
    private readonly pesan: (t: string) => void,
  ) {
    const p = akun.profil!;
    this.draf = { ...p };
    this.langkah = bentuk === 'langkah' ? langkahAwal(p) : 'peran';
    this.sekolah =
      p.sekolah_id && p.sekolah_lat !== null && p.sekolah_lon !== null
        ? {
            id: p.sekolah_id,
            nama: p.sekolah_nama ?? '',
            jenjang: '',
            posisi: [p.sekolah_lat, p.sekolah_lon],
            wilayah: '',
          }
        : null;
    if (p.username) this.statusUser = 'ada';
    wadah.addEventListener('click', (e) => this.klik(e));
    wadah.addEventListener('input', (e) => this.ketik(e));
    wadah.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.kirim();
    });
    this.gambar();
  }

  private get p(): Profil {
    return this.draf;
  }

  // ---------- Gambar ----------
  private gambar() {
    const p = this.p;
    if (this.bentuk === 'ubah') {
      this.wadah.innerHTML = `<form class="form-akun" novalidate>
        ${this.bagianPeran(p)}${this.bagianDiri(p)}${this.bagianSekolah(p)}
        <button class="tombol utama lebar" type="submit" ${this.menyimpan ? 'disabled' : ''}>${ik('centang')} Simpan profil</button>
      </form>`;
      return;
    }
    const i = URUTAN.indexOf(this.langkah);
    const judul = {
      peran: ['Kamu siapa?', 'Pilih peranmu supaya iMove bisa menyesuaikan isinya.'],
      diri: ['Kenalan dulu', 'Nama dan nomor HP dipakai oleh sekolah dan keluargamu.'],
      sekolah: [
        p.peran === 'siswa' ? 'Sekolahmu di mana?' : 'Sekolah anak (boleh dilewati)',
        p.peran === 'siswa'
          ? 'Sekolah ini akan disorot di peta dan jadi tujuan cepat. Bisa diganti nanti di Lainnya › Profil.'
          : 'Bila diisi, sekolah ini disorot di peta. Bisa diganti nanti.',
      ],
    }[this.langkah];
    const isi = { peran: this.bagianPeran(p), diri: this.bagianDiri(p), sekolah: this.bagianSekolah(p) }[this.langkah];
    this.wadah.innerHTML = `<form class="form-akun langkah-akun" novalidate>
      <div class="kemajuan-akun" aria-label="Langkah ${i + 1} dari 3">${URUTAN.map((_, j) => `<i class="${j <= i ? 'aktif' : ''}"></i>`).join('')}</div>
      <p class="langkah-ke">Langkah ${i + 1} dari 3</p>
      <h1>${judul[0]}</h1>
      <p class="ket-akun">${judul[1]}</p>
      ${isi}
      <div class="baris-tombol-akun">
        ${i > 0 ? `<button class="tombol" type="button" data-form-aksi="mundur">${ik('mundur')} Kembali</button>` : '<span></span>'}
        <button class="tombol utama" type="submit" ${this.menyimpan ? 'disabled' : ''}>${i === 2 ? `${ik('centang')} Selesai` : `Lanjut ${ik('lanjut')}`}</button>
      </div>
    </form>`;
    this.wadah.querySelector<HTMLInputElement>('input:not([type=hidden])')?.focus({ preventScroll: true });
  }

  private bagianPeran(p: Profil): string {
    if (p.peran === 'guru' || p.peran === 'admin')
      return `<div class="kotak-akun"><strong>Peran</strong><p>${p.peran === 'guru' ? 'Guru' : 'Admin'} (diatur oleh admin)</p></div>`;
    const kartu = (v: 'siswa' | 'orangtua', judul: string, ket: string, ikon: 'sekolah' | 'keluarga') =>
      `<label class="kartu-peran ${p.peran === v ? 'dipilih' : ''}">
        <input type="radio" name="peran" value="${v}" ${p.peran === v ? 'checked' : ''} />
        <span class="ikon-kotak ${v === 'siswa' ? 'hijau' : 'biru'}">${ik(ikon)}</span>
        <span><strong>${judul}</strong><small>${ket}</small></span>
      </label>`;
    return `<fieldset class="pilih-peran"><legend>${this.bentuk === 'ubah' ? 'Peran' : ''}</legend>
      ${kartu('siswa', 'Siswa', 'Berangkat dan pulang sekolah dengan iMove', 'sekolah')}
      ${kartu('orangtua', 'Orang tua', 'Memantau anak lewat web iMove', 'keluarga')}
    </fieldset>`;
  }

  private bagianDiri(p: Profil): string {
    const stat = {
      kosong: '',
      cek: 'Memeriksa…',
      ada: '✓ Bisa dipakai',
      dipakai: 'Sudah dipakai orang lain',
      salah: '3–20 huruf kecil, angka, titik, atau garis bawah',
    }[this.statusUser];
    return `<div class="kelompok-akun">
      ${this.bentuk === 'ubah' ? '<h3>Data diri</h3>' : ''}
      <label class="isian-akun"><span>Nama lengkap</span>
        <input name="nama" autocomplete="name" maxlength="80" value="${esc(p.nama ?? '')}" placeholder="Contoh: Rani Maharani" /></label>
      <label class="isian-akun"><span>Nama panggilan</span>
        <input name="panggilan" maxlength="30" value="${esc(p.panggilan ?? '')}" placeholder="Contoh: Rani" /></label>
      <label class="isian-akun"><span>Username</span>
        <span class="awalan-at"><b>@</b><input name="username" autocapitalize="none" autocomplete="username" maxlength="20" value="${esc(p.username ?? '')}" placeholder="rani.m" /></span>
        <small class="status-user ${this.statusUser}" data-status-user>${stat}</small></label>
      <label class="isian-akun"><span>Nomor HP (WhatsApp)</span>
        <input name="telepon" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" value="${esc(p.telepon ?? '')}" placeholder="08xxxxxxxxxx" /></label>
    </div>`;
  }

  private bagianSekolah(p: Profil): string {
    const s = this.sekolah;
    const pilih = s
      ? `<div class="sekolah-dipilih">${ik('sekolah')}<span><strong>${esc(s.nama)}</strong><small>${esc([s.jenjang, s.wilayah].filter(Boolean).join(' · ') || 'Sekolah terpilih')}</small></span>
          <button class="tombol kecil" type="button" data-form-aksi="ganti-sekolah">Ganti</button></div>`
      : `<label class="isian-akun cari-sekolah"><span>Cari sekolah</span>
          <span class="awalan-at">${ik('cari')}<input name="cari-sekolah" autocomplete="off" placeholder="Nama sekolah, contoh: SMPN 1 Caringin" /></span></label>
        <ul class="hasil-sekolah" data-hasil-sekolah>${this.daftarHasil()}</ul>`;
    const siswa = p.peran === 'siswa';
    return `<div class="kelompok-akun">
      ${this.bentuk === 'ubah' ? `<h3>${siswa ? 'Sekolah' : 'Sekolah anak'}</h3>` : ''}
      ${pilih}
      ${
        siswa
          ? `<label class="isian-akun"><span>Kelas (boleh dikosongkan)</span>
              <input name="kelas" maxlength="20" value="${esc(p.kelas ?? '')}" placeholder="Contoh: 7A" /></label>
            <fieldset class="pilih-moda"><legend>Biasanya berangkat dengan</legend>
              <label><input type="radio" name="moda" value="pejalan" ${p.moda !== 'sepeda' ? 'checked' : ''} /><span>${ik('pejalan')} Jalan kaki</span></label>
              <label><input type="radio" name="moda" value="sepeda" ${p.moda === 'sepeda' ? 'checked' : ''} /><span>${ik('sepeda')} Sepeda</span></label>
            </fieldset>`
          : ''
      }
    </div>`;
  }

  private daftarHasil(): string {
    return this.hasilCari
      .map(
        (s, i) =>
          `<li><button type="button" data-form-aksi="pilih-sekolah" data-i="${i}">${ik('sekolah')}<span><strong>${esc(s.nama)}</strong><small>${esc([s.jenjang, s.wilayah].filter(Boolean).join(' · '))}</small></span></button></li>`,
      )
      .join('');
  }

  // ---------- Peristiwa ----------
  private klik(e: Event) {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-form-aksi]');
    if (!t) return;
    switch (t.dataset['formAksi']) {
      case 'mundur': {
        this.langkah = URUTAN[Math.max(0, URUTAN.indexOf(this.langkah) - 1)]!;
        return this.gambar();
      }
      case 'ganti-sekolah':
        this.sekolah = null;
        this.hasilCari = [];
        this.simpanKetikan();
        this.gambar();
        this.wadah.querySelector<HTMLInputElement>('[name="cari-sekolah"]')?.focus();
        return;
      case 'pilih-sekolah':
        this.sekolah = this.hasilCari[Number(t.dataset['i'])] ?? null;
        this.simpanKetikan();
        return this.gambar();
    }
  }

  /** Isian yang belum disimpan ikut dipertahankan saat formulir digambar ulang. */
  private ketikan: Record<string, string> = {};
  private simpanKetikan() {
    this.wadah.querySelectorAll<HTMLInputElement>('input[name]').forEach((i) => {
      if (i.type === 'radio') {
        if (i.checked) this.ketikan[i.name] = i.value;
      } else this.ketikan[i.name] = i.value;
    });
    const p = this.draf;
    this.draf = {
      ...p,
      ...(this.ketikan['nama'] !== undefined ? { nama: this.ketikan['nama'] } : {}),
      ...(this.ketikan['panggilan'] !== undefined ? { panggilan: this.ketikan['panggilan'] } : {}),
      ...(this.ketikan['username'] !== undefined ? { username: this.ketikan['username'] } : {}),
      ...(this.ketikan['telepon'] !== undefined ? { telepon: this.ketikan['telepon'] } : {}),
      ...(this.ketikan['kelas'] !== undefined ? { kelas: this.ketikan['kelas'] } : {}),
      ...(this.ketikan['peran'] ? { peran: this.ketikan['peran'] as Profil['peran'] } : {}),
      ...(this.ketikan['moda'] ? { moda: this.ketikan['moda'] as Profil['moda'] } : {}),
    };
  }

  private ketik(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.name === 'peran') {
      this.wadah.querySelectorAll('.kartu-peran').forEach((k) => k.classList.toggle('dipilih', k.contains(el)));
      if (this.bentuk === 'ubah') {
        this.simpanKetikan();
        this.gambar();
      }
    }
    if (el.name === 'cari-sekolah') {
      clearTimeout(this.timerCari);
      const q = el.value;
      this.timerCari = window.setTimeout(async () => {
        this.hasilCari = q.trim().length >= 2 ? await cariSekolahJabar(q, 25) : [];
        const ul = this.wadah.querySelector('[data-hasil-sekolah]');
        if (ul)
          ul.innerHTML =
            this.hasilCari.length || q.trim().length < 2
              ? this.daftarHasil()
              : '<li class="kosong">Sekolah tidak ditemukan. Coba nama lain.</li>';
      }, 180);
    }
    if (el.name === 'username') {
      el.value = el.value.toLowerCase().replace(/\s/g, '');
      clearTimeout(this.timerUser);
      const u = el.value;
      if (!usernameBenar(u)) return this.aturStatusUser(u ? 'salah' : 'kosong');
      this.aturStatusUser('cek');
      this.timerUser = window.setTimeout(async () => {
        const ok = await akun.usernameTersedia(u);
        if (this.wadah.querySelector<HTMLInputElement>('[name="username"]')?.value !== u) return;
        this.aturStatusUser(ok === null ? 'kosong' : ok ? 'ada' : 'dipakai');
      }, 400);
    }
  }

  private aturStatusUser(s: FormProfil['statusUser']) {
    this.statusUser = s;
    const el = this.wadah.querySelector<HTMLElement>('[data-status-user]');
    if (!el) return;
    el.className = `status-user ${s}`;
    el.textContent = {
      kosong: '',
      cek: 'Memeriksa…',
      ada: '✓ Bisa dipakai',
      dipakai: 'Sudah dipakai orang lain',
      salah: '3–20 huruf kecil, angka, titik, atau garis bawah',
    }[s];
  }

  // ---------- Simpan ----------
  private nilai(nama: string): string | null {
    const el = this.wadah.querySelector<HTMLInputElement>(
      `[name="${nama}"]${nama === 'peran' || nama === 'moda' ? ':checked' : ''}`,
    );
    return el ? el.value.trim() : null;
  }

  /** Periksa dan kumpulkan isian langkah ini. Hasil: perubahan, atau pesan galat. */
  private kumpulkan(bagian: Langkah[]): Partial<Profil> | string {
    const ubah: Partial<Profil> = {};
    if (bagian.includes('peran')) {
      const peran = this.nilai('peran');
      if (peran === 'siswa' || peran === 'orangtua') ubah.peran = peran;
      else if (this.p.peran !== 'guru' && this.p.peran !== 'admin') return 'Pilih Siswa atau Orang tua';
    }
    if (bagian.includes('diri')) {
      const nama = this.nilai('nama') ?? '';
      const panggilan = this.nilai('panggilan') ?? '';
      const username = (this.nilai('username') ?? '').toLowerCase();
      const telepon = rapikanTelepon(this.nilai('telepon') ?? '');
      if (nama.length < 2) return 'Isi nama lengkap';
      if (!panggilan) return 'Isi nama panggilan';
      if (!usernameBenar(username)) return 'Username 3–20 huruf kecil, angka, titik, atau garis bawah';
      if (this.statusUser === 'dipakai') return 'Username itu sudah dipakai, coba yang lain';
      if (!teleponBenar(telepon)) return 'Nomor HP belum benar (9–15 angka, contoh 081234567890)';
      Object.assign(ubah, { nama, panggilan, username, telepon });
    }
    if (bagian.includes('sekolah')) {
      const peran = ubah.peran ?? this.p.peran;
      if (peran === 'siswa' && !this.sekolah) return 'Pilih sekolahmu dari daftar';
      const s = this.sekolah;
      Object.assign(ubah, {
        sekolah_id: s?.id ?? null,
        sekolah_nama: s?.nama ?? null,
        sekolah_lat: s?.posisi[0] ?? null,
        sekolah_lon: s?.posisi[1] ?? null,
      });
      const kelas = this.nilai('kelas');
      if (kelas !== null) ubah.kelas = kelas || null;
      const moda = this.nilai('moda');
      if (moda === 'pejalan' || moda === 'sepeda') ubah.moda = moda;
    }
    return ubah;
  }

  private async kirim() {
    if (this.menyimpan) return;
    const bagian = this.bentuk === 'ubah' ? URUTAN : [this.langkah];
    const ubah = this.kumpulkan(bagian);
    if (typeof ubah === 'string') return this.pesan(ubah);
    const terakhir = this.bentuk === 'ubah' || this.langkah === 'sekolah';
    if (terakhir) ubah.selesai = true;
    this.simpanKetikan();
    this.menyimpan = true;
    this.wadah.querySelector<HTMLButtonElement>('button[type=submit]')?.setAttribute('disabled', '');
    const galat = await akun.simpan(ubah);
    this.menyimpan = false;
    if (galat) {
      this.wadah.querySelector<HTMLButtonElement>('button[type=submit]')?.removeAttribute('disabled');
      if (/username/i.test(galat)) {
        if (this.bentuk === 'langkah') this.langkah = 'diri';
        this.statusUser = 'dipakai';
        this.gambar();
      }
      return this.pesan(galat);
    }
    this.ketikan = {};
    this.draf = { ...akun.profil! };
    if (terakhir) return this.selesai();
    this.langkah = URUTAN[URUTAN.indexOf(this.langkah) + 1]!;
    this.gambar();
  }
}
