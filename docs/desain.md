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

## Alur Peta Aman (seperti Google Maps)

1. **Cari** di kotak kiri atas: sekolah, jalan, desa, kampung, perumahan, atau fasilitas umum. Saran muncul sambil
   mengetik dan mengerti singkatan (jl, gg, sdn, smpn), angka Romawi ("jalan 2" menemukan Jalan Veteran II), serta salah
   ketik kecil. Panah atas/bawah dan Enter memilih saran.
2. **Kartu tempat** menampilkan jenis, nama, **alamat lengkap** (jalan, desa/kelurahan, kecamatan, kabupaten, provinsi,
   kode pos), dan koordinat, dengan tombol bulat **Rute**, **Berangkat dari sini**, dan **Dekati**. Mengetuk peta
   menjatuhkan pin dengan alamat titik itu.
3. **Petunjuk arah**: kolom **Dari** dan **Ke** dengan saran yang sama, ditambah **Lokasi saya** dan **Pilih di peta**.
   Tombol tukar membalik arah, kedua penanda bisa digeser, dan klik kanan di peta langsung membuat rute dari titik itu.
4. **Hasil**: waktu tempuh, jarak, persen jalan tenang, peringatan penyeberangan Jalan Raya, daftar langkah, dan
   **Pratinjau langkah** (◀ ▶) yang membawa peta ke setiap belokan.

Semua pencarian dan alamat berjalan **di perangkat** dari data OpenStreetMap; ketikan pengguna tidak dikirim ke server.

Alat di kanan berupa ikon: **Lapisan** (peta detail atau ringkas offline, serta tampil/sembunyikan sekolah, titik rawan,
fasilitas umum, dan batas kecamatan), **Lokasi saya**, **Seluruh wilayah**, dan **Keterangan**.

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
