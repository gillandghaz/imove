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
   - `kecamatan.json`: garis batas Kecamatan Caringin.
   - `sekolah.json`: sekolah bernama beserta jenjang (SMP/MTs, SMA/SMK/MA, SD/MI), jarak ke Jalan Raya, dan apakah
     berada di dalam batas Kecamatan Caringin. Sekolah dari `sekolah-tambahan.json` ikut digabungkan, sekolah dari
     `sekolah-belum-dipetakan.json` ditandai belum dipetakan (bisa dicari, tidak bisa dirutekan).
   - `tempat.json`, `wilayah.json`, `jabar.json`: nama jalan, desa, kampung, dan batas wilayah untuk pencarian dan alamat
     lengkap. Kode pos yang dua angka depannya tidak cocok dengan kabupatennya diganti kode pos kecamatannya.
3. `npm run peta:poi` menggabungkan semua tempat bernama dari OpenStreetMap (`osm-semua.json`) dan Overture Maps Places
   (keyakinan ≥ 0,55) menjadi `poi.json`. Kategori diambil dari tag atau taksonomi sumber lalu dikoreksi dari nama
   ("Apotek …" pasti kesehatan). Tempat dengan nama mirip dalam 80 m dianggap sama dan OpenStreetMap diutamakan. Sekolah
   tidak diambil dari sini. Di aplikasi, `poi.json` dimuat belakangan dan digambar sebagai titik kanvas mulai zoom 16.

## Jalan se-Jawa Barat dalam ubin

1. `npm run peta:unduh-jabar` mengunduh ekstrak OpenStreetMap Pulau Jawa dari Geofabrik (±900 MB).
2. `npm run peta:ekstrak-jabar` (Python + pyosmium) mengambil jalan, sungai, zebra cross, dan lampu lalu lintas di
   kotak Jawa Barat ke `.cache/jabar/jalan.ndjson`. Lokasi node disimpan di berkas sementara supaya hemat memori.
3. `npm run peta:jabar` menyusun:
   - `ubin/<i>_<j>.json`: semua jalan di satu ubin 0,05° (±5,5 km), `i` dan `j` = floor(derajat / 0,05). Ruas
     dipecah di setiap simpang, simpang diberi nomor global, koordinat ditulis selisih (delta) bilangan bulat ×1e5
     dan disederhanakan Douglas-Peucker 2 m. Jalan dibuang bila kedua ujungnya di luar kabupaten/kota Jawa Barat.
   - `utama.json`: jalan trunk sampai tertiary se-Jawa Barat; ruas yang berurutan tanpa cabang digabung.
   - `ikhtisar.json`: jalan utama yang disederhanakan 40 m, untuk peta ringkas saat jauh.
   - `daratan.json`: bentuk pulau dari garis pantai (potongan disambung menjadi cincin, dipotong ke kotak sekitar
     Jawa Barat) dan danau/waduk lebih dari ±300 m. Perairan yang lebih kecil ikut ubinnya.
   - `ubin.json`: daftar ubin yang ada.
4. `npm run peta:pulau` menyusun `pulau.json`: pulau-pulau di luar Jawa dari poligon daratan sederhana OSM
   (disederhanakan ±1 km), hanya dimuat saat peta diperkecil di bawah zoom 10.

Label nama di peta ringkas (`src/peta/label.ts`) digambar di satu kanvas: nama laut dan pulau, provinsi, kabupaten/kota,
kecamatan, desa, kampung, perumahan, sekolah, toko, dan nama jalan yang ditulis mengikuti potongan jalan terpanjang
yang terlihat. Setiap jenis punya zoom minimum dan prioritas; label yang bertabrakan dilewati, dan nama jalan yang sama
tidak diulang dalam 260 piksel.

Berkas-berkas ini tidak dibundel: Vite menyalinnya ke `dist/peta/` dan aplikasi mengambilnya dengan `fetch` hanya bila
dibutuhkan (`src/peta/ubin.ts`). Peta selalu dibuka dalam mode **Ringkas**, bergaya peta jalan: latar laut biru, daratan terang, jalan kecil putih bergaris tepi abu-abu, jalan raya kuning, jalan tol oranye, sungai dan danau biru. Lebar jalan mengikuti zoom, dan garis tepi semua jalan ada di lapisan kanvas tersendiri di bawah isi jalan supaya sambungan antarubin menyatu. di bawah zoom 13,5 hanya `ikhtisar.json`
yang digambar, di atasnya hanya ubin yang terlihat. Ubin yang sudah dimuat disimpan di memori.

Untuk rute, `JaringanJabar` memilih ubin:

- **Rute dekat** (paling banyak 12 ubin di antara kedua titik): semua jalan di ubin-ubin itu.
- **Rute jauh**: `utama.json` ditambah semua jalan dalam ±2 km dari titik berangkat dan tujuan (bila gagal, ±5 km).
  Karena nomor simpang global sama, jalan kampung di sekitar titik tersambung ke jalan utama. Ruas jalan utama tidak
  dirapatkan dan tidak dipakai untuk menempelkan titik, supaya graf tetap ringan.

## Pencarian rute di perangkat

Selain mencari jalur, `cariRute` menyusun **petunjuk arah**: ruas yang berurutan digabung bila nama atau kelas jalannya sama
dan belokannya kurang dari 40°, belokan dihitung dari arah 20 m terakhir dan 20 m pertama, lalu diberi label lurus,
belok kiri, belok kanan, masuk Jalan Raya, menyeberang (dengan atau tanpa zebra cross), dan tiba.


`src/peta/rute.ts` membangun graf dari ubin yang digabung lalu mencari rute dengan Dijkstra (antrean prioritas biner).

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

## Tahap 2a: versi awal aplikasi Windows (sekarang)

```
prototype/dist ──► publish/web/ ──► WebView2 (https://imove.example/) di jendela WPF
```

- `app/` adalah jendela WPF (.NET 10, self-contained win-x64) berisi satu kontrol WebView2. Folder `web/` di samping
  `iMove.exe` dipetakan ke alamat tiruan `https://imove.example/` (`SetVirtualHostNameToFolderMapping`), jadi `fetch`
  ubin peta, router hash, dan `localStorage` berjalan seperti di browser tanpa server lokal.
- Data WebView2 (termasuk `localStorage`) disimpan di `%LOCALAPPDATA%\iMove\WebView2`, terpisah dari folder program.
- Tautan ke luar dibuka di browser bawaan Windows. Hanya `http`, `https`, dan `tel` yang diteruskan.
- `installer/imove.iss` (Inno Setup) memasang per pengguna ke `%LOCALAPPDATA%\Programs\iMove` tanpa hak admin, membuat
  shortcut, mendaftar di Settings › Apps, memberi tahu bila WebView2 Runtime tidak ada, dan meminta aplikasi ditutup
  (lewat mutex bernama) sebelum memperbarui atau melepas. Uninstaller bertanya dulu sebelum menghapus data pengguna.
- **Pembaruan otomatis (Velopack).** Installer berisi paket portable Velopack: `iMove.exe` kecil sebagai peluncur,
  `Update.exe`, dan aplikasinya di `current\`. Saat dibuka, `Pembaruan.cs` mengecek `releases.win.json` di pra-rilis
  GitHub terbaru (atau folder/alamat di `IMOVE_SUMBER_PEMBARUAN`), mengunduh paket delta bila ada, memeriksa SHA-256,
  dan menampilkan bilah **Mulai ulang sekarang**. Pembaruan yang sudah diunduh juga dipasang otomatis saat iMove dibuka
  lagi. Setelah diperbarui, versi di Settings › Apps disamakan. Uninstaller menghapus folder `current\` dan `packages\`
  milik Velopack juga.
- **Rilis.** Tag `v*` membangun ulang, mengambil rilis sebelumnya supaya `vpk pack` bisa membuat paket delta, lalu
  menerbitkan pra-rilis berisi installer, `SHA256SUMS.txt`, `releases.win.json`, dan paket `.nupkg`.

## Tahap 2: aplikasi Windows (C# + WPF)

| Bagian | Rencana |
| --- | --- |
| Runtime | .NET 10 LTS (.NET 8 berhenti didukung 10 November 2026), WPF, pola MVVM (CommunityToolkit.Mvvm) |
| Isi | Membaca folder `data/` yang sama (disalin saat build) |
| Peta | Mapsui dengan ubin jalan (`data/peta/ubin/`) untuk peta ringkas dan pencarian rute (logika `rute.ts` dipindahkan ke C#), ubin OSM untuk peta detail |
| Video | WebView2 untuk YouTube, `MediaElement` untuk MP4 lokal di folder `video/` |
| Gaya | Token dari `token.css` menjadi `ResourceDictionary`, huruf dibundel sebagai resource |
| Installer | Wizard per pengguna (tanpa hak admin) ke `%LOCALAPPDATA%\Programs\iMove`, shortcut Start Menu dan desktop, terdaftar di Apps & features |
| Uninstaller | Menghapus berkas, shortcut, dan entri registri. Data pengguna hanya dihapus kalau dicentang |
| Pembaruan | Velopack: cek GitHub Releases saat aplikasi dibuka, unduh paket delta di latar belakang, verifikasi SHA-256, lalu tombol "Mulai ulang sekarang" tanpa menjalankan installer lagi |
| Rilis | GitHub Actions membangun di `windows-latest` dari tag `v*`, build deterministik tanpa PDB dan tanpa path lokal, lalu mengunggah setup, paket pembaruan, dan `SHA256SUMS.txt` |
