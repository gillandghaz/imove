# SPDX-License-Identifier: GPL-3.0-or-later
# Mengambil bahan tempat se-Jawa Barat ke prototype/.cache/jabar/ untuk bangun-tempat-jabar.mjs:
#   tempat-osm.ndjson      : semua objek OpenStreetMap bernama (sekolah, toko, warung, masjid, kantor, ...) di kotak
#                            Jawa Barat, satu baris {"i":"n123","p":[lat5,lon5],"t":{tag terpilih}}
#   batas-osm.ndjson       : batas kabupaten/kota, kecamatan, dan desa/kelurahan (admin_level 5, 6, 7) yang menyentuh
#                            kotak Jawa Barat, satu baris {"l":6,"n":"Caringin","c":[[lat5,lon5,...],...]}
#   tempat-overture.ndjson : Overture Maps Places di kotak yang sama (dari .cache/overture/place-jabar.parquet),
#                            satu baris {"i":id,"n":nama,"k":kategori dasar,"h":[hierarki],"y":keyakinan,"p":[lat5,lon5],
#                            "a":alamat,"b":merek,"s":status}
#   wilayah-bps.ndjson     : desa/kelurahan se-Jawa Barat dari batas wilayah BPS (OCHA COD-AB Indonesia,
#                            .cache/bps-batas/idn_admin_boundaries.shp.zip), satu baris
#                            {"l":7,"n":desa,"k":kecamatan,"b":"Kab. Bogor","c":[[lat5,lon5,...],...]}
# Jalankan sebagian saja dengan argumen, misalnya `python ekstrak-tempat-jabar.py bps overture`.
# Sumber OpenStreetMap: .cache/java-latest.osm.pbf (npm run peta:unduh-jabar). Sumber Overture (opsional), diunduh
# dengan alat resmi `overturemaps` (lihat data/README.md):
#   overturemaps download --bbox=106.3,-7.95,108.9,-5.75 -f geoparquet -t place -o prototype/.cache/overture/place-jabar.parquet
# Butuh pyosmium (`pip install osmium`) dan pyarrow (ikut terpasang bersama overturemaps).
# Data OpenStreetMap (c) kontributor OpenStreetMap, lisensi ODbL 1.0. Overture Maps: CDLA Permissive 2.0 / ODbL.

import gc
import json
import os
import sys

import osmium

AKAR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MASUK = os.path.join(AKAR, ".cache", "java-latest.osm.pbf")
OVERTURE = os.path.join(AKAR, ".cache", "overture", "place-jabar.parquet")
KELUAR_DIR = os.path.join(AKAR, ".cache", "jabar")
KELUAR_TEMPAT = os.path.join(KELUAR_DIR, "tempat-osm.ndjson")
KELUAR_BATAS = os.path.join(KELUAR_DIR, "batas-osm.ndjson")
KELUAR_OVERTURE = os.path.join(KELUAR_DIR, "tempat-overture.ndjson")
INDEKS = os.path.join(AKAR, ".cache", "lokasi-node-tempat.idx")
# Batas desa/kelurahan BPS (OCHA COD-AB Indonesia, CC BY-IGO 3.0), ekstrak zip ke folder ini.
BPS_DIR = os.path.join(AKAR, ".cache", "bps-batas")
KELUAR_BPS = os.path.join(KELUAR_DIR, "wilayah-bps.ndjson")

# Kotak Jawa Barat (sama dengan ekstrak-jabar.py); penyaringan tepat per kabupaten dilakukan di bangun-tempat-jabar.mjs.
SELATAN, BARAT, UTARA, TIMUR = -7.95, 106.3, -5.75, 108.9

# Tag yang dipakai untuk kategori, jenjang sekolah, dan alamat. Tag lain dibuang supaya berkas antara tetap kecil.
TAG = {
    "name", "name:id", "short_name", "official_name", "alt_name", "brand", "operator",
    "amenity", "shop", "healthcare", "tourism", "leisure", "historic", "office", "craft", "railway",
    "public_transport", "natural", "landuse", "place", "building", "man_made", "sport", "highway", "aeroway",
    "religion", "isced:level", "school", "school:level", "grades", "education", "denomination",
    "addr:street", "addr:housenumber", "addr:block", "addr:place", "addr:hamlet", "addr:full", "addr:city",
    "ref:npsn", "npsn", "disused", "abandoned",
}
KUNCI_TEMPAT = (
    "amenity", "shop", "healthcare", "tourism", "leisure", "historic", "office", "craft", "railway",
    "public_transport", "natural", "landuse", "place", "building", "man_made", "sport", "highway", "aeroway",
)


def di_kotak(lat, lon):
    return SELATAN <= lat <= UTARA and BARAT <= lon <= TIMUR


def tag_terpilih(tags):
    return {t.k: t.v for t in tags if t.k in TAG}


def layak(tags):
    """Objek bernama (atau bermerek) yang punya setidaknya satu tag jenis tempat."""
    if "name" not in tags and "brand" not in tags:
        return False
    if tags.get("boundary") or tags.get("route") or tags.get("type") == "route":
        return False
    return any(k in tags for k in KUNCI_TEMPAT)


def cincin(r):
    c = []
    for n in r:
        if not n.location.valid():
            return None
        c.append(round(n.location.lat * 1e5))
        c.append(round(n.location.lon * 1e5))
    return c if len(c) >= 8 else None


def tengah(c):
    """Titik tengah kotak batas dari pasangan lat5, lon5."""
    la, lo = c[0::2], c[1::2]
    return [round((min(la) + max(la)) / 2), round((min(lo) + max(lo)) / 2)]


def ekstrak_osm():
    if not os.path.exists(MASUK):
        sys.exit("Belum ada .cache/java-latest.osm.pbf. Jalankan `npm run peta:unduh-jabar` dulu.")
    os.makedirs(KELUAR_DIR, exist_ok=True)
    if os.path.exists(INDEKS):
        os.remove(INDEKS)
    jumlah = {"n": 0, "w": 0, "r": 0, "b": 0}
    proses = (
        osmium.FileProcessor(MASUK)
        .with_locations(f"sparse_file_array,{INDEKS}")
        .with_areas(osmium.filter.KeyFilter("boundary", "amenity", "shop", "leisure", "tourism", "landuse", "building"))
        .with_filter(osmium.filter.KeyFilter("name", "brand", "boundary"))
    )
    with open(KELUAR_TEMPAT, "w", encoding="utf-8") as ft, open(KELUAR_BATAS, "w", encoding="utf-8") as fb:
        tulis = lambda i, p, t: ft.write(json.dumps({"i": i, "p": p, "t": t}, ensure_ascii=False, separators=(",", ":")) + "\n")
        for o in proses:
            if o.is_area():
                t = o.tags
                if t.get("boundary") == "administrative" and t.get("admin_level") in ("5", "6", "7") and t.get("name"):
                    cincin_luar = [c for c in (cincin(r) for r in o.outer_rings()) if c]
                    if not cincin_luar or not any(
                        di_kotak(c[i] / 1e5, c[i + 1] / 1e5) for c in cincin_luar for i in range(0, len(c), 2)
                    ):
                        continue
                    d = {"l": int(t["admin_level"]), "n": t["name"].strip(), "c": cincin_luar}
                    fb.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")
                    jumlah["b"] += 1
                    continue
                # Tempat berbentuk relasi multipoligon (kampus, pasar, taman). Way tertutup sudah diurus di bawah.
                if o.from_way() or not layak(t):
                    continue
                c = [c for c in (cincin(r) for r in o.outer_rings()) if c]
                if not c:
                    continue
                p = tengah([x for r in c for x in r])
                if di_kotak(p[0] / 1e5, p[1] / 1e5):
                    tulis(f"r{o.orig_id()}", p, tag_terpilih(t))
                    jumlah["r"] += 1
                continue
            if not layak(o.tags):
                continue
            if o.is_node():
                if not o.location.valid():
                    continue
                lat, lon = o.location.lat, o.location.lon
                if di_kotak(lat, lon):
                    tulis(f"n{o.id}", [round(lat * 1e5), round(lon * 1e5)], tag_terpilih(o.tags))
                    jumlah["n"] += 1
            elif o.is_way():
                c = []
                for n in o.nodes:
                    if n.location.valid():
                        c.append(round(n.location.lat * 1e5))
                        c.append(round(n.location.lon * 1e5))
                if not c:
                    continue
                p = tengah(c)
                if di_kotak(p[0] / 1e5, p[1] / 1e5):
                    tulis(f"w{o.id}", p, tag_terpilih(o.tags))
                    jumlah["w"] += 1
    del proses
    gc.collect()
    try:
        os.remove(INDEKS)
    except OSError:
        print(f"Catatan: hapus sendiri berkas sementara {INDEKS}")
    print(f"OSM: {jumlah['n']} node, {jumlah['w']} way, {jumlah['r']} relasi bernama, {jumlah['b']} batas wilayah.")


def ekstrak_overture():
    if not os.path.exists(OVERTURE):
        print("Catatan: .cache/overture/place-jabar.parquet belum ada, Overture dilewati.")
        return
    import pyarrow.parquet as pq
    from shapely import wkb

    berkas = pq.ParquetFile(OVERTURE)
    kolom = ["id", "geometry", "confidence", "names", "basic_category", "taxonomy", "addresses", "brand", "operating_status"]
    jumlah = 0
    with open(KELUAR_OVERTURE, "w", encoding="utf-8") as f:
        for kelompok in berkas.iter_batches(batch_size=20000, columns=kolom):
            for r in kelompok.to_pylist():
                nama = (r.get("names") or {}).get("primary")
                if not nama:
                    continue
                g = wkb.loads(r["geometry"])
                if g.geom_type != "Point":
                    g = g.centroid
                lat, lon = g.y, g.x
                if not di_kotak(lat, lon):
                    continue
                d = {"i": r["id"], "n": nama.strip(), "p": [round(lat * 1e5), round(lon * 1e5)]}
                if r.get("basic_category"):
                    d["k"] = r["basic_category"]
                h = (r.get("taxonomy") or {}).get("hierarchy")
                if h:
                    d["h"] = h
                d["y"] = round(r.get("confidence") or 0, 3)
                a = r.get("addresses") or []
                if a and a[0].get("freeform"):
                    d["a"] = a[0]["freeform"].strip()
                b = ((r.get("brand") or {}).get("names") or {}).get("primary")
                if b:
                    d["b"] = b
                if r.get("operating_status") and r["operating_status"] != "open":
                    d["s"] = r["operating_status"]
                f.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")
                jumlah += 1
    print(f"Overture: {jumlah} tempat bernama.")


def ekstrak_bps():
    """Desa/kelurahan se-Jawa Barat beserta kecamatan dan kabupaten/kotanya dari batas wilayah BPS (OCHA COD-AB)."""
    shp = os.path.join(BPS_DIR, "idn_admin4.shp")
    if not os.path.exists(shp):
        zp = os.path.join(BPS_DIR, "idn_admin_boundaries.shp.zip")
        if not os.path.exists(zp):
            print("Catatan: batas wilayah BPS belum diunduh (lihat data/README.md), kecamatan diambil dari OSM saja.")
            return
        import zipfile

        with zipfile.ZipFile(zp) as z:
            for n in z.namelist():
                if n.startswith("idn_admin4."):
                    z.extract(n, BPS_DIR)
    import shapefile

    jumlah = 0
    with shapefile.Reader(shp, encoding="utf-8") as r, open(KELUAR_BPS, "w", encoding="utf-8") as f:
        for s in r.iterShapeRecords(fields=["adm4_name", "adm3_name", "adm2_name", "adm2_srcid", "adm1_name"]):
            rec = s.record
            if rec["adm1_name"] != "Jawa Barat" or not s.shape.points:
                continue
            nama_kab = rec["adm2_name"].strip()
            # Perairan (misalnya Waduk Cirata) tercatat sebagai wilayah tersendiri, tidak berisi tempat.
            if nama_kab.startswith("Waduk"):
                continue
            kab = nama_kab if nama_kab.startswith("Kota ") else f"Kab. {nama_kab}"
            bagian = list(s.shape.parts) + [len(s.shape.points)]
            c = []
            for a, b in zip(bagian, bagian[1:]):
                cincin_ = []
                for lon, lat in s.shape.points[a:b]:
                    cincin_.append(round(lat * 1e5))
                    cincin_.append(round(lon * 1e5))
                if len(cincin_) >= 8:
                    c.append(cincin_)
            d = {"l": 7, "n": rec["adm4_name"].strip(), "k": rec["adm3_name"].strip(), "b": kab, "c": c}
            f.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")
            jumlah += 1
    print(f"BPS: {jumlah} desa/kelurahan di Jawa Barat.")


if __name__ == "__main__":
    bagian = sys.argv[1:] or ["bps", "osm", "overture"]
    if "bps" in bagian:
        ekstrak_bps()
    if "overture" in bagian:
        ekstrak_overture()
    if "osm" in bagian:
        ekstrak_osm()
