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
  },
};

export default config;
