// SPDX-License-Identifier: GPL-3.0-or-later
//! Inti iMove dalam Rust: membaca ubin jalan, membangun graf, mencari rute aman, dan menyusun petunjuk arah.
//!
//! Di aplikasi mobile, crate ini dikompilasi ke WebAssembly (`wasm32-unknown-unknown`) dan dijalankan di Web
//! Worker, jadi layar tidak pernah tersendat saat rute dihitung. Antarmukanya C ABI sederhana tanpa
//! wasm-bindgen: JavaScript menulis byte ke memori lewat `alokasi`, memanggil fungsi, lalu membaca hasil JSON
//! lewat `hasil_ptr`.

pub mod geo;
pub mod rute;
pub mod ubin;

use rute::{Graf, Moda, bangun_graf, cari_rute};
use std::cell::RefCell;
use std::collections::HashMap;
use ubin::{RuasUbin, Ubin, gabung, urai_ubin, urai_utama};

/// Semua ubin yang sudah dimuat, jalan utama, dan graf terakhir (dipakai ulang bila ubinnya sama).
#[derive(Default)]
pub struct Jaringan {
    ubin: HashMap<String, Ubin>,
    utama: Option<Vec<RuasUbin>>,
    graf_terakhir: Option<(String, Graf)>,
}

impl Jaringan {
    pub fn muat_ubin(&mut self, kunci: &str, json: &[u8]) -> Result<(), String> {
        if !self.ubin.contains_key(kunci) {
            self.ubin.insert(kunci.to_string(), urai_ubin(json)?);
        }
        Ok(())
    }
    pub fn muat_utama(&mut self, json: &[u8]) -> Result<(), String> {
        if self.utama.is_none() {
            self.utama = Some(urai_utama(json)?);
        }
        Ok(())
    }
    pub fn ada_ubin(&self, kunci: &str) -> bool {
        self.ubin.contains_key(kunci)
    }

    /// Rute di atas ubin `kunci` (urutan tidak penting, diurutkan di sini seperti di TypeScript), ditambah jalan
    /// utama bila `jauh`. Ubin yang belum dimuat dilewati.
    pub fn rute(
        &mut self,
        kunci: &[&str],
        jauh: bool,
        dari: geo::LatLon,
        ke: geo::LatLon,
        moda: Moda,
        nama: &str,
    ) -> Option<rute::HasilRute> {
        let mut urut: Vec<&str> = kunci.iter().copied().filter(|k| self.ubin.contains_key(*k)).collect();
        urut.sort_unstable();
        urut.dedup();
        let id = format!("{}|{}", if jauh { 'j' } else { 'd' }, urut.join(","));
        let sama = self.graf_terakhir.as_ref().is_some_and(|(k, _)| *k == id);
        if !sama {
            let ubin: Vec<&Ubin> = urut.iter().map(|k| &self.ubin[*k]).collect();
            let kosong = Vec::new();
            let utama = if jauh {
                self.utama.as_ref().unwrap_or(&kosong)
            } else {
                &kosong
            };
            let data = gabung(&ubin, utama);
            self.graf_terakhir = Some((id, bangun_graf(&data)));
        }
        let (_, g) = self.graf_terakhir.as_ref()?;
        cari_rute(g, dari, ke, moda, nama)
    }
}

// ---------- Antarmuka WebAssembly ----------

thread_local! {
    static KEADAAN: RefCell<Jaringan> = RefCell::new(Jaringan::default());
    static HASIL: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Sediakan `n` byte di memori WebAssembly untuk ditulis JavaScript.
#[unsafe(no_mangle)]
pub extern "C" fn alokasi(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Kembalikan memori dari `alokasi`.
///
/// # Safety
/// `p` dan `n` harus persis dari satu panggilan `alokasi` yang belum dibebaskan.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn bebaskan(p: *mut u8, n: usize) {
    // SAFETY: dijamin pemanggil, lihat dokumentasi fungsi.
    unsafe { drop(Vec::from_raw_parts(p, 0, n.max(1))) };
}

/// # Safety
/// `p` harus menunjuk `n` byte yang valid.
unsafe fn irisan<'a>(p: *const u8, n: usize) -> &'a [u8] {
    if n == 0 {
        return &[];
    }
    // SAFETY: dijamin pemanggil.
    unsafe { std::slice::from_raw_parts(p, n) }
}

fn simpan_hasil(b: &[u8]) -> i32 {
    HASIL.with(|h| {
        let mut h = h.borrow_mut();
        h.clear();
        h.extend_from_slice(b);
        h.len() as i32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn hasil_ptr() -> *const u8 {
    HASIL.with(|h| h.borrow().as_ptr())
}

/// Muat satu ubin. Hasil 0 bila berhasil, -1 bila berkas rusak (pesannya di `hasil_ptr`).
///
/// # Safety
/// Penunjuk harus valid untuk panjang yang diberikan.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn muat_ubin(kp: *const u8, kn: usize, jp: *const u8, jn: usize) -> i32 {
    // SAFETY: dijamin pemanggil.
    let (kunci, json) = unsafe { (irisan(kp, kn), irisan(jp, jn)) };
    let kunci = String::from_utf8_lossy(kunci);
    match KEADAAN.with(|k| k.borrow_mut().muat_ubin(&kunci, json)) {
        Ok(()) => 0,
        Err(e) => {
            simpan_hasil(e.as_bytes());
            -1
        }
    }
}

/// # Safety
/// Penunjuk harus valid untuk panjang yang diberikan.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn muat_utama(jp: *const u8, jn: usize) -> i32 {
    // SAFETY: dijamin pemanggil.
    let json = unsafe { irisan(jp, jn) };
    match KEADAAN.with(|k| k.borrow_mut().muat_utama(json)) {
        Ok(()) => 0,
        Err(e) => {
            simpan_hasil(e.as_bytes());
            -1
        }
    }
}

/// # Safety
/// Penunjuk harus valid untuk panjang yang diberikan.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ada_ubin(kp: *const u8, kn: usize) -> i32 {
    // SAFETY: dijamin pemanggil.
    let kunci = String::from_utf8_lossy(unsafe { irisan(kp, kn) });
    KEADAAN.with(|k| k.borrow().ada_ubin(&kunci)) as i32
}

/// Hitung rute. `kunci` = daftar ubin dipisah koma. Hasilnya JSON (`null` bila tidak ada rute) di `hasil_ptr`,
/// nilai kembali = panjangnya.
///
/// # Safety
/// Penunjuk harus valid untuk panjang yang diberikan.
#[unsafe(no_mangle)]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn rute(
    kp: *const u8,
    kn: usize,
    jauh: i32,
    dari_lat: f64,
    dari_lon: f64,
    ke_lat: f64,
    ke_lon: f64,
    moda: i32,
    np: *const u8,
    nn: usize,
) -> i32 {
    // SAFETY: dijamin pemanggil.
    let (kunci, nama) = unsafe { (irisan(kp, kn), irisan(np, nn)) };
    let kunci = String::from_utf8_lossy(kunci);
    let daftar: Vec<&str> = kunci.split(',').filter(|s| !s.is_empty()).collect();
    let nama = String::from_utf8_lossy(nama);
    let moda = if moda == 1 { Moda::Sepeda } else { Moda::Pejalan };
    let hasil = KEADAAN.with(|k| {
        k.borrow_mut()
            .rute(&daftar, jauh != 0, [dari_lat, dari_lon], [ke_lat, ke_lon], moda, &nama)
    });
    let json = serde_json::to_vec(&hasil).unwrap_or_else(|_| b"null".to_vec());
    simpan_hasil(&json)
}
