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
| `peta/poi.json` | Tempat usaha dan tempat lain (warung, minimarket, restoran, penginapan, kantor, bengkel, perumahan). Format entri: nama, indeks kategori, lintang×1e5, bujur×1e5, indeks desa, alamat, sumber (0 OSM, 1 Overture). Hasil olahan otomatis (`npm run peta:poi`). |
| `peta/jabar.json` | Batas kabupaten/kecamatan dan nama tempat se-Jawa Barat, hanya untuk pencarian dan alamat. Hasil olahan otomatis. |
| `peta/sekolah-belum-dipetakan.json` | Sekolah resmi (dengan NPSN) yang lokasinya belum ada di OpenStreetMap. Bisa dicari, tetapi belum bisa dirutekan. |
| `peta/ubin/*.json`, `peta/ubin.json`, `peta/utama.json`, `peta/ikhtisar.json` | Jalan se-Jawa Barat dalam ubin 0,05°, jalan utama untuk rute jauh, dan ikhtisar untuk peta ringkas. Hasil olahan otomatis (`npm run peta:unduh-jabar`, `peta:ekstrak-jabar`, `peta:jabar`). |
| `peta/daratan.json` | Bentuk pulau (dari garis pantai OSM) dan danau/waduk besar untuk peta ringkas. Hasil olahan otomatis (`npm run peta:jabar`). |
| `peta/pulau.json` | Pulau-pulau di luar Jawa (sangat disederhanakan) untuk peta yang diperkecil. Hasil olahan otomatis (`npm run peta:pulau`). |
| `peta/kecamatan.json` | Garis batas Kecamatan Caringin. |
| `peta/sekolah.json` | Hasil olahan otomatis dari OSM, jangan diedit manual. Jalankan `npm run peta`. |

## Mengganti wilayah atau memperbarui data

1. Untuk wilayah lain, ganti `relasiOsm`, `pusat`, dan `batas` di `peta/pengaturan.json`. Nomor relasi bisa dicari di
   [openstreetmap.org](https://www.openstreetmap.org).
2. Jalankan `npm run peta:unduh` lalu `npm run peta` di folder `prototype`.
3. Tempat dari Overture Maps (opsional) diunduh dengan alat Python resmi, lalu jalankan `npm run peta:poi`:
   ```
   py -m venv .venv-overture
   .venv-overture/Scripts/pip install overturemaps
   .venv-overture/Scripts/overturemaps download --bbox=<barat>,<selatan>,<timur>,<utara> -f geojson -t place -o prototype/.cache/overture-place.geojson
   ```
   Kotak batasnya sama dengan `batas` di `peta/pengaturan.json` (urutan di sana: selatan, barat, utara, timur).
4. Sekolah yang belum ada atau salah letak sebaiknya diperbaiki langsung di OpenStreetMap, supaya ikut bermanfaat
   bagi orang lain, lalu unduh ulang.

Data peta © kontributor OpenStreetMap, lisensi ODbL 1.0. Data tempat sebagian dari Overture Maps Foundation, lisensi CDLA Permissive 2.0.
