// SPDX-License-Identifier: GPL-3.0-or-later
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.gillandghaz.imove',
  appName: 'iMove',
  webDir: 'dist',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    StatusBar: { overlaysWebView: true, style: 'DEFAULT' },
    // Masuk Google lewat layar bawaan ponsel; sesi Firebase dipegang SDK JavaScript (skipNativeAuth).
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] },
  },
  experimental: {
    // SDK GoogleSignIn untuk iPhone hanya disertakan lewat trait paket "Google" (perlu swift-tools 6.1).
    ios: {
      spm: { swiftToolsVersion: '6.1', packageTraits: { '@capacitor-firebase/authentication': ['Google'] } },
    },
  },
};

export default config;
