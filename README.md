<div align="center">

<img src="prototype/public/ikon.svg" width="72" alt="" />

# iMove

**Teman perjalanan ke sekolah: rute aman, rambu, video, dan kuis lalu lintas untuk pelajar.**

[![CI](https://github.com/gillandghaz/imove/actions/workflows/ci.yml/badge.svg)](https://github.com/gillandghaz/imove/actions/workflows/ci.yml)
[![CodeQL](https://github.com/gillandghaz/imove/actions/workflows/codeql.yml/badge.svg)](https://github.com/gillandghaz/imove/actions/workflows/codeql.yml)
[![Lisensi: GPL-3.0-or-later](https://img.shields.io/badge/lisensi-GPL--3.0--or--later-2a8a60)](LICENSE)

[Coba prototipe di browser](https://gillandghaz.github.io/imove/) · [Peta jalan](docs/peta-jalan.md) · [Panduan kontribusi](CONTRIBUTING.md)

</div>

![Beranda iMove pada pagi hari](docs/gambar/beranda.png)

iMove adalah aplikasi Windows untuk proyek **IB Middle Years Programme, Community Project**. Sasarannya siswa dan orang tua di
Caringin, Kabupaten Bogor, yang setiap hari berangkat sekolah lewat Jalan Raya Ciawi–Sukabumi yang ramai truk dan angkot.

> [!NOTE]
> Repositori ini sedang di **tahap 1: prototipe tampilan** (HTML, CSS, TypeScript). Setelah tampilan dan fitur disetujui,
> aplikasi final dibuat dengan C# dan WPF, lengkap dengan installer, uninstaller, dan pembaruan otomatis. Lihat
> [peta jalan](docs/peta-jalan.md).

## Fitur

| Halaman | Isi |
| --- | --- |
| **Beranda** | Dasbor satu layar: sapaan dan pengingat keselamatan harian, video hari ini, kemajuan belajar, menu Panduan, Kamus Rambu, Kuis Seru, Doa Perjalanan, dan video berikutnya. |
| **Peta Aman** | Peta layar penuh seluruh Jawa Barat (rute dari mana saja ke mana saja di Jawa Barat) dengan fokus Kecamatan Caringin: 439 sekolah (termasuk MILBoS), fasilitas umum, dan zebra cross. Alurnya seperti Google Maps: cari sekolah, jalan, atau desa ("jalan 2" pun dikenali), lihat alamat lengkap sampai kode pos, isi Dari dan Ke, lalu ikuti petunjuk arah dengan pratinjau langkah. Rute dihitung di perangkat lewat jalan yang lebih tenang dan menandai penyeberangan Jalan Raya tanpa zebra cross. Ada navigasi realtime yang mengikuti posisi saat berjalan, hampir 4.800 toko, warung, dan tempat lain (OpenStreetMap dan Overture Maps), tempat tersimpan dengan blok dan nomor rumah, serta pencarian se-Jawa Barat. Peta dibuka dalam mode ringkas yang ringan; data jalan dimuat per ubin hanya untuk area yang terlihat. |
| **Edukasi** | Video animasi dikelompokkan per topik (Cara Menyeberang, Memahami Rambu, Etika Berkendara, Bersepeda & Helm) dengan durasi di setiap kartu. |
| **Lainnya** | Tujuan Community Project, cara memakai aplikasi, pengaturan ukuran teks, tema, dan pengurangan gerak. |
| **Darurat** | Selalu ada di navigasi: nomor 112, 110, 119, 118, 113, 115, langkah saat melihat kecelakaan, dan kontak keluarga. |

Tampilannya minimalis dan memakai seluruh ruang layar, dengan warna lampu lalu lintas yang punya arti. Lihat [docs/desain.md](docs/desain.md).

Aksesibilitas menjadi syarat, bukan tambahan: teks dasar 18 px yang bisa diperbesar sampai 128 %, tombol minimal 52 px,
navigasi keyboard penuh, tema gelap, mode kurangi gerak, dan uji otomatis axe (WCAG 2.1 AA) di setiap perubahan.

<table>
  <tr>
    <td><img src="docs/gambar/peta.png" alt="Peta Aman dengan rute hijau dan titik rawan" /></td>
    <td><img src="docs/gambar/edukasi.png" alt="Daftar video edukasi per topik" /></td>
  </tr>
  <tr>
    <td><img src="docs/gambar/rambu.png" alt="Kamus rambu dengan empat jenis rambu" /></td>
    <td><img src="docs/gambar/kuis.png" alt="Soal Kuis Seru dengan penjelasan jawaban" /></td>
  </tr>
</table>

## Menjalankan prototipe

Butuh [Node.js](https://nodejs.org/) 22 atau lebih baru.

```sh
cd prototype
npm ci
npm run dev        # buka alamat yang muncul di terminal
```

| Perintah | Kegunaan |
| --- | --- |
| `npm run build` | Typecheck lalu build ke `prototype/dist` |
| `npm test` | Uji unit (Vitest) |
| `npm run test:e2e` | Uji tampilan dan aksesibilitas (Playwright + axe) |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run cek-data` | Memeriksa konsistensi isi folder `data/` |
| `npm run cek-privasi` | Memastikan tidak ada path pengguna atau email pribadi di repo dan hasil build |
| `npm run peta:unduh` lalu `npm run peta` | Mengunduh ulang data OpenStreetMap dan mengolah jaringan jalan serta daftar sekolah |
| `npm run peta:unduh-jabar`, `peta:ekstrak-jabar`, `peta:jabar` | Mengunduh ekstrak OSM Pulau Jawa dan menyusun ubin jalan se-Jawa Barat (ekstrak butuh Python dan pyosmium) |
| `npm run peta:poi` | Menggabungkan tempat usaha dari OpenStreetMap dan Overture Maps menjadi `data/peta/poi.json` |

## Aplikasi Windows (versi awal)

Versi awal aplikasi Windows ada di folder [`app/`](app/): jendela WPF (.NET 10) yang menampilkan prototipe yang sama
lewat Microsoft Edge WebView2, jadi semua fitur prototipe langsung ikut. Installer dan uninstaller dibuat dengan
[Inno Setup](https://jrsoftware.org/isinfo.php) dari [`installer/imove.iss`](installer/imove.iss).

- **Installer**: dipasang per pengguna tanpa hak admin ke `%LOCALAPPDATA%\Programs\iMove`, membuat shortcut Start Menu
  (dan desktop bila dicentang), serta terdaftar di Settings › Apps. Runtime .NET sudah ikut, jadi tidak perlu memasang
  apa pun lagi.
- **Pembaruan otomatis**: saat dibuka, iMove mengecek rilis terbaru di
  [GitHub Releases](https://github.com/gillandghaz/imove/releases), mengunduh paket delta (atau paket penuh) di latar
  belakang lewat [Velopack](https://velopack.io/), memeriksa SHA-256-nya, lalu menawarkan **Mulai ulang sekarang**.
  Kalau dipilih **Nanti saja**, pembaruan terpasang sendiri saat iMove dibuka lagi. Installer tidak perlu dijalankan lagi.
  Untuk sekolah tanpa akses GitHub, sumbernya bisa diganti ke folder jaringan lewat variabel lingkungan
  `IMOVE_SUMBER_PEMBARUAN`.
- **Uninstaller**: dari Settings › Apps atau Start Menu. Program, shortcut, dan entri registri dihapus. Data pengguna
  (nama panggilan, kontak keluarga, tempat tersimpan, kemajuan) ada di `%LOCALAPPDATA%\iMove` dan hanya dihapus kalau
  dijawab **Ya** saat ditanya.

Installer dan paket pembaruan dibangun oleh workflow [Aplikasi Windows](.github/workflows/windows.yml) di setiap pull
request yang mengubah aplikasi atau isinya. Unduh dari tab Actions, bagian Artifacts. Workflow itu juga mencoba memasang,
membuka, memperbarui ke versi uji tanpa installer, dan melepas aplikasi di Windows.

Untuk merilis versi baru: naikkan `<Version>` di `app/iMove.csproj`, lalu buat tag yang sama (misalnya `v0.2.0`). Workflow
menerbitkan pra-rilis GitHub berisi installer dan paket pembaruan, dan aplikasi yang sudah terpasang memperbarui dirinya.
Repositori ini publik, jadi rilisnya juga bisa dilihat siapa saja.

Membangun sendiri di Windows (butuh Node.js 22, .NET SDK 10, alat `vpk` 1.2.161, dan Inno Setup 6.3 atau lebih baru).
Urutan lengkapnya ada di komentar atas [`installer/imove.iss`](installer/imove.iss).

## Struktur

```
data/          Isi aplikasi (JSON) yang dipakai bersama prototipe dan aplikasi final
  peta/        Pengaturan wilayah, titik rawan, jaringan jalan, dan daftar sekolah dari OSM
prototype/     Prototipe tampilan (Vite + TypeScript tanpa framework)
  src/         Halaman, komponen, gaya (CSS berlapis), dan logika
  scripts/     Pengolah peta, validasi data, pemeriksa privasi
  tests/       Uji unit dan uji end-to-end
app/           Aplikasi Windows versi awal (WPF + WebView2)
installer/     Installer dan uninstaller (Inno Setup)
docs/          Desain, arsitektur, dan peta jalan
```

Semua teks, soal, rambu, video, dan titik rawan ada di [`data/`](data/README.md), jadi isinya bisa diubah tanpa menyentuh
kode.

## Privasi

iMove tidak punya akun dan tidak mengirim data ke server. Nama panggilan, kontak keluarga, dan kemajuan belajar hanya
disimpan di perangkat. Video diputar dari YouTube dalam mode privasi (`youtube-nocookie.com`).

## Lisensi dan atribusi

Kode iMove berlisensi [GPL-3.0-or-later](LICENSE). Data peta © kontributor
[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0). Video adalah milik kanal pembuatnya. Daftar lengkap
komponen pihak ketiga ada di [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Rute dihitung otomatis dari data OpenStreetMap, sedangkan titik rawan masih **contoh**. Keduanya perlu dicek langsung di lapangan sebelum dipakai sebagai panduan.
