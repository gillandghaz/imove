// SPDX-License-Identifier: GPL-3.0-or-later
//! Membaca berkas ubin jalan (`data/peta/ubin/*.json`) dan jalan utama (`data/peta/utama.json`), lalu menggabungkannya
//! menjadi satu data jaringan dengan nomor simpang lokal. Sama dengan `uraiUbin` dan `gabung` di
//! `prototype/src/peta/ubin.ts`.
//!
//! Format ruas di berkas: `[simpul a, simpul b, bendera, indeks nama, lintang0, bujur0, Δlintang, Δbujur, ...]`,
//! koordinat bilangan bulat derajat × 100000, bendera = kelas (bit 0–2) | satu arah (8) | tangga (16) | utama (32).

use serde::Deserialize;
use std::collections::HashMap;
use std::rc::Rc;

/// Ruas yang sudah diurai: koordinat mutlak ×1e5, berpasangan lintang-bujur.
#[derive(Clone, Debug)]
pub struct RuasUbin {
    pub a: u32,
    pub b: u32,
    pub bendera: u32,
    pub nama: Option<Rc<str>>,
    pub c: Vec<i32>,
}

#[derive(Debug, Default)]
pub struct Ubin {
    pub ruas: Vec<RuasUbin>,
    /// Zebra cross, koordinat mutlak ×1e5.
    pub zebra: Vec<[i32; 2]>,
}

#[derive(Deserialize)]
struct BerkasUbin {
    #[serde(default)]
    n: Vec<String>,
    #[serde(default)]
    r: Vec<Vec<i64>>,
    #[serde(default)]
    z: Vec<i64>,
}

/// Delta ke koordinat mutlak, mulai dari indeks `dari`.
fn mutlak(d: &[i64], dari: usize) -> Vec<i32> {
    let mut c = Vec::with_capacity(d.len().saturating_sub(dari));
    let (mut la, mut lo) = (0i64, 0i64);
    let mut i = dari;
    while i + 1 < d.len() {
        if i == dari {
            la = d[i];
            lo = d[i + 1];
        } else {
            la += d[i];
            lo += d[i + 1];
        }
        c.push(la as i32);
        c.push(lo as i32);
        i += 2;
    }
    c
}

fn urai_ruas(r: &[i64], nama: &[Rc<str>]) -> Option<RuasUbin> {
    if r.len() < 8 {
        return None;
    }
    let ni = r[3];
    Some(RuasUbin {
        a: r[0] as u32,
        b: r[1] as u32,
        bendera: r[2] as u32,
        nama: if ni >= 0 { nama.get(ni as usize).cloned() } else { None },
        c: mutlak(r, 4),
    })
}

/// Urai satu berkas ubin.
pub fn urai_ubin(json: &[u8]) -> Result<Ubin, String> {
    let b: BerkasUbin = serde_json::from_slice(json).map_err(|e| e.to_string())?;
    let nama: Vec<Rc<str>> = b.n.into_iter().map(Rc::from).collect();
    let ruas = b.r.iter().filter_map(|r| urai_ruas(r, &nama)).collect();
    let z = mutlak(&b.z, 0);
    let zebra = z.as_chunks::<2>().0.to_vec();
    Ok(Ubin { ruas, zebra })
}

/// Urai `utama.json` (jalan utama se-Jawa Barat).
pub fn urai_utama(json: &[u8]) -> Result<Vec<RuasUbin>, String> {
    let b: BerkasUbin = serde_json::from_slice(json).map_err(|e| e.to_string())?;
    let nama: Vec<Rc<str>> = b.n.into_iter().map(Rc::from).collect();
    Ok(b.r.iter().filter_map(|r| urai_ruas(r, &nama)).collect())
}

/// Satu ruas di data jaringan gabungan (nomor simpang lokal).
#[derive(Clone, Debug)]
pub struct RuasData {
    pub a: u32,
    pub b: u32,
    pub k: u8,
    pub c: Vec<i32>,
    pub n: Option<Rc<str>>,
    pub satu_arah: bool,
    pub tangga: bool,
    /// Ruas jalan utama jarak jauh: tidak dirapatkan dan tidak dipakai untuk menempelkan titik.
    pub jauh: bool,
}

#[derive(Debug, Default)]
pub struct DataJaringan {
    pub simpul: usize,
    pub ruas: Vec<RuasData>,
    pub zebra: Vec<[i32; 2]>,
}

/// Gabungkan ubin (urutannya menentukan nomor simpang lokal, sama seperti di TypeScript) dan ruas jalan utama.
pub fn gabung(ubin: &[&Ubin], utama: &[RuasUbin]) -> DataJaringan {
    let mut lokal: HashMap<u32, u32> = HashMap::new();
    let mut nomor = |g: u32| -> u32 {
        let n = lokal.len() as u32;
        *lokal.entry(g).or_insert(n)
    };
    let mut ruas = Vec::new();
    let mut tambah = |r: &RuasUbin, jauh: bool, nomor: &mut dyn FnMut(u32) -> u32| {
        let a = nomor(r.a);
        let b = nomor(r.b);
        ruas.push(RuasData {
            a,
            b,
            k: (r.bendera & 7) as u8,
            c: r.c.clone(),
            n: r.nama.clone(),
            satu_arah: r.bendera & 8 != 0,
            tangga: r.bendera & 16 != 0,
            jauh,
        });
    };
    for u in ubin {
        for r in &u.ruas {
            tambah(r, false, &mut nomor);
        }
    }
    for r in utama {
        tambah(r, true, &mut nomor);
    }
    let zebra = ubin.iter().flat_map(|u| u.zebra.iter().copied()).collect();
    DataJaringan {
        simpul: lokal.len(),
        ruas,
        zebra,
    }
}

#[cfg(test)]
mod uji {
    use super::*;

    #[test]
    fn urai_delta_dan_nama() {
        let u =
            urai_ubin(br#"{"n":["Jalan A"],"r":[[5,7,3,0,100,200,1,2,3,4]],"z":[10,20,1,1],"l":[],"s":[]}"#).unwrap();
        assert_eq!(u.ruas.len(), 1);
        assert_eq!(u.ruas[0].c, vec![100, 200, 101, 202, 104, 206]);
        assert_eq!(u.ruas[0].nama.as_deref(), Some("Jalan A"));
        assert_eq!(u.zebra, vec![[10, 20], [11, 21]]);
    }

    #[test]
    fn gabung_memakai_nomor_simpang_global_yang_sama() {
        let kiri = urai_ubin(br#"{"n":[],"r":[[5,7,3,-1,0,0,0,400]]}"#).unwrap();
        let kanan = urai_ubin(br#"{"n":[],"r":[[7,9,3,-1,0,400,0,400]]}"#).unwrap();
        let d = gabung(&[&kiri, &kanan], &[]);
        assert_eq!(d.simpul, 3);
        assert_eq!(d.ruas[0].b, d.ruas[1].a);
    }
}
