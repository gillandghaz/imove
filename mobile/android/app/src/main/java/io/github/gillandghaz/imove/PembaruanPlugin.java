// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.gillandghaz.imove;

import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Pembaruan di dalam aplikasi (Android).
 *
 * <p>Alur {@code unduhDanPasang}: unduh APK rilis lewat HTTPS ke cache aplikasi (mengikuti pengalihan GitHub), kirim
 * kemajuan, periksa ukuran dan SHA-256 (dari SHA256SUMS.txt rilis), lalu pasang lewat sesi PackageInstaller. Berkas
 * unduhan selalu dihapus. Bila sistem meminta konfirmasi (STATUS_PENDING_USER_ACTION), layar konfirmasi sistem dibuka.
 * Di Android 12+ pembaruan berikutnya bisa terpasang tanpa konfirmasi bila iMove yang memasang versi sebelumnya.
 *
 * <p>Kode penolakan: IZIN (belum boleh memasang aplikasi), ARGUMEN, SEDANG_BERJALAN, UNDUH, SIDIK, PASANG, DIBATALKAN.
 */
@CapacitorPlugin(name = "Pembaruan")
public class PembaruanPlugin extends Plugin {

    static final String AKSI_STATUS = "io.github.gillandghaz.imove.STATUS_PEMBARUAN";
    private static final int BATAS_PENGALIHAN = 5;
    private static final long JEDA_KEMAJUAN_MS = 200;
    /** Setelah kembali dari layar konfirmasi tanpa hasil, anggap pengguna menutupnya. */
    private static final long JEDA_CEK_BATAL_MS = 1500;
    private static final Pattern POLA_SHA256 = Pattern.compile("^[0-9a-f]{64}$");

    /** Instans yang sedang hidup, untuk diberi kabar oleh {@link PenerimaPembaruan}. */
    private static volatile PembaruanPlugin aktif;

    private final ExecutorService pekerja = Executors.newSingleThreadExecutor();
    private final Handler utama = new Handler(Looper.getMainLooper());
    private PluginCall panggilan;
    private boolean menungguKonfirmasi;

    /** Galat dengan kode yang diteruskan ke JavaScript. */
    private static final class GagalPembaruan extends Exception {
        final String kode;

        GagalPembaruan(String kode, String pesan) {
            super(pesan);
            this.kode = kode;
        }
    }

    @Override
    public void load() {
        aktif = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (aktif == this) aktif = null;
        pekerja.shutdownNow();
    }

    @Override
    protected void handleOnResume() {
        boolean cek;
        synchronized (this) {
            cek = menungguKonfirmasi;
        }
        // Beberapa versi Android tidak mengirim STATUS_FAILURE_ABORTED saat layar konfirmasi ditutup.
        if (cek) utama.postDelayed(this::cekKonfirmasiDitutup, JEDA_CEK_BATAL_MS);
    }

    private void cekKonfirmasiDitutup() {
        PluginCall c;
        synchronized (this) {
            if (!menungguKonfirmasi) return;
            menungguKonfirmasi = false;
            c = panggilan;
            panggilan = null;
        }
        if (c != null) c.reject("Pemasangan belum dikonfirmasi", "DIBATALKAN");
    }

    // ---------- Izin ----------

    private boolean boleh() {
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    @PluginMethod
    public void bolehPasang(PluginCall call) {
        JSObject hasil = new JSObject();
        hasil.put("boleh", boleh());
        call.resolve(hasil);
    }

    @PluginMethod
    public void bukaIzinPasang(PluginCall call) {
        Context k = getContext();
        Uri paket = Uri.parse("package:" + k.getPackageName());
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, paket));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, paket));
                call.resolve();
            } catch (ActivityNotFoundException e2) {
                call.reject("Pengaturan tidak bisa dibuka", "IZIN");
            }
        }
    }

    // ---------- Unduh dan pasang ----------

    @PluginMethod
    public void unduhDanPasang(PluginCall call) {
        String url = call.getString("url", "");
        String sha256 = call.getString("sha256", "").toLowerCase(Locale.ROOT);
        long ukuran = (long) call.getData().optDouble("ukuran", 0);
        if (url == null || !url.startsWith("https://")) {
            call.reject("Alamat unduhan harus HTTPS", "ARGUMEN");
            return;
        }
        if (!POLA_SHA256.matcher(sha256).matches()) {
            call.reject("Sidik SHA-256 tidak valid", "ARGUMEN");
            return;
        }
        if (!boleh()) {
            call.reject("iMove belum diizinkan memasang aplikasi", "IZIN");
            return;
        }
        synchronized (this) {
            if (panggilan != null) {
                call.reject("Pembaruan sedang berjalan", "SEDANG_BERJALAN");
                return;
            }
            panggilan = call;
            menungguKonfirmasi = false;
        }
        pekerja.execute(() -> jalankan(url, sha256, ukuran));
    }

    private void jalankan(String url, String sha256, long ukuran) {
        File map = new File(getContext().getCacheDir(), "pembaruan");
        bersihkan(map);
        File apk = new File(map, "iMove.apk");
        try {
            if (!map.isDirectory() && !map.mkdirs()) throw new GagalPembaruan("UNDUH", "Folder cache tidak bisa dibuat");
            unduh(url, apk, sha256, ukuran);
            pasang(apk);
        } catch (GagalPembaruan e) {
            gagal(e.kode, e.getMessage());
        } catch (InterruptedIOException e) {
            gagal("UNDUH", "Unduhan terputus");
        } catch (IOException e) {
            gagal("UNDUH", "Unduhan gagal. Periksa internet, lalu coba lagi.");
        } catch (RuntimeException e) {
            gagal("PASANG", "Pembaruan tidak bisa dipasang: " + e.getMessage());
        } finally {
            bersihkan(map);
        }
    }

    private static void bersihkan(File map) {
        File[] isi = map.listFiles();
        if (isi == null) return;
        for (File f : isi) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
    }

    private HttpURLConnection buka(String awal) throws IOException, GagalPembaruan {
        URL alamat = new URL(awal);
        for (int lompat = 0; ; lompat++) {
            if (!"https".equals(alamat.getProtocol())) throw new GagalPembaruan("UNDUH", "Alamat unduhan harus HTTPS");
            HttpURLConnection k = (HttpURLConnection) alamat.openConnection();
            k.setInstanceFollowRedirects(false);
            k.setConnectTimeout(15000);
            k.setReadTimeout(30000);
            k.setRequestProperty("User-Agent", "iMove");
            k.setRequestProperty("Accept", "application/octet-stream");
            int kode = k.getResponseCode();
            if (kode >= 300 && kode < 400 && kode != HttpURLConnection.HTTP_NOT_MODIFIED) {
                String ke = k.getHeaderField("Location");
                k.disconnect();
                if (ke == null || lompat >= BATAS_PENGALIHAN) throw new GagalPembaruan("UNDUH", "Terlalu banyak pengalihan");
                alamat = new URL(alamat, ke);
                continue;
            }
            if (kode != HttpURLConnection.HTTP_OK) {
                k.disconnect();
                throw new GagalPembaruan("UNDUH", "Server menjawab " + kode);
            }
            return k;
        }
    }

    private void unduh(String url, File apk, String sha256, long ukuran) throws IOException, GagalPembaruan {
        MessageDigest md;
        try {
            md = MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new GagalPembaruan("SIDIK", "SHA-256 tidak tersedia");
        }
        HttpURLConnection k = buka(url);
        long total = ukuran > 0 ? ukuran : k.getContentLengthLong();
        long diterima = 0;
        try (InputStream masuk = new BufferedInputStream(k.getInputStream()); OutputStream keluar = new FileOutputStream(apk)) {
            byte[] buf = new byte[64 * 1024];
            long terakhir = 0;
            int n;
            while ((n = masuk.read(buf)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                keluar.write(buf, 0, n);
                md.update(buf, 0, n);
                diterima += n;
                if (ukuran > 0 && diterima > ukuran) throw new GagalPembaruan("SIDIK", "Berkas lebih besar dari seharusnya");
                long kini = SystemClock.elapsedRealtime();
                if (kini - terakhir >= JEDA_KEMAJUAN_MS) {
                    terakhir = kini;
                    kabariKemajuan(diterima, total);
                }
            }
        } finally {
            k.disconnect();
        }
        kabariKemajuan(diterima, total);
        if (ukuran > 0 && diterima != ukuran) throw new GagalPembaruan("SIDIK", "Ukuran berkas tidak cocok; berkas dibuang");
        if (!heks(md.digest()).equals(sha256)) throw new GagalPembaruan("SIDIK", "Sidik SHA-256 tidak cocok; berkas dibuang");
    }

    private static String heks(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(String.format(Locale.ROOT, "%02x", x));
        return s.toString();
    }

    private void pasang(File apk) throws IOException, GagalPembaruan {
        Context k = getContext();
        PackageInstaller penginstal = k.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(k.getPackageName());
        p.setSize(apk.length());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android 12+: tanpa konfirmasi bila iMove pemasang versi sebelumnya (atau memperbarui dirinya sendiri).
            p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            // Bukan berkas unduhan biasa yang dibuka pengguna: pasang sebagai pembaruan dari aplikasinya sendiri.
            p.setPackageSource(PackageInstaller.PACKAGE_SOURCE_OTHER);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            // Android 14+: iMove menjadi pemilik pembaruan, supaya pembaruan berikutnya tetap tanpa konfirmasi.
            p.setRequestUpdateOwnership(true);
        }
        int id = penginstal.createSession(p);
        try (PackageInstaller.Session sesi = penginstal.openSession(id)) {
            try (InputStream masuk = new FileInputStream(apk); OutputStream keluar = sesi.openWrite("iMove.apk", 0, apk.length())) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = masuk.read(buf)) != -1) keluar.write(buf, 0, n);
                sesi.fsync(keluar);
            }
            //noinspection ResultOfMethodCallIgnored
            apk.delete();
            Intent niat = new Intent(k, PenerimaPembaruan.class).setAction(AKSI_STATUS).setPackage(k.getPackageName());
            int bendera = PendingIntent.FLAG_UPDATE_CURRENT;
            // Sistem mengisi status ke intent ini, jadi harus bisa diubah (intent-nya eksplisit dan tidak diekspor).
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) bendera |= PendingIntent.FLAG_MUTABLE;
            PendingIntent balasan = PendingIntent.getBroadcast(k, id, niat, bendera);
            kabariTahap("memasang");
            sesi.commit(balasan.getIntentSender());
        } catch (IOException | RuntimeException e) {
            try {
                penginstal.abandonSession(id);
            } catch (RuntimeException ignored) {
                // sesi sudah ditutup sistem
            }
            throw e;
        }
    }

    // ---------- Kabar ke JavaScript ----------

    private void kabariKemajuan(long diterima, long total) {
        JSObject data = new JSObject();
        data.put("diterima", diterima);
        data.put("total", total);
        notifyListeners("kemajuan", data);
    }

    private void kabariTahap(String tahap) {
        JSObject data = new JSObject();
        data.put("tahap", tahap);
        notifyListeners("tahap", data);
    }

    private void gagal(String kode, String pesan) {
        PluginCall c;
        synchronized (this) {
            c = panggilan;
            panggilan = null;
            menungguKonfirmasi = false;
        }
        if (c != null) c.reject(pesan, kode);
    }

    /** Dipanggil {@link PenerimaPembaruan} saat sistem meminta konfirmasi pengguna. */
    static void mintaKonfirmasi(Context k, Intent konfirmasi) {
        PembaruanPlugin p = aktif;
        konfirmasi.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (p != null && p.getActivity() != null) p.getActivity().startActivity(konfirmasi);
            else k.startActivity(konfirmasi);
        } catch (ActivityNotFoundException | SecurityException e) {
            if (p != null) p.gagal("PASANG", "Layar konfirmasi pemasangan tidak bisa dibuka");
            return;
        }
        if (p != null) {
            synchronized (p) {
                p.menungguKonfirmasi = true;
            }
            p.kabariTahap("konfirmasi");
        }
    }

    /** Dipanggil {@link PenerimaPembaruan} dengan hasil akhir sesi pemasangan. */
    static void kabarHasil(int status, String pesanSistem) {
        PembaruanPlugin p = aktif;
        if (p == null) return;
        if (status == PackageInstaller.STATUS_SUCCESS) {
            PluginCall c;
            synchronized (p) {
                c = p.panggilan;
                p.panggilan = null;
                p.menungguKonfirmasi = false;
            }
            if (c != null) {
                JSObject hasil = new JSObject();
                hasil.put("hasil", "berhasil");
                c.resolve(hasil);
            }
            return;
        }
        if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            p.gagal("DIBATALKAN", "Pemasangan dibatalkan");
            return;
        }
        p.gagal("PASANG", teksGagal(status, pesanSistem));
    }

    private static String teksGagal(int status, String pesanSistem) {
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
                return "Bertabrakan dengan iMove yang terpasang (kunci tanda tangan berbeda?)";
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                return "Versi ini tidak cocok dengan ponsel ini";
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                return "Ruang penyimpanan tidak cukup";
            case PackageInstaller.STATUS_FAILURE_BLOCKED:
                return "Pemasangan diblokir oleh ponsel";
            case PackageInstaller.STATUS_FAILURE_INVALID:
                return "Berkas pembaruan tidak valid";
            default:
                return pesanSistem != null && !pesanSistem.isEmpty()
                    ? "Pemasangan gagal: " + pesanSistem
                    : "Pemasangan gagal";
        }
    }
}
