# Desain iMove

## Gagasan

Bahasa visual iMove diambil dari benda yang setiap hari dilihat siswa di jalan: **tiang lampu lalu lintas, aspal, cat
marka, dan rambu**. Warnanya tidak dipakai sebagai hiasan. Setiap warna punya arti yang sama dengan di jalan.

| Warna | Arti di iMove |
| --- | --- |
| Hijau | Aman, mulai, halaman aktif, rute tenang |
| Kuning | Peringatan, tips, bagian rute yang perlu waspada |
| Merah | Bahaya dan darurat |
| Biru rambu | Hanya untuk hal yang berhubungan dengan rambu |
| Aspal | Navigasi dan teks |

Warnanya dilembutkan supaya nyaman dilihat lama. Latarnya kabut kehijauan (`#f3f7f5`), terinspirasi udara pagi Bogor.

## Hal yang paling diingat

Bagian paling berani ada di satu tempat saja: **pemandangan Caringin di Beranda**. Gunung Salak di barat dan
Gede-Pangrango di timur, kabut, kebun, kampung beratap genteng, lalu Jalan Raya dengan zebra cross dan angkot hijau.
Langitnya mengikuti jam: matahari terbit di balik Pangrango, terbenam di balik Salak, malam hari ada bulan dan lampu
rumah menyala. Lapisannya bergeser sedikit mengikuti kursor (paralaks) dan mati kalau pengguna memilih kurangi gerak.

Satu-satunya animasi otomatis adalah angkot yang datang lalu berhenti di belakang garis stop saat Beranda dibuka.

## Kedalaman berlapis

- **Permukaan**: latar kabut, panel putih, lalu kaca buram (`backdrop-filter`) untuk kontrol yang melayang di atas peta.
- **Bayangan** diwarnai aspal dan bertingkat (`--bayang-1` sampai `--bayang-3`), bukan abu-abu datar.
- **Tombol** punya tepi bawah 2–4 px yang hilang saat ditekan, sehingga terasa seperti tombol fisik.
- **Ubin menu** memakai ilustrasi yang menembus tepi atas ubin, dan kartu video hari ini menumpang di tepi bawah
  pemandangan.
- **CSS** disusun dengan `@layer reset, token, dasar, tata, komponen, halaman, utilitas`, sehingga urutan gaya jelas
  tanpa perang spesifisitas.

## Navigasi: tiang lampu

Rel navigasi di kiri berbentuk tiang lampu. Setiap menu adalah lensa lampu yang redup, dan menyala hijau saat aktif.
Tombol Darurat di bawah selalu menyala merah. Di layar sempit, rel berubah menjadi bilah bawah.

## Tipografi

| Huruf | Peran | Alasan |
| --- | --- | --- |
| Overpass 800–900 | Judul, angka, label ubin | Turunan Highway Gothic, huruf rambu jalan |
| Plus Jakarta Sans 400–700 | Isi | Dirancang Tokotype di Jakarta, jelas di ukuran kecil |
| Amiri | Teks Arab doa | Naskh klasik dengan harakat yang rapi |

Skala 1,25 dari 18 px. Pengaturan ukuran teks mengalikan seluruh skala (1, 1,125, 1,28).

## Aksesibilitas

- Kontras minimal WCAG 2.1 AA, dicek otomatis dengan axe di setiap PR.
- Target sentuh minimal 44 px, tombol utama 52 px.
- Fokus keyboard selalu terlihat (garis kuning 3 px).
- Semua dialog memakai `<dialog>` asli, sehingga fokus terkunci dan Esc menutup.
- Kuis bisa dijawab dengan tombol 1–4.
- `prefers-reduced-motion` dan pengaturan Kurangi gerakan mematikan animasi dan paralaks.

## Token

Semua nilai ada di [`prototype/src/gaya/token.css`](../prototype/src/gaya/token.css). Aplikasi WPF di tahap 2 memakai
nilai yang sama sebagai `ResourceDictionary`.
