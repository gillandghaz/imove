# iMove Mobile (Android dan iPhone)

Aplikasi ponsel iMove. Satu kode untuk Android dan iPhone dengan [Capacitor](https://capacitorjs.com/), peta
[MapLibre GL](https://maplibre.org/) yang digambar GPU, dan inti perhitungan rute dalam **Rust** yang dikompilasi ke
WebAssembly.

## Arsitektur

| Bagian                   | Isi                                                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/aplikasi.ts`        | Kerangka: empat tab dengan tumpukan halaman masing-masing, Darurat di tengah, tombol kembali Android, pembaruan.                                                             |
| `src/layar/isi.ts`       | Beranda, Edukasi, Panduan, Kamus Rambu, Kuis, Doa, Lainnya (dengan Pengaturan), Kontak, lembar Darurat.                                                                      |
| `src/peta/layar-peta.ts` | Peta seperti Google Maps: cari, pilih tempat (kamera terbang mendekat, hanya tempat itu yang disorot sampai kartu ditutup), **Rute** dan **Mulai**, petunjuk arah, navigasi. |
| `src/peta/gaya-peta.ts`  | Gaya peta jalan (terang dan gelap), lebar jalan mengikuti zoom, label jalan mengikuti alur jalan.                                                                            |
| `src/peta/lokasi.ts`     | GPS dan kompas; arah dari GPS saat bergerak, dari kompas saat diam, dihaluskan.                                                                                              |
| `src/inti/pekerja.ts`    | Web Worker: rute (inti Rust), data jalan untuk peta, nama jalan. Utas tampilan tidak pernah menunggu.                                                                        |
| `../inti/`               | Inti Rust: graf jalan dari ubin, Dijkstra, petunjuk belokan, penyeberangan Jalan Raya.                                                                                       |
| `../prototype/src/peta/` | Pencarian, alamat, dan perhitungan navigasi yang dipakai bersama prototipe web.                                                                                              |

Aturan navigasi tab: fitur selalu dibuka di tab yang sedang aktif (tidak pernah pindah tab sendiri), pindah tab
menyimpan posisi, menekan tab yang aktif kembali ke halaman awalnya, dan Darurat hanya membuka lembar di atas
halaman.

Navigasi: peta berputar mengikuti arah gerak (atas = arah jalan), kamera miring dan mengikuti, panah biru di posisi
pengguna, kompas untuk berganti ke utara di atas, tombol **Pusatkan** muncul bila peta digeser. Keluar jalur lebih
dari 40 m dua kali berturut-turut menghitung ulang rute.

## Menjalankan

Butuh Node 22+, Rust dengan target `wasm32-unknown-unknown`, dan (untuk perintah Capacitor) Node 24+.

```bash
npm install
npm run dev        # kompilasi inti Rust lalu buka di browser
npm test           # uji unit + uji paritas Rust dan TypeScript
npx playwright test  # uji tampilan dengan profil iPhone dan Android
```

### Android

Butuh JDK 21 dan Android SDK (`ANDROID_HOME`).

```bash
npm run android                 # build web lalu salin ke proyek Android
cd android && ./gradlew assembleDebug   # APK di app/build/outputs/apk/debug/
```

### iPhone

Proyek Xcode ada di `ios/`. Membangun dan memasang ke iPhone butuh Mac dengan Xcode:

```bash
npm run ios && npx cap open ios
```

## Akun dan lokasi

- `src/akun/gerbang.ts`: sebelum aplikasi terbuka, periksa pembaruan, lalu Masuk/Daftar lewat Firebase
  Authentication (email + kata sandi, atau Google: di ponsel lewat `@capacitor-firebase/authentication`, di browser
  lewat pop-up), lalu formulir profil bila belum lengkap.
- `src/akun/akun.ts`: setelah masuk, `POST /api/akun` di imove-web memberi klaim `role=authenticated` (atau menolak
  bila pendaftaran ditutup), lalu RPC `siapkan_profil` membuat/mengembalikan profil. Data tetap di Supabase, yang
  menerima token Firebase (`src/akun/klien.ts`).
- Android butuh `android/app/google-services.json` dan iPhone butuh `ios/App/App/GoogleService-Info.plist` (serta
  skema URL `REVERSED_CLIENT_ID`) dari proyek Firebase `imove-jabar` untuk masuk dengan Google.
- `src/akun/form-profil.ts`: profil tiga langkah (peran, data diri, sekolah); setiap langkah langsung disimpan.
- `src/akun/tutorial.ts`: tur singkat untuk akun baru.
- `src/peta/pelacak.ts`: kirim lokasi ke tabel `lokasi` paling sering sekali per jam saat peta dipakai; saat offline
  hanya posisi terakhir yang disimpan lalu dikirim saat online lagi.
- Uji otomatis melewati gerbang akun hanya di build uji (`VITE_UJI=1`, folder `dist-uji`); build rilis selalu meminta masuk.

## Rilis dan installer

Installer dibangun oleh workflow [Rilis ponsel](../.github/workflows/rilis-ponsel.yml):

1. Naikkan `version` di `package.json` dan tulis perubahannya di [CHANGELOG.md](../CHANGELOG.md).
2. Buat tag `v<versi>` di `main` dan dorong. Workflow membangun APK yang ditandatangani (Ubuntu) dan IPA (macOS),
   memeriksa privasinya, lalu menerbitkan rilis berisi `iMove-<versi>.apk`, `iMove.apk`, `iMove-<versi>.ipa`,
   `iMove.ipa`, dan `SHA256SUMS.txt`.

Kunci tanda tangan APK disimpan sebagai rahasia repo (`IMOVE_KEYSTORE_BASE64`, `IMOVE_KEYSTORE_PASSWORD`,
`IMOVE_KEY_ALIAS`, `IMOVE_KEY_PASSWORD`), tidak pernah di repo. Semua rilis harus memakai kunci yang sama supaya
pembaruan bisa dipasang di atas versi lama. IPA belum ditandatangani (belum ada akun Apple Developer) dan dipasang lewat
sideload; lihat [README utama](../README.md#memasang-di-ponsel).

## Peta offline

- **Jalan**: peta jalan seluruh Jawa Barat ikut di dalam aplikasi, jalan tanpa internet.
- **Satelit**: citra Sentinel-2 cloudless 2016 dari EOX (CC BY 4.0, ketajaman ±10 m). Setiap bagian yang pernah
  dilihat tersimpan di ponsel; tombol **Lapisan** (kanan atas peta) juga bisa mengunduh area yang terlihat untuk
  dipakai offline. Citra lebih tajam (Google, Esri, EOX tahun lain) tidak boleh disimpan offline menurut lisensinya.

## Ikon dan layar pembuka

`node scripts/bangun-ikon.mjs` menggambar ikon Android (biasa, bulat, adaptif, bertema) dan iPhone serta layar
pembuka dari logo iMove. Versi APK dan iPhone diambil dari `package.json`.

## Pembaruan

Setiap kali aplikasi dibuka, aplikasi memeriksa rilis terbaru di GitHub (sekali, tanpa mengunduh apa pun). Bila ada
versi baru muncul dialog **Perbarui** / **Nanti saja**; di Lainnya ada baris **Periksa pembaruan**. Di iPhone
Perbarui membuka halaman rilis; di browser halaman dimuat ulang.

Di Android pembaruan dipasang dari dalam aplikasi, tanpa mencari berkas di browser:

1. Plugin lokal `Pembaruan` (`android/app/src/main/java/io/github/gillandghaz/imove/PembaruanPlugin.java`) mengunduh
   `iMove-<versi>.apk` dari rilis ke cache aplikasi (dengan bilah kemajuan di dialog dan di baris **Periksa
   pembaruan**), memeriksa ukuran dan SHA-256 dari `SHA256SUMS.txt` rilis yang sama, lalu memasangnya lewat
   PackageInstaller. Berkas unduhan selalu dihapus; berkas yang sidiknya tidak cocok tidak pernah dipasang.
2. **Pembaruan pertama** butuh izin sekali: iMove meminta **Izinkan dari sumber ini** (tombol **Buka pengaturan**).
   Setelah kembali ke iMove pembaruan dilanjutkan sendiri (juga bila Android menutup iMove saat izin diberikan).
   Lalu ponsel biasanya meminta satu ketukan **Perbarui** di layar konfirmasi sistem.
3. **Setelah itu**, di Android 12 ke atas pembaruan terpasang tanpa konfirmasi, asalkan versi yang terpasang
   dipasang oleh iMove sendiri (iMove menjadi pemasang tercatat; di Android 14+ juga pemilik pembaruan). Di Android
   8–11 setiap pembaruan tetap meminta satu ketukan **Perbarui**. Saat dipasang, iMove tertutup sebentar; buka lagi
   untuk memakai versi baru.
4. Bila gagal (misalnya internet putus), dialog menampilkan alasannya dengan **Coba lagi** dan **Unduh lewat
   browser** (cara lama: membuka APK rilis di browser).

APK baru harus ditandatangani dengan **kunci yang sama** dengan aplikasi yang terpasang; Android menolak pembaruan
dengan kunci lain. Jadi APK uji (`assembleDebug`, kunci debug) tidak bisa memperbarui APK rilis, dan sebaliknya;
hapus dulu aplikasinya bila perlu berganti.

## Uji paritas

`tests/paritas.test.ts` membandingkan inti Rust dengan versi TypeScript untuk semua sekolah di Kecamatan Caringin,
150 pasangan titik acak, dan rute jauh (Bandung, Cirebon, Pangandaran, Bekasi): jarak, setiap petunjuk, segmen, dan
penyeberangan harus sama.
