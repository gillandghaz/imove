# SPDX-License-Identifier: GPL-3.0-or-later
# Mengambil jalan, zebra cross, lampu lalu lintas, dan sungai di kotak Jawa Barat dari ekstrak OpenStreetMap Pulau Jawa
# (Geofabrik, prototype/.cache/java-latest.osm.pbf) ke prototype/.cache/jabar/jalan.ndjson, satu objek per baris:
#   {"t":"w","id":..,"h":"residential","n":"Jalan ...","o":1,"s":1,"nd":[...],"c":[lat5,lon5,...]}
#   {"t":"r","id":..,"c":[...]}                         sungai
#   {"t":"z"|"l","c":[lat5,lon5]}                       zebra cross / lampu lalu lintas
# Butuh pyosmium (`pip install osmium`). Lokasi node disimpan di berkas sementara supaya hemat memori.
# Data OpenStreetMap (c) kontributor OpenStreetMap, lisensi ODbL 1.0.

import gc
import json
import os
import sys

import osmium

AKAR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MASUK = os.path.join(AKAR, ".cache", "java-latest.osm.pbf")
KELUAR_DIR = os.path.join(AKAR, ".cache", "jabar")
KELUAR = os.path.join(KELUAR_DIR, "jalan.ndjson")
# Garis pantai seluruh ekstrak (bukan hanya kotak Jawa Barat), supaya cincin pulau bisa disambung utuh.
KELUAR_PANTAI = os.path.join(KELUAR_DIR, "pantai.ndjson")
# Perairan (danau, waduk, situ, sungai lebar) di kotak Jawa Barat: {"o":[cincin luar], "i":[[cincin dalam], ...]}.
KELUAR_AIR = os.path.join(KELUAR_DIR, "perairan.ndjson")
AIR = [("natural", "water"), ("landuse", "reservoir"), ("landuse", "basin"), ("waterway", "riverbank")]
INDEKS = os.path.join(AKAR, ".cache", "lokasi-node.idx")

# Kotak Jawa Barat (sedikit lebih lebar); penyaringan tepat per kabupaten dilakukan di bangun-jabar.mjs.
SELATAN, BARAT, UTARA, TIMUR = -7.95, 106.3, -5.75, 108.9
JALAN = {
    "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
    "service", "track", "path", "footway", "pedestrian", "cycleway", "steps",
    "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
}
LAYANAN_DIBUANG = {"parking_aisle", "driveway", "drive-through"}


def di_kotak(lat, lon):
    return SELATAN <= lat <= UTARA and BARAT <= lon <= TIMUR


def koordinat(w):
    c = []
    for n in w.nodes:
        if not n.location.valid():
            return None
        c.append(round(n.location.lat * 1e5))
        c.append(round(n.location.lon * 1e5))
    return c


def cincin(r):
    c = []
    for n in r:
        if not n.location.valid():
            return None
        c.append(round(n.location.lat * 1e5))
        c.append(round(n.location.lon * 1e5))
    return c if len(c) >= 8 else None


def utama():
    if not os.path.exists(MASUK):
        sys.exit("Belum ada .cache/java-latest.osm.pbf. Jalankan `npm run peta:unduh-jabar` dulu.")
    os.makedirs(KELUAR_DIR, exist_ok=True)
    if os.path.exists(INDEKS):
        os.remove(INDEKS)
    jumlah = {"w": 0, "r": 0, "z": 0, "l": 0}
    proses = (
        osmium.FileProcessor(MASUK)
        .with_locations(f"sparse_file_array,{INDEKS}")
        .with_areas(osmium.filter.TagFilter(*AIR))
        .with_filter(osmium.filter.KeyFilter("highway", "waterway", "natural", "landuse"))
    )
    jumlah["p"] = 0
    jumlah["a"] = 0
    with (
        open(KELUAR, "w", encoding="utf-8") as f,
        open(KELUAR_PANTAI, "w", encoding="utf-8") as fp,
        open(KELUAR_AIR, "w", encoding="utf-8") as fa,
    ):
        for o in proses:
            if o.is_area():
                if not any(o.tags.get(k) == v for k, v in AIR):
                    continue
                for luar in o.outer_rings():
                    c = cincin(luar)
                    if not c or not any(di_kotak(c[i] / 1e5, c[i + 1] / 1e5) for i in range(0, len(c), 2)):
                        continue
                    lat, lon = c[0::2], c[1::2]
                    # Kolam sangat kecil (kurang dari ±30 m) tidak terlihat di peta, dilewati.
                    if max(lat) - min(lat) < 27 and max(lon) - min(lon) < 27:
                        continue
                    dalam = [d for d in (cincin(r) for r in o.inner_rings(luar)) if d]
                    fa.write(json.dumps({"o": c, "i": dalam}, separators=(",", ":")) + "\n")
                    jumlah["a"] += 1
                continue
            if o.is_way() and o.tags.get("natural") == "coastline":
                c = koordinat(o)
                if c:
                    d = {"a": o.nodes[0].ref, "b": o.nodes[-1].ref, "c": c}
                    fp.write(json.dumps(d, separators=(",", ":")) + "\n")
                    jumlah["p"] += 1
                continue
            if o.is_node():
                h = o.tags.get("highway")
                if h in ("crossing", "traffic_signals") and o.location.valid():
                    lat, lon = o.location.lat, o.location.lon
                    if di_kotak(lat, lon):
                        t = "z" if h == "crossing" else "l"
                        f.write(json.dumps({"t": t, "c": [round(lat * 1e5), round(lon * 1e5)]}) + "\n")
                        jumlah[t] += 1
            elif o.is_way():
                h = o.tags.get("highway")
                sungai = o.tags.get("waterway") == "river"
                if h in JALAN:
                    if o.tags.get("service") in LAYANAN_DIBUANG or o.tags.get("area") == "yes":
                        continue
                elif not sungai:
                    continue
                c = koordinat(o)
                if not c or not any(di_kotak(c[i] / 1e5, c[i + 1] / 1e5) for i in range(0, len(c), 2)):
                    continue
                if h in JALAN:
                    d = {"t": "w", "id": o.id, "h": h, "nd": [n.ref for n in o.nodes], "c": c}
                    nama = o.tags.get("name")
                    if nama:
                        d["n"] = nama.strip()
                    if o.tags.get("oneway") == "yes":
                        d["o"] = 1
                    jumlah["w"] += 1
                else:
                    d = {"t": "r", "id": o.id, "c": c}
                    jumlah["r"] += 1
                f.write(json.dumps(d, ensure_ascii=False, separators=(",", ":")) + "\n")
    # Windows baru melepas berkas indeks setelah pemrosesnya dibuang.
    del proses
    gc.collect()
    try:
        os.remove(INDEKS)
    except OSError:
        print(f"Catatan: hapus sendiri berkas sementara {INDEKS}")
    print(f"Selesai: {jumlah['w']} jalan, {jumlah['r']} sungai, {jumlah['z']} zebra cross, {jumlah['l']} lampu, {jumlah['p']} garis pantai, {jumlah['a']} perairan.")


if __name__ == "__main__":
    utama()
