// SPDX-License-Identifier: GPL-3.0-or-later
// Suara petunjuk arah (bahasa Indonesia) dan layar tetap menyala selama navigasi. Di ponsel memakai plugin
// native; di browser memakai speechSynthesis dan Wake Lock.

import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let kunciLayar: WakeLockSentinel | null = null;

export const suara = {
  async ucapkan(teks: string): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await TextToSpeech.stop();
        await TextToSpeech.speak({ text: teks, lang: 'id-ID', rate: 1, pitch: 1, volume: 1, category: 'playback' });
      } else if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(teks);
        u.lang = 'id-ID';
        speechSynthesis.speak(u);
      }
    } catch {
      /* suara tidak tersedia: petunjuk tetap tampil di layar */
    }
  },
  diam(): void {
    if (Capacitor.isNativePlatform()) void TextToSpeech.stop().catch(() => undefined);
    else if ('speechSynthesis' in window) speechSynthesis.cancel();
  },
  async jagaLayar(nyala: boolean): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) await (nyala ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
      else if (nyala && 'wakeLock' in navigator) kunciLayar = await navigator.wakeLock.request('screen');
      else {
        await kunciLayar?.release();
        kunciLayar = null;
      }
    } catch {
      /* tidak didukung */
    }
  },
};
