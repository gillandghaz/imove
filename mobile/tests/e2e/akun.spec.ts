// SPDX-License-Identifier: GPL-3.0-or-later
// Gerbang akun tanpa server sungguhan: Firebase Authentication (identitytoolkit/securetoken), server akun
// (/api/akun), dan Supabase ditiru dengan page.route.
import { expect, test, type Page, type Route } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const UID = 'uidUjiFirebase01';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
/** Token Firebase tiruan (tanda tangan tidak diperiksa di perangkat). */
function token(klaim: Record<string, unknown> = {}) {
  const kini = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: 'https://securetoken.google.com/imove-jabar',
    aud: 'imove-jabar',
    sub: UID,
    user_id: UID,
    email: 'siswa@example.com',
    iat: kini,
    exp: kini + 3600,
    auth_time: kini,
    firebase: { identities: { email: ['siswa@example.com'] }, sign_in_provider: 'password' },
    ...klaim,
  })}.tanda`;
}

const json = (r: Route, status: number, isi: unknown) =>
  r.request().method() === 'OPTIONS'
    ? r.fulfill({ status: 204, headers: CORS })
    : r.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(isi) });

interface Tiruan {
  pendaftaranDibuka: boolean;
  /** Jawaban server akun. */
  akun?: { status: number; isi: unknown };
}

async function siapkan(page: Page, t: Tiruan) {
  const catatan = { akun: [] as string[], profil: [] as string[] };
  await page.route(/^https:\/\/api\.github\.com\//, (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route(/\/rest\/v1\/rpc\/pendaftaran_dibuka/, (r) => json(r, 200, t.pendaftaranDibuka));
  await page.route(/\/rest\/v1\/rpc\/siapkan_profil/, (r) => {
    if (r.request().method() !== 'OPTIONS') catatan.profil.push(r.request().headers()['authorization'] ?? '');
    return json(r, 200, {
      id: UID,
      email: 'siswa@example.com',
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
    });
  });
  await page.route(/^https:\/\/identitytoolkit\.googleapis\.com\//, (r) => {
    const u = new URL(r.request().url());
    const sesi = { kind: 'x', idToken: token(), refreshToken: 'segar', expiresIn: '3600', localId: UID };
    if (u.pathname.endsWith('accounts:signUp')) return json(r, 200, { ...sesi, email: 'siswa@example.com' });
    if (u.pathname.endsWith('accounts:signInWithPassword'))
      return json(r, 200, { ...sesi, email: 'siswa@example.com', registered: true });
    if (u.pathname.endsWith('accounts:lookup'))
      return json(r, 200, {
        users: [{ localId: UID, email: 'siswa@example.com', emailVerified: false, providerUserInfo: [] }],
      });
    return json(r, 400, { error: { code: 400, message: 'OPERATION_NOT_ALLOWED' } });
  });
  await page.route(/^https:\/\/securetoken\.googleapis\.com\//, (r) =>
    json(r, 200, {
      access_token: token({ role: 'authenticated' }),
      id_token: token({ role: 'authenticated' }),
      expires_in: '3600',
      token_type: 'Bearer',
      refresh_token: 'segar',
      user_id: UID,
      project_id: '1056378873518',
    }),
  );
  await page.route('https://imove-web.vercel.app/api/akun', (r) => {
    if (r.request().method() !== 'OPTIONS') catatan.akun.push(r.request().headers()['authorization'] ?? '');
    const a = t.akun ?? { status: 200, isi: { status: 'siap', baru: true } };
    return json(r, a.status, a.isi);
  });
  await page.goto('/');
  return catatan;
}

async function isiDaftar(page: Page, sandi2 = 'rahasia123') {
  await page.locator('[data-g="ke-daftar"]').click();
  const f = page.locator('[data-form-akun="daftar"]');
  await f.locator('[name="email"]').fill('siswa@example.com');
  await f.locator('[name="sandi"]').fill('rahasia123');
  await f.locator('[name="sandi2"]').fill(sandi2);
  await f.locator('button[type="submit"]').click();
  return f;
}

test('layar masuk tampil sebelum aplikasi, lengkap dengan Google', async ({ page }) => {
  await siapkan(page, { pendaftaranDibuka: true });
  await expect(page.locator('.tab-akun')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-form-akun="masuk"] input[name="email"]')).toBeVisible();
  await expect(page.locator('[data-g="google"]')).toContainText('Google');
  await expect(page.locator('.menu-bawah')).toBeHidden();
});

test('pendaftaran ditutup admin: formulir Daftar dan Google daftar hilang', async ({ page }) => {
  await siapkan(page, { pendaftaranDibuka: false });
  await page.locator('[data-g="ke-daftar"]').click();
  await expect(page.locator('.kotak-tutup')).toContainText('Pendaftaran sedang ditutup');
  await expect(page.locator('[data-form-akun="daftar"]')).toHaveCount(0);
  await expect(page.locator('[data-g="google"]')).toHaveCount(0);
});

test('daftar: kedua kata sandi harus sama', async ({ page }) => {
  const catatan = await siapkan(page, { pendaftaranDibuka: true });
  await isiDaftar(page, 'rahasia124');
  await expect(page.locator('.pesan-akun')).toContainText('belum sama');
  expect(catatan.akun).toHaveLength(0);
});

test('daftar ditolak server akun (403 ditutup): keluar dan pesan pendaftaran ditutup', async ({ page }) => {
  const catatan = await siapkan(page, { pendaftaranDibuka: true, akun: { status: 403, isi: { status: 'ditutup' } } });
  await isiDaftar(page);
  await expect(page.locator('.pesan-akun')).toContainText('Pendaftaran akun sedang ditutup oleh admin');
  await expect(page.locator('.tab-akun')).toBeVisible();
  expect(catatan.akun).toHaveLength(1);
  expect(catatan.akun[0]).toMatch(/^Bearer [\w-]+\.[\w-]+\.tanda$/);
  expect(catatan.profil).toHaveLength(0);
});

test('masuk: server akun menyiapkan akun, lalu profil diambil dengan token berklaim', async ({ page }) => {
  const catatan = await siapkan(page, { pendaftaranDibuka: true });
  const f = page.locator('[data-form-akun="masuk"]');
  await f.locator('[name="email"]').fill('siswa@example.com');
  await f.locator('[name="sandi"]').fill('rahasia123');
  await f.locator('button[type="submit"]').click();
  await expect(page.locator('.profil-gerbang .wadah-form')).toBeVisible();
  expect(catatan.akun).toHaveLength(1);
  expect(catatan.akun[0]).toMatch(/^Bearer [\w-]+\.[\w-]+\.tanda$/);
  expect(catatan.profil).toHaveLength(1);
  const klaim = JSON.parse(Buffer.from(catatan.profil[0]!.split('.')[1]!, 'base64url').toString()) as {
    role?: string;
  };
  expect(klaim.role).toBe('authenticated');
});
