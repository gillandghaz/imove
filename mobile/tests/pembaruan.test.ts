// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__VERSI__', '0.1.0');
const { bandingVersi, poinCatatan, pilihApk, bacaSidik, teksKemajuan, Pembaruan } = await import('../src/pembaruan');
type Alat = import('../src/pembaruan').Alat;
type PluginPembaruan = import('../src/pembaruan').PluginPembaruan;
type StatusPembaruan = import('../src/pembaruan').StatusPembaruan;

const SHA = 'a'.repeat(64);
const SHA_LAIN = 'b'.repeat(64);
const SUMS = `${SHA_LAIN}  iMove-0.2.0.ipa\n${SHA}  iMove-0.2.0.apk\n${SHA}  iMove.apk\n`;

const RILIS = {
  tag_name: 'v0.2.0',
  body: '- Pembaruan di dalam aplikasi',
  html_url: 'https://github.com/gillandghaz/imove/releases/tag/v0.2.0',
  assets: [
    { name: 'iMove.apk', browser_download_url: 'https://contoh.test/iMove.apk', size: 1000 },
    { name: 'iMove-0.2.0.apk', browser_download_url: 'https://contoh.test/iMove-0.2.0.apk', size: 1000 },
    { name: 'iMove-0.2.0.ipa', browser_download_url: 'https://contoh.test/iMove-0.2.0.ipa', size: 900 },
    { name: 'SHA256SUMS.txt', browser_download_url: 'https://contoh.test/SHA256SUMS.txt', size: 300 },
  ],
};

class GalatPlugin extends Error {
  constructor(
    pesan: string,
    readonly code: string,
  ) {
    super(pesan);
  }
}

type Pendengar = (data: never) => void;

/** Plugin palsu: `pasang` menentukan apa yang terjadi saat unduhDanPasang dipanggil. */
function buatPlugin(opsi: {
  boleh?: boolean[];
  pasang?: (kirim: (nama: string, data: unknown) => void) => Promise<void>;
}) {
  const boleh = [...(opsi.boleh ?? [true])];
  const pendengar = new Map<string, Set<Pendengar>>();
  const kirim = (nama: string, data: unknown) => {
    for (const f of pendengar.get(nama) ?? []) (f as (d: unknown) => void)(data);
  };
  const plugin = {
    bolehPasang: vi.fn(async () => ({ boleh: boleh.length > 1 ? boleh.shift()! : boleh[0]! })),
    bukaIzinPasang: vi.fn(async () => undefined),
    unduhDanPasang: vi.fn(async (o: { url: string; sha256: string; ukuran: number }) => {
      void o;
      await (opsi.pasang ?? (async () => undefined))(kirim);
      return { hasil: 'berhasil' };
    }),
    addListener: vi.fn(async (nama: string, f: Pendengar) => {
      if (!pendengar.has(nama)) pendengar.set(nama, new Set());
      pendengar.get(nama)!.add(f);
      return { remove: async () => void pendengar.get(nama)!.delete(f) };
    }),
    jumlahPendengar: () => [...pendengar.values()].reduce((n, s) => n + s.size, 0),
  };
  return plugin;
}

function buatAlat(plugin: ReturnType<typeof buatPlugin>, lain: Partial<Alat> = {}) {
  const resume: (() => void)[] = [];
  const isi = new Map<string, string>();
  const alat: Alat = {
    platform: () => 'android',
    ambil: vi.fn(async () => new Response(JSON.stringify(RILIS), { status: 200 })) as unknown as typeof fetch,
    ambilTeks: vi.fn(async () => SUMS),
    plugin: () => plugin as unknown as PluginPembaruan,
    bukaBrowser: vi.fn(async () => undefined),
    muatUlang: vi.fn(),
    dengarResume: (f) => void resume.push(f),
    simpanan: () => ({
      getItem: (k) => isi.get(k) ?? null,
      setItem: (k, v) => void isi.set(k, v),
      removeItem: (k) => void isi.delete(k),
    }),
    ...lain,
  };
  return { alat, resume, isi };
}

/** Catat setiap status yang diumumkan (tanpa pengulangan berturut-turut). */
function catatStatus(p: InstanceType<typeof Pembaruan>) {
  const urutan: StatusPembaruan[] = [];
  p.dengar(() => {
    if (urutan.at(-1) !== p.status) urutan.push(p.status);
  });
  return urutan;
}

describe('pembaruan', () => {
  it('membandingkan versi seperti semver', () => {
    expect(bandingVersi('0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(bandingVersi('v1.0.0', '0.9.9')).toBeGreaterThan(0);
    expect(bandingVersi('0.1.0', '0.1.0')).toBe(0);
    expect(bandingVersi('0.1.9', '0.1.10')).toBeLessThan(0);
  });

  it('mengambil poin catatan rilis', () => {
    expect(poinCatatan('## Baru\n- Rute se-Jawa Barat\n* **Peta** gelap\nteks biasa\n• Darurat 133')).toEqual([
      'Rute se-Jawa Barat',
      'Peta gelap',
      'Darurat 133',
    ]);
  });

  it('memilih APK berversi, lalu iMove.apk, lalu APK apa pun', () => {
    expect(pilihApk(RILIS.assets, '0.2.0')?.name).toBe('iMove-0.2.0.apk');
    expect(pilihApk(RILIS.assets, '0.3.0')?.name).toBe('iMove.apk');
    expect(pilihApk([{ name: 'lain.apk', browser_download_url: 'x' }], '0.2.0')?.name).toBe('lain.apk');
    expect(pilihApk([{ name: 'iMove.ipa', browser_download_url: 'x' }], '0.2.0')).toBeUndefined();
  });

  it('membaca SHA256SUMS.txt keluaran sha256sum', () => {
    expect(bacaSidik(SUMS, 'iMove-0.2.0.apk')).toBe(SHA);
    expect(bacaSidik(SUMS, 'iMove-0.2.0.ipa')).toBe(SHA_LAIN);
    // mode biner (*), huruf besar, CRLF
    expect(bacaSidik(`${SHA.toUpperCase()} *iMove-0.2.0.apk\r\n`, 'iMove-0.2.0.apk')).toBe(SHA);
    expect(bacaSidik(SUMS, 'iMove-0.2.0.apk.bak')).toBeNull();
    expect(bacaSidik(`${SHA}  iMove-0.2.0.apk.bak\nrusak  iMove-0.2.0.apk`, 'iMove-0.2.0.apk')).toBeNull();
  });

  it('menulis kemajuan unduhan', () => {
    expect(teksKemajuan(50, 5 * 1048576, 10 * 1048576)).toBe('50% · 5 dari 10 MB');
    expect(teksKemajuan(null, 0, 0)).toBe('Menyiapkan unduhan…');
  });

  it('cek mengisi APK berversi, ukurannya, dan SHA256SUMS.txt', async () => {
    const p = new Pembaruan(buatAlat(buatPlugin({})).alat);
    expect(await p.cek(false)).toBe(true);
    expect(p.status).toBe('tersedia');
    expect(p.rilis).toMatchObject({
      versi: '0.2.0',
      apk: 'https://contoh.test/iMove-0.2.0.apk',
      apkNama: 'iMove-0.2.0.apk',
      apkUkuran: 1000,
      sidik: 'https://contoh.test/SHA256SUMS.txt',
    });
  });

  it('Android: mengunduh, memasang, dengan sidik dari SHA256SUMS.txt', async () => {
    const plugin = buatPlugin({
      pasang: async (kirim) => {
        kirim('kemajuan', { diterima: 250, total: 1000 });
        kirim('kemajuan', { diterima: 1000, total: 1000 });
        kirim('tahap', { tahap: 'memasang' });
      },
    });
    const { alat } = buatAlat(plugin);
    const p = new Pembaruan(alat);
    await p.cek(false);
    const urutan = catatStatus(p);
    const persen: (number | null)[] = [];
    p.dengar(() => void (p.status === 'mengunduh' && persen.push(p.persen)));
    await p.perbarui();
    expect(plugin.unduhDanPasang).toHaveBeenCalledWith({
      url: 'https://contoh.test/iMove-0.2.0.apk',
      sha256: SHA,
      ukuran: 1000,
    });
    expect(alat.ambilTeks).toHaveBeenCalledWith('https://contoh.test/SHA256SUMS.txt');
    expect(urutan).toEqual(['mengunduh', 'memasang']);
    expect(persen).toEqual([null, 25, 100]);
    expect(plugin.jumlahPendengar()).toBe(0);
    expect(alat.bukaBrowser).not.toHaveBeenCalled();
  });

  it('Android tanpa izin: minta izin, lalu lanjut sendiri saat kembali dari Pengaturan', async () => {
    const plugin = buatPlugin({ boleh: [false, false, true, true] });
    const { alat, resume, isi } = buatAlat(plugin);
    const p = new Pembaruan(alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('izin');
    expect(plugin.unduhDanPasang).not.toHaveBeenCalled();
    expect(isi.get('imove.pembaruan.lanjut')).toBe('0.2.0');

    await p.bukaIzin();
    expect(plugin.bukaIzinPasang).toHaveBeenCalled();
    // pemeriksaan otomatis saat kembali ke depan tidak mengganggu
    expect(await p.cek(true)).toBe(false);
    expect(p.status).toBe('izin');

    // kembali tanpa memberi izin: tetap menunggu
    resume.forEach((f) => f());
    await vi.waitFor(() => expect(plugin.bolehPasang).toHaveBeenCalledTimes(2));
    expect(p.status).toBe('izin');

    // kembali setelah memberi izin
    resume.forEach((f) => f());
    await vi.waitFor(() => expect(plugin.unduhDanPasang).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(p.status).toBe('memasang'));
    expect(isi.has('imove.pembaruan.lanjut')).toBe(false);
  });

  it('Android menutup iMove saat izin diberikan: pembaruan dilanjutkan saat dibuka lagi', async () => {
    const plugin = buatPlugin({ boleh: [true] });
    const { alat, isi } = buatAlat(plugin);
    isi.set('imove.pembaruan.lanjut', '0.2.0');
    const p = new Pembaruan(alat);
    expect(await p.cek(true)).toBe(true);
    await vi.waitFor(() => expect(plugin.unduhDanPasang).toHaveBeenCalledTimes(1));
    expect(isi.has('imove.pembaruan.lanjut')).toBe(false);
  });

  it('gagal: tampilkan pesan, Coba lagi, atau Unduh lewat browser', async () => {
    let gagal = true;
    const plugin = buatPlugin({
      pasang: async () => {
        if (gagal) throw new GalatPlugin('Sidik SHA-256 tidak cocok; berkas dibuang', 'SIDIK');
      },
    });
    const { alat } = buatAlat(plugin);
    const p = new Pembaruan(alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('gagal');
    expect(p.gagalPasang).toBe(true);
    expect(p.galat).toBe('Sidik SHA-256 tidak cocok; berkas dibuang');
    // pemeriksaan otomatis tidak menghapus pesan gagal
    expect(await p.cek(true)).toBe(false);
    expect(p.status).toBe('gagal');

    gagal = false;
    await p.perbarui();
    expect(p.status).toBe('memasang');

    const p2 = new Pembaruan(buatAlat(buatPlugin({ pasang: async () => Promise.reject(new Error('putus')) })).alat);
    await p2.cek(false);
    await p2.perbarui();
    expect(p2.status).toBe('gagal');
    await p2.unduhBrowser();
    expect(p2.status).toBe('membuka');
  });

  it('gagal bila sidik APK tidak ada di SHA256SUMS.txt', async () => {
    const plugin = buatPlugin({});
    const p = new Pembaruan(buatAlat(plugin, { ambilTeks: async () => `${SHA}  lain.apk\n` }).alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('gagal');
    expect(p.galat).toContain('iMove-0.2.0.apk');
    expect(plugin.unduhDanPasang).not.toHaveBeenCalled();
  });

  it('konfirmasi dibatalkan: kembali menawarkan pembaruan', async () => {
    const plugin = buatPlugin({
      pasang: async () => Promise.reject(new GalatPlugin('Pemasangan dibatalkan', 'DIBATALKAN')),
    });
    const p = new Pembaruan(buatAlat(plugin).alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('tersedia');
  });

  it('Nanti saja dari izin atau gagal kembali ke tersedia', async () => {
    const p = new Pembaruan(buatAlat(buatPlugin({ boleh: [false] })).alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('izin');
    p.nanti();
    expect(p.status).toBe('tersedia');
  });

  it('iPhone membuka halaman rilis, web memuat ulang', async () => {
    const plugin = buatPlugin({});
    const ios = buatAlat(plugin, { platform: () => 'ios' }).alat;
    const p = new Pembaruan(ios);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('membuka');
    expect(ios.bukaBrowser).toHaveBeenCalledWith(RILIS.html_url);
    expect(plugin.unduhDanPasang).not.toHaveBeenCalled();

    const web = buatAlat(plugin, { platform: () => 'web' }).alat;
    const w = new Pembaruan(web);
    await w.cek(false);
    await w.perbarui();
    expect(web.muatUlang).toHaveBeenCalled();
  });

  it('Android tanpa APK di rilis: pakai browser seperti dulu', async () => {
    const { alat } = buatAlat(buatPlugin({}), {
      ambil: (async () =>
        new Response(JSON.stringify({ ...RILIS, assets: [] }), { status: 200 })) as unknown as typeof fetch,
    });
    const p = new Pembaruan(alat);
    await p.cek(false);
    await p.perbarui();
    expect(p.status).toBe('membuka');
    expect(alat.bukaBrowser).toHaveBeenCalledWith(RILIS.html_url);
  });
});
