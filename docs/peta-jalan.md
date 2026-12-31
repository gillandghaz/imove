# Peta jalan

## Tahap 1: prototipe tampilan (sekarang)

- [x] Beranda, Peta Aman, Edukasi, Lainnya
- [x] Panduan Lalu Lintas, Kamus Rambu, Kuis Seru, Doa Perjalanan, Darurat
- [x] Peta OpenStreetMap seluruh Kecamatan Caringin: 73 sekolah, rute dihitung di perangkat, mode offline
- [x] Ukuran teks, tema gelap, kurangi gerak
- [x] CI lengkap dan penerbitan ke GitHub Pages
- [ ] Uji coba dengan siswa dan orang tua, lalu kumpulkan masukan
- [ ] Ganti titik rawan contoh dengan hasil survei lapangan, dan lengkapi sekolah yang belum ada di OpenStreetMap
- [ ] Pemeriksaan teks doa oleh guru Pendidikan Agama Islam
- [ ] Video MP4 offline untuk kelas tanpa internet

## Tahap 2: aplikasi Windows

- [x] Versi awal: prototipe dalam jendela WPF lewat WebView2 di folder `app/`, dengan installer dan uninstaller Inno Setup
- [x] Pembaruan otomatis lewat Velopack dari pra-rilis GitHub, diuji otomatis di CI
- [ ] Rilis pertama (tag `v0.1.0`) supaya pembaruan otomatis punya sumber
- [ ] Coba installer dan uninstaller di beberapa komputer Windows sekolah
- [ ] Putuskan: tetap memakai WebView2, atau pindahkan halaman satu per satu ke WPF asli
- [ ] Proyek .NET 8 WPF di folder `app/` yang membaca `data/`
- [ ] Semua halaman prototipe dalam WPF dengan token desain yang sama
- [ ] Installer dan uninstaller
- [ ] Pembaruan otomatis tanpa menjalankan installer lagi
- [ ] Workflow rilis Windows dengan `SHA256SUMS.txt`
- [ ] Rilis v1.0.0
