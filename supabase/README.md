# Supabase iMove

Backend akun iMove: proyek Supabase **imove** (region Singapura). Aplikasi ponsel dan [web iMove](https://imove-web.vercel.app)
memakai kunci publik; semua data dijaga oleh Row Level Security di database.

## Tabel

| Tabel        | Isi                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| `pengaturan` | Satu baris: `pendaftaran_dibuka`. Dibaca siapa saja, diubah admin lewat `atur_pendaftaran(buka)`.     |
| `profil`     | Satu baris per akun (dibuat otomatis): nama, panggilan, username, telepon, peran, sekolah, kelas.     |
| `hubungan`   | Orang tua dan anak yang terhubung lewat `hubungkan_anak(username, kode_keluarga)`.                    |
| `lokasi`     | Posisi yang dikirim aplikasi (paling sering sekali per jam saat peta dipakai). Ikut Supabase Realtime. |

## Siapa melihat apa

| Peran     | Boleh melihat                                                     |
| --------- | ----------------------------------------------------------------- |
| Siswa     | Dirinya sendiri dan orang tua yang terhubung                      |
| Orang tua | Dirinya sendiri dan anak yang terhubung (profil dan lokasi)       |
| Guru      | Siswa yang `sekolah_id`-nya sama dengan sekolah guru itu          |
| Admin     | Semua; bisa mengubah peran, sekolah guru, dan membuka/menutup daftar |

Peran guru dan admin hanya bisa diberikan admin. Kode keluarga hanya bisa diganti lewat `kode_keluarga_baru()`.

**Pendaftaran ditutup** berarti trigger `cek_pendaftaran` menolak setiap baris baru di `auth.users`. Karena itu akun
baru tertolak dari mana pun: formulir email, Google, atau panggilan API langsung. Akun yang sudah ada tetap bisa masuk.

## Migrasi

Skema lengkap: [`migrations/20270101000001_akun_dan_lokasi.sql`](migrations/20270101000001_akun_dan_lokasi.sql).
Terapkan lewat SQL Editor di dasbor atau `supabase db push`.

## Pengaturan di dasbor (tidak bisa lewat SQL)

1. **Authentication → URL Configuration**
   - Site URL: `https://imove-web.vercel.app`
   - Redirect URLs: `https://imove-web.vercel.app/**`, `io.github.gillandghaz.imove://masuk`, dan untuk pengembangan
     `http://localhost:5174/**` serta `http://localhost:5173/**`.
2. **Authentication → Providers → Google**: aktifkan, isi Client ID dan Client Secret dari Google Cloud Console
   (OAuth client jenis *Web application*, Authorized redirect URI
   `https://nirawdbmatprlqnarfzh.supabase.co/auth/v1/callback`).
3. **Authentication → Providers → Email**: pilih apakah email harus dikonfirmasi. Bila aktif, pengguna baru membuka
   tautan di email dulu sebelum bisa masuk.

## Admin pertama

Setelah akun admin mendaftar lewat aplikasi atau web, jalankan di SQL Editor:

```sql
update public.profil set peran = 'admin' where email = '<email-admin>';
```
