# Catatan perubahan

Semua perubahan penting dicatat di sini. Formatnya mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/)
dan versinya mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Belum dirilis]

## [0.2.2] - 2027-02-01

### Ditambahkan

- Pembaruan langsung di dalam aplikasi Android: APK baru diunduh dengan bilah kemajuan, diperiksa SHA-256-nya, lalu dipasang tanpa membuka browser. Di Android 12 ke atas, setelah izin pertama, pembaruan berikutnya bisa terpasang tanpa konfirmasi.
- Masuk dengan Google di Android dan iPhone.

## [0.2.1] - 2027-01-29

### Diubah

- Login kini memakai Firebase Authentication (email + kata sandi, atau Google langsung di ponsel); data tetap di Supabase.
- Pendaftaran yang ditutup admin dijaga oleh fungsi server di web iMove: akun baru, termasuk akun Google, langsung ditolak dan dihapus.

## [0.2.0] - 2027-01-27

### Ditambahkan

- Akun iMove: masuk atau daftar dengan email dan kata sandi, atau langsung dengan Google. Pembaruan diperiksa dulu sebelum masuk.
- Formulir profil tiga langkah (peran, data diri, sekolah) yang dilanjutkan dari langkah terakhir bila aplikasi ditutup di tengah jalan.
- Sapaan setelah masuk dan tur singkat untuk akun baru: layar meredup, bagian penting disorot dengan panah dan pesan.
- Rute ke mana saja di Jawa Barat, dengan titik berangkat dan tujuan yang bisa dipilih sendiri (cari, pilih di peta, lokasi saya).
- Tempat tersimpan, alamat rumah, dan pintasan Rumah, Sekolahku, serta Pulang ke rumah. Hanya sekolah pilihan di profil yang disorot di peta.
- Lebih dari 300 ribu tempat dan 34 ribu sekolah se-Jawa Barat (OpenStreetMap dan Overture Maps) yang dimuat sesuai area peta.
- Lokasi dikirim paling sering sekali per jam saat peta dipakai, dan disimpan dulu bila sedang offline, untuk web orang tua dan sekolah.
- Kode keluarga di Profil untuk menghubungkan akun siswa dengan orang tua di web iMove.

### Diperbaiki

- Pesan "Rute hanya tersedia di Provinsi Jawa Barat" tidak lagi muncul untuk titik di Jawa Barat; bila lokasi di luar Jawa Barat, aplikasi meminta titik berangkat.
- Tombol bulat Darurat kini tepat di tengah lekukan garis menu pada semua ukuran teks, dan isi halaman tidak lagi tertutup tombol itu.

### Diubah

- Prototipe web tidak lagi diterbitkan di GitHub Pages. Web untuk orang tua, sekolah, dan admin kini ada di https://imove-web.vercel.app.

## [0.1.0] - 2027-01-20

### Ditambahkan

- Aplikasi ponsel iMove untuk Android dan iPhone, dengan installer APK dan IPA di setiap rilis.
- Peta seperti peta pada umumnya: pilih tempat lalu kamera mendekat dan hanya tempat itu yang disorot, tombol Rute dan Mulai, navigasi dengan panah biru dan peta yang berputar mengikuti arah jalan.
- Peta Jalan dan Satelit lewat tombol Lapisan, keduanya bisa dipakai offline (unduh area satelit yang terlihat).
- Profil dengan nama dan foto, dibuka dari avatar di Beranda atau baris paling atas di Lainnya.
- Inti rute dalam Rust (WebAssembly) yang hingga 2,7 kali lebih cepat, dengan hasil yang sama persis dengan versi sebelumnya.
- Video keempat untuk topik Memahami Rambu.

- Peta ringkas kini bisa diperkecil sampai seluruh Indonesia: Sumatra, Kalimantan, Sulawesi, Bali, Nusa Tenggara, dan pulau lain ikut tergambar.
- Label nama di peta ringkas seperti di peta detail: laut, pulau, provinsi, kabupaten/kota, kecamatan, desa, kampung, perumahan, sekolah, toko, dan nama jalan, muncul sesuai zoom tanpa saling menumpuk.
- Peta ringkas bergaya peta jalan: laut biru dengan bentuk pulau dari garis pantai, danau, waduk, dan sungai biru, jalan kecil putih bergaris tepi, jalan raya kuning, dan jalan tol oranye. Lebar jalan mengikuti zoom.
- Rute untuk seluruh Jawa Barat: jalan se-provinsi dipecah menjadi ubin 0,05° yang dimuat hanya bila dibutuhkan, ditambah jaringan jalan utama untuk rute antarkota.
- Peta selalu dibuka dalam mode Ringkas supaya ringan; saat jauh hanya jalan utama yang digambar, saat dekat hanya ubin yang terlihat.
- Navigasi realtime: posisi GPS diikuti di peta, petunjuk belokan berikutnya dengan jarak, suara berbahasa Indonesia, layar tetap menyala, rute dihitung ulang saat keluar jalur, dan mode Simulasi untuk mencoba tanpa berjalan.
- Hampir 4.800 tempat usaha di sekitar Caringin (minimarket seperti Indomaret dan Alfamart, warung dan restoran, penginapan, bank dan ATM, bengkel, kantor layanan, perumahan, dan lainnya) dari OpenStreetMap dan Overture Maps, tanpa duplikat, bisa dicari dan tampil sebagai titik berwarna saat peta diperbesar.
- Tempat tersimpan: simpan titik mana saja dengan nama dan detail alamat (blok, nomor rumah, RT/RW). Hanya disimpan di perangkat, muncul paling atas di pencarian.
- Pencarian nama tempat, kecamatan, dan kabupaten/kota se-Jawa Barat, lengkap dengan alamatnya.
- 16 MTs resmi di Kec. Caringin yang belum ada di OpenStreetMap kini bisa dicari, dengan tanda "lokasi belum dipetakan".

### Diperbaiki

- Kode pos yang salah di OpenStreetMap (Desa Caringin, Desa Ciawi, Kelurahan Cisarua) diganti kode pos kecamatannya.
- Ubin jalan tanpa zebra cross atau lampu lalu lintas tidak lagi berisi data kosong yang rusak.
- Titik di jalan kecil yang terputus kini menempel ke jaringan jalan utama sehingga rute tetap ditemukan.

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
