// SPDX-License-Identifier: GPL-3.0-or-later
//! Graf jalan dan pencarian rute aman. Ini terjemahan langsung dari `prototype/src/peta/rute.ts`:
//! urutan operasi, antrean prioritas, dan aturan pemecah seri dibuat sama supaya hasilnya bisa dibandingkan
//! satu per satu dengan versi TypeScript yang sudah teruji.
//!
//! - Jalan Raya diberi biaya tinggi supaya rute memilih jalan kampung; jalan tol tidak boleh dilewati.
//! - Titik berangkat dan tujuan ditempelkan ke titik jalan terdekat (geometri dirapatkan tiap 25 m).
//! - Simpang di Jalan Raya yang dilewati lurus dihitung sebagai penyeberangan; tanpa zebra cross dalam 50 m ditandai.

use crate::geo::{LatLon, arah, jarak};
use crate::ubin::DataJaringan;
use serde::Serialize;
use std::collections::HashMap;
use std::rc::Rc;

pub const RAYA: u8 = 0;
pub const TOL: u8 = 1;
pub const SEDANG: u8 = 2;
pub const SETAPAK: u8 = 4;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Moda {
    Pejalan,
    Sepeda,
}

/// Biaya per meter menurut kelas (raya, tol, sedang, kecil, setapak).
const BIAYA_PEJALAN: [f64; 5] = [3.0, f64::INFINITY, 1.3, 1.0, 1.05];
const BIAYA_SEPEDA: [f64; 5] = [2.0, f64::INFINITY, 1.15, 1.0, 1.5];
/// Kecepatan dalam meter per menit.
const KECEPATAN_PEJALAN: f64 = 70.0;
const KECEPATAN_SEPEDA: f64 = 200.0;
const UKURAN_SEL: f64 = 0.003;

pub struct Ruas {
    pub a: u32,
    pub b: u32,
    pub kelas: u8,
    pub titik: Vec<LatLon>,
    /// Panjang kumulatif dari titik pertama, dalam meter.
    pub kumulatif: Vec<f64>,
    pub satu_arah: bool,
    pub tangga: bool,
    pub nama: Option<Rc<str>>,
}

pub struct Graf {
    pub ruas: Vec<Ruas>,
    pub tetangga: Vec<Vec<u32>>,
    pub simpul_raya: Vec<bool>,
    pub zebra: Vec<LatLon>,
    sel: HashMap<(i64, i64), Vec<(u32, u32)>>,
    /// Ruas yang termasuk jaringan jalan terbesar; potongan jalan yang terputus bernilai false.
    pub utama: Vec<bool>,
}

fn kunci_sel(p: LatLon) -> (i64, i64) {
    ((p[0] / UKURAN_SEL).floor() as i64, (p[1] / UKURAN_SEL).floor() as i64)
}

pub fn bangun_graf(data: &DataJaringan) -> Graf {
    let mut tetangga: Vec<Vec<u32>> = vec![Vec::new(); data.simpul];
    let mut simpul_raya = vec![false; data.simpul];
    let mut sel: HashMap<(i64, i64), Vec<(u32, u32)>> = HashMap::new();
    let mut ruas = Vec::with_capacity(data.ruas.len());
    for (ir, r) in data.ruas.iter().enumerate() {
        // Rapatkan titik supaya tidak ada jarak > 25 m; titik berangkat menempel tepat di jalan.
        let mut titik: Vec<LatLon> = Vec::with_capacity(r.c.len() / 2);
        let mut i = 0;
        while i + 1 < r.c.len() {
            let p: LatLon = [r.c[i] as f64 / 1e5, r.c[i + 1] as f64 / 1e5];
            if let Some(&q) = titik.last()
                && !r.jauh
            {
                let bagi = (jarak(q, p) / 25.0).floor() as usize;
                for k in 1..=bagi {
                    let t = k as f64 / (bagi as f64 + 1.0);
                    titik.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]);
                }
            }
            titik.push(p);
            i += 2;
        }
        let mut kumulatif = Vec::with_capacity(titik.len());
        kumulatif.push(0.0);
        for i in 1..titik.len() {
            let k = kumulatif[i - 1] + jarak(titik[i - 1], titik[i]);
            kumulatif.push(k);
        }
        if r.k == RAYA {
            simpul_raya[r.a as usize] = true;
            simpul_raya[r.b as usize] = true;
        }
        tetangga[r.a as usize].push(ir as u32);
        tetangga[r.b as usize].push(ir as u32);
        if !r.jauh {
            for (i, &p) in titik.iter().enumerate() {
                sel.entry(kunci_sel(p)).or_default().push((ir as u32, i as u32));
            }
        }
        ruas.push(Ruas {
            a: r.a,
            b: r.b,
            kelas: r.k,
            titik,
            kumulatif,
            satu_arah: r.satu_arah,
            tangga: r.tangga,
            nama: r.n.clone(),
        });
    }

    // Jaringan terbesar (union-find dengan path halving) supaya titik tidak menempel ke potongan jalan yang terputus.
    let mut induk: Vec<u32> = (0..data.simpul as u32).collect();
    fn akar(induk: &mut [u32], mut x: u32) -> u32 {
        while induk[x as usize] != x {
            induk[x as usize] = induk[induk[x as usize] as usize];
            x = induk[x as usize];
        }
        x
    }
    for r in &ruas {
        if r.kelas != TOL {
            let ra = akar(&mut induk, r.a);
            let rb = akar(&mut induk, r.b);
            induk[ra as usize] = rb;
        }
    }
    // Hitung ukuran tiap komponen; bila seri, yang pertama ditemukan menang (seperti Map di JavaScript).
    let mut ukuran: HashMap<u32, usize> = HashMap::new();
    let mut urutan: Vec<u32> = Vec::new();
    for i in 0..data.simpul as u32 {
        let a = akar(&mut induk, i);
        let n = ukuran.entry(a).or_insert(0);
        if *n == 0 {
            urutan.push(a);
        }
        *n += 1;
    }
    let mut terbesar = 0u32;
    let mut maks = 0usize;
    let mut ada = false;
    for a in urutan {
        let n = ukuran[&a];
        if !ada || n > maks {
            maks = n;
            terbesar = a;
            ada = true;
        }
    }
    let utama = ruas.iter().map(|r| akar(&mut induk, r.a) == terbesar).collect();
    let zebra = data
        .zebra
        .iter()
        .map(|z| [z[0] as f64 / 1e5, z[1] as f64 / 1e5])
        .collect();
    Graf {
        ruas,
        tetangga,
        simpul_raya,
        zebra,
        sel,
        utama,
    }
}

fn faktor(r: &Ruas, moda: Moda) -> f64 {
    if r.tangga && moda == Moda::Sepeda {
        return f64::INFINITY;
    }
    match moda {
        Moda::Pejalan => BIAYA_PEJALAN[r.kelas as usize],
        Moda::Sepeda => BIAYA_SEPEDA[r.kelas as usize],
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Tempel {
    pub ruas: u32,
    pub i: u32,
    pub selisih: f64,
}

/// Titik jalan terdekat yang boleh dilewati moda ini. Jalan di jaringan utama dipilih bila tidak lebih dari
/// 150 m lebih jauh daripada potongan jalan terdekat.
pub fn tempel_ke_jalan(g: &Graf, p: LatLon, moda: Moda) -> Option<Tempel> {
    let mut terbaik: Option<Tempel> = None;
    let mut terbaik_utama: Option<Tempel> = None;
    let b_lat = (p[0] / UKURAN_SEL).floor() as i64;
    let b_lon = (p[1] / UKURAN_SEL).floor() as i64;
    let mut radius = 1i64;
    while radius <= 4 && terbaik_utama.is_none() {
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                let Some(isi) = g.sel.get(&(b_lat + dy, b_lon + dx)) else {
                    continue;
                };
                for &(ir, i) in isi {
                    let r = &g.ruas[ir as usize];
                    if !faktor(r, moda).is_finite() {
                        continue;
                    }
                    let d = jarak(p, r.titik[i as usize]);
                    if terbaik.is_none_or(|t| d < t.selisih) {
                        terbaik = Some(Tempel {
                            ruas: ir,
                            i,
                            selisih: d,
                        });
                    }
                    if g.utama[ir as usize] && terbaik_utama.is_none_or(|t| d < t.selisih) {
                        terbaik_utama = Some(Tempel {
                            ruas: ir,
                            i,
                            selisih: d,
                        });
                    }
                }
            }
        }
        radius += 1;
    }
    match (terbaik_utama, terbaik) {
        (Some(u), Some(t)) if u.selisih <= t.selisih + 150.0 => Some(u),
        (Some(u), None) => Some(u),
        (_, t) => t,
    }
}

/// Antrean prioritas biner yang sama persis dengan versi TypeScript (termasuk cara memecah seri).
struct Antrean {
    isi: Vec<(f64, u32)>,
}

impl Antrean {
    fn tambah(&mut self, biaya: f64, id: u32) {
        let a = &mut self.isi;
        a.push((biaya, id));
        let mut i = a.len() - 1;
        while i > 0 {
            let p = (i - 1) >> 1;
            if a[p].0 <= a[i].0 {
                break;
            }
            a.swap(p, i);
            i = p;
        }
    }
    fn ambil(&mut self) -> Option<(f64, u32)> {
        let a = &mut self.isi;
        if a.is_empty() {
            return None;
        }
        let atas = a[0];
        let akhir = a.pop().unwrap();
        if !a.is_empty() {
            a[0] = akhir;
            let mut i = 0;
            loop {
                let l = 2 * i + 1;
                let r = l + 1;
                let mut m = i;
                if l < a.len() && a[l].0 < a[m].0 {
                    m = l;
                }
                if r < a.len() && a[r].0 < a[m].0 {
                    m = r;
                }
                if m == i {
                    break;
                }
                a.swap(m, i);
                i = m;
            }
        }
        Some(atas)
    }
}

#[derive(Clone, Copy)]
struct Langkah {
    ruas: u32,
    dari: u32,
    ke: u32,
    sebelum: u32,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum JenisPetunjuk {
    Mulai,
    Lurus,
    Kiri,
    Kanan,
    Menyeberang,
    Zebra,
    MasukRaya,
    Tiba,
}

#[derive(Serialize, Clone, Debug)]
pub struct Petunjuk {
    pub jenis: JenisPetunjuk,
    pub teks: String,
    pub jarak: f64,
    pub posisi: LatLon,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Aman,
    Waspada,
}

#[derive(Serialize, Clone, Debug)]
pub struct Segmen {
    pub status: Status,
    pub c: Vec<LatLon>,
}

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum JenisSeberang {
    Zebra,
    TanpaZebra,
    MasukRaya,
}

#[derive(Serialize, Clone, Debug)]
pub struct Penyeberangan {
    pub posisi: LatLon,
    pub jenis: JenisSeberang,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HasilRute {
    pub petunjuk: Vec<Petunjuk>,
    pub segmen: Vec<Segmen>,
    pub jarak: f64,
    pub menit: f64,
    pub persen_tenang: f64,
    pub penyeberangan: Vec<Penyeberangan>,
    pub awal: LatLon,
    pub akhir: LatLon,
}

/// Potongan geometri ruas dari indeks i ke j (boleh terbalik).
fn potong(r: &Ruas, i: u32, j: u32) -> Vec<LatLon> {
    let (i, j) = (i as usize, j as usize);
    if i <= j {
        r.titik[i..=j].to_vec()
    } else {
        r.titik[j..=i].iter().rev().copied().collect()
    }
}

/// Pembulatan seperti `Math.round` di JavaScript (setengah dibulatkan ke atas).
fn bulat_js(x: f64) -> f64 {
    (x + 0.5).floor()
}

pub fn cari_rute(g: &Graf, dari: LatLon, tujuan: LatLon, moda: Moda, tujuan_nama: &str) -> Option<HasilRute> {
    let awal = tempel_ke_jalan(g, dari, moda)?;
    let akhir = tempel_ke_jalan(g, tujuan, moda)?;

    let n = g.tetangga.len();
    let mulai = n as u32;
    let selesai = n as u32 + 1;
    let mut biaya = vec![f64::INFINITY; n + 2];
    let mut asal: Vec<Option<Langkah>> = vec![None; n + 2];
    let mut antrean = Antrean { isi: Vec::new() };
    let r_awal = &g.ruas[awal.ruas as usize];
    let r_akhir = &g.ruas[akhir.ruas as usize];
    let f_awal = faktor(r_awal, moda);
    let f_akhir = faktor(r_akhir, moda);

    biaya[mulai as usize] = 0.0;
    let lepas = |biaya: &mut Vec<f64>,
                 asal: &mut Vec<Option<Langkah>>,
                 antrean: &mut Antrean,
                 simpul: u32,
                 nilai: f64,
                 l: Langkah| {
        if nilai < biaya[simpul as usize] {
            biaya[simpul as usize] = nilai;
            asal[simpul as usize] = Some(l);
            antrean.tambah(nilai, simpul);
        }
    };
    let ai = awal.i as usize;
    // Dari titik berangkat ke kedua ujung ruas tempat titik itu menempel.
    lepas(
        &mut biaya,
        &mut asal,
        &mut antrean,
        r_awal.a,
        r_awal.kumulatif[ai] * f_awal,
        Langkah {
            ruas: awal.ruas,
            dari: awal.i,
            ke: 0,
            sebelum: mulai,
        },
    );
    lepas(
        &mut biaya,
        &mut asal,
        &mut antrean,
        r_awal.b,
        (r_awal.kumulatif.last().unwrap() - r_awal.kumulatif[ai]) * f_awal,
        Langkah {
            ruas: awal.ruas,
            dari: awal.i,
            ke: (r_awal.titik.len() - 1) as u32,
            sebelum: mulai,
        },
    );
    // Berangkat dan tiba di ruas yang sama.
    if awal.ruas == akhir.ruas {
        let d = (r_awal.kumulatif[akhir.i as usize] - r_awal.kumulatif[ai]).abs() * f_awal;
        lepas(
            &mut biaya,
            &mut asal,
            &mut antrean,
            selesai,
            d,
            Langkah {
                ruas: awal.ruas,
                dari: awal.i,
                ke: akhir.i,
                sebelum: mulai,
            },
        );
    }

    let ki = akhir.i as usize;
    while let Some((b, s)) = antrean.ambil() {
        if b > biaya[s as usize] {
            continue;
        }
        if s == selesai {
            break;
        }
        if s == r_akhir.a {
            lepas(
                &mut biaya,
                &mut asal,
                &mut antrean,
                selesai,
                b + r_akhir.kumulatif[ki] * f_akhir,
                Langkah {
                    ruas: akhir.ruas,
                    dari: 0,
                    ke: akhir.i,
                    sebelum: s,
                },
            );
        }
        if s == r_akhir.b {
            lepas(
                &mut biaya,
                &mut asal,
                &mut antrean,
                selesai,
                b + (r_akhir.kumulatif.last().unwrap() - r_akhir.kumulatif[ki]) * f_akhir,
                Langkah {
                    ruas: akhir.ruas,
                    dari: (r_akhir.titik.len() - 1) as u32,
                    ke: akhir.i,
                    sebelum: s,
                },
            );
        }
        if (s as usize) < n {
            for &ir in &g.tetangga[s as usize] {
                let r = &g.ruas[ir as usize];
                let f = faktor(r, moda);
                if !f.is_finite() {
                    continue;
                }
                let maju = r.a == s;
                if !maju && r.satu_arah && moda == Moda::Sepeda {
                    continue;
                }
                let lain = if maju { r.b } else { r.a };
                let ujung = (r.titik.len() - 1) as u32;
                lepas(
                    &mut biaya,
                    &mut asal,
                    &mut antrean,
                    lain,
                    b + r.kumulatif.last().unwrap() * f,
                    Langkah {
                        ruas: ir,
                        dari: if maju { 0 } else { ujung },
                        ke: if maju { ujung } else { 0 },
                        sebelum: s,
                    },
                );
            }
        }
    }
    if !biaya[selesai as usize].is_finite() {
        return None;
    }

    // Susun ulang langkah dari tujuan ke awal.
    let mut langkah: Vec<(Langkah, u32)> = Vec::new();
    let mut s = selesai;
    while s != mulai {
        let l = asal[s as usize]?;
        langkah.push((l, s));
        s = l.sebelum;
    }
    langkah.reverse();

    let mut segmen: Vec<Segmen> = Vec::new();
    let mut bagian: Vec<Bagian> = Vec::new();
    let mut penyeberangan: Vec<Penyeberangan> = Vec::new();
    let mut total = 0.0;
    let mut panjang_raya = 0.0;
    for (idx, &(l, simpul_akhir)) in langkah.iter().enumerate() {
        let r = &g.ruas[l.ruas as usize];
        let c = potong(r, l.dari, l.ke);
        let panjang = (r.kumulatif[l.ke as usize] - r.kumulatif[l.dari as usize]).abs();
        if c.len() < 2 || panjang == 0.0 {
            continue;
        }
        bagian.push(Bagian {
            label: label_jalan(r),
            c: c.clone(),
            panjang,
            raya: r.kelas == RAYA,
            silang: None,
        });
        let status = if r.kelas == RAYA { Status::Waspada } else { Status::Aman };
        total += panjang;
        if status == Status::Waspada {
            panjang_raya += panjang;
        }
        match segmen.last_mut() {
            Some(t) if t.status == status => t.c.extend_from_slice(&c[1..]),
            Some(t) => {
                let mut baru = vec![*t.c.last().unwrap()];
                baru.extend_from_slice(&c[1..]);
                segmen.push(Segmen { status, c: baru });
            }
            None => segmen.push(Segmen { status, c: c.clone() }),
        }

        // Simpang di Jalan Raya yang dilewati: menyeberang lurus, atau masuk/keluar Jalan Raya.
        let Some(&(berikut, _)) = langkah.get(idx + 1) else {
            continue;
        };
        if (simpul_akhir as usize) >= n || !g.simpul_raya[simpul_akhir as usize] {
            continue;
        }
        let raya_sekarang = r.kelas == RAYA;
        let raya_berikut = g.ruas[berikut.ruas as usize].kelas == RAYA;
        if raya_sekarang && raya_berikut {
            continue;
        }
        let posisi = *c.last().unwrap();
        if !raya_sekarang && !raya_berikut {
            let ada_zebra = g.zebra.iter().any(|&z| jarak(z, posisi) < 50.0);
            penyeberangan.push(Penyeberangan {
                posisi,
                jenis: if ada_zebra {
                    JenisSeberang::Zebra
                } else {
                    JenisSeberang::TanpaZebra
                },
            });
            if let Some(b) = bagian.last_mut() {
                b.silang = Some(if ada_zebra { Silang::Zebra } else { Silang::Menyeberang });
            }
        } else {
            penyeberangan.push(Penyeberangan {
                posisi,
                jenis: JenisSeberang::MasukRaya,
            });
            if !raya_sekarang && let Some(b) = bagian.last_mut() {
                b.silang = Some(Silang::MasukRaya);
            }
        }
    }

    let kecepatan = if moda == Moda::Pejalan {
        KECEPATAN_PEJALAN
    } else {
        KECEPATAN_SEPEDA
    };
    Some(HasilRute {
        petunjuk: susun_petunjuk(&bagian, tujuan_nama),
        segmen,
        jarak: total,
        menit: bulat_js(total / kecepatan).max(1.0),
        persen_tenang: if total != 0.0 {
            bulat_js((total - panjang_raya) / total * 100.0)
        } else {
            100.0
        },
        penyeberangan,
        awal: r_awal.titik[ai],
        akhir: r_akhir.titik[ki],
    })
}

// ---------- Petunjuk arah ----------

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Silang {
    Zebra,
    Menyeberang,
    MasukRaya,
}

struct Bagian {
    label: String,
    c: Vec<LatLon>,
    panjang: f64,
    raya: bool,
    /// Kejadian di ujung bagian ini, sebelum bagian berikutnya.
    silang: Option<Silang>,
}

fn label_jalan(r: &Ruas) -> String {
    if r.kelas == RAYA {
        return r.nama.as_deref().unwrap_or("Jalan Raya").to_string();
    }
    if let Some(n) = &r.nama {
        return n.to_string();
    }
    match r.kelas {
        SEDANG => "jalan desa".into(),
        SETAPAK if r.tangga => "tangga".into(),
        SETAPAK => "jalan setapak".into(),
        _ => "jalan kampung".into(),
    }
}

/// Titik sekitar 20 m dari ujung garis, supaya arah tidak terpengaruh tikungan kecil.
fn titik_sejauh(c: &[LatLon], dari_akhir: bool) -> (LatLon, LatLon) {
    let urut: Vec<LatLon> = if dari_akhir {
        c.iter().rev().copied().collect()
    } else {
        c.to_vec()
    };
    let mut d = 0.0;
    for i in 1..urut.len() {
        d += jarak(urut[i - 1], urut[i]);
        if d >= 20.0 {
            return if dari_akhir {
                (urut[i], urut[0])
            } else {
                (urut[0], urut[i])
            };
        }
    }
    let akhir = *urut.last().unwrap();
    if dari_akhir { (akhir, urut[0]) } else { (urut[0], akhir) }
}

/// Sudut belok dari bagian sebelum ke sesudah, -180..180 (positif = kanan).
fn belokan(sebelum: &Bagian, sesudah: &Bagian) -> f64 {
    let (a1, a2) = titik_sejauh(&sebelum.c, true);
    let (b1, b2) = titik_sejauh(&sesudah.c, false);
    // Sama dengan ((x + 540) % 360) - 180 di JavaScript (operand selalu positif).
    ((arah(b1, b2) - arah(a1, a2) + 540.0) % 360.0) - 180.0
}

fn susun_petunjuk(bagian: &[Bagian], tujuan_nama: &str) -> Vec<Petunjuk> {
    let Some(pertama) = bagian.first() else {
        return Vec::new();
    };
    let mut hasil = vec![Petunjuk {
        jenis: JenisPetunjuk::Mulai,
        teks: format!("Mulai lewat {}", pertama.label),
        jarak: pertama.panjang,
        posisi: pertama.c[0],
    }];
    for i in 1..bagian.len() {
        let sebelum = &bagian[i - 1];
        let kini = &bagian[i];
        let sudut = belokan(sebelum, kini);
        let posisi = kini.c[0];
        if matches!(sebelum.silang, Some(Silang::Zebra) | Some(Silang::Menyeberang)) {
            let zebra = sebelum.silang == Some(Silang::Zebra);
            hasil.push(Petunjuk {
                jenis: if zebra {
                    JenisPetunjuk::Zebra
                } else {
                    JenisPetunjuk::Menyeberang
                },
                teks: if zebra {
                    "Menyeberang Jalan Raya di zebra cross".into()
                } else {
                    "Menyeberang Jalan Raya. Tidak ada zebra cross, menyeberanglah bersama orang dewasa".into()
                },
                jarak: 0.0,
                posisi,
            });
        }
        let terakhir_jenis = hasil.last().unwrap().jenis;
        let sama_jalan = kini.label == sebelum.label;
        if sama_jalan
            && sudut.abs() < 40.0
            && terakhir_jenis != JenisPetunjuk::Zebra
            && terakhir_jenis != JenisPetunjuk::Menyeberang
        {
            hasil.last_mut().unwrap().jarak += kini.panjang;
            continue;
        }
        // Belokan kecil di jalan kampung yang pendek digabung supaya petunjuk tidak terlalu banyak.
        if kini.panjang < 50.0 && !kini.raya && i < bagian.len() - 1 {
            hasil.last_mut().unwrap().jarak += kini.panjang;
            continue;
        }
        let jenis = if kini.raya && !sebelum.raya {
            JenisPetunjuk::MasukRaya
        } else if sudut.abs() < 30.0 {
            JenisPetunjuk::Lurus
        } else if sudut > 0.0 {
            JenisPetunjuk::Kanan
        } else {
            JenisPetunjuk::Kiri
        };
        let teks = match jenis {
            JenisPetunjuk::MasukRaya => format!(
                "{} menyusuri {}. Tetap di tepi jalan",
                if sudut > 30.0 {
                    "Belok kanan"
                } else if sudut < -30.0 {
                    "Belok kiri"
                } else {
                    "Lurus"
                },
                kini.label
            ),
            JenisPetunjuk::Lurus => format!("Lurus ke {}", kini.label),
            JenisPetunjuk::Kanan => format!("Belok kanan ke {}", kini.label),
            _ => format!("Belok kiri ke {}", kini.label),
        };
        hasil.push(Petunjuk {
            jenis,
            teks,
            jarak: kini.panjang,
            posisi,
        });
    }
    let akhir = bagian.last().unwrap();
    hasil.push(Petunjuk {
        jenis: JenisPetunjuk::Tiba,
        teks: format!("Tiba di {tujuan_nama}"),
        jarak: 0.0,
        posisi: *akhir.c.last().unwrap(),
    });
    hasil
}

#[cfg(test)]
mod uji {
    use super::*;
    use crate::ubin::{DataJaringan, RuasData};

    fn e5(n: f64) -> i32 {
        (n * 1e5).round() as i32
    }
    fn garis(p: &[(f64, f64)]) -> Vec<i32> {
        p.iter().flat_map(|&(a, b)| [e5(a), e5(b)]).collect()
    }
    fn ruas(a: u32, b: u32, k: u8, c: Vec<i32>) -> RuasData {
        RuasData {
            a,
            b,
            k,
            c,
            n: None,
            satu_arah: false,
            tangga: false,
            jauh: false,
        }
    }
    /// A–B lewat Jalan Raya pendek, atau lewat jalan kampung memutar A–C–B (sama dengan uji TypeScript).
    fn kecil() -> DataJaringan {
        DataJaringan {
            simpul: 3,
            ruas: vec![
                ruas(0, 1, RAYA, garis(&[(0.0, 0.0), (0.0, 0.002), (0.0, 0.004)])),
                ruas(0, 2, 3, garis(&[(0.0, 0.0), (0.002, 0.002)])),
                ruas(2, 1, 3, garis(&[(0.002, 0.002), (0.0, 0.004)])),
            ],
            zebra: vec![],
        }
    }

    #[test]
    fn pejalan_memilih_jalan_kampung() {
        let g = bangun_graf(&kecil());
        let r = cari_rute(&g, [0.0, 0.0], [0.0, 0.004], Moda::Pejalan, "Sekolah").unwrap();
        assert_eq!(r.persen_tenang, 100.0);
        assert!(r.jarak > 500.0);
    }

    #[test]
    fn petunjuk_dari_mulai_sampai_tiba() {
        let g = bangun_graf(&kecil());
        let r = cari_rute(&g, [0.0, 0.0], [0.0, 0.004], Moda::Pejalan, "Sekolah").unwrap();
        assert_eq!(r.petunjuk.first().unwrap().jenis, JenisPetunjuk::Mulai);
        let akhir = r.petunjuk.last().unwrap();
        assert_eq!(akhir.jenis, JenisPetunjuk::Tiba);
        assert_eq!(akhir.teks, "Tiba di Sekolah");
    }

    #[test]
    fn ruas_sama_langsung_terhubung() {
        let g = bangun_graf(&kecil());
        let r = cari_rute(&g, [0.0, 0.0005], [0.0, 0.0015], Moda::Sepeda, "x").unwrap();
        assert!(r.jarak > 80.0 && r.jarak < 140.0, "{}", r.jarak);
    }

    #[test]
    fn antrean_mengambil_dari_yang_terkecil() {
        let mut a = Antrean { isi: Vec::new() };
        for (b, i) in [(5.0, 1), (1.0, 2), (3.0, 3), (1.0, 4), (0.5, 5)] {
            a.tambah(b, i);
        }
        let urut: Vec<f64> = std::iter::from_fn(|| a.ambil()).map(|x| x.0).collect();
        assert_eq!(urut, vec![0.5, 1.0, 1.0, 3.0, 5.0]);
    }
}
