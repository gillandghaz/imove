// SPDX-License-Identifier: GPL-3.0-or-later
// Alamat dan kunci publik Supabase iMove. Kunci ini memang publik (seperti di situs web mana pun); yang menjaga data
// adalah aturan Row Level Security di database (supabase/migrations). Kunci rahasia server tidak pernah ada di sini.
export const SUPABASE_URL = 'https://nirawdbmatprlqnarfzh.supabase.co';
export const SUPABASE_KUNCI_PUBLIK = 'sb_publishable_2N7UD-yqwAZRWLoKxQwEYQ_SBaM_VSn';
/** Alamat kembali setelah masuk dengan Google di aplikasi (skema URL aplikasi). */
export const ALAMAT_KEMBALI_APLIKASI = 'io.github.gillandghaz.imove://masuk';
