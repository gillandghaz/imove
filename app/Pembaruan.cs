// SPDX-License-Identifier: GPL-3.0-or-later
using Microsoft.Win32;
using Velopack;
using Velopack.Sources;

namespace IMove;

/// <summary>
/// Pembaruan otomatis tanpa menjalankan installer lagi (Velopack). Saat iMove dibuka, aplikasi mengecek rilis terbaru
/// di GitHub Releases, mengunduh paket delta (atau paket penuh bila perlu) di latar belakang, memeriksa SHA-256-nya,
/// lalu menawarkan "Mulai ulang sekarang". Kalau pengguna memilih nanti, pembaruan terpasang sendiri saat iMove dibuka lagi.
/// </summary>
internal sealed class Pembaruan
{
    private const string Repositori = "https://github.com/gillandghaz/imove";

    /// <summary>
    /// Sumber lain untuk rilis: folder (misalnya folder bersama di jaringan sekolah) atau alamat web yang berisi
    /// berkas releases.win.json dari vpk. Dipakai juga oleh uji otomatis di CI.
    /// </summary>
    public const string VariabelSumber = "IMOVE_SUMBER_PEMBARUAN";

    /// <summary>Hanya untuk uji otomatis: langsung pasang dan mulai ulang tanpa menunggu tombol.</summary>
    public const string VariabelUji = "IMOVE_UJI_PEMBARUAN";

    /// <summary>Kunci uninstall yang dibuat installer Inno Setup (AppId di installer/imove.iss).</summary>
    private const string KunciDaftarAplikasi =
        @"Software\Microsoft\Windows\CurrentVersion\Uninstall\{6C373F6C-8611-4959-9895-C100966938BC}_is1";

    private readonly UpdateManager pengelola;

    public Pembaruan()
    {
        var sumber = Environment.GetEnvironmentVariable(VariabelSumber);
        pengelola = string.IsNullOrWhiteSpace(sumber)
            ? new UpdateManager(new GithubSource(Repositori, null, true))
            : new UpdateManager(sumber.Trim());
    }

    /// <summary>False saat dijalankan dari Visual Studio atau dotnet run (bukan hasil installer).</summary>
    public bool Aktif => pengelola.IsInstalled;

    public static bool ModeUji => Environment.GetEnvironmentVariable(VariabelUji) == "1";

    /// <summary>Mengecek dan mengunduh pembaruan. Null bila tidak ada pembaruan atau sedang offline.</summary>
    public async Task<UpdateInfo?> SiapkanAsync()
    {
        if (!pengelola.IsInstalled) return null;
        var info = await pengelola.CheckForUpdatesAsync();
        if (info is null) return null;
        await pengelola.DownloadUpdatesAsync(info);
        return info;
    }

    /// <summary>Menutup iMove, memasang pembaruan, lalu membukanya lagi.</summary>
    public void PasangDanMulaiUlang(UpdateInfo info) => pengelola.ApplyUpdatesAndRestart(info.TargetFullRelease);

    /// <summary>
    /// Velopack memperbarui berkas di folder program, tetapi Settings › Apps masih menampilkan versi dari installer.
    /// Versi di sana disamakan setiap kali iMove dibuka.
    /// </summary>
    public void SamakanVersiDiDaftarAplikasi()
    {
        var versi = pengelola.CurrentVersion?.ToString();
        if (versi is null) return;
        using var kunci = Registry.CurrentUser.OpenSubKey(KunciDaftarAplikasi, writable: true);
        if (kunci is null) return;
        if (kunci.GetValue("DisplayVersion") as string == versi) return;
        kunci.SetValue("DisplayVersion", versi);
    }
}
