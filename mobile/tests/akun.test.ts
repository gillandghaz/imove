// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { galatJaringan, KODE_DITUTUP, KODE_SERVER_AKUN, PESAN_DITUTUP, pesanGalat } from '../src/akun/galat';
import type { Profil } from '../src/akun/klien';
import { langkahAwal, rapikanTelepon, teleponBenar, usernameBenar } from '../src/akun/form-profil';

const profil = (p: Partial<Profil>): Profil => ({
  id: 'x',
  email: null,
  nama: null,
  panggilan: null,
  username: null,
  telepon: null,
  peran: 'siswa',
  sekolah_id: null,
  sekolah_nama: null,
  sekolah_lat: null,
  sekolah_lon: null,
  kelas: null,
  moda: 'pejalan',
  kode_keluarga: 'ABC123',
  selesai: false,
  tutorial_selesai: false,
  ...p,
});

describe('formulir profil', () => {
  it('nomor HP dirapikan dan diperiksa', () => {
    expect(rapikanTelepon('0812-3456 7890')).toBe('081234567890');
    expect(teleponBenar('0812 3456 7890')).toBe(true);
    expect(teleponBenar('+62 812 3456 7890')).toBe(true);
    expect(teleponBenar('12345')).toBe(false);
    expect(teleponBenar('08abc')).toBe(false);
  });

  it('username huruf kecil, angka, titik, garis bawah, 3-20 karakter', () => {
    expect(usernameBenar('rani.m_7')).toBe(true);
    expect(usernameBenar('Rani')).toBe(false);
    expect(usernameBenar('ra')).toBe(false);
    expect(usernameBenar('nama dengan spasi')).toBe(false);
  });

  it('melanjutkan dari langkah yang belum lengkap', () => {
    expect(langkahAwal(profil({}))).toBe('peran');
    expect(langkahAwal(profil({ username: 'rani', nama: 'Rani' }))).toBe('diri');
    expect(langkahAwal(profil({ nama: 'Rani M', panggilan: 'Rani', username: 'rani', telepon: '0812345678' }))).toBe(
      'sekolah',
    );
  });
});

describe('pesan galat', () => {
  it('pendaftaran tertutup dikenali: server akun, RPC siapkan_profil, dan Firebase', () => {
    expect(pesanGalat({ code: KODE_DITUTUP, message: KODE_DITUTUP })).toBe(PESAN_DITUTUP);
    expect(pesanGalat({ code: 'P0001', message: 'PENDAFTARAN_DITUTUP' })).toBe(PESAN_DITUTUP);
    expect(pesanGalat({ code: 'auth/admin-restricted-operation', message: 'Firebase: Error' })).toBe(PESAN_DITUTUP);
  });
  it('username dipakai, login salah, email terdaftar, dan tanpa internet', () => {
    expect(
      pesanGalat({ code: '23505', message: 'duplicate key value violates unique constraint "profil_username_key"' }),
    ).toMatch(/sudah dipakai/);
    expect(pesanGalat({ code: 'auth/invalid-credential', message: 'Firebase: Error (auth/invalid-credential).' })).toBe(
      'Email atau kata sandi salah',
    );
    expect(pesanGalat({ code: 'auth/email-already-in-use', message: 'Firebase: Error' })).toMatch(/sudah terdaftar/);
    expect(pesanGalat({ code: 'auth/popup-closed-by-user', message: 'Firebase: Error' })).toMatch(/dibatalkan/);
    expect(pesanGalat({ code: 'auth/network-request-failed', message: 'Firebase: Error' })).toMatch(/internet/);
    expect(pesanGalat(new TypeError('Failed to fetch'))).toMatch(/internet/);
    expect(pesanGalat({ code: KODE_SERVER_AKUN, message: KODE_SERVER_AKUN })).toMatch(/Coba lagi/);
  });
  it('galat jaringan dibedakan dari penolakan server', () => {
    expect(galatJaringan(new TypeError('Failed to fetch'))).toBe(true);
    expect(galatJaringan({ code: 'auth/network-request-failed' })).toBe(true);
    expect(galatJaringan({ code: KODE_DITUTUP, message: KODE_DITUTUP })).toBe(false);
    expect(galatJaringan({ code: 'auth/invalid-credential', message: 'Firebase: Error' })).toBe(false);
  });
});
