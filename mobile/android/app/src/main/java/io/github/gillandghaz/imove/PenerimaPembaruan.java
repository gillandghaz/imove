// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.gillandghaz.imove;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

/**
 * Menerima status sesi PackageInstaller yang dibuat {@link PembaruanPlugin}. Tidak diekspor: hanya PendingIntent
 * eksplisit milik iMove sendiri (diisi sistem) yang bisa mengirim ke sini.
 */
public class PenerimaPembaruan extends BroadcastReceiver {

    @Override
    @SuppressLint("UnsafeIntentLaunch") // intent konfirmasi berasal dari sistem lewat PendingIntent milik iMove
    public void onReceive(Context konteks, Intent niat) {
        if (!PembaruanPlugin.AKSI_STATUS.equals(niat.getAction())) return;
        int status = niat.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent konfirmasi = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? niat.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : ambilIntentLama(niat);
            if (konfirmasi != null) PembaruanPlugin.mintaKonfirmasi(konteks, konfirmasi);
            else PembaruanPlugin.kabarHasil(PackageInstaller.STATUS_FAILURE, "layar konfirmasi tidak tersedia");
            return;
        }
        PembaruanPlugin.kabarHasil(status, niat.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
    }

    @SuppressWarnings("deprecation")
    private static Intent ambilIntentLama(Intent niat) {
        return niat.getParcelableExtra(Intent.EXTRA_INTENT);
    }
}
