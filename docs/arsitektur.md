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

1. `npm run peta:unduh` mengambil jalan, sungai, bangunan, dan zebra cross dari Overpass API sesuai `data/peta/pengaturan.json`.
2. `npm run peta` mengubahnya menjadi `dasar.json` yang ringkas, lalu menghitung rute di `rencana-rute.json` dengan
   algoritma Dijkstra di atas jaringan jalan OpenStreetMap.
   - Biaya per meter berbeda per moda. Jalan Raya diberi biaya tinggi supaya rute memilih jalan kampung, dan jalan tol
     tidak boleh dilewati.
   - Bagian rute yang tetap menyusuri Jalan Raya ditandai `waspada` (garis kuning putus-putus).
   - Titik `lewat` memaksa rute menyeberang di zebra cross.

## Tahap 2: aplikasi Windows (C# + WPF)

| Bagian | Rencana |
| --- | --- |
| Runtime | .NET 8 LTS, WPF, pola MVVM (CommunityToolkit.Mvvm) |
| Isi | Membaca folder `data/` yang sama (disalin saat build) |
| Peta | Mapsui dengan data `dasar.json` untuk peta ringkas, ubin OSM untuk peta detail |
| Video | WebView2 untuk YouTube, `MediaElement` untuk MP4 lokal di folder `video/` |
| Gaya | Token dari `token.css` menjadi `ResourceDictionary`, huruf dibundel sebagai resource |
| Installer | Wizard per pengguna (tanpa hak admin) ke `%LOCALAPPDATA%\Programs\iMove`, shortcut Start Menu dan desktop, terdaftar di Apps & features |
| Uninstaller | Menghapus berkas, shortcut, dan entri registri. Data pengguna hanya dihapus kalau dicentang |
| Pembaruan | Velopack: cek GitHub Releases saat aplikasi dibuka, unduh paket delta di latar belakang, verifikasi SHA-256, lalu tombol "Mulai ulang sekarang" tanpa menjalankan installer lagi |
| Rilis | GitHub Actions membangun di `windows-latest` dari tag `v*`, build deterministik tanpa PDB dan tanpa path lokal, lalu mengunggah setup, paket pembaruan, dan `SHA256SUMS.txt` |
