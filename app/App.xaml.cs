// SPDX-License-Identifier: GPL-3.0-or-later
using System.Windows;

namespace IMove;

public partial class App : Application
{
    /// <summary>
    /// Nama mutex yang sama dipakai installer (AppMutex di installer/imove.iss) untuk tahu iMove sedang terbuka,
    /// sehingga pengguna diminta menutupnya dulu sebelum memperbarui atau melepas aplikasi.
    /// </summary>
    public const string NamaMutex = "iMove-Aplikasi-6C373F6C";

    private Mutex? mutex;

    protected override void OnStartup(StartupEventArgs e)
    {
        mutex = new Mutex(false, NamaMutex);
        base.OnStartup(e);
    }

    protected override void OnExit(ExitEventArgs e)
    {
        mutex?.Dispose();
        base.OnExit(e);
    }
}
