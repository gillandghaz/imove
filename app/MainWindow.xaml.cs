// SPDX-License-Identifier: GPL-3.0-or-later
using System.Diagnostics;
using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace IMove;

/// <summary>
/// Jendela utama: menampilkan prototipe iMove dari folder web/ di samping iMove.exe, tanpa server dan tanpa internet
/// (kecuali video YouTube dan peta Detail, sama seperti di browser).
/// </summary>
public partial class MainWindow : Window
{
    /// <summary>Alamat tiruan untuk folder web/. Domain .example dicadangkan, jadi tidak pernah bentrok dengan situs nyata.</summary>
    private const string Host = "imove.example";

    private const string UnduhWebView2 = "https://developer.microsoft.com/microsoft-edge/webview2/";

    public MainWindow()
    {
        InitializeComponent();
        // Warna --kertas dari token.css supaya tidak ada kilatan putih saat halaman dimuat.
        Web.DefaultBackgroundColor = System.Drawing.Color.FromArgb(0xEE, 0xF1, 0xEF);
        Loaded += async (_, _) => await MulaiAsync();
    }

    /// <summary>
    /// Data pengguna (nama panggilan, kontak keluarga, tempat tersimpan, kemajuan) disimpan di
    /// %LOCALAPPDATA%\iMove, terpisah dari folder program, supaya tetap ada saat aplikasi diperbarui
    /// dan hanya dihapus kalau pengguna memilihnya saat uninstall.
    /// </summary>
    public static string FolderData =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "iMove");

    private async Task MulaiAsync()
    {
        var folderWeb = Path.Combine(AppContext.BaseDirectory, "web");
        if (!File.Exists(Path.Combine(folderWeb, "index.html")))
        {
            MessageBox.Show(this,
                "Berkas tampilan iMove tidak ditemukan. Coba pasang ulang iMove.",
                "iMove", MessageBoxButton.OK, MessageBoxImage.Error);
            Close();
            return;
        }

        try
        {
            var lingkungan = await CoreWebView2Environment.CreateAsync(null, Path.Combine(FolderData, "WebView2"));
            await Web.EnsureCoreWebView2Async(lingkungan);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var jawab = MessageBox.Show(this,
                "iMove butuh Microsoft Edge WebView2 Runtime, yang biasanya sudah ada di Windows 10 dan 11. " +
                "Sepertinya belum terpasang di komputer ini.\n\nBuka halaman unduhannya sekarang?",
                "iMove", MessageBoxButton.YesNo, MessageBoxImage.Warning);
            if (jawab == MessageBoxResult.Yes) BukaDiBrowser(UnduhWebView2);
            Close();
            return;
        }

        var inti = Web.CoreWebView2;
        inti.SetVirtualHostNameToFolderMapping(Host, folderWeb, CoreWebView2HostResourceAccessKind.DenyCors);
        inti.Settings.IsStatusBarEnabled = false;
#if !DEBUG
        inti.Settings.AreDevToolsEnabled = false;
#endif

        // Tautan ke luar (misalnya hak cipta OpenStreetMap) dibuka di browser biasa, bukan di dalam jendela iMove.
        inti.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            BukaDiBrowser(e.Uri);
        };
        inti.NavigationStarting += (_, e) =>
        {
            if (MilikAplikasi(e.Uri)) return;
            e.Cancel = true;
            BukaDiBrowser(e.Uri);
        };

        inti.Navigate($"https://{Host}/index.html");
    }

    private static bool MilikAplikasi(string alamat) =>
        Uri.TryCreate(alamat, UriKind.Absolute, out var uri)
        && ((uri.Scheme == Uri.UriSchemeHttps && uri.Host.Equals(Host, StringComparison.OrdinalIgnoreCase))
            || uri.Scheme is "about" or "data");

    /// <summary>Hanya alamat web dan nomor telepon (tombol Darurat) yang diteruskan ke Windows.</summary>
    private static void BukaDiBrowser(string alamat)
    {
        if (!Uri.TryCreate(alamat, UriKind.Absolute, out var uri)) return;
        if (uri.Scheme is not ("https" or "http" or "tel")) return;
        try
        {
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException)
        {
            // Tidak ada aplikasi untuk membuka alamat ini (misalnya tel: di komputer tanpa aplikasi telepon).
        }
    }
}
