// SPDX-License-Identifier: GPL-3.0-or-later
// Uji alur akun setelah masuk Firebase: server akun (/api/akun), klaim token, RPC siapkan_profil, dan profil
// tersimpan saat tanpa internet. Firebase, Supabase, dan server akun ditiru.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALAMAT_SIAPKAN_AKUN } from '../src/akun/konfigurasi';
import { PESAN_DITUTUP } from '../src/akun/galat';
import type { Profil } from '../src/akun/klien';

const t = vi.hoisted(() => {
  const isi = new Map<string, string>();
  const simpan = {
    getItem: (k: string) => isi.get(k) ?? null,
    setItem: (k: string, v: string) => void isi.set(k, v),
    removeItem: (k: string) => void isi.delete(k),
    clear: () => isi.clear(),
  };
  (globalThis as { localStorage?: unknown }).localStorage = simpan;
  const pengguna = {
    uid: 'uidFirebase123',
    displayName: 'Rani Maharani' as string | null,
    klaim: false,
    getIdToken: vi.fn(async (segarkan?: boolean) => {
      void segarkan;
      return 'token-firebase';
    }),
    getIdTokenResult: vi.fn(async () => ({ claims: pengguna.klaim ? { role: 'authenticated' } : {} })),
  };
  return {
    simpan,
    pengguna,
    masuk: true,
    rpc: vi.fn(),
    signOut: vi.fn(async () => undefined),
  };
});

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('firebase/auth', () => ({
  browserPopupRedirectResolver: {},
  createUserWithEmailAndPassword: vi.fn(),
  GoogleAuthProvider: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithCredential: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: t.signOut,
}));
vi.mock('../src/akun/klien', () => ({
  auth: {},
  KUNCI_PROFIL: 'imove-akun:profil',
  penggunaFirebase: async () => (t.masuk ? t.pengguna : null),
  punyaKlaim: async (u: typeof t.pengguna) => (await u.getIdTokenResult()).claims.role === 'authenticated',
  supabase: { rpc: t.rpc },
}));

const { akun } = await import('../src/akun/akun');

const profil: Profil = {
  id: 'uidFirebase123',
  email: 'siswa@example.com',
  nama: 'Rani Maharani',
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
};

function serverAkun(status: number, isi: unknown) {
  const f = vi.fn(async () => new Response(JSON.stringify(isi), { status }));
  vi.stubGlobal('fetch', f);
  return f;
}

describe('akun Firebase + Supabase', () => {
  beforeEach(() => {
    t.simpan.clear();
    t.masuk = true;
    t.pengguna.klaim = false;
    t.pengguna.getIdToken.mockClear();
    t.signOut.mockClear();
    t.rpc.mockReset();
    akun.profil = null;
  });

  it('setelah masuk: server akun dipanggil dengan token, token diperbarui, lalu profil disiapkan', async () => {
    const f = serverAkun(200, { status: 'siap', baru: true });
    t.rpc.mockResolvedValue({ data: profil, error: null });
    const h = await akun.muat({ baruMasuk: true });
    expect(f).toHaveBeenCalledWith(ALAMAT_SIAPKAN_AKUN, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-firebase' },
    });
    expect(t.pengguna.getIdToken).toHaveBeenCalledWith(true);
    expect(t.rpc).toHaveBeenCalledWith('siapkan_profil', { nama_awal: 'Rani Maharani' });
    expect(h).toEqual({ jenis: 'profil', profil, offline: false });
    expect(JSON.parse(t.simpan.getItem('imove-akun:profil')!)).toMatchObject({ id: 'uidFirebase123' });
  });

  it('pendaftaran ditutup (403): keluar dari Firebase dan memberi pesan ditutup', async () => {
    serverAkun(403, { status: 'ditutup' });
    const h = await akun.muat({ baruMasuk: true });
    expect(h).toEqual({ jenis: 'keluar', galat: PESAN_DITUTUP, ditutup: true });
    expect(t.signOut).toHaveBeenCalled();
    expect(t.rpc).not.toHaveBeenCalled();
  });

  it('RPC siapkan_profil menolak (PENDAFTARAN_DITUTUP): keluar juga', async () => {
    t.pengguna.klaim = true;
    const f = serverAkun(200, { status: 'siap', baru: false });
    t.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'PENDAFTARAN_DITUTUP' } });
    const h = await akun.muat();
    expect(f).not.toHaveBeenCalled();
    expect(h).toMatchObject({ jenis: 'keluar', ditutup: true });
    expect(t.signOut).toHaveBeenCalled();
  });

  it('saat aplikasi dibuka: server akun hanya dipanggil bila token belum membawa klaim', async () => {
    t.rpc.mockResolvedValue({ data: profil, error: null });
    t.pengguna.klaim = true;
    const f = serverAkun(200, { status: 'siap', baru: false });
    await akun.muat();
    expect(f).not.toHaveBeenCalled();
    t.pengguna.klaim = false;
    await akun.muat();
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('server akun galat lain: tetap masuk, pesan ramah, bisa dicoba lagi', async () => {
    serverAkun(500, { error: 'x' });
    const h = await akun.muat({ baruMasuk: true });
    expect(h).toMatchObject({ jenis: 'gagal', offline: false });
    expect(t.signOut).not.toHaveBeenCalled();
  });

  it('tanpa internet: profil tersimpan untuk uid yang sama dipakai', async () => {
    t.pengguna.klaim = true;
    t.rpc.mockResolvedValue({ data: profil, error: null });
    await akun.muat();
    t.rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    const h = await akun.muat();
    expect(h).toEqual({ jenis: 'profil', profil, offline: true });
    akun.profil = { ...profil, id: 'uidLain456' };
    expect(await akun.muat()).toEqual({ jenis: 'gagal', galat: expect.stringMatching(/internet/), offline: true });
  });

  it('tidak ada pengguna Firebase: profil tersimpan dihapus', async () => {
    t.simpan.setItem('imove-akun:profil', JSON.stringify(profil));
    t.masuk = false;
    expect(await akun.muat()).toEqual({ jenis: 'keluar', galat: null, ditutup: false });
    expect(t.simpan.getItem('imove-akun:profil')).toBeNull();
  });
});
