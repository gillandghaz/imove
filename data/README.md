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
| `peta/tempat/*.json`, `peta/tempat-jabar.json` | Semua tempat se-Jawa Barat (sekolah, minimarket, warung, restoran, masjid, kesehatan, bank, SPBU, kantor, halte, kampung, dan lainnya) dalam ubin 0,05° dengan kunci yang sama seperti ubin jalan; aplikasi hanya memuat ubin yang terlihat. Tempat di kotak `pengaturan.json` tidak diulang (sudah ada di `poi.json` dan `sekolah.json`). Format entri: nama, indeks jenis (`jenis` di `tempat-jabar.json`), lintang×1e5 dan bujur×1e5 dikurangi pojok ubin, indeks wilayah (`w`), alamat, sumber (0 OSM, 1 Overture), id sekolah. Hasil olahan otomatis, lihat di bawah. |
| `peta/sekolah-jabar.json` | Semua sekolah se-Jawa Barat (SD/MI, SMP/MTs, SMA/SMK/MA, SLB, TK/PAUD/RA, pesantren, perguruan tinggi) untuk mencari sekolah dari mana pun: id, nama, jenjang, posisi, kecamatan dan kabupaten/kota. Id sekolah sekitar Caringin sama dengan `sekolah.json`. Hasil olahan otomatis. |
| `peta/tempat-penting.json` | Tempat penting se-Jawa Barat (rumah sakit, puskesmas, stasiun, terminal, pasar, mal, kantor pemerintahan, polisi, SPBU, wisata) yang bisa dicari dari mana pun. Hasil olahan otomatis. |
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
5. Tempat se-Jawa Barat (`peta/tempat/`, `sekolah-jabar.json`, `tempat-penting.json`), dari folder `prototype`:
   ```
   npm run peta:unduh-jabar
   mkdir -p .cache/overture .cache/bps-batas
   ../.venv-overture/Scripts/overturemaps download --bbox=106.3,-7.95,108.9,-5.75 -f geoparquet -t place -o .cache/overture/place-jabar.parquet
   curl -L -o .cache/bps-batas/idn_admin_boundaries.shp.zip https://data.humdata.org/dataset/84a1d98a-790b-4d66-9d14-bbfa48500802/resource/1a450d45-ab6c-40d2-a5fe-63ef8a4ccec6/download/idn_admin_boundaries.shp.zip
   ../.venv-overture/Scripts/pip install osmium pyshp
   ../.venv-overture/Scripts/python scripts/ekstrak-tempat-jabar.py
   node --max-old-space-size=8192 scripts/bangun-tempat-jabar.mjs
   ```
   Overture dan batas wilayah BPS (OCHA COD-AB Indonesia) boleh dilewati; tanpa keduanya hanya OpenStreetMap yang
   dipakai dan nama kecamatan diambil dari batas OSM. Sekolah yang sama dari beberapa sumber hanya disimpan sekali.

Data peta © kontributor OpenStreetMap, lisensi ODbL 1.0. Data tempat sebagian dari Overture Maps Foundation, lisensi CDLA Permissive 2.0. Nama desa/kecamatan untuk tempat se-Jawa Barat dari batas wilayah BPS (OCHA COD-AB, CC BY-IGO 3.0).
