// SPDX-License-Identifier: GPL-3.0-or-later
// Akun yang sedang masuk dan profilnya. Profil terakhir disimpan di perangkat supaya aplikasi tetap bisa dibuka
// tanpa internet; setiap kali online, profil diambil lagi dari server.

import { simpanan } from '../simpan';
import { supabase, type Profil } from './klien';

const KUNCI = 'imove-akun:profil';

/** Pesan galat Supabase/Postgres yang bisa dimengerti pengguna. */
export function pesanGalat(e: unknown): string {
  const g = e as { code?: string; message?: string; status?: number } | null;
  const m = g?.message ?? String(e ?? '');
  if (g?.code === '23505' || /duplicate key.*username/i.test(m)) return 'Username itu sudah dipakai, coba yang lain';
  if (/PENDAFTARAN_DITUTUP|Database error saving new user|Signups not allowed/i.test(m))
    return 'Pendaftaran akun sedang ditutup oleh admin';
  if (/Invalid login credentials/i.test(m)) return 'Email atau kata sandi salah';
  if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Buka tautan di email kamu dulu.';
  if (/User already registered/i.test(m)) return 'Email ini sudah terdaftar. Silakan masuk.';
  if (/Password should be at least/i.test(m)) return 'Kata sandi minimal 8 karakter';
  if (/rate limit|too many/i.test(m)) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Tidak ada internet. Periksa sambungan lalu coba lagi.';
  if (g?.code === '23514') return 'Ada isian yang belum benar. Periksa lagi.';
  return m || 'Terjadi kesalahan. Coba lagi.';
}

class Akun {
  profil: Profil | null = null;
  private pendengar = new Set<(p: Profil | null) => void>();

  constructor() {
    try {
      this.profil = JSON.parse(localStorage.getItem(KUNCI) ?? 'null') as Profil | null;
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
    if (p) localStorage.setItem(KUNCI, JSON.stringify(p));
    else localStorage.removeItem(KUNCI);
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

  /** Ambil profil akun yang sedang masuk. Tanpa internet: profil tersimpan (bila akunnya sama). */
  async muat(): Promise<{ profil: Profil | null; offline: boolean }> {
    const { data } = await supabase.auth.getSession();
    const sesi = data.session;
    if (!sesi) {
      this.atur(null);
      return { profil: null, offline: false };
    }
    const { data: p, error } = await supabase.from('profil').select('*').eq('id', sesi.user.id).maybeSingle();
    if (error || !p) {
      const simpan = this.profil?.id === sesi.user.id ? this.profil : null;
      return { profil: simpan, offline: !!error };
    }
    this.atur(p as Profil);
    return { profil: p as Profil, offline: false };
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
    await supabase.auth.signOut().catch(() => undefined);
    this.atur(null);
  }
}

export const akun = new Akun();
