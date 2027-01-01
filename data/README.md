# Isi aplikasi

Folder ini berisi semua isi iMove dalam bentuk JSON. Prototipe dan aplikasi final membaca berkas yang sama, jadi
mengubah isi tidak perlu menyentuh kode. Setelah mengubah, jalankan `npm run cek-data` di folder `prototype`.

| Berkas | Isi |
| --- | --- |
| `video.json` | Topik dan daftar video. `sumber.jenis` bisa `youtube` (butuh internet) atau `berkas` (MP4 lokal). Durasi dalam detik. |
| `panduan.json` | Bab Panduan Lalu Lintas: langkah berurutan, hal yang perlu diingat, dan dasar aturannya. |
| `rambu.json` | Kategori dan daftar rambu. `simbol` harus sudah digambar di `prototype/src/rambu/gambar.ts`. |
| `kuis.json` | Bank soal. `benar` adalah indeks pilihan yang benar, mulai dari 0. |
| `doa.json` | Doa perjalanan: teks Arab, bacaan latin, arti, dan sumber. |
| `darurat.json` | Nomor darurat dan langkah saat melihat kecelakaan. |
| `tips.json` | Pengingat harian di Beranda, tampil bergiliran satu per hari. |
| `proyek.json` | Teks tentang Community Project di halaman Lainnya. |
| `peta/pengaturan.json` | Wilayah peta: relasi kecamatan di OSM, pusat, dan kotak batas unduhan. |
| `peta/sekolah-tambahan.json` | Sekolah yang belum ada di OpenStreetMap, misalnya MILBoS. Posisi dari data sekolah resmi dan perlu dicek ulang. |
| `peta/titik.json` | Titik rawan: tingkat (`bahaya` atau `waspada`), masalah, saran, dan moda yang terdampak. |
| `peta/tempat.json` | Daftar tempat untuk pencarian alamat: jalan bernama, desa, kampung, perumahan, dan fasilitas. Hasil olahan otomatis. |
| `peta/wilayah.json` | Batas desa/kelurahan, kecamatan, dan kabupaten/kota (disederhanakan) beserta kode pos, untuk alamat lengkap. Hasil olahan otomatis. |
| `peta/fasilitas.json` | Fasilitas umum dari OSM: tempat ibadah, kesehatan, polisi, pasar, SPBU, dan halte. Hasil olahan otomatis. |
| `peta/jaringan.json`, `peta/sekolah.json` | Hasil olahan otomatis dari OSM, jangan diedit manual. Jalankan `npm run peta`. |

## Mengganti wilayah atau memperbarui data

1. Untuk wilayah lain, ganti `relasiOsm`, `pusat`, dan `batas` di `peta/pengaturan.json`. Nomor relasi bisa dicari di
   [openstreetmap.org](https://www.openstreetmap.org).
2. Jalankan `npm run peta:unduh` lalu `npm run peta` di folder `prototype`.
3. Sekolah yang belum ada atau salah letak sebaiknya diperbaiki langsung di OpenStreetMap, supaya ikut bermanfaat
   bagi orang lain, lalu unduh ulang.

Data peta © kontributor OpenStreetMap, lisensi ODbL 1.0.
