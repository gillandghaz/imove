<div align="center">

<img src="prototype/public/ikon.svg" width="72" alt="" />

# iMove

**Teman perjalanan ke sekolah: rute aman, rambu, video, dan kuis lalu lintas untuk pelajar.**

[![CI](https://github.com/gillandghaz/imove/actions/workflows/ci.yml/badge.svg)](https://github.com/gillandghaz/imove/actions/workflows/ci.yml)
[![CodeQL](https://github.com/gillandghaz/imove/actions/workflows/codeql.yml/badge.svg)](https://github.com/gillandghaz/imove/actions/workflows/codeql.yml)
[![Lisensi: GPL-3.0-or-later](https://img.shields.io/badge/lisensi-GPL--3.0--or--later-2a8a60)](LICENSE)

[Unduh](#unduh) · [Web orang tua dan sekolah](https://imove-web.vercel.app) · [Peta jalan](docs/peta-jalan.md) · [Panduan kontribusi](CONTRIBUTING.md)

</div>

![Beranda iMove pada pagi hari](docs/gambar/beranda.png)

iMove adalah aplikasi Android dan iPhone untuk proyek **IB Middle Years Programme, Community Project**. Sasarannya siswa dan orang tua di
Caringin, Kabupaten Bogor, yang setiap hari berangkat sekolah lewat Jalan Raya Ciawi–Sukabumi yang ramai truk dan angkot.

> [!NOTE]
> Aplikasi ponsel ada di [`mobile/`](mobile/README.md): satu kode untuk Android dan iPhone (Capacitor + MapLibre GL)
> dengan inti rute dalam Rust yang dikompilasi ke WebAssembly ([`inti/`](inti/)). Prototipe web di `prototype/` tetap
> dipakai untuk mencoba tampilan di browser. Lihat [peta jalan](docs/peta-jalan.md).

## Unduh

[![Unduh untuk Android](https://img.shields.io/badge/Unduh-Android-2a8a60?style=for-the-badge)](https://github.com/gillandghaz/imove/releases/latest/download/iMove.apk)
[![Unduh untuk iPhone](https://img.shields.io/badge/Unduh-iPhone-172127?style=for-the-badge)](https://github.com/gillandghaz/imove/releases/latest/download/iMove.ipa)
[![Windows: segera hadir](https://img.shields.io/badge/Windows-segera%20hadir-9aa5a0?style=for-the-badge)](docs/peta-jalan.md#tahap-3-aplikasi-windows-dan-linux)
[![Linux: segera hadir](https://img.shields.io/badge/Linux-segera%20hadir-9aa5a0?style=for-the-badge)](docs/peta-jalan.md#tahap-3-aplikasi-windows-dan-linux)

Tombol Android dan iPhone selalu langsung mengunduh installer versi terbaru. Versi lama dan catatan perubahannya ada
di halaman [Rilis](https://github.com/gillandghaz/imove/releases). Installer Windows dan Linux sedang disiapkan; begitu
terbit, tombolnya ikut mengunduh langsung seperti Android dan iPhone.

**Memeriksa unduhan** (tidak wajib): setiap rilis mencantumkan SHA-256 semua berkas di `SHA256SUMS.txt`.

```sh
certutil -hashfile iMove.apk SHA256   # Windows
sha256sum iMove.apk                   # Linux dan macOS
```

## Memasang di ponsel

Installer dibangun otomatis oleh GitHub Actions dari kode di repo ini, tanpa data pribadi siapa pun.

### Android (8.0 ke atas)

1. Tekan tombol **Unduh Android** di atas dari ponsel. Berkas `iMove.apk` versi terbaru langsung terunduh.
2. Buka berkasnya. Bila diminta, izinkan browser atau pengelola berkas untuk **memasang aplikasi tidak dikenal**.
3. Tekan **Pasang**. Setiap kali aplikasi dibuka, iMove memeriksa versi baru; tekan **Perbarui** untuk memasang APK
   terbaru di atas versi lama tanpa kehilangan data.

### iPhone (iOS 16 ke atas)

iMove belum ada di App Store, jadi berkas `iMove.ipa` dipasang lewat *sideload* dengan Apple ID biasa (gratis):

1. Pasang [AltStore](https://altstore.io/) atau [Sideloadly](https://sideloadly.io/) di komputer, lalu sambungkan iPhone.
2. Tekan tombol **Unduh iPhone** di atas untuk mengunduh `iMove.ipa` versi terbaru, lalu pasang lewat aplikasi
   tersebut dengan Apple ID Anda.
3. Di iPhone buka **Pengaturan › Umum › VPN & Manajemen Perangkat**, lalu percayai Apple ID itu. Di iOS 16 ke atas,
   nyalakan juga **Pengaturan › Privasi & Keamanan › Mode Pengembang**.

Dengan Apple ID gratis, Apple membatasi masa pakai aplikasi hasil sideload 7 hari; AltStore memperpanjangnya otomatis
saat iPhone dan komputer berada di jaringan yang sama.

### Izin yang diminta

| Izin | Untuk apa |
| --- | --- |
| Lokasi (saat aplikasi dipakai) | Titik awal rute dan navigasi. Lokasi tidak dikirim ke mana pun. |
| Sensor gerak / kompas | Arah panah dan peta yang berputar mengikuti arah jalan. |
| Internet | Video YouTube, citra satelit yang belum tersimpan, dan pemeriksaan pembaruan. Peta jalan Jawa Barat tetap jalan tanpa internet. |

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

## Membangun aplikasi ponsel

Lihat [mobile/README.md](mobile/README.md). Ringkasnya: butuh Node.js 24, Rust dengan target `wasm32-unknown-unknown`,
JDK 21 dan Android SDK untuk APK, serta Mac dengan Xcode untuk iPhone. Installer resmi dibuat oleh workflow
[Rilis ponsel](.github/workflows/rilis-ponsel.yml) setiap ada tag `v*`.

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

## Struktur

```
data/          Isi aplikasi (JSON) yang dipakai bersama prototipe dan aplikasi ponsel
  peta/        Pengaturan wilayah, titik rawan, jaringan jalan, dan daftar sekolah dari OSM
mobile/        Aplikasi Android dan iPhone (Capacitor + MapLibre GL + TypeScript)
inti/          Inti rute dalam Rust (WebAssembly): graf jalan, Dijkstra, petunjuk belokan
prototype/     Prototipe tampilan (Vite + TypeScript tanpa framework)
  src/         Halaman, komponen, gaya (CSS berlapis), dan logika
  scripts/     Pengolah peta, validasi data, pemeriksa privasi
  tests/       Uji unit dan uji end-to-end
docs/          Desain, arsitektur, dan peta jalan
```

Semua teks, soal, rambu, video, dan titik rawan ada di [`data/`](data/README.md), jadi isinya bisa diubah tanpa menyentuh
kode.

## Privasi

Akun iMove (email atau Google) disimpan di Supabase: profil (nama, username, nomor HP, sekolah, kelas) dan lokasi yang
dikirim aplikasi **paling sering sekali per jam, hanya saat peta dipakai**. Aturan database (Row Level Security) membatasi
siapa yang bisa melihat: pengguna sendiri, orang tua yang terhubung lewat username dan kode keluarga, guru di sekolah yang
sama, dan admin. Pendaftaran akun bisa ditutup admin dari [web iMove](https://imove-web.vercel.app); saat ditutup, database
menolak akun baru, termasuk lewat Google. Kontak keluarga, tempat tersimpan, alamat rumah, foto profil, dan citra satelit
offline tetap hanya di perangkat. Video diputar dari YouTube dalam mode privasi (`youtube-nocookie.com`). Skema dan aturan
akses ada di [`supabase/`](supabase/README.md).

## Lisensi dan atribusi

Kode iMove berlisensi [GPL-3.0-or-later](LICENSE). Data peta © kontributor
[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0). Citra satelit: Sentinel-2 cloudless 2016 oleh
[EOX IT Services GmbH](https://s2maps.eu) (data Copernicus Sentinel 2016 yang diolah, CC BY 4.0). Video adalah milik kanal pembuatnya. Daftar lengkap
komponen pihak ketiga ada di [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Rute dihitung otomatis dari data OpenStreetMap, sedangkan titik rawan masih **contoh**. Keduanya perlu dicek langsung di lapangan sebelum dipakai sebagai panduan.
