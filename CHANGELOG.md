# Catatan perubahan

Semua perubahan penting dicatat di sini. Formatnya mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/)
dan versinya mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Belum dirilis]

### Diubah

- Peta Aman memakai alur seperti Google Maps: pencarian tempat dengan saran otomatis (sekolah, jalan, desa, kampung, fasilitas; mengerti singkatan, angka Romawi, dan salah ketik), kartu tempat dengan alamat lengkap sampai kode pos, kolom Dari/Ke dengan Lokasi saya dan Pilih di peta, tombol tukar, pin yang dijatuhkan, dan pratinjau langkah. Semua berjalan offline.
- Desain minimalis yang memakai seluruh layar: Beranda menjadi dasbor satu layar, Edukasi per kolom topik, Panduan dua panel dengan video terkait, dan Kuis dengan ringkasan.
- Peta Aman menjadi satu layar penuh dengan alur seperti aplikasi peta: cari sekolah, kartu sekolah, Rute ke sini, petunjuk arah langkah demi langkah, serta alat berupa ikon (lapisan, lokasi saya, seluruh wilayah, keterangan).
- Peta detail memakai ubin OpenStreetMap (CARTO kini butuh kunci API) dan menampilkan fasilitas umum.

### Diperbaiki

- Dialog Darurat dibagi tiga kolom sama tinggi (nomor darurat, langkah saat melihat kecelakaan, kontak keluarga); daftar kontak bergulir sendiri bila panjang.
- Geometri bagian pertama rute ikut berubah saat segmen digabung, sehingga belokan pertama bisa tidak terdeteksi.

### Diubah (sebelumnya)

- Navigasi kembali ke rel tiang lampu lalu lintas di kiri.
- Peta diperluas ke daerah sekitar Kecamatan Caringin (439 sekolah) dan menambahkan MILBoS (MTs dan MA) yang belum ada di OpenStreetMap. Ada saklar "Hanya Kecamatan Caringin".
- Desain baru: Tema Rambu Jalan. Semua permukaan berupa pelat rambu, warna mengikuti arti rambu di Indonesia, navigasi berupa papan portal, dan tata letak simetris di semua halaman.
- Peta Aman mencakup seluruh Kecamatan Caringin dengan 73 sekolah dan filter jenjang. Rute dihitung langsung di perangkat dari titik berangkat yang dipilih pengguna, lengkap dengan tanda penyeberangan Jalan Raya.

### Ditambahkan

- Prototipe tampilan tahap 1: Beranda, Peta Aman, Edukasi, Lainnya, Panduan Lalu Lintas, Kamus Rambu, Kuis Seru, Doa
  Perjalanan, dan dialog Darurat.
- Peta sekitar Caringin dari data OpenStreetMap dengan rute yang dihitung otomatis per moda (pejalan kaki dan pesepeda).
- Isi awal: 15 video, 20 rambu, 24 soal kuis, 7 bab panduan, 4 doa, 10 pengingat, dan nomor darurat nasional.
- Pengaturan ukuran teks, tema terang/gelap, dan kurangi gerak.
- CI: format, lint, typecheck, uji unit, uji end-to-end dengan axe, validasi data, pemeriksa privasi, CodeQL, dan
  penerbitan prototipe ke GitHub Pages.
