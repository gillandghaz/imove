# Panduan kontribusi

Terima kasih sudah mau membantu iMove. Kontribusi apa pun diterima: perbaikan bug, usulan fitur, soal kuis baru, rambu,
video, atau hasil survei titik rawan di sekitar sekolah.

## Sebelum mulai

- Untuk perubahan besar, buka issue dulu supaya arahnya bisa didiskusikan.
- Semua teks antarmuka, dokumentasi, dan pesan commit memakai **bahasa Indonesia**.
- Jangan pernah memasukkan data pribadi (nama asli siswa, nomor HP, alamat rumah, path folder komputer) ke repositori.
  CI akan gagal kalau menemukan path pengguna atau email pribadi.

## Menyiapkan lingkungan

```sh
git clone https://github.com/gillandghaz/imove.git
cd imove/prototype
npm ci
npm run dev
```

Untuk uji end-to-end di komputer sendiri, pasang browser Playwright (`npx playwright install chromium`) atau pakai browser
yang sudah ada, misalnya `PW_CHANNEL=msedge npm run test:e2e`.

## Alur kerja

1. Buat branch dari `main`, misalnya `feat/kuis-bersepeda` atau `fix/peta-zoom`.
2. Commit dengan format [Conventional Commits](https://www.conventionalcommits.org/id/v1.0.0/) dan tanda tangan DCO:

   ```sh
   git commit -s -m "feat(kuis): tambah soal tentang lampu sepeda"
   ```

   Jenis yang dipakai: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
3. Pastikan semua pemeriksaan lolos:

   ```sh
   npm run format:cek && npm run lint && npm run typecheck && npm test && npm run cek-data && npm run build && npm run cek-privasi
   npm run test:e2e
   ```

4. Buka pull request ke `main` dan isi templatnya. Sertakan screenshot untuk perubahan tampilan.
5. PR digabung dengan **fast-forward** setelah semua cek CI hijau dan disetujui, jadi riwayat `main` tetap lurus.

## Developer Certificate of Origin

Dengan menambahkan baris `Signed-off-by` (lewat `git commit -s`), kamu menyatakan bahwa kamu berhak mengirimkan
kontribusi tersebut di bawah lisensi proyek, sesuai [Developer Certificate of Origin 1.1](https://developercertificate.org/).
Pakai email noreply GitHub (`ID+username@users.noreply.github.com`) supaya email pribadimu tidak tersimpan di riwayat.

## Mengubah isi

Isi aplikasi ada di folder [`data/`](data/README.md). Setelah mengubahnya, jalankan `npm run cek-data`.

- **Aturan lalu lintas**: sertakan dasar hukumnya (misalnya pasal UU No. 22 Tahun 2009).
- **Titik rawan dan rute**: tulis dari pengamatan langsung, bukan tebakan. Jangan mencantumkan rumah siswa.
- **Doa**: minta guru Pendidikan Agama Islam memeriksa teks Arab, bacaan latin, dan artinya.
- **Video**: pilih video yang cocok untuk usia 11–16 tahun dan bisa disematkan (embed).

## Gaya kode

- TypeScript ketat, tanpa framework. Nilai yang disisipkan ke HTML selalu lewat tagged template `html` dari `src/lib/html.ts`, yang meng-escape otomatis.
- CSS memakai lapisan `@layer` dan token di `src/gaya/token.css`. Jangan menulis warna mentah di luar token.
- Setiap berkas sumber diawali `SPDX-License-Identifier: GPL-3.0-or-later`.
