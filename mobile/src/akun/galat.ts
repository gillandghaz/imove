// SPDX-License-Identifier: GPL-3.0-or-later
// Pesan galat Firebase Authentication, server akun, dan Supabase/Postgres yang bisa dimengerti pengguna.

export const PESAN_DITUTUP = 'Pendaftaran akun sedang ditutup oleh admin';
export const PESAN_DITUTUP_GOOGLE = 'Akun Google ini belum terdaftar, dan pendaftaran sedang ditutup';

/** Galat yang dilempar saat server akun menolak karena pendaftaran ditutup. */
export const KODE_DITUTUP = 'PENDAFTARAN_DITUTUP';
/** Galat yang dilempar saat server akun memberi jawaban lain yang tidak terduga. */
export const KODE_SERVER_AKUN = 'SERVER_AKUN';

type Galat = { code?: string; message?: string; status?: number } | null;

const teks = (e: unknown) => {
  const g = e as Galat;
  return { kode: typeof g?.code === 'string' ? g.code : '', m: g?.message ?? String(e ?? '') };
};

/** Apakah galat ini karena tidak ada internet (bukan karena ditolak server). */
export function galatJaringan(e: unknown): boolean {
  const { kode, m } = teks(e);
  return kode === 'auth/network-request-failed' || /Failed to fetch|NetworkError|Load failed|network/i.test(m);
}

export function pesanGalat(e: unknown): string {
  const { kode, m } = teks(e);
  if (kode === '23505' || /duplicate key.*username/i.test(m)) return 'Username itu sudah dipakai, coba yang lain';
  if (kode === KODE_DITUTUP || kode === 'auth/admin-restricted-operation' || /PENDAFTARAN_DITUTUP/.test(m))
    return PESAN_DITUTUP;
  if (kode === KODE_SERVER_AKUN) return 'Server akun iMove sedang sibuk. Coba lagi sebentar lagi.';
  if (/^auth\/(invalid-credential|invalid-login-credentials|wrong-password|user-not-found)$/.test(kode))
    return 'Email atau kata sandi salah';
  if (kode === 'auth/email-already-in-use') return 'Email ini sudah terdaftar. Silakan masuk.';
  if (kode === 'auth/weak-password' || kode === 'auth/password-does-not-meet-requirements')
    return 'Kata sandi minimal 8 karakter';
  if (kode === 'auth/invalid-email' || kode === 'auth/missing-email') return 'Tulis email yang benar';
  if (kode === 'auth/user-disabled') return 'Akun ini dinonaktifkan oleh admin';
  if (kode === 'auth/too-many-requests' || /rate limit|too many/i.test(m))
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (
    /^auth\/(popup-closed-by-user|cancelled-popup-request|user-cancelled)$/.test(kode) ||
    /cancel(l)?ed|dibatalkan/i.test(m)
  )
    return 'Masuk dengan Google dibatalkan';
  if (kode === 'auth/popup-blocked') return 'Jendela masuk Google diblokir browser. Izinkan pop-up lalu coba lagi.';
  if (/^auth\/(user-token-expired|invalid-user-token|requires-recent-login)$/.test(kode))
    return 'Sesi sudah berakhir. Silakan masuk lagi.';
  if (galatJaringan(e)) return 'Tidak ada internet. Periksa sambungan lalu coba lagi.';
  if (kode === '23514') return 'Ada isian yang belum benar. Periksa lagi.';
  if (kode.startsWith('auth/')) return 'Tidak bisa masuk. Coba lagi.';
  return m || 'Terjadi kesalahan. Coba lagi.';
}
