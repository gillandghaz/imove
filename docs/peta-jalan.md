# Peta jalan

## Tahap 1: prototipe tampilan (sekarang)

- [x] Beranda, Peta Aman, Edukasi, Lainnya
- [x] Panduan Lalu Lintas, Kamus Rambu, Kuis Seru, Doa Perjalanan, Darurat
- [x] Peta OpenStreetMap seluruh Kecamatan Caringin: 73 sekolah, rute dihitung di perangkat, mode offline
- [x] Ukuran teks, tema gelap, kurangi gerak
- [x] CI lengkap (prototipe web kini hanya dijalankan lokal; web orang tua dan sekolah ada di repo imove-web, Vercel)
- [ ] Uji coba dengan siswa dan orang tua, lalu kumpulkan masukan
- [ ] Ganti titik rawan contoh dengan hasil survei lapangan, dan lengkapi sekolah yang belum ada di OpenStreetMap
- [ ] Pemeriksaan teks doa oleh guru Pendidikan Agama Islam
- [ ] Video MP4 offline untuk kelas tanpa internet

## Tahap 2: aplikasi ponsel (Android dan iPhone)

- [x] Satu kode untuk Android dan iPhone di `mobile/` (Capacitor), peta MapLibre GL yang digambar GPU
- [x] Inti rute Rust/WebAssembly di `inti/`, hasilnya sama persis dengan versi TypeScript (uji paritas)
- [x] Peta seperti peta pada umumnya: cari, pilih tempat, Rute dan Mulai, navigasi dengan panah dan peta mengikuti arah
- [x] Peta Jalan dan Satelit, keduanya bisa offline
- [x] Profil (nama dan foto), Darurat sebagai lembar di atas halaman, pemeriksaan pembaruan setiap aplikasi dibuka
- [x] Installer APK (ditandatangani) dan IPA dibangun di GitHub Actions
- [ ] Uji di ponsel siswa dan orang tua
- [ ] Publikasi di Google Play dan App Store (butuh akun pengembang)

## Tahap 3: aplikasi Windows dan Linux

- [ ] Aplikasi desktop di folder `app/` yang membaca `data/` dan memakai inti Rust yang sama (WPF hanya untuk Windows,
      jadi teknologinya dipilih ulang supaya satu kode juga jalan di Linux)
- [ ] Semua halaman dengan token desain yang sama
- [ ] Installer dan uninstaller untuk Windows (`iMove-Setup.exe`) dan Linux (`imove-setup-linux-x86_64`)
- [ ] Pembaruan otomatis tanpa menjalankan installer lagi
- [ ] Workflow rilis Windows dan Linux dengan `SHA256SUMS.txt`, lalu tombol Windows dan Linux di README mengunduh langsung
- [ ] Rilis v1.0.0
