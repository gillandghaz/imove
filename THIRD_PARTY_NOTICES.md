# Komponen pihak ketiga

iMove memakai karya pihak lain berikut. Terima kasih untuk semua pembuatnya.

## Perangkat lunak

| Komponen | Lisensi | Kegunaan |
| --- | --- | --- |
| [Leaflet](https://leafletjs.com/) | BSD-2-Clause | Peta interaktif |
| [Lucide](https://lucide.dev/) | ISC | Ikon antarmuka |
| [.NET](https://dotnet.microsoft.com/) dan WPF (.NET Foundation dan kontributor) | MIT | Runtime aplikasi Windows, ikut di installer |
| [Microsoft Edge WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2) (Microsoft Corporation) | Lisensi gaya BSD, teks lengkap di bawah | Menampilkan halaman di aplikasi Windows |
| [Velopack](https://velopack.io/) (Velopack Ltd, Caelan Sayler, Kevin Bost) | MIT | Pembaruan otomatis aplikasi Windows |
| [Inno Setup](https://jrsoftware.org/isinfo.php) (Jordan Russell, Martijn Laan) dan terjemahan Indonesianya | Lisensi Inno Setup | Installer dan uninstaller |
| [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/) | MIT, Apache-2.0 | Build (tidak ikut dibundel) |

### Microsoft Edge WebView2 SDK

```text
Copyright (C) Microsoft Corporation. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * The name of Microsoft Corporation, or the names of its contributors 
may not be used to endorse or promote products derived from this
software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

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
