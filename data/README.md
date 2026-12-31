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
| `peta/pengaturan.json` | Pusat peta, batas unduhan OSM, dan letak sekolah. |
| `peta/rencana-rute.json` | Titik awal, titik lewat, dan tujuan setiap rute. |
| `peta/titik.json` | Titik rawan: tingkat (`bahaya` atau `waspada`), masalah, saran, dan moda yang terdampak. |
| `peta/dasar.json`, `peta/rute.json` | Hasil olahan otomatis, jangan diedit manual. Jalankan `npm run peta`. |

## Mengganti lokasi sekolah

1. Ubah `sekolah.posisi` (dan bila perlu `pusat` serta `batas`) di `peta/pengaturan.json`.
2. Sesuaikan titik di `peta/rencana-rute.json` dan `peta/titik.json`.
3. Jalankan `npm run peta:unduh` lalu `npm run peta` di folder `prototype`.

Data peta © kontributor OpenStreetMap, lisensi ODbL 1.0.
