// SPDX-License-Identifier: GPL-3.0-or-later
//! Uji dengan data asli di `data/peta`: semua ubin terbaca, dan rute dari pusat Kecamatan Caringin ditemukan.

use imove_inti::Jaringan;
use imove_inti::rute::Moda;
use imove_inti::ubin::urai_ubin;
use std::fs;
use std::path::PathBuf;

fn folder() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../data/peta")
}

#[test]
fn semua_ubin_terbaca() {
    let mut jumlah = 0;
    for e in fs::read_dir(folder().join("ubin")).unwrap() {
        let p = e.unwrap().path();
        let isi = fs::read(&p).unwrap();
        if let Err(e) = urai_ubin(&isi) {
            panic!("{}: {e}", p.display());
        }
        jumlah += 1;
    }
    assert!(jumlah > 1000, "{jumlah}");
}

#[test]
fn rute_dekat_dan_jauh_dari_caringin() {
    let mut j = Jaringan::default();
    let kunci: Vec<String> = ["-135_2136", "-135_2137", "-134_2136", "-134_2137"]
        .map(String::from)
        .to_vec();
    for k in &kunci {
        j.muat_ubin(k, &fs::read(folder().join(format!("ubin/{k}.json"))).unwrap())
            .unwrap();
    }
    let k: Vec<&str> = kunci.iter().map(|s| s.as_str()).collect();
    let r = j
        .rute(
            &k,
            false,
            [-6.7101, 106.8259],
            [-6.7226, 106.8361],
            Moda::Pejalan,
            "Sekolah",
        )
        .expect("rute dekat");
    assert!(r.jarak > 500.0 && r.jarak < 8000.0, "{}", r.jarak);
    assert_eq!(r.petunjuk.last().unwrap().teks, "Tiba di Sekolah");
}
