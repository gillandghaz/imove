# Arsitektur

## Tahap 1: prototipe

```
data/*.json ──► prototype/src/data ──► halaman/*.ts ──► DOM
                          ▲
data/peta/*.json ─────────┘      (dimuat saat halaman Peta dibuka)
```

- **Tanpa framework.** Setiap halaman adalah fungsi `tampil(wadah, param)` yang mengisi elemen dan mengembalikan fungsi
  pembersih. Router berbasis hash (`#/peta`, `#/panduan/sepeda`) sehingga bisa jalan dari berkas lokal maupun GitHub
  Pages.
- **HTML aman.** Semua teks disisipkan lewat tagged template `html` yang meng-escape nilai. HTML mentah hanya untuk SVG
  buatan sendiri.
- **Penyimpanan** memakai `localStorage` lewat kelas `Simpanan` yang bertipe dan tahan data rusak.
- **Offline.** Semua isi, huruf, dan peta ringkas dibundel saat build. Yang butuh internet hanya video YouTube, gambar
  sampul video, dan ubin peta Detail.

## Pengolahan peta

1. `npm run peta:unduh` mengambil data OpenStreetMap untuk wilayah di `data/peta/pengaturan.json` (Kecamatan
   Caringin dan sekitarnya ±3 km): jalan, sungai, zebra cross, lampu lalu lintas, kantor polisi, semua sekolah, dan garis batas.
2. `npm run peta` mengolahnya menjadi:
   - `jaringan.json`: ruas jalan yang dipecah di setiap simpang, dengan kelas jalan (raya, tol, sedang, kecil,
     setapak). Koordinat disimpan sebagai bilangan bulat derajat × 100000 supaya berkas kecil (±470 KB setelah gzip).
   - `sekolah.json`: sekolah bernama beserta jenjang (SMP/MTs, SMA/SMK/MA, SD/MI), jarak ke Jalan Raya, dan apakah
     berada di dalam batas Kecamatan Caringin. Sekolah dari `sekolah-tambahan.json` ikut digabungkan, sekolah dari
     `sekolah-belum-dipetakan.json` ditandai belum dipetakan (bisa dicari, tidak bisa dirutekan).
   - `tempat.json`, `wilayah.json`, `jabar.json`: nama jalan, desa, kampung, dan batas wilayah untuk pencarian dan alamat
     lengkap. Kode pos yang dua angka depannya tidak cocok dengan kabupatennya diganti kode pos kecamatannya.
3. `npm run peta:poi` menggabungkan semua tempat bernama dari OpenStreetMap (`osm-semua.json`) dan Overture Maps Places
   (keyakinan ≥ 0,55) menjadi `poi.json`. Kategori diambil dari tag atau taksonomi sumber lalu dikoreksi dari nama
   ("Apotek …" pasti kesehatan). Tempat dengan nama mirip dalam 80 m dianggap sama dan OpenStreetMap diutamakan. Sekolah
   tidak diambil dari sini. Di aplikasi, `poi.json` dimuat belakangan dan digambar sebagai titik kanvas mulai zoom 16.

## Pencarian rute di perangkat

Selain mencari jalur, `cariRute` menyusun **petunjuk arah**: ruas yang berurutan digabung bila nama atau kelas jalannya sama
dan belokannya kurang dari 40°, belokan dihitung dari arah 20 m terakhir dan 20 m pertama, lalu diberi label lurus,
belok kiri, belok kanan, masuk Jalan Raya, menyeberang (dengan atau tanpa zebra cross), dan tiba.


`src/peta/rute.ts` membangun graf dari `jaringan.json` lalu mencari rute dengan Dijkstra (antrean prioritas biner).

- Titik berangkat dan sekolah ditempelkan ke titik jalan terdekat. Geometri dirapatkan tiap 25 m supaya tempelannya
  tepat.
- Biaya per meter berbeda per moda. Jalan Raya diberi biaya tinggi supaya rute memilih jalan kampung, jalan tol tidak
  boleh dilewati, dan pesepeda tidak lewat tangga atau melawan arah jalan satu arah.
- Simpang di Jalan Raya yang dilewati lurus dihitung sebagai penyeberangan. Bila tidak ada zebra cross dalam 50 m,
  ditandai merah. Titik masuk atau keluar Jalan Raya ditandai kuning.

## Navigasi realtime

`src/peta/navigasi.ts` tidak menyentuh tampilan sehingga mudah diuji. Setiap posisi GPS (`watchPosition`) diproyeksikan
ke garis rute dalam koordinat datar lokal (meter): hasilnya jarak yang sudah ditempuh, simpangan dari rute, petunjuk
berikutnya, jarak ke belokan, dan sisa jarak. Lebih dari 40 m dari rute dua kali berturut-turut berarti keluar jalur dan
rute dihitung ulang dari posisi sekarang; kurang dari 25 m dari tujuan berarti tiba. Petunjuk dibacakan dengan
`speechSynthesis` (id-ID) dan layar dijaga tetap menyala dengan Wake Lock bila didukung. Mode Simulasi menggerakkan
posisi di sepanjang rute dengan kecepatan berjalan atau bersepeda untuk mencoba tanpa GPS.

## Tempat tersimpan

Pengguna bisa menyimpan titik mana saja dengan nama dan detail alamat (blok, nomor, RT/RW) karena data terbuka hampir
tidak pernah memuat nomor rumah. Data ini hanya ada di `localStorage` (`tempatKu`), tidak pernah dikirim, dan selalu
didahulukan di pencarian.

## Tahap 2: aplikasi Windows (C# + WPF)

| Bagian | Rencana |
| --- | --- |
| Runtime | .NET 8 LTS, WPF, pola MVVM (CommunityToolkit.Mvvm) |
| Isi | Membaca folder `data/` yang sama (disalin saat build) |
| Peta | Mapsui dengan `jaringan.json` untuk peta ringkas dan pencarian rute (logika `rute.ts` dipindahkan ke C#), ubin OSM untuk peta detail |
| Video | WebView2 untuk YouTube, `MediaElement` untuk MP4 lokal di folder `video/` |
| Gaya | Token dari `token.css` menjadi `ResourceDictionary`, huruf dibundel sebagai resource |
| Installer | Wizard per pengguna (tanpa hak admin) ke `%LOCALAPPDATA%\Programs\iMove`, shortcut Start Menu dan desktop, terdaftar di Apps & features |
| Uninstaller | Menghapus berkas, shortcut, dan entri registri. Data pengguna hanya dihapus kalau dicentang |
| Pembaruan | Velopack: cek GitHub Releases saat aplikasi dibuka, unduh paket delta di latar belakang, verifikasi SHA-256, lalu tombol "Mulai ulang sekarang" tanpa menjalankan installer lagi |
| Rilis | GitHub Actions membangun di `windows-latest` dari tag `v*`, build deterministik tanpa PDB dan tanpa path lokal, lalu mengunggah setup, paket pembaruan, dan `SHA256SUMS.txt` |
