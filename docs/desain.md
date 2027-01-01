# Desain iMove: Tema Rambu Jalan

## Gagasan

Seluruh tampilan iMove dibangun dari satu benda yang setiap hari dilihat siswa di jalan: **papan rambu**. Setiap
permukaan adalah pelat datar dengan garis tepi putih di dalamnya, persis seperti rambu petunjuk. Tidak ada gradasi,
kaca buram, atau bayangan lembut. Kedalaman datang dari dua hal yang memang ada pada rambu asli:

- **Tebal pelat**: bayangan tegas 3–4 px tanpa blur, seperti tepi logam.
- **Papan tambahan**: pelat putih kecil bergaris hitam yang menempel di bawah pelat utama, misalnya "7 bab" di bawah
  ubin Panduan.

## Warna punya tugas

Setiap warna mengikuti arti rambu di Indonesia dan hanya dipakai untuk tugasnya.

| Warna | Arti di jalan | Tugas di iMove |
| --- | --- | --- |
| Hijau `#1d6a4d` | Petunjuk arah | Navigasi aktif, Beranda, Peta Aman, rute tenang |
| Biru `#1f4c88` | Perintah dan fasilitas | Belajar: Edukasi, Panduan, Kamus Rambu |
| Kuning `#ebb53a` | Peringatan | Pengingat harian, Kuis, bagian rute yang perlu waspada |
| Merah `#bd3e36` | Larangan | Hanya tombol Darurat dan titik bahaya |
| Cokelat `#74482a` | Petunjuk wisata dan tempat ibadah | Doa Perjalanan |
| Aspal `#2a3338`, beton `#eceeeb` | Jalan dan trotoar | Netral: latar, teks, papan yang tidak aktif |

Setiap halaman dibuka dengan **papan judul** berwarna miliknya, jadi pengguna selalu tahu sedang di bagian mana.

## Navigasi: papan portal

Navigasi utama adalah papan portal (gantry) yang melintang di atas jalan: balok baja dengan enam pelat. Merek di kiri
dan Darurat 112 di kanan sama lebar, empat menu di tengah sama lebar, sehingga seluruh baris simetris. Menu yang aktif
menyala hijau dengan **panah lajur ke bawah**, seperti papan di atas jalan tol yang menunjukkan lajur. Menu lain
berwarna aspal. Di layar sempit, papan portal pindah ke bawah layar.

## Simetri

- Semua papan judul, judul bagian, dan isi pelat rata tengah.
- Kisi selalu sama lebar: menu 2×2, kemajuan 3 patok, Lainnya 2×2, Darurat 2 kolom, Peta Aman 3 kolom
  (sekolah | peta | rute, dengan panel kiri dan kanan sama lebar).
- Baris yang tidak penuh (misalnya 3 video di topik Memahami Rambu) diletakkan di tengah.
- Papan utama Beranda dibagi dua sama lebar oleh garis putih: sapaan di kiri, video hari ini di kanan.

## Unsur khas lain

- **Patok kilometer** untuk angka kemajuan: tiang putih dengan kepala berwarna.
- **Rambu sungguhan** (digambar sesuai PM 13/2014) dipakai sebagai ikon, misalnya rambu penyeberang di pengingat harian.
- **Penanda peta** berbentuk pelat: sekolah berupa pelat kecil (biru SMP, hijau SMA/SMK, aspal SD), sekolah yang dipilih
  berupa pelat merah besar, titik bahaya berupa belah ketupat merah, waspada belah ketupat kuning.

## Tipografi

| Huruf | Peran | Alasan |
| --- | --- | --- |
| Overpass 800–900 | Judul, tombol, label pelat, angka | Turunan Highway Gothic, huruf rambu jalan |
| Plus Jakarta Sans 400–700 | Isi | Dirancang Tokotype di Jakarta, jelas di ukuran kecil |
| Amiri | Teks Arab doa | Naskh klasik dengan harakat yang rapi |

Skala 1,25 dari 18 px. Pengaturan ukuran teks mengalikan seluruh skala (1, 1,125, 1,28).

## Aksesibilitas

- Kontras minimal WCAG 2.1 AA, dicek otomatis dengan axe di setiap PR.
- Target sentuh minimal 44 px, tombol utama 52 px.
- Fokus keyboard berupa garis 4 px (tinta di tema terang, kuning di tema gelap dan di atas papan portal).
- Semua dialog memakai `<dialog>` asli, sehingga fokus terkunci dan Esc menutup.
- Kuis bisa dijawab dengan tombol 1–4.
- `prefers-reduced-motion` dan pengaturan Kurangi gerakan mematikan animasi.

## Token

Semua nilai ada di [`prototype/src/gaya/token.css`](../prototype/src/gaya/token.css). Aplikasi WPF di tahap 2 memakai
nilai yang sama sebagai `ResourceDictionary`.
