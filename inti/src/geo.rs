// SPDX-License-Identifier: GPL-3.0-or-later
//! Perhitungan bumi: jarak haversine dan arah (bearing). Rumus dan urutan operasinya sama persis dengan
//! `prototype/src/peta/rute.ts`, supaya hasil Rust dan TypeScript bisa dibandingkan.

use std::f64::consts::PI;

/// Lintang, bujur dalam derajat.
pub type LatLon = [f64; 2];

const RAD: f64 = PI / 180.0;

/// Jarak permukaan bumi dalam meter.
pub fn jarak(a: LatLon, b: LatLon) -> f64 {
    let d_lat = (b[0] - a[0]) * RAD;
    let d_lon = (b[1] - a[1]) * RAD;
    let h = (d_lat / 2.0).sin().powi(2) + (a[0] * RAD).cos() * (b[0] * RAD).cos() * (d_lon / 2.0).sin().powi(2);
    2.0 * 6_371_000.0 * h.sqrt().asin()
}

/// Arah dari `a` ke `b`, derajat dari utara searah jarum jam (0–360).
pub fn arah(a: LatLon, b: LatLon) -> f64 {
    let y = ((b[1] - a[1]) * RAD).sin() * (b[0] * RAD).cos();
    let x =
        (a[0] * RAD).cos() * (b[0] * RAD).sin() - (a[0] * RAD).sin() * (b[0] * RAD).cos() * ((b[1] - a[1]) * RAD).cos();
    (y.atan2(x) / RAD + 360.0) % 360.0
}

#[cfg(test)]
mod uji {
    use super::*;

    #[test]
    fn jarak_satu_derajat_lintang() {
        let d = jarak([0.0, 0.0], [1.0, 0.0]);
        assert!((d - 111_194.9).abs() < 1.0, "{d}");
    }

    #[test]
    fn arah_mata_angin() {
        assert!((arah([0.0, 0.0], [1.0, 0.0]) - 0.0).abs() < 1e-9);
        assert!((arah([0.0, 0.0], [0.0, 1.0]) - 90.0).abs() < 1e-9);
        assert!((arah([0.0, 0.0], [-1.0, 0.0]) - 180.0).abs() < 1e-9);
        assert!((arah([0.0, 0.0], [0.0, -1.0]) - 270.0).abs() < 1e-9);
    }
}
