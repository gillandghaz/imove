# Komponen pihak ketiga

iMove memakai karya pihak lain berikut. Terima kasih untuk semua pembuatnya.

## Perangkat lunak

| Komponen | Lisensi | Kegunaan |
| --- | --- | --- |
| [Leaflet](https://leafletjs.com/) | BSD-2-Clause | Peta interaktif |
| [Lucide](https://lucide.dev/) | ISC | Ikon antarmuka |
| [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/) | MIT, Apache-2.0 | Build (tidak ikut dibundel) |

## Huruf

| Huruf | Lisensi |
| --- | --- |
| [Overpass](https://overpassfont.org/) (Delve Withrington, Dave Bailey, Thomas Jockin) | SIL Open Font License 1.1 |
| [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) (Tokotype) | SIL Open Font License 1.1 |
| [Amiri](https://www.amirifont.org/) (Khaled Hosny) | SIL Open Font License 1.1 |

Huruf dibundel lewat paket [Fontsource](https://fontsource.org/).

## Data

- **Data peta** © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright), tersedia di bawah
  [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Berkas `data/peta/ubin/`, `utama.json`, `ikhtisar.json`, `kecamatan.json`,
  `sekolah.json`, `tempat.json`, `wilayah.json`, dan `fasilitas.json` adalah turunan data OpenStreetMap, sehingga juga berlisensi ODbL 1.0.
- **Data tempat usaha** (warung, minimarket, restoran, penginapan, kantor, dan lainnya) di `data/peta/poi.json` digabung dari
  OpenStreetMap (ODbL 1.0) dan [Overture Maps Foundation](https://overturemaps.org/) Places, rilis 2026-12-16.0, yang tersedia di bawah
  [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). Entri dari Overture ditandai sumber 1 di berkas tersebut.
- **Nama tempat dan batas kabupaten/kecamatan se-Jawa Barat** di `data/peta/jabar.json` juga turunan OpenStreetMap (ODbL 1.0).
- **Tempat se-Jawa Barat** (sekolah, minimarket, warung, restoran, tempat ibadah, kesehatan, bank/ATM, SPBU, kantor
  pemerintahan, halte, kampung, dan lainnya) di `data/peta/tempat/`, `tempat-jabar.json`, `sekolah-jabar.json`, dan
  `tempat-penting.json` digabung dari:
  - OpenStreetMap (ekstrak Pulau Jawa dari [Geofabrik](https://download.geofabrik.de/asia/indonesia/java.html)),
    © kontributor OpenStreetMap, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Entri ditandai sumber 0.
  - [Overture Maps Foundation](https://overturemaps.org/) Places, rilis 2026-12-16.0,
    [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/). Sumber asli di dalam Overture: Meta dan Microsoft
    (CDLA Permissive 2.0), [Foursquare Open Source Places](https://opensource.foursquare.com/os-places/)
    ([Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)), AllThePlaces (CC0 1.0), dan mitra Overture lain
    (CDLA Permissive 2.0). Entri ditandai sumber 1.
  - Nama desa/kelurahan, kecamatan, dan kabupaten/kota untuk setiap tempat ditentukan dari batas wilayah
    Badan Pusat Statistik (BPS) melalui [OCHA COD-AB Indonesia](https://data.humdata.org/dataset/cod-ab-idn),
    [CC BY-IGO 3.0](https://creativecommons.org/licenses/by/3.0/igo/legalcode). Batasnya sendiri tidak disimpan di
    repositori, hanya nama wilayah tiap tempat.

  Karena memuat turunan OpenStreetMap, berkas gabungan ini dibagikan di bawah ODbL 1.0, dengan atribusi untuk semua
  sumber di atas. Nomor telepon, email, dan tautan yang kadang tertulis di nama atau alamat tempat dibuang saat diolah.
- **Pulau-pulau di luar Jawa** di `data/peta/pulau.json` diolah dari poligon daratan sederhana OpenStreetMap
  ([osmdata.openstreetmap.de](https://osmdata.openstreetmap.de/data/land-polygons.html)), ODbL 1.0.
- **Ubin peta detail** dari [tile.openstreetmap.org](https://operations.osmfoundation.org/policies/tiles/), dimuat hanya saat online dan memakai peta Detail.
- **Aturan lalu lintas** merujuk Undang-Undang No. 22 Tahun 2009 tentang Lalu Lintas dan Angkutan Jalan dan Peraturan
  Menteri Perhubungan No. PM 13 Tahun 2014 tentang Rambu Lalu Lintas.

## Video

Video di halaman Edukasi tidak disimpan di repositori ini. Video diputar langsung dari YouTube, dan hak ciptanya tetap
milik kanal pembuatnya: Divisi Humas Polri, Toyota Indonesia, Moe & Friends, Ozzie, Puri Animation, Anak Cerdas
Indonesia, cbrstudio, Polantas Surabaya, Almahyra Kids, SwallowBudug, Dreamlight Creative School, Federal Highway
Administration, Roadpro99, Ade Rizkian, dan alvinna b.
