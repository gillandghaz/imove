# Supabase iMove

Data iMove ada di proyek Supabase **imove** (region Singapura); **login memakai Firebase Authentication** (proyek
Firebase `imove-jabar`). Supabase menerima token Firebase lewat *Third-Party Auth*, dan semua data dijaga oleh Row Level
Security di database.

## Alur akun

1. Aplikasi atau [web iMove](https://imove-web.vercel.app) masuk dengan Firebase: email + kata sandi, atau Google.
2. Aplikasi memanggil `https://imove-web.vercel.app/api/akun` (repo imove-web) dengan token Firebase. Fungsi ini memberi
   klaim `role: authenticated`, yang dibutuhkan Supabase, hanya untuk akun lama atau bila pendaftaran dibuka. Bila
   pendaftaran **ditutup**, akun Firebase yang baru langsung dihapus, jadi pendaftaran benar-benar tertutup, termasuk
   lewat Google.
3. Aplikasi memanggil RPC `siapkan_profil()` yang membuat baris profil sekali saja (juga ditolak bila pendaftaran ditutup).

## Tabel

| Tabel        | Isi                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| `pengaturan` | Satu baris: `pendaftaran_dibuka`. Dibaca siapa saja, diubah admin lewat `atur_pendaftaran(buka)`.     |
| `profil`     | Satu baris per akun, `id` = uid Firebase: nama, panggilan, username, telepon, peran, sekolah, kelas.  |
| `hubungan`   | Orang tua dan anak yang terhubung lewat `hubungkan_anak(username, kode_keluarga)`.                    |
| `lokasi`     | Posisi yang dikirim aplikasi (paling sering sekali per jam saat peta dipakai). Ikut Supabase Realtime. |

## Siapa melihat apa

| Peran     | Boleh melihat                                                        |
| --------- | -------------------------------------------------------------------- |
| Siswa     | Dirinya sendiri dan orang tua yang terhubung                         |
| Orang tua | Dirinya sendiri dan anak yang terhubung (profil dan lokasi)          |
| Guru      | Siswa yang `sekolah_id`-nya sama dengan sekolah guru itu             |
| Admin     | Semua; bisa mengubah peran, sekolah guru, dan membuka/menutup daftar |

Peran guru dan admin hanya bisa diberikan admin. Kode keluarga hanya bisa diganti lewat `kode_keluarga_baru()`.

## Migrasi

Skema lengkap: [`migrations/20270101000001_akun_dan_lokasi.sql`](migrations/20270101000001_akun_dan_lokasi.sql).
Terapkan lewat SQL Editor di dasbor atau `supabase db push`.

## Pengaturan di dasbor

- **Supabase → Authentication → Third-Party Auth → Add provider → Firebase**: Project ID `imove-jabar`.
- **Firebase console → Authentication**: aktifkan *Email/Password* dan *Google*; di *Settings → Authorized domains*
  pastikan ada `imove-web.vercel.app`.
- **Vercel (imove-web) → Environment Variables**: `FIREBASE_SERVICE_ACCOUNT` (kunci Firebase Admin, base64),
  `SUPABASE_URL`, `SUPABASE_KUNCI_PUBLIK`.

## Admin pertama

Setelah akun admin mendaftar lewat aplikasi atau web, jalankan di SQL Editor:

```sql
update public.profil set peran = 'admin' where email = '<email-admin>';
```
