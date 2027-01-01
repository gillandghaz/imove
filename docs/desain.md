# Desain iMove

## Prinsip

- **Minimalis.** Latar netral kehijauan, permukaan putih lembut, garis 1 px, sudut kecil (8–12 px), dan satu warna
  aksen. Tidak ada gradasi hiasan, kaca buram, atau ilustrasi besar.
- **Ruang dipakai penuh, tidak boros.** Setiap halaman mengisi lebar layar dengan kisi sama lebar. Beranda adalah
  dasbor yang pas satu layar 1366×768: sapaan dan pengingat, video hari ini, kemajuan, empat menu, dan video berikutnya.
- **Peta seperti aplikasi peta modern.** Peta memenuhi layar; pencarian, kartu sekolah, rute, dan alat berupa elemen
  melayang dengan ikon.
- **Warna punya arti**, mengikuti lampu lalu lintas: hijau untuk aman dan aktif, kuning untuk waspada, merah untuk bahaya
  dan darurat, biru untuk rambu.

Gaya visualnya sejalan dengan aplikasi desktop Clichat: sidebar abu muda, lembar isi terang, tipografi rapat dan jelas.

## Warna

| Token | Terang | Gelap | Tugas |
| --- | --- | --- | --- |
| `--kertas` | `#eef1ef` | `#151a1d` | Latar aplikasi |
| `--lembar` | `#f8faf9` | `#1c2226` | Kartu dan panel |
| `--sisi` | `#e3e8e5` | `#101417` | Rel navigasi, latar segmen |
| `--tinta` | `#1a2421` | `#e3e8e6` | Teks utama |
| `--aksen` | `#23794b` | `#5cc38a` | Aksi utama, halaman aktif, rute aman |
| `--kuning` | `#e9b63b` | sama | Pengingat dan bagian rute yang perlu waspada |
| `--merah` | `#c0392f` | `#f08070` | Darurat dan bahaya |
| `--biru` | `#2a5ea8` | `#8fb1ee` | Rambu dan SMP di peta |

## Navigasi: tiang lampu

Rel di kiri tetap berbentuk tiang lampu: setiap menu adalah lensa bulat, yang aktif menyala hijau, dan Darurat selalu
merah di bawah. Di layar sempit, rel menjadi bilah bawah.

## Alur Peta Aman

1. **Cari** sekolah di kotak pencarian (kiri atas), atau ketuk ikon sekolah di peta. Saringan jenjang (SMP, SMA/SMK, SD)
   dan "Kec. Caringin" ada di bawah kotak pencarian.
2. **Kartu sekolah** muncul: jenjang, jarak ke Jalan Raya, tombol **Rute ke sini** dan **Dekati**.
3. **Rute**: ketuk peta untuk titik berangkat, pakai **lokasi saya**, atau klik kanan di peta ("berangkat dari sini").
   Penanda titik berangkat bisa digeser.
4. **Hasil**: waktu tempuh, jarak, persen jalan tenang, peringatan menyeberang Jalan Raya tanpa zebra cross, dan
   **petunjuk arah** langkah demi langkah. Mengetuk sebuah petunjuk akan memperbesar peta ke titik itu.

Alat di kanan berupa ikon: **Lapisan** (peta detail atau ringkas offline, serta tampil/sembunyikan sekolah, titik rawan,
fasilitas umum, dan batas kecamatan), **Lokasi saya**, **Seluruh wilayah**, dan **Keterangan**. Saat peta dijauhkan,
penanda sekolah mengecil menjadi titik supaya tidak ramai, dan fasilitas umum baru muncul pada perbesaran dekat.

## Tipografi

| Huruf | Peran |
| --- | --- |
| Plus Jakarta Sans 400–800 | Semua teks antarmuka |
| Overpass 800 | Angka (durasi, skor, waktu tempuh) |
| Amiri | Teks Arab doa |

Ukuran dasar 16 px. Pengaturan ukuran teks mengalikan seluruh skala (1, 1,125, 1,25).

## Aksesibilitas

- Kontras minimal WCAG 2.1 AA, dicek otomatis dengan axe di setiap PR.
- Kontrol minimal 34–44 px, tombol utama 40 px.
- Fokus keyboard berupa garis aksen 2 px.
- Dialog memakai `<dialog>` asli; Esc menutup.
- Kuis bisa dijawab dengan tombol 1–4.
- `prefers-reduced-motion` dan pengaturan Kurangi gerakan mematikan animasi.
