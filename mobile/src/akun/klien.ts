// SPDX-License-Identifier: GPL-3.0-or-later
// Satu klien Firebase Authentication (login) dan satu klien Supabase (data) untuk seluruh aplikasi.
// Sesi Firebase disimpan di perangkat (IndexedDB, cadangan localStorage) supaya tetap masuk saat aplikasi dibuka lagi,
// juga tanpa internet. Supabase tidak punya sesi sendiri: setiap permintaan membawa token Firebase yang sedang aktif.
import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, indexedDBLocalPersistence, initializeAuth, type User } from 'firebase/auth';
import { createClient } from '@supabase/supabase-js';
import { FIREBASE_KONFIGURASI, SUPABASE_KUNCI_PUBLIK, SUPABASE_URL } from './konfigurasi';

export const firebase = initializeApp(FIREBASE_KONFIGURASI);
export const auth = initializeAuth(firebase, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'id';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KUNCI_PUBLIK, {
  accessToken: async () => (await auth.currentUser?.getIdToken()) ?? null,
});

/** Pengguna Firebase yang tersimpan (menunggu sesi tersimpan selesai dibaca). */
export async function penggunaFirebase(): Promise<User | null> {
  await auth.authStateReady();
  return auth.currentUser;
}

/** Apakah token pengguna sudah membawa klaim role=authenticated dari server (syarat Supabase). */
export async function punyaKlaim(u: User, segarkan = false): Promise<boolean> {
  const t = await u.getIdTokenResult(segarkan);
  return t.claims['role'] === 'authenticated';
}

/** Profil terakhir akun yang masuk, disimpan di perangkat (lihat akun.ts). */
export const KUNCI_PROFIL = 'imove-akun:profil';

/**
 * Sudah masuk dan token siap dipakai untuk Supabase (klaim role=authenticated). Bila token harus diperbarui tetapi
 * tidak ada internet: cukup profil tersimpan untuk uid yang sama (profil hanya tersimpan setelah akun disiapkan).
 */
export async function sudahMasuk(): Promise<boolean> {
  const u = await penggunaFirebase();
  if (!u) return false;
  try {
    return await punyaKlaim(u);
  } catch {
    try {
      return (JSON.parse(localStorage.getItem(KUNCI_PROFIL) ?? 'null') as { id?: string } | null)?.id === u.uid;
    } catch {
      return false;
    }
  }
}

/** Bentuk baris tabel profil (lihat supabase/migrations). `id` = uid Firebase. */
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
