// SPDX-License-Identifier: GPL-3.0-or-later
// Satu klien Supabase untuk seluruh aplikasi. Sesi disimpan di perangkat supaya tetap masuk saat aplikasi dibuka
// lagi, juga tanpa internet.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KUNCI_PUBLIK, SUPABASE_URL } from './konfigurasi';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KUNCI_PUBLIK, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

/** Bentuk baris tabel profil (lihat supabase/migrations). */
export interface Profil {
  id: string;
  email: string | null;
  nama: string | null;
  panggilan: string | null;
  username: string | null;
  telepon: string | null;
  peran: 'siswa' | 'orangtua' | 'guru' | 'admin';
  sekolah_id: string | null;
  sekolah_nama: string | null;
  sekolah_lat: number | null;
  sekolah_lon: number | null;
  kelas: string | null;
  moda: 'pejalan' | 'sepeda';
  kode_keluarga: string;
  selesai: boolean;
  tutorial_selesai: boolean;
}
