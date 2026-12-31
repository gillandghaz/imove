// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { Simpanan } from '../../src/lib/simpan';

function gudangPalsu() {
  const isi = new Map<string, string>();
  return { getItem: (k: string) => isi.get(k) ?? null, setItem: (k: string, v: string) => void isi.set(k, v) };
}

describe('Simpanan', () => {
  it('menyimpan dan memuat ulang keadaan', () => {
    const gudang = gudangPalsu();
    new Simpanan(gudang).ubah({ nama: 'Rani', ukuranTeks: 'besar' });
    expect(new Simpanan(gudang).get()).toMatchObject({ nama: 'Rani', ukuranTeks: 'besar' });
  });

  it('menandai tanpa duplikat', () => {
    const s = new Simpanan(gudangPalsu());
    s.tandai('videoDitonton', 'a');
    s.tandai('videoDitonton', 'a');
    expect(s.get().videoDitonton).toEqual(['a']);
  });

  it('tetap jalan kalau data rusak', () => {
    const gudang = gudangPalsu();
    gudang.setItem('imove:keadaan', '{rusak');
    expect(new Simpanan(gudang).get().nama).toBe('');
  });

  it('memberi tahu pendengar', () => {
    const s = new Simpanan(null);
    let nama = '';
    s.dengar((k) => (nama = k.nama));
    s.ubah({ nama: 'Bima' });
    expect(nama).toBe('Bima');
  });
});
