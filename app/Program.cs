// SPDX-License-Identifier: GPL-3.0-or-later
using Velopack;

namespace IMove;

public static class Program
{
    [STAThread]
    public static void Main()
    {
        // Harus paling awal: Velopack memakainya untuk menyelesaikan pembaruan yang sudah diunduh
        // (dipasang otomatis saat iMove dibuka) dan menjalankan hook-nya.
        VelopackApp.Build().Run();

        var app = new App();
        app.InitializeComponent();
        app.Run();
    }
}
