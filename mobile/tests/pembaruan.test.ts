// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__VERSI__', '0.1.0');
const { bandingVersi, poinCatatan } = await import('../src/pembaruan');

describe('pembaruan', () => {
  it('membandingkan versi seperti semver', () => {
    expect(bandingVersi('0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(bandingVersi('v1.0.0', '0.9.9')).toBeGreaterThan(0);
    expect(bandingVersi('0.1.0', '0.1.0')).toBe(0);
    expect(bandingVersi('0.1.9', '0.1.10')).toBeLessThan(0);
  });

  it('mengambil poin catatan rilis', () => {
    expect(poinCatatan('## Baru\n- Rute se-Jawa Barat\n* **Peta** gelap\nteks biasa\n• Darurat 133')).toEqual([
      'Rute se-Jawa Barat',
      'Peta gelap',
      'Darurat 133',
    ]);
  });
});
