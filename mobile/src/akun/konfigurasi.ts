// SPDX-License-Identifier: GPL-3.0-or-later
// Alamat dan kunci publik iMove. Login memakai Firebase Authentication; data (profil, lokasi) ada di Supabase, yang
// menerima token Firebase. Kunci di sini memang publik (seperti di situs web mana pun); yang menjaga data adalah
// aturan Row Level Security di database (supabase/migrations). Kunci rahasia server tidak pernah ada di sini.
export const SUPABASE_URL = 'https://nirawdbmatprlqnarfzh.supabase.co';
export const SUPABASE_KUNCI_PUBLIK = 'sb_publishable_2N7UD-yqwAZRWLoKxQwEYQ_SBaM_VSn';

/** Konfigurasi web Firebase (proyek imove-jabar). */
export const FIREBASE_KONFIGURASI = {
  apiKey: 'AIzaSyA0gTJrZItF7FppvJYucoct92urj5NORo8',
  authDomain: 'imove-jabar.firebaseapp.com',
  projectId: 'imove-jabar',
  storageBucket: 'imove-jabar.firebasestorage.app',
  messagingSenderId: '1056378873518',
  appId: '1:1056378873518:web:fef80d1a0556b75383af3f',
} as const;

/**
 * Fungsi server yang menyiapkan akun setelah masuk Firebase: memberi klaim role=authenticated (wajib agar Supabase
 * menerima token) atau, bila pendaftaran ditutup, menghapus akun Firebase yang baru dibuat.
 */
export const ALAMAT_SIAPKAN_AKUN = 'https://imove-web.vercel.app/api/akun';
