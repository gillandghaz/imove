// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.gillandghaz.imove;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugin lokal harus didaftarkan sebelum jembatan Capacitor dibuat.
        registerPlugin(PembaruanPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
