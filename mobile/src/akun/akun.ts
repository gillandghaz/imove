// SPDX-License-Identifier: GPL-3.0-or-later
// Akun yang sedang masuk dan profilnya. Login memakai Firebase Authentication; profil ada di Supabase.
// Setelah masuk Firebase, server akun iMove menyiapkan akun (klaim token untuk Supabase, atau menolak bila
// pendaftaran ditutup), lalu RPC siapkan_profil membuat/mengembalikan profil. Profil terakhir disimpan di perangkat
// supaya aplikasi tetap bisa dibuka tanpa internet; setiap kali online, profil diambil lagi dari server.

import { Capacitor } from '@capacitor/core';
import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { simpanan } from '../simpan';
import { KODE_DITUTUP, KODE_SERVER_AKUN, PESAN_DITUTUP, galatJaringan, pesanGalat } from './galat';
import { auth, KUNCI_PROFIL, penggunaFirebase, punyaKlaim, supabase, type Profil } from './klien';
import { ALAMAT_SIAPKAN_AKUN } from './konfigurasi';

export { pesanGalat } from './galat';

/** Hasil memuat akun saat gerbang dibuka atau setelah masuk. */
export type HasilMuat =
  /** Tidak (lagi) masuk. `galat` berisi alasan bila akun baru saja dikeluarkan (misalnya pendaftaran ditutup). */
  | { jenis: 'keluar'; galat: string | null; ditutup: boolean }
  /** Profil siap. `offline` bila memakai profil tersimpan karena server tidak terjangkau. */
  | { jenis: 'profil'; profil: Profil; offline: boolean }
  /** Masih masuk, tetapi profil belum bisa diambil dan belum ada simpanan di perangkat. */
  | { jenis: 'gagal'; galat: string; offline: boolean };

const galatKode = (code: string) => Object.assign(new Error(code), { code });

class Akun {
  profil: Profil | null = null;
  private pendengar = new Set<(p: Profil | null) => void>();

  constructor() {
    try {
      this.profil = JSON.parse(localStorage.getItem(KUNCI_PROFIL) ?? 'null') as Profil | null;
    } catch {
      this.profil = null;
    }
  }

  /** Uji otomatis dan mode pengembangan bisa melewati akun (tidak berlaku di aplikasi rilis). */
  get lewati(): boolean {
    const boleh = import.meta.env.DEV || import.meta.env['VITE_UJI'] === '1';
    return boleh && localStorage.getItem('imove-uji:lewati-akun') === '1';
  }

  dengar(f: (p: Profil | null) => void): () => void {
    this.pendengar.add(f);
    return () => this.pendengar.delete(f);
  }

  private atur(p: Profil | null) {
    this.profil = p;
    if (p) localStorage.setItem(KUNCI_PROFIL, JSON.stringify(p));
    else localStorage.removeItem(KUNCI_PROFIL);
    if (p) {
      // Aplikasi memakai nama panggilan dan sekolah dari profil akun.
      simpanan.ubah({
        nama: p.panggilan ?? '',
        sekolahKu: p.sekolah_id,
        sekolahPilihan:
          p.sekolah_id && p.sekolah_lat !== null && p.sekolah_lon !== null
            ? {
                id: p.sekolah_id,
                nama: p.sekolah_nama ?? 'Sekolahku',
                jenjang: '',
                posisi: [p.sekolah_lat, p.sekolah_lon],
                wilayah: '',
              }
            : null,
      });
    }
    for (const f of this.pendengar) f(p);
  }

  // ---------- Masuk ----------
  async masuk(email: string, sandi: string): Promise<void> {
    await signInWithEmailAndPassword(auth, email, sandi);
  }

  async daftar(email: string, sandi: string): Promise<void> {
    await createUserWithEmailAndPassword(auth, email, sandi);
  }

  async lupaSandi(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email);
  }

  /** Google: di aplikasi lewat layar Google bawaan ponsel (plugin), di browser lewat jendela pop-up. */
  async masukGoogle(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      const hasil = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
      const idToken = hasil.credential?.idToken;
      if (!idToken) throw galatKode('auth/user-cancelled');
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      return;
    }
    const penyedia = new GoogleAuthProvider();
    penyedia.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, penyedia, browserPopupRedirectResolver);
  }

  /**
   * Minta server akun menyiapkan akun Firebase ini. 200: klaim sudah ditambahkan, token diperbarui.
   * 403 ditutup: akun baru sudah dihapus server, jadi keluar. Galat jaringan diteruskan apa adanya.
   */
  private async siapkanServer(u: User): Promise<void> {
    const r = await fetch(ALAMAT_SIAPKAN_AKUN, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await u.getIdToken()}` },
    });
    const isi = (await r.json().catch(() => null)) as { status?: string } | null;
    if (r.status === 403 && isi?.status === 'ditutup') {
      await this.keluar();
      throw galatKode(KODE_DITUTUP);
    }
    if (!r.ok || isi?.status !== 'siap') throw galatKode(KODE_SERVER_AKUN);
    await u.getIdToken(true);
  }

  /**
   * Siapkan akun yang sedang masuk dan ambil profilnya. `baruMasuk`: selalu tanya server akun (setelah masuk);
   * selain itu hanya bila token belum membawa klaim. Tanpa internet: profil tersimpan (bila akunnya sama).
   */
  async muat(opsi: { baruMasuk?: boolean } = {}): Promise<HasilMuat> {
    const u = await penggunaFirebase();
    if (!u) {
      this.atur(null);
      return { jenis: 'keluar', galat: null, ditutup: false };
    }
    const simpan = this.profil?.id === u.uid ? this.profil : null;
    try {
      if (opsi.baruMasuk || !(await punyaKlaim(u))) await this.siapkanServer(u);
      const { data, error } = await supabase.rpc('siapkan_profil', { nama_awal: u.displayName ?? null });
      if (error) throw error;
      const p = data as Profil | null;
      if (!p?.id) throw galatKode(KODE_SERVER_AKUN);
      this.atur(p);
      return { jenis: 'profil', profil: p, offline: false };
    } catch (e) {
      const galat = pesanGalat(e);
      const kode = (e as { code?: unknown } | null)?.code;
      const ditutup = galat === PESAN_DITUTUP;
      // Akun ditolak (pendaftaran ditutup) atau sesi Firebase tidak berlaku lagi (akun dihapus/dinonaktifkan).
      if (ditutup || (typeof kode === 'string' && kode.startsWith('auth/') && !galatJaringan(e))) {
        await this.keluar();
        return { jenis: 'keluar', galat, ditutup };
      }
      const offline = galatJaringan(e);
      if (simpan) return { jenis: 'profil', profil: simpan, offline: true };
      return { jenis: 'gagal', galat, offline };
    }
  }

  /** Simpan perubahan profil. Hasil: pesan galat, atau null bila berhasil. */
  async simpan(ubah: Partial<Profil>): Promise<string | null> {
    if (!this.profil) return 'Belum masuk';
    const { data, error } = await supabase.from('profil').update(ubah).eq('id', this.profil.id).select('*').single();
    if (error) return pesanGalat(error);
    this.atur(data as Profil);
    return null;
  }

  async usernameTersedia(u: string): Promise<boolean | null> {
    const { data, error } = await supabase.rpc('username_tersedia', { u });
    return error ? null : (data as boolean);
  }

  async kodeBaru(): Promise<string | null> {
    const { data, error } = await supabase.rpc('kode_keluarga_baru');
    if (error || !this.profil) return null;
    this.atur({ ...this.profil, kode_keluarga: data as string });
    return data as string;
  }

  async keluar() {
    await signOut(auth).catch(() => undefined);
    if (Capacitor.isNativePlatform()) {
      await import('@capacitor-firebase/authentication')
        .then(({ FirebaseAuthentication }) => FirebaseAuthentication.signOut())
        .catch(() => undefined);
    }
    this.atur(null);
  }
}

export const akun = new Akun();
